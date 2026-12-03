/* The slow-iPad test mode (M2-PLAN, D-085): the game on the player's iPad as near as this PC gets (tools/browser.mjs
   OLD_IPAD: its screen at 2 screen pixels per CSS pixel, Safari 16's gaps – no WebGPU, no modulepreload, every program
   linked while the page waits – and the processor slowed 5 times). Not a replacement for the iPad: a net under it.
   npm test runs it after the smoke test. Run npm run build first.

   1. The start: the old iPad is told apart (WebGL 2, 'floor' with 'low' as its ceiling, no self-restart), the start is
      done within START_S, and its loading bar never stands still longer than BAR_S; then "Byrja" and the test hall.
   2. Locking and waking the iPad (iPadOS 16 loses the graphics then): the page goes out of view, its WebGL context is
      lost, the page comes back and the context with it. The game builds its graphics again in place within REGAIN_S –
      no reload, still in the hall, the same tier, RA-G02 the only code – and the robot still drives.
   3. The grown-up menu's info line says what the family's photo needs (old Safari, half floats, CPU ms, draws, losses).
   4. A quality tier change while he drives (B-054: the new pipeline's warm-up stopped the game, so a held button did
      nothing): on a quick PC page the processor is slowed so much that the tier drops (medium → low, a new pipeline);
      a drive button held while it warms up still drives.
   Prints PASS/FAIL lines and ALL PASSED at the end; exit code 1 on any failure. */
import { openChrome, newPage, start, settled, holdDrive, holdGear, OLD_IPAD } from './browser.mjs';
import { T } from '../src/text/is.js';

const START_S = 150;      // the start on the slowed page (≈ 65 s measured on the owner's PC)
// the longest the loading bar may stand still during it. On this PC one stall stays (≈ 25 s at the effects' first
// drawing): Chrome's graphics layer on Windows (ANGLE on Direct3D 11) turns programs into Direct3D shaders only when
// they first draw, and the page waits for all of them at the frame's first read-back – profiled, it is not linking.
// Safari 16 pays for each program as it is linked, and those are now built one per frame (settle, src/gfx/line.js).
const BAR_S = 35;
const REGAIN_S = 60;      // building the graphics again after the lock (≈ 20 s measured)

let fails = 0;
/** Print one check's result. */
function ok(cond, msg) { fails += cond ? 0 : 1; console.log((cond ? 'PASS ' : 'FAIL ') + msg); }

/** The error codes the page logged. */
const codes = page => page.evaluate(() => RA.list().map(e => e.code));
/** The squares the robot has driven (the hall's meter). */
const squares = page => page.locator('#odometer').getAttribute('data-squares').then(Number);
/** The ?fps line (renderer · tier/ceiling · fps …). */
const speed = page => page.evaluate(() => document.getElementById('fps').textContent);

/** Make the page look out of view (hidden = true: the iPad locked) or in view again, as the browser tells a page. */
const inView = (page, shown) => page.evaluate(v => {
  for (const [name, value] of [['hidden', !v], ['visibilityState', v ? 'visible' : 'hidden']]) Object.defineProperty(document, name, { configurable: true, get: () => value });
  document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
}, shown);

