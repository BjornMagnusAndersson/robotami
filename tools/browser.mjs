/* Opens the built game in real Chrome (with the GPU on, so WebGPU works) for screenshots and tests.
   Shared by tools/shot.mjs and tools/smoke.mjs. Needs Playwright (npm install) and Google Chrome. */
import { chromium } from 'playwright';
import { serve } from './serve.mjs';

/** Start the server (for docs/, or another folder) and Chrome. Returns { browser, url, close() }.
    Set RA_PORT to use another port, so two copies (e.g. two worktrees) can run at once. */
export async function openChrome(root) {
  const port = Number(process.env.RA_PORT) || 8791;
  const server = serve(port, root);
  const browser = await chromium.launch({
    channel: 'chrome', headless: true,
    // --force_high_performance_gpu: on a laptop with two graphics chips Chrome otherwise draws on the weak built-in one
    // (measured on the owner's PC: Intel UHD ~5–20 fps, the NVIDIA RTX 2070 60 fps) – slow tests flake under load
    args: ['--enable-unsafe-webgpu', '--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--force_high_performance_gpu'],
  });
  return { browser, url: `http://localhost:${port}/`, close: async () => { await browser.close(); server.close(); } };
}

/**
 * The player's iPad as near as Chrome gets (D-085): its screen (1366 × 1024 CSS pixels at 2 screen pixels each, a
 * touch screen), and Safari 16's gaps – no WebGPU, no <link rel=modulepreload> (so the game sees an old Safari and
 * takes its light start), and no KHR_parallel_shader_compile (Safari 16 links every program while the page waits, as
 * this then does) – with the processor slowed `cpu` times (its processor is about half an iPad 9's, and Safari's
 * WebGL costs more per drawing). The graphics chip can't be slowed: what that needs is the real iPad.
 */
export const OLD_IPAD = { width: 1366, height: 1024, dpr: 2, touch: true, old: true, cpu: 5 };

/** What the page sees of Safari 16 (OLD_IPAD; runs in the page before anything else). */
function safari16() {
  delete Object.getPrototypeOf(navigator).gpu;
  Object.defineProperty(Object.getPrototypeOf(navigator), 'maxTouchPoints', { get: () => 5 });
  const supports = DOMTokenList.prototype.supports;
  DOMTokenList.prototype.supports = function (token) { return token === 'modulepreload' ? false : supports.call(this, token); };
  const gl = WebGL2RenderingContext.prototype, get = gl.getExtension, list = gl.getSupportedExtensions;
  const gone = name => name === 'KHR_parallel_shader_compile';
  gl.getExtension = function (name) { return gone(name) ? null : get.call(this, name); };
  gl.getSupportedExtensions = function () { return list.call(this)?.filter(name => !gone(name)) ?? null; };
}

/**
 * Open a page that collects console errors in page.errors. touch = true makes it a touch screen (like the iPad);
 * dpr = screen pixels per CSS pixel; old = Safari 16's gaps and cpu = the processor slowed that many times (OLD_IPAD).
 * date ('2026-12-15') makes the page's clock start at 10 in the morning of that day, e.g. to see the gifts that wait
 * on it. Only the calendar is moved: time passes as usual, and timers, animations and measurements are left alone.
 */
export async function newPage(browser, { width = 1180, height = 820, touch = false, date = '', dpr = 1, old = false, cpu = 1 } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: dpr, hasTouch: touch });
  const page = await context.newPage();
  if (old) await page.addInitScript(safari16);
  if (cpu > 1) await (await context.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: cpu });
  if (date) {
    await page.addInitScript(start => {
      const Real = Date, shift = new Real(start).getTime() - Real.now();
      window.Date = class extends Real {
        /** Like the browser's Date, but "now" is the moved clock. */
        constructor(...args) { super(...(args.length ? args : [Real.now() + shift])); }
        /** The moved clock's time in milliseconds. */
        static now() { return Real.now() + shift; }
      };
    }, `${date}T10:00:00`);
  }
  page.errors = [];
  page.on('console', m => { if (m.type() === 'error') page.errors.push(`${m.text()} ${m.location().url || ''}`.trim()); });
  page.on('pageerror', e => page.errors.push(String(e)));
  return page;
}

