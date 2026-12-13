import type {UpdateTexts} from './updateTexts.ts';

/** What is used of the `autoUpdater` of electron-updater. */
export interface Updater {
	autoDownload: boolean;
	autoInstallOnAppQuit: boolean;
	on(event: 'update-available' | 'update-downloaded', listener: (info: {version: string}) => void): unknown;
	on(event: 'error', listener: (error: Error) => void): unknown;
	checkForUpdates(): Promise<unknown>;
	quitAndInstall(isSilent: boolean, isForceRunAfter: boolean): void;
}

/** Options of {@link startUpdates}. */
export interface UpdateOptions {
	readonly updater: Updater;
	/** Whether the application can replace itself. A `.deb` cannot: only the administrator installs it. */
	readonly canInstall: boolean;
	readonly texts: UpdateTexts;
	/** Asks the user; resolves to whether the first button was chosen. */
	ask(question: {message: string; detail: string; accept: string; cancel: string}): Promise<boolean>;
	openDownloadPage(): void;
}

/**
 * Looks for a newer version, once. When the application can replace itself, the version is
 * downloaded and the user chooses between restarting and having it installed on exit; otherwise the
 * user gets a link. A failure (no connection, GitHub down) never disturbs the user: the next start
 * tries again.
 */
export async function startUpdates({updater, canInstall, texts, ask, openDownloadPage}: UpdateOptions): Promise<void> {
	updater.autoDownload = canInstall;
	updater.autoInstallOnAppQuit = canInstall;
	// Without a listener, Node would throw the error.
	updater.on('error', (error) => console.warn(`The update failed: ${error.message}`));

	if (canInstall) {
		updater.on('update-downloaded', ({version}) => {
			void ask({message: texts.ready.replace('{version}', version), detail: texts.readyDetail, accept: texts.restart, cancel: texts.later})
				.then((accepted) => accepted && updater.quitAndInstall(true, true));
		});
	} else {
		updater.on('update-available', ({version}) => {
			void ask({message: texts.available.replace('{version}', version), detail: texts.availableDetail, accept: texts.download, cancel: texts.later})
				.then((accepted) => accepted && openDownloadPage());
		});
	}

	// The `error` event already reported it.
	await updater.checkForUpdates().catch(() => undefined);
}
