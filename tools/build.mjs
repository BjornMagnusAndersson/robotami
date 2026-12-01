/* Build the game.

     npm run build

   Writes:
     docs/               the installable web app GitHub Pages serves: index.html, sw.js, manifest, icons
     dist/robotami.html  everything in one file (open it directly, no server needed)

   The page is one HTML file: CSS with embedded fonts, errors.js, and the bundled game (src/main.js + three.js).
   The build id is a fingerprint of the page; it names the offline cache and is stamped on every logged error.
   A Content-Security-Policy lets only the page's own scripts run (by sha256). */
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const path = f => fileURLToPath(new URL('../' + f, import.meta.url));
const read = f => readFileSync(path(f), 'utf8');
const write = (f, text) => writeFileSync(path(f), text);
const pkg = JSON.parse(read('package.json'));
const WEB_FILES = ['manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png'];

/** A font file as a data URL, so the page works offline and needs no font server. */
const font = f => 'data:font/woff2;base64,' + readFileSync(path('node_modules/' + f)).toString('base64');

// the game code: src/main.js and everything it imports (three.js included), minified into one script
const { outputFiles } = await build({
  entryPoints: [path('src/main.js')], bundle: true, format: 'iife', minify: true, write: false,
  target: ['safari17', 'chrome120'], legalComments: 'eof', charset: 'utf8',
});
const game = outputFiles[0].text.replace(/<\/script/gi, '<\\/script');     // can't end the <script> tag early

const css = read('src/app.css')
  .replace('url(FONT_EXO2)', `url(${font('@fontsource/exo-2/files/exo-2-latin-700-normal.woff2')})`)
  .replace('url(FONT_NUNITO)', `url(${font('@fontsource/nunito/files/nunito-latin-800-normal.woff2')})`);
const errors = read('src/errors.js').replace("version: 'VERSION'", `version: '${pkg.version}'`);

const WEB_HEAD = `<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" type="image/png" sizes="192x192" href="icon-192.png">
<link rel="apple-touch-icon" href="apple-touch-icon.png">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="RobotAmI">
`;
const REGISTER = `<script>
// offline copy of the game; if it can't be set up, note it in the error log (RA-A04)
if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(e => RA.report('RA-A04', '', e)));
</script>
`;

/** The whole page. web = the GitHub Pages version (manifest, icons, offline service worker). */
function page(web) {
  return `<!doctype html>
<html lang="is">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
<meta name="theme-color" content="#05080d">
<title>RobotAmI</title>
${web ? WEB_HEAD : ''}<style>${css}</style>
</head>
<body>
${read('src/index.html')}
<script>${errors}</script>
<script>${game}</script>
${web ? REGISTER : ''}</body>
</html>
`;
}

/** The security rules: only these exact scripts may run; nothing is loaded from other websites. */
function withSecurityPolicy(html) {
  const hashes = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)]
    .map(m => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`).join(' ');
  const rules = ["default-src 'self'", `script-src ${hashes}`, "style-src 'self' 'unsafe-inline'", 'font-src data:',
    "img-src 'self' data: blob:", "connect-src 'self'", "worker-src 'self'", "manifest-src 'self'", "object-src 'none'",
    "base-uri 'none'", "form-action 'none'"];
  return html.replace('<meta charset="utf-8">\n', `<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="${rules.join('; ')}">\n`);
}

// the build id: a fingerprint of the web page, then stamped into it (and into the single file)
const id = createHash('sha1').update(page(true)).digest('hex').slice(0, 10);
const stamp = html => withSecurityPolicy(html.replace("build: 'BUILD_ID'", `build: '${id}'`));

mkdirSync(path('docs'), { recursive: true });
mkdirSync(path('dist'), { recursive: true });
write('docs/index.html', stamp(page(true)));
write('docs/sw.js', read('src/web/sw.js').replace('BUILD', id));
write('docs/.nojekyll', '');
for (const f of WEB_FILES) copyFileSync(path('src/web/' + f), path('docs/' + f));
const single = stamp(page(false));
write('dist/robotami.html', single);
console.log(`RobotAmI ${pkg.version}  build ${id}  page ${Math.round(single.length / 1024)} KB (game code ${Math.round(game.length / 1024)} KB)`);