/** Wait until the game has arrived in a place ('shop' or 'hall') and the wipe between places is gone. */
export const settled = (page, place) => page.waitForFunction(p => document.body.dataset.place === p && document.getElementById('veil').hidden, place, { timeout: 60000 });

/** Wait until the game says it is ready (the start button shows) or gave up on 3D (up to 3 minutes: the slow-iPad start). */
export const waitReady = page => page.waitForFunction(() => document.body.classList.contains('ready') || document.body.classList.contains('failed'), null, { timeout: 180000 });

/**
 * Press "Byrja". The opening show (the bay assembles the robot) is skipped with a tap, and this waits until the
 * workshop's buttons are there – unless watch is true: then the show is left to play.
 */
export async function start(page, watch = false) {
  await page.click('#start');
  if (watch) return;
  await page.click('#skip');
  await page.waitForFunction(() => !document.body.dataset.show);
}

/**
 * Tap a button of the test hall that an iPad folds into its toolbox (Brautasmiðja, the garden, tidy, dance, his programs,
 * the measuring tools): the toolbox is opened first when the button is not in sight (a phone shows it already).
 */
export async function tool(page, selector) {
  if (!await page.locator(selector).isVisible()) await page.click('#toolbox');
  await page.click(selector);
}

/**
 * What is wrong with the test hall's buttons on the screen now, as a list of messages: a button (or the squares meter)
 * in the middle third of the screen (across and down – the robot's place), or two of them on top of each other. Rings on
 * the robot, the hill's marks, the seesaw's tap areas and Hannes's message are not buttons of the panel and don't count.
 */
export function hudProblems(page) {
  return page.evaluate(() => {
    const W = innerWidth, H = innerHeight, problems = [];
    const name = el => (el.id ? `#${el.id}` : `${el.className.baseVal ?? el.className}${el.dataset.hold ?? el.dataset.planet ?? el.dataset.tool ?? el.dataset.pace ?? ''}`);
    const boxes = [...document.querySelectorAll('#drive button, #drive #odometer, #drive .m-read, #zoom, #wish, #gear')]
      .filter(el => el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !el.closest('.plug, .m-hill, #seesaw, #programPanel, #arrange'))
      .map(el => [el, el.getBoundingClientRect()]).filter(([, r]) => r.width > 0);
    for (const [el, r] of boxes) {
      if (r.right > W / 3 + 1 && r.left < 2 * W / 3 - 1 && r.bottom > H / 3 + 1 && r.top < 2 * H / 3 - 1) problems.push(`${name(el)} is in the middle of the screen`);
    }
    for (const [i, [a, ra]] of boxes.entries()) {
      for (const [b, rb] of boxes.slice(i + 1)) {
        if (a.contains(b) || b.contains(a)) continue;
        if (Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left) > 1 && Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top) > 1) problems.push(`${name(a)} overlaps ${name(b)}`);
      }
    }
    return problems;
  });
}

/**
 * What is wrong with the test hall's buttons on a phone, as a list of messages: a button or meter that lies on another, a
 * button off the screen, the arrows under 72 px or any other button under 60 (D-168), and – tray folded (open: false) – the
 * buttons and meters covering more than 30 % of the screen (their boxes added up) or more than 10 % of the robot's
 * place on the screen (taken from its plug rings: the box round them). On the small phones (under 300 000 px: the 72 px
 * arrows alone are a tenth of an iPhone SE) it is 38 % and 22 %. Rings, the hill's marks, the seesaw's tap areas, his
 * programs' panel and Brautasmiðja are not part of it.
 * @param {any} page
 * @param {{ open?: boolean }} [options]
 */
