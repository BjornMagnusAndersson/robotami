/* The monkey test: opens the real built game (docs/) in Chrome with a touch screen and plays like a chaotic child –
   taps, double taps, long holds, drags, pinches, the mouse wheel, button mashing on everything it can see (also
   where a button was a moment ago, while the place changes), several drive buttons at once, colours dragged onto
   the robot, parts dragged from the build screen's tray onto (and past) the robot, cables dragged between ports, the
   garage played with (cards, new robots, copies, the bin, names typed), the iPad turned round, internet off and on,
   the app closed and opened again.
   It only uses what the game shows a player: buttons, the page's own state (data-place, data-squares, the plug
   rings), the save and the error log. No test hooks in the game.

   Every few seconds it checks that the game is still healthy (see CHECKS at the bottom of this comment), and in the
   test hall now and then that the robot is not lost: "start again", plugs in, drive – the squares meter must count.
   On a failure it saves a screenshot, the reason and the whole action log to tools/out/monkey/<seed>-<time>/.

     npm run monkey                                   → 3 minutes from seed 1
     npm run monkey -- --minutes=10 --seed=7
     npm run monkey -- --seconds=40 --size=820x1180
     npm run monkey -- --seconds=60 --size=390x844          → a phone (it turns among phone sizes)
     npm run monkey -- --replay=tools/out/monkey/7-…/log.json     → the very same touches again, from the log

   The same seed makes the same choices as long as the game answers the same way; the log replays the touches
   themselves (where, when, how long), so use --replay to see a failure again.
   Run npm run build first. RA_PORT picks the port (see tools/browser.mjs).

   CHECKS: the page answers; no console errors; no error codes (RA-…); the place change is not stuck; the saved
   robots are all still there – in the garage or its recycle bin – with all their parts (fewer only after the build
   or paint screen was open: taking a part off, or undoing an added one, is his choice – but never none; a robot may
   leave the bin only when it is full: it keeps the last 5); the garage is never empty; the picture still moves (the frame loop is alive); a tap still
   works (the gear's "hold me" message); memory, page elements and listeners don't keep growing. At the end, the
   learning report's false positives (src/core/learn.js): random play may claim "he figured it out" at most once per
   10 minutes, every claim needs a matching change to his robot that day (parts or wires), and none comes from undo.
   New action: add an entry to ACTIONS (when it fits, how often, the touches it makes). */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { openChrome, newPage, waitReady, createFingers, pinch } from './browser.mjs';
import { createRng } from '../src/core/rng.js';
import { KEY, BIN_SIZE } from '../src/core/save.js';
import { T } from '../src/text/is.js';
import { storyOf } from '../src/core/report.js';
import { upgradeDiary } from '../src/core/diary.js';

const OUT = fileURLToPath(new URL('./out/monkey/', import.meta.url));
const SIZES = [[1180, 820], [820, 1180], [1024, 768], [768, 1024], [1366, 1024]];   // iPads, landscape and portrait
const PHONES = [[390, 844], [844, 390], [430, 932], [932, 430], [375, 667], [667, 375], [360, 800], [800, 360]];   // phones (a run started on one turns among these)
const CHECK_EVERY = 6000;            // ms between health checks
const DRIVE_EVERY = 12000;           // ms between "the robot is not lost" checks in the hall
const NEVER_TAP = ['#errorsClear', 'send='];   // would empty the error log the checks read; would open the system's share sheet
const MEMORY = { heap: 60e6, nodes: 1500, listeners: 600 };   // how much each may grow over what it was after the warm-up
                                     // (measured: the hall adds about 6 MB, 150 elements and 60 listeners, once)
const WARM_UP = 3;                   // memory is first noted at this check (the hall and physics load once)

/** A failed check: the message says what was wrong. */
class Failure extends Error {}

/** Wait ms milliseconds. */
const sleep = ms => new Promise(done => setTimeout(done, ms));

/**
 * What the player could touch right now: { place ('title', 'shop', 'hall'), show (the opening show plays), veil, menu (the
 * grown-up menu or its gate is open), gate (the gate's sum, while it shows), paint, build,
 * wires and garage (open or not), w, h, name (where the garage's name field is, if it shows),
 * buttons: [{ name, x, y, w, h, garage }] } – only buttons that are really on top at their middle, so a tap would reach
 * them (garage: the button is in the garage's panel).
 */
