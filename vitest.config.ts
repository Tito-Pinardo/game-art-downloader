import {defineConfig} from 'vitest/config';

/**
 * Unit tests. Each layer of the architecture (docs/architecture.md §2) is a Vitest project, so one
 * layer can be run on its own: `npm test -- --project providers`. The end-to-end tests of the
 * interface are run by Playwright instead (`playwright.config.ts`, folder `e2e/`).
 */
export default defineConfig({
	test: {
		environment: 'node',
		// Each test starts clean, without the stubs and mocks of the previous one.
		unstubGlobals: true,
		unstubEnvs: true,
		restoreMocks: true,
		projects: [
			{extends: true, test: {name: 'core', include: ['src/core/**/*.test.ts']}},
			{extends: true, test: {name: 'providers', include: ['src/providers/**/*.test.ts']}},
			{extends: true, test: {name: 'infrastructure', include: ['src/infrastructure/**/*.test.ts']}},
			{
				extends: true,
				test: {name: 'ui', include: ['src/features/**/*.test.ts', 'src/shared/**/*.test.ts', 'src/i18n/**/*.test.ts']},
			},
			{extends: true, test: {name: 'proxy', include: ['proxy/**/*.test.ts']}},
			{extends: true, test: {name: 'release', include: ['scripts/**/*.test.ts']}},
			{extends: true, test: {name: 'desktop', include: ['desktop/src/**/*.test.ts']}},
		],
		coverage: {
			provider: 'v8',
			// The TypeScript modules; the end-to-end tests cover the React components (*.tsx).
			include: ['src/**/*.ts', 'proxy/**/*.ts'],
			exclude: ['**/*.test.ts', '**/__fixtures__/**', 'src/testing/**', '**/*.d.ts'],
			reporter: ['text-summary', 'html'],
			reportsDirectory: 'coverage',
			// A little under the coverage of December 2026 (81 % of statements): a change may not lower it much.
			thresholds: {statements: 80, branches: 75, functions: 75, lines: 80},
		},
	},
});
