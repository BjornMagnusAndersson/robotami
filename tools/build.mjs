/* Build the game.

     npm run build              the live game → docs/
     npm run build -- --preview the preview → preview/ (npm run preview publishes it; tools/preview.mjs)
     npm run build -- --preview=mowing   an idea branch's own preview → preview/, named 'robotami-preview-mowing' (D-079)

   Writes docs/, the installable web app GitHub Pages serves:
     index.html     the small page: the error log (inline, runs first) and links to the game files
     assets/        the game as ES modules split into chunks, the stylesheet and the fonts – every name carries a
                    fingerprint of its content, so a file never changes once published (safe to cache forever)
     sw.js          the offline copy: knows every file of this build and stores them all when installed
     licences.json  the full licence texts of everything the game ships that others made (the grown-up menu's
                    "Leyfi" page, src/ui/licences.js), copied from the packages in node_modules so they stay current
     manifest, icons

   Code splitting: anything the game loads with import() (the physics engine, later the ring) becomes its own chunk,
   downloaded only when first needed – but the service worker still stores it up front, so it works offline.
   The build id is a fingerprint of the page; it names the offline cache and is stamped on every logged error.
   A Content-Security-Policy lets only the game's own files and the page's two inline scripts (by sha256) run;
   'wasm-unsafe-eval' lets the physics engine (WebAssembly) start – our own code is never turned into scripts.

   The physics engine's WebAssembly: Rapier's "compat" package carries it inside its JavaScript as base64 text
   (4.2 MB, 1.66 MB zipped). The build puts the plain .wasm file next to the chunks instead (3.1 MB, 1.18 MB zipped,
   named by its fingerprint like every game file) and lets the package fetch it: a smaller download, and the browser
   compiles it while it arrives. Its name only changes when Rapier does, so updates of the game don't download it again.

   The preview is the same game under another name ('robotami-preview'): its save, settings, error log and offline
   caches are named after it, so on a device that has both (they share one website) it never touches the live game's.
   Its home-screen name and title say "prufa" (test). An idea branch's preview (--preview=<name>) has a name of its
   own as well ('robotami-preview-<name>', "RobotAmI prufa <name>"), so it never touches the main preview's save or
   another idea's either. */
