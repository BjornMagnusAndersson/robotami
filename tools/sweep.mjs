/* The screenshot sweep: one command takes the standard set of pictures of the built game into tools/out/sweep/,
   for a quick look (open the PNGs). Run npm run build first.

     npm run sweep                 → about 20 pictures, in about 2 minutes

   The set: the title, the shop from the camera's extremes, the paint panel, the build screen (its tray, the round
   menu on a part), the grown-up menu, the test hall while
   driving and from the camera's extremes – in landscape and, shorter, in portrait. The game is loaded once per
   screen shape and walked through like a tour: every stop does a little more and takes its picture, so a stop
   starts from where the one before it ended. Add a picture: one more line in a tour.

     npm run sweep -- --phone              → the phone tour at every phone size (portrait and landscape), ~5 minutes a size
     npm run sweep -- --size=390x844       → the phone tour at one size

   The phone tour (tools/out/sweep/phone-<w>x<h>/) visits every screen once: the title, the shop with the crate's
   badge (a day with gifts waiting), Hannes's unfolded name, painting, the build tray, a part dragged over the robot,
   the round menu and the info card, wiring with a chosen port, the gift card, the garage (shelf, name machine, share
   code), the grown-up menu, the wipe between
   places and the test hall's buttons. */
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { openChrome, newPage, waitReady, start, settled, holdDrive, holdGear, orbit, zoom, openBuild, sweepSockets } from './browser.mjs';

const OUT = fileURLToPath(new URL('./out/sweep/', import.meta.url));
const LANDSCAPE = [1180, 820], PORTRAIT = [820, 1180];
// phones, upright and sideways: iPhone 14/15, Pro Max, SE, a common Android
const PHONES = [[390, 844], [430, 932], [375, 667], [360, 800]].flatMap(([w, h]) => [[w, h], [h, w]]);
const GIFT_DAY = '2026-12-15';      // a day with gifts waiting in the crate (the phone tour shows the badge and the card)

/** To the test hall (from the shop). */
async function toHall(page) {
  await page.click('#test');
  await settled(page, 'hall');
}

/** Tap the middle of the robot's free part of the screen (beside or above the build tray): the round menu opens on the part there. */
async function tapRobot(page) {
  const { width, height } = page.viewportSize(), tray = await page.locator('#build').boundingBox();
  const [x, y] = width > height ? [(tray.x + tray.width + width) / 2, height * 0.55] : [width / 2, tray.y * 0.6];
  await page.mouse.click(x, y);
}

/** Pick up a claw from the build tray and hold it over the robot, snapped onto a socket (the finger stays down). */
async function holdPart(page) {
  const found = await sweepSockets(page, 'claw');
  const at = [...found.values()][0];
  if (at) await page.mouse.move(...at, { steps: 4 });
}

