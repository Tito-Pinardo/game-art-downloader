/** Checks the files of a release: `node scripts/release/check-installers.ts <version> <folder>`. */
import {readdirSync} from 'node:fs';
import {checkInstallers} from './releasePlan.ts';

const [version, folder] = process.argv.slice(2);
if (!version || !folder) throw new Error('Give the version and the folder of the installers');
const problems = checkInstallers(version, readdirSync(folder));
if (problems.length > 0) throw new Error(problems.join('\n'));
console.log(`The installers of ${version} are complete`);
