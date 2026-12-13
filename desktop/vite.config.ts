import {defineConfig} from 'vite';

/**
 * Bundles the main process of the desktop application, with the proxy and the list of supported
 * hosts that it shares with the web application, into one file. Only Electron stays outside.
 */
export default defineConfig({
	root: import.meta.dirname,
	publicDir: false,
	ssr: {noExternal: true, external: ['electron']},
	build: {
		ssr: 'src/main.ts',
		outDir: 'out',
		target: 'node22',
		rolldownOptions: {output: {entryFileNames: 'main.js'}},
	},
});
