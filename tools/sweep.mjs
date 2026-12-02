/* The screenshot sweep: one command takes the standard set of pictures of the built game into tools/out/sweep/,
   for a quick look by a person or an AI (open the PNGs with Read). Run npm run build first.

     npm run sweep                 → about 20 pictures, in about 2 minutes

   The set: the title, the shop from the camera's extremes, the paint panel, the build screen (its tray, the round
   menu on a part), the grown-up menu, the test hall while
   driving and from the camera's extremes – in landscape and, shorter, in portrait. The game is loaded once per
   screen shape and walked through like a tour: every stop does a little more and takes its picture, so a stop
   starts from where the one before it ended. Add a picture: one more line in a tour. */
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { openChrome, newPage, waitReady, start, settled, holdDrive, holdGear, orbit, zoom, openBuild } from './browser.mjs';

const OUT = fileURLToPath(new URL('./out/sweep/', import.meta.url));
const LANDSCAPE = [1180, 820], PORTRAIT = [820, 1180];

/** To the test hall (from the shop). */
async function toHall(page) {
  await page.click('#test');
  await settled(page, 'hall');
}

// the tours: per screen size, the stops in order – a picture's name and what to do before it is taken
const TOURS = [
  [LANDSCAPE, [
    ['title', async () => {}],
    ['shop', page => start(page)],
    ['paint-gems', async page => { await page.click('#paintOpen'); await page.click('#paint [data-key="sapphire"]'); }],
    ['paint-stripes', async page => { await page.click('#paint [data-tab="stripe"]'); await page.click('#paint [data-pattern="chevron"]'); }],
    ['menu', async page => { await page.click('#paintOpen'); await holdGear(page); }],
    ['shop-left-far', async page => { await page.click('#menuClose'); await orbit(page, -900, 0); await zoom(page, -8); }],
    ['shop-right-near', async page => { await orbit(page, 1800, 0); await zoom(page, 16); }],
    ['shop-from-above', page => orbit(page, 0, 600)],
    ['shop-from-below', page => orbit(page, 0, -1200)],
    ['build-tray', openBuild],
    ['build-menu', page => page.mouse.click(760, 470)],
    ['hall', toHall],
    ['hall-driving', async page => { await holdDrive(page, 'up', 1500); await holdDrive(page, 'left', 500); await holdDrive(page, 'armDown', 600); await holdDrive(page, 'open', 400); }],
    ['hall-unplugged', async page => { await page.click('#drive .plug[data-wire="0"]'); await holdDrive(page, 'up', 600); }],
    ['hall-at-the-wall', async page => { await page.click('#drive .plug[data-wire="0"]'); await holdDrive(page, 'up', 5000); }],
    ['hall-behind-far', async page => { await orbit(page, -900, 0); await zoom(page, -8); }],
    ['hall-side-near', async page => { await orbit(page, 450, -300); await zoom(page, 16); }],
    ['hall-from-above', page => orbit(page, 0, 900)],
    ['hall-start-again', page => page.click('#reset')],
  ]],
  [PORTRAIT, [
    ['title-portrait', async () => {}],
    ['shop-portrait', page => start(page)],
    ['paint-portrait', async page => { await page.click('#paintOpen'); await page.click('#paint [data-tab="metal"]'); await page.click('#paint [data-slot="metal"][data-key="copper"]'); }],
    ['build-portrait', openBuild],
    ['hall-portrait', toHall],
    ['hall-driving-portrait', async page => { await holdDrive(page, 'up', 1200); await holdDrive(page, 'right', 600); await holdDrive(page, 'armDown', 600); }],
  ]],
];

mkdirSync(OUT, { recursive: true });
const chrome = await openChrome();
try {
  for (const [[width, height], stops] of TOURS) {
    const page = await newPage(chrome.browser, { width, height });
    await page.goto(chrome.url);
    await waitReady(page);
    for (const [name, steps] of stops) {
      await steps(page);
      await page.waitForTimeout(2000);
      await page.screenshot({ path: `${OUT}${name}.png` });
      const codes = await page.evaluate(() => RA.list().map(e => `${e.code} ${e.detail}`));
      console.log(`${name}.png`, codes.length || page.errors.length ? `– errors: ${[...codes, ...page.errors.slice(0, 3)].join(' | ')}` : '');
    }
    await page.context().close();
  }
  console.log(`pictures in ${OUT}`);
} finally { await chrome.close(); }
