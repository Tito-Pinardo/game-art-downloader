import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {app, BrowserWindow, dialog, Menu, protocol, session, shell} from 'electron';
import electronUpdater from 'electron-updater';
import {createNodeFetch} from '../../proxy/adapters/nodeFetch.ts';
import {createProxyHandler} from '../../proxy/core/createProxyHandler.ts';
import {LOCAL_PROXY_PATH} from '../../src/config/proxyPath.ts';
import {collectProxyHosts, imageProviders} from '../../src/providers/index.ts';
import {contentTypeOf, resolveSiteFile} from './siteFiles.ts';
import {startUpdates} from './updates.ts';
import {updateTexts} from './updateTexts.ts';

/**
 * Desktop application: the built site in a window, with the proxy inside the process.
 *
 * Both are served on a private scheme instead of a local port, so no other program or web page
 * can reach them, and the origin (and with it the saved preferences) never changes.
 */

const SCHEME = 'app';
/** Where the user downloads a version by hand. The build sets the repository. */
const RELEASES_URL = `https://github.com/${import.meta.env.VITE_RELEASES_REPOSITORY}/releases/latest`;
const ORIGIN = `${SCHEME}://game-art-downloader`;
/** Packaged next to the code; during development, the last `npm run build` of the project. */
const SITE_ROOT = app.isPackaged ? join(app.getAppPath(), 'site') : join(app.getAppPath(), '..', 'dist');

/** Time before looking for a new version: the first search of the user goes first. */
const UPDATE_CHECK_DELAY_MS = 5000;

protocol.registerSchemesAsPrivileged([
	{scheme: SCHEME, privileges: {standard: true, secure: true, supportFetchAPI: true, stream: true}},
]);

const proxy = createProxyHandler({allowedHosts: collectProxyHosts(imageProviders), fetchImpl: createNodeFetch()});

async function serve(request: Request): Promise<Response> {
	const {host, pathname} = new URL(request.url);
	if (`${SCHEME}://${host}` !== ORIGIN) return new Response(null, {status: 404});
	if (pathname === LOCAL_PROXY_PATH) return proxy(request);

	const file = resolveSiteFile(SITE_ROOT, pathname);
	if (!file) return new Response(null, {status: 404});
	try {
		return new Response(await readFile(file), {headers: {'content-type': contentTypeOf(file), 'x-content-type-options': 'nosniff'}});
	} catch {
		return new Response(null, {status: 404});
	}
}

/** Opens a link of the page in the browser of the user. Only web addresses. */
function openInBrowser(url: string): void {
	if (url.startsWith('https://')) void shell.openExternal(url);
}

function createWindow(): BrowserWindow {
	const window = new BrowserWindow({
		width: 1360,
		height: 900,
		minWidth: 380,
		minHeight: 480,
		webPreferences: {contextIsolation: true, nodeIntegration: false, sandbox: true},
	});

	window.webContents.setWindowOpenHandler(({url}) => {
		openInBrowser(url);
		return {action: 'deny'};
	});
	window.webContents.on('will-navigate', (event) => {
		if (event.url.startsWith(`${ORIGIN}/`)) return;
		event.preventDefault();
		openInBrowser(event.url);
	});
	// Electron has no context menu of its own, and links are often pasted with the mouse.
	window.webContents.on('context-menu', (_event, {isEditable, selectionText}) => {
		if (isEditable) Menu.buildFromTemplate([{role: 'cut'}, {role: 'copy'}, {role: 'paste'}, {role: 'selectAll'}]).popup({window});
		else if (selectionText.trim()) Menu.buildFromTemplate([{role: 'copy'}]).popup({window});
	});

	void window.loadURL(`${ORIGIN}/`);
	return window;
}

/** Looks for a newer release. Only Windows and the AppImage can replace themselves. */
function checkForUpdates(window: BrowserWindow): void {
	const isAppImage = Boolean(process.env.APPIMAGE);
	void startUpdates({
		updater: isAppImage ? new electronUpdater.AppImageUpdater() : electronUpdater.autoUpdater,
		canInstall: isAppImage || process.platform === 'win32',
		texts: updateTexts(app.getLocale()),
		ask: async ({message, detail, accept, cancel}) => {
			const options = {type: 'info' as const, message, detail, buttons: [accept, cancel], defaultId: 0, cancelId: 1, noLink: true};
			const {response} = window.isDestroyed() ? {response: 1} : await dialog.showMessageBox(window, options);
			return response === 0;
		},
		openDownloadPage: () => openInBrowser(RELEASES_URL),
	});
}

if (app.requestSingleInstanceLock()) {
	app.on('second-instance', () => {
		const [window] = BrowserWindow.getAllWindows();
		if (window?.isMinimized()) window.restore();
		window?.focus();
	});
	app.on('window-all-closed', () => app.quit());

	void app.whenReady().then(() => {
		Menu.setApplicationMenu(null);
		protocol.handle(SCHEME, serve);
		// The page only needs to write links to the clipboard.
		session.defaultSession.setPermissionRequestHandler((_contents, permission, callback) => callback(permission === 'clipboard-sanitized-write'));
		const window = createWindow();
		if (app.isPackaged) setTimeout(checkForUpdates, UPDATE_CHECK_DELAY_MS, window);
	});
} else {
	app.quit();
}
