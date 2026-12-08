/* The slow-iPad test mode (M2-PLAN, D-085): the game on the player's iPad as near as this PC gets (tools/browser.mjs
   OLD_IPAD: its screen at 2 screen pixels per CSS pixel, Safari 16's gaps – no WebGPU, no modulepreload, every program
   linked while the page waits – and the processor slowed 5 times). Not a replacement for the iPad: a net under it.
   npm test runs it after the smoke test. Run npm run build first.

   1. The start: the old iPad is told apart (WebGL 2, 'floor' with 'low' as its ceiling, no self-restart), the start is
      done within START_S, and its loading bar never stands still longer than BAR_S; then "Byrja" and the test hall.
      Meanwhile a child plays with the loading toy (src/ui/toy.js) every few seconds: pokes Hannes's orb, drags him
      about, taps the empty screen. Each touch is answered on the screen (the browser's own measure, from the finger
      to the picture that shows the answer) – most within TOY_MS – and the toy is gone once the game is ready. In the
      workshop, left alone, the robot shows its character (D-149: Kátur bounces) with no more draw calls and hardly
      more processor time a frame than standing still.
   2. Locking and waking the iPad (iPadOS 16 loses the graphics then): the page goes out of view, its WebGL context is
      lost, the page comes back and the context with it. The game builds its graphics again in place within REGAIN_S –
      no reload, still in the hall, the same tier, RA-G02 the only code – and the robot still drives.
   2b. The ring's show on the old iPad (D-149: show pieces go before frames do): "Bardagi" builds the ring within RING_S;
      its show runs at level 0 – a sparse crowd whose signs only glow, thin fog and fountains; the whole entrance (the
      lights down, the fog, the drops, the fountains, the signs) plays through to the countdown and the bell, at no
      fewer than ENTRANCE_FPS frames a second on the slowed page, the tier staying 'floor' and no draw calls added by
      the show; then back to the hall.
   3. The grown-up menu's info line says what the family's photo needs (old Safari, half floats, CPU ms, draws, losses).
   4. A quality tier change while he drives (B-054: the new pipeline's warm-up stopped the game, so a held button did
      nothing): on a quick PC page the processor is slowed so much that the tier drops (medium → low, a new pipeline);
      a drive button held while it warms up still drives.
   Prints PASS/FAIL lines and ALL PASSED at the end; exit code 1 on any failure. */
import { openChrome, newPage, start, settled, holdDrive, holdGear, createFingers, OLD_IPAD } from './browser.mjs';
import { T } from '../src/text/is.js';

const START_S = 150;      // the start on the slowed page (≈ 65 s measured on the owner's PC)
// the longest the loading bar may stand still during it. On this PC one stall stays (≈ 25 s at the effects' first
// drawing): Chrome's graphics layer on Windows (ANGLE on Direct3D 11) turns programs into Direct3D shaders only when
// they first draw, and the page waits for all of them at the frame's first read-back – profiled, it is not linking.
// Safari 16 pays for each program as it is linked, and those are now built one per frame (settle, src/gfx/line.js).
const BAR_S = 35;
const TOY_MS = 1000;      // most touches on the loading toy show their answer within this (≈ 0.3 s measured; up to
                          // ≈ 2.5 s while the workshop is built, when the page has the least time for anything)