export function phoneHudProblems(page, { open = false } = {}) {
  return page.evaluate(isOpen => {
    const W = innerWidth, H = innerHeight, problems = [];
    const name = el => (el.id ? `#${el.id}` : `${el.className.baseVal ?? el.className}${el.dataset.hold ?? el.dataset.planet ?? el.dataset.tool ?? el.dataset.pace ?? ''}`);
    const boxes = [...document.querySelectorAll('#drive button, #drive #odometer, #drive .cell, #drive .m-read, #zoom, #gear, #hannesOrb')]
      .filter(el => el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !el.closest('.plug, .m-hill, #seesaw, #programPanel, #arrange'))
      .map(el => [el, el.getBoundingClientRect()]).filter(([, r]) => r.width > 0);
    let area = 0;
    for (const [el, r] of boxes) {
      area += r.width * r.height;
      if (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1) problems.push(`${name(el)} is off the screen`);
      const least = el.matches('[data-hold=up], [data-hold=down], [data-hold=left], [data-hold=right]') ? 71.5 : 59.5;
      if (el.tagName === 'BUTTON' && (r.width < least || r.height < least)) problems.push(`${name(el)} is ${Math.round(r.width)}×${Math.round(r.height)}`);
    }
    for (const [i, [a, ra]] of boxes.entries()) {
      for (const [b, rb] of boxes.slice(i + 1)) {
        if (a.contains(b) || b.contains(a)) continue;
        if (Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left) > 1 && Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top) > 1) problems.push(`${name(a)} overlaps ${name(b)}`);
      }
    }
    if (isOpen) return problems;
    const small = W * H < 300000;
    if (area > (small ? 0.38 : 0.3) * W * H) problems.push(`the buttons cover ${Math.round(100 * area / (W * H))} % of the screen`);
    const rings = [...document.querySelectorAll('#drive .plug')].filter(el => el.checkVisibility()).map(el => el.getBoundingClientRect());
    if (rings.length) {
      const robot = { left: Math.min(...rings.map(r => r.left)), top: Math.min(...rings.map(r => r.top)), right: Math.max(...rings.map(r => r.right)), bottom: Math.max(...rings.map(r => r.bottom)) };
      const whole = (robot.right - robot.left) * (robot.bottom - robot.top);
      const covered = boxes.reduce((sum, [, r]) => sum + Math.max(0, Math.min(r.right, robot.right) - Math.max(r.left, robot.left)) * Math.max(0, Math.min(r.bottom, robot.bottom) - Math.max(r.top, robot.top)), 0);
      if (covered > (small ? 0.22 : 0.1) * whole) problems.push(`the buttons cover ${Math.round(100 * covered / whole)} % of the robot`);
    }
    return problems;
  }, open);
}

/** Choose a world on the hall's gravity switch (earth, moon, mars): the switch shows only the chosen planet until it is tapped, so it is unfolded first when the planet is not in sight. */
export async function planet(page, key) {
  const target = page.locator(`#gravity [data-planet=${key}]`);
  if (!await target.isVisible()) await page.click('#gravity [aria-pressed=true]');
  await target.click();
}

/** Hold a drive button of the test hall (up down left right armUp armDown open close) for ms milliseconds. */
export async function holdDrive(page, key, ms) {
  const box = await page.locator(`#drive [data-hold="${key}"]`).boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down(); await page.waitForTimeout(ms); await page.mouse.up();
}

/** Hold the gear until the grown-up gate opens (1 s in the game; longer on a busy computer); unless answer is false,
    its sum is worked out and typed on the pad, which opens the grown-up menu. */
export async function holdGear(page, { answer = true } = {}) {
  const box = await page.locator('#gear').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down(); await page.locator('#gate').waitFor({ state: 'visible', timeout: 10000 }); await page.mouse.up();
  if (answer) await answerGate(page);
}

/** Work out the grown-up gate's sum (a × b + c) as shown, type it on the pad (or `typed` instead) and tap ✓. */
export async function answerGate(page, typed = null) {
  const sum = page.locator('.gt-sum span').filter({ hasText: /\d/ });       // waits until the sum is written (a slow page)
  const [a, b, c] = (await sum.textContent()).match(/\d+/g).map(Number);
  for (const key of [...String(typed ?? a * b + c), 'ok']) await page.click(`#gate [data-key="${key}"]`);
}