const lookAround = page => page.evaluate(() => {
  const buttons = [];
  for (const el of document.querySelectorAll('button:not([disabled])')) {
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    if (r.width < 4 || r.height < 4 || x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
    const top = document.elementFromPoint(x, y);
    if (!top || !(el === top || el.contains(top))) continue;
    const data = Object.entries(el.dataset).map(([k, v]) => `${k}=${v}`).join(',');
    buttons.push({ name: el.id ? `#${el.id}` : data || el.className, x: r.left, y: r.top, w: r.width, h: r.height, garage: !!el.closest('#garage') });
  }
  const field = document.getElementById('garageName'), f = field?.getBoundingClientRect();
  return {
    place: document.body.dataset.place ?? 'title', show: !!document.body.dataset.show, veil: !document.getElementById('veil').hidden,
    menu: !document.getElementById('menu').hidden || !document.getElementById('gate').hidden,
    gate: document.getElementById('gate').hidden ? null : document.querySelector('.gt-sum span').textContent, paint: document.getElementById('paint')?.hidden === false,
    build: document.getElementById('build')?.hidden === false,
    wires: document.getElementById('wires')?.hidden === false,
    garage: document.getElementById('garage')?.hidden === false,
    name: f?.width > 4 && field.checkVisibility() ? { x: f.left, y: f.top, w: f.width, h: f.height } : null,
    w: innerWidth, h: innerHeight, buttons,
  };
});

/** A random whole-pixel point inside a button (not right at its edge). */
const inside = (b, rng) => [Math.round(b.x + b.w * rng.range(0.25, 0.75)), Math.round(b.y + b.h * rng.range(0.25, 0.75))];

/** A random point of the screen. */
const anywhere = (s, rng) => [rng.int(2, s.w - 3), rng.int(2, s.h - 3)];

/** The buttons the monkey may tap (all but the ones in NEVER_TAP). */
const tappable = s => s.buttons.filter(b => !NEVER_TAP.includes(b.name));

/** The buttons whose name starts with this (e.g. 'hold=' for the drive buttons, 'slot=' for colours). */
const named = (s, start) => s.buttons.filter(b => b.name.startsWith(start));

/** A button to tap: more often than not one he has never tapped before, if there is one (curiosity). */
function curious(s, rng) {
  const fresh = tappable(s).filter(b => !s.tapped.has(b.name));
  const b = fresh.length && rng.chance(0.6) ? rng.pick(fresh) : rng.pick(tappable(s));
  s.tapped.add(b.name);
  return b;
}

/**
 * The monkey's actions. Each: weight (how often, against the others), when(s) (does it fit what is on screen now;
 * s from lookAround, plus s.before = the buttons seen the time before, s.offline, s.tapped = the names of the
 * buttons tapped so far, s.places = the places seen so far), and make(s, rng) → a list of touches (the ops of
 * perform below). The ops are what the log keeps, so a replay does exactly the same.
 */
const ACTIONS = {
  tap: { weight: 30, when: s => tappable(s).length, make: (s, rng) => [['touch', [inside(curious(s, rng), rng)], rng.int(30, 160)]] },
  // straight on to a place he hasn't seen yet: "Byrja", then "Prófa"
  onward: {
    weight: 40, when: s => !s.menu && !s.veil && named(s, s.places.has('shop') ? '#test' : '#start').length && !s.places.has('hall'),
    make: (s, rng) => [['touch', [inside(named(s, s.places.has('shop') ? '#test' : '#start')[0], rng)], rng.int(40, 120)]],
  },
  // the opening show plays (the bay assembles the robot): an impatient tap somewhere skips it
  skipShow: { weight: 40, when: s => s.show, make: (s, rng) => [['touch', [anywhere(s, rng)], rng.int(30, 160)]] },
  mash: {
    weight: 10, when: s => tappable(s).length,
    make: (s, rng) => { const at = inside(rng.pick(tappable(s)), rng); return Array.from({ length: rng.int(4, 14) }, () => ['touch', [at], rng.int(15, 70), rng.int(15, 90)]); },
  },
  mashAll: {
    weight: 8, when: s => tappable(s).length > 1,
    make: (s, rng) => Array.from({ length: rng.int(6, 16) }, () => ['touch', [inside(rng.pick(tappable(s)), rng)], rng.int(15, 80), rng.int(10, 120)]),
  },
  // where a button was a moment ago: taps that land while the place changes, or after a panel closed
  ghost: {
    weight: 6, when: s => s.before.length,
    make: (s, rng) => Array.from({ length: rng.int(2, 8) }, () => ['touch', [inside(rng.pick(s.before), rng)], rng.int(20, 90), rng.int(10, 150)]),
  },
  doubleTap: { weight: 6, when: () => true, make: (s, rng) => { const at = anywhere(s, rng); return [['touch', [at], 40, 60], ['touch', [at], 40]]; } },
  tapAnywhere: { weight: 8, when: () => true, make: (s, rng) => [['touch', [anywhere(s, rng)], rng.int(30, 200)]] },
  longHold: {
    weight: 6, when: () => true,
    make: (s, rng) => [['touch', [tappable(s).length && rng.chance(0.7) ? inside(rng.pick(tappable(s)), rng) : anywhere(s, rng)], rng.int(600, 2600)]],
  },
  drag: { weight: 10, when: () => true, make: (s, rng) => [['drag', Array.from({ length: rng.int(2, 5) }, () => anywhere(s, rng)), rng.int(150, 900)]] },
  // a finger that slides from a button off the edge of the screen
  slideOff: {
    weight: 3, when: s => tappable(s).length,
    make: (s, rng) => [['drag', [inside(rng.pick(tappable(s)), rng), rng.pick([[0, rng.int(0, s.h - 1)], [s.w - 1, rng.int(0, s.h - 1)], [rng.int(0, s.w - 1), 0], [rng.int(0, s.w - 1), s.h - 1]])], rng.int(100, 500)]],
  },
  pinch: { weight: 5, when: () => true, make: (s, rng) => [['pinch', rng.int(s.w * 0.3, s.w * 0.7), rng.int(s.h * 0.3, s.h * 0.6), rng.int(30, 250), rng.int(30, 250), rng.int(200, 700)]] },
  wheel: { weight: 4, when: () => true, make: (s, rng) => [['wheel', ...anywhere(s, rng), rng.pick([-240, -120, 120, 240]), rng.int(1, 8)]] },
  // two thumbs: one to three drive buttons held at the same time
  thumbs: {
    weight: 14, when: s => named(s, 'hold=').length,
    make: (s, rng) => { const holds = named(s, 'hold='); return [['touch', Array.from({ length: rng.int(1, 3) }, () => inside(rng.pick(holds), rng)), rng.int(200, 3000)]]; },
  },
  // a colour or pattern dragged from the paint panel towards the robot
  paintDrag: {
    weight: 8, when: s => s.paint && (named(s, 'slot=').length || named(s, 'pattern=').length),
    make: (s, rng) => [['drag', [inside(rng.pick([...named(s, 'slot='), ...named(s, 'pattern=')]), rng), [rng.int(s.w * 0.15, s.w * 0.6), rng.int(s.h * 0.25, s.h * 0.7)]], rng.int(200, 800)]],
  },
  // a part dragged from the build screen's tray over the robot (it may snap onto a ring and be added, or float back)
  buildDrag: {
    weight: 10, when: s => s.build && named(s, 'part=').length,
    make: (s, rng) => [['drag', [inside(rng.pick(named(s, 'part=')), rng), ...Array.from({ length: rng.int(1, 3) }, () => [rng.int(s.w * 0.3, s.w * 0.85), rng.int(s.h * 0.2, s.h * 0.75)])], rng.int(300, 1400)]],
  },
  // a tap on the robot while building (it opens the round menu on a part, or adds a part chosen in the tray)
  buildTap: { weight: 8, when: s => s.build, make: (s, rng) => [['touch', [[rng.int(s.w * 0.35, s.w * 0.8), rng.int(s.h * 0.25, s.h * 0.75)]], rng.int(30, 150)]] },
  // wiring mode: opened now and then; a cable dragged from a port ring to another ring (its plug floats 56 px over
  // the finger) or anywhere
  wireOpen: { weight: 8, when: s => !s.wires && named(s, '#wireOpen').length, make: (s, rng) => [['touch', [inside(named(s, '#wireOpen')[0], rng)], rng.int(40, 120)]] },
  wireDrag: {
    weight: 25, when: s => s.wires && named(s, 'n=').length,
    make: (s, rng) => {
      const [x, y] = inside(rng.pick(named(s, 'n=')), rng), to = rng.chance(0.7) ? inside(rng.pick(named(s, 'n=')), rng) : anywhere(s, rng);
      return [['drag', [[x, y], [to[0], Math.min(s.h - 2, to[1] + 56)]], rng.int(200, 900)]];
    },
  },
  // the garage: opened now and then; inside it, its own buttons (cards, new robot, bases, copy, share, throw away,
  // the bin, the name machine); a name typed on the keyboard
  garageOpen: { weight: 6, when: s => !s.garage && named(s, '#garageOpen').length, make: (s, rng) => [['touch', [inside(named(s, '#garageOpen')[0], rng)], rng.int(40, 120)]] },
  garageTap: {
    weight: 30, when: s => s.garage && tappable(s).some(b => b.garage),
    make: (s, rng) => [['touch', [inside(rng.pick(tappable(s).filter(b => b.garage)), rng)], rng.int(30, 150)]],
  },
  typeName: {
    weight: 3, when: s => s.garage && s.name,
    make: (s, rng) => [['touch', [inside(s.name, rng)], 60], ['type', rng.pick(['Kalli', 'Þrumu Ýr', 'x'.repeat(30), '  ', 'Bolti 2', '🤖 Vél'])]],
  },
  // the grown-up menu, rarely (holding the gear); a grown-up answers the gate's sum (or closes it); once open, the
  // menu is mostly closed again soon
  gear: { weight: 1.5, when: s => named(s, '#gear').length && !s.menu, make: (s, rng) => [['touch', [inside(named(s, '#gear')[0], rng)], 1150]] },
  grownUp: {
    weight: 40, when: s => s.gate && named(s, 'key=ok').length,
    make: (s, rng) => {
      const [a, b, c] = s.gate.match(/\d+/g).map(Number);
      return [...String(a * b + c), 'ok'].map(k => ['touch', [inside(named(s, `key=${k}`)[0], rng)], rng.int(40, 120), rng.int(60, 200)]);
    },
  },
  closeMenu: {
    weight: 60, when: s => s.menu && named(s, s.gate ? '#gateClose' : '#menuClose').length,
    make: (s, rng) => [['touch', [inside(named(s, s.gate ? '#gateClose' : '#menuClose')[0], rng)], 60]],
  },
  turnRound: { weight: 2, when: () => true, make: (s, rng) => [['size', ...rng.pick(Math.min(s.w, s.h) < 600 ? PHONES : SIZES)]] },
  offline: { weight: 1.5, when: s => !s.offline, make: () => [['offline', true]] },
  online: { weight: 8, when: s => s.offline, make: () => [['offline', false]] },
  // the app is closed and opened again (the save must bring everything back), or just put in the background
  reopen: { weight: 1, when: () => true, make: () => [['reload']] },
  background: { weight: 1, when: () => true, make: () => [['hide']] },
  idle: { weight: 2, when: () => true, make: (s, rng) => [['wait', rng.int(2200, 4000)]] },
};

/** Pick one action that fits, by weight. Returns [name, ops]. */
function choose(s, rng) {
  const fits = Object.entries(ACTIONS).filter(([, a]) => a.when(s));
  let roll = rng.range(0, fits.reduce((sum, [, a]) => sum + a.weight, 0));
  const [name, action] = fits.find(([, a]) => (roll -= a.weight) < 0) ?? fits[0];
  return [name, action.make(s, rng)];
}

/**
 * Do one op (a touch the log keeps):
 *   ['touch', [[x, y], …], ms, after]     fingers down together at these points for ms, then `after` ms of rest
 *   ['drag', [[x, y], …], ms]             one finger through the points
 *   ['pinch', x, y, from, to, ms]         two fingers round (x, y), from one distance apart to another
 *   ['wheel', x, y, dy, times]            the mouse wheel
 *   ['size', w, h]  ['offline', on]  ['reload']  ['hide']  ['wait', ms]
 *   ['type', text]                        type on the keyboard (into what has the focus), then Enter
 */
async function perform(run, [op, ...a]) {
  const { page, fingers } = run;
  if (op === 'touch') {
    const [points, ms, after = 0] = a;
    for (const [i, [x, y]] of points.entries()) await fingers.press(i, x, y);
    await sleep(ms);
    for (const i of points.keys()) await fingers.lift(i);
    await sleep(after);
  } else if (op === 'drag') {
    const [points, ms] = a, steps = 8;
    await fingers.press(0, ...points[0]);
    for (let i = 1; i < points.length; i++) {
      for (let k = 1; k <= steps; k++) {
        await fingers.move(0, points[i - 1][0] + (points[i][0] - points[i - 1][0]) * k / steps, points[i - 1][1] + (points[i][1] - points[i - 1][1]) * k / steps);
        await sleep(ms / steps / (points.length - 1));
      }
    }
    await fingers.lift(0);
  } else if (op === 'pinch') {
    await pinch(fingers, ...a);
  } else if (op === 'wheel') {
    await page.mouse.move(a[0], a[1]);
    for (let i = 0; i < a[3]; i++) await page.mouse.wheel(0, a[2]);
  } else if (op === 'size') await page.setViewportSize({ width: a[0], height: a[1] });
  else if (op === 'offline') { run.offline = a[0]; await page.context().setOffline(a[0]); }
  else if (op === 'reload') { await page.reload(); await waitReady(page); }
  else if (op === 'hide') await page.evaluate(() => dispatchEvent(new Event('pagehide')));
  else if (op === 'wait') await sleep(a[0]);
  else if (op === 'type') { await page.keyboard.type(a[0], { delay: 20 }); await page.keyboard.press('Enter'); }
  else if (op === 'check') await check(run);
  else if (op === 'driveCheck') await driveCheck(run);
}

/** Wait until the wipe between places is gone; a wipe that stays is a failure (the game is stuck between places). */
async function unveiled(page) {
  await page.waitForFunction(() => document.getElementById('veil').hidden, null, { timeout: 20000 })
    .catch(() => { throw new Failure('the wipe between places never went away (stuck between two places)'); });
}

/** Tap the middle of the element `selector` with one finger for ms (if it is there and on top); true if it was tapped. */
async function tapOn(run, selector, ms = 60) {
  await sleep(300);          // a check taps like a person: Chrome swallows a tap that lands right after a flick (no click)
  const at = await run.page.evaluate(sel => {
    const el = document.querySelector(sel), r = el?.getBoundingClientRect();
    if (!r || !r.width || el.hidden) return null;
    const x = Math.round(r.left + r.width / 2), y = Math.round(r.top + r.height / 2), top = document.elementFromPoint(x, y);
    return top && (el === top || el.contains(top)) ? [x, y] : null;
  }, selector);
  if (at) await perform(run, ['touch', [at], ms]);
  return !!at;
}

/** The health check (see CHECKS in the comment at the top). Throws a Failure with the reason. */
async function check(run) {
  const { page, cdp } = run;
  run.checks++;
  const alive = await Promise.race([page.evaluate(() => true), sleep(10000)]);
  if (!alive) throw new Failure('the page does not answer (10 s)');

  // console errors; while there is no internet, failed downloads are expected (the game itself must keep working)
  const errors = page.errors.splice(0).filter(e => !e.endsWith('/favicon.ico') && !e.includes('ERR_INTERNET_DISCONNECTED'));
  if (errors.length) throw new Failure(`console errors: ${errors.slice(0, 3).join(' | ')}`);
  const codes = await page.evaluate(() => RA.list().map(e => `${e.code} ${e.detail} ${e.msg}${e.where ? ' @ ' + e.where : ''}`.trim()));
  if (codes.length) throw new Failure(`error codes: ${codes.slice(0, 4).join(' | ')}`);

  // nothing he made is ever lost: every robot seen in the save is still there (in the garage or its bin), with all its
  // parts; one may leave the bin only when the bin is full (it keeps the last few); the garage is never emptied
  const shed = await page.evaluate(([k, bin]) => {
    try {
      const s = JSON.parse(localStorage.getItem(k) ?? '{"robots":[]}');
      return { robots: s.robots.length, all: [...s.robots, ...(s.recycled ?? [])].map(r => [r.id, r.parts.length]), binFull: s.recycled?.length >= bin };
    } catch (e) { return String(e); }
  }, [KEY, BIN_SIZE]);
  if (typeof shed === 'string') throw new Failure(`the save can't be read: ${shed}`);
  const edited = run.edited;                          // the build or paint screen was open: parts may have been taken off
  run.edited = false;
  if (run.robots.size && !shed.robots) throw new Failure('the garage is empty: every robot is gone from it');
  for (const [id, parts] of run.robots) {
    const now = shed.all.find(r => r[0] === id);
    if (!now && shed.binFull) continue;
    if (!now || now[1] < (edited ? 1 : parts)) throw new Failure(`robot ${id} with ${parts} parts ${now ? `now has only ${now[1]}` : 'is gone from the save'}`);
  }
  run.robots = new Map(shed.all);

  await unveiled(page);
  const s = await lookAround(page);
  if (s.place !== 'title' && !s.menu) {
    // the picture still moves: two pictures of the middle of the 3D view differ (dust, lights, the camera's glide) –
    // and if the view happens to be perfectly still, a nudge of the zoom must change it
    const clip = { x: Math.round(s.w * 0.2), y: Math.round(s.h * 0.2), width: Math.round(s.w * 0.45), height: Math.round(s.h * 0.45), scale: 1 };
    /** A picture of the middle of the 3D view (as text). */
    const picture = async () => (await cdp.send('Page.captureScreenshot', { format: 'png', clip, optimizeForSpeed: true })).data;
    let first = await picture(), moved = false;
    for (const nudge of [0, -120, 240]) {
      if (nudge) { await page.mouse.move(clip.x + 20, clip.y + 20); await page.mouse.wheel(0, nudge); }
      await sleep(250);
      const next = await picture();
      if ((moved = first !== next)) break;
      first = next;
    }
    if (!moved) throw new Failure('the picture stands still, even when zooming (the frame loop has stopped)');

    // a tap still works: a short tap on the gear shows its "hold me" message
    if (await tapOn(run, '#gear')) {
      await sleep(200);
      const shown = await page.evaluate(text => { const t = document.getElementById('toast'); return t.textContent === text && t.getAnimations().some(a => a.currentTime < 2000); }, T.hold);
      if (!shown) throw new Failure('a tap on the gear did not show its message (taps no longer work)');
    }
  }

  // memory: after a forced clean-up, the heap, the page's elements and its listeners stay near what they were
  await cdp.send('HeapProfiler.collectGarbage');
  const { usedSize } = await cdp.send('Runtime.getHeapUsage');
  const metrics = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m => [m.name, m.value]));
  const now = { heap: usedSize, nodes: metrics.Nodes, listeners: metrics.JSEventListeners };
  if (run.checks === WARM_UP) run.memory.base = now;
  run.memory.last = now;
  for (const k of Object.keys(now)) {
    run.memory.max[k] = Math.max(run.memory.max[k] ?? 0, now[k]);
    if (run.memory.base && now[k] > run.memory.base[k] + MEMORY[k]) throw new Failure(`${k} keeps growing: ${run.memory.base[k]} after the warm-up, now ${now[k]}${k === 'heap' ? ' bytes' : ''}`);
  }
}

