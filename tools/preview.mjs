// @ts-check
/* Publish the preview: the game as it is on this computer, on its own website, for a grown-up to try before it
   goes live to the player.

     npm run preview

   Builds the preview (tools/build.mjs --preview → preview/), copies it into a local clone of the preview's own
   repository (../RobotAmI-preview-site, cloned the first time) and pushes it there; GitHub Pages serves it about a
   minute later. The live game (docs/ in this repository) is not touched: it changes only with a release.

   Which address depends on the branch this copy of the code is on (D-079):
     main                 https://bjornmagnusandersson.github.io/robotami-preview/          (the main preview)
     idea/mowing          https://bjornmagnusandersson.github.io/robotami-preview/mowing/   (an idea's own preview)
     fix/phone-layout     https://bjornmagnusandersson.github.io/robotami-preview/fix-phone-layout/
   A branch's folder name is its name without "idea/", in lowercase letters, digits and -. Each preview keeps its own
   save, settings and offline copy under its own name ('robotami-preview', 'robotami-preview-mowing' …; D-069), so
   trying an idea never changes the live game's save, the main preview's, or another idea's. Publishing main replaces
   the main preview but leaves every idea's folder as it is; publishing a branch replaces only its own folder.
   An idea that is dropped: delete its folder in ../RobotAmI-preview-site, commit and push there. */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, rmSync, cpSync, readFileSync, copyFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const REPO = 'https://github.com/BjornMagnusAndersson/robotami-preview.git';
const SITE = 'https://bjornmagnusandersson.github.io/robotami-preview/';
const ROOT_FOLDERS = ['assets', 'about'];               // folders the main preview has itself: no branch may be named so
const root = fileURLToPath(new URL('../', import.meta.url));
const built = root + 'preview/';
const clone = fileURLToPath(new URL('../../RobotAmI-preview-site/', import.meta.url));

/** Run a program and show its output; stop the script if it fails. @param {string} cmd @param {string[]} args */
const run = (cmd, args) => execFileSync(cmd, args, { stdio: 'inherit', cwd: root });
/** Run git in the preview's clone and give back what it printed. @param {string[]} args */
const git = args => execFileSync('git', ['-C', clone, ...args], { encoding: 'utf8' }).trim();

/**
 * The preview's folder name for a branch: '' for main (the site's root), else the branch name without "idea/", in
 * lowercase letters, digits and - ('idea/mowing' → 'mowing', 'fix/Phone layout' → 'fix-phone-layout').
 * @param {string} branch
 */
function folderOf(branch) {
  if (branch === 'main') return '';
  const name = branch.replace(/^idea\//, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (!name || name === 'head' || ROOT_FOLDERS.includes(name)) throw new Error(`preview: can't publish branch "${branch}" (check out main or a named branch)`);
  return name;
}

/** True for a folder in the clone that holds an idea's preview (a whole game of its own: it has its offline copy). @param {string} name */
const isIdea = name => existsSync(clone + name + '/sw.js');

const branch = execFileSync('git', ['-C', root, 'rev-parse', '--abbrev-ref', 'HEAD'], { encoding: 'utf8' }).trim();
const folder = folderOf(branch);
run(process.execPath, ['tools/build.mjs', folder ? `--preview=${folder}` : '--preview']);
if (!existsSync(clone)) run('git', ['clone', REPO, clone]);
git(['pull', '--ff-only']);

// the preview's place becomes exactly the new build (files of older builds go away; the git history stays): for main
// everything at the root except the ideas' folders, for an idea only its own folder
const into = clone + (folder ? folder + '/' : '');
if (folder) rmSync(into, { recursive: true, force: true });
else for (const name of readdirSync(clone)) if (name !== '.git' && !isIdea(name)) rmSync(clone + name, { recursive: true, force: true });
mkdirSync(into, { recursive: true });
cpSync(built, into, { recursive: true });
copyFileSync(root + '.gitattributes', clone + '.gitattributes');   // the same line endings as here (the page's script hashes need its exact bytes)

const pkg = JSON.parse(readFileSync(root + 'package.json', 'utf8'));
const id = readFileSync(built + 'index.html', 'utf8').match(/build: '([0-9a-f]{10})'/)?.[1];
const where = SITE + (folder ? folder + '/' : '');
git(['add', '-A']);
if (!git(['status', '--porcelain'])) console.log('The preview is already this build – nothing to publish.');
else {
  git(['commit', '-q', '-m', `Preview ${folder || 'main'} ${pkg.version} (build ${id})`]);
  git(['push', '-q', 'origin', 'HEAD']);
  console.log(`Preview ${folder || 'main'} ${pkg.version} (build ${id}) published: ${where} (live in about a minute)`);
}
