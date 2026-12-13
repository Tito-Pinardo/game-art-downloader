import {EventEmitter} from 'node:events';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {startUpdates, type Updater, type UpdateOptions} from './updates.ts';
import {updateTexts} from './updateTexts.ts';

class FakeUpdater extends EventEmitter implements Updater {
	autoDownload = true;
	autoInstallOnAppQuit = true;
	checkForUpdates = vi.fn(async (): Promise<unknown> => undefined);
	quitAndInstall = vi.fn();
}

const settle = () => new Promise((resolve) => setImmediate(resolve));

describe('startUpdates', () => {
	let updater: FakeUpdater;
	const ask = vi.fn<UpdateOptions['ask']>();
	const openDownloadPage = vi.fn();
	const start = (canInstall: boolean, accepts: boolean) => {
		ask.mockReset().mockResolvedValue(accepts);
		openDownloadPage.mockReset();
		return startUpdates({updater, canInstall, texts: updateTexts('es-ES'), ask, openDownloadPage});
	};

	beforeEach(() => {
		updater = new FakeUpdater();
		vi.spyOn(console, 'warn').mockImplementation(() => undefined);
	});

	it('restarts into the downloaded version when the user accepts', async () => {
		await start(true, true);
		expect(updater.autoDownload).toBe(true);
		updater.emit('update-downloaded', {version: '2.0.0'});
		await settle();
		expect(ask).toHaveBeenCalledWith(expect.objectContaining({message: 'La versión 2.0.0 está lista', accept: 'Reiniciar ahora'}));
		expect(updater.quitAndInstall).toHaveBeenCalledWith(true, true);
	});

	it('does not restart when the user prefers later, and installs it on exit', async () => {
		await start(true, false);
		updater.emit('update-downloaded', {version: '2.0.0'});
		await settle();
		expect(updater.quitAndInstall).not.toHaveBeenCalled();
		expect(updater.autoInstallOnAppQuit).toBe(true);
	});

	it('only links to the download when it cannot install', async () => {
		await start(false, true);
		expect([updater.autoDownload, updater.autoInstallOnAppQuit]).toEqual([false, false]);
		updater.emit('update-available', {version: '2.0.0'});
		await settle();
		expect(openDownloadPage).toHaveBeenCalledOnce();
		expect(updater.quitAndInstall).not.toHaveBeenCalled();
	});

	it('says nothing when the check fails', async () => {
		updater.checkForUpdates.mockImplementation(async () => {
			updater.emit('error', new Error('offline'));
			throw new Error('offline');
		});
		await expect(start(true, true)).resolves.toBeUndefined();
		expect(ask).not.toHaveBeenCalled();
	});
});

describe('updateTexts', () => {
	it('names the version in every language, and falls back to English', () => {
		for (const locale of ['en-GB', 'es-ES', 'de-DE', 'fr-FR', 'pt-BR', 'ru-RU', 'ja-JP', 'zh-CN']) {
			const texts = updateTexts(locale);
			expect(texts.ready).toContain('{version}');
			expect(texts.available).toContain('{version}');
			if (locale !== 'en-GB') expect(texts).not.toBe(updateTexts('en'));
		}
		expect(updateTexts('it-IT')).toBe(updateTexts('en'));
	});
});
