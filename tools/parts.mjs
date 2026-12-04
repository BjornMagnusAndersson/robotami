/* Contact sheet of the part catalogue, to look at the parts (open the PNG with Read afterwards).

     npm run parts                         → tools/parts.png: every part and the starter robot
     npm run parts -- mover                → only one family (brain, power, chassis, mover, tool, sensor, look)
     npm run parts -- robot --out=tools/robot.png   → the starter robot alone, bigger
     npm run parts -- stripes              → the starter robot in every stripe pattern
     npm run parts -- builds               → the example robots built from wheels and bodies (tools/builds.mjs)
     npm run parts -- spacers              → robots with parts that would sink into their parent, on their spacers
     npm run parts -- cables               → robots with their cables, front, side and back: the starter, the example
                                             builds and a few weird fuzz robots (--robots=starter,crane,fuzz:1:9,test:crane picks them;
                                             test: a robot made for the tests, tools/test/robots.mjs)
     npm run parts -- claw --px=500        → bigger cells (pixels per cell), to look closer

   Bundles tools/parts-page.js (it uses the game's own renderer, paints and shapes) into tools/out/parts/ – a local
   folder that is never published – then draws it in real Chrome and saves a screenshot. */
import { build } from 'esbuild';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { openChrome, newPage } from './browser.mjs';
import '../src/parts/index.js';
import { starterRobot } from '../src/parts/starter.js';
import { BUILDS } from './builds.mjs';
import { randomRobot } from './fuzz.mjs';
import { ROBOTS } from './test/robots.mjs';

const OUT = fileURLToPath(new URL('./out/parts/', import.meta.url));
const only = process.argv.slice(2).find(a => !a.startsWith('--'));
const out = (process.argv.find(a => a.startsWith('--out=')) || '').slice(6) || 'tools/parts.png';
const px = (process.argv.find(a => a.startsWith('--px=')) || '').slice(5);
const picked = (process.argv.find(a => a.startsWith('--robots=')) || '').slice(9) || ['starter', ...Object.keys(BUILDS), 'fuzz:1:9', 'fuzz:1:15', 'fuzz:1:42'].join();

await build({
  entryPoints: [fileURLToPath(new URL('./parts-page.js', import.meta.url))], outfile: OUT + 'page.js',
  bundle: true, format: 'esm', target: ['chrome120'], logLevel: 'warning',
});
// the robots of the cable sheet, as saved-robot data
writeFileSync(OUT + 'robots.json', JSON.stringify(picked.split(',').map(label => ({
  label, data: label === 'starter' ? starterRobot() : label.startsWith('fuzz:') ? randomRobot(label.slice(5)).data
    : label.startsWith('test:') ? ROBOTS[label.slice(5)]() : BUILDS[label](),
}))));
writeFileSync(OUT + 'index.html', `<!doctype html><meta charset="utf-8"><title>RobotAmI parts</title>
<style>body{margin:0;background:#0a121b;font:600 13px system-ui,sans-serif;color:#9fd9ef}
div{position:absolute;left:10px;text-shadow:0 1px 2px #000}#stage canvas{display:block}</style>
<body><span id="stage"></span><script type="module" src="page.js"></script>`);

const chrome = await openChrome(OUT);
try {
  const page = await newPage(chrome.browser, { width: only === 'cables' && px ? 4 * px : 1500, height: 900 });
  const ask = new URLSearchParams({ ...(only && { only }), ...(px && { px }) }).toString();
  await page.goto(chrome.url + (ask ? `?${ask}` : ''));
  await page.waitForFunction(() => document.body.dataset.done, null, { timeout: 120000 });
  await page.locator('#stage').screenshot({ path: out });
  console.log(out, await page.evaluate(() => document.body.dataset.done), page.errors.length ? page.errors.slice(0, 5) : '');
} finally { await chrome.close(); }