// the phone tour: every screen once (see the top of this file)
const PHONE_TOUR = [
  ['title', async () => {}],
  ['shop', page => start(page)],
  ['hannes-name', async page => { await page.click('#hannesOrb'); await page.click('#hannesName'); }],     // (on a phone his name shows while he is calm)
  ['paint', async page => { await page.click('#hannesName'); await page.click('#paintOpen'); await page.click('#paint [data-key="sapphire"]'); }],
  ['paint-stripes', async page => { await page.click('#paint [data-tab="stripe"]'); await page.click('#paint [data-pattern="chevron"]'); }],
  ['build-tray', async page => { await page.click('#paintOpen'); await openBuild(page); }],
  ['build-drag', holdPart],
  ['build-menu', async page => { await page.mouse.up(); await page.waitForTimeout(3000); await tapRobot(page); }],
  ['build-info', async page => { if (await page.locator('#buildMenu [data-do="info"]').isVisible()) await page.click('#buildMenu [data-do="info"]'); }],
  ['wires', async page => { await page.click('#buildOpen'); await page.click('#wireOpen'); await page.waitForTimeout(1200); }],
  ['wires-chosen', async page => {              // a tap on the gold ring's middle (rings overlap: the nearest counts)
    const r = await page.locator('.w-port[data-kind="out"]').boundingBox();
    await page.mouse.click(r.x + r.width / 2, r.y + r.height / 2);
  }],
  ['gift', async page => { await page.click('#wireOpen'); await page.click('#crateBadge'); await page.waitForSelector('#giftCard:not([hidden])', { timeout: 20000 }).catch(() => {}); }],
  ['garage', async page => { await page.click('#giftOk'); await page.click('#garageOpen'); }],
  ['garage-name-machine', page => page.click('#garage [data-act="spin"]')],
  ['garage-share', page => page.click('#garage [data-act="share"]')],
  ['menu', async page => { await page.click('#garageOpen'); await holdGear(page); }],
  ['veil', async page => { await page.click('#menuClose'); await page.click('#test'); await page.waitForTimeout(150); }, 0],
  ['hall', page => settled(page, 'hall')],
  ['hall-driving', async page => { await holdDrive(page, 'up', 1200); await holdDrive(page, 'right', 500); await holdDrive(page, 'armDown', 600); }],
  ['hall-dance', async page => { await page.click('#drive .planet[data-planet="moon"]'); await page.click('#toolbox'); await page.click('#dance'); }],
  ['hall-magnifier', page => page.click('#zoom')],
];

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
    ['hall-unplugged', async page => { await page.click('#drive .plug[data-plug="0"]'); await holdDrive(page, 'up', 600); }],
    ['hall-at-the-wall', async page => { await page.click('#drive .plug[data-plug="0"]'); await holdDrive(page, 'up', 5000); }],
    ['hall-behind-far', async page => { await orbit(page, -900, 0); await zoom(page, -8); }],
    ['hall-side-near', async page => { await orbit(page, 450, -300); await zoom(page, 16); }],
    ['hall-from-above', page => orbit(page, 0, 900)],
    ['hall-start-again', page => page.click('#reset')],
    ['hall-magnifier', page => page.click('#zoom')],
  ]],
  [PORTRAIT, [
    ['title-portrait', async () => {}],
    ['shop-portrait', page => start(page)],
    ['paint-portrait', async page => { await page.click('#paintOpen'); await page.click('#paint [data-tab="metal"]'); await page.click('#paint [data-slot="metal"][data-key="copper"]'); }],
    ['build-portrait', async page => { await page.click('#paintOpen'); await openBuild(page); }],
    ['hall-portrait', toHall],
    ['hall-driving-portrait', async page => { await holdDrive(page, 'up', 1200); await holdDrive(page, 'right', 600); await holdDrive(page, 'armDown', 600); }],
  ]],
];

const size = (process.argv.find(a => a.startsWith('--size=')) || '').slice(7);
const phones = size ? [size.split('x').map(Number)] : process.argv.includes('--phone') ? PHONES : [];
const tours = phones.length ? phones.map(s => [s, PHONE_TOUR, `phone-${s.join('x')}/`]) : TOURS;

const chrome = await openChrome();
try {
  for (const [[width, height], stops, folder = ''] of tours) {
    mkdirSync(OUT + folder, { recursive: true });
    const page = await newPage(chrome.browser, { width, height, date: folder ? GIFT_DAY : '' });
    await page.goto(chrome.url);
    await waitReady(page);
    for (const [name, steps, wait = 2000] of stops) {
      await steps(page);
      await page.waitForTimeout(wait);
      await page.screenshot({ path: `${OUT}${folder}${name}.png` });
      const codes = await page.evaluate(() => RA.list().map(e => `${e.code} ${e.detail}`));
      console.log(`${folder}${name}.png`, codes.length || page.errors.length ? `– errors: ${[...codes, ...page.errors.slice(0, 3)].join(' | ')}` : '');
    }
    await page.context().close();
  }
  console.log(`pictures in ${OUT}`);
} finally { await chrome.close(); }