const REGAIN_S = 60;      // building the graphics again after the lock (≈ 20 s measured)
const RING_S = 120;       // building the ring the first time (its programs, the three opponents)
const ENTRANCE_FPS = 15;  // the slowest second of the ring's entrance on the slowed page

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
    // before and after), and when the game was ready (the start's length, by the page's own clock: the test only
    // looks between touches)
    window.bar = { first: 0, last: 0, still: 0, words: '', ready: 0 };
    addEventListener('DOMContentLoaded', () => {
      new MutationObserver(() => { bar.ready ||= document.body.classList.contains('ready') ? performance.now() : 0; })
        .observe(document.body, { attributes: true, attributeFilter: ['class'] });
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
  await page.addInitScript(() => {
    // the loading toy: how long each touch took to show its answer (ms, the browser's event timing: it lists only
    // touches that took 16 ms or more – on this slowed page, all of them), and its sparks
    window.toy = { shown: [], sparks: 0 };
    new PerformanceObserver(list => { for (const e of list.getEntries()) if (e.name === 'pointerdown') toy.shown.push(Math.round(e.duration)); })
      .observe({ type: 'event', durationThreshold: 16, buffered: true });
    addEventListener('DOMContentLoaded', () => new MutationObserver(changes => {
      for (const c of changes) toy.sparks += [...c.addedNodes].filter(n => n.classList?.contains('toy-spark')).length;
    }).observe(document.getElementById('toy'), { childList: true }));
  });
  const began = Date.now(), fingers = createFingers(await page.context().newCDPSession(page));
  await page.goto(chrome.url + '?fps');
  /** Wait up to ms for the game to be ready (or to give up on 3D); true if it is. */
  const loaded = ms => page.waitForFunction(() => document.body.classList.contains('ready') || document.body.classList.contains('failed'), null, { timeout: ms, polling: 250 })
    .then(() => true, () => false);
  /** What the toy shows now: pokes counted, his face, how far he is moved, sparks so far; gone: it has flown off. */
  const toyNow = () => page.evaluate(() => {
    const el = document.getElementById('toy');
    return { pokes: Number(el?.dataset.pokes ?? 0), mood: el?.dataset.mood, moved: el?.querySelector('.toy-home').style.transform ?? '', sparks: toy.sparks, gone: !el || el.style.pointerEvents === 'none' };
  });
  /** After a poke: the toy's count (a poke that came as the game got ready, when he was flying off, doesn't count). */
  const poked = async () => {
    const now = await toyNow();
    if (now.gone) pokes--; else counted = now.pokes;
  };
  // the child plays every 7 s until the game is ready: poke, poke, drag, tap beside him, … (he is looked for only
  // briefly: once the game is ready he leaves the page, and a long look for him would hold the test up)
  let touches = 0, pokes = 0, counted = 0, dragged = '', tapped = 0;
  while (!await loaded(7000) && Date.now() - began < START_S * 1000) {
    const b = await page.locator('#toy .toy-home').boundingBox({ timeout: 1000 }).catch(() => null);
    if (!b) continue;
    const x = b.x + b.width / 2, y = b.y + b.height / 2, kind = touches++ % 4;
    if (kind === 2) {                                   // he is dragged 160 px to the right and down, and let go
      await fingers.press(0, x, y);
      for (let k = 1; k <= 6; k++) await fingers.move(0, x + k * 27, y + k * 9);
      const now = await toyNow();
      dragged = `${now.mood} ${now.moved}`;
      await fingers.lift(0);
      pokes++;                                          // (a drag starts as a poke)
      await poked();
    } else if (kind === 3) {                            // a tap on the empty screen, to his left
      const sparks = (await toyNow()).sparks;
      await page.touchscreen.tap(x - b.width * 1.5, y);
      tapped += (await toyNow()).sparks - sparks;
    } else {
      await page.touchscreen.tap(x, y);
      pokes++;
      await poked();
    }
  }
  const { first, still, words, ready } = await page.evaluate(() => bar), startS = ready / 1000, barStill = still / 1000;
  ok(ready > 0 && startS < START_S, `the slow start is done in ${ready ? startS.toFixed(0) : `over ${START_S}`} s (under ${START_S})`);
  ok(barStill < BAR_S, `once the game's files are read (${(first / 1000).toFixed(0)} s) its loading bar never stands still longer than ${barStill.toFixed(1)} s (under ${BAR_S}; ${words})`);
  const shown = await page.evaluate(() => toy.shown), slow = [...shown].sort((a, b) => a - b);
  ok(touches >= 6 && counted === pokes, `the loading toy answers every touch while the game starts: ${counted} of ${pokes} pokes counted (${touches} touches)`);
  ok(slow[Math.floor(slow.length / 2)] < TOY_MS, `most touches show their answer within ${TOY_MS} ms (half within ${slow[Math.floor(slow.length / 2)]} ms; all: ${shown.join(' ')} ms)`);
  ok(/^wide translate\([\d.]+px, [\d.]+px\)$/.test(dragged) && tapped > 0, `dragged, he follows the finger wide-eyed (${dragged}); a tap beside him makes sparks (${tapped})`);
  await page.waitForTimeout(1500);
  ok(await page.evaluate(() => !document.getElementById('toy')), 'the game is ready: the toy has flown off and is gone from the page');
  ok(/^WebGL 2 · floor\/low /.test(await speed(page)), `the old iPad is told apart: WebGL 2, 'floor', climbing no higher than 'low' (${await speed(page)})`);
  ok((await codes(page)).length === 0 && page.errors.length === 0, `no self-restart, no error codes or console errors (${await codes(page)} ${page.errors.slice(0, 2)})`);
  await start(page);
  // the robot's character costs nothing (D-149): left alone in the workshop the starter robot (Kátur) bounces by itself
  // – a move only shifts its body (src/gfx/character.js shows or hides nothing), so it adds no draw call of its own; the
  // count still wobbles by a call or two as the lifted body and its shadow cross the edge of what is drawn (one frame
  // showed 186 for 185 still, another 136), so the margin is 2. The processor's time per frame hardly moves.
  /** The ?fps line's processor ms per frame and draw calls. */
  const cost = async () => { const m = (await speed(page)).match(/ ([\d.]+) ms · .* (\d+) draws/); return { ms: Number(m?.[1]), draws: Number(m?.[2]) }; };
  await page.waitForTimeout(2500);
  const resting = await cost();
  const bounced = await page.waitForFunction(() => document.body.dataset.move === 'bounce', null, { timeout: 20000, polling: 50 }).then(() => true, () => false);
  const moving = [];
  for (let k = 0; k < 12 && moving.length < 3; k++) {     // the ?fps line is written once a second: read it while a move plays
    await page.waitForFunction(() => document.body.dataset.move, null, { timeout: 10000, polling: 50 }).catch(() => {});
    await page.waitForTimeout(1000);
    if (await page.evaluate(() => document.body.dataset.move)) moving.push(await cost());
  }
  const worst = moving.reduce((a, b) => (b.ms > a.ms ? b : a), { ms: 0, draws: resting.draws });
  ok(bounced && moving.length > 0 && moving.every(c => c.draws <= resting.draws + 2) && worst.ms <= resting.ms + 1.5,
    `left alone, the robot bounces by itself at no cost: ${resting.draws} draws still, ${moving.map(c => c.draws).join('/')} moving; ${resting.ms} ms → at most ${worst.ms} ms a frame`);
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

  // 2b. the ring's entrance on the old iPad
  await page.click('#back');
  await settled(page, 'shop');
  await page.click('#ringOpen');
  const opened = await page.waitForFunction(() => document.body.dataset.place === 'ring' && document.getElementById('veil').hidden, null, { timeout: RING_S * 1000, polling: 250 })
    .then(() => true, () => false);
  /** The ?fps line's frames a second, draw calls and tier now. */
  const ringNow = async () => { const line = await speed(page), m = line.match(/ · (\d+) fps .* (\d+) draws/); return { fps: Number(m?.[1] ?? 0), draws: Number(m?.[2] ?? 0), tier: line.split(' · ')[1] }; };
  const during = [];
  while (opened && await page.locator('#fight').getAttribute('data-phase') === 'entrance' && during.length < 20) {
    await page.waitForTimeout(1000);
    during.push(await ringNow());
  }
  const bell = await page.waitForFunction(() => document.getElementById('fight').dataset.bells === '1', null, { timeout: 30000, polling: 100 }).then(() => true, () => false);
  await page.waitForTimeout(1500);
  const fighting = await ringNow(), slowest = Math.min(...during.slice(1).map(d => d.fps));   // (its first second: the drop's first frames)
  ok(opened && await page.locator('#fight').getAttribute('data-show') === '0', `"Bardagi" opens the ring (in ${RING_S} s at most) with its show at level 0 – a sparse crowd, thin fog and fountains`);
  ok(during.length >= 4 && bell && slowest >= ENTRANCE_FPS && during.every(d => d.tier.startsWith('floor')),
    `the whole entrance plays to the bell at ${during.map(d => d.fps).join('/')} fps (the slowest ${slowest}, at least ${ENTRANCE_FPS}), staying at 'floor'`);
  ok(during.every(d => d.draws <= fighting.draws + 6), `the entrance's show adds hardly any draw calls: ${during.map(d => d.draws).join('/')} during it, ${fighting.draws} in the bout`);
  ok((await codes(page)).join() === 'RA-G02' && page.errors.length === 0, `the ring causes no new error codes or console errors (${await codes(page)} ${page.errors.slice(0, 2)})`);
  await page.click('#ringBack');
  await settled(page, 'shop');

  // 3. the info line
  await holdGear(page);
  const info = await page.locator('#menuInfo').textContent();
  // the menu shows label and value as separate rows, so compare without spaces (its text runs "Datt út1×")
  const flat = (info ?? '').replace(/\s+/g, ''), has = (/** @type {string} */ bit) => flat.includes(bit.replace(/\s+/g, ''));
  ok([T.oldSafari, `${T.floats} ✓`, 'CPU', T.draws, `${T.lostTimes} 1×`, '1366×1024 @2'].every(has), `the info line tells the device check what it needs (${info})`);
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