/**
 * The robot is not lost (in the test hall): plug every wire in, "start again" → the meter shows 0 → hold ⬆ → the
 * meter counts, and the robot is on the screen (its plug rings are). Does nothing outside the hall or under the menu;
 * doesn't drive a robot whose wheels have no wire (wiring mode can take it out).
 */
async function driveCheck(run) {
  const { page } = run;
  await unveiled(page);
  const s = await lookAround(page);
  if (s.place !== 'hall' || s.menu) return;
  run.driveChecks++;
  /** Squares driven, as the meter shows them. */
  const squares = () => page.locator('#odometer').getAttribute('data-squares').then(Number);
  if (!await tapOn(run, '#reset')) return;
  await sleep(600);
  if (await squares() !== 0) throw new Failure(`"start again" left the squares meter at ${await squares()}`);
  // wires the monkey pulled out go back in (their rings sit on the robot, which is back in view)
  for (let i = 0; i < await page.locator('#drive .plug.out').count(); i++) await tapOn(run, '#drive .plug.out');
  if (await page.locator('#drive .plug.out').count()) return;          // a ring is covered: next time
  // a robot whose wheels have no wire at all (the monkey pulled it out in wiring mode) can't drive: that is no failure
  const wheelsWired = await page.evaluate(k => {
    const robot = JSON.parse(localStorage.getItem(k) ?? '{}').robots?.[0], base = robot?.parts.find(p => !p.on);
    return !robot || robot.wires.some(w => w.to === base?.n);
  }, KEY);
  if (!wheelsWired || !await tapOn(run, '#drive [data-hold="up"]', 1500)) return;                 // or the button is covered: next time
  await sleep(1200);
  if (await squares() < 1) throw new Failure('after "start again" the robot does not drive: holding ⬆ for 1.5 s left the squares meter at 0');
  const seen = await page.evaluate(() => [...document.querySelectorAll('#drive .plug:not([hidden])')].some(el => {
    const r = el.getBoundingClientRect();
    return r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight;
  }));
  if (!seen) throw new Failure('the robot is off the screen after driving (none of its plug rings can be seen): the camera lost it');
}

