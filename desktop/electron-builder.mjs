import {readFileSync} from 'node:fs';
import {RELEASES_REPOSITORY} from './releasesRepository.mjs';

/** The version of the application is the one of the main `package.json`. */
const {version} = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

const [owner, repo] = RELEASES_REPOSITORY.split('/');

/**
 * With `UPDATE_TEST=1`, an old version that looks for updates on this computer: `test/update.mjs`
 * checks with it that the application updates itself to the one just built.
 */
const isUpdateTest = process.env.UPDATE_TEST === '1';

/** @type {import('electron-builder').Configuration} */
export default {
	appId: 'io.github.diegodev314.game-art-downloader',
	productName: 'Game Art Downloader',
	extraMetadata: {version: isUpdateTest ? '0.0.1' : version},
	publish: isUpdateTest ? {provider: 'generic', url: 'http://127.0.0.1:47831'} : {provider: 'github', owner, repo},
	directories: {output: isUpdateTest ? 'release-update-test' : 'release', buildResources: 'build'},
	files: ['out/**', 'package.json', {from: '../dist', to: 'site'}],
	extraResources: [{from: '../LICENSE', to: 'LICENSE.txt'}],
	// Names without spaces: GitHub changes them in the files of a release.
	artifactName: 'game-art-downloader-${version}-${os}-${arch}.${ext}',
	// The default AppImage runtime needs FUSE 2, which Ubuntu no longer installs; this one does not.
	toolsets: {appimage: '1.0.3'},
	win: {target: ['nsis']},
	// For the current user, so it asks for no administrator password.
	nsis: {oneClick: false, perMachine: false, allowToChangeInstallationDirectory: true, deleteAppDataOnUninstall: false},
	linux: {
		target: isUpdateTest ? ['AppImage'] : ['deb', 'AppImage'],
		category: 'Graphics',
		executableName: 'game-art-downloader',
		syncDesktopName: true,
		synopsis: 'Download the official art of PlayStation, Nintendo and Steam games',
	},
	deb: {
		// The list of electron-builder plus the sound and graphics buffer libraries, which it leaves
		// out: without them the package installs but the application does not start on a minimal system.
		depends: [
			'libgtk-3-0', 'libnotify4', 'libnss3', 'libxss1', 'libxtst6', 'xdg-utils', 'libatspi2.0-0', 'libuuid1', 'libsecret-1-0',
			'libasound2t64 | libasound2', 'libgbm1',
		],
	},
};
