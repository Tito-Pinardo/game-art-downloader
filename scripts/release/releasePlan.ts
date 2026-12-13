/**
 * Decides whether a commit of `main` must be published. Pure functions: `plan.ts` reads GitHub.
 */

/** Workflows that must pass on the commit, by their file. */
export const REQUIRED_WORKFLOWS: readonly string[] = ['.github/workflows/ci.yml', '.github/workflows/installers.yml'];

/** The workflow whose artifacts are the installers. */
export const INSTALLERS_WORKFLOW = '.github/workflows/installers.yml';

/**
 * Jobs without which nothing is published. GitHub gives a run as passed although some job was
 * skipped, so a condition or a deleted job could let an untested version out.
 */
export const REQUIRED_JOBS: readonly string[] = [
	'Types, lint, unit tests and build',
	'End-to-end tests',
	'Build (windows)',
	'Build (linux)',
	'Install on Windows',
	'Install on ubuntu-22.04',
	'Install on ubuntu-24.04',
	'Dependencies on debian:12',
	'Dependencies on debian:13',
	'Dependencies on ubuntu:22.04',
	'Dependencies on ubuntu:24.04',
];

/** A job of a run. */
export interface WorkflowJob {
	readonly name: string;
	readonly conclusion: string | null;
}

/** A run of a workflow, with the names of the GitHub API. */
export interface WorkflowRun {
	readonly id: number;
	readonly path: string;
	readonly status: string;
	readonly conclusion: string | null;
	readonly jobs: readonly WorkflowJob[];
}

export type ReleasePlan =
	| {readonly release: false; readonly reason: string}
	| {readonly release: true; readonly reason: string; readonly tag: string; readonly prerelease: boolean; readonly installersRunId: number};

const VERSION = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/;

/**
 * @param version - Version of `package.json` in the commit.
 * @param tags - Every tag of the repository.
 * @param runs - Runs of the workflows on the commit.
 * @throws When a person must correct something: a malformed version, one lower than a published one,
 * or a check that did not run.
 */
export function planRelease(version: string, tags: readonly string[], runs: readonly WorkflowRun[]): ReleasePlan {
	if (!VERSION.test(version)) throw new Error(`"${version}" is not a version such as 1.2.3 or 1.2.3-beta.1`);
	const tag = `v${version}`;
	if (tags.includes(tag)) return {release: false, reason: `${tag} is already published`};
	const newer = tags.filter((name) => name.startsWith('v') && VERSION.test(name.slice(1))).find((name) => compareVersions(name.slice(1), version) > 0);
	if (newer) throw new Error(`The version ${version} is lower than the published ${newer}`);

	let installersRunId = 0;
	const jobs: WorkflowJob[] = [];
	for (const path of REQUIRED_WORKFLOWS) {
		// The newest run, if the workflow ran more than once on the commit.
		const run = runs.filter((candidate) => candidate.path === path).toSorted((a, b) => b.id - a.id)[0];
		if (run?.status !== 'completed') return {release: false, reason: `${path} has not finished`};
		if (run.conclusion !== 'success') return {release: false, reason: `${path} did not pass (${run.conclusion})`};
		if (path === INSTALLERS_WORKFLOW) installersRunId = run.id;
		jobs.push(...run.jobs);
	}
	const notPassed = REQUIRED_JOBS.filter((name) => !jobs.some((job) => job.name === name && job.conclusion === 'success'));
	if (notPassed.length > 0) throw new Error(`Required checks that did not run: ${notPassed.join(', ')}`);
	return {release: true, reason: `${tag} is new and every check passed`, tag, prerelease: version.includes('-'), installersRunId};
}

/** Order of two versions, as `Array.sort` expects it. A pre-release goes before its version. */
export function compareVersions(a: string, b: string): number {
	const [left, right] = [VERSION.exec(a), VERSION.exec(b)];
	if (!left || !right) throw new Error(`Not a version: ${left ? b : a}`);
	for (const part of [1, 2, 3]) {
		const difference = Number(left[part]) - Number(right[part]);
		if (difference !== 0) return difference;
	}
	if (left[4] === right[4]) return 0;
	if (left[4] === undefined) return 1;
	if (right[4] === undefined) return -1;
	return left[4].localeCompare(right[4], 'en', {numeric: true});
}

/** A file of a release. */
export interface ReleaseFile {
	readonly name: string;
	/** SHA-512 in base64, as electron-builder writes it. */
	readonly sha512: string;
	/** Text of the file, for the update descriptions (`.yml`). */
	readonly text?: string;
}

/**
 * Checks that a release has one installer of each kind, all of its version, and that the
 * descriptions that installed copies read to update themselves name those very files.
 * @returns The problems found; none when the files are right.
 */
export function checkInstallers(version: string, files: readonly ReleaseFile[]): string[] {
	const problems = ['.exe', '.deb', '.AppImage'].flatMap((extension) => {
		const count = files.filter(({name}) => name.endsWith(extension)).length;
		return count === 1 ? [] : [`${count} ${extension} files instead of 1`];
	});

	// A pre-release such as 1.2.0-beta.1 has its own channel: `beta.yml`.
	const channel = /-([0-9A-Za-z]+)/.exec(version)?.[1] ?? 'latest';
	const descriptions = [[`${channel}.yml`, '.exe'], [`${channel}-linux.yml`, '.AppImage']] as const;
	for (const [name, extension] of descriptions) {
		const text = files.find((file) => file.name === name)?.text;
		if (text === undefined) {
			problems.push(`${name} is missing: installed copies would not update`);
			continue;
		}
		const described = /^version: (.+)$/m.exec(text)?.[1];
		if (described !== version) problems.push(`${name} is of the version ${described}`);
		const entries = [...text.matchAll(/- url: (\S+)\s+sha512: (\S+)/g)];
		if (!entries.some(([, url]) => url?.endsWith(extension))) problems.push(`${name} names no ${extension} file`);
		for (const [, url, sha512] of entries) {
			if (files.find((file) => file.name === url)?.sha512 !== sha512) problems.push(`${name} does not match ${url}`);
		}
	}

	const known = new Set<string>(descriptions.map(([name]) => name));
	const foreign = files.filter(({name}) => !known.has(name) && !name.startsWith(`game-art-downloader-${version}-`));
	return [...problems, ...foreign.map(({name}) => `${name} is not of the version ${version}`)];
}
