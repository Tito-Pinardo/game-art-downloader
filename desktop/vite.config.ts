import {defineConfig} from 'vite';
import {RELEASES_REPOSITORY} from './releasesRepository.mjs';

/**
 * Bundles the main process of the desktop application, with the proxy and the list of supported
 * hosts that it shares with the web application, into one file. Electron and its updater stay outside.
 */
export default defineConfig({
	root: import.meta.dirname,
	publicDir: false,
	define: {'import.meta.env.VITE_RELEASES_REPOSITORY': JSON.stringify(RELEASES_REPOSITORY)},
	ssr: {noExternal: true, external: ['electron', 'electron-updater']},
	build: {
		ssr: 'src/main.ts',
		outDir: 'out',
		target: 'node22',
		rolldownOptions: {output: {entryFileNames: 'main.js'}},
	},
});