/**
 * The learning report after chaotic play (see CHECKS): the claims in the diary – a fix, a fix a drive confirmed, an
 * idea used without a problem – at most one per 10 minutes of play, each with how it was fixed and a change to the
 * robot (parts or wires) noted that day; nothing undone among them. Returns a line for the summary.
 * @param {import('playwright').Page} page
 * @param {number} seconds
 */
async function learningCheck(page, seconds) {
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem(RA.home + '.diary') || 'null'));
  if (!stored) return 'report: no diary';
  const book = upgradeDiary(stored, new Date().toISOString().slice(0, 10));   // (read the way the game reads it: lines are stored packed)
  const claims = book.days.flatMap(l => l.ep.filter(e => ['fixed', 'confirmed', 'known'].includes(e[1]) && !['snap', 'grip'].includes(e[0])).map(e => ({ e, d: l.d })));
  const most = Math.max(1, Math.ceil(seconds / 600));
  if (claims.length > most) throw new Failure(`the learning report claims ${claims.length} fixes after ${Math.round(seconds / 60)} minutes of random play (at most ${most}): ${JSON.stringify(claims.map(c => c.e))}`);
  for (const { e, d } of claims) {
    const notes = Object.keys(book.detail.find(x => x.day === d)?.notes ?? {});
    if (!e[2] || !notes.some(k => /^(partOn|partOff|wire|wireOff):/.test(k))) throw new Failure(`a claim with no change to the robot behind it: ${JSON.stringify(e)} (notes: ${notes.join(' ')})`);
  }
  const stories = book.days.flatMap(storyOf);
  return `report: ${claims.length} claim(s), story "${stories.join(' ').slice(0, 120)}"`;
}

