import {existsSync, readFileSync} from 'node:fs';
import {describe, expect, it} from 'vitest';
import {checkInstallers, compareVersions, INSTALLERS_WORKFLOW, planRelease, REQUIRED_JOBS, REQUIRED_WORKFLOWS, type ReleaseFile, type WorkflowRun} from './releasePlan.ts';

const JOBS = REQUIRED_JOBS.map((name) => ({name, conclusion: 'success'}));
const run = (path: string, id: number, changes: Partial<WorkflowRun> = {}): WorkflowRun => ({
	id, path, status: 'completed', conclusion: 'success', jobs: path === INSTALLERS_WORKFLOW ? JOBS.slice(2) : JOBS.slice(0, 2), ...changes,
});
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

	it.each(REQUIRED_JOBS)('refuses to publish when "%s" was skipped or does not exist, although its workflow passed', (name) => {
		const change = (jobs: WorkflowRun['jobs']) => PASSED.map((passed) => ({...passed, jobs: passed.jobs.filter((job) => job.name !== name).concat(jobs)}));
		expect(() => planRelease('1.1.0', [], change([{name, conclusion: 'skipped'}]))).toThrow(name);
		expect(() => planRelease('1.1.0', [], change([]))).toThrow(name);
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

const installers = (version: string): ReleaseFile[] =>
	['win-x64.exe', 'win-x64.exe.blockmap', 'linux-amd64.deb', 'linux-x86_64.AppImage'].map((name) => ({name: `game-art-downloader-${version}-${name}`, sha512: `hash of ${name}`.replaceAll(' ', '+')}));
const description = (name: string, version: string, files: readonly ReleaseFile[]): ReleaseFile => ({
	name, sha512: '', text: `version: ${version}\nfiles:\n${files.map((file) => `  - url: ${file.name}\n    sha512: ${file.sha512}\n    size: 1\n`).join('')}`,
});

describe('checkInstallers', () => {
	const release = (version: string, channel = 'latest'): ReleaseFile[] => {
		const files = installers(version);
		return [...files, description(`${channel}.yml`, version, files.slice(0, 1)), description(`${channel}-linux.yml`, version, files.slice(2))];
	};

	it('accepts a complete release, and a pre-release with its own channel', () => {
		expect(checkInstallers('1.1.0', release('1.1.0'))).toEqual([]);
		expect(checkInstallers('1.1.0-beta.1', release('1.1.0-beta.1', 'beta'))).toEqual([]);
	});

	it('reports a missing installer', () => {
		expect(checkInstallers('1.1.0', release('1.1.0').slice(1))).toContain('0 .exe files instead of 1');
	});

	it('reports files of another version', () => {
		expect(checkInstallers('1.2.0', release('1.1.0'))).toContain('latest.yml is of the version 1.1.0');
	});

	it('reports an installer that is not the one described: its update would fail', () => {
		const files = release('1.1.0').map((file) => (file.name.endsWith('.exe') ? {...file, sha512: 'other'} : file));
		expect(checkInstallers('1.1.0', files)).toEqual(['latest.yml does not match game-art-downloader-1.1.0-win-x64.exe']);
	});

	it('reports a release that installed copies could not find', () => {
		expect(checkInstallers('1.1.0', release('1.1.0').filter(({name}) => name !== 'latest.yml'))).toEqual(['latest.yml is missing: installed copies would not update']);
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

	it('cannot pass a failed check: no workflow ignores errors', () => {
		for (const path of REQUIRED_WORKFLOWS) expect(readFileSync(path, 'utf8')).not.toMatch(/continue-on-error|\|\| true/);
	});

	it('has the same version in package.json and package-lock.json', () => {
		const {version} = JSON.parse(readFileSync('package.json', 'utf8'));
		const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'));
		expect([lock.version, lock.packages[''].version]).toEqual([version, version]);
	});
});
