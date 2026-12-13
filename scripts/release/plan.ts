/**
 * Step of `.github/workflows/release.yml`: decides whether the commit `COMMIT_SHA` is published and
 * writes the outputs of the step. It reads GitHub with `gh`, so it needs `GH_TOKEN`.
 */
import {execFileSync} from 'node:child_process';
import {appendFileSync, readFileSync} from 'node:fs';
import {planRelease, type WorkflowJob, type WorkflowRun} from './releasePlan.ts';

const {COMMIT_SHA, GITHUB_REPOSITORY, GITHUB_OUTPUT, GITHUB_STEP_SUMMARY} = process.env;
if (!COMMIT_SHA || !GITHUB_REPOSITORY) throw new Error('COMMIT_SHA and GITHUB_REPOSITORY are needed');

/** Lines that a `jq` filter gives for every page of an address of the API. */
function github(path: string, filter: string): string[] {
	const output = execFileSync('gh', ['api', '--paginate', `repos/${GITHUB_REPOSITORY}/${path}`, '--jq', filter], {encoding: 'utf8'});
	return output.split('\n').filter(Boolean);
}

const version: string = JSON.parse(readFileSync('package.json', 'utf8')).version;
const tags = github('tags?per_page=100', '.[].name');
const runs = github(
	`actions/runs?head_sha=${COMMIT_SHA}&branch=main&per_page=100`,
	// Never a pull request, which can come from a branch of another repository also named `main`.
	'.workflow_runs[] | select(.event == "push" or .event == "workflow_dispatch") | {id, path, status, conclusion} | tojson',
).map((line): WorkflowRun => {
	const run: Omit<WorkflowRun, 'jobs'> = JSON.parse(line);
	const jobs = github(`actions/runs/${run.id}/jobs?per_page=100`, '.jobs[] | {name, conclusion} | tojson').map((job): WorkflowJob => JSON.parse(job));
	return {...run, jobs};
});

const plan = planRelease(version, tags, runs);
console.log(plan);
if (GITHUB_STEP_SUMMARY) appendFileSync(GITHUB_STEP_SUMMARY, `${plan.release ? 'Publishing' : 'Nothing to publish'}: ${plan.reason}.\n`);
if (GITHUB_OUTPUT) {
	const outputs = {version, ...plan};
	appendFileSync(GITHUB_OUTPUT, Object.entries(outputs).map(([name, value]) => `${name}=${value}\n`).join(''));
}