/** Turn the camera: drag (dx, dy) pixels across the 3D view, starting a third of the way down the middle of the screen. */
export async function orbit(page, dx, dy) {
  const { width, height } = page.viewportSize();
  await page.mouse.move(width / 2, height / 3); await page.mouse.down();
  await page.mouse.move(width / 2 + dx, height / 3 + dy, { steps: 25 }); await page.mouse.up();
}

/**
 * Fingers on the touch screen (through Chrome's own touch input, so the game gets real pointer events).
 * press / move / lift one finger by its id; several can be down at once.
 */
export function createFingers(cdp) {
  const down = new Map();
  /** Tell Chrome which fingers are on the screen now and where (a finger left out has been lifted). */
  const send = type => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...down].map(([id, [x, y]]) => ({ id, x, y })) });
  return {
    /** Put finger id down at (x, y). */
    press(id, x, y) { down.set(id, [x, y]); return send('touchStart'); },
    /** Slide finger id to (x, y). */
    move(id, x, y) { down.set(id, [x, y]); return send('touchMove'); },
    /** Lift finger id. */
    lift(id) { down.delete(id); return send(down.size ? 'touchMove' : 'touchEnd'); },
  };
}

/**
 * Pinch with two fingers round (x, y) on a touch page: from `from` px apart to `to` px apart (wider = closer) over ms.
 * fingers: createFingers(cdp).
 */
export async function pinch(fingers, x, y, from, to, ms = 400) {
  const steps = 10;
  await fingers.press(0, x - from / 2, y); await fingers.press(1, x + from / 2, y);
  for (let k = 1; k <= steps; k++) {
    const d = from + (to - from) * k / steps;
    await fingers.move(0, x - d / 2, y); await fingers.move(1, x + d / 2, y);
    await new Promise(done => setTimeout(done, ms / steps));
  }
  await fingers.lift(1); await fingers.lift(0);
}

/** Zoom the camera: scroll n steps closer (negative: further away) over the 3D view. */
export async function zoom(page, n) {
  const { width, height } = page.viewportSize();
  await page.mouse.move(width / 2, height / 3);
  for (let i = 0; i < Math.abs(n); i++) await page.mouse.wheel(0, n > 0 ? -200 : 200);
}

/** Wait until the build screen (just opened) has its robot turned to face the camera and every tile its picture. */
export async function buildReady(page) {
  await page.waitForFunction(() => [...document.querySelectorAll('#build .b-tile img')].every(img => !img.hidden && img.complete), null, { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(1500);
}

/** Open the build screen ("Smíða") and wait until the robot has turned to face the camera and every tile has its picture. */
export async function openBuild(page) {
  await page.click('#buildOpen');
  await buildReady(page);
}

/** Show the tray tab of part `id` on the build screen. */
export async function showTile(page, id) {
  const tab = await page.locator(`#build [data-part="${id}"]`).evaluate(el => [...el.classList].find(c => c.startsWith('f-')).slice(2));
  await page.click(`#build [data-tab="${tab}"]`);
}

/**
 * Pick up part `id` from the build screen's tray and sweep the finger (the mouse, held down) over the screen beside
 * the tray, noting where the part snaps onto each socket. The finger stays down. Returns a Map 'n:socket' → [x, y]
 * (the first finger position that snapped onto it).
 */
export async function sweepSockets(page, id) {
  await showTile(page, id);
  const tile = await page.locator(`#build [data-part="${id}"]`).boundingBox(), tray = await page.locator('#build').boundingBox();
  await page.mouse.move(tile.x + tile.width / 2, tile.y + tile.height / 2);
  await page.mouse.down();
  const { width, height } = page.viewportSize(), beside = width > height;
  const [x0, x1, y0, y1] = beside ? [tray.x + tray.width + 30, width - 60, 120, height - 150] : [60, width - 60, 160, tray.y - 10];
  await page.mouse.move(x0, y0, { steps: 8 });
  const found = new Map();
  for (let y = y0; y <= y1; y += 36) {
    for (let x = x0; x <= x1; x += 36) {
      await page.mouse.move(x, y);
      const snap = await page.locator('#build').getAttribute('data-snap');
      if (snap && !found.has(snap)) found.set(snap, [x, y]);
    }
  }
  return found;
}
