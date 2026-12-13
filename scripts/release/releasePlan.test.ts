import {existsSync, readFileSync} from 'node:fs';
import {describe, expect, it} from 'vitest';
import {checkInstallers, compareVersions, INSTALLERS_WORKFLOW, planRelease, REQUIRED_WORKFLOWS, type WorkflowRun} from './releasePlan.ts';

const run = (path: string, id: number, changes: Partial<WorkflowRun> = {}): WorkflowRun => ({id, path, status: 'completed', conclusion: 'success', ...changes});
const CI = '.github/workflows/ci.yml';
const PASSED = [run(CI, 1), run(INSTALLERS_WORKFLOW, 2)];

describe('planRelease', () => {
	it('publishes a new version when every workflow passed', () => {
		expect(planRelease('1.1.0', ['v1.0.0', 'other'], PASSED)).toMatchObject({release: true, tag: 'v1.1.0', prerelease: false, installersRunId: 2});
	});

	it('marks a pre-release', () => {
		expect(planRelease('1.1.0-beta.1', ['v1.0.0'], PASSED)).toMatchObject({release: true, prerelease: true});
	});

	it('does nothing when the version is already published', () => {
		expect(planRelease('1.0.0', ['v1.0.0'], PASSED)).toMatchObject({release: false});
	});

	it.each([
		['has not started', [run(CI, 1)]],
		['is still running', [run(CI, 1), run(INSTALLERS_WORKFLOW, 2, {status: 'in_progress', conclusion: null})]],
		['failed', [run(CI, 1, {conclusion: 'failure'}), run(INSTALLERS_WORKFLOW, 2)]],
		['was cancelled', [run(CI, 1), run(INSTALLERS_WORKFLOW, 2, {conclusion: 'cancelled'})]],
	])('does not publish when a workflow %s', (_case, runs) => {
		expect(planRelease('1.1.0', [], runs)).toMatchObject({release: false});
	});

	it('looks at the newest run of each workflow', () => {
		expect(planRelease('1.1.0', [], [run(CI, 1), run(CI, 3, {conclusion: 'failure'}), run(INSTALLERS_WORKFLOW, 2)])).toMatchObject({release: false});
		expect(planRelease('1.1.0', [], [run(CI, 1, {conclusion: 'failure'}), run(CI, 3), run(INSTALLERS_WORKFLOW, 2)])).toMatchObject({release: true});
	});

	it('refuses a lower or malformed version', () => {
		expect(() => planRelease('1.0.9', ['v1.0.10'], PASSED)).toThrow('lower');
		expect(() => planRelease('1.1', [], PASSED)).toThrow('not a version');
		expect(() => planRelease('1.0.0\nrelease=true', [], PASSED)).toThrow('not a version');
	});
});

describe('compareVersions', () => {
	it('orders numbers as numbers and pre-releases before their version', () => {
		const ordered = ['1.0.0-beta.2', '1.0.0-beta.10', '1.0.0', '1.0.9', '1.0.10', '1.1.0', '2.0.0'];
		expect(ordered.toReversed().toSorted(compareVersions)).toEqual(ordered);
	});
});

describe('checkInstallers', () => {
	const files = ['win-x64.exe', 'linux-amd64.deb', 'linux-x86_64.AppImage'].map((name) => `game-art-downloader-1.1.0-${name}`);

	it('accepts one installer of each kind', () => {
		expect(checkInstallers('1.1.0', files)).toEqual([]);
	});

	it('reports missing installers and other versions', () => {
		expect(checkInstallers('1.1.0', files.slice(1))).toEqual(['0 .exe files instead of 1']);
		expect(checkInstallers('1.2.0', files)).toHaveLength(3);
	});
});

describe('repository', () => {
	it('has the required workflows, and the release waits for them by their name', () => {
		const release = readFileSync('.github/workflows/release.yml', 'utf8');
		for (const path of REQUIRED_WORKFLOWS) {
			expect(existsSync(path)).toBe(true);
			const name = /^name: (.+)$/m.exec(readFileSync(path, 'utf8'))?.[1];
			expect(/workflows: \[(.+)\]/.exec(release)?.[1]?.split(', ')).toContain(name);
		}
	});

	it('has the same version in package.json and package-lock.json', () => {
		const {version} = JSON.parse(readFileSync('package.json', 'utf8'));
		const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'));
		expect([lock.version, lock.packages[''].version]).toEqual([version, version]);
	});
});