import { build } from 'esbuild';
import { readFileSync, writeFileSync, rmSync, copyFileSync, mkdirSync, cpSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { T } from '../src/text/is.js';
import { ICONS as DRAWINGS } from '../src/ui/icons.js';

const path = f => fileURLToPath(new URL('../' + f, import.meta.url));
const read = f => readFileSync(path(f), 'utf8');
const write = (f, text) => writeFileSync(path(f), text);
const sha = (algo, text) => createHash(algo).update(text);
const pkg = JSON.parse(read('package.json'));
// --preview (the main preview) or --preview=<name> (an idea branch's own preview: lowercase letters, digits and -)
const previewArg = process.argv.find(a => a === '--preview' || a.startsWith('--preview='));
const PREVIEW = previewArg !== undefined;
const IDEA = previewArg?.slice('--preview='.length) ?? '';
if (IDEA && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(IDEA)) throw new Error(`build: a preview's name is lowercase letters, digits and -, not "${IDEA}"`);
const OUT = PREVIEW ? 'preview/' : 'docs/';                       // the folder the built game goes into
// this copy's name: its storage keys and caches start with it
const HOME = !PREVIEW ? 'robotami' : IDEA ? `robotami-preview-${IDEA}` : 'robotami-preview';
const TITLE = !PREVIEW ? 'RobotAmI' : IDEA ? `RobotAmI prufa ${IDEA}` : 'RobotAmI prufa';   // its name on the home screen and the browser tab
const ICONS = ['icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png'];
const WEB_FILES = ['manifest.webmanifest', 'licences.json', ...ICONS];
// what each package the game ships is called on the Leyfi page, and what it does there (a key of T.licences.uses);
// the fonts (@fontsource/…) are named after their package. A new package stops the build until it is named here.
const SHIPPED = { three: ['three.js', 'graphics'], '@dimforge/rapier3d-deterministic-compat': ['Rapier', 'physics'] };

// the game code (src/main.js and everything it imports, three.js included) and the stylesheet with its fonts
rmSync(path(OUT + 'assets'), { recursive: true, force: true });       // old fingerprinted files go away
mkdirSync(path(OUT + 'assets'), { recursive: true });

const RAPIER = 'node_modules/@dimforge/rapier3d-deterministic-compat/dist/';
const wasm = readFileSync(path(RAPIER + 'rapier_wasm3d_bg.wasm'));
const wasmFile = `assets/rapier-${sha('sha256', wasm).digest('hex').slice(0, 10)}.wasm`;
writeFileSync(path(OUT + wasmFile), wasm);
/**
 * esbuild plugin: in Rapier's package, swap the WebAssembly written out as base64 for the address of the .wasm file
 * (next to the chunk, found from the chunk's own address). The package's start-up fetches an address by itself. The
 * build stops if the package no longer looks as expected (a new Rapier version must be checked by hand).
 */
const rapierWasm = {
  name: 'rapier-wasm',
  setup(b) {
    b.onLoad({ filter: /rapier3d-deterministic-compat[\\/]dist[\\/]rapier\.mjs$/ }, args => {
      const source = readFileSync(args.path, 'utf8'), inline = /\w+\.toByteArray\("AGFzbQ[A-Za-z0-9+/=]+"\)(\.buffer)?/g;
      const found = source.match(inline) ?? [];
      if (found.length !== 1) throw new Error(`build: expected Rapier's base64 WebAssembly once, found it ${found.length} times`);
      return { contents: source.replace(inline, `new URL(${JSON.stringify('./' + wasmFile.slice('assets/'.length))}, import.meta.url)`), loader: 'js' };
    });
  },
};

const { metafile } = await build({
  entryPoints: { early: path('src/early.js'), game: path('src/main.js'), app: path('src/app.css') },
  outdir: path(OUT + 'assets'), entryNames: '[name]-[hash]', chunkNames: 'chunk-[hash]', assetNames: '[name]-[hash]',
  bundle: true, format: 'esm', splitting: true, minify: true, metafile: true, loader: { '.woff2': 'file' },
  // safari16: the oldest iPads the game runs on (iPadOS 16, no WebGPU: D-085); it only lowers three.js's class static
  // blocks, which Safari learnt in 16.4 – without that an iPad on 16.0–16.3 couldn't even read the game's code
  target: ['safari16', 'chrome120'], legalComments: 'eof', charset: 'utf8', plugins: [rapierWasm],
});

/** The published name of an output file (docs/assets/x.js → assets/x.js). */
const published = out => out.slice(out.indexOf('assets/'));
const outputs = Object.entries(metafile.outputs).map(([out, info]) => ({ file: published(out), ...info }));
const entry = src => outputs.find(o => o.entryPoint?.endsWith(src));
const early = entry('src/early.js'), game = entry('src/main.js'), css = entry('src/app.css');
// chunks the game needs at once (shared code it and early.js import statically): fetched in parallel with the game itself
const preload = [...new Set([early, game].flatMap(e => e.imports.filter(i => i.kind === 'import-statement').map(i => published(i.path))))];

/** Replace each placeholder exactly once; stop the build if one is missing. */
function stamp(text, swaps) {
  for (const [token, value] of Object.entries(swaps)) {
    if (!text.includes(token)) throw new Error(`build: placeholder ${token} not found`);
    text = text.replace(token, value);
  }
  return text;
}

/** Write a finished file; stop the build if a placeholder was left unfilled in it. */
function writeFinished(f, text) {
  if (/BUILD_ID|'VERSION'|'HOME'/.test(text)) throw new Error(`build: a placeholder was left unfilled in ${f}`);
  write(f, text);
}

const errors = stamp(read('src/errors.js'), { "version: 'VERSION'": `version: '${pkg.version}'`, "const HOME = 'HOME';": `const HOME = '${HOME}';` });
// offline copy of the game; if it can't be set up or its download fails, note it in the error log (RA-A04)
const REGISTER = `if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('sw.js').then(reg =>
  reg.addEventListener('updatefound', () => { const w = reg.installing; w.addEventListener('statechange', () => { if (w.state === 'redundant') RA.report('RA-A04', 'install'); }); })
).catch(e => RA.report('RA-A04', '', e)));`;

/**
 * Put the Icelandic words (src/text/is.js) and the drawings (src/ui/icons.js) into the page's own empty elements that
 * ask for them (data-t="key", data-icon="name"), so the title and the first step of the start ("Sæki skrár…") show at
 * once, before the game's files have arrived. The build stops on a key that doesn't exist or an element it can't fill.
 */
function fillPage(html) {
  const escape = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  let filled = 0;
  const out = html.replace(/(<(\w+)\b[^>]*\sdata-(t|icon)="([\w-]+)"[^>]*>)(<\/\2>)/g, (all, open, tag, kind, key, close) => {
    const value = kind === 't' ? T[key] : DRAWINGS[key];
    if (typeof value !== 'string') throw new Error(`build: the page asks for ${kind === 't' ? 'text' : 'icon'} "${key}", which doesn't exist`);
    filled++;
    return open + (kind === 't' ? escape(value) : value) + close;
  });
  const asked = html.match(/\sdata-(t|icon)="/g)?.length ?? 0;
  if (filled !== asked) throw new Error(`build: ${asked - filled} of the page's data-t / data-icon elements are not empty, so they weren't filled`);
  return out;
}

/** The page: errors.js runs first (it catches problems while the game starts), then early.js (the loading toy: it
    plays while the game's big files are still being read), then the game module. */
const page = `<!doctype html>
<html lang="is">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
<meta name="theme-color" content="#05080d">
<title>${TITLE}</title>
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" type="image/png" sizes="192x192" href="icon-192.png">
<link rel="apple-touch-icon" href="apple-touch-icon.png">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="${TITLE}">
<link rel="stylesheet" href="${css.file}">
${preload.map(f => `<link rel="modulepreload" href="${f}">\n`).join('')}</head>
<body>
${fillPage(read('src/index.html'))}
<script>${errors}</script>
<script type="module" src="${early.file}"></script>
<script type="module" src="${game.file}"></script>
<script>${REGISTER}</script>
</body>
</html>
`;

/** The security rules: the game's own files, plus exactly these inline scripts; nothing from other websites. */
function withSecurityPolicy(html) {
  const hashes = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => `'sha256-${sha('sha256', m[1]).digest('base64')}'`);
  const rules = ["default-src 'self'", `script-src 'self' 'wasm-unsafe-eval' ${hashes.join(' ')}`, "style-src 'self'", "font-src 'self'",
    "img-src 'self' data: blob:", "connect-src 'self'", "worker-src 'self'", "manifest-src 'self'", "object-src 'none'",
    "base-uri 'none'", "form-action 'none'"];
  return html.replace('<meta charset="utf-8">\n', `<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="${rules.join('; ')}">\n`);
}

// the build id: a fingerprint of the page (it names every game file by its own fingerprint, so any change shows)
const id = sha('sha1', page).digest('hex').slice(0, 10);
writeFinished(OUT + 'index.html', withSecurityPolicy(stamp(page, { "build: 'BUILD_ID'": `build: '${id}'` })));
const files = ['./', 'index.html', ...WEB_FILES, ...outputs.map(o => o.file), wasmFile];
writeFinished(OUT + 'sw.js', stamp(read('src/web/sw.js'), { "'HOME-BUILD_ID'": `'${HOME}-${id}'`, 'const FILES = [];': `const FILES = ${JSON.stringify(files)};` }));
write(OUT + '.nojekyll', '');
for (const f of ICONS) copyFileSync(path('src/web/' + f), path(OUT + f));
// the manifest: its home-screen name follows the copy (the preview's icon says "prufa")
const manifest = JSON.parse(read('src/web/manifest.webmanifest'));
write(OUT + 'manifest.webmanifest', JSON.stringify({ ...manifest, name: TITLE, short_name: TITLE }, null, 2) + '\n');
// the licences: every package the game ships (package.json's dependencies), its licence file and NOTICE (when it has
// one) as they are in node_modules
write(OUT + 'licences.json', JSON.stringify(Object.keys(pkg.dependencies).map(licenceOf)) + '\n');

/** One shipped package's entry on the Leyfi page: name, what it does, version, licence id, home page and full text. */
function licenceOf(dep) {
  const dir = `node_modules/${dep}/`, info = JSON.parse(read(dir + 'package.json'));
  const font = dep.startsWith('@fontsource/') && [dep.slice(12).replace(/(^|-)(\w)/g, (_, gap, c) => (gap && ' ') + c.toUpperCase()), 'font'];
  const [name, use] = SHIPPED[dep] ?? font ?? [];
  if (!name) throw new Error(`build: ${dep} is shipped – give it a name in SHIPPED (tools/build.mjs) for the Leyfi page`);
  const texts = ['LICENSE', 'NOTICE'].filter(f => existsSync(path(dir + f))).map(f => read(dir + f).replace(/\r\n?/g, '\n').trim());
  if (!texts.length || !info.license) throw new Error(`build: ${dep} has no licence file or licence id`);
  return { name, use, version: info.version, licence: info.license, home: info.homepage, text: texts.join('\n\n') };
}

// the page about the game (about/: a page to send to people who want to know what it is; not part of the game itself)
rmSync(path(OUT + 'about'), { recursive: true, force: true });
cpSync(path('src/web/about'), path(OUT + 'about'), { recursive: true });

const kb = n => Math.round(n / 1024) + ' KB';
console.log(`${TITLE} ${pkg.version}  build ${id}  → ${OUT}`);
for (const o of outputs) console.log(`  ${o.file.padEnd(48)} ${kb(o.bytes).padStart(8)}${o === game ? '  (game)' : ''}`);
console.log(`  ${wasmFile.padEnd(48)} ${kb(wasm.length).padStart(8)}  (physics engine)`);