const chrome = await openChrome();
try {
  // 1. the start
  const page = await newPage(chrome.browser, OLD_IPAD);
  await page.addInitScript(() => {
    // when the loading bar first and last moved (ms from the page's opening: before the first, the game's files are
    // read – the page can show nothing then), the longest it stood still after that and where (the title's words
    // before and after)
    window.bar = { first: 0, last: 0, still: 0, words: '' };
    addEventListener('DOMContentLoaded', () => {
      let said = document.getElementById('status').textContent;
      new MutationObserver(() => {
        const now = performance.now(), words = document.getElementById('status').textContent;
        if (!bar.first) bar.first = now;
        else if (now - bar.last > bar.still) Object.assign(bar, { still: now - bar.last, words: `${said} → ${words} at ${(now / 1000).toFixed(0)} s` });
        bar.last = now;
        said = words;
      }).observe(document.getElementById('warmth'), { attributes: true, attributeFilter: ['style'] });
    });
  });
  const began = Date.now();
  await page.goto(chrome.url + '?fps');
  await page.waitForFunction(() => document.body.classList.contains('ready') || document.body.classList.contains('failed'), null, { timeout: START_S * 1000, polling: 500 }).catch(() => {});
  const startS = (Date.now() - began) / 1000, { first, still, words } = await page.evaluate(() => bar), barStill = still / 1000;
  ok(await page.evaluate(() => document.body.classList.contains('ready')) && startS < START_S, `the slow start is done in ${startS.toFixed(0)} s (under ${START_S})`);
  ok(barStill < BAR_S, `once the game's files are read (${(first / 1000).toFixed(0)} s) its loading bar never stands still longer than ${barStill.toFixed(1)} s (under ${BAR_S}; ${words})`);
  await page.waitForTimeout(1500);
  ok(/^WebGL 2 · floor\/low /.test(await speed(page)), `the old iPad is told apart: WebGL 2, 'floor', climbing no higher than 'low' (${await speed(page)})`);
  ok((await codes(page)).length === 0 && page.errors.length === 0, `no self-restart, no error codes or console errors (${await codes(page)} ${page.errors.slice(0, 2)})`);
  await start(page);
  await page.click('#test');
  await settled(page, 'hall');
  ok((await codes(page)).length === 0, `the test hall opens (${await codes(page)})`);

  // 2. lock and wake
  await page.evaluate(() => { window.stayed = true; });       // gone if the page reloads
  const tier = (await speed(page)).split(' · ')[1];
  await inView(page, false);
  await page.evaluate(() => {
    const gl = document.querySelector('#stage canvas').getContext('webgl2');
    window.loser = gl.getExtension('WEBGL_lose_context');
    loser.loseContext();
  });
  await page.waitForTimeout(1000);
  const woken = Date.now();
  await inView(page, true);
  await page.waitForTimeout(500);
  await page.evaluate(() => loser.restoreContext());
  await page.waitForFunction(() => document.getElementById('veil').hidden, null, { timeout: REGAIN_S * 1000, polling: 250 }).catch(() => {});
  const regainS = (Date.now() - woken) / 1000;
  await page.waitForTimeout(2500);
  const after = await page.evaluate(() => ({ stayed: window.stayed, place: document.body.dataset.place, codes: RA.list().map(e => e.code) }));
  ok(after.stayed && after.place === 'hall' && regainS < REGAIN_S, `locked and woken: the graphics are built again in place in ${regainS.toFixed(0)} s – no reload, still in the hall (${JSON.stringify(after)})`);
  ok(after.codes.join() === 'RA-G02' && page.errors.length === 0, `only RA-G02 is logged, no console errors (${after.codes} ${page.errors.slice(0, 2)})`);
  ok((await speed(page)).split(' · ')[1] === tier, `the tier stays as it was: a loss out of view says nothing about it (${tier} → ${(await speed(page)).split(' · ')[1]})`);
  const before = await squares(page);
  await holdDrive(page, 'up', 1500);
  await page.waitForTimeout(1000);
  ok(await squares(page) > before, `and the robot still drives (${before} → ${await squares(page)} squares)`);

  // 3. the info line
  await holdGear(page);
  const info = await page.locator('#menuInfo').textContent();
  ok([T.oldSafari, `${T.floats} ✓`, 'CPU ', T.draws, `${T.lostTimes} 1×`, '1366×1024 @2'].every(bit => info.includes(bit)), `the info line tells the device check what it needs (${info})`);
  await page.context().close();

  // 4. a tier change while he drives (a quick page: WebGPU, starting at 'medium' with reflections; slowed down, it steps to 'low')
  const quick = await newPage(chrome.browser, { width: 1180, height: 820 });
  await quick.goto(chrome.url + '?fps');
  await quick.waitForFunction(() => document.body.classList.contains('ready'), null, { timeout: 120000 });
  await start(quick);
  await quick.click('#test');
  await settled(quick, 'hall');
  await quick.waitForTimeout(4000);
  const was = (await speed(quick)).split(' · ')[1];
  const cdp = await quick.context().newCDPSession(quick);
  // he turns on the spot (frames he plays count; a still hall is drawn calmly and tells nothing) while the processor is
  // slowed to frames of 50–100 ms – slow, not so slow they count as a pause – until the tier drops and the new
  // pipeline warms up; then he holds ⬆ meanwhile
  const turn = await quick.locator('#drive [data-hold="left"]').boundingBox(), ahead = await quick.locator('#drive [data-hold="up"]').boundingBox();
  await quick.mouse.move(turn.x + turn.width / 2, turn.y + turn.height / 2);
  await quick.mouse.down();
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 8 });
  await quick.waitForFunction(w => document.getElementById('fps').textContent.split(' · ')[1] !== w, was, { timeout: 60000, polling: 100 }).catch(() => {});
  await quick.mouse.up();
  const now = (await speed(quick)).split(' · ')[1], from = await squares(quick);
  await quick.mouse.move(ahead.x + ahead.width / 2, ahead.y + ahead.height / 2);
  await quick.mouse.down();
  await quick.waitForTimeout(1500);
  await quick.mouse.up();
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  await quick.waitForTimeout(1500);
  ok(was !== now && await squares(quick) > from, `the tier changed while he drove (${was} → ${now}): a button held meanwhile still drives (${from} → ${await squares(quick)} squares)`);
  ok((await codes(quick)).length === 0, `no error codes (${await codes(quick)})`);
  await quick.context().close();
} finally { await chrome.close(); }

console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
process.exit(fails ? 1 : 0);
