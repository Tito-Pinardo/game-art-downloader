/** Checks the files of a release: `node scripts/release/check-installers.ts <version> <folder>`. */
import {createHash} from 'node:crypto';
import {readdirSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import {checkInstallers} from './releasePlan.ts';

const [version, folder] = process.argv.slice(2);
if (!version || !folder) throw new Error('Give the version and the folder of the installers');
const files = readdirSync(folder).map((name) => {
	const bytes = readFileSync(join(folder, name));
	return {name, sha512: createHash('sha512').update(bytes).digest('base64'), ...(name.endsWith('.yml') ? {text: bytes.toString('utf8')} : {})};
});
const problems = checkInstallers(version, files);
if (problems.length > 0) throw new Error(problems.join('\n'));
console.log(`The installers of ${version} are complete`);
