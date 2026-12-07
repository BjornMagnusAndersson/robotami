/* Check that the committed live game is whole: every file the committed docs/index.html asks for (its CSS, scripts
   and preloads under assets/) is committed too. On 5 Dec 2026 a test fix committed a half-built docs/ and the live
   game lost its CSS and game script for two days; this catches that at the next `npm run check`.

     npm run check            → runs this after the comment check; exit code 1 if a file is missing

   It reads git's committed copy (HEAD), not the working folder, so a local build in docs/ doesn't hide the problem. */
import { execFileSync } from 'node:child_process';

/** The output of a git command run in the project folder. */
const git = (...args) => execFileSync('git', args, { cwd: new URL('..', import.meta.url), encoding: 'utf8' });

const page = git('show', 'HEAD:docs/index.html');
const asked = [...page.matchAll(/(?:href|src)="(assets\/[^"]+)"/g)].map(m => `docs/${m[1]}`);
const have = new Set(git('ls-tree', '-r', '--name-only', 'HEAD', 'docs/assets').split('\n'));
const missing = asked.filter(f => !have.has(f));

if (missing.length) {
  console.log(`the live game is broken: docs/index.html asks for ${missing.join(', ')} – not committed.`);
  console.log('Restore the last release (git checkout v<last> -- docs) or build and commit all of docs/.');
  process.exit(1);
}
console.log(`the live game's files are all committed (${asked.length})`);
