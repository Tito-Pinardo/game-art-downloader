/**
 * Checks that an installed old version updates itself to the one just built:
 *
 *     node test/update.mjs <executable of the old version> <folder of the new installers> <new version>
 *
 * The old version is built with `UPDATE_TEST=1`, so it looks for updates in this computer.
 */
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createReadStream, existsSync} from 'node:fs';
import {mkdtemp, stat} from 'node:fs/promises';
import {createServer} from 'node:http';
import {tmpdir} from 'node:os';
import {basename, dirname, join} from 'node:path';
import {setTimeout as wait} from 'node:timers/promises';
import {_electron as electron} from '@playwright/test';

const [executablePath, feed, version] = process.argv.slice(2);
assert(executablePath && feed && version, 'Give the executable, the folder of the installers and the version.');

const server = createServer(async (request, response) => {
	const file = join(feed, basename(new URL(request.url, 'http://localhost').pathname));
	console.log(`     ${request.method} ${request.url}`);
	if (!existsSync(file)) return void response.writeHead(404).end();
	// Without ranges, the whole installer is downloaded instead of its differences.
	response.writeHead(200, {'content-length': (await stat(file)).size});
	createReadStream(file).pipe(response);
});
await new Promise((resolve) => void server.listen(47_831, '127.0.0.1', resolve));

/** Version installed now. */
function installedVersion() {
	if (process.platform === 'win32') {
		// What the list of installed programs of Windows says.
		const command = String.raw`(Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*' | Where-Object DisplayName -like 'Game Art Downloader*').DisplayVersion`;
		return execFileSync('powershell', ['-NoProfile', '-Command', command], {encoding: 'utf8'}).trim();
	}
	// The AppImage takes the name of the new one.
	return existsSync(join(dirname(executablePath), `game-art-downloader-${version}-linux-x86_64.AppImage`)) ? version : 'old';
}

const profile = await mkdtemp(join(tmpdir(), 'game-art-downloader-update-'));
const application = await electron.launch({executablePath, args: [`--user-data-dir=${profile}`, '--lang=en-GB'], chromiumSandbox: true, timeout: 60_000});
assert.equal(await application.evaluate(({app}) => app.getVersion()), '0.0.1');
application.process().stderr?.on('data', (data) => process.stderr.write(data));

// The notice is a window of the system: answer its first button, "Restart now".
const question = await application.evaluate(({dialog}) => new Promise((resolve) => {
	dialog.showMessageBox = async (_window, options) => {
		resolve(options);
		return {response: 0, checkboxChecked: false};
	};
	setTimeout(resolve, 180_000, null);
})).catch(() => 'closed');
if (question !== 'closed') {
	assert(question, 'The application did not offer the update');
	assert.equal(question.message, `Version ${version} is ready`);
	console.log(`ok - the application says "${question.message}"`);
}

// The debugger of this test keeps the old process open after it quits: end it, once it has had time
// to start the installer.
await wait(5000);
application.process().kill();
for (let second = 0; installedVersion() !== version; second += 1) {
	assert(second < 120, `The version ${version} was not installed: it is still "${installedVersion()}"`);
	await wait(1000);
}
// The new version opens by itself: leave time to finish, and close it for the next check.
await wait(5000);
try {
	if (process.platform === 'win32') execFileSync('taskkill', ['/F', '/T', '/IM', basename(executablePath)], {stdio: 'ignore'});
} catch {
	// Nothing was left open.
}
console.log(`ok - the version ${version} is installed`);
process.exit(0);
