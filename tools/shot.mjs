/* Screenshot the built game, to look at it (open the PNG with Read afterwards). Run npm run build first.

     npm run shot                                 → tools/shot.png after the game is ready + 4 s
     npm run shot -- --wait=8000 --size=1366x1024 --webgl --start --drag=-600,0 --zoom=5 --menu --out=tools/x.png

   --webgl forces the WebGL 2 fallback; --fps shows the live speed display; --tier=ultra (high, medium, low) holds that
   quality tier (a new device starts at medium otherwise); --start presses "Byrja" (and skips the
   opening show with a tap); --show presses "Byrja" and lets the opening show play (--wait=2500 is the middle of it;
   --calm turns reduced motion on for the page); --hall presses "Byrja" and then "Prófa" (the test hall); --hold=key:ms,key:ms… then holds drive buttons one after
   the other (keys: up down left right armUp armDown open close boost); --unplug=i taps plug ring i (before the holds);
   --dance=ms taps the dance button (after the holds) and lets the robot dance that long;
   --drag=dx,dy orbits the camera by dragging that many pixels;
   --zoom=N scrolls N steps closer (negative: further away);
   --name taps Hannes's name (it unfolds into its words; use with --start); --menu opens the grown-up menu (answering
   its gate's sum); --gate holds the gear and leaves the gate's sum unanswered;
   --wires presses "Byrja" and then "Víra" (wiring mode: the robot as a hologram, its ports and cables);
   --do="#paintOpen;@380,400;[data-key=ruby]" taps things in order after the start, half a second apart: a CSS selector
   taps that element, @x,y taps that point of the screen (e.g. a part of the robot).
   --date=2026-12-15 moves the page's clock to that day (the game then shows the gifts waiting on it).
   --build opens the build screen ("Smíða", after --start) and waits for the tray's pictures; --drag-part=id then picks
   that part up and holds it over the robot, snapped onto a socket (--socket=n:socket chooses which; none: floating free), for the picture.
   --robot=name puts another robot on the pad: an example build from tools/builds.mjs (crane, plateCar … hungryCar, lightningCar …) or a weird
   fuzz robot (fuzz:1:23, see tools/fuzz.mjs).
   --robots=N fills the garage with N robots first (new robots on every base and copies of the starter robot, each in
   its own colours and with a name); --garage presses "Byrja" and opens the garage ("Bílskúr"), and waits until every
   card has its picture.
   --diary writes a sample play diary first and, with --menu, scrolls the grown-up menu down to it (Dagbók).
   Prints any logged error codes; with --menu also the version, graphics backend, quality tier and fps. */
import { openChrome, newPage, waitReady, start, settled, holdDrive, holdGear, orbit, zoom, openBuild, sweepSockets } from './browser.mjs';
import '../src/parts/index.js';
import { freshState, KEY } from '../src/core/save.js';
import { starterRobot } from '../src/parts/starter.js';
import { bases, newRobot } from '../src/workshop/garage.js';
import { withPaint } from '../src/workshop/repaint.js';
import { BUILDS, POWER_BUILDS } from './builds.mjs';
import { randomRobot } from './fuzz.mjs';

const COATS = ['ruby', 'sapphire', 'amethyst', 'citrine', 'turquoise', 'onyx', 'pearl', 'garnet', 'emerald', 'topaz', 'aquamarine', 'rose-quartz'];
const NAMES = ['Bolta-Bjartur', 'Skrúfu-Sóley', 'Neista-Kalli', 'Króm-Lóa', 'Túrbó-Tóti', 'Gír-Gunna', 'Segul-Siggi', 'Píp-Palli', 'Þrumu-Rúna', 'Kubba-Dóri', 'Stál-Stína', 'Vél-Valdi'];

/** n robots for the garage: the bases first (each with a brain), then copies of the starter robot, all in other coats. */
function garageOf(n) {
  return Array.from({ length: n }, (_, i) => {
    const robot = i < bases().length ? newRobot(bases()[i].id, { id: '', name: '' }) : starterRobot();
    return { ...withPaint(robot, robot.parts.map(p => p.n), { main: COATS[i % COATS.length] }), id: `r${String(i).padStart(3, '0')}`, name: NAMES[i % NAMES.length] };
  });
}

// a sample play diary for --diary: two days as the game would note them (src/core/diary.js)
const DIARY = { v: 1, days: [
  { day: '2026-11-30', notes: { 'session:': [1, '16:02'], 'time:shop': [540, '16:12'], 'time:hall': [260, '16:16'], 'partOn:arm-short': [1, '16:05'], 'squares:': [84, '16:16'], 'dance:': [2, '16:15'], 'tipped:': [1, '16:14'] } },
  { day: '2026-12-01', notes: {
    'session:': [2, '17:40'], 'time:shop': [1310, '18:05'], 'time:hall': [505, '18:10'], 'time:build': [640, '17:58'], 'time:wires': [14, '18:00'],
    'partOn:servo-disk': [1, '17:44'], 'partOn:arm-long': [2, '17:47'], 'partOn:claw': [1, '17:50'], 'partOff:arm-long': [1, '17:52'], 'wire:': [2, '18:01'],
    'paint:': [6, '17:56'], 'undo:': [7, '17:53'], 'robotNew:': [1, '17:41'], 'robotNamed:': [1, '17:42'], 'squares:': [143, '18:10'], 'goal:': [1, '18:08'],
    'missed:claw': [2, '17:49'], 'undoStorm:': [1, '17:53'], 'quickExit:wires': [2, '18:00'], 'noPower:servo': [3, '18:06'], 'heavy:': [2, '18:07'],
    'armLimit:up': [1, '18:07'], 'told:ports': [1, '17:51'], 'helpAgain:build': [1, '17:48'],
  } },
] };