/**
 * Let the monkey play. browser, url: from openChrome; seed, seconds, size [w, h]; replay: the ops of an earlier
 * log to do again instead of choosing. Returns { ok, failure, folder, summary, places }.
 */
export async function runMonkey({ browser, url, seed = 1, seconds = 180, size = SIZES[0], replay = null }) {
  const page = await newPage(browser, { width: size[0], height: size[1], touch: true });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  const run = { page, cdp, fingers: createFingers(cdp), offline: false, edited: false, checks: 0, driveChecks: 0, robots: new Map(), memory: { base: null, last: null, max: {} } };
  const rng = createRng(`monkey:${seed}`), log = [], counts = {}, places = new Set(), tapped = new Set();
  let failure = null, began = 0, learned = '';
  /** Do an op and keep it in the log: [why (the action it belongs to), when (ms since the game was ready), …the op]. */
  const act = async (why, op) => { log.push([why, Date.now() - began, ...op]); await perform(run, op); };

  try {
    // a fresh game: empty storage (written from another page of the site), then the game, with its offline copy stored
    await page.goto(url + 'manifest.webmanifest');
    await page.evaluate(() => localStorage.clear());
    await page.goto(url);
    await waitReady(page);
    await page.evaluate(() => navigator.serviceWorker.ready);
    began = Date.now();

    if (replay) {
      // the same touches at the same moments
      for (const [why, when, ...op] of replay) { await sleep(when - (Date.now() - began)); await act(why, op); }
    } else {
      const end = Date.now() + seconds * 1000;
      let before = [], nextCheck = Date.now() + CHECK_EVERY, nextDrive = Date.now() + DRIVE_EVERY / 2;
      while (Date.now() < end) {
        const s = await lookAround(page);
        places.add(s.place);
        if (s.build || s.paint) run.edited = true;
        const [name, ops] = choose({ ...s, before, offline: run.offline, tapped, places }, rng);
        counts[name] = (counts[name] ?? 0) + 1;
        before = s.buttons;
        for (const op of ops) await act(name, op);
        if (Date.now() > nextCheck) { await act('check', ['check']); nextCheck = Date.now() + CHECK_EVERY; }
        if (Date.now() > nextDrive && s.place === 'hall') { await act('check', ['driveCheck']); nextDrive = Date.now() + DRIVE_EVERY; }
      }
      // the end: internet back on, a last look at everything
      if (run.offline) await act('end', ['offline', false]);
      await act('end', ['wait', 1500]);
      await act('end', ['check']);
      await act('end', ['driveCheck']);
    }
    learned = await learningCheck(page, replay ? (Date.now() - began) / 1000 : seconds);
  } catch (e) {
    failure = e instanceof Failure ? e.message : `the monkey itself broke: ${e.stack}`;
  }

  /** A number of bytes as megabytes. */
  const mb = n => `${Math.round(n / 1e6)} MB`;
  const { base, last, max } = run.memory;
  const summary = `monkey seed ${seed}: ${log.length} touches in ${Object.values(counts).reduce((a, b) => a + b, 0)} actions, ${run.checks} health checks, ${run.driveChecks} drive checks, ${counts.wireDrag ?? 0} cables dragged, places: ${[...places].join(' ')}`
    + (learned ? ` | ${learned}` : '') + (last ? ` | heap ${base ? mb(base.heap) : '–'} → ${mb(last.heap)} (most ${mb(max.heap)}), elements ${base?.nodes ?? '–'} → ${last.nodes}, listeners ${base?.listeners ?? '–'} → ${last.listeners}` : '');
  let folder = null;
  if (failure) {
    folder = `${OUT}${seed}-${new Date().toISOString().replace(/[:.]/g, '-')}/`;
    mkdirSync(folder, { recursive: true });
    await page.screenshot({ path: `${folder}shot.png` }).catch(() => {});
    writeFileSync(`${folder}log.json`, JSON.stringify({ seed, size, ops: log }));
    writeFileSync(`${folder}failure.txt`, `${failure}\n\n${summary}\n\nactions: ${JSON.stringify(counts)}\n\nreplay: npm run monkey -- --replay=${folder}log.json\n`);
  }
  await page.context().close();
  return { ok: !failure, failure, folder, summary, places: [...places] };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  /** The value of --name=value on the command line. */
  const arg = (name, fallback) => (process.argv.find(a => a.startsWith(`--${name}=`)) || '').slice(name.length + 3) || fallback;
  const saved = arg('replay') ? JSON.parse(readFileSync(arg('replay'), 'utf8')) : null;
  const chrome = await openChrome();
  let result;
  try {
    result = await runMonkey({
      browser: chrome.browser, url: chrome.url, seed: saved?.seed ?? arg('seed', '1'), replay: saved?.ops ?? null,
      seconds: Number(arg('seconds', 0)) || Number(arg('minutes', 3)) * 60, size: saved?.size ?? arg('size', SIZES[0].join('x')).split('x').map(Number),
    });
  } finally { await chrome.close(); }
  console.log(result.summary);
  console.log(result.ok ? 'MONKEY PASSED' : `MONKEY FAILED: ${result.failure}\n  saved in ${result.folder}`);
  process.exit(result.ok ? 0 : 1);
}
