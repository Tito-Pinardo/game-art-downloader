/**
 * Decides whether a commit of `main` must be published. Pure functions: `plan.ts` reads GitHub.
 */

/** Workflows that must pass on the commit, by their file. */
export const REQUIRED_WORKFLOWS: readonly string[] = ['.github/workflows/ci.yml', '.github/workflows/installers.yml'];

/** The workflow whose artifacts are the installers. */
export const INSTALLERS_WORKFLOW = '.github/workflows/installers.yml';

/** A run of a workflow, with the names of the GitHub API. */
export interface WorkflowRun {
	readonly id: number;
	readonly path: string;
	readonly status: string;
	readonly conclusion: string | null;
}

export type ReleasePlan =
	| {readonly release: false; readonly reason: string}
	| {readonly release: true; readonly reason: string; readonly tag: string; readonly prerelease: boolean; readonly installersRunId: number};

const VERSION = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/;

/**
 * @param version - Version of `package.json` in the commit.
 * @param tags - Every tag of the repository.
 * @param runs - Runs of the workflows for the push of the commit.
 * @throws When the version is malformed or lower than a published one: a mistake to correct.
 */
export function planRelease(version: string, tags: readonly string[], runs: readonly WorkflowRun[]): ReleasePlan {
	if (!VERSION.test(version)) throw new Error(`"${version}" is not a version such as 1.2.3 or 1.2.3-beta.1`);
	const tag = `v${version}`;
	if (tags.includes(tag)) return {release: false, reason: `${tag} is already published`};
	const newer = tags.filter((name) => name.startsWith('v') && VERSION.test(name.slice(1))).find((name) => compareVersions(name.slice(1), version) > 0);
	if (newer) throw new Error(`The version ${version} is lower than the published ${newer}`);

	let installersRunId = 0;
	for (const path of REQUIRED_WORKFLOWS) {
		// The newest run, if the workflow ran more than once on the commit.
		const run = runs.filter((candidate) => candidate.path === path).toSorted((a, b) => b.id - a.id)[0];
		if (run?.status !== 'completed') return {release: false, reason: `${path} has not finished`};
		if (run.conclusion !== 'success') return {release: false, reason: `${path} did not pass (${run.conclusion})`};
		if (path === INSTALLERS_WORKFLOW) installersRunId = run.id;
	}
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

/**
 * Checks that a release has exactly one installer of each kind, all of its version.
 * @returns The problems found; none when the files are right.
 */
export function checkInstallers(version: string, files: readonly string[]): string[] {
	const problems = ['.exe', '.deb', '.AppImage'].flatMap((extension) => {
		const count = files.filter((file) => file.endsWith(extension)).length;
		return count === 1 ? [] : [`${count} ${extension} files instead of 1`];
	});
	const foreign = files.filter((file) => !file.startsWith(`game-art-downloader-${version}-`));
	return [...problems, ...foreign.map((file) => `${file} is not of the version ${version}`)];
}