const arg = (name, fallback) => (process.argv.find(a => a.startsWith(`--${name}=`)) || '').slice(name.length + 3) || fallback;
const flag = name => process.argv.includes(`--${name}`);
const [width, height] = arg('size', '1180x820').split('x').map(Number);
const out = arg('out', 'tools/shot.png');

const chrome = await openChrome();
try {
  const page = await newPage(chrome.browser, { width, height, date: arg('date') });
  const query = [flag('webgl') && 'webgl', flag('fps') && 'fps', arg('tier') && `tier=${arg('tier')}`].filter(Boolean).join('&');
  if (flag('calm')) await page.emulateMedia({ reducedMotion: 'reduce' });
  if (arg('robots') || arg('robot')) {                   // the save is written from another page of the site, before the game opens
    await page.goto(chrome.url + 'manifest.webmanifest');
    const one = arg('robot')?.startsWith('fuzz:') ? randomRobot(arg('robot').slice(5)).data : (BUILDS[arg('robot')] ?? POWER_BUILDS[arg('robot')])?.();
    const state = { ...freshState(), robots: arg('robot') ? [{ ...one, id: 'r000', name: 'Prufa' }] : garageOf(Number(arg('robots'))) };
    await page.evaluate(([key, text]) => { localStorage.clear(); localStorage.setItem(key, text); }, [KEY, JSON.stringify(state)]);
  }
  if (flag('diary')) {                                   // a sample diary, written the same way
    await page.goto(chrome.url + 'manifest.webmanifest');
    await page.evaluate(text => localStorage.setItem('robotami.diary', text), JSON.stringify(DIARY));
  }
  await page.goto(chrome.url + (query ? '?' + query : ''));
  await waitReady(page);
  if (flag('start') || flag('hall') || flag('show') || flag('wires') || flag('garage')) await start(page, flag('show'));
  if (flag('garage')) {
    await page.click('#garageOpen');
    await page.waitForFunction(() => [...document.querySelectorAll('#garage .gr-card:not(.gr-unknown) img')].every(img => !img.hidden && img.complete), null, { timeout: 60000 }).catch(() => {});
  }
  if (flag('wires')) {
    await page.waitForTimeout(800);                      // the camera ends its glide out from the opening show first
    await page.click('#wireOpen');
  }
  if (flag('hall')) {
    await page.click('#test');
    await settled(page, 'hall');
  }
  if (arg('unplug')) await page.click(`#drive .plug[data-wire="${arg('unplug')}"]`);
  for (const [key, ms] of (arg('hold', '') ? arg('hold').split(',') : []).map(h => h.split(':'))) await holdDrive(page, key, Number(ms));
  if (arg('dance')) {
    await page.click('#dance');
    await page.waitForTimeout(Number(arg('dance')));
  }
  if (flag('name')) await page.click('#hannesName');
  if (flag('build') || arg('drag-part')) await openBuild(page);
  for (const step of arg('do', '').split(';').filter(Boolean)) {
    if (step.startsWith('@')) await page.mouse.click(...step.slice(1).split(',').map(Number)); else await page.click(step);
    await page.waitForTimeout(500);
  }
  const [dx, dy] = arg('drag', '0,0').split(',').map(Number);
  if (dx || dy) await orbit(page, dx, dy);
  await zoom(page, Number(arg('zoom', 0)));
  if (arg('drag-part')) {
    const found = await sweepSockets(page, arg('drag-part'));
    const at = arg('socket') === 'none' ? [width * 0.62, height * 0.2] : found.get(arg('socket')) ?? [...found.values()][0];
    console.log('sockets:', [...found.keys()].join(' '));
    if (at) await page.mouse.move(...at, { steps: 4 });
  }
  await page.waitForTimeout(Number(arg('wait', 4000)));
  if (flag('menu') || flag('gate')) await holdGear(page, { answer: flag('menu') });
  if (flag('diary')) await page.locator('#diaryDays').evaluate(el => el.previousElementSibling.previousElementSibling.scrollIntoView());
  await page.screenshot({ path: out });
  const info = await page.evaluate(() => ({ menu: document.getElementById('menuInfo').textContent, errors: RA.list().map(e => `${e.code} ${e.detail} ${e.msg}`) }));
  console.log(out, '|', await page.evaluate(() => document.getElementById('status').textContent) || 'ready', flag('menu') ? '| ' + info.menu : '',
    flag('fps') ? '| ' + await page.evaluate(() => document.getElementById('fps')?.textContent) : '');
  console.log('errors:', info.errors.length ? info.errors : 'none', page.errors.length ? page.errors.slice(0, 5) : '');
} finally { await chrome.close(); }
