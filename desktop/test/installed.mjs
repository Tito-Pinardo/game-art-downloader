/**
 * Checks an installed copy of the desktop application, driving its real window with Playwright:
 *
 *     node test/installed.mjs <executable> [--online] [-- <arguments of the application>]
 *
 * Without `--online` no store is reached. With it, one Steam game is searched and its ZIP file
 * downloaded, to check the whole path: proxy, analysis and export.
 */
import assert from 'node:assert/strict';
import {mkdtemp, open, readFile, rm, stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {parseArgs} from 'node:util';
import {_electron as electron} from '@playwright/test';

const separator = process.argv.indexOf('--', 2);
const ownArguments = process.argv.slice(2, separator === -1 ? undefined : separator);
const appArguments = separator === -1 ? [] : process.argv.slice(separator + 1);
const {values, positionals: [executablePath]} = parseArgs({
	args: ownArguments,
	allowPositionals: true,
	options: {online: {type: 'boolean', default: false}},
});
assert(executablePath, 'Give the path of the installed executable.');

const profile = await mkdtemp(join(tmpdir(), 'game-art-downloader-'));
const launch = () =>
	electron.launch({
		executablePath,
		args: [...appArguments, `--user-data-dir=${profile}`, '--lang=en-GB'],
		// As the user starts it: Playwright turns the sandbox off by default, which hides its failures.
		chromiumSandbox: true,
		timeout: 60_000,
	});

async function step(name, check) {
	await check();
	console.log(`ok - ${name}`);
}

/** Status and error code that the proxy of the application gives to a request of the page. */
function askProxy(page, query) {
	return page.evaluate(async (path) => {
		const response = await fetch(path);
		return [response.status, (await response.json()).error];
	}, `/api/proxy${query}`);
}

let application = await launch();
try {
	let page = await application.firstWindow();
	const errors = [];
	page.on('pageerror', (error) => errors.push(error));

	await step('the window shows the application', async () => {
		await page.locator('form input').first().waitFor({timeout: 30_000});
		assert.equal(await page.title(), 'Game Art Downloader');
	});

	await step('the version is the one of package.json', async () => {
		const {version} = JSON.parse(await readFile(new URL('../../package.json', import.meta.url), 'utf8'));
		assert.equal(await application.evaluate(({app}) => app.getVersion()), version);
	});

	await step('the window has no access to Node', async () => {
		assert.deepEqual(await page.evaluate(() => [typeof globalThis.require, typeof globalThis.process]), ['undefined', 'undefined']);
	});

	await step('the proxy answers, and only for the supported sites', async () => {
		assert.deepEqual(await askProxy(page, ''), [400, 'missing_url']);
		assert.deepEqual(await askProxy(page, `?url=${encodeURIComponent('https://example.com/')}`), [403, 'host_not_allowed']);
	});

	await step('files outside the site are not served', async () => {
		assert.equal(await page.evaluate(async () => (await fetch('/..%2fpackage.json')).status), 404);
	});

	if (values.online) {
		await step('a Steam game is found and exported', async () => {
			await page.locator('form input').first().fill('https://store.steampowered.com/app/1091500/');
			await page.locator('form button[type=submit]').click();
			const download = page.getByRole('button', {name: /Download ZIP/}).first();
			await download.waitFor({timeout: 60_000});
			await page.getByText(/Checking resolutions/).waitFor({state: 'hidden', timeout: 180_000});

			const zip = join(profile, 'art.zip');
			await application.evaluate(({session}, path) => {
				globalThis.downloadState = new Promise((resolve) => {
					session.defaultSession.once('will-download', (_event, item) => {
						item.setSavePath(path);
						item.once('done', (_done, state) => resolve(state));
					});
				});
			}, zip);
			await download.click();
			assert.equal(await application.evaluate(() => globalThis.downloadState), 'completed');

			const file = await open(zip);
			const {buffer} = await file.read(Buffer.alloc(4), 0, 4, 0);
			await file.close();
			assert.equal(buffer.toString('latin1'), 'PK\u0003\u0004');
			console.log(`     ZIP: ${((await stat(zip)).size / 1e6).toFixed(1)} MB`);
		});
	}

	await step('the preferences survive a restart', async () => {
		await page.evaluate(() => localStorage.setItem('installed-test', 'kept'));
		await application.close();
		application = await launch();
		page = await application.firstWindow();
		await page.locator('form input').first().waitFor({timeout: 30_000});
		assert.equal(await page.evaluate(() => localStorage.getItem('installed-test')), 'kept');
	});

	assert.deepEqual(errors, []);
} finally {
	await application.close().catch(() => undefined);
	await rm(profile, {recursive: true, force: true, maxRetries: 5, retryDelay: 500});
}
