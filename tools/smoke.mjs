/* End-to-end checks of the built web app (docs/) in real Chrome. Run after npm run build (npm test runs it).

   Covers: the way in (checked first, with the graphics chip's cache still cold: no frame gap over a second from
   loading through the opening show, the start button within 18 s), a clean start (no errors, something drawn), the start's steps (the page's own
   "Sæki skrár…", the start note gone at the end, a start cut off in the middle logged as RA-A08), pressing "Byrja" with sound on, Hannes the helper (hello chip,
   the name unfolds, the chip folds into the orb, his panel: rest – saved – and wake, explaining the screen, "explain
   again"; the help setting "lítil" starts him resting), the test hall through the real buttons (drive, unplug and plug the wheels' wire, start again,
   the dance button: the dance plays to its end, a second tap stops it, the gravity switch (Moon, Mars, Earth: the
   planet glows and Hannes says a fact; the hall opens on Earth again), "tidy the toys",
   back to the workshop – the robot's movement is read from the squares-driven meter the hall shows him), the ring
   ("Bardagi": the entrance with the title cards, his robot's name on its plate, the countdown, the bell, a bout to a
   winner all by itself, the banner, "Aftur!" and the opponents, the save counts it, back; a robot that went down
   counted 1 … 5 to a knock-out), the gear's
   short tap vs. hold, the sound, vibration and
   font settings (kept across a reload), the switch of the daily report home (off at first; nothing sent without an address), the music (the workshop radio after the opening show, the dance's song, the
   music settings; every song rendered offline and measured: peak, loudness, band balance, the kick on the grid, no
   clicks, a seamless loop – tools/music.mjs), every sound rendered offline (no clipping, not silent, the right length), a
   damaged save (RA-S02, backup used), a save from before Hannes's help (kept, help at its defaults), a bad backup file (RA-S04), a good backup file (replaces the state), a game
   file that can't be downloaded (RA-A06), starting offline with every game file stored (also chunks that load
   later: the test hall opens offline too), and the paint screen (paint the whole robot, stripes on and off, one
   tapped part, a dragged colour, saved and shown again after a reload), memory after many paints and many trips to
   the hall, the delivery crate (gifts waiting on a day set with the browser's own clock, opened by a tap on the crate
   and through the badge, skipped by a tap, saved, unlocked in the paint panel, still opened after a reload; the last
   gift with calm motion), the opening show (it plays after "Byrja" while the buttons wait, a tap skips it, left alone
   it ends with Hannes's line, with calm motion it is the short version), the build screen (a part dragged onto a
   glowing ring and added with the show, one let go elsewhere, tap-tap, the round menu's turn, mirror, take off and
   info, undo, the limits Hannes explains, saved after a reload; a servo put on shows its motion arrow, which fades
   by itself and changes nothing saved; woken there, Hannes explains the chosen part), wiring mode (pull a wire out, lay it by drag and by
   tap-tap, Hannes's hint, undo, saved, the hall drives on it; every ring on its blinking port on phones and the iPad,
   also backed far out and looking steeply down), the garage (a card per robot with its picture, a new
   robot from a base, a typed name and the name machine, switching robots, a copy, the bin, a share code copied and
   pasted back in, a broken code, the 12-robot limit, the last robot, a robot from a newer game), phone mode (upright
   and sideways: start, paint, build with tap-tap, wiring, the garage, the hall and back, with every button whole on
   the screen, at least 72 px, not overlapping another, and no text under 16 px; a pinch zooms, and so does a tap on
   the magnifier button; the planets are folded to the chosen one and unfold on a tap), WebGPU failing at the start (a
   too-small GPU buffer, as on an iPad 9: logged as RA-G05, the title says it tries lighter graphics, the game starts
   again a tier lower, then on WebGL 2), the lab's step button won by finishing chapter 2 (three taps light three
   blocks, ▶ runs the rest to the same square as ▶), and at the end a short
   pass of the monkey; before it the play diary and the learning report (a part that misses 3 times, an undo storm
   and a drive: Námsferill in the grown-up menu shows the day, its notes under "Sýna allt", a week and a month; the
   diary has its own storage key, save as a file, clear)
   (tools/monkey.mjs: chaotic play on a touch screen with health checks; MONKEY=seconds sets how long, 0 skips it).
   Every page's clock is moved to a chosen calendar day (QUIET_DAY: before any gift), so the test plays the same
   whatever day it is run.
   Prints PASS/FAIL lines and ALL PASSED at the end; exit code 1 on any failure.

   Gotcha: the game saves when the page is hidden, so seeding localStorage while the game is open gets
   overwritten. Seed from another page of the site (manifest.webmanifest), then open the game. */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { openChrome, newPage, waitReady, start, settled, holdDrive, holdGear, answerGate, openBuild, buildReady, showTile, sweepSockets, createFingers, pinch, orbit, tool, planet as pickPlanet, hudProblems, phoneHudProblems } from './browser.mjs';
import { PARTS } from '../src/parts/index.js';
import { tabOf } from '../src/parts/registry.js';
import { backupText, freshState, KEY } from '../src/core/save.js';
import { T } from '../src/text/is.js';
import { station } from '../src/learn/course.js';
import { byCount } from '../src/text/count.js';
import { fill } from '../src/core/report.js';
import { runMonkey } from './monkey.mjs';
import { measureMusic, describe } from './music.mjs';
import { GIFTS, keptBack } from '../src/rewards/gifts.js';
import { BUILDS, dashRow, sampleRow, sampleShelf } from './builds.mjs';
import { SONGS } from '../src/core/songs.js';
import { starterRobot as starterRobotData } from '../src/parts/starter.js';
import { characterOf } from '../src/parts/personality.js';
import { POWER_BUILDS } from './builds.mjs';
import { LESSONS, CHAPTERS } from '../src/learn/course.js';
import { LETTERS, EGG_PAINT } from '../src/rewards/egg.js';
import { TOP } from '../src/sim/tilt.js';

const QUIET_DAY = '2026-12-01';      // a day before the first gift: no crate in the workshop
const TRAY = PARTS.all().filter(d => !keptBack([], new Set(), d.id));   // the parts in the build tray before any gift is opened or lesson done

let fails = 0;
/** Print one check's result. */
function ok(cond, msg) { fails += cond ? 0 : 1; console.log((cond ? 'PASS ' : 'FAIL ') + msg); }

/**
 * Read something from the game's save (read() runs in the test, e.g. a page.evaluate), after the game's short save
 * delay. With `want` (a test on the result) it keeps reading for up to 5 s until the test holds, so a busy computer's
 * slower save isn't mistaken for a wrong one; a save that never comes still fails the check that follows.
 */
async function fromSave(page, read, want = null) {
  await page.waitForTimeout(500);
  let value = await read();
  for (let waited = 0; want && !(value !== null && want(value)) && waited < 5000; waited += 100) {
    await page.waitForTimeout(100);
    value = await read();
  }
  return value;
}

/** True once the physics engine (its WebAssembly file, loaded in the background after the start) has been fetched. */
const physicsLoaded = page => page.evaluate(() => performance.getEntriesByType('resource').some(r => /\/assets\/rapier-\w+\.wasm$/.test(r.name)));

/** Console errors, leaving out /favicon.ico (Chrome asks for it on the manifest page we seed from: a test artefact). */
const consoleErrors = page => page.errors.filter(e => !e.endsWith('/favicon.ico'));

/** Which of Námsferill's own tabs (day, week, month) is on. */
const chosenView = page => page.locator('#report [role="tab"][aria-selected="true"]').getAttribute('data-view');

/** Open a tab of the grown-up menu (Námsferill is where it opens: 'report'; the others 'settings', 'backup', 'device', 'about'). */
const tab = (page, name) => page.click(`#menu [data-tab="${name}"]`);

/**
 * Set a setting of the grown-up menu to v ('1'/'0' for a switch, a number for a slider, a button's data-v for a segmented
 * choice): a switch is tapped if it is not there yet, a slider is moved (its input and its let-go), a segment is tapped.
 */
async function pick(page, setting, v) {
  const control = page.locator(`#menu [data-setting="${setting}"]`);
  if (await control.getAttribute('role') === 'switch') {
    if (await control.getAttribute('aria-checked') !== String(v === '1')) await control.click();
  } else if (await control.evaluate(el => el instanceof HTMLInputElement)) {
    await control.evaluate((el, value) => { el.value = value; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }, String(v));
  } else await control.locator(`button[data-v="${v}"]`).click();
}

/** The value a setting of the grown-up menu shows: a switch '1'/'0', a slider its value, a segmented choice the chosen (gold) button's data-v. */
async function chosen(page, setting) {
  const control = page.locator(`#menu [data-setting="${setting}"]`);
  if (await control.getAttribute('role') === 'switch') return await control.getAttribute('aria-checked') === 'true' ? '1' : '0';
  if (await control.evaluate(el => el instanceof HTMLInputElement)) return control.inputValue();
  return control.locator('button[aria-pressed="true"]').getAttribute('data-v');
}

/**
 * Render every sound recipe (src/core/sound.js, bundled here on its own) into an OfflineAudioContext inside the page.
 * Returns { name: { peak, end, len } }: the loudest sample, when the sound fades below 0.001, and its stated length.
 */
async function renderSounds(page) {
  const entry = fileURLToPath(new URL('../src/core/sound.js', import.meta.url));
  const code = (await build({ entryPoints: [entry], bundle: true, format: 'iife', globalName: 'soundTest', write: false })).outputFiles[0].text;
  await page.evaluate(code);
  return page.evaluate(async () => {
    const out = {};
    for (const name of [...Object.keys(soundTest.SOUNDS), 'hum']) {
      const buf = await soundTest.renderSound(name), d = buf.getChannelData(0);
      let peak = 0, end = 0;
      for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > peak) peak = a; if (a > 0.001) end = i / buf.sampleRate; }
      out[name] = { peak, end, len: name === 'hum' ? buf.duration : soundTest.SOUNDS[name].len };
    }
    return out;
  });
}

/** Load three.js, the line's helpers (src/gfx/line.js), the picture pipeline and the robot builder into the page, as window.lineTest. */
async function loadLineTest(page) {
  const code = (await build({
    stdin: {
      contents: `export * from 'three/webgpu'; export { inTurn, captureRoom } from './src/gfx/line.js'; export { createPipeline } from './src/gfx/pipeline.js';
        export { buildRobot } from './src/parts/build.js'; export { starterRobot } from './src/parts/starter.js'; import './src/parts/index.js';`,
      resolveDir: fileURLToPath(new URL('..', import.meta.url)),
    },
    bundle: true, format: 'iife', globalName: 'lineTest', write: false, logLevel: 'error',
  })).outputFiles[0].text;
  await page.evaluate(code);
}

/**
 * B-033 in the page: a closed box room with the sun above it (its shadow drawn only when asked, as in the game), captured
 * into an environment map by the game's captureRoom (src/gfx/line.js) and, once everything is ready, by three.js's own
 * capture in one go. Returns how bright each map's floor is (0–255): the same when the walls' shadow is whole in both –
 * a capture that kept its first, incomplete shadow lets the sun shine through the roof onto the floor.
 */
async function roomCaptureShadow(page) {
  await loadLineTest(page);
  return page.evaluate(async () => {
    const T3 = lineTest;
    const renderer = new T3.WebGPURenderer({ antialias: false });
    renderer.setSize(64, 64);
    renderer.shadowMap.enabled = true;
    await renderer.init();
    const room = new T3.Scene(), wall = new T3.MeshStandardNodeMaterial({ color: 0xffffff, roughness: 1 });
    room.background = new T3.Color(0);
    for (const [w, h, d, x, y, z] of [[12, 1, 12, 0, -5.5, 0], [12, 1, 12, 0, 5.5, 0], [1, 12, 12, -5.5, 0, 0], [1, 12, 12, 5.5, 0, 0], [12, 12, 1, 0, 0, -5.5], [12, 12, 1, 0, 0, 5.5]]) {
      const m = new T3.Mesh(new T3.BoxGeometry(w, h, d), wall);
      m.position.set(x, y, z);
      m.castShadow = m.receiveShadow = true;
      room.add(m);
    }
    const sun = new T3.DirectionalLight(0xffffff, 8);
    sun.position.set(1, 30, 2);
    sun.castShadow = true;
    sun.shadow.autoUpdate = false;
    Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 60 });
    room.add(sun, sun.target, new T3.HemisphereLight(0xffffff, 0xffffff, 0.1));
    const eye = new T3.PerspectiveCamera(60, 1, 0.1, 10), picture = new T3.RenderTarget(64, 64), view = new T3.Scene();
    eye.lookAt(0, -1, 0);
    /** How bright the floor looks in this environment map (the mean of red, looking straight down from the middle). */
    const floor = async map => {
      view.background = map;
      renderer.setRenderTarget(picture);
      renderer.render(view, eye);
      renderer.setRenderTarget(null);
      const px = await renderer.readRenderTargetPixelsAsync(picture, 0, 0, 64, 64);
      let sum = 0;
      for (let i = 0; i < px.length; i += 4) sum += px[i];
      return sum / (px.length / 4);
    };
    const game = await floor(await T3.captureRoom(renderer, room, { far: 60, position: new T3.Vector3(), room: [...room.children] }));
    sun.shadow.needsUpdate = true;
    const pmrem = new T3.PMREMGenerator(renderer), plain = await floor(pmrem.fromScene(room, 0.02, 0.1, 60).texture);
    renderer.dispose();
    return { game, plain };
  });
}

/**
 * B-026 in the page (tools/smoke.mjs only): a second renderer makes the starter robot's materials ready while a room
 * is captured into an environment map (its capture picture is made and freed, as when a place is built). In turn =
 * through the game's line (src/gfx/line.js), as the game does; otherwise the capture happens in the middle of the
 * compile. Returns the number of failed pipelines.
 */
async function compileWhileRoomIsCaptured(page, inTurn) {
  await loadLineTest(page);
  return page.evaluate(async useLine => {
    const T3 = lineTest, failed = [];
    const log = console.error;
    console.error = (...a) => { if (String(a[0]).includes('pipeline creation failed')) failed.push(a[0]); else log(...a); };
    const renderer = new T3.WebGPURenderer({ antialias: false });
    renderer.toneMapping = T3.NeutralToneMapping;
    renderer.setSize(400, 300);
    await renderer.init();
    const camera = new T3.PerspectiveCamera(38, 4 / 3, 0.3, 200), scene = new T3.Scene();
    scene.add(new T3.DirectionalLight(0xffffff, 3));
    const robot = T3.buildRobot(T3.starterRobot(), () => {});
    scene.add(robot.group);
    const room = new T3.Scene();
    room.add(new T3.Mesh(new T3.BoxGeometry(4, 4, 4), new T3.MeshStandardNodeMaterial()), new T3.HemisphereLight());
    /** Capture the room into an environment map and free the capture's own pictures (what building a place does). */
    const capture = () => { const pmrem = new T3.PMREMGenerator(renderer); pmrem.fromScene(room, 0.02, 0.1, 100, { size: 256 }); pmrem.dispose(); };
    const compiling = T3.inTurn(() => renderer.compileAsync(scene, camera, scene));
    await new Promise(r => setTimeout(r, 0));             // the compile has started and is between two of its steps
    await (useLine ? T3.inTurn(capture) : capture());
    await compiling;
    console.error = log;
    renderer.dispose();
    return failed.length;
  }, inTurn);
}

/**
 * B-037 in the page: the game's picture pipeline (src/gfx/pipeline.js) on a second renderer, warmed up as the game does
 * it, with something unlit nearest the camera (the beauty pass draws it first), drawn as frames of an animation loop;
 * then a lit thing made only after the warm-up comes in behind it, and it is drawn again after the screen changed shape
 * and after a lower quality tier (both make a new ambient occlusion picture). Returns { aoBefore: how many of the first
 * two frames drew the AO, errors: the graphics chip's validation errors (WebGL 2 has no such check) }.
 */
async function resizeAfterWarmUp(page) {
  await loadLineTest(page);
  return page.evaluate(async () => {
    const T3 = lineTest, errors = [];
    const renderer = new T3.WebGPURenderer({ antialias: false });
    renderer.setSize(320, 240);
    renderer.shadowMap.enabled = true;
    await renderer.init();
    const { backend } = renderer, device = backend.device;
    device?.addEventListener('uncapturederror', e => errors.push(e.error.message));
    let aoDrawn = 0;
    const begin = backend.beginRender;
    backend.beginRender = context => { if (context.renderTarget?.texture.name === 'GTAONode.AO') aoDrawn++; return begin.call(backend, context); };
    const scene = new T3.Scene(), camera = new T3.PerspectiveCamera(50, 4 / 3, 0.1, 50);
    camera.position.set(0, 0, 6);
    const sun = new T3.DirectionalLight(0xffffff, 3);
    sun.position.set(2, 6, 4);
    sun.castShadow = true;
    const unlit = new T3.Mesh(new T3.PlaneGeometry(1, 1), new T3.MeshBasicNodeMaterial({ color: 0x88ccff }));
    unlit.position.set(-1.5, 0, 3);
    const box = new T3.Mesh(new T3.BoxGeometry(2, 2, 2), new T3.MeshStandardNodeMaterial());
    box.castShadow = box.receiveShadow = true;
    scene.add(sun, sun.target, new T3.HemisphereLight(0xffffff, 0x444444, 1), unlit, box);
    const pipeline = T3.createPipeline(renderer, scene, camera, sun, { rays: 0xffffff, shafts: 0, bloom: 0.5, ssr: 0.5 }, { effects: 1, shadow: 512, ssr: true, aoSamples: 16 });
    await pipeline.warmUp();
    /** Draw one frame of an animation loop (three.js draws the AO once a frame) and wait until the graphics chip has done it. */
    const frame = () => new Promise(done => renderer.setAnimationLoop(() => { renderer.setAnimationLoop(null); pipeline.render(); done(); }))
      .then(() => device?.queue.onSubmittedWorkDone());
    aoDrawn = 0;
    await frame();
    await frame();
    const aoBefore = aoDrawn;
    const late = new T3.Mesh(new T3.SphereGeometry(0.6), new T3.MeshStandardNodeMaterial({ color: 0xff8800 }));
    late.position.set(1.5, 0, -2);
    scene.add(late);
    await frame();
    renderer.setSize(240, 320);
    camera.aspect = 3 / 4;
    camera.updateProjectionMatrix();
    await frame();
    pipeline.setQuality({ effects: 0.5, shadow: 256, aoSamples: 8 });   // (fewer AO samples, as 'floor': its shader is made again)
    await frame();
    await new Promise(done => setTimeout(done, 100));     // the chip's errors are reported after its work
    pipeline.dispose();
    renderer.dispose();
    return { aoBefore, errors };
  });
}

/** Error codes the game has logged (newest first). */
const codes = page => page.evaluate(() => RA.list().map(e => e.code));

/** Write storage while the game is NOT open, then open the game and wait until it is ready. */
async function seed(page, url, entries) {
  await page.goto(url + 'manifest.webmanifest');
  await page.evaluate(e => { localStorage.clear(); for (const [k, v] of Object.entries(e)) localStorage.setItem(k, v); }, entries);
  await page.goto(url);
  await waitReady(page);
}

/** Squares driven, as the test hall's meter shows them. */
const squares = page => page.locator('#odometer').getAttribute('data-squares').then(Number);

/**
 * What is wrong with the layout on the screen now (phone mode), as a list of messages: a button under 72 px (the
 * grown-up menu's own buttons: under 44), a button or panel off the screen or on top of another (rings over the
 * robot and Hannes's passing message may overlap things), text under 16 px. While the grown-up gate is open, only it
 * and its buttons count (it stands over the game).
 */
const layoutProblems = page => page.evaluate(() => {
  const problems = [], W = innerWidth, H = innerHeight;
  const seen = el => el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && el.getBoundingClientRect().width > 0 && !el.closest('#title.gone');
  const name = el => el.id ? `#${el.id}` : `${el.className.baseVal ?? el.className}${el.dataset.hold ?? el.dataset.planet ?? el.dataset.tab ?? ''}`;
  const scrolled = el => el.closest('.p-pages, .b-tiles, #menu, #labRow > *, #shelf .gr-cards, #programPanel .pg-cards, .pg-row > *');      // inside a scrolling list: may run past its edge
  const floating = el => el.closest('.w-port, .plug, #hannesChip, #buildMenu, #labChooser, .egg-spot, .egg-letter');
  const boxes = [], gate = document.querySelector('#gate:not([hidden])');
  for (const el of document.querySelectorAll('button, .panel:not(#menu), #odometer, #labRow, #labBox')) {
    if (!seen(el) || (gate && !gate.contains(el))) continue;
    const r = el.getBoundingClientRect();
    const least = el.closest('#menu') ? 43.5 : W > 600 && H > 500 ? 63.5 : document.body.dataset.place === 'hall' ? 59.5 : 71.5;      // the grown-up menu's own controls follow Apple's 44 pt; an iPad's secondary buttons 64 px (the owner's call), a phone's 72 – the hall's compact ones 60 (D-168; its arrows and tray stay 72: phoneHudProblems)
    if (el.tagName === 'BUTTON' && (r.width < least || r.height < least)) problems.push(`${name(el)} is ${Math.round(r.width)}×${Math.round(r.height)}`);
    if (scrolled(el) || floating(el)) continue;
    if (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1) problems.push(`${name(el)} is off the screen`);
    boxes.push([el, r]);
  }
  for (const [i, [a, ra]] of boxes.entries()) {
    for (const [b, rb] of boxes.slice(i + 1)) {
      if (a.contains(b) || b.contains(a)) continue;
      if (Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left) > 1 && Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top) > 1) problems.push(`${name(a)} overlaps ${name(b)}`);
    }
  }
  for (const el of document.querySelectorAll('body *:not(pre, #fps, script, style)')) {
    const text = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
    if (text && seen(el) && parseFloat(getComputedStyle(el).fontSize) < 16) problems.push(`${name(el)} text is ${getComputedStyle(el).fontSize}`);
  }
  return problems;
});

/**
 * How many pixels of the 3D view are of colour `kind` – 'pink': the Pennaarmur's ink and its own glow (src/gfx/ink.js);
 * 'red': a lab square glowing red, its middle bloomed pink-white (Sendillinn); 'cyan': the lab's glowing letters – within
 * `box` ([left, top, right, bottom] in points; the whole view without one). Everything over the 3D view is hidden for
 * the picture, which is read on a blank page of the same browser (as blinkOffsets does).
 * @param {any} page
 * @param {'pink' | 'red' | 'cyan'} kind
 * @param {number[]} [box]
 */
async function pixels(page, kind, box = [0, 0, Infinity, Infinity]) {
  await page.evaluate(() => { for (const el of document.body.children) if (el.id !== 'stage') /** @type {HTMLElement} */ (el).style.visibility = 'hidden'; });
  const picture = (await page.screenshot()).toString('base64');
  await page.evaluate(() => { for (const el of document.body.children) /** @type {HTMLElement} */ (el).style.visibility = ''; });
  const blank = await page.context().newPage();
  const count = await blank.evaluate(async ([png, kind, [left, top, right, bottom]]) => {
    const image = await createImageBitmap(new Blob([Uint8Array.from(atob(png), c => c.charCodeAt(0))]));
    const g = new OffscreenCanvas(image.width, image.height).getContext('2d');
    g.drawImage(image, 0, 0);
    const { data, width } = g.getImageData(0, 0, image.width, image.height);
    const is = {
      pink: (r, gr, b) => r > 170 && b > 90 && gr < 0.6 * r,
      red: (r, gr, b) => r > 200 && gr < 0.6 * r && b < 0.65 * r,
      cyan: (r, gr, b) => gr > 180 && b > 200,
    }[kind];
    let n = 0;
    for (let i = 0; i < data.length; i += 4) {
      const x = (i / 4) % width, y = Math.floor(i / 4 / width);
      if (x >= left && x < right && y >= top && y < bottom && is(data[i], data[i + 1], data[i + 2])) n++;
    }
    return n;
  }, [picture, kind, box.map(v => Math.min(v, 1e6))]);
  await blank.close();
  return count;
}

/**
 * How far (px) the middle of what blinks in the picture is from each screen point [x, y] in points (a list, in the
 * same order): everything over the 3D view is hidden for nine pictures a quarter of a second apart (the blink's whole
 * round, ~3 s), and where red swings (a port without a wire blinks from cyan to amber, src/gfx/ports.js; moving cyan
 * light hardly has red) within 20 px of a point is its blinking marker. Infinity when nothing blinks there. (The pictures are read on a blank page
 * of the same browser: the game's page only allows its own files.)
 */
async function blinkOffsets(page, points) {
  await page.evaluate(() => { for (const el of document.body.children) if (el.id !== 'stage') /** @type {HTMLElement} */ (el).style.visibility = 'hidden'; });
  const pictures = [];
  for (let i = 0; i < 9; i++) { pictures.push((await page.screenshot()).toString('base64')); await page.waitForTimeout(250); }
  await page.evaluate(() => { for (const el of document.body.children) /** @type {HTMLElement} */ (el).style.visibility = ''; });
  const blank = await page.context().newPage();
  const offsets = await blank.evaluate(async ([pictures, points]) => {
    const pixels = [];
    for (const png of pictures) {
      const image = await createImageBitmap(new Blob([Uint8Array.from(atob(png), c => c.charCodeAt(0))]));
      const g = new OffscreenCanvas(image.width, image.height).getContext('2d');
      g.drawImage(image, 0, 0);
      pixels.push(g.getImageData(0, 0, image.width, image.height));
    }
    const { width, height } = pixels[0], R = 20;
    return points.map(([x, y]) => {
      let sum = 0, sx = 0, sy = 0;
      for (let py = Math.max(0, Math.round(y) - R); py <= Math.min(height - 1, Math.round(y) + R); py++) {
        for (let px = Math.max(0, Math.round(x) - R); px <= Math.min(width - 1, Math.round(x) + R); px++) {
          if ((px - x) ** 2 + (py - y) ** 2 > R * R) continue;
          const red = pixels.map(p => p.data[(py * width + px) * 4]), swing = Math.max(...red) - Math.min(...red);
          if (swing < 40) continue;                                     // (a little shimmer everywhere: dust, the light's jitter)
          sum += swing; sx += swing * px; sy += swing * py;
        }
      }
      return sum > 30000 ? Math.hypot(sx / sum - x, sy / sum - y) : null;
    });
  }, [pictures, points]);
  await blank.close();
  return offsets.map(off => off ?? Infinity);
}

/** Hold a drive button (up, down, left, right, armUp, armDown, open, close) for ms milliseconds, then wait for the robot to stop. */
async function hold(page, key, ms) {
  await holdDrive(page, key, ms);
  await page.waitForTimeout(1200);
}

/**
 * Turn the camera by a finger drag of `dx` pixels, the way a child does: it starts on bare scene (the first spot of a
 * short list, high on the screen, where the page's own element is the canvas – not on a button of the place's tool row,
 * which moves with every new button), then glides across in small steps.
 */
async function turnCamera(page, dx) {
  const { width, height } = page.viewportSize();
  const bare = await page.evaluate(([w, h]) => {
    for (const fy of [0.2, 0.3, 0.12, 0.4, 0.5]) for (const fx of [0.62, 0.8, 0.9, 0.5, 0.35, 0.95]) {
      const x = w * fx, y = h * fy, el = document.elementFromPoint(x, y);
      if (el && el.tagName === 'CANVAS') return [x, y];
    }
    return [w * 0.62, h * 0.2];
  }, [width, height]);
  await page.mouse.move(...bare); await page.mouse.down();
  await page.mouse.move(bare[0] + dx, bare[1], { steps: 12 }); await page.mouse.up();
}

/**
 * Hold a drive button until the squares meter reads `n` – a child lets go at a mark he sees, whatever the speed of his
 * iPad, not after so many seconds – then wait for the robot to stop (it gives up after 15 s and lets go anyway).
 */
async function holdTo(page, key, n) {
  const box = await page.locator(`#drive [data-hold="${key}"]`).boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  for (let waited = 0; waited < 15000 && await squares(page) < n; waited += 50) await page.waitForTimeout(50);
  await page.mouse.up();
  await page.waitForTimeout(1200);
}

/** Slow every animation of the page 20 times (the wipe between places lasts seconds). Returns the function that sets them right again. */
async function slowAnimations(page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Animation.enable');
  await cdp.send('Animation.setPlaybackRate', { playbackRate: 0.05 });
  return async () => { await cdp.send('Animation.setPlaybackRate', { playbackRate: 1 }); await cdp.detach(); };
}

/**
 * Run `go` (the tap that opens the hall) with every animation of the page slowed to a crawl, then press and hold the
 * drive button `key` the moment the hall shows it awake (and Hannes says `line`, when one is given: a lesson's step) – while the wipe is still on its way out, as a quick child's
 * finger is (the smoke test's other waits sit the wipe out, so none of them would see it eat a press). The button is held
 * until `done(arg)` is true in the page (a new hall's first frames can take seconds on a slow chip; he holds until he sees
 * it move; up to 15 s). Returns whether the wipe was still on the screen when the press was made (the check means
 * nothing without it); the wipe then finishes.
 */
async function pressThroughWipe(page, go, key, done, arg, line = '') {
  const normal = await slowAnimations(page);
  await go();
  const selector = `#drive [data-hold="${key}"]`;
  await page.waitForFunction(([s, said]) => document.body.dataset.place === 'hall' && document.querySelector('#drive.on') && !document.querySelector(s)?.classList.contains('asleep')
    && (!said || document.getElementById('hannesText').textContent === said), [selector, line], { timeout: 60000 });
  const covered = await page.evaluate(() => !document.getElementById('veil').hidden);
  const box = await page.locator(selector).boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForFunction(done, arg, { timeout: 15000 }).catch(() => {});
  await page.mouse.up();
  await normal();
  await settled(page, 'hall');
  return covered;
}

/**
 * Hold a drive button until `selector` shows on the page – the tilt table held until the meter says it is up or the car
 * has tipped: a child holds until he sees it, whatever the speed of his iPad (it gives up after 25 s and lets go anyway) –
 * then wait for things to settle.
 */
async function holdUntil(page, key, selector) {
  const box = await page.locator(`#drive [data-hold="${key}"]`).boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.locator(selector).first().waitFor({ timeout: 25000 }).catch(() => {});
  await page.mouse.up();
  await page.waitForTimeout(1200);
}

/**
 * Wait until the theatre's show is in part `name` (data-part). The wait counts the frames the page draws (up to `frames`:
 * 60 a second on a quiet PC), not seconds – a busy PC or a slow first drawing (the stage's programs are made on first use)
 * draws fewer of them in the same time, and the show's own clock (physics steps) runs on drawn frames. True when it got there.
 */
const reachShowPart = (page, name, frames) => page.evaluate(([part, most]) => new Promise(done => {
  let drawn = 0;
  /** One drawn frame: done when the show is in the part, or the budget of frames is spent. */
  const look = () => {
    if (document.getElementById('theatre')?.dataset.part === part) done(true);
    else if (++drawn > most) done(false);
    else requestAnimationFrame(look);
  };
  look();
}), [name, frames]);

const chrome = await openChrome();
try {
  const { browser, url } = chrome;

  // 0. the way in, checked first (the graphics chip's program cache is still cold, as on a first start after an update):
  //    from loading the page through the title and the whole opening show the game never freezes – the longest gap
  //    between two frames (requestAnimationFrame: what he sees) stays under a second on this PC (it was 9–25 s before
  //    the warm-up, B-028; ~0.4 s now); the start button shows within 18 s (12–13 s now, 6–8 s in D-049's days: the shop's shaders are most of it; 25 s before the warm-up), and a tap on
  //    it is answered at once (it was 17–25 s)
  let page = await newPage(browser, { date: QUIET_DAY });
  await page.addInitScript(() => {
    const seen = window.wayIn = { longest: 0, at: 0, ready: 0, tapped: 0, answered: 0 };
    let last = performance.now();
    /** Every frame: the gap since the last one, when the start button came, how long a tap on it waited for a frame. */
    const tick = now => {
      if (now - last > seen.longest) Object.assign(seen, { longest: now - last, at: now });
      last = now;
      if (!seen.ready && document.body?.classList.contains('ready')) seen.ready = now;
      if (seen.tapped && !seen.answered && now > seen.tapped) seen.answered = now - seen.tapped;   // (a frame's time is when it began)
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    addEventListener('click', e => { if (e.target.closest?.('#start')) seen.tapped = performance.now(); }, true);
  });
  await seed(page, url, {});
  await start(page, true);
  await page.waitForFunction(() => !document.body.dataset.show, null, { timeout: 60000 });
  await page.waitForTimeout(1000);
  const wayIn = await page.evaluate(() => window.wayIn), s1 = ms => `${(ms / 1000).toFixed(1)} s`;
  ok(wayIn.ready > 0 && wayIn.ready < 18000, `the start button shows within 18 s (${s1(wayIn.ready)})`);
  ok(wayIn.answered > 0 && wayIn.answered < 1000, `a tap on it is answered at once (the next frame came ${Math.round(wayIn.answered)} ms later)`);
  ok(wayIn.longest < 1000, `no freeze from loading through the opening show: the longest gap between frames is ${Math.round(wayIn.longest)} ms (at ${s1(wayIn.at)})`);
  ok((await codes(page)).length === 0 && consoleErrors(page).length === 0, `the way in: no error codes or console errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);
  await page.context().close();

  // 1. a clean start
  page = await newPage(browser, { date: QUIET_DAY });
  // note every AudioContext the game makes, to see that sound really starts on "Byrja", and count its oscillators (a
  // song's band makes 19 at once, so a song starting shows)
  await page.addInitScript(() => {
    window.audioContexts = [];
    window.oscillators = 0;
    window.AudioContext = class extends AudioContext {
      /** The same as the browser's, but remembered in window.audioContexts. */
      constructor(options) { super(options); window.audioContexts.push(this); }
      /** The browser's oscillator, counted. */
      createOscillator() { window.oscillators++; return super.createOscillator(); }
    };
  });
  /** How many oscillators the game has made so far. */
  const oscillators = () => page.evaluate(() => window.oscillators);
  await seed(page, url, {});
  await page.waitForTimeout(2500);
  ok(await page.evaluate(() => document.body.classList.contains('ready')), 'the game starts and shows the start button');
  ok((await codes(page)).length === 0, `no error codes on a clean start (${await codes(page)})`);
  ok(consoleErrors(page).length === 0, `no console errors (${consoleErrors(page).slice(0, 2)})`);
  ok(await physicsLoaded(page), 'the physics engine loads in the background (its own file)');
  const shot = await page.screenshot();
  ok(shot.length > 100000, `the 3D scene is drawn (screenshot ${Math.round(shot.length / 1024)} KB)`);

  // 1b. the start's steps (src/core/start.js): the page itself shows its title and "Sæki skrár…" before the game's files
  //     have arrived; the start note is gone once the start has finished; a start cut off in the middle (here: the
  //     page opened again while it prepares the graphics, as when the iPad kills it) is logged by the next start as
  //     RA-A08, with the step it reached, the renderer and tier, and the time
  const html = await (await fetch(url)).text();
  ok(html.includes(`<p id="status" data-t="startFiles">${T.startFiles}</p>`) && html.includes(`<h1 data-t="title">${T.title}</h1>`),
    `the page shows its title and "${T.startFiles}" before the game's files arrive`);
  ok(await page.evaluate(() => localStorage.getItem(RA.home + '.start')) === null, 'the start note is gone once the start has finished');
  const cut = await newPage(browser, { date: QUIET_DAY });
  await cut.goto(url + 'manifest.webmanifest');
  await cut.evaluate(() => localStorage.clear());
  await cut.goto(url);
  await cut.waitForFunction(t => document.getElementById('status').textContent === t, T.startGraphics, { timeout: 60000 });
  await cut.goto(url);
  await waitReady(cut);
  const cutLog = await cut.evaluate(() => RA.list().map(e => `${e.code} ${e.detail}`));
  ok(cutLog.length === 1 && /^RA-A08 graphics \d+ % · WebGPU medium · \d+ s$/.test(cutLog[0]) && await cut.evaluate(() => localStorage.getItem(RA.home + '.start')) === null,
    `a start cut off while preparing the graphics: the next start logs RA-A08 with the step (${cutLog})`);
  await cut.context().close();

  // 2. a still shop calms down to 30 frames a second (the ?fps display says so) and wakes up when touched
  const calmPage = await newPage(browser, { date: QUIET_DAY });
  await calmPage.goto(url + '?fps');
  await waitReady(calmPage);
  /** Wait (up to `s` seconds: this PC draws the shop slowly headless) until the ?fps display does or doesn't say "calm". */
  const calmShown = (want, s = 20) => calmPage.waitForFunction(w => document.getElementById('fps').textContent.includes('calm') === w, want, { timeout: s * 1000 }).then(() => true, () => false);
  ok(await calmShown(true), `a still shop is drawn calmly (${await calmPage.locator('#fps').textContent()})`);
  await calmPage.mouse.move(400, 300); await calmPage.mouse.move(420, 310);
  ok(await calmShown(false), 'touching the screen wakes it up');
  await start(calmPage);
  await calmPage.click('#test');
  await calmPage.waitForFunction(() => document.body.dataset.place === 'hall', null, { timeout: 60000 });
  ok(await calmShown(true), 'the test hall calms down too once the robot stands still (its physics can sleep)');
  await calmPage.context().close();

  // 3. "Byrja" starts the sound (sound is on by default) and Hannes says hello with a chime: no errors
  ok(await page.evaluate(() => audioContexts.length) === 0, 'no sound is started before a tap');
  await start(page);
  await page.waitForTimeout(800);
  ok(await page.evaluate(() => audioContexts.length === 1 && audioContexts[0].state === 'running'), 'tapping "Byrja" starts the sound');
  ok(await oscillators() >= 19, `after the opening show the workshop radio plays (its band is made: ${await oscillators()} oscillators)`);
  ok((await codes(page)).length === 0 && consoleErrors(page).length === 0,
    `starting with sound on: no error codes or console errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);

  // 4. Hannes the helper: says hello after "Byrja"; his name unfolds into its words and folds again; a tap sends the chip away
  ok(await page.locator('#hannesChip.show').isVisible() && await page.locator('#hannesText').textContent() === T.hannesSays.hello, 'Hannes says hello after the start');
  /** The words (or letters) of Hannes's name as shown now, one per piece. */
  const name = () => page.locator('#hannesName .h-name').innerText().then(t => t.split('\n'));
  ok((await name()).join('') === T.hannes, `Hannes's name shows as ${T.hannes}`);
  await page.click('#hannesName');
  ok((await name()).join(' ') === T.hannesMeaning.join(' '), "tapping Hannes's name unfolds it into its words");
  await page.click('#hannesName');
  ok((await name()).join('') === T.hannes, 'tapping the name again folds it');
  await page.click('#hannesChip');
  ok(!await page.locator('#hannesChip.show').count() && await page.locator('#hannesOrb').isVisible(), 'tapping the chip folds it into the orb at once');
  // a tap on his face makes him calm ("Rólegur Hannes": sleeping cap, for this session only – src/core/help.js);
  // another tap wakes him ("Ég er hér!") and he explains what is on the screen; calm and awake again, he says it again
  await page.click('#hannesOrb');
  ok(await page.locator('#hannes.resting').count() === 1 && await page.locator('#hannes .h-cap').isVisible() && await page.locator('#hannesText').textContent() === T.hannesSays.resting,
    'a tap on his face: calm Hannes (dim orb, eyes closed, sleeping cap) says how to wake him');
  await page.click('#hannesOrb');
  ok(await page.locator('#hannes.resting').count() === 0 && await page.locator('#hannesText').textContent() === T.hannesSays.awake, 'a tap on the resting orb wakes him: "Ég er hér!"');
  await page.waitForFunction(t => document.getElementById('hannesText').textContent === t, T.hannesSays.explainShop, { timeout: 5000 }).catch(() => {});
  ok(await page.locator('#hannesText').textContent() === T.hannesSays.explainShop, 'then he explains what is on the screen (the workshop)');
  await page.click('#hannesChip');
  await page.click('#hannesOrb');
  await page.click('#hannesOrb');
  await page.waitForFunction(t => document.getElementById('hannesText').textContent === t, T.hannesSays.explainShop, { timeout: 5000 }).catch(() => {});
  ok(await page.locator('#hannesChip.show').count() === 1 && await page.locator('#hannesText').textContent() === T.hannesSays.explainShop, 'calm and woken again, he says the last explanation again');
  await page.waitForTimeout(500);
  ok((await codes(page)).length === 0 && consoleErrors(page).length === 0, 'Hannes causes no errors');

  // 5. the test hall, through the real buttons: "Prófa" opens it with the robot ready to drive
  await page.click('#test');
  await settled(page, 'hall');
  ok((await codes(page)).length === 0 && consoleErrors(page).length === 0,
    `"Prófa" opens the test hall with no error codes or console errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);
  ok(await page.locator('#hannesText').textContent() === T.hannesSays.driveTip, 'Hannes says how to drive');
  ok(await page.locator('#servos').isHidden(), 'one servo: no servo picker');
  const hallShot = await page.screenshot();
  ok(hallShot.length > 100000, `the test hall is drawn (screenshot ${Math.round(hallShot.length / 1024)} KB)`);
  ok(await squares(page) === 0, 'the squares meter starts at 0');
  await holdTo(page, 'up', 3);                                        // held until the meter shows 3 (the first touch in a new hall can wait on its graphics for a second)
  const driven = await squares(page);
  ok(driven >= 3, `holding ⬆ drives the robot (${driven} squares)`);
  await page.click('#drive .plug[data-plug="0"]');                  // the wheels' wire (the starter robot's first)
  await hold(page, 'up', 1000);
  ok(await squares(page) === driven, `with the wheels' wire unplugged the robot doesn't move (${await squares(page)} squares)`);
  ok(await page.locator('#hannesText').textContent() === T.hannesSays.noPowerWheels && await page.locator('#hannesLine.on').count() === 1,
    'Hannes says why, with a line to the plug');
  await page.click('#drive .plug[data-plug="0"]');
  ok(await page.locator('#hannesText').textContent() === T.hannesSays.powerBack, 'plugged back in: Hannes says well done');
  await holdTo(page, 'down', driven + 3);                             // backwards: ahead lies the bowling lane's end
  ok(await squares(page) >= driven + 3, `plugged back in, it drives again (${await squares(page)} squares)`);
  await hold(page, 'armDown', 600);
  await hold(page, 'open', 400);
  await page.click('#reset');
  await page.waitForTimeout(500);
  ok(await squares(page) === 0, 'start again: the robot is back on the start pad (squares meter at 0)');

  // the speed switch in the arrows' top corners: the hall opens on the hare; on the snail ⬆ held 1 s drives about half as far
  /** Which end of the speed switch glows ('slow' or 'fast'). */
  const pace = () => page.locator('#drive .pace[aria-pressed=true]').getAttribute('data-pace');
  ok(await pace() === 'fast', 'the speed switch starts on the hare');
  await page.click('#drive .pace[data-pace=slow]');
  await hold(page, 'up', 1000);
  const slowly = await squares(page);
  await page.click('#drive .pace[data-pace=fast]');
  await page.click('#reset');
  await page.waitForTimeout(500);
  await hold(page, 'up', 1000);                                       // the hare again, right after (a busy machine slows both alike)
  const fully = await squares(page);
  ok(slowly >= 1 && slowly <= Math.ceil(fully * 0.65), `on the snail ⬆ held 1 s drives about half as far as on the hare (${slowly} squares; ${fully})`);
  await page.click('#reset');
  await page.waitForTimeout(500);
  ok(await pace() === 'fast' && await squares(page) === 0, 'a tap on the hare: full speed again');

  // the gravity switch: each planet glows when tapped and Hannes says a fact about it; "tidy" puts the toys back
  /** The planet the gravity switch shows as chosen. */
  const planet = () => page.locator('#gravity [aria-pressed=true]').getAttribute('data-planet');
  ok(await planet() === 'earth', 'the hall opens on Earth');
  for (const [key, says] of [['moon', 'gravityMoon'], ['mars', 'gravityMars'], ['earth', 'gravityEarth']]) {
    await pickPlanet(page, key);
    ok(await planet() === key && await page.locator('#hannesText').textContent() === T.hannesSays[says], `tapping ${key}: it glows and Hannes says "${T.hannesSays[says]}"`);
  }
  await pickPlanet(page, 'moon');
  await hold(page, 'up', 600);
  ok(await squares(page) >= 1, `on the Moon the robot still drives (${await squares(page)} squares)`);
  await pickPlanet(page, 'earth');
  await tool(page, '#tidy');
  await page.waitForTimeout(500);
  ok((await codes(page)).length === 0 && consoleErrors(page).length === 0,
    `the gravity switch and "tidy" cause no error codes or console errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);
  await page.click('#reset');
  await page.waitForTimeout(500);

  // the dance button: the robot dances a ready-made program to its end (the button shows it), the drive buttons rest
  // meanwhile; a second tap stops a dance
  /** True while the dance button shows that the robot is dancing. */
  const dancing = () => page.locator('#dance').getAttribute('aria-pressed').then(v => v === 'true');
  const beforeDance = await oscillators();
  await tool(page, '#dance');
  ok(await dancing() && await page.locator('#hannesText').textContent() === T.hannesSays.dance && await page.locator('#dance').innerText() === T.drive.danceStop,
    '"Dansa" starts the dance: the button turns into "Stoppa" and Hannes cheers');
  await page.waitForTimeout(500);
  ok(await oscillators() - beforeDance >= 19, `the dance has its own song (its band is made: ${await oscillators() - beforeDance} oscillators)`);
  await page.waitForTimeout(6000);
  const danceShot = await page.screenshot();
  ok(await dancing() && await page.locator('#nowBlock').getAttribute('data-block') !== null && await squares(page) >= 1,
    `mid-dance the chip shows the running block and the robot has moved (${await squares(page)} squares)`);
  ok(await page.evaluate(() => getComputedStyle(document.querySelector('#drive [data-hold=up]')).pointerEvents) === 'none', 'the drive buttons rest while it dances');
  ok(danceShot.length > 100000, `the dance is drawn (screenshot ${Math.round(danceShot.length / 1024)} KB)`);
  const danceStart = Date.now();
  await page.waitForFunction(() => document.getElementById('dance').getAttribute('aria-pressed') === 'false', null, { timeout: 120000 }).catch(() => {});
  const danceSeconds = 6 + (Date.now() - danceStart) / 1000;
  ok(!await dancing() && danceSeconds > 15 && await page.locator('#dance').innerText() === T.drive.dance,
    `the dance plays to its end by itself (${danceSeconds.toFixed(0)} s) and the button is "Dansa" again`);
  await page.waitForTimeout(600);
  const danced = await squares(page);
  await hold(page, 'up', 600);
  ok(await squares(page) > danced, `after the dance the drive buttons work again (${danced} → ${await squares(page)} squares)`);
  await tool(page, '#dance');
  await page.waitForTimeout(2500);
  await tool(page, '#dance');
  ok(!await dancing(), 'a second tap stops the dance');
  await page.waitForTimeout(1500);
  const stopped = await squares(page);
  await page.waitForTimeout(1500);
  ok(await squares(page) === stopped, 'and the robot stands still');
  ok((await codes(page)).length === 0 && consoleErrors(page).length === 0,
    `dancing causes no error codes or console errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);
  await page.click('#back');
  await settled(page, 'shop');
  ok(await page.locator('#test').isVisible() && await page.locator('#drive.on').count() === 0, '"Verkstæði" goes back to the workshop');
  await page.click('#test');
  await settled(page, 'hall');
  ok(await planet() === 'earth', 'back in the hall it is Earth again (the Moon was only for that visit)');
  await page.click('#back');
  await settled(page, 'shop');
  ok((await codes(page)).length === 0 && consoleErrors(page).length === 0,
    `driving, the arm, the claw, the plugs and going back cause no errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);

  // 5a2. the wipe never eats a touch: a plain "Prófa" and ⬆ pressed the moment the hall shows it, with the wipe still on
  //      its way out (every animation slowed 20 times) – the robot drives at once, as it does for a child who is quick.
  const wiped = await pressThroughWipe(page, () => page.click('#test'), 'up', () => Number(document.getElementById('odometer').dataset.squares) > 0);
  ok(wiped, 'the press was made while the wipe was still on the screen');
  ok(await squares(page) > 0, `⬆ pressed as soon as the hall shows it drives the robot, wipe or no wipe (${await squares(page)} squares)`);
  // and the other way: back in the workshop, Námskort and "Prófa" answer a tap made while the wipe is still on its way out
  for (const button of ['#courseOpen', '#test']) {
    const normal = await slowAnimations(page);
    const back = await page.locator('#back').boundingBox();
    await page.mouse.click(back.x + back.width / 2, back.y + back.height / 2);       // (by hand: a slowed button never counts as standing still)
    await page.waitForFunction(b => document.body.dataset.place === 'shop' && document.getElementById('veil').hasAttribute('data-leaving') && document.querySelector(b)?.checkVisibility(), button, { timeout: 60000, polling: 100 });
    const box = await page.locator(button).boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await normal();
    if (button === '#test') {
      ok(await page.waitForFunction(() => document.body.dataset.place === 'hall', null, { timeout: 30000, polling: 100 }).then(() => true, () => false),
        'a tap on "Prófa" made while the wipe is still leaving the hall opens the hall again');
      await settled(page, 'hall');
      await page.click('#back');
      await settled(page, 'shop');
    } else {
      ok(await page.locator('#course').isVisible(), 'a tap on Námskort made while the wipe is still leaving the hall opens the map');
      await settled(page, 'shop');
      await page.click('#course .panel-x');
      await page.click('#test');                                              // (and into the hall again for the next round)
      await settled(page, 'hall');
    }
  }

  // 5b. the ring, through the real buttons: "Bardagi" opens it; the entrance: his robot drops into the blue corner with
  //     its title card (its name with its personality's flavour, its ring title) and Hannes's "Í bláa horninu…", then
  //     Kubbur into the red one; his name plate shows its name (a robot he never named: its personality's, "Kátur");
  //     the spot comes back to his corner for its swig of oil (the crane's can, src/scenes/swig.js);
  //     they count down (Hannes says the robot fights by itself), the bell rings, they fight by themselves – a fight is the
  //     best of three rounds (each a ring-out, a knock-out or points – at most 30 s): the round lights fill in, after a
  //     round the corner break (an hourglass ring, his robot's swig of oil; a tap stops it and goes on to "Lota 2!") – to a
  //     winner, the bell again, the banner, "Aftur!" and the opponents' pictures follow and the save counts the fight (and a
  //     win); "Aftur!" starts another fight with a corner break first (his swig, no entrance; after his win the opponent's
  //     new entrance), "Verkstæði" goes back
  await page.click('#ringOpen');
  await settled(page, 'ring');
  ok((await codes(page)).length === 0 && consoleErrors(page).length === 0 && await page.locator('#fight.on').count() === 1,
    `"Bardagi" opens the ring with its screen, no error codes or console errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);
  /** Where the bout is: #fight's data-phase. */
  const phase = () => page.locator('#fight').getAttribute('data-phase');
  /**
   * Play the fight in `page` through to its end (phase 'over'), tapping through every corner break, for at most ms: returns
   * { over, breaks (the corner breaks seen), clinch (Hannes called a clinch: "Fastir!") }.
   */
  async function untilOver(page, ms) {
    const seen = { over: false, breaks: 0, clinch: false }, t0 = Date.now();
    for (let rest = false; Date.now() - t0 < ms;) {
      const now = await page.evaluate(() => ({ phase: document.getElementById('fight').dataset.phase, rest: document.getElementById('fight').dataset.rest === '1', says: document.getElementById('hannesText')?.textContent }));
      seen.clinch ||= now.says === T.hannesSays.annClinch;
      if (now.phase === 'over') return { ...seen, over: true };
      if (now.rest && !rest) seen.breaks++;
      if (now.rest) await page.click('#fight .f-skip').catch(() => {});
      rest = now.rest;
      await page.waitForTimeout(now.rest ? 1500 : 150);
    }
    return seen;
  }
  await page.locator('#fight .f-title').waitFor({ state: 'visible', timeout: 8000 }).catch(() => {});
  const card = await page.locator('#fight .f-title strong').textContent();
  const ringRobot = await page.evaluate(k => JSON.parse(localStorage.getItem(k) ?? '{}').robots?.[0], KEY) ?? starterRobotData();
  const ringName = ringRobot.name || T.personalities.names[characterOf(ringRobot)], cardName = await page.locator('#fight .f-title .f-name').textContent();
  ok(await phase() === 'entrance' && T.fight.titles.includes(card) && cardName === `${ringName} ${T.personalities.titles[characterOf(ringRobot)]}`
    && await page.locator('#hannesText').textContent() === T.hannesSays.annBlue, `the entrance: his robot's title card ("${cardName}", "${card}") and Hannes's call`);
  ok(await page.locator('#fight .f-mine').textContent() === ringName && await page.locator('#fight .f-blue .f-face .icon').count() === 1,
    `his name plate shows his robot's name and face ("${ringName}")`);
  await page.locator('#fight .f-title strong', { hasText: T.fight.foeTitles.kubbur }).waitFor({ timeout: 8000 }).catch(() => {});
  ok(await page.locator('#fight .f-title strong').textContent() === T.fight.foeTitles.kubbur, `then Kubbur's ("${T.fight.foeTitles.kubbur}")`);
  await page.waitForFunction(() => document.getElementById('fight').dataset.swig === '1', null, { timeout: 10000 }).catch(() => {});
  ok(await phase() === 'entrance' && await page.locator('#fight').getAttribute('data-swig') === '1', 'then, still in the entrance, his robot takes its swig of oil');
  await page.waitForFunction(() => document.getElementById('fight').dataset.phase === 'count', null, { timeout: 15000 }).catch(() => {});
  ok(await phase() === 'count' && ['3', '2', '1'].includes(await page.locator('#fight .f-big').textContent()) && await page.locator('#fight .f-title').isHidden(),
    'the countdown shows 3, 2, 1 (the title card has gone)');
  await page.waitForTimeout(200);
  ok(await page.locator('#hannesText').textContent() === T.hannesSays.fightHello, 'Hannes says the robot fights by itself');
  await page.waitForFunction(() => document.getElementById('fight').dataset.phase === 'fight', null, { timeout: 15000 });
  ok(await page.locator('#fight').getAttribute('data-bells') === '1', 'the bell rings as the bout starts');
  await page.waitForTimeout(2500);
  const ringShot = await page.screenshot();
  ok(ringShot.length > 100000, `mid-bout the ring is drawn (screenshot ${Math.round(ringShot.length / 1024)} KB)`);
  const boutStart = Date.now();
  // the first round ends and the fight goes on: a light fills in, the corner break comes (an hourglass ring, a tap goes on)
  await page.waitForFunction(() => document.getElementById('fight').dataset.rest === '1' || document.getElementById('fight').dataset.phase === 'over', null, { timeout: 120000 }).catch(() => {});
  const lights = await page.locator('#fight').getAttribute('data-rounds');
  ok(await page.locator('#fight').getAttribute('data-rest') === '1' && /^[01]--$/.test(lights) && await page.locator('#fight .f-rest').isVisible() && await page.locator('#fight .f-skip').isVisible()
    && await page.locator('#fight .f-rounds i[data-w]:not([data-w="-1"])').count() === 1, `one round does not end the fight: its light is on (${lights}), the corner break shows its ring of light`);
  await page.waitForFunction(() => document.getElementById('fight').dataset.swig === '1', null, { timeout: 3000 }).catch(() => {});
  ok(await page.locator('#fight').getAttribute('data-swig') === '1', 'in the corner break his robot takes its swig of oil');
  await page.click('#fight .f-skip');
  await page.waitForTimeout(100);
  ok(await page.locator('#fight').getAttribute('data-swig') === '', 'a tap stops the swig');
  await page.waitForFunction(t => document.querySelector('#fight .f-big').textContent === t, T.fight.round[2], { timeout: 5000 }).catch(() => {});
  ok(await page.locator('#fight .f-big').textContent() === T.fight.round[2], 'a tap on the break goes on to "Lota 2!"');
  await page.waitForFunction(() => document.getElementById('fight').dataset.rest === '', null, { timeout: 5000 }).catch(() => {});
  await page.waitForFunction(() => document.getElementById('fight').dataset.phase === 'count', null, { timeout: 5000 }).catch(() => {});
  ok(await phase() === 'count', 'then the countdown of round 2 starts');
  const played = await untilOver(page, 240000);
  const winner = Number(await page.locator('#fight').getAttribute('data-winner'));
  const roundsDone = (await page.locator('#fight').getAttribute('data-rounds')).replace(/-/g, '');
  ok(played.over && [0, 1].includes(winner) && roundsDone.length >= 2 && [...roundsDone].filter(w => Number(w) === winner).length === 2
    && await page.locator('#fight').getAttribute('data-bells') === String(2 * roundsDone.length),
    `the fight ends with a winner by itself (${winner === 0 ? 'his robot' : 'Kubbur'}, rounds ${roundsDone}, after ${((Date.now() - boutStart) / 1000 + 2.5).toFixed(0)} s): two rounds won, a bell at each round's start and end`);
  // (the best moment again and a winner photo come first: a tap goes on past each)
  for (let t = 0; t < 60 && !await page.locator('#again').isVisible(); t++) {
    if (await page.locator('#fight .f-skip').isVisible()) await page.click('#fight .f-skip');
    await page.waitForTimeout(500);
  }
  await page.locator('#again').waitFor({ state: 'visible', timeout: 15000 });
  ok(await page.locator('#fight .f-pick').count() === 3 && await page.locator('#fight .f-pick.on[data-foe=kubbur]').count() === 1, 'the three opponents show beside it, Kubbur ringed');
  // (a first win against Kubbur ends with the winner photo instead of the banner)
  const banner = await page.locator('.f-result').isVisible() ? await page.locator('.f-result b').textContent() : 'photo';
  ok(banner === (winner === 0 ? T.fight.won : T.fight.lost) || (winner === 0 && banner === 'photo'), `then the banner says "${banner}" (or the winner photo said it) and "Aftur!" shows`);
  await page.waitForTimeout(500);
  const fights = await fromSave(page, () => page.evaluate(k => JSON.parse(localStorage.getItem(k)).fights, KEY), f => f.bouts === 1);
  const belts = winner === 0 ? { [ringRobot.id]: ['kubbur'] } : {};
  ok(JSON.stringify({ bouts: fights.bouts, won: fights.won, foe: fights.foe, belts: fights.belts }) === JSON.stringify({ bouts: 1, won: winner === 0 ? 1 : 0, foe: 'kubbur', belts }),
    `the save counts the fight once (and the win, and its belt – not once a round): ${JSON.stringify(fights)}`);
  await page.click('#again');
  await page.waitForFunction(() => document.getElementById('fight').dataset.phase !== 'over', null, { timeout: 15000 }).catch(() => {});   // (an opponent that comes back with something is built and made ready first)
  await page.waitForTimeout(300);
  // (after his win Kubbur comes back with a Lóð against his claw, D-173: that is a new entrance first)
  ok(await phase() === (winner === 0 ? 'entrance' : 'rest') && await page.locator('.f-result').isHidden() && await page.locator('#again').isHidden(), `"Aftur!" starts another fight (${winner === 0 ? 'Kubbur comes back with something: its entrance first' : 'a corner break first, with his swig of oil'})`);
  await page.click('#ringBack');
  await settled(page, 'shop');
  ok(await page.locator('#fight.on').count() === 0 && await page.locator('#ringOpen').isVisible(), '"Verkstæði" goes back to the workshop');
  ok((await codes(page)).length === 0 && consoleErrors(page).length === 0,
    `the ring causes no error codes or console errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);

  // 5c. Brautasmiðja (D-155, src/ui/arrange.js): the hall button with the crate over the squares opens it – the drive
  //     buttons step aside, the squares glow and Hannes says what to do. He drags the crate tower to a new square, drags
  //     the pins onto the bin, drags the jump ramp to where they stood, turns it twice and undoes the second turn, then taps
  //     ✓ and drives in his own hall. Every change is saved at once; after a reload his hall is still there; "Raða aftur"
  //     puts it back as built (the save says null again).
  await page.click('#test');
  await settled(page, 'hall');
  /** His hall in the save (null: the hall as built). */
  const hallSaved = () => page.evaluate(k => JSON.parse(localStorage.getItem(k)).hall.props, KEY);
  /** A prop of his hall in the save, by id (undefined: taken away). */
  const savedProp = async id => (await hallSaved())?.find(p => p.id === id);
  /** Where a prop's middle is on the screen now ([x, y]). */
  const spotOf = id => page.evaluate(i => { const s = getComputedStyle(document.querySelector(`.ar-spot[data-prop="${i}"]`)); return [parseFloat(s.left), parseFloat(s.top)]; }, id);
  /** Drag from screen point `from` to `to` with the mouse (a finger), in small steps. The prop floats 60 px above the finger: it lands where `to` is. */
  async function dragProp(from, to) {
    await page.mouse.move(from[0], from[1]);
    await page.mouse.down();
    await page.mouse.move(to[0], to[1] + 60, { steps: 16 });
    await page.waitForTimeout(150);
    await page.mouse.up();
    await page.waitForTimeout(300);
  }
  await tool(page, '#arrangeOpen');
  await page.waitForTimeout(800);
  ok(await page.locator('#arrange.on').count() === 1 && await page.locator('#drive.arranging').count() === 1 && await page.locator('#drive [data-hold=up]').isHidden()
    && await page.locator('#hannesText').textContent() === T.hannesSays.arrangeHello && await page.locator('#arUndo').isDisabled() && await page.locator('#arHome').isDisabled(),
    'Brautasmiðja opens: the drive buttons step aside, Hannes says what to do, undo and Raða aftur sleep (nothing to take back)');
  const towerAt = await spotOf('tower');
  await dragProp(towerAt, [towerAt[0] + 160, towerAt[1] - 20]);
  const towerSaved = await fromSave(page, () => savedProp('tower'), p => !!p && (p.square[0] !== -6 || p.square[1] !== 6));
  ok(towerSaved && towerSaved.square[0] > -6, `the crate tower dragged to the right lands on a new square, saved at once (${JSON.stringify(towerSaved)})`);
  const pinsAt = await spotOf('pins');
  await page.mouse.move(pinsAt[0], pinsAt[1]);
  await page.mouse.down();
  await page.mouse.move(pinsAt[0] + 20, pinsAt[1] + 20, { steps: 4 });
  const binBox = await page.locator('#arBin').boundingBox();
  ok(!!binBox, 'while he drags, the bin shows');
  await page.mouse.move(binBox.x + binBox.width / 2, binBox.y + binBox.height / 2, { steps: 12 });
  ok(await page.locator('#arBin.hot').count() === 1, 'over the bin it glows');
  await page.mouse.up();
  ok(await fromSave(page, async () => !await savedProp('pins'), v => v) && await page.locator('#arBin').isHidden(), 'the pins dropped on the bin are taken away (saved), the bin hides');
  await dragProp(await spotOf('jump'), pinsAt);
  const ramp = await fromSave(page, () => savedProp('jump'), p => p.square[0] !== 11);
  ok(ramp.square[0] < 5, `the jump ramp dragged to where the pins stood (${JSON.stringify(ramp)})`);
  ok(await page.locator('#arPick').isVisible(), 'the ramp he just moved stays picked: its turn and bin buttons show over it');
  await page.click('#arTurn');
  await page.click('#arTurn');
  ok((await fromSave(page, () => savedProp('jump'), p => p.turn === 2)).turn === 2, 'two taps on the turn button: two quarter turns');
  await page.click('#arUndo');
  ok((await fromSave(page, () => savedProp('jump'), p => p.turn === 1)).turn === 1, 'undo takes back the last turn');
  const towerNow = await spotOf('tower'), towerWas = JSON.stringify(await savedProp('tower'));
  await page.mouse.click(...towerNow);
  await page.waitForTimeout(300);
  ok(await page.locator('#arPick').isVisible(), 'tap-tap: a tap on the crate tower picks it…');
  await page.mouse.click(towerNow[0] - 120, towerNow[1] + 30);
  ok(await fromSave(page, async () => JSON.stringify(await savedProp('tower')) !== towerWas, v => v), `…and a tap on the floor puts it there (${towerWas} → ${JSON.stringify(await savedProp('tower'))})`);
  // the view slides under one finger without a jump – even when the finger sends several moves between two frames (a fast
  // finger, a slow iPad: four bursts of six here) it slides once, by the finger's own way, and lets go where it was; a
  // second finger put down on the floor turns nothing
  const spotsNow = await Promise.all(['tower', 'crate-corner', 'crate-back', 'pins', 'dominoes', 'ball', 'jump'].map(spotOf));
  const bare = await page.evaluate(spots => {
    let best = [0, 0], most = 0;
    for (let x = 160; x < innerWidth - 160; x += 40) for (let y = 200; y < innerHeight - 260; y += 40) {
      const d = Math.min(...spots.map(([sx, sy]) => Math.hypot(sx - x, sy - y)));
      if (d > most && document.elementFromPoint(x, y)?.tagName === 'CANVAS') { most = d; best = [x, y]; }
    }
    return best;
  }, spotsNow);
  const view0 = await spotOf('tower');
  await page.evaluate(() => { const at = window.slid = { spots: [] }; const frame = () => { const s = getComputedStyle(document.querySelector('.ar-spot[data-prop="tower"]')); at.spots.push([parseFloat(s.left), parseFloat(s.top)]); at.id = requestAnimationFrame(frame); }; frame(); });
  await page.mouse.move(...bare);
  await page.mouse.down();
  for (let burst = 1; burst <= 4; burst++) {
    await page.evaluate(([x, y, k]) => { for (let i = 1; i <= 6; i++) window.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, clientX: x + 40 * (k - 1 + i / 6), clientY: y, bubbles: true })); }, [...bare, burst]);
    await page.waitForTimeout(40);
  }
  await page.waitForTimeout(300);
  const view1 = await spotOf('tower');
  const errorsBefore = page.errors.length;
  await page.evaluate(([x, y]) => {
    const canvas = document.elementFromPoint(x, y), at = { pointerId: 2, clientX: x, clientY: y, bubbles: true };
    canvas.dispatchEvent(new PointerEvent('pointerdown', at));
    window.dispatchEvent(new PointerEvent('pointermove', { ...at, clientX: x + 120, clientY: y + 60 }));
    window.dispatchEvent(new PointerEvent('pointerup', at));
  }, [bare[0] + 160, bare[1]]);
  await page.waitForTimeout(300);
  const view2 = await spotOf('tower');
  await page.mouse.up();
  await page.waitForTimeout(400);
  const view3 = await spotOf('tower');
  const track = await page.evaluate(() => { cancelAnimationFrame(window.slid.id); return window.slid.spots; });
  const worst = track.reduce((m, s, i) => (i ? Math.max(m, Math.hypot(s[0] - track[i - 1][0], s[1] - track[i - 1][1])) : m), 0);
  ok(Math.abs(view1[0] - view0[0] - 160) < 40 && Math.abs(view1[1] - view0[1]) < 30 && worst < 80,
    `a floor drag with many moves between frames slides the view by the finger's own way (160 px → ${Math.round(view1[0] - view0[0])}, ${Math.round(view1[1] - view0[1])}; the most a frame moved it: ${Math.round(worst)} px)`);
  ok(Math.hypot(view2[0] - view1[0], view2[1] - view1[1]) < 6 && Math.hypot(view3[0] - view2[0], view3[1] - view2[1]) < 6 && page.errors.length === errorsBefore,
    `a second finger on the floor turns nothing, and letting go keeps the view where it was (${Math.round(Math.hypot(view2[0] - view1[0], view2[1] - view1[1]))} px, ${Math.round(Math.hypot(view3[0] - view2[0], view3[1] - view2[1]))} px, ${page.errors.length - errorsBefore} errors)`);
  await page.click('#arDone');
  await page.waitForTimeout(800);
  ok(await page.locator('#arrange.on').count() === 0 && await page.locator('#drive [data-hold=up]').isVisible(), '✓ ends it: the drive buttons are back');
  await hold(page, 'up', 1200);
  ok(await squares(page) >= 1, `he drives in his own hall (${await squares(page)} squares)`);
  ok((await codes(page)).length === 0 && consoleErrors(page).length === 0, `Brautasmiðja causes no error codes or console errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);
  const hallBefore = await hallSaved();
  await page.reload();
  await waitReady(page);
  await start(page);
  ok(JSON.stringify(await hallSaved()) === JSON.stringify(hallBefore), 'after a reload his hall is still in the save');
  await page.click('#test');
  await settled(page, 'hall');
  await tool(page, '#arrangeOpen');
  await page.waitForTimeout(800);
  ok(await page.locator('.ar-spot[data-prop=pins][data-at=gone]').count() === 1 && await page.locator('#arHome').isEnabled(), 'and in the hall: the pins are still away, Raða aftur is awake');
  await page.click('#arHome');
  ok(await fromSave(page, async () => (await hallSaved()) === null, v => v) && await page.locator('.ar-spot[data-prop=pins][data-at=here]').count() === 1, 'Raða aftur: the hall as built again (the save says null)');
  await page.click('#arDone');
  await page.waitForTimeout(500);
  await page.click('#back');
  await settled(page, 'shop');

  // 5c. Brautasmiðja part 2 (D-155): the tray of things he can add, the hall's room, his three courses. On the floor tier
  //     (?tier=floor: the least room, 12 more things) he drags a cone from the tray onto a square, taps the crate tile and
  //     then squares (tap-tap), until the tray dims and Hannes says "Salurinn er fullur!" once (a tap on a dim tile only
  //     shakes it); a thing dragged to the bin makes room for one more. Courses: a tap on the second picture starts a hall
  //     as built, what he adds there saves itself, and the first picture has his first hall again.
  await page.goto(url + '?tier=floor');
  await waitReady(page);
  await start(page);
  await page.click('#test');
  await settled(page, 'hall');
  await tool(page, '#arrangeOpen');
  await page.waitForTimeout(800);
  await page.evaluate(() => {
    window.said = [];
    new MutationObserver(() => { if (document.getElementById('hannesText').textContent.includes('fullur')) said.push(Date.now()); })
      .observe(document.getElementById('hannesText'), { childList: true, characterData: true, subtree: true });
  });
  const trayTiles = await page.locator('.ar-tile').evaluateAll(els => els.map(el => { const r = el.getBoundingClientRect(); return { kind: el.dataset.kind, w: r.width, h: r.height }; }));
  ok(trayTiles.map(t => t.kind).join() === 'crate,pin,ball,cone,ramp,wall,bin,ring' && trayTiles.every(t => t.w >= 72 && t.h >= 72) && await page.locator('#arTray.full').count() === 0,
    `the tray has a picture of a crate, a pin, a ball, a cone, a ramp, a low wall, a bin and a ring, each big enough for a finger, and it is not dim (${trayTiles.map(t => t.kind)})`);
  /** The saved hall's added things (ids that start with new-). */
  const added = async () => ((await hallSaved()) ?? []).filter(p => p.id.startsWith('new-'));
  /** The centre of tray tile `kind` on the screen. */
  const tileAt = async kind => { const b = await page.locator(`.ar-tile[data-kind=${kind}]`).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  // drag a cone from the tray: it floats above the finger, lands where the finger says
  await dragProp(await tileAt('cone'), [330, 380]);
  const cones = await fromSave(page, added, v => v.length === 1);
  ok(cones.length === 1 && cones[0].id === 'new-cone-1', `a cone dragged from the tray onto the floor is in his hall, saved (${JSON.stringify(cones)})`);
  // tap-tap: the crate tile glows, each floor tap puts a crate there, until the hall is full
  await page.mouse.click(...await tileAt('crate'));
  ok(await page.locator('.ar-tile[data-kind=crate][aria-pressed=true]').count() === 1, 'a tap on the crate tile arms it (it glows)');
  const grid = [];
  for (let y = 200; y <= 600; y += 47) for (let x = 100; x <= 900; x += 53) grid.push([x, y]);
  for (const [x, y] of grid) {
    if (await page.locator('#arTray.full').count()) break;
    if (await page.locator('.ar-tile[data-kind=crate][aria-pressed=true]').count() === 0) await page.mouse.click(...await tileAt('crate'));   // (a tap that lands on a thing picks it and lets the tile go: tap the tile again)
    await page.mouse.click(x, y);
    await page.waitForTimeout(120);
  }
  const filled = await fromSave(page, added, v => v.length >= 12);   // (the save follows a moment after the last tap)
  ok(await page.locator('#arTray.full').count() === 1 && filled.length === 12 && (await page.locator('#hannesText').textContent()) === T.hannesSays.hallFull,
    `the floor tier has room for 12 more things: the tray dims and Hannes says "${T.hannesSays.hallFull}" (${filled.length} added)`);
  await page.mouse.click(...await tileAt('crate'));          // (a dim tile: it shakes and nothing is added)
  await page.mouse.click(...await tileAt('cone'));
  await page.mouse.click(300, 300);
  await page.waitForTimeout(500);
  ok((await added()).length === 12 && (await page.evaluate(() => said.length)) === 1, `past the room nothing is added, and he is told once (told ${await page.evaluate(() => said.length)}×)`);
  // take one away on the bin: the tray wakes, one more fits
  const lastAt = await spotOf(filled.at(-1).id);
  await page.mouse.move(...lastAt);
  await page.mouse.down();
  await page.mouse.move(lastAt[0] + 20, lastAt[1] + 20, { steps: 4 });
  const bin = await page.locator('#arBin').boundingBox();
  await page.mouse.move(bin.x + bin.width / 2, bin.y + bin.height / 2, { steps: 12 });
  await page.mouse.up();
  await page.waitForTimeout(500);
  ok((await added()).length === 11 && await page.locator('#arTray.full').count() === 0, 'a thing dragged onto the bin leaves the hall and the tray wakes: there is room for one more');
  await page.mouse.click(...await tileAt('cone'));
  await page.mouse.click(grid[0][0] + 35, grid[0][1] + 27);
  await page.waitForTimeout(400);
  const nowAdded = (await added()).length;
  ok(nowAdded >= 11, `…and he can add again (${nowAdded} added)`);
  // courses: the second one is a hall as built; the first keeps his things
  const hallOne = JSON.stringify(await hallSaved());
  await page.locator('.ar-course[data-course="1"]').click();
  await page.waitForTimeout(500);
  ok(await hallSaved() === null && await page.locator('.ar-course[data-course="1"][aria-pressed=true]').count() === 1 && await page.locator('#arTray.full').count() === 0,
    'a tap on the second course: a hall as built, that course is the one he is on');
  await page.mouse.click(...await tileAt('crate'));
  await page.mouse.click(300, 400);
  await page.waitForTimeout(400);
  const hallTwo = await hallSaved();
  ok(hallTwo?.some(p => p.id === 'new-crate-1'), 'what he adds there is saved on that course');
  await page.locator('.ar-course[data-course="0"]').click();
  await page.waitForTimeout(500);
  ok(JSON.stringify(await hallSaved()) === hallOne, 'the first course has his first hall again');
  const courses = await page.evaluate(k => JSON.parse(localStorage.getItem(k)).hall, KEY);
  ok(courses.course === 0 && courses.courses.length === 3 && JSON.stringify(courses.courses[0]) === hallOne && courses.courses[1]?.some(p => p.id === 'new-crate-1'), 'the save keeps the three courses');
  // bins and rings (the throwing corner's targets): on the third course (a hall as built) a bin dragged from the tray and a
  // ring tap-tapped onto a square are his – saved as new-bin-1 and new-ring-1, drawn on the course's picture – and Raða
  // aftur takes them away again
  await page.locator('.ar-course[data-course="2"]').click();
  await page.waitForTimeout(500);
  await dragProp(await tileAt('bin'), [300, 420]);
  await page.mouse.click(...await tileAt('ring'));
  await page.mouse.click(560, 420);
  const targets = await fromSave(page, added, v => v.some(p => p.id === 'new-bin-1') && v.some(p => p.id === 'new-ring-1'));
  ok(targets.some(p => p.id === 'new-bin-1') && targets.some(p => p.id === 'new-ring-1'), `a bin dragged from the tray and a ring tapped onto a square are in his hall, saved (${JSON.stringify(targets)})`);
  ok(await page.locator('.ar-course[data-course="2"] .m-bin').count() === 1 && await page.locator('.ar-course[data-course="2"] .m-ring').count() === 1, 'and the picture of the third course shows them from above');
  await page.click('#arDone');
  await page.waitForTimeout(800);
  await hold(page, 'up', 600);
  ok(await page.locator('#drive [data-hold=up]').isVisible() && (await codes(page)).length === 0 && consoleErrors(page).length === 0,
    `and he drives in it: no error codes or console errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);
  await page.click('#back');
  await settled(page, 'shop');

  // 6. the gear: a short tap only shows "Haltu inni"; a hold opens the grown-up gate (a sum on a number pad, D-057):
  //    Loka goes back, a wrong answer shakes and keeps the menu shut, the right one opens the menu
  await page.locator('#gear').click();
  ok(await page.locator('#menu').isHidden(), 'a short tap on the gear does not open the menu');
  await holdGear(page, { answer: false });
  const firstSum = await page.locator('.gt-sum span').textContent();
  ok(await page.locator('#gate').isVisible() && await page.locator('#menu').isHidden() && /^\d × \d \+ \d\d$/.test(firstSum),
    `holding the gear opens the grown-up gate, not the menu (${firstSum})`);
  await page.click('#gateClose');
  ok(await page.locator('#gate').isHidden() && await page.locator('#menu').isHidden(), 'Loka closes the gate and the menu stays shut');
  await holdGear(page, { answer: false });
  await answerGate(page, 1);
  ok(await page.locator('#gate.gt-no').count() === 1 && await page.locator('#menu').isHidden() && await page.locator('#gate output').textContent() === '–',
    'a wrong answer shakes the gate, empties the pad and keeps the menu shut');
  await answerGate(page);
  ok(await page.locator('#gate').isHidden() && await page.locator('#menu').isVisible(), 'the right answer opens the grown-up menu');

  // 6b. the step trail (src/errors.js): a problem logged after those taps and screens comes with how he got there – the gear, the
  //     gate and the test hall just visited – on its line in the Tæki log (and, the same entry, in the daily report)
  await page.click('#menuX');
  await page.evaluate(() => RA.report('RA-A01', 'trail.js:1:1', new Error('trail check')));
  await holdGear(page);
  await tab(page, 'device');
  const trailLine = (await page.locator('#errorList').textContent()).split('\n').find(l => l.includes('trail check')) ?? '';
  ok(/^RA-A01 /.test(trailLine) && / – after: .*\bgear\b/.test(trailLine) && !trailLine.includes('undefined'), `an error comes with the steps before it in the Tæki log (${trailLine.slice(0, 300)})`);
  ok((await page.evaluate(() => RA.trail().length)) <= 30 && (await page.evaluate(() => RA.list()[0].trail.length)) <= 30, 'the trail is never longer than 30 steps');
  await page.evaluate(() => RA.clear());
  await page.click('#menuX');
  await holdGear(page);

  // 7. sound, vibration and font settings (the menu's Stillingar tab: switches, sliders, small segmented choices): each
  //    change plays a sample and saves; the choices are still there after a reload
  ok(await page.locator('#menu [data-pane="report"]').isVisible() && await page.locator('#menu [data-tab="report"][aria-selected="true"]').count() === 1,
    'the menu opens on Námsferill, its first tab');
  await tab(page, 'settings');
  ok(await chosen(page, 'sound') === '1' && await chosen(page, 'volume') === '1' && await chosen(page, 'vibration') === '0'
    && await chosen(page, 'music') === '1' && await chosen(page, 'musicVolume') === '0.8',
    'the menu shows the default settings (sound on, full volume, music on at 80 %, vibration off)');
  await pick(page, 'musicVolume', '0.4');
  await pick(page, 'music', '0');
  ok(await page.locator('#menu .mn-row.off [data-setting="musicVolume"]').count() === 1 && await page.locator('#menu .mn-row.off [data-setting="volume"]').count() === 0,
    'music off: its loudness is dimmed');
  ok(await page.locator('[data-setting="volume"] + output').textContent() === '100 %', 'a slider shows its percent');
  await pick(page, 'volume', '0.4');
  await pick(page, 'vibration', '2');
  await pick(page, 'sound', '0');
  await pick(page, 'font', 'andika');
  await pick(page, 'help', 'little');
  await page.waitForTimeout(400);
  ok(await page.locator('#hannes.resting').count() === 1, '"Hjálp Hannesar: lítil" sends Hannes to rest at once');
  ok(await page.evaluate(() => document.documentElement.dataset.font === 'andika' && getComputedStyle(document.getElementById('fontSample')).fontFamily.includes('Andika')),
    'choosing a reading font changes the text at once');
  ok((await codes(page)).length === 0 && consoleErrors(page).length === 0,
    `changing settings plays samples without errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);
  await page.reload();
  await waitReady(page);
  const settings = await page.evaluate(k => JSON.parse(localStorage.getItem(k)).settings, KEY);
  ok(settings.volume === 0.4 && settings.vibration === 2 && settings.sound === false && settings.font === 'andika'
    && settings.music === false && settings.musicVolume === 0.4, `the settings are saved (${JSON.stringify(settings)})`);
  await holdGear(page);
  await tab(page, 'settings');
  ok(await chosen(page, 'sound') === '0' && await chosen(page, 'volume') === '0.4' && await chosen(page, 'vibration') === '2'
    && await chosen(page, 'music') === '0' && await chosen(page, 'musicVolume') === '0.4'
    && await chosen(page, 'font') === 'andika' && await page.evaluate(() => document.documentElement.dataset.font) === 'andika',
    'after a reload the menu shows the saved settings, in the chosen font');
  ok(await chosen(page, 'help') === 'little' && await page.locator('#hannes.resting').count() === 1
    && (await page.evaluate(k => JSON.parse(localStorage.getItem(k)).help.level, KEY)) === 'little', 'help "lítil" is saved, and Hannes starts the game resting');
  await pick(page, 'help', 'normal');
  await page.waitForTimeout(400);
  ok(await page.locator('#hannes.resting').count() === 0, 'help "venjuleg" wakes him again');
  // the daily report to the owner (src/core/report-home.js; the Afrit tab): the switch is off and asleep at first with its two
  // lines on show; the address is pasted by a grown-up (a wrong line is refused, a right one kept on this iPad only and
  // shown with its secret hidden); then the switch works – on sends at once (the post carries the secret, the save in it
  // has no address), a test post says how it went, the backup file has no address, and removing the address switches
  // it off. The owner's script is played by the test (the page may talk to Google's script hosts only)
  const home = () => page.evaluate(k => JSON.parse(localStorage.getItem(k)).reportHome, KEY);
  const posts = [];
  let answer = 'ok';
  await page.route('https://script.google.com/**', route => {
    posts.push(JSON.parse(route.request().postData()));
    return route.fulfill({ status: 200, contentType: 'text/plain', headers: { 'access-control-allow-origin': '*' }, body: answer });
  });
  const LINE = 'https://script.google.com/macros/s/AKfycbxTESTTESTTEST/exec#abcdefghijklmnop1234';
  await tab(page, 'backup');
  const toggle = page.locator('#menu [data-setting="reportHome"]');
  ok(await chosen(page, 'reportHome') === '0' && await toggle.isDisabled() && await page.locator('#menu [data-t="homeWhat"]').isVisible() && await page.locator('#menu [data-t="homeWhy"]').isVisible()
    && await page.locator('#homeSent').isHidden() && await page.locator('#homeNew').isVisible(), 'the report switch is off and asleep at first, with what is sent and why under it and a field for the address');
  await page.fill('#homeAddress', 'https://example.com/exec#abcdefghijklmnop1234');
  await page.click('#homeSave');
  ok(await page.locator('#homeStatus').textContent() === T.homeBad && (await home()).address === '' && await toggle.isDisabled(), "a line that is not the script's address is refused");
  await page.fill('#homeAddress', LINE);
  await page.click('#homeSave');
  await page.waitForTimeout(500);                       // the save is written a moment after the tap
  ok((await home()).address === LINE && await page.locator('#homeSet').isVisible() && await page.locator('#homeNew').isHidden() && !await toggle.isDisabled()
    && !(await page.locator('#homeShown').textContent()).includes('abcdefghijklmnop') && await page.locator('#homeStatus').textContent() === T.homeSaved,
  'a pasted address is kept on this iPad, its secret hidden on screen, and the switch wakes up');
  await page.click('#homeTest');
  await page.waitForFunction(t => document.getElementById('homeStatus').textContent === t, T.homeResult.ok);
  ok(posts.length === 1 && posts[0].test === true && posts[0].secret === 'abcdefghijklmnop1234' && posts[0].game === 'robotami-report' && !posts[0].days, 'Prófa sends a small test post with the secret, and says it worked');
  answer = 'no';
  await page.click('#homeTest');
  await page.waitForFunction(t => document.getElementById('homeStatus').textContent === t, T.homeResult.no);
  answer = 'ok';
  await pick(page, 'reportHome', '1');
  await page.waitForFunction(k => JSON.parse(localStorage.getItem(k)).reportHome.sent !== '', KEY);
  const report = posts.at(-1);
  ok(await chosen(page, 'reportHome') === '1' && (await home()).on === true && posts.length === 3 && report.secret === 'abcdefghijklmnop1234' && report.days.length >= 1
    && report.save.state.reportHome.address === '' && !JSON.stringify(report).includes('AKfycbxTESTTESTTEST'),
  'switched on: the report goes at once with the secret, and neither the address nor the secret is in the save inside it');
  ok(/^\d{4}-\d\d-\d\d$/.test((await home()).sent) && (await codes(page)).length === 0, `… and it is stamped as sent, with no error (${await codes(page)})`);
  const [backupDownload] = await Promise.all([page.waitForEvent('download'), page.click('#backupExport')]);
  const backupFile = JSON.parse(readFileSync(await backupDownload.path(), 'utf8'));
  ok(backupFile.state.reportHome.on === true && backupFile.state.reportHome.address === '', 'the backup file has no address');
  await page.click('#homeRemove');
  await page.waitForTimeout(500);
  ok((await home()).address === '' && (await home()).on === false && await chosen(page, 'reportHome') === '0' && await toggle.isDisabled() && await page.locator('#homeNew').isVisible(),
    'removing the address switches the report off and puts the field back');
  await page.unroute('https://script.google.com/**');
  ok(await page.evaluate(() => /connect-src 'self' https:\/\/script\.google\.com https:\/\/script\.googleusercontent\.com(;|$)/.test(document.querySelector('meta[http-equiv="Content-Security-Policy"]').content)),
    "the page may post the report to Google's script hosts, and nowhere else new");

  // 8. every sound, rendered offline: below the limiter's knee (0.6, so a single sound never leans on it), loud enough
  //    to hear, and fading out within its stated length (the hum keeps going to the end)
  for (const [name, s] of Object.entries(await renderSounds(page))) {
    ok(s.peak < 0.6 && s.peak > 0.05 && s.end <= s.len && s.end >= s.len * 0.6,
      `sound ${name}: peak ${s.peak.toFixed(2)}, ends at ${s.end.toFixed(2)} s of ${s.len.toFixed(2)} s`);
  }

  // 8b. every song, rendered offline (tools/music.mjs), as it leaves the band at full music volume:
  //   - peak below the limiter's knee (0.6): the music alone never leans on the limiter;
  //   - loudness: the dance and the hall around −20 LUFS and within 2 LU of each other, the workshop radio quieter
  //     (about −24: it is background), the fanfares −24…−18 – a game's whole mix on a tablet aims at −16…−18 LUFS
  //     (GANG/IESD, Wwise), and the music sits under the sounds;
  //   - band balance near what music's long-term spectrum gives (about −4.5 dB per octave: 74/19/7 % of the energy
  //     under 250 Hz / to 2 kHz / above): lows 55–85 %, mids 12–40 %, highs 2–15 % – a calm song with the soft lead
  //     (the radio) may be darker, highs from 0.5 %: its bright first version grated on the owner's ears (2026-12-02);
  //   - the kick within 3 ms of the 16th-note grid (a running sine's phase alone moves the first loud sample ~1 ms),
  //     no click in the smooth voices, a seamless loop (±1.5 dB), silence at both ends
  const music = await measureMusic(page);
  for (const [key, m] of Object.entries(music)) {
    const range = key === 'radio' ? [-27, -22] : ['built', 'gift', 'entrance', 'rival'].includes(key) ? [-24, -18] : [-23, -18];
    const highs = SONGS[key].soft ? 0.005 : 0.02;
    ok(m.peak < 0.6 && m.lufs > range[0] && m.lufs < range[1] && m.bands.low > 0.55 && m.bands.low < 0.85 && m.bands.mid > 0.12
      && m.bands.mid < 0.4 && m.bands.high > highs && m.bands.high < 0.15 && m.hits > 0 && m.grid < 3 && m.rough < 0.04
      && (m.seam === undefined || Math.abs(m.seam) < 1.5) && m.edges < 0.001, `music ${describe(key, m)}`);
  }
  ok(Math.abs(music['dance-1'].lufs - music.hall.lufs) < 2, 'the dance and the hall are about as loud');

  // 9. a bad backup file is refused and logged
  await page.locator('#importFile').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"hello":1}') });
  await page.waitForTimeout(300);
  ok((await codes(page))[0] === 'RA-S04', 'a bad backup file logs RA-S04');

  // 10. a good backup file replaces the state (the page reloads with it)
  const good = freshState(); good.settings.mathLevel = 3;
  await Promise.all([
    page.waitForEvent('load'),
    page.locator('#importFile').setInputFiles({ name: 'good.json', mimeType: 'application/json', buffer: Buffer.from(backupText(good)) }),
  ]);
  ok(await page.evaluate(k => JSON.parse(localStorage.getItem(k)).settings.mathLevel, KEY) === 3, 'a good backup file replaces the saved state');
  await page.context().close();

  // 11. a damaged save: parked in .broken, the backup copy is used, RA-S02 logged
  page = await newPage(browser, { date: QUIET_DAY });
  const backup = JSON.stringify({ ...freshState(), lastBackup: '2026-11-30T12:00:00.000Z' });
  await seed(page, url, { [KEY]: '{oops', [KEY + '.backup']: backup });
  ok((await codes(page)).includes('RA-S02'), 'a damaged save logs RA-S02');
  ok(await page.evaluate(k => localStorage.getItem(k + '.broken'), KEY) === '{oops', 'the damaged save is parked in .broken');
  await page.evaluate(() => dispatchEvent(new Event('pagehide')));
  ok(await page.evaluate(k => JSON.parse(localStorage.getItem(k)).lastBackup, KEY) === '2026-11-30T12:00:00.000Z', 'the backup copy was loaded and saved');
  await page.context().close();

  // 11b. a save from before Hannes's help (0.3.3: no `help`) starts as always: his robot kept, help at its defaults
  page = await newPage(browser, { date: QUIET_DAY });
  const { help: _, ...older } = freshState();
  await seed(page, url, { [KEY]: JSON.stringify({ ...older, robots: [{ ...starterRobotData(), id: 'r-old', name: 'Gamli' }] }) });
  await start(page);
  await page.evaluate(() => dispatchEvent(new Event('pagehide')));
  const upgraded = await page.evaluate(k => JSON.parse(localStorage.getItem(k)), KEY);
  ok(upgraded.robots[0]?.name === 'Gamli' && JSON.stringify(upgraded.help) === JSON.stringify(freshState().help) && await page.locator('#hannes.resting').count() === 0
    && (await codes(page)).length === 0 && consoleErrors(page).length === 0, `an older save without help: the robot is kept, help gets its defaults, no errors (${JSON.stringify(upgraded.help)})`);
  await page.context().close();

  // 11c. the referee's count: fight 31 of his starter robot (named Bolti) against Flippi – in round 1 Flippi turns it over
  //      and it can't get up: the big red numbers count 1 … 5 and Hannes says them, then it is a knock-out (the crane and
  //      the bow follow) – the end of the round, not of the fight; the plate shows his robot's name
  page = await newPage(browser, { date: QUIET_DAY });
  await seed(page, url, { [KEY]: JSON.stringify({ ...freshState(), robots: [{ ...starterRobotData(), id: 'r-ring', name: 'Bolti' }], fights: { bouts: 31, won: 0, foe: 'flippi' } }) });
  await start(page);
  await page.click('#ringOpen');
  await settled(page, 'ring');
  ok(await page.locator('#fight .f-mine').textContent() === 'Bolti', 'the plate shows the name of his robot (Bolti)');
  /** Wait for the referee's big red number n and what Hannes says then; null if it never comes. */
  const counted = n => page.waitForFunction(k => { const big = document.querySelector('#fight .f-big'); return big.dataset.kind === 'ko' && big.textContent === k; }, String(n), { timeout: 60000, polling: 50 })
    .then(() => page.locator('#hannesText').textContent(), () => null);
  const countOne = await counted(1), countThree = await counted(3);
  ok(countOne === T.hannesSays.annCount1 && countThree === T.hannesSays.annCount3, `a robot that went down is counted in big red numbers, Hannes saying them ("${countOne}" … "${countThree}")`);
  await page.waitForFunction(() => document.getElementById('fight').dataset.phase === 'round', null, { timeout: 20000 }).catch(() => {});
  ok(await page.locator('#fight').getAttribute('data-winner') === '1' && await page.locator('#fight').getAttribute('data-bells') === '2' && await page.locator('#fight').getAttribute('data-rounds') === '1--',
    'at five it is a knock-out: the bell rings the round out, the other robot\'s light comes on, the fight goes on');
  ok((await codes(page)).length === 0 && consoleErrors(page).length === 0, `the count causes no error codes or console errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);
  await page.context().close();

  // 11d. the ending of a won fight (D-149): fight 6 of his starter robot (Bolti) against Kubbur – it loses round 1 and wins
  //      the next two (two corner breaks, a clinch called "Fastir!"); at the end confetti, then
  //      the best moment again in its film frame – the push that won the last round, out over the edge – which a tap ends; its first win against Kubbur: Kubbur's belt is saved
  //      at once and the winner photo comes (the podium), a tap goes on to the banner; the next bout starts with no
  //      photo left, and the garage shelf shows the belt by his robot
  page = await newPage(browser, { date: QUIET_DAY });
  await seed(page, url, { [KEY]: JSON.stringify({ ...freshState(), robots: [{ ...starterRobotData(), id: 'r-belt', name: 'Bolti' }], fights: { bouts: 6, won: 0, foe: 'kubbur' } }) });
  await start(page);
  await page.click('#ringOpen');
  await settled(page, 'ring');
  /** #fight's data- attribute `key` (the ring's state for the tests, src/ui/fight.js). */
  const fightData = key => page.locator('#fight').getAttribute(`data-${key}`);
  const played11 = await untilOver(page, 240000);
  ok(await fightData('winner') === '0' && await fightData('rounds') === '100', `fight 6: his robot wins it, after losing round 1 (rounds ${await fightData('rounds')})`);
  ok(played11.breaks >= 2 && played11.clinch, `it had two corner breaks, and Hannes called a clinch "Fastir!" (${played11.breaks} breaks, clinch ${played11.clinch})`);
  await page.waitForFunction(() => document.getElementById('fight').dataset.confetti, null, { timeout: 5000 }).catch(() => {});
  ok(await fightData('confetti') === '1', 'confetti shoots from the corner posts');
  await page.waitForFunction(() => document.getElementById('fight').dataset.replay === '1', null, { timeout: 8000 }).catch(() => {});
  ok(await page.locator('#fight .f-replay').isVisible() && await page.locator('#fight .f-rec').isVisible() && await fightData('moment') === 'out',
    `then the moment that won it plays again, in its film frame: the push out over the edge (${await fightData('moment')})`);
  const beltSaved = await fromSave(page, () => page.evaluate(k => JSON.parse(localStorage.getItem(k)).fights.belts, KEY), b => !!b['r-belt']);
  ok(JSON.stringify(beltSaved) === JSON.stringify({ 'r-belt': ['kubbur'] }), `his first win against Kubbur: its belt is his robot's, saved at once (${JSON.stringify(beltSaved)})`);
  await page.click('#fight .f-skip');
  await page.waitForTimeout(300);
  ok(await fightData('replay') === '' && await page.locator('#fight .f-replay').isHidden(), 'a tap ends the replay');
  await page.waitForFunction(() => document.getElementById('fight').dataset.photo === 'kubbur', null, { timeout: 15000 }).catch(() => {});
  ok(await page.locator('#fight .f-photo .belt-kubbur .icon').isVisible() && await page.locator('#fight .f-photo b').textContent() === T.fight.belt
    && await page.locator('#hannesText').textContent() === T.hannesSays.beltWon, 'then the podium and the winner photo: the belt of Kubbur, and Hannes says it is his');
  await page.click('#fight .f-skip');
  await page.locator('#again').waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
  ok(await page.locator('#fight .f-photo').isHidden() && await page.locator('.f-result').isHidden() && await page.locator('#again').isVisible(), 'another tap: "Aftur!" (the photo said it all: no banner), his robot still on the podium');
  await page.click('#again');
  await page.waitForFunction(() => document.getElementById('fight').dataset.phase !== 'over', null, { timeout: 15000 }).catch(() => {});   // (an opponent that comes back with something is built and made ready first)
  await page.waitForTimeout(300);
  ok(['entrance', 'rest'].includes(await fightData('phase')) && await fightData('photo') === '', '"Aftur!": the next fight (no photo left; a corner break first – or, when Kubbur comes back with something, its entrance)');
  await page.click('#ringBack');
  await settled(page, 'shop');
  await page.click('#garageOpen');
  await page.waitForTimeout(600);
  ok(await page.locator('#garage .gr-card[data-id="r-belt"] .gr-belts .belt-kubbur').count() === 1, 'the garage shelf shows the belt by his robot');
  ok((await codes(page)).length === 0 && consoleErrors(page).length === 0, `the ending causes no error codes or console errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);
  await page.context().close();

  // 11e. a round on points (the owner's fight test, 8 Dec: "says the other won with both in the middle"): fight 50 of his
  //      starter robot (Bolti) against Flippi – round 1 goes the whole 30 s and neither falls out; at the bell the three
  //      robot judges raise their paddles, all three blue (his robot knocked a part off Flippi), and Hannes says why
  page = await newPage(browser, { date: QUIET_DAY });
  await seed(page, url, { [KEY]: JSON.stringify({ ...freshState(), robots: [{ ...starterRobotData(), id: 'r-judge', name: 'Bolti' }], fights: { bouts: 50, won: 0, foe: 'flippi' } }) });
  await start(page);
  await page.click('#ringOpen');
  await settled(page, 'ring');
  await page.locator('#fight .f-judges').waitFor({ state: 'visible', timeout: 90000 }).catch(() => {});
  const paddles = await page.locator('#fight').getAttribute('data-judges'), judgedBy = await page.locator('#fight .f-judges b').textContent();
  ok(paddles === '000' && await page.locator('#fight .f-judge[data-w="0"] .f-paddle .icon').count() === 3 && await page.locator('#fight').getAttribute('data-rounds') === '0--',
    `a round on points: the three judges raise their paddles for his robot (${paddles}) and its light comes on`);
  const why = T.hannesSays.judgesKnock.replace('{name}', 'Bolti');
  ok(judgedBy === why && await page.locator('#hannesText').textContent() === why, `the judges say why, and so does Hannes ("${judgedBy}")`);
  await page.waitForTimeout(1500);
  ok(await page.locator('#fight .f-judges').isVisible() && await page.locator('#fight').getAttribute('data-rest') !== '1', 'the judges have their moment before the corner break');
  ok((await codes(page)).length === 0 && consoleErrors(page).length === 0, `the judges cause no error codes or console errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);
  await page.context().close();

  // 12. a game file that can't be downloaded is logged (here the stylesheet; the game itself still starts)
  page = await newPage(browser, { date: QUIET_DAY });
  await page.route('**/assets/app-*.css', route => route.abort());
  await seed(page, url, {});
  ok((await codes(page)).includes('RA-A06'), 'a game file that fails to download logs RA-A06');
  await page.context().close();

  // 13. offline: once loaded, every file of the build is stored and the game starts again without internet
  page = await newPage(browser, { date: QUIET_DAY });
  await page.goto(url);
  await waitReady(page);
  await page.evaluate(() => navigator.serviceWorker.ready);
  const files = JSON.parse(readFileSync(new URL('../docs/sw.js', import.meta.url), 'utf8').match(/const FILES = (\[.*\]);/)[1]);
  const cache = await page.evaluate(async () => ({ names: (await caches.keys()).filter(n => n !== RA.home + '-pictures'), build: RA.build }));
  ok(cache.names.length === 1 && cache.names[0] === 'robotami-' + cache.build, `the offline copy is named after this build (${cache.names})`);
  const stored = await page.evaluate(async name => (await (await caches.open(name)).keys()).length, cache.names[0]);
  ok(stored === files.length, `the offline copy holds every game file (${stored} of ${files.length})`);
  await page.context().setOffline(true);
  await page.reload();
  await waitReady(page);
  ok(await page.evaluate(() => document.body.classList.contains('ready')), 'the game starts offline');
  await page.waitForTimeout(2000);
  ok(await physicsLoaded(page) && !(await codes(page)).includes('RA-F01'), 'the physics engine starts offline too');
  await start(page);
  await page.click('#test');
  await settled(page, 'hall');
  ok((await codes(page)).length === 0, `the test hall opens offline (${await codes(page)})`);
  await page.context().close();

  // 14. the paint screen: Byrja → Mála → a gem paints the whole robot and saves it under its own id
  page = await newPage(browser, { date: QUIET_DAY });
  await seed(page, url, {});
  /** The paints of the saved robot's parts, and the robot's id (see fromSave for `want`). */
  const savedPaint = (want = null) => fromSave(page, () => page.evaluate(k => {
    const r = JSON.parse(localStorage.getItem(k) ?? 'null')?.robots[0];
    return r ? { id: r.id, parts: r.parts.map(p => ({ n: p.n, ...p.paint })) } : null;
  }, KEY), want);
  /** Tap a colour (slot main / metal / stripe) or, with slot 'pattern', a stripe pattern ('' = none) in the paint panel. */
  const tapPaint = (slot, key) => page.click(slot === 'pattern' ? `#paint [data-pattern="${key}"]` : `#paint [data-slot="${slot}"][data-key="${key}"]`);
  ok(await page.locator('#paintBar').isHidden(), 'the paint button is hidden behind the title');
  await start(page);
  ok(await page.locator('#crateBadge').isHidden(), 'before 12 December no gift waits: no crate badge');
  await page.click('#paintOpen');
  ok(await page.locator('#paint').isVisible() && await page.locator('#hannesText').textContent() === T.hannesSays.paintTip, 'Mála opens the paint panel and Hannes gives the tip');
  ok(await savedPaint() === null, 'nothing is saved before he paints');
  await tapPaint('main', 'ruby');
  let robot = await savedPaint(r => r.parts.every(p => p.main === 'ruby'));
  ok(robot.parts.length === 6 && robot.parts.every(p => p.main === 'ruby') && robot.id !== 'starter' && robot.id.length > 4,
    `a gem paints the whole robot and saves it under its own id (${robot.id}: ${robot.parts.map(p => p.main)})`);
  ok(await page.locator('#hannesText').textContent() === T.hannesSays.paintNice, 'Hannes cheers after the first paint');
  ok(await page.locator('#paintName').textContent() === T.gems.ruby && await page.locator('#paint [data-slot="main"][aria-pressed="true"]').getAttribute('data-key') === 'ruby',
    'the panel names the colour and marks it');
  await page.click('#paint [data-tab="metal"]');
  await tapPaint('metal', 'copper');
  const copper = r => r.parts.every(p => p.metal === 'copper' && p.main === 'ruby');
  ok(copper(await savedPaint(copper)), 'a metal disc changes the metal and leaves the gem coat');
  ok(await page.locator('#paint .locked').count() === 7 && await page.locator('#paint .locked:not([disabled])').count() === 0
    && await page.locator('#paint [data-key="stardust"], #paint [data-tab="glow"]').count() === 0,
    'the gift metals and stripe patterns are shown locked; the gift coats and the lights tab are not there yet');

  // stripes off, a pattern on, another stripe colour
  await page.click('#paint [data-tab="stripe"]');
  await tapPaint('pattern', '');
  const noStripes = r => r.parts.every(p => p.stripe === null);
  ok(noStripes(await savedPaint(noStripes)), 'the empty pattern takes the stripes off');
  await tapPaint('pattern', 'chevron');
  const chevrons = colour => r => r.parts.every(p => p.stripe?.pattern === 'chevron' && p.stripe.color === colour);
  ok(chevrons('amber')(await savedPaint(chevrons('amber'))), 'a pattern puts stripes on');
  await tapPaint('stripe', 'pearl');
  ok(chevrons('pearl')(await savedPaint(chevrons('pearl'))), 'a stripe colour recolours the stripes');

  // a tap on the robot chooses one part: the next paint changes only that part
  await page.waitForTimeout(1200);                       // the picture has slid aside for the panel
  const free = await page.evaluate(() => document.getElementById('paint').getBoundingClientRect().left);
  await page.mouse.click(free / 2, 430);
  const n = Number(await page.locator('#paintPart').getAttribute('data-n'));
  ok(n > 0 && await page.locator('#paintPart').isVisible() && await page.locator('#paintAll').getAttribute('aria-pressed') === 'false',
    `a tap on the robot chooses a part (${n}: ${await page.locator('#paintPart').textContent()})`);
  await page.click('#paint [data-tab="main"]');
  await tapPaint('main', 'sapphire');
  const onlyChosen = r => r.parts.every(p => (p.main === 'sapphire') === (p.n === n));
  robot = await savedPaint(onlyChosen);
  ok(onlyChosen(robot), `only the chosen part is repainted (${robot.parts.map(p => p.main)})`);
  await page.click('#paintAll');
  ok(await page.locator('#paintPart').isHidden() && await page.locator('#paintAll').getAttribute('aria-pressed') === 'true', '"Allt" goes back to the whole robot');

  // a colour dragged onto the robot paints the part it is dropped on (it floats above the pointer)
  const gem = await page.locator('#paint [data-slot="main"][data-key="amethyst"]').boundingBox();
  await page.mouse.move(gem.x + gem.width / 2, gem.y + gem.height / 2);
  await page.mouse.down();
  await page.mouse.move(free / 2, 430 + 64, { steps: 12 });
  ok(await page.locator('.p-ghost').count() === 1, 'a dragged colour floats along');
  await page.mouse.up();
  robot = await savedPaint(r => r.parts.some(p => p.main === 'amethyst'));
  const dropped = robot.parts.filter(p => p.main === 'amethyst');
  ok(dropped.length === 1 && await page.locator('.p-ghost').count() === 0 && Number(await page.locator('#paintPart').getAttribute('data-n')) === dropped[0].n,
    `a colour dropped on the robot paints that part (${robot.parts.map(p => p.main)})`);
  ok((await codes(page)).length === 0 && consoleErrors(page).length === 0, `painting causes no error codes or console errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);

  // after a reload the robot is built from the save: the panel shows the same paint
  await page.reload();
  await waitReady(page);
  ok(JSON.stringify(await savedPaint()) === JSON.stringify(robot), 'the painted robot is still saved after a reload');
  await start(page);
  await page.click('#paintOpen');
  ok(await page.locator('#paint [data-slot="main"][aria-pressed="true"]').getAttribute('data-key') === robot.parts[0].main
    && await page.locator('#paint [data-slot="metal"][aria-pressed="true"]').getAttribute('data-key') === 'copper'
    && await page.locator('#paintPatterns [aria-pressed="true"]').getAttribute('data-pattern') === 'chevron',
    'after a reload the robot on the turntable wears the saved paint');
  ok(await page.locator('#test').isHidden(), 'while he paints, Prófa steps aside (the panel would cover it in landscape)');
  await page.click('#paintOpen');
  ok(await page.locator('#paint').isHidden() && await page.locator('#test').isVisible(), '"Búið" closes the panel and Prófa is back');
  ok((await codes(page)).length === 0 && consoleErrors(page).length === 0, `the reloaded painted robot causes no errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);

  // 15. memory: painting again and again, and going to the hall and back again and again, must not pile up
  //     (each paint builds the robot anew, each change of place builds a new picture pipeline)
  const cdp = await page.context().newCDPSession(page);
  /** The page's memory in MB, after a forced clean-up. */
  const heap = async () => { await cdp.send('HeapProfiler.collectGarbage'); return (await cdp.send('Runtime.getHeapUsage')).usedSize / 1e6; };
  /** To the hall and back to the shop. */
  const trip = async () => { await page.click('#test'); await settled(page, 'hall'); await page.click('#back'); await settled(page, 'shop'); };
  await trip();                                          // the hall is built on the first visit: that memory stays
  const before = await heap();
  await page.click('#paintOpen');
  for (let i = 0; i < 40; i++) await tapPaint('main', ['ruby', 'sapphire', 'emerald', 'amber'][i % 4]);
  await page.click('#paintOpen');
  for (let i = 0; i < 4; i++) await trip();
  const grown = await heap() - before;
  ok(grown < 20, `40 paints and 4 trips to the hall don't pile up memory (${grown.toFixed(1)} MB more; a leak gives 50)`);
  ok((await codes(page)).length === 0 && consoleErrors(page).length === 0, `and cause no errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);
  await page.context().close();

  // 16. the delivery crate. The browser's clock says 15 December and he hasn't played since before the 12th:
  //     four gifts wait. A tap on the crate opens the oldest; it is saved at once and its paint is unlocked
  page = await newPage(browser, { date: '2026-12-15' });
  await seed(page, url, {});
  /** The ids of the opened gifts in the save (after the game's short save delay). */
  const openedGifts = async () => {
    await page.waitForTimeout(500);
    return page.evaluate(k => JSON.parse(localStorage.getItem(k) ?? 'null')?.gifts.opened ?? [], KEY);
  };
  /** Wait until the gift card shows (true) or is gone (false); answers whether it happened in time. */
  const cardShown = (want, timeout = 20000) => page.waitForFunction(w => !document.getElementById('giftCard').hidden === w, want, { timeout }).then(() => true, () => false);
  /** Wait until the crate's badge shows this number. */
  const badgeSays = n => page.waitForFunction(t => { const b = document.getElementById('crateBadge'); return !b.hidden && b.textContent === t; }, String(n), { timeout: 20000 }).then(() => true, () => false);
  ok(await page.locator('#crateBadge').isHidden(), 'the crate badge is hidden behind the title');
  await start(page);
  ok(await badgeSays(4), `on 15 December four gifts wait in the crate (badge: ${await page.locator('#crateBadge').textContent()})`);
  await page.waitForFunction(t => document.getElementById('hannesText').textContent === t, T.hannesSays.delivery, { timeout: 10000 }).catch(() => {});
  ok(await page.locator('#hannesText').textContent() === T.hannesSays.delivery, 'Hannes points at the crate');
  const badge = await page.locator('#crateBadge').boundingBox();
  ok(badge.width >= 96 && badge.height >= 96 && badge.x > 0 && badge.x + badge.width < 1180, `the badge is a full-size touch target on the screen (${Math.round(badge.width)} px at ${Math.round(badge.x)}, ${Math.round(badge.y)})`);
  await page.mouse.click(badge.x + badge.width / 2, badge.y + badge.height / 2 + 165);          // the crate itself, under its badge
  ok(JSON.stringify(await openedGifts()) === '["gift-chrome"]', `a tap on the crate opens the oldest gift and saves it at once (${await openedGifts()})`);
  ok(await page.locator('#hannesText').textContent() === T.hannesSays.unpack, 'Hannes unpacks it');
  ok(await cardShown(true) && await page.locator('#giftText').textContent() === T.gifts['gift-chrome'] && await page.locator('#giftCard .p-chip').count() === 1,
    `after the show a card says what it is (${await page.locator('#giftText').textContent()})`);
  await page.click('#giftTry');
  ok(await cardShown(false) && await page.locator('#paint').isVisible()
    && await page.locator('#paint [data-tab="metal"]').getAttribute('aria-pressed') === 'true'
    && await page.locator('#paint [data-slot="metal"][data-key="chrome"].new:not([disabled])').count() === 1,
    '"Prófa núna" opens the paint panel on the new metal, unlocked');
  await page.click('#paint [data-slot="metal"][data-key="chrome"]');
  const chromed = await fromSave(page, () => page.evaluate(k => JSON.parse(localStorage.getItem(k) ?? 'null')?.robots[0] ?? null, KEY), r => r.parts.every(p => p.paint.metal === 'chrome'));
  ok(chromed?.parts.every(p => p.paint.metal === 'chrome'), `the gifted chrome paints the robot (${chromed?.parts.map(p => p.paint.metal) ?? 'not saved'})`);
  ok(await page.locator('#paint [data-page="metal"] [data-key="gold"]').isDisabled(), 'gold is still locked');
  await page.click('#paintOpen');

  // the next gift, through the badge; a tap on the picture skips the show
  ok(await badgeSays(3), 'three gifts are left in the crate');
  await page.click('#crateBadge');
  const tapped = Date.now();
  let skipped = false;
  for (let i = 0; i < 6 && !skipped; i++) { await page.mouse.click(300, 420); skipped = await cardShown(true, 250); }
  const took = Date.now() - tapped;                       // the whole show takes 2.5 s
  ok(skipped && took < 2200 && await page.locator('#giftText').textContent() === T.gifts['gift-stardust'], `a tap skips the show (card after ${took} ms: ${await page.locator('#giftText').textContent()})`);
  await page.click('#giftOk');
  ok(await cardShown(false) && await badgeSays(2), '"Flott!" closes the card; two gifts are left');
  ok(JSON.stringify(await openedGifts()) === '["gift-chrome","gift-stardust"]', `both gifts are saved as opened (${await openedGifts()})`);
  ok((await codes(page)).length === 0 && consoleErrors(page).length === 0, `opening gifts causes no error codes or console errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);

  // after a reload the opened gifts stay opened: two wait, and the new coat is in the paint panel
  await page.reload();
  await waitReady(page);
  await start(page);
  ok(await badgeSays(2) && JSON.stringify(await openedGifts()) === '["gift-chrome","gift-stardust"]', 'after a reload the two opened gifts are still opened and two wait');
  await page.click('#paintOpen');
  ok(await page.locator('#paint [data-slot="main"][data-key="stardust"]').count() === 1 && await page.locator('#paint [data-slot="main"][data-key="opal"]').count() === 0,
    'the gifted coat is in the paint panel, the coats still in the crate are not');
  await page.context().close();

  // 17. the last gift, with calm motion: on 24 December only the special one is left; opening it empties the crate
  page = await newPage(browser, { date: '2026-12-24' });
  const state = freshState();
  state.settings.reducedMotion = true;
  state.gifts.opened = GIFTS.filter(g => g.id !== 'gift-gold-set').map(g => g.id);   // all but the gold set (the robot gift on the 24th is opened too)
  await seed(page, url, { [KEY]: JSON.stringify(state) });
  await start(page);
  ok(await badgeSays(1), 'on 24 December, with every other gift opened, the gold set waits');
  await page.click('#crateBadge');
  ok(await cardShown(true, 5000) && await page.locator('#giftText').textContent() === T.gifts['gift-gold-set'] && await page.locator('#giftCard .p-chip').count() === 3,
    'with calm motion the card comes quickly; the special gift shows its three paints');
  await page.click('#giftOk');
  await page.waitForTimeout(1500);
  ok(await page.locator('#crateBadge').isHidden() && (await openedGifts()).length === GIFTS.length, 'the crate is empty and gone; every gift is saved as opened');
  await page.click('#paintOpen');
  ok(await page.locator('#paint .locked').count() === 0 && await page.locator('#paint [data-tab="glow"]').count() === 1
    && await page.locator('#paint').evaluate(el => el.getBoundingClientRect().bottom <= innerHeight), 'nothing is locked any more, the lights tab is there, and the full panel fits the screen');
  await page.click('#paint [data-tab="glow"]');
  await page.click('#paint [data-slot="glow"][data-key="gold"]');
  await page.waitForTimeout(500);
  ok(await page.evaluate(k => JSON.parse(localStorage.getItem(k)).robots[0].parts.every(p => p.paint.glow === 'gold'), KEY), 'a light colour is painted on the robot and saved');
  ok((await codes(page)).length === 0 && consoleErrors(page).length === 0, `the last gift causes no error codes or console errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);
  await page.context().close();

  // 18. the opening show: after "Byrja" the bay assembles the robot; the workshop's buttons wait until it is whole
  page = await newPage(browser, { date: QUIET_DAY });
  await seed(page, url, {});
  /** True while the opening show plays (the page says so, and the workshop's buttons are hidden). */
  const showOn = () => page.evaluate(() => document.body.dataset.show === 'assembly');
  /** Wait until the show is over (up to 30 s); returns how many seconds that took. */
  const showEnds = async () => { const from = Date.now(); await page.waitForFunction(() => !document.body.dataset.show, null, { timeout: 30000 }).catch(() => {}); return (Date.now() - from) / 1000; };
  ok(!await showOn() && await page.locator('#skip').isHidden(), 'no show before "Byrja"');
  await start(page, true);
  await page.waitForTimeout(1500);
  ok(await showOn() && await page.locator('#test').isHidden() && await page.locator('#paintBar').isHidden(), 'after "Byrja" the show plays and the buttons wait');
  ok((await page.screenshot()).length > 100000, 'the show is drawn');
  await page.mouse.click(700, 420);
  ok(!await showOn() && await page.locator('#test').isVisible() && await page.locator('#paintOpen').isVisible(), 'a tap anywhere skips it: the buttons are there');
  ok(await page.locator('#hannesText').textContent() === T.hannesSays.hello, 'after a skip Hannes still says hello');
  await page.click('#paintOpen');
  ok(await page.locator('#paint').isVisible(), 'and the finished robot can be painted at once');
  ok((await codes(page)).length === 0 && consoleErrors(page).length === 0, `the skipped show causes no error codes or console errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);
  await page.reload();
  await waitReady(page);
  await start(page, true);
  const whole = await showEnds();
  ok(whole > 5 && whole < 25 && await page.locator('#hannesText').textContent() === T.hannesSays.assembled, `left alone, the show plays to its end and Hannes says the robot is ready (${whole.toFixed(1)} s)`);
  ok(await page.locator('#test').isVisible() && (await codes(page)).length === 0 && consoleErrors(page).length === 0, `then the buttons are there; no error codes or console errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);
  const quiet = freshState();
  quiet.settings.reducedMotion = true;
  await seed(page, url, { [KEY]: JSON.stringify(quiet) });
  await start(page, true);
  const short = await showEnds();
  ok(short > 1 && short < whole - 2 && await page.locator('#hannesText').textContent() === T.hannesSays.assembled, `with calm motion the show is the short version (${short.toFixed(1)} s)`);
  ok((await codes(page)).length === 0 && consoleErrors(page).length === 0, `the calm show causes no error codes or console errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);
  await page.context().close();

  // 17b. a gift with a part: on 19 December (the earlier gifts opened) the crate holds the Tröllahjól and the lava
  //      coat (and the Hleðslupakki they bring). Before, the part is not in the build tray; the card shows the
  //      pictures of both parts and the paint; on a robot it
  //      can't be fitted to (the 4-wheeler: its sides are up on its armour) "Prófa núna" opens the tray on its tab
  //      with the new tile pulsing and chosen, the rings glowing on the robot; it stays after a reload
  page = await newPage(browser, { date: '2026-12-19' });
  const before19 = freshState();
  before19.gifts.opened = GIFTS.filter(g => g.from < '2026-12-19').map(g => g.id);
  before19.robots = [{ ...BUILDS.car4(), id: 'rcar4', name: 'Fjórhjól' }];
  await seed(page, url, { [KEY]: JSON.stringify(before19) });
  await start(page);
  const monster = '#build [data-part="mover-wheel-monster"]';
  ok(await badgeSays(1) && await page.locator(monster).count() === 0, 'on 19 December one gift waits; its part is not in the build tray yet');
  await page.click('#crateBadge');
  ok(await cardShown(true) && await page.locator('#giftText').textContent() === T.gifts['gift-lava']
    && await page.locator('#giftCard .g-part').count() === 2 && await page.locator('#giftCard .p-chip').count() === 1,
    `the card says what it is, with a picture of the wheels, of the pack they bring and of the paint (${await page.locator('#giftText').textContent()})`);
  /** True when every part picture on the card has shown. */
  const pictured = () => [...document.querySelectorAll('#giftCard .g-part img')].every(img => !img.hidden && img.naturalWidth > 0);
  await page.waitForFunction(pictured, null, { timeout: 30000 }).catch(() => {});
  ok(await page.evaluate(pictured), 'the pictures of the wheels and of the pack show on the card');
  await page.click('#giftTry');
  ok(await cardShown(false) && await page.locator('#build').isVisible() && await page.locator('#build [data-tab="mover"]').getAttribute('aria-pressed') === 'true'
    && await page.locator(`${monster}.new[aria-pressed="true"]`).isVisible() && await page.locator('#build').getAttribute('data-chosen') === 'mover-wheel-monster',
    '"Prófa núna" opens the build tray on the wheels, the new part pulsing and chosen');
  ok(await page.locator('#hannesText').textContent() === T.hannesSays.tapRing, 'Hannes says to tap a glowing ring');
  // (the tray then holds every part the opened gifts gave – the 14th's Kraftservó too – and the Tröllahjól)
  const trayNow = PARTS.all().filter(d => !keptBack([...before19.gifts.opened, 'gift-lava'], new Set(), d.id)).length;
  ok((await openedGifts()).includes('gift-lava') && await page.locator('#build .b-tile').count() === trayNow, `the gift is saved as opened; the tray has its part (${await page.locator('#build .b-tile').count()} tiles)`);
  ok((await codes(page)).length === 0 && consoleErrors(page).length === 0, `a gift with a part causes no error codes or console errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);
  await page.reload();
  await waitReady(page);
  await start(page);
  ok(await page.locator(monster).count() === 1 && await page.locator('#crateBadge').isHidden(), 'after a reload the part is still in the tray, and the crate is gone');
  await page.context().close();

  //      … and on his starter robot (its wheels part of the car) "Prófa núna" fits them for him (D-104): a pair on the
  //      car's sides in lava and the Hleðslupakki on the brain's free ear, the wheels plugged into it (the battery box
  //      has no room for them), with the assembly show – no tray – and Hannes points at Prófa
  page = await newPage(browser, { date: '2026-12-19' });
  await seed(page, url, { [KEY]: JSON.stringify({ ...before19, robots: [] }) });
  await start(page);
  await page.click('#crateBadge');
  await cardShown(true);
  await page.click('#giftTry');
  const lava = await fromSave(page, () => page.evaluate(k => JSON.parse(localStorage.getItem(k) ?? 'null')?.robots[0] ?? null, KEY), r => r.parts.length === 9);
  ok(JSON.stringify(lava?.parts.slice(6).map(p => [p.part, p.on])) === JSON.stringify([['mover-wheel-monster', [1, 'left']], ['mover-wheel-monster', [1, 'right']], ['power-pack', [2, 'right']]])
    && lava.parts.slice(6, 8).every(p => p.paint.main === 'lava') && [7, 8].every(n => lava.wires.some(w => w.from === 9 && w.to === n)) && await page.locator('#build').isHidden(),
    `on the starter "Prófa núna" fits a pair of Tröllahjól on the car's sides and a Hleðslupakki that feeds them – no tray (${lava?.parts.map(p => p.part)})`);
  ok(await page.waitForFunction(t => document.getElementById('hannesText').textContent === t, T.hannesSays.giftFitted, { timeout: 20000 }).then(() => true, () => false),
    'after the show Hannes says they are on and points at Prófa');
  ok((await codes(page)).length === 0 && consoleErrors(page).length === 0, `the fit causes no error codes or console errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);
  await page.context().close();

  // 17c. a gift that fits itself (KID-REVIEW #4): on 14 December the crate holds the Kraftservó and a Hleðslupakki.
  //      "Prófa núna" swaps his Servó for it where it sits – arm and claw on – and fits the pack wired to it, with the
  //      assembly show (no tray); Hannes points at Prófa; in the hall a meter for each battery. In Smíða a Servó dragged
  //      onto the Kraftservó snaps into its place and, let go there, swaps it back.
  page = await newPage(browser, { date: '2026-12-14' });
  const before14 = freshState();
  before14.gifts.opened = GIFTS.filter(g => g.from < '2026-12-14').map(g => g.id);
  await seed(page, url, { [KEY]: JSON.stringify(before14) });
  await start(page);
  /** His robot as saved. */
  const mine = () => page.evaluate(k => JSON.parse(localStorage.getItem(k) ?? 'null')?.robots[0] ?? null, KEY);
  await page.click('#crateBadge');
  ok(await cardShown(true) && await page.locator('#giftText').textContent() === T.gifts['gift-checker'] && await page.locator('#giftCard .g-part').count() === 2,
    `the card shows the Kraftservó and the Hleðslupakki it brings (${await page.locator('#giftText').textContent()})`);
  await page.click('#giftTry');
  const fitted = await fromSave(page, mine, r => r.parts.some(p => p.part === 'power-pack'));
  const pack = fitted?.parts.find(p => p.part === 'power-pack');
  ok(await cardShown(false) && await page.locator('#build').isHidden() && fitted.parts.find(p => p.n === 4)?.part === 'servo-strong' && fitted.parts.length === 7
    && fitted.parts.filter(p => p.on?.[0] === 4 || p.on?.[0] === 5).length === 2 && fitted.wires.some(w => w.from === pack.n && w.to === 4),
    `"Prófa núna" fits it: the Kraftservó in the Servó's place with arm and claw, a Hleðslupakki wired to it (${fitted?.parts.map(p => p.part)})`);
  ok(await page.waitForFunction(t => document.getElementById('hannesText').textContent === t, T.hannesSays.giftFitted, { timeout: 20000 }).then(() => true, () => false),
    'after the show Hannes says it is on and points at Prófa');
  await page.click('#test');
  await settled(page, 'hall');
  await holdDrive(page, 'armUp', 800);
  ok(await page.locator('#cells .cell').count() === 2 && (await codes(page)).length === 0, `in the hall a meter for each battery; no error codes (${await codes(page)})`);
  await page.click('#back');
  await settled(page, 'shop');
  await openBuild(page);
  const swapSpot = (await sweepSockets(page, 'servo-disk')).get('2:left');
  if (swapSpot) await page.mouse.move(...swapSpot, { steps: 4 });
  ok(swapSpot && await page.locator('#build').getAttribute('data-swap') === '4', 'a Servó held over the Kraftservó snaps into its place (data-swap)');
  await page.mouse.up();
  const back = await fromSave(page, mine, r => r.parts.find(p => p.n === 4)?.part === 'servo-disk');
  ok(back?.parts.find(p => p.n === 4)?.part === 'servo-disk' && back.parts.length === 7 && back.parts.filter(p => p.on?.[0] === 4).length === 1,
    `let go there it swaps: the Servó is back, the arm still on it (${back?.parts.map(p => p.part)})`);
  ok((await codes(page)).length === 0 && consoleErrors(page).length === 0, `fitting and swapping cause no error codes or console errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);
  await page.context().close();

  // 17d. the big brain (BRAIN-PLAN step 3): on 20 December the crate holds Ofurheili and the rose-gold metal.
  //      "Prófa núna" puts it in place of his Heili – arm, claw and battery on, every wire kept – in rose gold; Hannes
  //      points at Prófa. In Smíða Heili dragged onto Ofurheili snaps into its place and, let go there, swaps it back.
  page = await newPage(browser, { date: '2026-12-20' });
  const before20 = freshState();
  before20.gifts.opened = GIFTS.filter(g => g.from < '2026-12-20').map(g => g.id);
  await seed(page, url, { [KEY]: JSON.stringify(before20) });
  await start(page);
  const heili = starterRobotData();                   // (a new game's robot)
  await page.click('#crateBadge');
  ok(await cardShown(true) && await page.locator('#giftText').textContent() === T.gifts['gift-rose-gold'] && await page.locator('#giftCard .g-part').count() === 1,
    `the card shows Ofurheili (${await page.locator('#giftText').textContent()})`);
  await page.click('#giftTry');
  const big = await fromSave(page, mine, r => r.parts.some(p => p.part === 'brain-super'));
  const brainN = heili?.parts.find(p => p.part === 'brain')?.n;
  ok(await cardShown(false) && big?.parts.find(p => p.n === brainN)?.part === 'brain-super' && big.parts.find(p => p.n === brainN).paint.metal === 'rose-gold'
    && JSON.stringify(big.parts.map(p => [p.n, p.on])) === JSON.stringify(heili.parts.map(p => [p.n, p.on])) && JSON.stringify(big.wires) === JSON.stringify(heili.wires),
    `"Prófa núna" fits it: Ofurheili in rose gold in Heili's place, every part and wire as it was (${big?.parts.map(p => p.part)})`);
  ok(await page.waitForFunction(t => document.getElementById('hannesText').textContent === t, T.hannesSays.giftFitted, { timeout: 20000 }).then(() => true, () => false),
    'after the show Hannes says it is on and points at Prófa');
  await openBuild(page);
  const brainSpot = (await sweepSockets(page, 'brain')).get(`${big.parts.find(p => p.n === brainN).on.join(':')}`);
  if (brainSpot) await page.mouse.move(...brainSpot, { steps: 4 });
  ok(brainSpot && await page.locator('#build').getAttribute('data-swap') === String(brainN), 'Heili held over Ofurheili snaps into its place (data-swap)');
  await page.mouse.up();
  const small = await fromSave(page, mine, r => r.parts.find(p => p.n === brainN)?.part === 'brain');
  ok(small?.parts.length === heili.parts.length && JSON.stringify(small.wires) === JSON.stringify(heili.wires),
    `let go there it swaps back: Heili, every part and wire still there (${small?.parts.map(p => p.part)})`);
  ok(await page.waitForFunction(t => document.getElementById('hannesText').textContent === t, T.hannesSays.brainSwapped, { timeout: 20000 }).then(() => true, () => false),
    'Hannes says everything came along');
  ok((await codes(page)).length === 0 && consoleErrors(page).length === 0, `the big brain causes no error codes or console errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);
  await page.context().close();

  // 19. the build screen: "Smíða" opens the tray (one mode at a time: it steps aside while painting); a part dragged
  //     onto a glowing ring is added with the assembly show and saved; let go elsewhere it floats back; tap-tap; the
  //     round menu on a part turns, mirrors and takes off (the base stays: Hannes says why); undo; a limit (one
  //     brain); kept after a reload
  page = await newPage(browser, { date: QUIET_DAY });
  await seed(page, url, {});
  /** The saved robot (after the game's short save delay), or null before anything was saved. */
  const savedRobot = async () => { await page.waitForTimeout(500); return page.evaluate(k => JSON.parse(localStorage.getItem(k) ?? 'null')?.robots[0] ?? null, KEY); };
  /** A piece of state the build screen shows (data-parts, -snap, -chosen, -menu, -busy), or null. */
  const built = name => page.locator('#build').getAttribute(`data-${name}`);
  /** Wait until no assembly show plays (up to 20 s). */
  const showDone = () => page.waitForFunction(() => !('busy' in document.getElementById('build').dataset), null, { timeout: 20000 }).catch(() => {});
  /** What Hannes says now. */
  const says = () => page.locator('#hannesText').textContent();
  /**
   * Wait until the round menu's buttons have popped in (each grows from nothing in 0.28 s, the later ones after a
   * delay): until then a point beside the part still shows the canvas, but a tap there lands on a button that has grown
   * by the time the tap comes – and turns, mirrors or takes off a part the test never meant to touch.
   */
  const menuPopped = () => page.waitForFunction(() => document.getElementById('buildMenu').getAnimations({ subtree: true })
    .every(a => a.effect.getTiming().iterations === Infinity || a.playState !== 'running'), null, { timeout: 5000 });
  /**
   * Tap the 3D view over the robot, point by point (only where nothing covers it – and never while a menu is still
   * popping in), until the round menu is open on part n. Returns true when it is.
   */
  const tapPart = async n => {
    const tray = await page.locator('#build').boundingBox();
    for (let y = 230; y < 660; y += 26) {
      for (let x = tray.x + tray.width + 60; x < 1120; x += 26) {
        if (await built('menu') === String(n)) return true;
        if (await built('menu') !== null) await menuPopped();
        if (await page.evaluate(([px, py]) => document.elementFromPoint(px, py)?.tagName === 'CANVAS', [x, y])) await page.mouse.click(x, y);
      }
    }
    return await built('menu') === String(n);
  };
  await start(page);
  await page.click('#paintOpen');
  ok(await page.locator('#buildOpen').isHidden() && await page.locator('#wireOpen').isHidden() && await page.locator('#undo').isVisible(),
    'while painting, Smíða and Víra step aside and undo shows');
  await page.click('#paintOpen');
  // his callout line points at the tiles: its end dot is drawn over the tray (asked with a tap test on the dot; B-046).
  // Asked as soon as the tray opens: his tip stays up 8 s and the tiles' pictures can take longer than that to come
  await page.click('#buildOpen');
  await page.waitForSelector('#hannesLine.on', { timeout: 10000 }).catch(() => {});
  const dotOnTop = await page.evaluate(() => {
    const dot = /** @type {SVGCircleElement} */ (document.querySelector('#hannesLine.on .h-dot'));
    if (!dot) return false;
    dot.style.pointerEvents = 'auto';
    const top = document.elementFromPoint(dot.cx.baseVal.value, dot.cy.baseVal.value), under = document.elementsFromPoint(dot.cx.baseVal.value, dot.cy.baseVal.value);
    dot.style.pointerEvents = '';
    return top === dot && under.some(el => el.id === 'build');
  });
  ok(dotOnTop, "Hannes's callout line and its end dot are drawn over the build tray they point into");
  await buildReady(page);
  ok(await page.locator('#build').isVisible() && await page.locator('#paint').isHidden() && await says() === T.hannesSays.buildTip,
    'Smíða opens the tray, and Hannes gives the tip');
  const tabs = new Set(TRAY.map(tabOf));
  ok(await page.locator('#build [data-tab]').count() === tabs.size && await page.locator('#build .b-tile').count() === TRAY.length,
    `a tab for each job with parts (${tabs.size}) and a tile for every part but the kept-back ones (${TRAY.length} of ${PARTS.all().length})`);
  ok(await page.evaluate(() => [...document.querySelectorAll('#build .b-tile img')].every(img => !img.hidden && img.naturalWidth > 0)), 'every tile shows a picture of its part');
  ok(await built('parts') === '6' && await page.locator('#undo').isDisabled(), 'the starter robot has 6 parts, and there is nothing to undo yet');
  // the weight button among the tabs: a weight, green for the starter robot – no kilos; a tap shows the weight view
  // (Hannes says how to read it), another tap takes it away
  ok(await page.locator('#weightOpen').textContent() === '' && await page.locator('#weightOpen').getAttribute('data-verdict') === 'green',
    `the weight button is a green weight with no number (${await page.locator('#weightOpen').textContent()})`);
  await page.click('#weightOpen');
  ok(await built('weight') === 'green' && await says() === T.hannesSays.weightTip, `a tap shows the weight view, and Hannes says how to read it (${await says()})`);
  await page.click('#weightOpen');
  ok(await built('weight') === null, 'another tap takes the weight view away');

  // drag: the part snaps onto the rings it passes; let go on one and it is added (with the show) and saved
  const rings = await sweepSockets(page, 'arm-short');
  const side = rings.has('1:left') ? '1:left' : [...rings.keys()][0];
  ok(rings.size >= 4, `a dragged part snaps onto the glowing rings it passes (${[...rings.keys()]})`);
  await page.mouse.move(...rings.get(side), { steps: 3 });
  ok(await built('snap') === side, `held over a ring it sits on that socket (${side})`);
  await page.mouse.up();
  await page.waitForTimeout(200);
  ok(await built('parts') === '7' && await built('busy') !== null && await built('snap') === null, 'let go there, the part is added and the assembly show plays');
  await showDone();
  let saved = await savedRobot();
  const arm = saved?.parts.at(-1);
  ok(saved?.parts.length === 7 && arm.part === 'arm-short' && `${arm.on[0]}:${arm.on[1]}` === side && arm.paint.main === saved.parts[0].paint.main,
    `it is saved on that socket, in the robot's colours (${JSON.stringify(arm)})`);
  ok(await says() === T.hannesSays.partOn && await page.locator('#undo').isEnabled(), 'Hannes cheers the first part, and undo is ready');

  // let go anywhere else: the part floats back and nothing changes
  await showTile(page, 'claw');
  const clawTile = await page.locator('#build [data-part="claw"]').boundingBox();
  await page.mouse.move(clawTile.x + clawTile.width / 2, clawTile.y + clawTile.height / 2);
  await page.mouse.down();
  await page.mouse.move(1110, 110, { steps: 10 });
  ok(await built('snap') === null, 'far from every ring the part only floats');
  await page.mouse.up();
  ok(await built('parts') === '7' && (await savedRobot()).parts.length === 7, 'let go there, it floats back: nothing is added');

  // tap-tap: a tap on a tile chooses it (the rings glow), a tap on a ring adds it; a tap during the show skips it
  await page.click('#build [data-part="claw"]');
  ok(await built('chosen') === 'claw' && await says() === T.hannesSays.tapRing, 'a tap on a tile chooses that part, and Hannes says to tap a ring');
  const [rx, ry] = rings.get('2:top') ?? [...rings].find(([key]) => key !== side)[1];
  await page.mouse.click(rx, ry - 60);
  await page.waitForTimeout(150);
  ok(await built('parts') === '8' && await built('chosen') === null, 'a tap on a ring adds the chosen part there');
  await page.mouse.click(1120, 420);
  await page.waitForTimeout(300);
  ok(await built('busy') === null, 'a tap on the 3D view during the show skips it');
  saved = await savedRobot();
  const clawN = saved.parts.at(-1).n;
  ok(saved.parts.at(-1).part === 'claw', `the tapped part is saved (${JSON.stringify(saved.parts.at(-1))})`);

  // the round menu on the arm: turn it, then mirror it to the other side
  ok(await tapPart(arm.n) && await page.locator('#buildMenu [data-do="turn"]').isVisible(), `a tap on a part opens the round menu on it (part ${arm.n})`);
  await page.click('#buildMenu [data-do="turn"]');
  saved = await savedRobot();
  ok(saved.parts.find(p => p.n === arm.n).turn === 1 && await built('menu') === String(arm.n), 'Snúa turns it a quarter turn (the menu stays for another turn)');
  await page.click('#buildMenu [data-do="mirror"]');
  saved = await savedRobot();
  const twin = saved.parts.at(-1), across = side.split(':')[1].replace(/left|right/, s => (s === 'left' ? 'right' : 'left'));
  ok(saved.parts.length === 9 && twin.part === 'arm-short' && twin.turn === 3 && twin.on[1] === across, `Spegla adds a mirror copy on the other side (${JSON.stringify(twin)})`);
  await showDone();

  // take the claw off; the base can't come off and the brain has no other side: Hannes says why
  ok(await tapPart(clawN), `the round menu opens on the claw (part ${clawN})`);
  await page.click('#buildMenu [data-do="remove"]');
  // (the show starts with the click and the panel says so on the next drawn frame: wait for that frame instead of
  // reading at once – on a busy PC a frame can be late)
  const leaving = await page.waitForFunction(() => 'busy' in document.getElementById('build').dataset, null, { timeout: 5000 }).then(() => true, () => false);
  saved = await savedRobot();
  ok(saved.parts.length === 8 && !saved.parts.some(p => p.n === clawN) && await built('menu') === null && leaving,
    'Taka af takes it off (saved at once): it leaves with the assembly show played backwards');
  await showDone();
  ok(await built('parts') === '8', 'when the show is over the pad has the robot without it');
  ok(await tapPart(1) && await page.locator('#buildMenu [data-do="remove"].off').count() === 1, 'on the base, Taka af is greyed');
  await page.click('#buildMenu [data-do="remove"]');
  ok(await says() === T.hannesSays.baseStays && (await savedRobot()).parts.length === 8, 'a tap on it: Hannes says the base stays, and nothing changes');
  await page.click('#buildMenu [data-do="info"]');
  ok(await page.locator('#buildInfo').isVisible() && await page.locator('#buildInfo h2').textContent() === T.parts['chassis-car3']
    && await page.locator('#buildInfo .b-does').textContent() === T.partDoes['chassis-car3'] && await page.locator('#buildInfo .b-how').isHidden()
    && await page.locator('#buildInfo .b-weight .b-ico.on').count() === 3 && !/\d/.test(await page.locator('#buildInfo .b-facts').textContent()),
    'Upplýsingar shows the card of the part: what it is for (no how-to line for a car), heavy as three weights, no numbers');
  await page.click('#buildInfo');
  ok(await page.locator('#buildInfo').isHidden(), 'a tap closes the card');
  ok(await tapPart(2) && await page.locator('#buildMenu [data-do="mirror"].off').count() === 1, 'the brain sits in the middle: Spegla is greyed');
  await page.click('#buildMenu [data-do="mirror"]');
  ok(await says() === T.hannesSays.noSide, 'a tap on it: Hannes says there is no free spot on the other side');

  // undo brings the claw back (waiting for the save and the pad, not a fixed time: a busy PC is slower)
  await page.click('#undo');
  await page.waitForFunction(([k, n]) => JSON.parse(localStorage.getItem(k) ?? 'null')?.robots[0]?.parts.some(p => p.n === n)
    && document.getElementById('build').dataset.parts === '9', [KEY, clawN], { timeout: 5000 }).catch(() => {});
  saved = await savedRobot();
  ok(saved.parts.length === 9 && saved.parts.some(p => p.n === clawN && p.part === 'claw') && await built('parts') === '9',
    `undo puts the claw back (saved ${saved.parts.length} parts, claw ${saved.parts.some(p => p.n === clawN)}, built ${await built('parts')})`);
  ok(!saved.parts.find(p => p.n === 2).turn, 'the taps that look for a part turned nothing else by accident (the brain is as it was)');

  // a limit: a second brain is explained, never just refused
  await showTile(page, 'brain');
  await page.click('#build [data-part="brain"]');
  ok(await says() === T.hannesSays.oneBrain && await built('chosen') === null, 'a second brain: Hannes says one robot has one brain');
  ok((await codes(page)).length === 0 && consoleErrors(page).length === 0, `building causes no error codes or console errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);

  // after a reload the robot is built from the save, with every part; "Búið" closes the build screen
  await page.reload();
  await waitReady(page);
  await start(page);
  await openBuild(page);
  await page.waitForFunction(() => document.getElementById('build').dataset.parts === '9', null, { timeout: 5000 }).catch(() => {});
  const reloaded = (await savedRobot()).parts;
  ok(await built('parts') === '9' && JSON.stringify(reloaded) === JSON.stringify(saved.parts),
    `after a reload the built robot is still saved, part for part (built ${await built('parts')}, saved ${reloaded.length} parts)`);
  const kept = await page.evaluate(async () => (await (await caches.open(RA.home + '-pictures')).keys()).filter(r => r.url.includes(`/pictures/${RA.build}/`)).length);
  ok(kept === TRAY.length && await page.evaluate(() => [...document.querySelectorAll('#build .b-tile img')].every(img => !img.hidden && img.naturalWidth > 0)),
    `the tray's pictures are kept between starts, one per part in the tray of this build (${kept}), and shown again after the reload`);
  // the motion arrow: a servo put on shows how it turns (the arrow round its axis and a wiggle), only to look at – the
  // save stays as it was – and fades by itself; asked, Hannes explains the chosen part with the same arrow
  const servoSpots = await sweepSockets(page, 'servo-disk');
  await page.mouse.move(...(servoSpots.get('1:front') ?? [...servoSpots.values()][0]), { steps: 3 });
  await page.mouse.up();
  await showDone();
  const servo = (await savedRobot()).parts.at(-1);
  await page.waitForFunction(n => document.getElementById('build').dataset.motion === n, String(servo.n), { timeout: 5000 }).catch(() => {});
  ok(servo.part === 'servo-disk' && await built('motion') === String(servo.n), `a servo put on shows its motion arrow (part ${servo.n})`);
  ok((await savedRobot()).wires.some(w => w.from === 3 && w.to === servo.n), 'and it plugged itself into the battery box: its wire is saved with it');
  const withServo = JSON.stringify(await savedRobot());
  await page.waitForFunction(() => !('motion' in document.getElementById('build').dataset), null, { timeout: 9000 }).catch(() => {});
  ok(await built('motion') === null && JSON.stringify(await savedRobot()) === withServo, 'the arrow fades by itself, and the saved robot is just as it was');
  // held over a ring of the servo, a part shows the motion it would have there (the arrow as a preview); taken far
  // from every ring, the preview goes, and let go there nothing is added
  const onServo = [...await sweepSockets(page, 'arm-short')].find(([key]) => key.startsWith(`${servo.n}:`));
  if (onServo) await page.mouse.move(...onServo[1], { steps: 3 });
  ok(onServo && await built('preview') === onServo[0], `held over the servo's ring (${onServo?.[0]}), the part shows the motion it would have there`);
  await page.mouse.move(1110, 110, { steps: 6 });
  ok(await built('preview') === null, 'away from every ring, the preview goes');
  await page.mouse.up();
  ok(await tapPart(servo.n) && await built('motion') === String(servo.n), 'a tap on the servo shows its arrow again');
  /** Two taps on Hannes's face (calm, then awake again) and the wait for what he explains on waking: text t. */
  const askAgain = async t => {
    await page.click('#hannesOrb');
    await page.click('#hannesOrb');
    await page.waitForFunction(w => document.getElementById('hannesText').textContent === w, t, { timeout: 5000 }).catch(() => {});
  };
  await askAgain(T.partHow['servo-disk']);
  ok(await says() === T.partHow['servo-disk'] && await built('motion') === String(servo.n), 'woken in the build screen, Hannes explains how to use the chosen part, with its arrow');
  // asked again, he explains the chosen part afresh (not the last tip); with nothing chosen he suggests one small next
  // goal (here: every part put on plugged itself in, so – go and drive it)
  await askAgain(T.partHow['servo-disk']);
  ok(await says() === T.partHow['servo-disk'], 'woken again with the servo chosen: how to use it');
  await page.mouse.click(1110, 300);
  await askAgain(T.hannesSays.goalDrive);
  ok(await built('menu') === null && await says() === T.hannesSays.goalDrive, `with nothing chosen: one next goal (${await says()})`);
  await page.click('#buildOpen');
  ok(await page.locator('#build').isHidden() && await page.locator('#test').isVisible(), '"Búið" closes the build screen');
  ok((await codes(page)).length === 0 && consoleErrors(page).length === 0, `the reloaded robot causes no errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);
  await page.context().close();

  // 20. wiring mode ("Víra"): the robot turns into a hologram with a ring over each power port; a wire is pulled out
  //     (tap its plug, then "Taka úr sambandi", or drag the plug off), laid by drag and by tap-tap, two ports of one
  //     colour get Hannes's hint, undo takes changes back; saved after a reload; the hall drives on the new wiring
  page = await newPage(browser, { date: QUIET_DAY });
  await seed(page, url, {});
  /** The robot's wire count, as wiring mode shows it. */
  const wireCount = () => page.locator('#wires').getAttribute('data-wires').then(Number);
  /** The middle of the ring over the port of part n (kind 'out' = gold, 'in' = cyan) on the screen. */
  const portAt = async (n, kind) => { const b = await page.locator(`.w-port[data-n="${n}"][data-kind="${kind}"]`).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  /** The saved robot's wires (after the game's short save delay), as "from→to" text. */
  const savedWires = (want = null) => fromSave(page,
    () => page.evaluate(k => JSON.parse(localStorage.getItem(k) ?? 'null')?.robots[0]?.wires.map(w => `${w.from}→${w.to}`).join(' ') ?? null, KEY),
    want !== null && (wires => wires === want));
  /** Drag from one screen point so the carried plug (it floats 56 px over the finger, FLOAT in src/ui/wires.js) ends on another. */
  const carry = async ([x0, y0], [x1, y1]) => {
    await page.mouse.move(x0, y0); await page.mouse.down();
    await page.mouse.move(x1, y1 + 56, { steps: 15 }); await page.mouse.up();
    await page.waitForTimeout(300);
  };
  await start(page);
  await page.waitForTimeout(800);
  await page.click('#wireOpen');
  await page.waitForTimeout(1200);                                    // the camera comes closer
  ok(await page.locator('#wires').isVisible() && await page.locator('.w-port').count() === 4 && await wireCount() === 3
    && await page.locator('.w-port[data-kind="out"]').count() === 1, 'Víra opens wiring mode: a ring over each of the four ports (one gold), three wires');
  ok(await page.locator('#hannesText').textContent() === T.hannesSays.allWired, 'nothing is missing: Hannes says all is plugged in');
  ok(await page.locator('#paintOpen').isHidden() && await page.locator('#test').isVisible(), 'while wiring, Mála steps aside; Prófa stays');
  await page.mouse.click(...await portAt(1, 'in'));                  // the car's port: its plug
  ok(await page.locator('#unplug').isVisible(), 'a tap on a plugged port shows "Taka úr sambandi"');
  await page.click('#unplug');
  ok(await wireCount() === 2 && await savedWires('3→4 3→6') === '3→4 3→6' && await page.locator('.w-port[data-n="1"].dead').count() === 1,
    `the wheels' wire is pulled out and saved; their port blinks (${await savedWires()})`);
  await page.click('#wireOpen');
  await page.click('#wireOpen');
  await page.waitForTimeout(300);
  ok(await page.locator('#hannesText').textContent() === T.hannesSays.needWireWheels && await page.locator('#hannesLine.on').count() === 1,
    'opened again, Hannes says the wheels need power, with a line to their port');
  await carry(await portAt(3, 'out'), await portAt(1, 'in'));
  ok(await wireCount() === 3 && await savedWires('3→4 3→6 3→1') === '3→4 3→6 3→1' && await page.locator('#hannesText').textContent() === T.hannesSays.powerBack,
    `a cable dragged from the battery to the wheels' port is laid and saved; Hannes cheers (${await savedWires()})`);
  await carry(await portAt(1, 'in'), [150, 300]);
  ok(await wireCount() === 2 && await savedWires('3→4 3→6') === '3→4 3→6', 'a plug dragged off its port pulls the wire out');
  await page.mouse.click(...await portAt(3, 'out'));
  await page.waitForTimeout(200);
  await page.mouse.click(...await portAt(1, 'in'));
  ok(await wireCount() === 3 && await savedWires('3→4 3→6 3→1') === '3→4 3→6 3→1', 'tap the gold port, then the cyan one: the wire is laid');
  await page.mouse.click(...await portAt(4, 'in'));
  await page.waitForTimeout(200);
  await page.mouse.click(...await portAt(6, 'in'));
  ok(await wireCount() === 3 && await page.locator('#hannesText').textContent() === T.hannesSays.wireSame, 'two cyan ports: no wire, Hannes explains');
  await page.click('#undo');
  ok(await wireCount() === 2, 'undo takes the tapped wire back');
  await page.click('#undo');
  ok(await wireCount() === 3 && await savedWires('3→4 3→6 3→1') === '3→4 3→6 3→1', 'undo again puts back the plug that was dragged off (and saves)');
  await page.click('#wireOpen');
  ok(await page.locator('#wires').isHidden() && await page.locator('#paintOpen').isVisible(), '"Búið" closes wiring mode');
  ok((await codes(page)).length === 0 && consoleErrors(page).length === 0, `wiring causes no error codes or console errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);
  await page.reload();
  await waitReady(page);
  ok(await savedWires('3→4 3→6 3→1') === '3→4 3→6 3→1', 'after a reload the wires are as he left them');
  await start(page);
  await page.click('#test');
  await settled(page, 'hall');
  await hold(page, 'up', 1000);
  ok(await squares(page) >= 3, `the hall drives on the new wiring (${await squares(page)} squares)`);
  ok((await codes(page)).length === 0 && consoleErrors(page).length === 0, `and causes no error codes or console errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);
  await page.context().close();

  // 20b. a side of wheels is one plug (BRAIN-PLAN step 2): a box on four Hjól with nothing wired. Víra shows one ring per
  //      side, for both its wheels (data-group); tap-tap on a side's ring and the battery lays a wire to each of its
  //      wheels, and one undo takes both back. In the hall: one plug ring per side, and pulling one out stops that side
  page = await newPage(browser, { date: QUIET_DAY });
  await seed(page, url, { [KEY]: JSON.stringify({ ...freshState(), robots: [{ ...BUILDS.boxCar(), wires: [], id: 'r000', name: 'Prufa' }] }) });
  await start(page);
  await page.waitForTimeout(800);
  await page.click('#wireOpen');
  await page.waitForTimeout(1200);                                    // the camera comes closer
  /** The parts each ring (or plug ring) of a kind feeds, sorted, as "2 4 | 3 5". */
  const groups = selector => page.locator(selector).evaluateAll(els => els.map(el => el.dataset.group).sort().join(' | '));
  ok(await groups('.w-port[data-kind="in"]') === '2 4 | 3 5' && await page.locator('.w-port[data-n="2"].dead').count() === 1,
    `Víra: one ring per side of wheels, for both its wheels, blinking without power (${await groups('.w-port[data-kind="in"]')})`);
  ok(await page.locator('#hannesText').textContent() === T.hannesSays.needWireWheels && await page.locator('#hannesLine.on').count() === 1,
    "Hannes says the wheels need power, with a line to a side's ring");
  /** Tap the ring of part n's side, then the battery's (tap-tap). */
  const plugSide = async n => {
    await page.mouse.click(...await portAt(n, 'in'));
    await page.waitForTimeout(200);
    await page.mouse.click(...await portAt(7, 'out'));
  };
  await plugSide(2);
  ok(await wireCount() === 2 && await savedWires('7→2 7→4') === '7→2 7→4' && await page.locator('.w-port[data-n="2"].dead').count() === 0,
    `tap the left side's ring, then the battery: one plug, a saved wire to each of its wheels (${await savedWires()})`);
  await page.click('#undo');
  ok(await wireCount() === 0 && await savedWires('') === '', `one undo takes both wires back (${await savedWires()})`);
  await plugSide(2);
  await plugSide(3);
  ok(await savedWires('7→2 7→4 7→3 7→5') === '7→2 7→4 7→3 7→5' && await page.locator('#hannesText').textContent() === T.hannesSays.powerBack,
    `both sides plugged: four saved wires (${await savedWires()})`);
  await page.click('#wireOpen');
  await page.click('#test');
  await settled(page, 'hall');
  ok(await groups('#drive .plug') === '2 4 | 3 5', `the hall: one plug ring per side (${await groups('#drive .plug')})`);
  await page.click('#drive .plug[data-group="2 4"]');
  await hold(page, 'up', 800);
  ok(await page.locator('#drive .plug.out').count() === 1 && await page.locator('#hannesText').textContent() === T.hannesSays.noPowerWheels,
    "the left side's plug pulled out: its wheels have no power, and Hannes says so");
  ok((await codes(page)).length === 0 && consoleErrors(page).length === 0, `sides cause no error codes or console errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);
  await page.context().close();

  // 20c. every ring sits on its port (B-061), on phones and the iPad, as Víra opens, backed all the way out with the
  //      magnifier (where the room pushes the camera up – the rings slid far down, over the bottom buttons, on the
  //      owner's phone) and looking steeply down: the arm car with no wires, so every cyan port's marker blinks in the
  //      picture (src/gfx/ports.js); the blink's middle must be under its ring's middle, and no ring's middle may sit
  //      under a button
  for (const [width, height, views] of [[390, 844, ['open', 'far', 'steep']], [844, 390, ['far']], [1180, 820, ['far']]]) {
    page = await newPage(browser, { width, height, date: QUIET_DAY });
    await seed(page, url, { [KEY]: JSON.stringify({ ...freshState(), robots: [{ ...BUILDS.armBoxCar(), wires: [], id: 'r000', name: 'Prufa' }] }) });
    await start(page);
    await page.waitForTimeout(800);
    await page.click('#wireOpen');
    await page.waitForTimeout(1200);                                  // the camera comes closer
    for (const view of views) {
      if (view === 'far') {                                           // the magnifier until it offers to come nearer: the far view
        do { await page.click('#zoom'); await page.waitForTimeout(1000); } while (await page.locator('#zoom').getAttribute('data-goes') === 'out');
      }
      if (view === 'steep') { await orbit(page, 0, 300); await page.waitForTimeout(1000); }
      const rings = await page.locator('#wires .w-port.dead:not([hidden])').evaluateAll(els => els.map(el => {
        const r = el.getBoundingClientRect();
        return { n: el.dataset.n, x: r.x + r.width / 2, y: r.y + r.height / 2 };
      }));
      const off = await blinkOffsets(page, rings.map(r => [r.x, r.y]));
      const covered = await page.evaluate(rings => {
        const buttons = [...document.querySelectorAll('button')].filter(b => !b.closest('#wires, #title') && b.checkVisibility({ opacityProperty: true, visibilityProperty: true }));
        return rings.flatMap(({ n, x, y }) => buttons.filter(b => {
          const c = b.getBoundingClientRect();
          return x > c.left && x < c.right && y > c.top && y < c.bottom;
        }).map(b => `${n} under #${b.id}`));
      }, rings);
      ok(rings.length === 5 && off.every(o => o < 8) && covered.length === 0,
        `${width}×${height}, ${view}: each ring's middle on its blinking port (px off – ${rings.map((r, i) => `${r.n}: ${off[i].toFixed(1)}`).join(', ')}), none under a button${covered.length ? ` (${covered})` : ''}`);
    }
    ok((await codes(page)).length === 0 && consoleErrors(page).length === 0, `${width}×${height}: no error codes or console errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);
    await page.context().close();
  }

  // 21. the garage ("Bílskúr"): a card for each robot (with its picture); a new robot from a base; its name typed and
  //     spun by the name machine (and shown on the plate in the shop); another robot onto the pad (still there after a
  //     reload); a copy; thrown into the bin and fetched back; a share code copied and pasted back in as a new robot;
  //     a broken code (RA-S07); the 12-robot limit; the last robot stays; a robot from a newer game (B-013)
  page = await newPage(browser, { date: QUIET_DAY });
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: url });
  await seed(page, url, {});
  /** A piece of state the garage shows (data-view, -robots, -pad, -bin, -busy, -code), or null. */
  const shelf = name => page.locator('#garage').getAttribute(`data-${name}`);
  /** The save's robots and recycle bin (see fromSave for `want`). */
  const garageSave = (want = null) => fromSave(page,
    () => page.evaluate(k => { const s = JSON.parse(localStorage.getItem(k) ?? 'null'); return { robots: s?.robots ?? [], recycled: s?.recycled ?? [] }; }, KEY),
    want);
  /** Wait until the robot that came onto the pad is whole (its assembly show is over; up to 30 s). */
  const padDone = () => page.waitForFunction(() => !('busy' in document.getElementById('garage').dataset), null, { timeout: 30000 }).catch(() => {});
  /** Error codes other than the ones a step expects. */
  const otherCodes = async (...expected) => (await codes(page)).filter(c => !expected.includes(c));
  await start(page);
  await page.click('#garageOpen');
  ok(await page.locator('#garage').isVisible() && await says() === T.hannesSays.garageTip && await shelf('view') === 'shelf',
    'Bílskúr opens the shelf, and Hannes says his robots live here');
  ok(await page.locator('#garage .gr-card[data-i]').count() === 1 && await page.locator('#garage .gr-card[aria-pressed=true]').getAttribute('data-id') === 'starter'
    && await page.locator('#paintOpen').isHidden() && await page.locator('#test').isHidden(), 'one card, the robot on the pad, in gold; the other modes and Prófa step aside');
  ok(await page.waitForFunction(() => document.querySelector('#garage .gr-card[aria-pressed=true] img:not([hidden])')?.naturalWidth > 0, null, { timeout: 30000 }).then(() => true, () => false),
    'the card shows a picture of the robot');

  // a new robot from the plate: the bases to pick from, then it comes onto the pad ready to drive (KID-REVIEW #1: a brain,
  // a battery box, two wheels and a caster, the wheels wired)
  await page.click('#garage [data-new]');
  ok(await shelf('view') === 'bases' && await says() === T.hannesSays.pickBase
    && await page.locator('#garage [data-base]').count() === PARTS.all().filter(d => d.family === 'chassis').length,
  '"Nýtt" shows every base to pick from');
  await page.click('#garage [data-base="chassis-plate"]');
  let shed = await garageSave();
  const plateId = shed.robots[0]?.id;
  ok(await shelf('view') === 'shelf' && await shelf('robots') === '2' && await shelf('pad') === plateId && await says() === T.hannesSays.newRobot,
    'the new robot comes onto the pad, and Hannes says to go and try it');
  /** True when Hannes's callout line ends on the element `selector` (its end dot inside the element's box). */
  const pointsAt = selector => page.waitForFunction(sel => {
    const dot = /** @type {SVGCircleElement | null} */ (document.querySelector('#hannesLine.on .h-dot')), box = document.querySelector(sel)?.getBoundingClientRect();
    const [x, y] = dot ? [dot.cx.baseVal.value, dot.cy.baseVal.value] : [NaN, NaN];
    return box && x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
  }, selector, { timeout: 3000 }).then(() => true, () => false);
  ok(await pointsAt('#garageOpen'), 'while the garage hides Prófa, his line points at Búið, the way to it (D-104)');
  await page.click('#garageOpen');
  ok(await says() === T.hannesSays.newRobot && await pointsAt('#test'), 'Búið: the garage closes and his line moves on to Prófa');
  await page.click('#garageOpen');
  ok(shed.robots.length === 2 && JSON.stringify(shed.robots[0].parts.map(p => p.part)) === '["chassis-plate","brain","power-aa","mover-wheel","mover-wheel","mover-caster"]'
    && JSON.stringify(shed.robots[0].wires) === '[{"from":3,"to":4},{"from":3,"to":5}]' && shed.robots[1].parts.length === 6
    && shed.robots[0].name === `${T.garage.unnamed} 2`, `it is saved first, ready to drive, named "${shed.robots[0]?.name}"; the starter robot is kept`);
  ok(await page.locator('#build').getAttribute('data-parts') === '6', 'the pad has the new robot (6 parts)');

  // its name: typed on the keyboard – its first name of his own brings the four faces (D-149): he picks Montinn, the
  // robot answers with a spin; shown on its card and (with the garage closed) on the plate in the shop
  await page.locator('#garageName').fill('Þrumu Kalli');
  await page.locator('#garageName').press('Enter');
  shed = await garageSave(s => s.robots[0]?.name === 'Þrumu Kalli');
  ok(shed.robots[0].name === 'Þrumu Kalli' && await says() === T.hannesSays.nameNew && await shelf('view') === 'mood'
    && await page.locator('#garage .gr-face').count() === 4, `a typed name is saved, and its first name brings the four faces (${shed.robots[0].name})`);
  await page.click('#garage .gr-face[data-mood="showoff"]');
  shed = await garageSave(s => s.robots[0]?.personality === 'showoff');
  ok(shed.robots[0].personality === 'showoff' && await page.locator('#garage .gr-face[aria-pressed=true]').getAttribute('data-mood') === 'showoff'
    && await page.waitForFunction(() => document.body.dataset.move === 'spin', null, { timeout: 3000 }).then(() => true, () => false),
  'he taps Montinn: it is saved, and the robot answers at once with a spin');
  await page.click('#garage .gr-back');
  ok(await page.locator('#garage .gr-card[aria-pressed=true] b').textContent() === 'Þrumu Kalli'
    && await page.locator('#garage .gr-card[aria-pressed=true] .gr-tag').getAttribute('data-mood') === 'showoff' && await page.locator('#garageMood').getAttribute('data-mood') === 'showoff',
  'back on the shelf, its card shows its name and wears Montinn\'s face, and so does the face beside its name');
  await page.click('#garageOpen');
  ok(await page.locator('#garage').isHidden() && await page.locator('#robotName').isVisible() && await page.locator('#robotName').textContent() === 'Þrumu Kalli'
    && await page.locator('#robotName').getAttribute('data-mood') === 'showoff' && await page.locator('#test').isVisible(),
  '"Búið" closes the garage; its face and name show on the plate in the shop, and Prófa is back');
  await padDone();
  await page.click('#test');
  await settled(page, 'hall');
  await hold(page, 'up', 1000);
  const newDriven = await squares(page);
  ok(newDriven >= 2, `Prófa: the new robot drives on the first ⬆, no trip to Víra (${newDriven} squares in 1 s)`);
  // parked, it shows its character by itself (Montinn swaggers: a picture only, D-149); a touch anywhere stops it at once
  const parkedMove = await page.waitForFunction(() => document.body.dataset.move, null, { timeout: 15000 }).then(h => h.jsonValue(), () => '');
  await page.mouse.click(600, 140);
  ok(parkedMove === 'flex' && await page.waitForFunction(() => !document.body.dataset.move, null, { timeout: 1000 }).then(() => true, () => false),
    `parked in the hall it swaggers by itself like Montinn (${parkedMove || 'nothing'}), and a touch stops it at once`);
  await page.click('#back');
  await settled(page, 'shop');
  await page.click('#garageOpen');

  // the name machine: the wheels spin and stop on a first and a second part of a name
  await padDone();
  await page.click('#garage [data-act="spin"]');
  ok(await page.locator('#garage .gr-reels').isVisible(), 'the name machine\'s wheels spin');
  await page.waitForFunction(() => document.querySelector('#garage .gr-reels').hidden, null, { timeout: 10000 }).catch(() => {});
  shed = await garageSave();
  const [first, second] = shed.robots[0].name.split('-');
  ok(T.nameFirst.includes(first) && T.nameSecond.includes(second) && await page.locator('#garageName').inputValue() === shed.robots[0].name,
    `then the robot has a name from the machine (${shed.robots[0].name})`);

  // the starter robot back onto the pad: the cards keep their places; still on the pad after a reload
  const starterId = shed.robots[1].id, cardsBefore = await page.locator('#garage .gr-card[data-id]').evaluateAll(cs => cs.map(c => c.dataset.id));
  await page.click(`#garage .gr-card[data-id="${starterId}"]`);
  shed = await garageSave();
  ok(await shelf('pad') === starterId && shed.robots[0].id === starterId && await page.locator('#build').getAttribute('data-parts') === '6'
    && JSON.stringify(await page.locator('#garage .gr-card[data-id]').evaluateAll(cs => cs.map(c => c.dataset.id))) === JSON.stringify(cardsBefore),
  'a tap on a card brings that robot onto the pad (saved first); the cards keep their places');
  await page.reload();
  await waitReady(page);
  await start(page);
  await page.click('#garageOpen');
  ok(await shelf('pad') === starterId && await page.locator('#build').getAttribute('data-parts') === '6' && await shelf('robots') === '2',
    'after a reload the same robot is on the pad');
  ok((await garageSave()).robots.find(r => r.id === plateId)?.personality === 'showoff'
    && await page.locator(`#garage .gr-card[data-id="${plateId}"] .gr-tag`).getAttribute('data-mood') === 'showoff',
  'and the robot he made Montinn is still Montinn, its card wearing its face');

  // a copy comes onto the pad; thrown into the bin it can be fetched back
  await page.click('#garage [data-act="copy"]');
  shed = await garageSave();
  const copyId = shed.robots[0].id;
  ok(await shelf('robots') === '3' && copyId !== starterId && JSON.stringify(shed.robots[0].parts) === JSON.stringify(shed.robots[1].parts)
    && shed.robots[0].name === `${T.garage.unnamed} 2` && await says() === T.hannesSays.copied, `Afrita makes a copy and puts it on the pad (${shed.robots[0].name})`);
  ok(await page.locator('#garage [data-act="remove"]').isDisabled() && await shelf('busy') !== null, 'while it is put together, Henda waits');
  await padDone();
  await page.click('#garage [data-act="remove"]');
  shed = await garageSave();
  ok(await shelf('robots') === '2' && await shelf('bin') === '1' && shed.recycled[0]?.id === copyId && shed.robots[0].id !== copyId
    && await says() === T.hannesSays.binned, 'Henda throws it into the bin (saved) and the next robot comes onto the pad');
  await page.click('#garageBin');
  ok(await shelf('view') === 'bin' && await page.locator('#garage [data-bin]').count() === 1, 'the bin shows the robot thrown away');
  await page.click('#garage [data-bin="0"]');
  shed = await garageSave();
  ok(await shelf('view') === 'shelf' && await shelf('robots') === '3' && await shelf('bin') === '0' && await shelf('pad') === copyId && shed.recycled.length === 0
    && await says() === T.hannesSays.restored, 'a tap on it fetches it back onto the pad');

  // its share code: copied, then pasted into "Nýtt" → "Úr kóða" it makes a new robot just like it
  await padDone();
  await page.click('#garage [data-act="share"]');
  await page.waitForFunction(() => document.getElementById('garage').dataset.code, null, { timeout: 10000 }).catch(() => {});
  const code = await shelf('code');
  ok(/^R1\.[A-Za-z0-9_-]+$/.test(code ?? '') && await page.locator('#garage .gr-code').inputValue() === code && await says() === T.hannesSays.codeShown,
    `Deila shows the robot's share code (${code?.length} characters)`);
  await page.click('#garage [data-copy]');
  await page.waitForTimeout(300);
  ok(await says() === T.hannesSays.codeCopied && await page.evaluate(() => navigator.clipboard.readText()) === code, 'the copy button puts it on the clipboard');
  await page.click('#garage .gr-back');
  await page.click('#garage [data-new]');
  await page.click('#garage [data-code]');
  ok(await shelf('view') === 'paste', '"Úr kóða" opens the code field');
  await page.click('#garage [data-paste]');
  ok(await page.waitForFunction(c => document.querySelector('#garage .gr-code').value === c, code, { timeout: 5000 }).then(() => true, () => false),
    '"Líma" pastes the code from the clipboard');
  await page.click('#garage [data-fetch]');
  shed = await garageSave();
  ok(await shelf('robots') === '4' && await shelf('view') === 'shelf' && shed.robots[0].id !== copyId && await says() === T.hannesSays.codeIn
    && JSON.stringify(shed.robots[0].parts) === JSON.stringify(shed.robots.find(r => r.id === copyId).parts),
  'Sækja makes a new robot from the code, part for part the same, on the pad');
  await page.click('#garage [data-new]');
  await page.click('#garage [data-code]');
  await page.locator('#garage .gr-code').fill('R1.aGVsbG8gdGhlcmU');
  await page.click('#garage [data-fetch]');
  await page.waitForTimeout(300);
  ok(await says() === T.hannesSays.codeBad && (await codes(page)).includes('RA-S07') && await shelf('robots') === '4', 'a broken code: Hannes says so gently, RA-S07 is logged, nothing is added');
  ok((await otherCodes('RA-S07')).length === 0 && consoleErrors(page).length === 0, `the garage causes no other error codes or console errors (${await otherCodes('RA-S07')} ${consoleErrors(page).slice(0, 2)})`);
  await page.context().close();

  // the limits: a full garage (12) can't take a new robot or a copy; the last robot can't be thrown away
  page = await newPage(browser, { date: QUIET_DAY });
  const full = freshState();
  full.robots = Array.from({ length: 12 }, (_, i) => ({ ...starterRobotData(), id: `r${i + 10}`, name: `B${i}` }));
  await seed(page, url, { [KEY]: JSON.stringify(full) });
  await start(page);
  await page.click('#garageOpen');
  ok(await shelf('robots') === '12' && await page.locator('#garage .gr-count').textContent() === '12 / 12', 'a garage with 12 robots shows 12 / 12');
  await page.click('#garage [data-new]');
  ok(await says() === T.hannesSays.garageFull && await shelf('view') === 'shelf', 'at 12, "Nýtt": Hannes says the garage is full');
  await page.click('#garage [data-act="copy"]');
  ok(await says() === T.hannesSays.garageFull && (await garageSave()).robots.length === 12, 'and Afrita too: still 12 robots');
  await page.context().close();
  // … but a gift robot always gets in (D-104: a gift is never lost): on the 24th Kolkrabbinn joins the full garage
  page = await newPage(browser, { date: '2026-12-24' });
  await seed(page, url, { [KEY]: JSON.stringify({ ...full, gifts: { opened: GIFTS.filter(g => g.id !== 'gift-octopus').map(g => g.id) } }) });
  await start(page);
  await page.click('#crateBadge');
  await page.waitForFunction(() => !document.getElementById('giftCard').hidden, null, { timeout: 20000 }).catch(() => {});
  await page.click('#giftTry');
  const eve = await fromSave(page, () => page.evaluate(k => JSON.parse(localStorage.getItem(k) ?? 'null'), KEY), s => s.robots.length === 13);
  await page.click('#garageOpen');
  ok(eve?.robots.length === 13 && eve.robots[0].name === T.readyRobots.octopus && eve.recycled.length === 0
    && await page.locator('#garage .gr-count').textContent() === '13 / 13',
    `a full garage takes the gift robot past 12, onto the pad – nothing in the bin (${eve?.robots.length} robots, "${eve?.robots[0]?.name}")`);
  const one = freshState();
  one.robots = [{ ...starterRobotData(), id: 'ronly' }];
  await seed(page, url, { [KEY]: JSON.stringify(one) });
  await start(page);
  await page.click('#garageOpen');
  await page.click('#garage [data-act="remove"]');
  ok(await says() === T.hannesSays.lastRobot && (await garageSave()).robots.length === 1 && await shelf('bin') === '0', 'his only robot: Hannes says it must stay');

  // a robot from a newer game (its base unknown here): never an empty pad, a "?" card, and Hannes explains (B-013)
  const newer = freshState();
  newer.robots = [{ id: 'rnew', v: 1, name: 'Z', parts: [{ n: 1, part: 'hover-saucer' }] }, { ...starterRobotData(), id: 'rold' }];
  await seed(page, url, { [KEY]: JSON.stringify(newer) });
  await start(page);
  await page.click('#garageOpen');
  ok(await shelf('pad') === 'rold' && await page.locator('#build').getAttribute('data-parts') === '6', 'a robot the game can build is put on the pad');
  ok(await page.locator('#garage .gr-unknown[data-id="rnew"]').count() === 1, 'the unknown robot has a "?" card');
  await page.click('#garage .gr-card[data-id="rnew"]');
  ok(await says() === T.hannesSays.unknownBase && await shelf('pad') === 'rold', 'a tap on it: Hannes says he doesn\'t know its base; the pad keeps its robot');
  ok((await otherCodes('RA-S06')).length === 0 && consoleErrors(page).length === 0, `the limits and the unknown robot cause no other error codes or console errors (${await otherCodes('RA-S06')} ${consoleErrors(page).slice(0, 2)})`);
  await page.context().close();

  // 21b. the shelf on an iPad held sideways (B-058): five robots and "Nýtt" stand in two whole rows, the second row's
  //      line of light inside the shelf (it used to be cut off at these sizes); Ruslið and Henda have icons of their own
  for (const [width, height] of [[1080, 810], [1180, 820]]) {
    page = await newPage(browser, { width, height, date: QUIET_DAY });
    const five = freshState();
    five.robots = Array.from({ length: 5 }, (_, i) => ({ ...starterRobotData(), id: `r${i + 10}`, name: `B${i}` }));
    await seed(page, url, { [KEY]: JSON.stringify(five) });
    await start(page);
    await page.click('#garageOpen');
    const cut = await page.evaluate(() => {
      const body = document.querySelector('#garage .gr-body').getBoundingClientRect();
      return Math.round(Math.max(...[...document.querySelectorAll('#garage .gr-card')].map(c => c.getBoundingClientRect().bottom)) + 8 - body.bottom);
    });
    ok(cut <= 0, `${width}×${height}: the shelf shows two whole rows (${cut > 0 ? `cut by ${cut} px` : 'nothing cut'})`);
    ok(await page.locator('#garageBin svg').innerHTML() !== await page.locator('#garage [data-act="remove"] svg').innerHTML(), `${width}×${height}: Ruslið and Henda look different`);
    await page.context().close();
  }

  // 22. B-026: making materials ready (a compile) and capturing a room's environment (as building a place does) go one at
  //     a time (src/gfx/line.js). three.js still needs that: a capture in the middle of a compile breaks its next steps.
  //     B-033: a room's capture keeps its shadow whole. B-037: the warmed-up picture pipeline still draws its AO first
  page = await newPage(browser, { date: QUIET_DAY });
  await page.goto(url);
  await waitReady(page);
  const without = await compileWhileRoomIsCaptured(page, false), inLine = await compileWhileRoomIsCaptured(page, true);
  ok(inLine === 0, `a compile and a room's capture, one after the other, make every pipeline (${inLine} failed)`);
  ok(without > 0, `three.js still needs that rule: a capture in the middle of a compile breaks it (${without} pipelines failed; 0 = fixed upstream, see src/gfx/line.js)`);
  const floors = await roomCaptureShadow(page);
  ok(Math.abs(floors.game - floors.plain) <= 2 + floors.plain * 0.1,
    `a room's capture keeps the walls' shadow whole, though the first drawing left out what wasn't ready (floor ${floors.game.toFixed(1)}, captured in one go ${floors.plain.toFixed(1)}; B-033)`);
  const ao = await resizeAfterWarmUp(page);
  ok(ao.aoBefore === 2 && ao.errors.length === 0, `the picture pipeline, warmed up, draws its ambient occlusion every frame (${ao.aoBefore} of 2), and after a resize and a lower tier with something unlit in front the graphics chip takes every frame (B-037: ${ao.errors.slice(0, 1)})`);
  await page.context().close();

  // 23. phone mode, upright and sideways (src/ui/phone.css): on every screen each button is whole on the screen, at
  //     least 72 px and clear of the others, and no text is under 16 px; a part is added by tap-tap, the hall drives;
  //     the planets show only the chosen one until it is tapped (B-049)
  for (const [width, height] of [[390, 844], [844, 390]]) {
    const size = `${width}×${height}`;
    page = await newPage(browser, { width, height, touch: true, date: QUIET_DAY });
    await seed(page, url, {});
    /** Check the layout on the screen now (`where`: which screen it is). */
    const looks = async where => {
      // first let the buttons finish arriving (Prófa rises in): only the endless animations may still run
      await page.waitForFunction(() => document.getAnimations().every(a => a.playState !== 'running' || a.effect.getComputedTiming().iterations === Infinity), null, { timeout: 5000 }).catch(() => {});
      const p = await layoutProblems(page);
      ok(p.length === 0, `${size} ${where}: buttons whole, ≥ 72 px (the grown-up menu's ≥ 44), not overlapping; text ≥ 16 px${p.length ? ` (${p.slice(0, 4).join('; ')})` : ''}`);
    };
    await looks('title');
    await start(page);
    await page.waitForTimeout(800);
    await looks('workshop');
    // Hannes's name shows under the calm orb on a phone: a tap on it unfolds it (and it stays), another folds it (B-045)
    await page.click('#hannesOrb');
    await page.click('#hannesName');
    await page.mouse.click(width / 2, height / 2);
    ok(await page.locator('#hannes.open #hannesName').isVisible(), `${size}: a tap on calm Hannes's name unfolds it, and it stays`);
    await page.click('#hannesName');
    await page.click('#hannesOrb');
    ok(await page.locator('#hannesName').isHidden(), `${size}: folded and Hannes awake, the name goes`);
    await page.click('#paintOpen');
    await page.click('#paint [data-tab="metal"]');
    await looks('paint panel');
    await page.click('#paint .p-page.on .p-sw >> nth=1');
    await page.click('#paintOpen');
    await openBuild(page);
    await looks('build tray');
    // tap-tap: find the rings by carrying a claw over the robot, let it go far from them (it floats back), then tap the
    // tile and a ring (the ring sits FLOAT = 60 px over where the finger snapped it)
    const rings = await sweepSockets(page, 'claw');
    await page.mouse.move(width - 40, 40, { steps: 5 });
    await page.mouse.up();
    const parts = Number(await page.locator('#build').getAttribute('data-parts'));
    await page.click('#build [data-part="claw"]');
    const [rx, ry] = [...rings.values()][0] ?? [0, 0];
    await page.mouse.click(rx, ry - 60);
    await page.waitForTimeout(300);
    ok(rings.size > 0 && Number(await page.locator('#build').getAttribute('data-parts')) === parts + 1, `${size}: a part is added by tap-tap (rings found: ${[...rings.keys()]})`);
    await page.click('#buildOpen');
    await page.click('#wireOpen');
    await page.waitForTimeout(1200);
    await looks('wiring');
    await page.click('#wireOpen');
    await page.click('#garageOpen');
    await page.waitForTimeout(800);
    await looks('garage');
    await page.click('#garage [data-act="share"]');
    await looks('garage share code');
    await page.click('#garageOpen');
    await page.click('#test');
    await settled(page, 'hall');
    await looks('test hall');
    /** The planets on the screen now ('*' marks the chosen one). */
    const planetsSeen = () => page.evaluate(() => [...document.querySelectorAll('#gravity .planet')].filter(b => b.checkVisibility())
      .map(b => b.dataset.planet + (b.getAttribute('aria-pressed') === 'true' ? '*' : '')).join(' '));
    const folded = await planetsSeen();
    await page.click('#toolbox');
    const unfolded = await planetsSeen();
    await looks('test hall, the tray open');
    await page.click('#gravity [data-planet=moon]');
    const moon = await planetsSeen();
    await page.click('#toolbox');
    await page.click('#gravity [data-planet=earth]');
    ok(folded === '' && unfolded === 'earth* moon mars' && moon === '' && await page.locator('#gravity [data-planet=earth][aria-pressed=true]').count() === 1,
      `${size}: the worlds are in the tray: ${JSON.stringify(folded)} folded, then ${unfolded} open; a pick folds it (${moon || 'folded'})`);
    /** How far apart the plug rings are on the screen (px): they follow the robot, so a nearer camera spreads them apart. */
    const spread = () => page.evaluate(() => {
      const at = [...document.querySelectorAll('#drive .plug:not([hidden])')].map(el => el.getBoundingClientRect()).map(r => [r.x + r.width / 2, r.y + r.height / 2]);
      return Math.max(0, ...at.flatMap(a => at.map(b => Math.hypot(a[0] - b[0], a[1] - b[1]))));
    });
    if (height > width) {
      // B-035: a two-finger pinch zooms (real touch input; on the floor above the robot, clear of its plug rings)
      await page.waitForTimeout(1000);
      const before = await spread();
      await pinch(createFingers(await page.context().newCDPSession(page)), width / 2, height * 0.15, 60, 260);
      await page.waitForTimeout(1500);
      const after = await spread();
      ok(before > 0 && after > before * 1.3, `${size}: a pinch zooms in the hall (plug rings ${Math.round(before)} → ${Math.round(after)} px apart)`);
    }
    // the magnifier (D-069): zooming with one finger. The camera is near the robot here, so the button shows "further
    // away": a tap glides the camera out and the button turns to "nearer"; the next tap glides back in
    /** Which way the magnifier shows ('in' or 'out') and how far apart the plug rings are now. */
    const zoomed = async () => [await page.locator('#zoom').getAttribute('data-goes'), Math.round(await spread())];
    const near = await zoomed();
    await tool(page, '#zoom');                    // (the magnifier is in the tray in the hall)
    await page.waitForTimeout(1200);
    const far = await zoomed();
    await tool(page, '#zoom');
    await page.waitForTimeout(1200);
    const back = await zoomed();
    ok(near[0] === 'out' && far[0] === 'in' && far[1] > 0 && far[1] < near[1] * 0.8, `${size}: a tap on the magnifier backs away and its picture turns (${near} → ${far})`);
    ok(back[0] === 'out' && back[1] > far[1] * 1.3, `${size}: the next tap goes near again (${far} → ${back})`);
    await hold(page, 'up', 1200);
    ok(await squares(page) >= 2, `${size}: the robot drives in the hall (${await squares(page)} squares)`);
    await page.click('#back');
    await settled(page, 'shop');
    await page.click('#ringOpen');
    await settled(page, 'ring');
    await looks('ring');
    await page.click('#ringBack');
    await settled(page, 'shop');
    await holdGear(page, { answer: false });
    await looks('grown-up gate');
    await answerGate(page);
    for (const name of ['report', 'settings', 'backup', 'device', 'about']) { await tab(page, name); await looks(`grown-up menu: ${name}`); }
    ok((await codes(page)).length === 0 && consoleErrors(page).length === 0, `${size}: no error codes or console errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);
    await page.context().close();
  }

  // 23b. the servo picker (D-062): a robot with a wrist (a second servo on the arm's end, the claw on its disk) gets a
  //      picker by the arm buttons on the iPad and on phones, servo 1 chosen; a tap picks servo 2, the arm buttons
  //      move it, Hannes's tip about the picker comes after the first arm move; everything fits on a phone
  const wrist = starterRobotData();
  wrist.parts.splice(5, 1, { n: 6, part: 'servo-disk', on: [5, 'end'], turn: 0 }, { n: 7, part: 'claw', on: [6, 'disk'], turn: 0 });
  wrist.wires.push({ from: 3, to: 7 });
  for (const [width, height] of [[1180, 820], [390, 844], [844, 390]]) {
    const size = `${width}×${height}`;
    page = await newPage(browser, { width, height, touch: width < 1000, date: QUIET_DAY });
    await seed(page, url, { [KEY]: JSON.stringify({ ...freshState(), robots: [{ ...wrist, id: 'r000', name: 'Prufa' }] }) });
    await start(page);
    await page.waitForTimeout(800);
    await page.click('#test');
    await settled(page, 'hall');
    const chosen = () => page.locator('#servos [aria-pressed=true]').getAttribute('data-servo');
    ok(await page.locator('#servos .servo').count() === 2 && await chosen() === '0', `${size}: two servos, a picker with 1 and 2, servo 1 chosen`);
    ok(await page.locator('#drive [data-hold=boost]').isHidden() && await page.locator('#drive [data-hold=horn]').isHidden(), `${size}: a robot without a booster or a horn has no boost or horn button`);
    await hold(page, 'armDown', 500);
    ok(await page.locator('#hannesText').textContent() === T.hannesSays.servoTip, `${size}: after moving the arm Hannes says how to pick a servo`);
    await page.click(width < 1000 ? '#servos .servo:visible' : '#servos [data-servo="1"]');     // (a phone shows only the chosen servo, a chip: a tap goes on to the next)
    ok(await chosen() === '1', `${size}: a tap picks servo 2`);
    await hold(page, 'armDown', 500);
    await hold(page, 'armUp', 500);
    if (width < 1000) {
      const p = await layoutProblems(page);
      ok(p.length === 0, `${size} the hall with the picker: buttons whole, ≥ 72 px, not overlapping${p.length ? ` (${p.slice(0, 4).join('; ')})` : ''}`);
    }
    ok((await codes(page)).length === 0 && consoleErrors(page).length === 0, `${size}: no error codes or console errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);
    await page.context().close();
  }

  // 23c. the boost button (the gift part Loftþota): a robot with a booster gets a boost button on the iPad and on
  //      phones; held, the boosters push the parked robot off (the squares meter counts) and the tank on the button
  //      empties; let go, it fills up again; everything fits on a phone
  for (const [width, height] of [[1180, 820], [390, 844], [844, 390]]) {
    const size = `${width}×${height}`;
    page = await newPage(browser, { width, height, touch: width < 1000, date: QUIET_DAY });
    await seed(page, url, { [KEY]: JSON.stringify({ ...freshState(), robots: [{ ...BUILDS.boosterCar(), id: 'r000', name: 'Prufa' }] }) });
    await start(page);
    await page.waitForTimeout(800);
    await page.click('#test');
    await settled(page, 'hall');
    const air = () => page.locator('#drive [data-hold=boost]').getAttribute('data-air').then(Number);
    ok(await page.locator('#drive [data-hold=boost]').isVisible() && await air() === 1, `${size}: a robot with a booster has a boost button, its tank full`);
    await holdDrive(page, 'boost', 1200);
    const empty = await air();
    await page.waitForTimeout(600);
    ok(empty <= 0.2 && await squares(page) >= 2, `${size}: held, the boost pushes the robot off (${await squares(page)} squares) and empties the tank (${empty})`);
    const full = await page.waitForFunction(() => document.querySelector('#drive [data-hold=boost]').dataset.air === '1', null, { timeout: 10000 }).then(() => true, () => false);
    ok(full, `${size}: let go, the tank fills up again (${await air()})`);
    if (width < 1000) {
      const p = await layoutProblems(page);
      ok(p.length === 0, `${size} the hall with the boost button: buttons whole, ≥ 72 px, not overlapping${p.length ? ` (${p.slice(0, 4).join('; ')})` : ''}`);
    }
    ok((await codes(page)).length === 0 && consoleErrors(page).length === 0, `${size}: boosting causes no error codes or console errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);
    await page.context().close();
  }

  // 23d. the horn button (the part Flauta): a robot with a horn gets it, and a press honks once – felt too (with
  //      Titringur on, a phone buzzes the honk's pattern; navigator.vibrate is listened to here)
  page = await newPage(browser, { date: QUIET_DAY });
  await page.addInitScript(() => { window.buzzes = []; navigator.vibrate = pattern => { window.buzzes.push(pattern.join()); return true; }; });
  const buzzing = freshState();
  buzzing.settings.vibration = 2;
  await seed(page, url, { [KEY]: JSON.stringify({ ...buzzing, robots: [{ ...BUILDS.showCar(), id: 'r000', name: 'Prufa' }] }) });
  await start(page);
  await page.waitForTimeout(800);
  await page.click('#test');
  await settled(page, 'hall');
  ok(await page.locator('#drive [data-hold=horn]').isVisible(), 'a robot with a horn has a horn button');
  await page.evaluate(() => { window.buzzes = []; });
  await holdDrive(page, 'horn', 300);
  await page.waitForTimeout(300);
  const honks = await page.evaluate(() => window.buzzes.filter(b => b === '25,30,60').length);
  ok(honks === 1, `a press on the horn button honks once (${honks}×)`);
  // a tap shorter than one physics step (down and up in the same instant, as on a slow frame) still honks: the press is
  // counted when the finger goes down (a made-up finger: the page can't capture it, so capturing is turned off)
  await page.evaluate(() => {
    const horn = document.querySelector("#drive [data-hold=horn]");
    horn.setPointerCapture = () => {};
    for (const type of ['pointerdown', 'pointerup']) horn.dispatchEvent(new PointerEvent(type, { pointerId: 77, bubbles: true }));
  });
  await page.waitForTimeout(300);
  const quick = await page.evaluate(() => window.buzzes.filter(b => b === '25,30,60').length);
  ok(quick === 2, `a tap too quick for one physics step honks too (${quick} honks in all)`);
  ok((await codes(page)).length === 0 && consoleErrors(page).length === 0, `honking causes no error codes or console errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);
  await page.context().close();

  // 23e. the throw button (the Kastari, chapter 6's part – here on a robot from the save, as a share code brings it):
  //      the robot starts with a ball in its cup; on the iPad and on phones the gold throw button shows and fits; a
  //      quick tap throws, and the first throw from the start pad lands in the ring ahead – it lights, and Hannes cheers
  for (const [width, height] of [[1180, 820], [390, 844], [844, 390]]) {
    const size = `${width}×${height}`;
    page = await newPage(browser, { width, height, touch: width < 1000, date: QUIET_DAY });
    await seed(page, url, { [KEY]: JSON.stringify({ ...freshState(), robots: [{ ...BUILDS.throwerCar(), id: 'r000', name: 'Prufa' }] }) });
    await start(page);
    await page.waitForTimeout(800);
    await page.click('#test');
    await settled(page, 'hall');
    ok(await page.locator('#drive [data-hold=throw]').isVisible(), `${size}: a robot with a Kastari has a throw button`);
    if (width < 1000) {
      const p = await layoutProblems(page);
      ok(p.length === 0, `${size} the hall with the throw button: buttons whole, ≥ 72 px, not overlapping${p.length ? ` (${p.slice(0, 4).join('; ')})` : ''}`);
    }
    await holdDrive(page, 'throw', 60);
    const cheered = await page.waitForFunction(t => document.getElementById('hannesText').textContent === t, T.hannesSays.throwRing, { timeout: 8000 }).then(() => true, () => false);
    ok(cheered, `${size}: a quick tap throws, and the ball lands in the ring ahead of the pad: Hannes cheers (${await page.locator('#hannesText').textContent()})`);
    ok((await codes(page)).length === 0 && consoleErrors(page).length === 0, `${size}: throwing causes no error codes or console errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);
    await page.context().close();
  }

  // 23f. the measuring kit with all seven tools (every lesson done) on a phone: the hall folds the seven into its tray (they
  //      would cover the robot): closed, no tool button shows and nothing overlaps; a tap on the toolbox opens them all –
  //      whole, 72 px, overlapping nothing; picking the stopwatch folds them away again and the stopwatch is out (the
  //      toolbox glows gold); put away the same way
  for (const [width, height] of [[390, 844], [844, 390], [667, 375]]) {
    const size = `${width}×${height}`, kitState = freshState();
    for (const id of LESSONS.keys()) kitState.learning.lessons[id] = { t: 1, d: '2026-12-05' };
    page = await newPage(browser, { width, height, touch: true, date: QUIET_DAY });
    await seed(page, url, { [KEY]: JSON.stringify(kitState) });
    await start(page);
    await page.waitForTimeout(800);
    await page.click('#test');
    await settled(page, 'hall');
    const shown = () => page.locator('#measure [data-tool]:visible').count();
    const gold = () => page.locator('#toolbox').evaluate(el => getComputedStyle(el).color === 'rgb(255, 194, 71)');
    const p = await layoutProblems(page);
    ok(await shown() === 0 && await page.locator('#toolbox').isVisible() && p.length === 0,
      `${size} the hall with the measuring kit: one toolbox button, no tool buttons over the robot, buttons whole, ≥ 60 px, not overlapping${p.length ? ` (${p.slice(0, 4).join('; ')})` : ''}`);
    await page.click('#toolbox');
    const open = await layoutProblems(page);
    ok(await shown() === 7 && open.length === 0, `${size} a tap on the toolbox opens all seven tools, whole, ≥ 60 px, not overlapping${open.length ? ` (${open.slice(0, 4).join('; ')})` : ''}`);
    await page.screenshot({ path: 'tools/out/hud-polish/toolbox-open.png' });
    await page.click('#measure [data-tool=clock]');
    await page.waitForTimeout(600);
    ok(await shown() === 0 && await page.locator('#measure [data-tool=clock]').getAttribute('aria-pressed') === 'true' && await gold(),
      `${size} picking the stopwatch folds the tools away and puts it out (the toolbox glows)`);
    await page.click('#toolbox');
    await page.click('#measure [data-tool=clock]');
    await page.waitForTimeout(400);
    ok(await page.locator('#measure [data-tool=clock]').getAttribute('aria-pressed') === 'false' && await shown() === 0, `${size} the same way it is put away again`);
    await page.context().close();
  }

  // 23g. the hall's buttons on every screen size (B-076): a robot with a throwing arm (on the sideways
  //      phone too, where the tilt and throw buttons side by side first covered the planets: B-078, B-085), every lesson done (all
  //      seven kit buttons, the Brautasmiðja and garden buttons) and the tilt table put out (its big tilt button beside
  //      the throw button): every button whole, 72 px or more and not on top of another – on the short iPads (1024 × 768,
  //      1180 × 820) the start-again button used to cover the tilt button's top
  for (const [width, height] of [[1024, 768], [1180, 820], [1366, 1024], [390, 844], [844, 390]]) {
    const size = `${width}×${height}`, kitState = freshState();
    for (const id of LESSONS.keys()) kitState.learning.lessons[id] = { t: 1, d: '2026-12-05' };
    page = await newPage(browser, { width, height, touch: true, date: QUIET_DAY });
    await seed(page, url, { [KEY]: JSON.stringify({ ...kitState, robots: [{ ...BUILDS.throwerCar(), id: 'r000', name: 'Prufa' }] }) });
    await start(page);
    await page.waitForTimeout(800);
    await page.click('#test');
    await settled(page, 'hall');
    /** What is wrong with the layout now (Hannes's orb and his name touch on an iPad: that is how he is drawn). */
    const wrong = async () => (await layoutProblems(page)).filter(p => !p.startsWith('#hannesOrb overlaps #hannesName'));
    let p = await wrong();
    ok(p.length === 0, `${size} the hall with the kit, Brautasmiðja, the garden and the throw button: whole, ≥ 72 px, not overlapping${p.length ? ` (${p.slice(0, 4).join('; ')})` : ''}`);
    if (await page.locator('#toolbox').isVisible()) await page.click('#toolbox');   // (the kit is in the toolbox, on an iPad and on a phone)
    await page.click('#measure [data-tool=table]');
    await page.waitForTimeout(1200);
    p = await wrong();
    ok(await page.locator('#drive [data-hold=tilt]').isVisible() && await page.locator('#drive [data-hold=throw]').isVisible() && p.length === 0,
      `${size} the tilt table out: the tilt and throw buttons show, and nothing overlaps – not start again either${p.length ? ` (${p.slice(0, 4).join('; ')})` : ''}`);
    await page.screenshot({ path: `tools/out/hud-polish/hall-${size}.png` });
    ok((await codes(page)).length === 0 && consoleErrors(page).length === 0, `${size}: no error codes or console errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);
    await page.context().close();
  }

  // 23g2. the hall's buttons stay along the edges, so he sees his robot first (the owner on his iPad 9: "so busy, buttons
  //       everywhere"): on every iPad shape no button or meter stands in the middle third of the screen and none lies on
  //       another (a phone's screen is too small for that: its buttons are checked in 23f and 23g) – with the starter robot; with a Kastari and the tilt table out; and with an
  //       arm, claw, booster, horn, Kastari and pen all at once. On an iPad the less-used buttons are folded into the
  //       toolbox: a tap opens them, picking one (or a tap elsewhere) folds them, and each one works through it
  {
    const lookAlike = BUILDS.showCar(), everything = {
      ...lookAlike, id: 'r000', name: 'Prufa',
      parts: [...lookAlike.parts.filter(p => p.part !== 'flag' && p.part !== 'eye-screen'),
        { n: 12, part: 'booster', on: [1, 'top-back-right'], turn: 0 }, { n: 13, part: 'thrower', on: [2, 'top'], turn: 0 }, { n: 14, part: 'pen-arm', on: [1, 'front'], turn: 0 }],
    };
    const robots = { starter: [], 'kastari and table': [{ ...BUILDS.throwerCar(), id: 'r000', name: 'Prufa' }], 'everything': [everything] };
    for (const [width, height] of [[1180, 820], [1080, 810], [820, 1180]]) {
      const size = `${width}×${height}`;
      for (const [what, list] of Object.entries(robots)) {
        const kitState = freshState();
        for (const id of LESSONS.keys()) kitState.learning.lessons[id] = { t: 1, d: '2026-12-05' };
        page = await newPage(browser, { width, height, touch: true, date: QUIET_DAY });
        await seed(page, url, { [KEY]: JSON.stringify({ ...kitState, ...(list.length && { robots: list }) }) });
        await start(page);
        await page.waitForTimeout(800);
        await page.click('#test');
        await settled(page, 'hall');
        await page.waitForTimeout(600);
        let problems = await hudProblems(page);
        if (what === 'everything') {
          const out = await page.evaluate(() => ['boost', 'horn', 'throw'].filter(k => document.querySelector(`#drive [data-hold=${k}]:not([hidden])`)).join(' ') + (document.querySelector('#pen:not([hidden])') ? ' pen' : ''));
          ok(out === 'boost horn throw pen', `${size}: the robot with everything has its boost, horn, throw and pen buttons (${out})`);
        }
        ok(problems.length === 0, `${size} ${what}: nothing in the middle third of the screen, nothing on top of anything${problems.length ? ` (${problems.slice(0, 4).join('; ')})` : ''}`);
        await page.click('#toolbox');
        const open = await page.evaluate(() => ['#arrangeOpen', '#garden', '#tidy', '#dance'].every(sel => document.querySelector(sel).checkVisibility()) && document.getElementById('drive').classList.contains('tools'));
        problems = await hudProblems(page);
        ok(open && problems.length === 0, `${size} ${what}: the toolbox opens Brautasmiðja, the garden, tidy and dance along the edge, still clear of the middle and of each other${problems.length ? ` (${problems.slice(0, 4).join('; ')})` : ''}`);
        await page.screenshot({ path: `tools/out/hall-hud/${size}-${what.replaceAll(' ', '-')}-open.png` });
        await page.click('#garden');
        ok(await page.locator('#gardenCard:not([hidden])').count() === 1 && !await page.locator('#drive').evaluate(el => el.classList.contains('tools')) && await page.locator('#toolbox').evaluate(el => getComputedStyle(el).color === 'rgb(255, 194, 71)'),
          `${size} ${what}: picking the garden opens its card and folds the toolbox, which glows gold while the card is open`);
        await page.click('#gardenCard .gd-close');
        await page.click('#toolbox');
        await page.mouse.click(10, height / 2);                   // (the bare floor at the left edge)
        ok(!await page.locator('#drive').evaluate(el => el.classList.contains('tools')), `${size} ${what}: a tap anywhere else folds the toolbox`);
        await page.screenshot({ path: `tools/out/hall-hud/${size}-${what.replaceAll(' ', '-')}.png` });
        if (what === 'kastari and table') {
          await tool(page, '#measure [data-tool=table]');
          await page.waitForTimeout(800);
          problems = await hudProblems(page);
          ok(await page.locator('#drive [data-hold=tilt]').isVisible() && problems.length === 0, `${size}: with the tilt table out too, the tilt and throw buttons show and the middle stays free${problems.length ? ` (${problems.slice(0, 4).join('; ')})` : ''}`);
          await page.screenshot({ path: `tools/out/hall-hud/${size}-table.png` });
        }
        ok((await codes(page)).length === 0 && consoleErrors(page).length === 0, `${size} ${what}: no error codes or console errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);
        await page.context().close();
      }
    }
  }

  // 23p. the hall on a phone, the robot first (the owner on his phone: "more buttons than screen and robot"): on every phone
  //       shape and with every kind of robot – the starter, two arms and a claw, plain wheels, and one with everything
  //       (booster, horn, Kastari, pen) – nothing lies on anything, the arrows are 72 px and the rest 60 or more, the
  //       buttons cover under 30 % of the screen and under 10 % of the robot's place; the dance, programs, horn, worlds,
  //       garden, Brautasmiðja, tidy, magnifier and the measuring tools are all in ONE tray ("more"): opened, every one
  //       is whole and in sight with nothing on anything (what the sheet covers rests); the speed switch is one button
  //       (a tap swaps snail and hare) and two arms have one chip that goes on to the next arm; each tray button works
  {
    const wrist = { ...BUILDS.wristArm(), id: 'r000', name: 'Prufa' };
    const lookAlike = BUILDS.showCar();
    const everything = { ...lookAlike, id: 'r000', name: 'Prufa',
      parts: [...lookAlike.parts.filter(p => p.part !== 'flag' && p.part !== 'eye-screen'),
        { n: 12, part: 'booster', on: [1, 'top-back-right'], turn: 0 }, { n: 13, part: 'thrower', on: [2, 'top'], turn: 0 }, { n: 14, part: 'pen-arm', on: [1, 'front'], turn: 0 }] };
    const robots = { starter: null, 'two arms and a claw': wrist, 'plain wheels': { ...BUILDS.plateCar(), id: 'r000', name: 'Prufa' }, everything };
    for (const [width, height] of [[390, 844], [844, 390], [667, 375], [375, 667]]) {
      const size = `${width}×${height}`;
      for (const [what, robot] of Object.entries(robots)) {
        const kitState = freshState();
        for (const id of LESSONS.keys()) kitState.learning.lessons[id] = { t: 1, d: '2026-12-05' };
        kitState.lab.shelf = sampleShelf(3);
        kitState.settings.vibration = 2;
        page = await newPage(browser, { width, height, touch: true, date: QUIET_DAY });
        await page.addInitScript(() => { window.buzzes = []; navigator.vibrate = pattern => { window.buzzes.push(pattern.join()); return true; }; });   // (the honk is felt: listen for it)
        await seed(page, url, { [KEY]: JSON.stringify({ ...kitState, ...(robot && { robots: [robot] }) }) });
        await start(page);
        await page.waitForTimeout(800);
        await page.click('#test');
        await settled(page, 'hall');
        await page.waitForTimeout(1500);
        let problems = await phoneHudProblems(page);
        ok(problems.length === 0, `${size} ${what}: nothing on anything, arrows ≥ 72 px, the rest ≥ 60, < 30 % of the screen, < 10 % of the robot${problems.length ? ` (${problems.slice(0, 4).join('; ')})` : ''}`);
        ok(await page.locator('#drive .pace:visible').count() === 1, `${size} ${what}: the speed switch is one button`);
        await page.click('#toolbox');
        const inTray = await page.evaluate(() => ['#dance', '#garden', '#arrangeOpen', '#tidy', '#zoom', '#programs', '[data-planet=earth]', '[data-planet=moon]', '[data-planet=mars]', '[data-hold=horn]',
          ...['tape', 'clock', 'table', 'drop', 'scale', 'jump', 'hill'].map(k => `[data-tool=${k}]`)].filter(sel => {
          const el = document.querySelector(sel);
          return el && el.checkVisibility() && el.getBoundingClientRect().width >= 59.5;
        }).length);
        problems = await phoneHudProblems(page, { open: true });
        const horn = await page.locator('#drive [data-hold=horn]:not([hidden])').count();
        ok(inTray === 16 + horn && problems.length === 0, `${size} ${what}: the open tray shows its ${inTray} buttons, whole and clear of everything${problems.length ? ` (${problems.slice(0, 4).join('; ')})` : ''}`);
        await page.screenshot({ path: `tools/out/phone-hud/${size}-${what.replaceAll(' ', '-')}-open.png` });
        await page.click('#toolbox');
        await page.screenshot({ path: `tools/out/phone-hud/${size}-${what.replaceAll(' ', '-')}.png` });
        if (what === 'two arms and a claw') {
          const chip = () => page.locator('#drive .servo:visible').allTextContents();
          const first = await chip();
          await page.click('#drive .servo:visible');
          await page.waitForTimeout(200);
          const second = await chip();
          await page.click('#drive .servo:visible');
          await page.waitForTimeout(200);
          ok(first.join() === '1' && second.join() === '2' && (await chip()).join() === '1', `${size}: the two arms have one chip that goes on to the next arm (${first} → ${second} → ${await chip()})`);
        }
        if (what === 'everything') {
          const paceNow = () => page.locator('#drive .pace[aria-pressed=true]').getAttribute('data-pace');
          const hare = await paceNow();
          await page.click('#drive .pace:visible');
          const snail = await paceNow();
          await page.click('#drive .pace:visible');
          ok(hare === 'fast' && snail === 'slow' && await paceNow() === 'fast', `${size}: a tap on the speed switch swaps hare and snail (${hare} → ${snail} → ${await paceNow()})`);
          await page.evaluate(() => { window.buzzes = []; });
          await page.click('#toolbox');
          await holdDrive(page, 'horn', 200);
          await page.waitForTimeout(300);
          ok(await page.evaluate(() => window.buzzes.filter(b => b === '25,30,60').length) >= 1, `${size}: the horn in the tray honks`);
          await tool(page, '[data-planet=moon]');
          ok(await page.locator('#gravity [data-planet=moon][aria-pressed=true]').count() === 1 && !await page.locator('#drive').evaluate(el => el.classList.contains('tools')), `${size}: a world picked in the tray: the Moon, and the tray folds`);
          await tool(page, '#garden');
          ok(await page.locator('#gardenCard:not([hidden])').count() === 1, `${size}: the garden opens from the tray`);
          await page.click('#gardenCard .gd-close');
          await tool(page, '#dance');
          ok(await page.locator('#drive.dancing').count() === 1 && await page.locator('#dance').isVisible() && (await phoneHudProblems(page, { open: true })).length === 0, `${size}: dancing: the dance button – now "stop" – stands where "more" was, clear of everything`);
          await page.click('#dance');
          ok(await page.locator('#drive.dancing').count() === 0 && await page.locator('#toolbox').isVisible(), `${size}: "stop" ends the dance and "more" is back`);
        }
        ok((await codes(page)).length === 0 && consoleErrors(page).length === 0, `${size} ${what}: no error codes or console errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);
        await page.context().close();
      }
    }
  }

  // 23q. a lesson step about the worlds on a phone (Vogin, c7-scale: "pick the Moon"): the tray opens by itself so the worlds
  //      are in sight and Hannes can point at the Moon; a pick moves on to Mars, and the tray is open for that step too
  {
    const jobState = freshState();
    for (const id of LESSONS.keys()) if (id !== 'c7-scale') jobState.learning.lessons[id] = { t: 1, d: '2026-12-05' };
    page = await newPage(browser, { width: 390, height: 844, touch: true, date: QUIET_DAY });
    await seed(page, url, { [KEY]: JSON.stringify(jobState) });
    await start(page);
    await page.waitForTimeout(800);
    await page.click('#courseOpen');
    await page.click('#course [data-lesson="c7-scale"]');
    await page.click('#lessonGo');
    await page.locator('#lessonGuess:not([hidden])').waitFor({ timeout: 30000 }).catch(() => {});
    await page.click('#lessonGuess [data-choice] >> nth=0');            // (the guess card first; then the lesson goes to the hall by itself)
    await settled(page, 'hall');
    const said = key => page.waitForFunction(text => document.querySelector('#hannesText')?.textContent === text, T.lessons['c7-scale'].steps[key], { timeout: 60000 }).then(() => true, () => false);
    ok(await said('moon'), 'c7-scale on a phone: Hannes asks for the Moon');
    await page.waitForTimeout(1200);
    const moon = await page.locator('#drive [data-planet=moon]').isVisible(), tray = await page.locator('#drive.tools').count();
    ok(moon && tray === 1 && (await phoneHudProblems(page, { open: true })).length === 0, `c7-scale on a phone: the tray opened by itself, the Moon is in sight and nothing lies on anything (moon ${moon}, tray ${tray})`);
    await page.click('#drive [data-planet=moon]');
    ok(await said('mars'), 'c7-scale on a phone: the Moon picked, Hannes asks for Mars');
    await page.waitForTimeout(1200);
    ok(await page.locator('#drive [data-planet=mars]').isVisible(), 'c7-scale on a phone: the tray is open for Mars too');
    ok((await codes(page)).length === 0 && consoleErrors(page).length === 0, `c7-scale on a phone: no error codes or console errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);
    await page.context().close();
  }

  // 23g3. the workshop's top row (the owner: "the Námskort button sits on top of today's wish", B-089): the gear, the magnifier,
  //        Ósk and Námskort stand in a line, none on another, all inside the screen, each at least 72 px, and Hannes's message
  //        ends before the first of them – on every iPad shape and both phones
  {
    for (const [width, height] of [[1180, 820], [1080, 810], [1024, 768], [820, 1180], [390, 844], [844, 390]]) {
      const size = `${width}×${height}`;
      page = await newPage(browser, { width, height, touch: true, date: QUIET_DAY });
      await seed(page, url, { [KEY]: JSON.stringify(freshState()) });
      await start(page);
      await page.waitForSelector('#wish:not([hidden])', { timeout: 15000 }).catch(() => {});
      await page.waitForSelector('#hannes .h-chip', { state: 'visible', timeout: 8000 }).catch(() => {});
      await page.waitForTimeout(600);
      const boxes = await page.evaluate(() => Object.fromEntries(['gear', 'zoom', 'wish', 'courseOpen', 'test'].map(id => {
        const el = document.getElementById(id), r = el?.getBoundingClientRect();
        return [id, el && r.width > 0 && getComputedStyle(el).display !== 'none' ? { x: r.left, y: r.top, w: r.width, h: r.height } : null];
      })));
      const chip = await page.evaluate(() => { const el = document.querySelector('#hannes .h-chip'), r = el?.getBoundingClientRect(); return el && getComputedStyle(el).opacity !== '0' ? { x: r.left, y: r.top, w: r.width, h: r.height } : null; });
      const row = ['gear', 'zoom', 'wish', 'courseOpen'], missing = row.filter(id => !boxes[id]);
      const meet = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
      const touching = row.flatMap((a, i) => row.slice(i + 1).filter(b => boxes[a] && boxes[b] && meet(boxes[a], boxes[b])).map(b => `${a}/${b}`));
      const out = row.filter(id => boxes[id] && (boxes[id].x < 0 || boxes[id].y < 0 || boxes[id].x + boxes[id].w > width || boxes[id].y + boxes[id].h > height));
      const small = row.filter(id => boxes[id] && Math.min(boxes[id].w, boxes[id].h) < 72);
      const chipOn = chip ? row.filter(id => boxes[id] && meet(chip, boxes[id])) : [];
      ok(!missing.length && !touching.length && !out.length && !small.length && !chipOn.length,
        `${size}: the workshop's gear, magnifier, Ósk and Námskort stand in a line – none on another, all on the screen, 72 px or more, Hannes's message clear of them (${[missing.length && `missing ${missing}`, touching.length && `touching ${touching}`, out.length && `off screen ${out}`, small.length && `small ${small}`, chipOn.length && `under the message ${chipOn}`].filter(Boolean).join('; ') || 'ok'})`);
      await page.screenshot({ path: `tools/out/top-row-${size}.png` }).catch(() => {});
      await page.context().close();
    }
  }

  // 23h. Hannes points at the thing a lesson sends him to, not at the drive button: the Crane job (c5-final) says "into the
  //      ring" – his callout line ends out in the hall, on no button and not at the up arrow, and the ring's glow is there
  {
    const jobState = freshState();
    for (const id of LESSONS.keys()) if (id !== 'c5-final') jobState.learning.lessons[id] = { t: 1, d: '2026-12-05' };
    page = await newPage(browser, { touch: true, date: QUIET_DAY });
    await seed(page, url, { [KEY]: JSON.stringify(jobState) });
    await start(page);
    await page.waitForTimeout(800);
    await page.click('#courseOpen');
    await page.click('#course [data-lesson="c5-final"]');
    await page.click('#lessonGo');
    await page.click('#test');
    await settled(page, 'hall');
    await page.waitForFunction(text => document.querySelector('#hannesText')?.textContent === text, T.lessons['c5-final'].steps.move, { timeout: 30000 }).catch(() => {});
    await page.waitForSelector('#hannesLine.on', { timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(3000);                                // (the camera settles over the way ahead)
    const dot = await page.evaluate(() => {
      const d = /** @type {SVGCircleElement} */ (document.querySelector('#hannesLine.on .h-dot'));
      if (!d) return null;
      const x = d.cx.baseVal.value, y = d.cy.baseVal.value, up = document.querySelector('[data-hold=up]').getBoundingClientRect();
      return { x: Math.round(x), y: Math.round(y), free: !document.elementsFromPoint(x, y).some(el => el.closest('button')), fromUp: Math.round(Math.hypot(x - (up.left + up.width / 2), y - (up.top + up.height / 2))) };
    });
    await page.screenshot({ path: 'tools/out/hud-polish/lesson-ring.png' });
    ok(!!dot && dot.free && dot.y > 0 && dot.y < page.viewportSize().height * 0.7 && dot.fromUp > 200, `the crane job: Hannes's line ends on the ring out in the hall, not on the up arrow (${JSON.stringify(dot)})`);
    ok((await codes(page)).length === 0 && consoleErrors(page).length === 0, `pointing at the ring: no error codes or console errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);
    await page.context().close();
  }

  // 23i. Gírval (chapter 8's prize, src/parts/gear.js): the round menu on a wheel has a gear button only once the hill is won –
  //      before, only a lesson step lends it: c8-gears (band 1) has him drive the plain car up the hill first – it stalls –
  //      then asks its guess, then opens the workshop with the
  //      menu on the wheels offering that one button; Hratt's tap shows a cog on the hub. With the hill won, free play has it: each
  //      tap gives all the wheels of the kind the next gear (saved at once), one more none again; undo takes a tap back
  {
    /** Tap the 3D view over the robot, point by point (only where nothing covers it), until the round menu is open on part n. */
    const menuOn = async n => {
      const tray = await page.locator('#build').boundingBox() ?? { x: 0, width: 0 }, size = page.viewportSize();
      for (let y = 160; y < size.height - 160; y += 24) {
        for (let x = tray.x + tray.width + 40; x < size.width - 120; x += 24) {
          if (await page.locator('#build').getAttribute('data-menu') === String(n)) return true;
          if (await page.evaluate(([px, py]) => document.elementFromPoint(px, py)?.tagName === 'CANVAS', [x, y])) await page.mouse.click(x, y);
        }
      }
      return await page.locator('#build').getAttribute('data-menu') === String(n);
    };
    const gearsSaved = () => page.evaluate(k => JSON.parse(localStorage.getItem(k) ?? 'null')?.robots[0].parts.filter(p => p.gear).map(p => `${p.n}:${p.gear}`).join(' '), KEY);
    const gearT = T.lessons['c8-gears'];
    const before = freshState();
    for (const id of ['c8-turn', 'c8-race', 'c8-mirror', 'c8-snail', 'c8-speed', 'c8-grip']) before.learning.lessons[id] = { t: 1, d: '2026-12-05' };
    before.robots = [{ ...BUILDS.plateCar(), id: 'r1', name: 'Gír' }];
    page = await newPage(browser, { date: QUIET_DAY });
    await seed(page, url, { [KEY]: JSON.stringify(before) });
    await start(page);
    await openBuild(page);
    ok(await menuOn(2) && await page.locator('#buildMenu [data-do="turn"]').isVisible() && await page.locator('#buildMenu [data-do="gear"]').isHidden(),
      'before the hill is won the round menu on a wheel has no gear button');
    await page.click('#buildOpen');
    await page.click('#courseOpen');
    await page.click('#course [data-lesson="c8-gears"]');
    await page.click('#lessonGo');
    await settled(page, 'hall');
    ok(await page.locator('#lessonGuess').isHidden(), 'Gírar opens in the hall with the car and the crates – no guess before he has seen anything');
    await holdUntil(page, 'up', '#lessonGuess:not([hidden])');
    ok(await page.locator('#lessonGuess [data-choice]').count() === 3 && await page.locator('#lessonGuess .l-pic').count() === 3,
      `Gírar: the plain car stalls on the hill, then the guess card with three pictures – a small cog, no cog, a big cog ("${gearT.ask}")`);
    await page.click('#lessonGuess [data-choice="gFast"]');
    await page.waitForFunction(() => document.body.dataset.mode === 'build', null, { timeout: 30000 }).catch(() => {});
    ok(await menuOn(2) && await page.locator('#buildMenu [data-do="gear"]').isVisible() && await page.locator('#buildMenu [data-do="turn"]').isHidden()
      && await page.locator('#buildMenu [data-do="remove"]').isHidden(), 'the lesson lends the gear button: the menu on a wheel offers that one button');
    await page.waitForTimeout(700);                                // (the buttons pop up)
    const box = await page.locator('#buildMenu [data-do="gear"]').boundingBox(), view = page.viewportSize();
    ok(box.width >= 72 && box.height >= 72 && box.x >= 0 && box.y >= 0 && box.x + box.width <= view.width && box.y + box.height <= view.height,
      `the button is big and whole on the screen (${Math.round(box.width)} px at ${Math.round(box.x)},${Math.round(box.y)})`);
    await page.click('#buildMenu [data-do="gear"]');
    await page.waitForTimeout(400);
    ok(await page.locator('#buildMenu [data-do="gear"]').getAttribute('data-gear') === 'fast', 'a tap: Hratt (the small cyan cog on the button, a cog on the hub)');
    await page.click('#buildMenu [data-do="gear"]');
    ok(await page.locator('#buildMenu [data-do="gear"]').getAttribute('data-gear') === 'strong', 'another: Sterkt (the big gold cog)');
    ok(await gearsSaved() === '', "a lesson's robot is lent: nothing of it is saved");
    await page.click('#lessonBar [data-act="stop"]');
    await page.locator('body:not([data-lesson])').waitFor({ timeout: 8000 }).catch(() => {});
    ok((await codes(page)).length === 0 && consoleErrors(page).length === 0, `the gear lesson: no error codes or console errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);
    await page.context().close();

    const won = freshState();
    won.learning.lessons['c8-hill'] = { t: 1, d: '2026-12-05' };
    won.robots = [{ ...BUILDS.plateCar(), id: 'r1', name: 'Gír' }];
    page = await newPage(browser, { date: QUIET_DAY });
    await seed(page, url, { [KEY]: JSON.stringify(won) });
    await start(page);
    await openBuild(page);
    ok(await menuOn(2) && await page.locator('#buildMenu [data-do="gear"]').isVisible() && await page.locator('#buildMenu [data-do="turn"]').isVisible(), 'with the hill won the menu on a wheel has the gear button beside the others');
    const gears = [];
    for (let i = 0; i < 3; i++) {
      await page.click('#buildMenu [data-do="gear"]');
      await page.waitForTimeout(500);
      gears.push(await page.locator('#buildMenu [data-do="gear"]').getAttribute('data-gear'));
    }
    ok(gears.join() === 'fast,strong,' && await gearsSaved() === '', `three taps: Hratt, Sterkt, none (${gears}) – and the save has no gear again`);
    await page.click('#buildMenu [data-do="gear"]');
    await page.waitForTimeout(500);
    ok(await gearsSaved() === '2:fast 3:fast', `one tap: both wheels of the pair are geared and saved (${await gearsSaved()})`);
    ok(await page.locator('#hannesText').textContent() === T.hannesSays.gearTip, `Hannes says the idea once: "${T.hannesSays.gearTip}"`);
    await page.click('#undo');
    await page.waitForTimeout(400);
    ok(await gearsSaved() === '' && await page.locator('#buildMenu [data-do="gear"]').getAttribute('data-gear') === '', 'undo takes the tap back: no gear, the button shows no cog');
    ok((await codes(page)).length === 0 && consoleErrors(page).length === 0, `free play with gears: no error codes or console errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);
    await page.context().close();
  }

  // 24. WebGPU failing while the game starts (as on an iPad 9: a GPU buffer came back smaller than asked for, so three.js
  //     threw and the start never finished): the game logs RA-G05 and tries WebGPU again one quality tier lower (for
  //     good); if that fails too, it starts on WebGL 2 and stays on it; ?webgpu forgets that and tries WebGPU again.
  //     Each time the title says why ("Prófa léttari grafík…") instead of starting over silently, and a restart on
  //     purpose is not taken for a cut-off start (no RA-A08).
  //     The failure is made here by the browser's own WebGPU handing back an empty buffer, on the first `times` loads.
  /** A fresh page whose WebGPU fails on its first `times` loads of the game; it opens the game with ?fps and waits for "Byrja". */
  const brokenGPU = async times => {
    const p = await newPage(browser, { date: QUIET_DAY });
    await p.addInitScript(n => {
      if (!globalThis.GPUBuffer || !location.pathname.endsWith('/')) return;          // the game's page only
      const loads = Number(sessionStorage.getItem('broken-gpu-loads') || 0);
      sessionStorage.setItem('broken-gpu-loads', String(loads + 1));
      if (loads < n) GPUBuffer.prototype.getMappedRange = () => new ArrayBuffer(0);
      // every text the title shows, across the game's own restarts
      setInterval(() => {
        const said = JSON.parse(sessionStorage.getItem('said') || '[]'), now = document.getElementById('status')?.textContent;
        if (now && !said.includes(now)) sessionStorage.setItem('said', JSON.stringify([...said, now]));
      }, 50);
    }, times);
    await p.goto(url + 'manifest.webmanifest');
    await p.evaluate(() => localStorage.clear());
    await p.goto(url + '?fps');
    await p.locator('#start').waitFor({ state: 'visible', timeout: 240000 });
    await p.waitForTimeout(2500);
    return p;
  };
  /**
   * What the page remembers: the WebGPU flag, the quality tier and ceiling, how often RA-G05 was logged, any other
   * codes, the start note, and whether the title said it tries lighter graphics.
   */
  const gpuState = p => p.evaluate(lighter => ({
    webgl: localStorage.getItem('robotami.webgl'), quality: localStorage.getItem('robotami.quality'),
    g05: RA.list().find(e => e.code === 'RA-G05')?.n ?? 0, others: RA.list().filter(e => e.code !== 'RA-G05').map(e => e.code),
    note: localStorage.getItem(RA.home + '.start'), lighter: JSON.parse(sessionStorage.getItem('said') || '[]').includes(lighter),
  }), T.startLighter);
  page = await brokenGPU(1);
  let gpu = await gpuState(page), line = await page.locator('#fps').textContent();
  ok(gpu.g05 === 1 && gpu.webgl === null && gpu.quality === '{"tier":"low","ceiling":"low"}' && line.startsWith('WebGPU · low/low'),
    `WebGPU failing once: logged (RA-G05), and it starts again on WebGPU a tier lower, for good (${JSON.stringify(gpu)} ${line.slice(0, 30)})`);
  ok(gpu.lighter && gpu.note === null && !gpu.others.includes('RA-A08'),
    `and the title said "${T.startLighter}"; no RA-A08 for a restart on purpose, and no start note left (${JSON.stringify(gpu)})`);
  await page.context().close();
  page = await brokenGPU(2);
  gpu = await gpuState(page); line = await page.locator('#fps').textContent();
  ok(gpu.g05 === 2 && gpu.webgl === '1' && line.startsWith('WebGL 2'),
    `WebGPU failing twice: the game starts on WebGL 2 and remembers it (${JSON.stringify(gpu)} ${line.slice(0, 30)})`);
  ok(/ · [\d.]+ ms · \d+ MB · \d+ draws · /.test(line), `?fps shows the processor's ms per frame and the tier's graphics memory (${line})`);
  await page.click('#start');
  await page.waitForTimeout(1500);
  ok(await page.locator('#title').evaluate(el => el.classList.contains('gone')) && !(await codes(page)).includes('RA-G01'),
    'and on WebGL 2 the game plays (Byrja works, no RA-G01)');
  await page.goto(url + '?fps&webgpu&tier=high');
  await page.locator('#start').waitFor({ state: 'visible', timeout: 240000 });
  await page.waitForTimeout(2500);
  line = await page.locator('#fps').textContent();
  ok(line.startsWith('WebGPU · high (?tier)') && await page.evaluate(() => localStorage.getItem('robotami.webgl')) === null
    && await page.evaluate(() => location.search) === '?fps',
  `?webgpu tries WebGPU again and ?tier=high holds that tier; both leave the address, so a restart doesn't repeat them (${line.slice(0, 40)})`);
  await holdGear(page);
  await tab(page, 'device');
  /** The device rows (Tæki) as { name: value }. */
  const rows = Object.fromEntries(await page.locator('#menuInfo > div').evaluateAll(list => list.map(r => [r.children[0].textContent, r.children[1].textContent])));
  const info = JSON.stringify(rows);
  ok(rows[T.graphics].includes('WebGPU') && rows[T.quality] === `high (?tier) (${T.qualityTop} low)`, `the grown-up menu's Tæki tab shows the renderer, the tier and the ceiling (${info})`);
  ok(rows[T.screen] === '1180×820 @1' && /^[0-9.]+ s$/.test(rows[T.startTime]) && rows[T.lostTimes] === '0×' && !info.includes(T.oldSafari) && !info.includes(T.floats),
    `… and the screen (no small iPad or old Safari here), how long the start took and how often the graphics were lost (${info})`);
  await page.context().close();

  // 24b. the play diary (src/core/diary.js) and Námsferill (src/ui/report.js): a little play – a part let go off every
  //      ring 3 times, a few paints and 4 quick undos, a short drive – then the grown-up menu's Námsferill opens on today:
  //      a day line with its minutes, the story, the raw notes under "Sýna allt"; the week and month tabs draw; the
  //      diary has its own storage key and the save keeps its shape; save as a file; clear asks first
  page = await newPage(browser, { date: QUIET_DAY });
  await seed(page, url, {});
  await start(page);
  await openBuild(page);
  await showTile(page, 'claw');
  const diaryTile = await page.locator('#build [data-part="claw"]').boundingBox();
  for (let i = 0; i < 3; i++) {
    await page.mouse.move(diaryTile.x + diaryTile.width / 2, diaryTile.y + diaryTile.height / 2);
    await page.mouse.down();
    await page.mouse.move(1110, 110, { steps: 6 });
    await page.mouse.up();
    await page.waitForTimeout(250);
  }
  await page.click('#buildOpen');
  await page.click('#paintOpen');
  for (const gem of ['ruby', 'sapphire', 'amethyst', 'citrine', 'turquoise']) { await page.click(`#paint [data-slot="main"][data-key="${gem}"]`); await page.waitForTimeout(150); }
  for (let i = 0; i < 4; i++) { await page.click('#undo'); await page.waitForTimeout(150); }
  await page.click('#paintOpen');
  await page.click('#test');
  await settled(page, 'hall');
  await hold(page, 'up', 1000);
  const diarySquares = await squares(page);
  await page.click('#back');
  await settled(page, 'shop');
  await holdGear(page);
  ok(await page.locator('#menu [data-tab="report"]').textContent() === T.tabReport, 'the grown-up menu has Námsferill as its first tab');
  const story = await page.locator('#report .rp-story').textContent(), dayTitle = await page.locator('#report .rp-nav b').textContent();
  ok(await page.locator('#menu').isVisible() && await page.locator('#report').isVisible() && /\d+\. desember/.test(dayTitle) && story.includes(T.report.today),
    `the menu opens on Námsferill: today (${dayTitle}: ${story.replace(/\s+/g, ' ').slice(0, 160)})`);
  ok(!/fann (hann|líka) út/.test(story), 'a day with no fix claims nothing');
  await page.click('#report .rp-all summary');
  const rawNotes = await page.locator('#report .rp-all pre').textContent();
  ok(rawNotes.includes(T.diary.kinds.missed.replace('{what}', T.parts.claw)) && rawNotes.includes(T.diary.kinds.undoStorm)
    && rawNotes.includes(byCount(T.diary.kinds.squares, diarySquares).replace('{n}', String(diarySquares))) && new RegExp(`${T.diary.kinds.paint} ×[45]`).test(rawNotes),
  `"Sýna allt" has the part that missed 3 times, the undo storm, the paints and the ${diarySquares} squares driven (${rawNotes.split('\n').join(' | ').slice(0, 260)})`);
  const book = await page.evaluate(() => JSON.parse(localStorage.getItem('robotami.diary')));
  ok(book.v === 2 && book.days.length === 1 && book.days[0].d === book.detail[0].day && book.detail[0].notes['missed:claw'],
    `the diary keeps a line for the day and its notes (${JSON.stringify(book.days[0]).slice(0, 200)})`);
  await page.click('#report [data-view="week"]');
  ok(await page.locator('#report .rp-bars svg').count() === 1 && await page.locator('#report .rp-daytable > div').count() === 7, 'the week: seven days of bars');
  await page.click('#report [data-view="month"]');
  ok(await page.locator('#report .rp-ideas tr').count() === 6, 'the month: the idea map');
  const stores = await page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith(RA.home + '.')).sort());
  const diarySave = await page.evaluate(k => JSON.parse(localStorage.getItem(k)), KEY);
  ok(stores.includes('robotami.diary') && JSON.stringify(Object.keys(diarySave)) === JSON.stringify(Object.keys(freshState())) && !JSON.stringify(diarySave).includes('missed'),
    `the diary has its own storage key, and the save keeps its shape (${stores})`);
  await page.click('#report .rp-all summary');
  const [diaryDownload] = await Promise.all([page.waitForEvent('download'), page.click('#diarySave')]);
  const diaryFile = JSON.parse(readFileSync(await diaryDownload.path(), 'utf8'));
  ok(/^robotami-namsferill-\d{4}-\d\d-\d\d\.json$/.test(diaryDownload.suggestedFilename()) && diaryFile.game === 'robotami-diary' && 'missed:claw' in diaryFile.detail[0].notes,
    `"Vista sem skrá" hands over the diary as a file (${diaryDownload.suggestedFilename()})`);
  await page.click('#diaryClear');
  ok(await page.locator('#diaryClear').textContent() === T.diary.sure
    && await page.evaluate(() => JSON.parse(localStorage.getItem('robotami.diary')).detail.length) === 1, 'Hreinsa asks first: one tap clears nothing');
  await page.click('#diaryClear');
  ok(await page.evaluate(() => JSON.parse(localStorage.getItem('robotami.diary')).detail.length) === 0 && await page.locator('#report').isVisible(), 'a second tap empties the diary');
  await tab(page, 'settings');
  ok(await page.locator('#report').isHidden() && await page.locator('#menu').isVisible(), 'another tab hides Námsferill, the menu stays');
  await tab(page, 'report');
  ok(await page.locator('#report .rp-nav b').isVisible() && await chosenView(page) === 'month', 'back on Námsferill: the tab you were on is as you left it');
  await page.click('#menuX');
  ok(await page.locator('#menu').isHidden(), 'the X closes the menu');
  ok((await codes(page)).length === 0 && consoleErrors(page).length === 0, `the diary: no error codes or console errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);
  await page.context().close();

  // 25. the monkey: chaotic play on a touch screen for a short while, with its health checks
  const seconds = Number(process.env.MONKEY ?? 40);
  if (seconds) {
    const monkey = await runMonkey({ browser, url, seed: 1, seconds });
    console.log(monkey.summary);
    ok(monkey.ok, `the monkey played for ${seconds} s and the game stayed healthy${monkey.ok ? '' : ` – ${monkey.failure} (saved in ${monkey.folder})`}`);
    ok(['shop', 'hall'].every(p => monkey.places.includes(p)), `the monkey was in the shop and in the hall (${monkey.places})`);
  }

  // 26. power (src/sim/power.js) in the hall: a meter for each power source. The starter robot's shows what is asked
  //     of it while it drives, and never sags. A car with too many motors on one battery box sags: the meter turns,
  //     Hannes says so and then why. With far too many the fuse rests (Hannes, a count-down) and comes back by itself
  page = await newPage(browser, { date: QUIET_DAY });
  /** The first power meter as the page shows it: how many meters there are, its state and its two bars (0–20). */
  const meter = () => page.evaluate(() => {
    const c = /** @type {HTMLElement} */ (document.querySelector('#cells .cell'));
    return { count: document.querySelectorAll('#cells .cell').length, state: c?.dataset.state, load: Number(c?.dataset.load), orka: Number(c?.dataset.orka) };
  });
  /** Open the hall with this robot and hold ⬆ (it stays held): the meter before, and the meter and Hannes's words after ms. */
  const drivingOn = async (robot, ms) => {
    await seed(page, url, { [KEY]: JSON.stringify({ ...freshState(), robots: [{ ...robot, id: 'r000', name: 'Prufa' }] }) });
    await start(page);
    await page.waitForTimeout(800);
    await page.click('#test');
    await settled(page, 'hall');
    const before = await meter(), box = await page.locator('#drive [data-hold="up"]').boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(ms);
    return { before, held: await meter(), says: await page.locator('#hannesText').textContent() };
  };
  const calmCar = await drivingOn(starterRobotData(), 1000);
  await page.mouse.up();
  ok(calmCar.before.count === 1 && calmCar.before.state === 'ok' && calmCar.before.load === 0 && calmCar.before.orka === 20,
    `the starter robot has one power meter: full, nothing asked of it (${JSON.stringify(calmCar.before)})`);
  ok(calmCar.held.state === 'ok' && calmCar.held.load > 0 && calmCar.held.load < 13 && calmCar.says === T.hannesSays.driveTip,
    `driving, the meter shows what is asked of the battery, within what it can give (${JSON.stringify(calmCar.held)})`);
  const hungry = await drivingOn(POWER_BUILDS.hungryCar(), 1500);
  ok(hungry.held.state === 'sag' && hungry.held.load > 13 && hungry.says === T.hannesSays.powerSag,
    `too many motors on one battery box: the meter shows the sag and Hannes says "${T.hannesSays.powerSag}" (${JSON.stringify(hungry.held)}, "${hungry.says}")`);
  await page.waitForFunction(why => document.getElementById('hannesText').textContent === why, T.hannesSays.powerSagWhy, { timeout: 5000 }).catch(() => {});
  ok(await page.locator('#hannesText').textContent() === T.hannesSays.powerSagWhy, `and a moment later why: "${T.hannesSays.powerSagWhy}"`);
  await page.mouse.up();
  const fuse = await drivingOn(POWER_BUILDS.fuseCar(), 1500);
  ok(fuse.held.state === 'rest' && fuse.says === T.hannesSays.powerFuse && await page.locator('#hannesLine.on').count() === 1,
    `far too many: the fuse rests, the meter counts down and Hannes says "${T.hannesSays.powerFuse}" with a line to the battery (${JSON.stringify(fuse.held)}, "${fuse.says}")`);
  await page.mouse.up();
  await page.waitForFunction(() => /** @type {HTMLElement} */ (document.querySelector('#cells .cell')).dataset.state === 'ok', null, { timeout: 8000 }).catch(() => {});
  ok((await meter()).state === 'ok', 'a few seconds later the fuse is back by itself');
  await page.click('#reset');
  ok((await codes(page)).length === 0 && consoleErrors(page).length === 0, `power: no error codes or console errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);
  await page.context().close();

  // 27. the course (src/ui/course.js): a lesson is a guided path (D-101). Námskort opens the map – every lesson a
  //     station. S3 opens in the hall with only Hætta in the lesson bar; each step wakes only its buttons (open the claw:
  //     the claw; the arrows, dance, planets, the way back and the wish star sleep – a press on a sleeping arrow moves
  //     nothing), Hannes says each step's line, and the real buttons lift the pin step by step: done, the Hvers vegna
  //     card opens by itself (no tap) and its one Flott ends the lesson – back to the map with a tick, and the save has
  //     it. The map: a tap on a station near the top shows its card with Byrja at the panel's foot, in sight without
  //     scrolling (the map doesn't move), on an iPad and a phone; it opens on the next lesson, chosen. S1 shows one tile
  //     in the tray; S4 opens in the hall – the arm doesn't move, Víra opens by itself with Hannes's line still up and
  //     a ring filling on his chip for a slow reader's while (a tap on the chip goes on at once) – Víra with only the battery's and the servo's ports awake and the
  //     workshop's other buttons asleep; Hætta brings everything back – his game as it was, the save the same to the
  //     byte, every button awake. Chapter 0's tape: Hannes's flag drops onto the floor, the guess card low under it asks
  //     how many squares (three numbers, the truth among them); Hannes points at the flag, then only the arrows wake;
  //     the tape unrolls and counts, his guess and the count make a notebook page, shown on the card that opens by
  //     itself; one Flott and he is back on the map. The stopwatch: the guess card (1, 2 or 3 seconds), then Hannes points at the finish line out
  //     on its course (laid where this robot needs one of those), the readout small down in the squares meter's place;
  //     it stops by itself at the line, and its card opens the same way; that try's 1-second line is driven on the
  //     hare. Again: this try's line is the 3-second one, driven on the snail – the snail shows on the speed switch once
  //     the arrows wake, the hare sleeps, Hannes says why, the line is reached in 3 s; the next visit is on the hare
  //     again. Afterwards both stay in the hall as kit buttons. Chapter 1, the bowling alley: its first
  //     station is number 4 (after the lab's 1–3); the first crash asks one pin or many on its card, the robot stands at
  //     the head of the lane and drives straight on; the pins knock each other over – counted on the notebook page,
  //     the card by itself, a tick on the map. Chapter 3, the strong base: its first station follows chapter 2's; the tower
  //     car's guess card (early or late), then the robot stands on the tilt table, only the tilt button and "start
  //     again" awake, the tilt meter small in the squares meter's place; held, the table rises notch by notch until the
  //     car tips over the lip – the notch on the notebook page, the card by itself, a tick. Its Lokaverk (its last station,
  //     "Lokaverk" on its card): the tower car at the workbench, the tray only the chapter's four parts; Prófa as it is,
  //     the guess card, the car tips – Hannes says so and the workshop opens again by itself with a nudge (try both, wide
  //     and heavy low); the Lóð off its head
  //     (a tap on it, Taka af), Prófa: it holds at the top – the meter "14 ★" in gold, Hannes "it held", the card's bars
  //     end with "14 ★", then the chapter's own card (a medal, "Sterkur grunnur") and a tick. Chapter 2, the first
  //     programs (station 8, after the bowling alley): Forritaðu Hannes opens in the lab with the guess card; Hannes's
  //     row is laid (Áfram 2, Áfram 2) and only ▶ is awake; it drives straight into the crate ("oops"); then the turns
  //     wake in the box, the turn dragged in between, ▶ from the start square: on the star – the card by itself (the
  //     blocks lighting beside the path), his page, nothing of the lab saved, a tick. Chapter 9's second station, the hill's
  //     marks (Hærra upp, lengra): the guess card, then only the low mark's round tap button over its tile is awake; a tap sets
  //     the cart on it, the let-go button wakes, a press lets it roll down onto the sand and the tape counts a square, and
  //     Hannes goes on to the top mark. Afterwards the tape, the stopwatch and the tilt table stay in the hall as kit buttons.
  //     No error codes.
  page = await newPage(browser, { date: QUIET_DAY });
  await seed(page, url, {});
  await start(page);
  await page.waitForTimeout(800);
  /** The save's course progress (state.learning). */
  const learned = () => page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? 'null')?.learning ?? null, KEY);
  /** The save as it is stored (its text). */
  const saveText = () => page.evaluate(key => localStorage.getItem(key), KEY);
  /** True when the element is asleep (the lesson gate). */
  const asleep = selector => page.locator(selector).evaluate(el => el.classList.contains('asleep'));
  /** Wait until Hannes says `line` (true), or give up after 20 s (false) (a lesson's step line comes after the line before has been read). */
  const leads = line => page.waitForFunction(text => document.querySelector('#hannesText')?.textContent === text, line, { timeout: 20000 }).then(() => true, () => false);
  const S3 = T.lessons['s3-lift'];
  ok(await page.locator('#courseOpen').isVisible(), 'the workshop has the Námskort button');
  await page.click('#courseOpen');
  const stations = await page.locator('#course .c-station').count();
  const onMap = CHAPTERS.reduce((sum, chapter) => sum + chapter.lessons.length, 0);
  ok(stations === onMap, `the map shows a station for every lesson not resting (${stations} of ${onMap})`);
  const opened = await page.locator('#course .c-station.picked').getAttribute('data-lesson');
  ok(opened === 's1-part' && await page.locator('#lessonGo').isVisible(), `the map opens on the next lesson, chosen, its Byrja in sight (${opened})`);
  /**
   * Tap the station of lesson `id` as a finger does: its Byrja must be in sight at once – [in the panel and the window, 72 px or more tall, the map not scrolled by the tap].
   * The tap is a real press at the station's centre once the panel has stopped moving (its opening slide is done) – not Playwright's click, which scrolls
   * the element into view and tries other scroll positions when the panel moves under it (a first drawing that takes seconds lets the slide jump at the last moment).
   */
  const byrja = async id => {
    const list = page.locator('#course .c-map');
    await page.waitForFunction(() => document.querySelector('#course').getAnimations({ subtree: true }).every(a => a.effect.getComputedTiming().iterations === Infinity || a.playState === 'finished'));
    const before = await list.evaluate(el => el.scrollTop), at = await page.locator(`#course [data-lesson="${id}"]`).boundingBox();
    await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2);
    const go = await page.locator('#lessonGo').boundingBox(), panel = await page.locator('#course').boundingBox(), size = page.viewportSize();
    return [!!go && go.y >= panel.y && go.y + go.height <= Math.min(panel.y + panel.height, size.height) + 1, (go?.height ?? 0) >= 72,
      await list.evaluate(el => el.scrollTop) === before, await page.locator(`#course [data-lesson="${id}"].picked`).count() === 1];
  };
  for (const [w, h] of [[1180, 820], [390, 844]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.locator('#course .c-map').evaluate(el => { el.scrollTop = 0; });
    const seen = await byrja('s2-servo');
    ok(seen.every(Boolean), `${w}×${h}: a tap on a station near the top – its Byrja in sight without scrolling, the map stays put (${seen})`);
    ok(await page.locator('#course .c-map').evaluate(el => el.scrollWidth <= el.clientWidth), `${w}×${h}: the map has no sideways scroll (a chapter of seven stations fits its row)`);
    if (w === 1180) await page.screenshot({ path: 'tools/out/map-card-ipad.png' }).catch(() => {});
    else await page.screenshot({ path: 'tools/out/map-card-phone.png' }).catch(() => {});
  }
  await page.setViewportSize({ width: 1180, height: 820 });
  await page.click('#course [data-lesson="s3-lift"]');
  ok(await page.locator('#lessonGo').isVisible(), 'a tap on a station shows its name and Byrja');
  await page.click('#lessonGo');
  await settled(page, 'hall');
  ok(await leads(S3.steps.open) && await page.locator('#lessonBar button').count() === 1 && await page.locator('#lessonBar [data-act="stop"]').isVisible(),
    `S3 opens in the hall, Hætta its only way out, and Hannes leads: "${S3.steps.open}"`);
  const sleeping = await Promise.all(['[data-hold="up"]', '[data-hold="armDown"]', '#dance', '#gravity', '#back', '#garden', '#tidy'].map(sel => asleep(`#drive ${sel}`)));
  ok(sleeping.every(Boolean) && !await asleep('#drive [data-hold="open"]') && !await asleep('#drive #reset'),
    `opening the claw: only the claw buttons and "start again" are awake (asleep: ${sleeping})`);
  await hold(page, 'up', 800);
  ok(await squares(page) === 0, 'a press on a sleeping arrow moves nothing');
  await hold(page, 'open', 1500);
  ok(await leads(S3.steps.down) && !await asleep('#drive [data-hold="armDown"]') && await asleep('#drive [data-hold="open"]'), `the claw open: the next step opens by itself – "${S3.steps.down}", now only the arm`);
  await hold(page, 'armDown', 3000);
  ok(await leads(S3.steps.close), `the pin in the claw's mouth: "${S3.steps.close}"`);
  await hold(page, 'close', 1500);
  // the page notes when Hannes says the done line and when the card opens (the test's own waits can't see the gap)
  await page.evaluate(line => {
    const at = /** @type {any} */ (window).doneAt = {}, text = document.querySelector('#hannesText'), card = document.querySelector('#lessonWhy');
    new MutationObserver(() => { at.said ??= text.textContent === line ? performance.now() : undefined; }).observe(text, { childList: true, characterData: true, subtree: true });
    new MutationObserver(() => { at.card ??= card.hidden ? undefined : performance.now(); }).observe(card, { attributes: true });
  }, S3.done);
  await hold(page, 'armUp', 3000);
  /** Wait (no tap) for the Hvers vegna card after a lesson is done: [it opened by itself, the bar is gone]. */
  const doneCard = async () => [await page.locator('#lessonWhy:not([hidden])').waitFor({ timeout: 8000 }).then(() => true, () => false), await page.locator('#lessonBar').isHidden()];
  const s3Done = await doneCard();
  const gap = await page.evaluate(() => Math.round(/** @type {any} */ (window).doneAt.card - /** @type {any} */ (window).doneAt.said));
  ok(gap >= 1000 && gap <= 2000 && s3Done.every(Boolean), `the pin lifted: Hannes says "${S3.done}", the bar goes, and ${gap} ms later the card opens by itself (${s3Done})`);
  ok(await page.locator('#lessonWhy .l-anim').isVisible() && (await page.locator('#lessonWhy').textContent()).includes(S3.word),
    'the Hvers vegna card: its drawing, its lines and Orð dagsins');
  await page.click('#lessonWhy [data-act="ok"]');
  await page.locator('#course:not([hidden])').waitFor({ timeout: 30000 }).catch(() => {});
  ok(await page.locator('#course [data-lesson="s3-lift"].done').count() === 1 && await page.locator('body[data-place="shop"]:not([data-lesson])').count() === 1,
    'one Flott on the card: the lesson ends, back in the workshop, the map shows its tick');
  ok(!!(await fromSave(page, learned, l => !!l?.lessons['s3-lift']?.d))?.lessons['s3-lift']?.d, 'the save has S3 finished');
  await page.click('#course [data-lesson="s1-part"]');
  await page.click('#lessonGo');
  await page.locator('body[data-mode="build"]').waitFor({ timeout: 8000 }).catch(() => {});
  await leads(T.lessons['s1-part'].steps.on);
  const tiles = await page.locator('#build .b-tile:not([hidden])').evaluateAll(els => els.map(el => el.dataset.part));
  ok(JSON.stringify(tiles) === '["mover-wheel"]' && await asleep('#paintOpen') && await asleep('#test'), `S1: the tray shows only its one part (${tiles}), painting and Prófa sleep`);
  await page.click('#lessonBar [data-act="stop"]');
  await page.locator('body:not([data-lesson])').waitFor({ timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(1000);
  // a lesson's first press, made the moment its button wakes while the wipe is still on its way out, is not eaten: the claw
  // opens and the lesson goes on to its next line (then Hætta, and the lesson is started again the usual way below)
  await page.click('#courseOpen');
  await page.click('#course [data-lesson="s3-lift"]');
  const lessonWiped = await pressThroughWipe(page, () => page.click('#lessonGo'), 'open', line => document.getElementById('hannesText').textContent === line, T.lessons['s3-lift'].steps.down, T.lessons['s3-lift'].hook);
  ok(lessonWiped && await leads(T.lessons['s3-lift'].steps.down), `a lesson's first press, made while the wipe is still on the screen, reaches its button: "${T.lessons['s3-lift'].steps.down}"`);
  await page.click('#lessonBar [data-act="stop"]');
  await page.locator('body:not([data-lesson])').waitFor({ timeout: 8000 }).catch(() => {});
  await settled(page, 'shop');
  const saveBefore = await saveText();
  await page.click('#courseOpen');
  await page.click('#course [data-lesson="s4-wire"]');
  await page.click('#lessonGo');
  await settled(page, 'hall');
  const S4 = T.lessons['s4-wire'];
  ok(await leads(S4.steps.try) && !await asleep('#drive [data-hold="armDown"]') && await asleep('#drive [data-hold="up"]'),
    `S4 opens in the hall first: "${S4.steps.try}" – only the arm awake`);
  await hold(page, 'armDown', 1300);
  const stillAt = await leads(S4.steps.still).then(ok => ok && page.evaluate(() => performance.now()));
  // the try is over: nothing more to see in the hall, so Víra opens at once (its unwired port blinks there) and Hannes's line
  // stays up with a ring filling on his chip – the wait is seen, never dead
  await page.locator('body[data-mode="wires"]').waitFor({ timeout: 15000 }).catch(() => {});
  await page.locator('#hannes.waiting').waitFor({ timeout: 15000 }).catch(() => {});   // (the ring starts once Víra is really there)
  const wentIn = await page.evaluate(at => Math.round(performance.now() - at), stillAt);
  const ring = await page.evaluate(() => ({ on: document.getElementById('hannes').classList.contains('waiting'), ms: parseInt(document.getElementById('hannes').style.getPropertyValue('--wait')), shown: getComputedStyle(document.querySelector('#hannes .h-wait')).display !== 'none', text: document.getElementById('hannesText').textContent }));
  ok(!!stillAt && wentIn < 8000 && ring.on && ring.shown && ring.text === S4.steps.still && ring.ms === Math.max(2000, S4.steps.still.split(/\s+/).length * 1000),
    `the arm doesn't move: Hannes says "${S4.steps.still}", Víra opens at once (${wentIn} ms) and a ring fills on his chip for a slow reader's ${ring.ms} ms`);
  // (timed inside the page, from the moment the tap arrived: a busy computer holds the tap itself up)
  await page.evaluate(() => {
    const at = /** @type {any} */ (window).tapped = {}, chip = document.getElementById('hannesChip');
    chip.addEventListener('click', e => { at.click = e.timeStamp; at.ring = document.getElementById('hannes').classList.contains('waiting'); }, { capture: true });
    new MutationObserver(() => { if (at.click !== undefined) at.said ??= performance.now(); }).observe(document.getElementById('hannesText'), { childList: true, characterData: true, subtree: true });
  });
  await page.evaluate(() => document.getElementById('hannesChip').click());   // (a tap, made at once: the page's own latency is all that counts)
  const nextLine = await leads(S4.steps.wire);
  const tap = await page.evaluate(() => /** @type {any} */ (window).tapped);
  const goneIn = Math.round(tap.said - tap.click);
  ok(nextLine && tap.ring && goneIn < 500 && await page.locator('#hannes.waiting').count() === 0, `a tap on his chip: read – the next line comes at once (${goneIn} ms after the tap, the ring was on), the ring is gone`);
  const awake = await page.locator('#wires .w-port:not(.asleep)').evaluateAll(els => els.map(el => `${el.dataset.n}${el.dataset.kind}`).sort());
  ok(JSON.stringify(awake) === '["3out","4in"]' && await asleep('#garageOpen') && await asleep('#buildOpen') && await asleep('#wish'),
    `S4: Víra opens on Hannes's robot with only the battery's and the servo's ports awake (${awake}); the garage, building and the wish sleep`);
  await page.click('#lessonBar [data-act="stop"]');
  await page.locator('body:not([data-lesson])').waitFor({ timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(1500);
  ok(await saveText() === saveBefore && await page.locator('.asleep').count() === 0 && await page.locator('body[data-place="shop"]:not([data-mode])').count() === 1,
    'Hætta: back in the workshop with every button awake, and the save is the same to the byte');
  await page.click('#courseOpen');
  await page.click('#course [data-lesson="c0-tape"]');
  await page.click('#lessonGo');
  await settled(page, 'hall');
  ok(await leads(T.lessons['c0-tape'].hook), `chapter 0, the tape: Hannes's flag drops onto the floor – "${T.lessons['c0-tape'].hook}"`);
  await page.locator('#lessonGuess:not([hidden])').waitFor({ timeout: 30000 }).catch(() => {});
  const flags = await page.locator('#lessonGuess [data-choice]').evaluateAll(els => els.map(el => +el.getAttribute('data-choice').slice(1)));
  const cardBox = await page.locator('#lessonGuess').boundingBox();
  ok(flags.length === 3 && flags.every((n, i) => !i || n - flags[i - 1] === 3) && await page.locator('#lessonGuess [data-choice] svg').count() === 3
    && await asleep('#drive [data-hold="up"]') && cardBox.y > page.viewportSize().height * 0.3,
    `then the guess card, low (the flag in sight above it): how many squares – ${flags}, a picture each; the arrows asleep`);
  await page.screenshot({ path: 'tools/out/tape-guess.png' }).catch(() => {});
  await page.click(`#lessonGuess [data-choice="f${flags[1]}"]`);
  ok(await leads(T.lessons['c0-tape'].steps.drive) && !await asleep('#drive [data-hold="up"]') && await asleep('#drive [data-hold="armUp"]'),
    'a tap: only the arrows wake');
  await page.waitForSelector('#hannesLine.on', { timeout: 3000 }).catch(() => {});
  const flagDot = await page.evaluate(() => {
    const dot = /** @type {SVGCircleElement} */ (document.querySelector('#hannesLine.on .h-dot'));
    if (!dot) return null;
    const x = dot.cx.baseVal.value, y = dot.cy.baseVal.value;
    return { x: Math.round(x), y: Math.round(y), free: !document.elementsFromPoint(x, y).some(el => el.closest('button')) };
  });
  ok(!!flagDot && flagDot.free && flagDot.y < page.viewportSize().height * 0.6, `Hannes points at the flag standing out in the hall (${JSON.stringify(flagDot)})`);
  // he drives at the flag (at least 3 squares off): a first push, then taps, the tape counting after each, until he
  // stops by it (a stop off it: Hannes says stop by the flag, and he taps on)
  await hold(page, 'up', 350);
  for (let i = 0; i < 40; i++) {
    await page.waitForTimeout(1300);
    if ((await learned())?.pages?.length) break;
    await hold(page, 'up', 140);
  }
  await page.waitForTimeout(3000);                                // (the tape unrolls, counting up, after the stop by the flag)
  const tape = Number(await page.locator('#measure .m-tape b').textContent().catch(() => ''));
  const numbers = await page.locator('#measure .m-num').count();
  ok(tape >= 2 && numbers === tape && !await page.locator('#odometer').isVisible(), `the tape unrolls and counts the squares: ${tape} reitir, a number over each (${numbers}); the squares meter rests`);
  const pages = (await fromSave(page, learned, l => l?.pages?.length > 0))?.pages ?? [];
  ok(pages.length === 1 && pages[0].g === `f${flags[1]}` && Math.abs(pages[0].r - tape) <= 1,
    `by the flag: a notebook page – his guess beside the squares the tape counted (${JSON.stringify(pages)})`);
  const tapeDone = await doneCard();
  const flottInSight = await page.locator('#lessonWhy [data-act="ok"]').evaluate(el => el.getBoundingClientRect().bottom <= innerHeight);
  ok(tapeDone.every(Boolean) && flottInSight && await page.locator('#lessonWhy .nb-page').isVisible(),
    `chapter 0's tape done: the card opens by itself with his notebook page, Flott in sight (${tapeDone} ${flottInSight})`);
  await page.click('#lessonWhy [data-act="ok"]');
  await page.locator('#course:not([hidden])').waitFor({ timeout: 30000 }).catch(() => {});
  ok(await page.locator('#course [data-lesson="c0-tape"].done').count() === 1 && await page.locator('body[data-place="shop"]:not([data-lesson])').count() === 1,
    'one Flott: back in the workshop on the map, Málbandið ticked');
  await page.click('#course [data-lesson="c0-clock"]');
  await page.click('#lessonGo');
  await page.locator('#lessonGuess:not([hidden])').waitFor({ timeout: 30000 }).catch(() => {});
  const clockChoices = await page.locator('#lessonGuess [data-choice]').evaluateAll(els => els.map(el => el.getAttribute('data-choice')));
  ok(JSON.stringify(clockChoices) === '["n1","n2","n3"]', `the stopwatch: the guess card asks first – 1, 2 or 3 seconds (${clockChoices})`);
  await page.click('#lessonGuess [data-choice="n2"]');
  await leads(T.lessons['c0-clock'].steps.drive);
  await page.waitForSelector('#hannesLine.on', { timeout: 3000 }).catch(() => {});
  // Hannes points at the finish line: his callout's end dot out in the hall ahead (the upper part of the picture, on no button)
  const lineDot = await page.evaluate(() => {
    const dot = /** @type {SVGCircleElement} */ (document.querySelector('#hannesLine.on .h-dot'));
    if (!dot) return null;
    const x = dot.cx.baseVal.value, y = dot.cy.baseVal.value;
    return { x: Math.round(x), y: Math.round(y), free: !document.elementsFromPoint(x, y).some(el => el.closest('button')) };
  });
  ok(!!lineDot && lineDot.free && lineDot.y < page.viewportSize().height * 0.45, `Hannes points at the finish line out in the hall (${JSON.stringify(lineDot)})`);
  const watchBox = await page.locator('#measure .m-clock').boundingBox();
  ok(!!watchBox && watchBox.height <= 80 && watchBox.y > page.viewportSize().height / 2,
    `the stopwatch's readout is small and down out of the way, in the squares meter's place (${JSON.stringify(watchBox)}) – the big one stands at the line`);
  ok(await page.locator('#drive .pace.held').count() === 0 && await page.locator('#drive [data-pace=fast][aria-pressed=true]').count() === 1,
    "this try's line is the 1-second one: driven on the hare, the speed switch isn't held");
  await hold(page, 'up', 3000);
  ok(await leads(T.lessons.steps.again) && !await asleep('#reset') && await asleep('#drive [data-hold="up"]'),
    `timed – then "start again" wakes for a second try (the arrows sleep): "${T.lessons.steps.again}"`);
  await page.click('#reset');
  ok(await leads(T.lessons['c0-clock'].steps.drive2) && !await asleep('#drive [data-hold="up"]'), `the same line again: "${T.lessons['c0-clock'].steps.drive2}"`);
  await hold(page, 'up', 3000);
  const timed = (await fromSave(page, learned, l => l?.pages?.length > 1))?.pages ?? [];
  ok(timed.length === 2 && timed[1].l === 'c0-clock' && timed[1].r >= 1 && timed[1].r <= 3 && await leads(T.lessons['c0-clock'].done),
    `it stopped by itself at the finish line: ${timed[1]?.r} s on the notebook page, and Hannes says so`);
  const clockDone = await doneCard();
  ok(clockDone.every(Boolean) && await page.locator('#lessonWhy .nb-page').isVisible(), `the stopwatch's card opens by itself with its page (${clockDone})`);
  await page.click('#lessonWhy [data-act="ok"]');
  await page.locator('#course:not([hidden])').waitFor({ timeout: 30000 }).catch(() => {});
  // the stopwatch again (his second try): its line is the 3-second one (the seeded pick), driven on the snail – the snail
  // shows on the speed switch once the arrows wake (not over the guess card), the hare sleeps, Hannes says why, and the
  // line is in the hall: reached in 3 seconds
  await page.click('#course [data-lesson="c0-clock"]');
  await page.click('#lessonGo');
  await page.locator('#lessonGuess:not([hidden])').waitFor({ timeout: 30000 }).catch(() => {});
  const snailOnCard = await page.locator('#drive [data-pace=slow]').isVisible();
  await page.click('#lessonGuess [data-choice="n3"]');
  const slowSaid = await leads(T.lessons['c0-clock'].steps.driveSlow);
  const snail = await page.locator('#drive [data-pace=slow]').evaluate(el => ({ chosen: el.getAttribute('aria-pressed') === 'true', held: el.classList.contains('held') }));
  const snailShown = await page.locator('#drive [data-pace=slow]').isVisible(), hareShown = await page.locator('#drive [data-pace=fast]').isVisible();
  ok(!snailOnCard && slowSaid && snailShown && snail.chosen && snail.held && !hareShown,   // (Hannes said it before the card too: the guess knows the snail)
    `a 3-second try: the snail shows on the switch once he may drive (over the guess card: ${snailOnCard}), the hare sleeps, Hannes says why (${slowSaid}, ${snailShown} ${JSON.stringify(snail)} ${hareShown})`);
  await hold(page, 'up', 5000);
  await leads(T.lessons.steps.again);
  await page.click('#reset');
  ok(await leads(T.lessons['c0-clock'].steps.driveSlow), 'the second try on the snail too: Hannes says so again');
  await hold(page, 'up', 5000);
  const slowTry = (await fromSave(page, learned, l => l?.pages?.length > 2))?.pages?.at(-1);
  ok(slowTry?.l === 'c0-clock' && slowTry.r === 3 && slowTry.g === 'n3' && await leads(T.lessons['c0-clock'].done),
    `on the snail the line took ${slowTry?.r} s: it lies in the hall, and his guess of 3 was right`);
  await doneCard();
  await page.click('#lessonWhy [data-act="ok"]');
  await page.locator('#course:not([hidden])').waitFor({ timeout: 30000 }).catch(() => {});
  const crash = T.lessons['c1-crash'];
  ok(await page.locator('#course [data-lesson="c1-crash"] span').textContent() === station('c1-crash') && !!crash,
    `the bowling alley is on the map after the lab: its first station is number ${station('c1-crash')}`);
  await page.click('#course [data-lesson="c1-crash"]');
  await page.click('#lessonGo');
  await page.locator('#lessonGuess:not([hidden])').waitFor({ timeout: 30000 }).catch(() => {});
  ok(await page.locator('#lessonGuess [data-choice]').count() === 2, 'the first crash: the guess card asks first – one pin, or many');
  await page.click('#lessonGuess [data-choice="n9"]');
  ok(await leads(crash.steps.drive) && !await asleep('#drive [data-hold="up"]') && await asleep('#drive [data-hold="armUp"]'),
    `then only the arrows are awake, and Hannes leads: "${crash.steps.drive}"`);
  ok(await page.locator('#drive .pace.held').count() === 0 && await page.locator('#drive [data-pace=fast][aria-pressed=true]').count() === 1,
    "after the stopwatch's snail try the switch is free again: the next visit drives on the hare");
  await page.waitForSelector('#hannesLine.on', { timeout: 3000 }).catch(() => {});
  await page.waitForTimeout(3000);                                // (the camera settles down the lane)
  const pinsDot = await page.evaluate(() => {
    const d = /** @type {SVGCircleElement} */ (document.querySelector('#hannesLine.on .h-dot'));
    if (!d) return null;
    const x = d.cx.baseVal.value, y = d.cy.baseVal.value, up = document.querySelector('[data-hold=up]').getBoundingClientRect();
    return { x: Math.round(x), y: Math.round(y), free: !document.elementsFromPoint(x, y).some(el => el.closest('button')), fromUp: Math.round(Math.hypot(x - (up.left + up.width / 2), y - (up.top + up.height / 2))) };
  });
  ok(!!pinsDot && pinsDot.free && pinsDot.y > 0 && pinsDot.y < page.viewportSize().height * 0.5 && pinsDot.fromUp > 200, `the first crash: Hannes's line ends on the pins out in the lane, not on the up arrow (${JSON.stringify(pinsDot)})`);
  await hold(page, 'up', 2500);
  const crashed = (await fromSave(page, learned, l => !!l?.pages?.some(p => p.l === 'c1-crash')))?.pages?.find(p => p.l === 'c1-crash');
  ok(!!crashed && crashed.g === 'n9' && crashed.r >= 2 && await leads(crash.done),
    `straight down the lane the pins knock each other over: ${crashed?.r} on the notebook page, and Hannes says so`);
  const crashDone = await doneCard();
  ok(crashDone.every(Boolean) && await page.locator('#lessonWhy .nb-page').isVisible() && await page.locator('#lessonWhy .w-hop').isVisible(),
    `its card opens by itself: the hopping push and his page (${crashDone})`);
  await page.click('#lessonWhy [data-act="ok"]');
  await page.locator('#course:not([hidden])').waitFor({ timeout: 30000 }).catch(() => {});
  ok(await page.locator('#course [data-lesson="c1-crash"].done').count() === 1, 'one Flott: back on the map, the first crash ticked');
  // fast or slow (chapter 1's new lesson): the guess, the snail, the first short push of the bowling ball
  const fast = T.lessons['c1-fast'];
  ok(await page.locator('#course [data-lesson="c1-fast"] span').textContent() === station('c1-fast') && !!fast, `fast or slow is station ${station('c1-fast')}, the chapter's last, after heavy or light`);
  await page.click('#course [data-lesson="c1-fast"]');
  await page.click('#lessonGo');
  await page.locator('#lessonGuess:not([hidden])').waitFor({ timeout: 30000 }).catch(() => {});
  ok(await page.locator('#lessonGuess [data-choice]').count() === 2, 'fast or slow: the guess card asks first – the snail or the hare');
  await page.click('#lessonGuess [data-choice="fast"]');
  ok(await leads(fast.steps.slow) && !await asleep('#drive [data-pace="slow"]') && await asleep('#drive [data-hold="up"]'),
    `then only the speed switch is awake (the arrows sleep), and Hannes leads: "${fast.steps.slow}"`);
  await page.click('#drive [data-pace="slow"]');
  ok(await leads(fast.steps.push1) && !await asleep('#drive [data-hold="up"]') && await asleep('#drive [data-pace="fast"]')
    && await page.locator('#drive [data-pace="slow"][aria-pressed="true"]').count() === 1,
    `on the snail the arrows wake and the switch sleeps; Hannes leads: "${fast.steps.push1}"`);
  await hold(page, 'up', 750);
  const rolled = await page.waitForFunction(text => document.querySelector('#hannesText')?.textContent === text, fast.steps.again, { timeout: 25000 }).then(() => true, () => false);
  ok(rolled && !await asleep('#reset'), `the bowling ball rolled into the pins and everything lay still: Hannes leads "${fast.steps.again}"`);
  await page.click('#lessonBar [data-act="stop"]');
  await page.locator('body:not([data-lesson])').waitFor({ timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(1000);
  // a program's run is one try (c1-heavy): the moment ▶ is tapped it sleeps (a second ▶ from half way is no try), and start again is awake
  await page.click('#courseOpen');
  await page.click('#course [data-lesson="c1-heavy"]');
  await page.click('#lessonGo');
  await page.locator('#lessonGuess:not([hidden])').waitFor({ timeout: 30000 }).catch(() => {});
  await page.click('#lessonGuess [data-choice="beach"]');
  await leads(T.lessons['c1-heavy'].steps.light);
  ok(!await asleep('#programGo'), `c1-heavy: ▶ is awake and Hannes points at it: "${T.lessons['c1-heavy'].steps.light}"`);
  await page.click('#programGo');
  ok(await page.waitForFunction(() => document.getElementById('programGo').classList.contains('asleep'), null, { timeout: 8000 }).then(() => true, () => false) && !await asleep('#reset'),
    'c1-heavy: after ▶ the run is the try – ▶ sleeps at once, start again is awake');
  await page.click('#lessonBar [data-act="stop"]');
  await page.locator('body:not([data-lesson])').waitFor({ timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(1000);
  // a fair test (the chapter's last): Hannes shows two runs first – two battery boxes pop on in the hall itself – then the card asks, then two one-change runs
  const fair = T.lessons['c1-fair'];
  await page.click('#courseOpen');
  ok(await page.locator('#course [data-lesson="c1-fair"] span').textContent() === station('c1-fair') && !!fair, `a fair test is station ${station('c1-fair')}, the chapter's last`);
  await page.click('#course [data-lesson="c1-fair"]');
  await page.click('#lessonGo');
  ok(await leads(fair.steps.lightSlow) && await page.locator('#lessonGuess').isHidden() && await asleep('#drive [data-hold="up"]') && await asleep('#drive [data-pace="fast"]'),
    `it shows first, with no question: Hannes says "${fair.steps.lightSlow}" and nothing is awake`);
  ok(await page.locator('#drive [data-pace="slow"][aria-pressed="true"]').count() === 1 && !await page.evaluate(() => document.body.hasAttribute('data-ghost')),
    'the robot drives itself on the snail; no ghost yet');
  const fairHall = await page.evaluate(() => document.body.dataset.place);
  ok(await leads(fair.steps.few), `it came to his line and a few pins fell: "${fair.steps.few}"`);
  ok(await leads(fair.steps.heavyFast) && await page.evaluate(() => document.body.dataset.place) === fairHall && await page.locator('#drive [data-pace="fast"][aria-pressed="true"]').count() === 1,
    `two battery boxes popped on right there in the hall (no trip to the workshop) and the switch is on the hare: "${fair.steps.heavyFast}"`);
  ok(await page.waitForFunction(() => document.body.hasAttribute('data-ghost') && !document.querySelector('#drive .ghost-tag').hidden, null, { timeout: 15000 }).then(() => true, () => false),
    'the first run stands beside it as a ghost, tagged');
  ok(await leads(fair.steps.won), `many pins fell: "${fair.steps.won}"`);
  await page.locator('#lessonGuess:not([hidden])').waitFor({ timeout: 20000 }).catch(() => {});
  ok(await page.locator('#lessonGuess [data-choice]').count() === 3 && await page.locator('#lessonGuess .l-sets .row.on').count() === 2,
    'then the question about what he saw: the two runs side by side, the two things that changed glowing, three things to guess');
  await page.click('#lessonGuess [data-choice="weight"]');
  ok(await leads(fair.steps.weight) && !await asleep('#drive [data-pace="slow"]') && await asleep('#drive [data-hold="up"]'),
    `Hannes doubts – "${fair.steps.weight}" – and only the speed switch is awake`);
  await page.click('#drive [data-pace="slow"]');
  ok(await leads(fair.steps.heavySlow) && !await asleep('#drive [data-hold="up"]') && await asleep('#drive [data-pace="fast"]'),
    `on the snail the arrow wakes: "${fair.steps.heavySlow}"`);
  await hold(page, 'up', 300);
  ok(await leads(fair.steps.little), `the heavy robot drove itself to the line: few pins – "${fair.steps.little}"`);
  ok(await leads(fair.steps.off) && !await asleep('#drive [data-pace="fast"]') && await asleep('#drive [data-hold="up"]'), `the boxes pop off: "${fair.steps.off}" – only the hare is awake`);
  await page.click('#drive [data-pace="fast"]');
  ok(await leads(fair.steps.lightFast) && !await asleep('#drive [data-hold="up"]'), `light and fast: "${fair.steps.lightFast}"`);
  await hold(page, 'up', 300);
  const fairDone = await page.waitForFunction(text => document.querySelector('#hannesText')?.textContent === text, fair.results.speed, { timeout: 30000 }).then(() => true, () => false);
  const page1 = (await fromSave(page, learned, l => !!l?.pages?.some(p => p.l === 'c1-fair')))?.pages?.find(p => p.l === 'c1-fair');
  ok(fairDone && page1?.g === 'weight' && page1?.r === 'speed', `it was the speed, and Hannes says he was wrong: "${fair.results.speed}" – on his notebook page`);
  await page.locator('#lessonWhy:not([hidden])').waitFor({ timeout: 10000 }).catch(() => {});
  ok(await page.locator('#lessonWhy .nb-page').isVisible() && await page.locator('#lessonWhy .w-fair').isVisible(), 'the card has the fair-test picture and his three runs as bars');
  await page.click('#lessonWhy [data-act="ok"]');
  await page.locator('#course:not([hidden])').waitFor({ timeout: 30000 }).catch(() => {});
  ok(await page.locator('#course [data-lesson="c1-fair"].done').count() === 1 && !await page.evaluate(() => document.body.hasAttribute('data-ghost')), 'one Flott: ticked on the map, the ghost gone from the hall');
  await page.click('#course .panel-x');
  await page.click('#courseOpen');
  const tower = T.lessons['c3-tip'];
  ok(await page.locator('#course [data-lesson="c3-tip"] span').textContent() === station('c3-tip') && !!tower,
    `the strong base is on the map after the first programs: its first station is number ${station('c3-tip')}`);
  await page.click('#course [data-lesson="c3-tip"]');
  await page.click('#lessonGo');
  await page.locator('#lessonGuess:not([hidden])').waitFor({ timeout: 30000 }).catch(() => {});
  ok(await page.locator('#lessonGuess [data-choice]').count() === 2, 'the tower car: the guess card asks first – does it tip early or late');
  await page.click('#lessonGuess [data-choice="n10"]');
  ok(await leads(T.lessons.steps.tilt) && await page.locator('#drive [data-hold="tilt"]').isVisible() && !await asleep('#drive [data-hold="tilt"]')
    && await asleep('#drive [data-hold="up"]') && await page.locator('#measure .m-tilt:not([hidden])').count() === 1,
    `then only the tilt button is awake (the arrows sleep), the tilt meter shows, and Hannes leads: "${T.lessons.steps.tilt}"`);
  const meterBox = await page.locator('#measure .m-tilt').boundingBox();
  ok(!!meterBox && meterBox.height <= 80 && meterBox.y > page.viewportSize().height / 2, `the tilt meter is small and down out of the way (${JSON.stringify(meterBox)})`);
  await hold(page, 'up', 1500);
  ok((await page.locator('#measure .m-tilt b').textContent()) === '0', 'a press on a sleeping arrow moves nothing: the table is still flat');
  await hold(page, 'tilt', 3000);
  const halfway = Number(await page.locator('#measure .m-tilt b').textContent());
  ok(halfway >= 4 && halfway <= 9 && await page.locator('#measure .m-tilt.tipped').count() === 0, `held 3 s the table is up ${halfway} notches – the car still stands`);
  await hold(page, 'tilt', 6000);
  const tipped = (await fromSave(page, learned, l => !!l?.pages?.some(p => p.l === 'c3-tip')))?.pages?.find(p => p.l === 'c3-tip');
  ok(!!tipped && tipped.g === 'n10' && tipped.r >= 9 && tipped.r <= 13 && await page.locator('#measure .m-tilt.tipped').count() === 1 && await leads(tower.done),
    `held on, the car tips over the lip at notch ${tipped?.r}: on the notebook page and the meter, and Hannes says so`);
  const towerDone = await doneCard();
  ok(towerDone.every(Boolean) && await page.locator('#lessonWhy .nb-page').isVisible() && await page.locator('#lessonWhy .w-tilt').isVisible(),
    `its card opens by itself: the tilting table and his page (${towerDone})`);
  await page.click('#lessonWhy [data-act="ok"]');
  await page.locator('#course:not([hidden])').waitFor({ timeout: 30000 }).catch(() => {});
  ok(await page.locator('#course [data-lesson="c3-tip"].done').count() === 1, 'one Flott: back on the map, the tower ticked');
  const final = T.lessons['c3-final'];
  await page.click('#course [data-lesson="c3-final"]');
  ok(await page.locator('#course [data-lesson="c3-final"] span').textContent() === station('c3-final') && (await page.locator('#course .c-card small').textContent()) === T.lessons.final,
    `the strong base ends with its Lokaverk: station ${station('c3-final')}, "Lokaverk" on its card`);
  await page.click('#lessonGo');
  await page.locator('body[data-mode="build"]').waitFor({ timeout: 8000 }).catch(() => {});
  const fixTiles = await page.locator('#build .b-tile').evaluateAll(els => els.map(el => el.dataset.part).sort());
  ok(await leads(final.steps.fix) && JSON.stringify(fixTiles) === '["arm-short","ballast","mover-caster","mover-wheel"]' && !await asleep('#test') && await asleep('#paintOpen'),
    `the Lokaverk opens at the workbench: "${final.steps.fix}", the tray only the chapter's parts (${fixTiles}), Prófa awake`);
  await page.click('#test');
  await page.locator('#lessonGuess:not([hidden])').waitFor({ timeout: 30000 }).catch(() => {});
  ok(await page.locator('#lessonGuess [data-choice]').count() === 2, 'Prófa as it is: the guess card – will it hold now?');
  await page.click('#lessonGuess [data-choice="holds"]');
  await leads(final.steps.top);
  await holdUntil(page, 'tilt', '#measure .m-tilt.tipped');
  ok(await page.locator('#measure .m-tilt.tipped').count() === 1 && await leads(final.steps.tipped), `as it is the tower car tips: "${final.steps.tipped}"`);
  await settled(page, 'shop').catch(() => {});                   // (the build screen opens behind the wipe, while the place is still the hall: wait until the workshop is really there)
  ok(await page.locator('body[data-place="shop"][data-mode="build"]').count() === 1 && await leads(final.steps.both), `then the workshop opens again by itself, with a nudge: "${final.steps.both}"`);
  /** Tap the 3D view over the robot, point by point (only where nothing covers it), until the round menu is open on part n. */
  const menuOn = async n => {
    const tray = await page.locator('#build').boundingBox(), size = page.viewportSize();
    for (let y = 160; y < size.height - 160; y += 24) {
      for (let x = tray.x + tray.width + 40; x < size.width - 120; x += 24) {
        if (await page.locator('#build').getAttribute('data-menu') === String(n)) return true;
        if (await page.evaluate(([px, py]) => document.elementFromPoint(px, py)?.tagName === 'CANVAS', [x, y])) await page.mouse.click(x, y);
      }
    }
    return await page.locator('#build').getAttribute('data-menu') === String(n);
  };
  ok(await menuOn(8), 'a tap on the Lóð on its head opens the round menu');
  await page.click('#buildMenu [data-do="remove"]');
  await page.waitForFunction(() => !('busy' in document.getElementById('build').dataset), null, { timeout: 20000 }).catch(() => {});
  await page.click('#test');
  await settled(page, 'hall');
  await leads(final.steps.top);
  await holdUntil(page, 'tilt', '#measure .m-tilt.held, #measure .m-tilt.tipped');
  const heldChip = await page.locator('#measure .m-tilt.held b').waitFor({ timeout: 8000 }).then(() => page.locator('#measure .m-tilt.held b').textContent(), () => null);
  ok(heldChip === `${TOP} ★` && await page.locator('#measure .m-tilt.tipped').count() === 0 && await leads(final.done),
    `the Lóð off its head: it holds at the top – the meter shows "${heldChip}" in gold and Hannes says "${final.done}"`);
  const finalDone = await doneCard();
  ok(finalDone.every(Boolean) && await page.locator('#lessonWhy .w-final').isVisible() && (await page.locator('#lessonWhy .nb-page').textContent()).includes(`${TOP} ★`),
    `its card opens by itself: the weight comes down, and his tries as bars end with "${TOP} ★" (${finalDone})`);
  const firstTry = (await fromSave(page, learned, l => !!l?.pages?.some(p => p.l === 'c3-final')))?.pages?.find(p => p.l === 'c3-final');
  ok(!!firstTry && firstTry.g === 'holds' && firstTry.r <= TOP, `the notebook keeps his guess beside the first try (it tipped at ${firstTry?.r})`);
  await page.click('#lessonWhy [data-act="ok"]');
  ok(await page.locator('#lessonWhy:not([hidden]) .w-medal').isVisible() && (await page.locator('#lessonWhy').textContent()).includes(T.lessons.chapters.grunnur.name)
    && (await page.locator('#lessonWhy').textContent()).includes(T.lessons.chapterDone), 'Flott: the chapter\'s own card – a medal, "Sterkur grunnur"');
  const medal = await page.evaluate(() => {
    const seen = el => { const r = el?.getBoundingClientRect(); return !!r && r.width > 8 && r.height > 8 && getComputedStyle(el).visibility === 'visible'; };
    return [seen(document.querySelector('#lessonWhy .w-medal > g')), document.querySelectorAll('#lessonWhy .w-spark').length === 4, seen(document.querySelector('#lessonWhy [data-act="ok"] .icon'))];
  });
  ok(medal.every(Boolean), `the card shows the chapter's icon in the medal, four sparks round it and a tick on Flott! (${medal})`);
  await page.click('#lessonWhy [data-act="ok"]');
  await page.locator('#course:not([hidden])').waitFor({ timeout: 30000 }).catch(() => {});
  ok(await page.locator('#course [data-lesson="c3-final"].done').count() === 1, 'its Flott: back on the map, the Lokaverk ticked');
  const galileo = T.lessons['c7-drop'];
  ok(await page.locator('#course [data-lesson="c7-drop"] span').textContent() === station('c7-drop') && !!galileo,
    `the Moon and Mars are on the map after the strong base: its first station is number ${station('c7-drop')}`);
  await page.click('#course [data-lesson="c7-drop"]');
  await page.click('#lessonGo');
  await page.locator('#lessonGuess:not([hidden])').waitFor({ timeout: 30000 }).catch(() => {});
  ok(await page.locator('#lessonGuess [data-choice]').count() === 3, 'the drop tower: the guess card asks first – the heavy ball, the light one or together');
  await page.click('#lessonGuess [data-choice="heavy"]');
  ok(await leads(galileo.steps.drop) && await page.locator('#drive [data-hold="drop"]').isVisible() && !await asleep('#drive [data-hold="drop"]')
    && await asleep('#drive [data-hold="up"]') && await asleep('#gravity') && await page.locator('#measure .m-drop:not([hidden])').count() === 1,
    `then only the drop button is awake (the arrows and the planets sleep), the fall bars show, and Hannes leads: "${galileo.steps.drop}"`);
  const fallsBox = await page.locator('#measure .m-drop').boundingBox();
  ok(!!fallsBox && fallsBox.height <= 100 && fallsBox.y > page.viewportSize().height / 2, `the fall bars are small and down out of the way (${JSON.stringify(fallsBox)})`);
  await hold(page, 'drop', 300);
  const fell = (await fromSave(page, learned, l => !!l?.pages?.some(p => p.l === 'c7-drop')))?.pages?.find(p => p.l === 'c7-drop');
  ok(!!fell && fell.g === 'heavy' && fell.r === 'together' && await leads(galileo.done)
    && await page.locator('#measure .m-falls [data-world="earth"]:not(.none)').count() === 1,
    `one press: the carriage lifts both balls and lets go – they land together ("${fell?.r}" on the notebook page, Earth's fall bar), and Hannes says so`);
  const dropDone = await doneCard();
  ok(dropDone.every(Boolean) && await page.locator('#lessonWhy .nb-page').isVisible() && await page.locator('#lessonWhy .w-galileo').isVisible(),
    `its card opens by itself: the two balls falling side by side and his page (${dropDone})`);
  await page.click('#lessonWhy [data-act="ok"]');
  await page.locator('#course:not([hidden])').waitFor({ timeout: 30000 }).catch(() => {});
  ok(await page.locator('#course [data-lesson="c7-drop"].done').count() === 1, 'one Flott: back on the map, the drop ticked');
  const braking = T.lessons['c7-brake'];
  await page.click('#course [data-lesson="c7-brake"]');
  ok(await page.locator('#course [data-lesson="c7-brake"] span').textContent() === station('c7-brake'), `the braking lesson is station ${station('c7-brake')}, after the Moon jump`);
  await page.click('#lessonGo');
  await page.locator('#lessonGuess:not([hidden])').waitFor({ timeout: 30000 }).catch(() => {});
  ok(await page.locator('#lessonGuess [data-choice]').count() === 2, 'the braking straight: the guess card asks first – further on Earth or on Mars');
  await page.click('#lessonGuess [data-choice="earth"]');
  ok(await leads(braking.steps.slide) && !await asleep('#drive [data-hold="up"]') && await asleep('#gravity'),
    `the robot at the start of the straight, the arrows awake (the planets asleep), and Hannes leads: "${braking.steps.slide}"`);
  await holdTo(page, 'up', 2);                                 // (4 units on: far before the line, which is 14 units from the start)
  ok(await leads(braking.steps.line), `let go far before the line: Hannes says "${braking.steps.line}"`);
  await page.click('#reset');
  await holdTo(page, 'up', 7);                                 // (the line is 14 units – 7 squares – from the start: full speed, let go there)
  /**
   * The tape's count once it has unrolled: the chip shows with 1 and counts up a square every third of a second, so it is
   * read when it has held the same number for a second (null when no tape shows within 8 s).
   */
  const tapeCount = async () => {
    if (!await page.locator('#measure .m-tape:not([hidden]) b').waitFor({ state: 'attached', timeout: 8000 }).then(() => true, () => false)) return null;
    let count = '', since = Date.now();
    for (let waited = 0; waited < 10000 && Date.now() - since < 1000; waited += 100) {
      await page.waitForTimeout(100);
      const now = await page.locator('#measure .m-tape b').textContent();
      if (now !== count) { count = now; since = Date.now(); }
    }
    return count;
  };
  const earthTape = await tapeCount();
  ok(earthTape === '2' && await leads(T.lessons.steps.again), `start again, full speed and let go at the line: the tape from where he let go counts ${earthTape} squares on Earth`);
  await page.click('#reset');
  ok(await leads(T.lessons.steps.mars), 'start again: Hannes points at Mars');
  await pickPlanet(page, 'mars');
  ok(await leads(braking.steps.slide2), `on Mars: "${braking.steps.slide2}"`);
  await holdTo(page, 'up', 7);                                 // (the line is 14 units – 7 squares – from the start: full speed, let go there)
  const brakeDone = await doneCard();
  const marsTape = Number(await tapeCount());
  const slid = (await fromSave(page, learned, l => !!l?.pages?.some(p => p.l === 'c7-brake')))?.pages?.find(p => p.l === 'c7-brake');
  ok(marsTape >= 4 && !!slid && slid.g === 'earth' && slid.r === 'mars' && brakeDone.every(Boolean) && await page.locator('#lessonWhy .w-brake').isVisible(),
    `on Mars it slides ${marsTape} squares: the notebook keeps his guess (Earth) beside what happened (Mars), and the card opens – the Moon's robot slides into the wall`);
  await page.click('#lessonWhy [data-act="ok"]');
  await page.locator('#course:not([hidden])').waitFor({ timeout: 30000 }).catch(() => {});
  ok(await page.locator('#course [data-lesson="c7-brake"].done').count() === 1 && await page.locator('#lessonWhy:not([hidden]) .w-medal').count() === 0,
    'one Flott: back on the map, the braking ticked (no chapter card: its Lokaverk comes after it)');
  const hannesLab = T.lessons['c2-hannes'];
  ok(await page.locator('#course [data-lesson="c2-hannes"] span').textContent() === station('c2-hannes') && !!hannesLab,
    `the first programs are on the map after the bowling alley: its first station is number ${station('c2-hannes')}`);
  const labBefore = JSON.parse(await saveText()).lab;
  await page.click('#course [data-lesson="c2-hannes"]');
  await page.click('#lessonGo');
  await settled(page, 'lab');
  await page.locator('#lessonGuess:not([hidden])').waitFor({ timeout: 30000 }).catch(() => {});
  ok(await page.locator('body[data-place="lab"] #lab.on').count() === 1 && await page.locator('#lessonGuess [data-choice]').count() === 2,
    'Forritaðu Hannes opens in the lab: the guess card first – to the star, or into the crate?');
  await page.click('#lessonGuess [data-choice="goal"]');
  /** The kinds of the blocks in his row, in order (and a forward block's number). */
  const labRow = () => page.locator('#labRow .lb-block').evaluateAll(els => els.map(el => el.dataset.kind + (el.querySelector('.lb-n')?.textContent ?? '')));
  ok(await leads(hannesLab.steps.watch) && JSON.stringify(await labRow()) === '["forward2","forward2"]' && !await asleep('#labRun')
    && await asleep('#labBack') && await asleep('#labShelf') && await asleep('#labFlag') && await asleep('#labClear') && await asleep('#labBox [data-kind="forward"]'),
    `Hannes's row is laid (Áfram 2, Áfram 2), only ▶ is awake – the box, Hreinsa, the flag, the shelf and the way back sleep – and Hannes leads: "${hannesLab.steps.watch}"`);
  ok(await page.locator('#labBox [data-kind="forward"]').isHidden() && JSON.stringify(await labRow()) === '["forward2","forward2"]', 'a sleeping block is not in the box at all (it takes no room), so a tap cannot add it');
  await page.click('#labRun');
  await page.locator('#lab.busy').waitFor({ timeout: 8000 }).catch(() => {});
  await page.locator('#lab:not(.busy)').waitFor({ timeout: 30000 }).catch(() => {});
  ok(await leads(hannesLab.steps.oops) && await page.locator('#lab').getAttribute('data-square') !== '-2,1',
    `it drives straight on into the crate (it stopped on ${await page.locator('#lab').getAttribute('data-square')}): Hannes "${hannesLab.steps.oops}"`);
  ok(await leads(hannesLab.steps.fix) && !await asleep('#labBox [data-kind="left"]') && await asleep('#labBox [data-kind="say"]') && !await asleep('#labClear') && await asleep('#labShelf'),
    `then Hannes: "${hannesLab.steps.fix}" – the turns and Áfram in the box (say and wait sleep), Hreinsa awake, the shelf still asleep`);
  /** Drag from the middle of element `from` to the point (x, y) of the screen, the finger moving in steps. */
  const dragTo = async (from, x, y) => {
    const b = await page.locator(from).boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down();
    await page.mouse.move(x, y, { steps: 10 });
    await page.mouse.up();
  };
  const between = await page.locator('#labRow .lb-block').nth(1).boundingBox();
  await dragTo('#labBox [data-kind="left"]', between.x + 10, between.y + between.height / 2);
  ok(JSON.stringify(await labRow()) === '["forward2","left","forward2"]', `the turn dragged in between (${await labRow()})`);
  await page.click('#labRun');
  await page.locator('#lab.busy').waitFor({ timeout: 8000 }).catch(() => {});
  ok(await leads(hannesLab.done) && await page.locator('#lab').getAttribute('data-square') === '-2,1',
    `▶ from the start square again: round the corner onto the star (${await page.locator('#lab').getAttribute('data-square')}), and Hannes: "${hannesLab.done}"`);
  const turnDone = await doneCard();
  ok(turnDone.every(Boolean) && await page.locator('#lessonWhy .w-literal').isVisible() && await page.locator('#lessonWhy .nb-page').isVisible(),
    `its card opens by itself: the blocks lighting beside the path, and his page (${turnDone})`);
  const literal = (await fromSave(page, learned, l => !!l?.pages?.some(p => p.l === 'c2-hannes')))?.pages?.find(p => p.l === 'c2-hannes');
  ok(!!literal && literal.g === 'goal' && literal.r === 'crate', `the notebook: he guessed the star, it went into the crate (${JSON.stringify(literal)})`);
  ok(JSON.stringify(JSON.parse(await saveText()).lab) === JSON.stringify(labBefore), 'nothing of the lab was saved: no row for Hannes\'s robot, the shelf as it was');
  await page.click('#lessonWhy [data-act="ok"]');
  await page.locator('#course:not([hidden])').waitFor({ timeout: 30000 }).catch(() => {});
  ok(await page.locator('#course [data-lesson="c2-hannes"].done').count() === 1 && await page.locator('body[data-place="shop"]:not([data-lesson])').count() === 1,
    'one Flott: back in the workshop on the map, Forritaðu Hannes ticked');
  const arms = T.lessons['c5-arm'];
  ok(await page.locator('#course [data-lesson="c5-arm"] span').textContent() === station('c5-arm') && !!arms,
    `the crane is on the map after a strong base: Stuttur eða langur? is station ${station('c5-arm')}, after the right tool`);
  await page.click('#course [data-lesson="c5-arm"]');
  await page.click('#lessonGo');
  await settled(page, 'hall');
  await page.locator('#lessonGuess:not([hidden])').waitFor({ timeout: 30000 }).catch(() => {});
  ok(await page.locator('#lessonGuess [data-choice]').count() === 2, 'Stuttur eða langur? opens in the hall: the guess card first – which arm tips the robot over?');
  await page.click('#lessonGuess [data-choice="shortArm"]');
  ok(await leads(arms.steps.lift) && !await asleep('#drive [data-hold="open"]') && !await asleep('#drive [data-hold="armDown"]') && await asleep('#drive [data-hold="up"]'),
    `the claw and arm buttons are awake, the arrows sleep – Hannes: "${arms.steps.lift}"`);
  /** Open, arm down, close, arm up: a lift with the buttons. */
  const liftCrate = async () => { await hold(page, 'open', 1500); await hold(page, 'armDown', 3000); await hold(page, 'close', 1500); await hold(page, 'armUp', 4000); };
  await liftCrate();
  ok(await leads(arms.steps.held), `the short arm holds the crate up: "${arms.steps.held}"`);
  await settled(page, 'shop');
  ok(await leads(arms.steps.long) && await asleep('#test'), `the workshop opens on the tray, Prófa asleep: "${arms.steps.long}"`);
  const armSpot = (await sweepSockets(page, 'arm-long')).get('4:horn');
  if (armSpot) await page.mouse.move(...armSpot, { steps: 4 });
  ok(!!armSpot && await page.locator('#build').getAttribute('data-swap') === '5', 'the long arm held over the short one snaps into its place (data-swap)');
  await page.mouse.up();
  ok(await leads(T.lessons.steps.test) && !await asleep('#test'), `let go there: the long arm takes its place, the Gripur on its end – Prófa wakes: "${T.lessons.steps.test}"`);
  await page.click('#test');
  await settled(page, 'hall');
  ok(await leads(arms.steps.again), `in the hall again: "${arms.steps.again}"`);
  await liftCrate();
  const armDone = await doneCard();
  const armPage = (await fromSave(page, learned, l => !!l?.pages?.some(p => p.l === 'c5-arm')))?.pages?.find(p => p.l === 'c5-arm');
  ok(armDone.every(Boolean) && await page.locator('#lessonWhy .w-lever').isVisible() && !!armPage && armPage.g === 'shortArm' && armPage.r === 'longArm',
    `the long arm tips it over: the card opens by itself – the crate sliding out along the lever – and his page: he guessed short, the long one tipped (${JSON.stringify(armPage)})`);
  await page.click('#lessonWhy [data-act="ok"]');
  await page.locator('#course:not([hidden])').waitFor({ timeout: 30000 }).catch(() => {});
  ok(await page.locator('#course [data-lesson="c5-arm"].done').count() === 1, 'one Flott: back on the map, Stuttur eða langur? ticked');
  const flung1 = T.lessons['c6-first'];
  ok(await page.locator('#course [data-lesson="c6-first"] span').textContent() === station('c6-first') && !!flung1,
    `the thrower is on the map after the crane: its first station is number ${station('c6-first')}`);
  await page.click('#course [data-lesson="c6-first"]');
  await page.click('#lessonGo');
  await settled(page, 'hall');
  await page.locator('#lessonGuess:not([hidden])').waitFor({ timeout: 30000 }).catch(() => {});
  ok(await page.locator('#lessonGuess [data-choice]').count() === 2, 'Fyrsta kastið opens in the hall: the guess card first – straight ahead, or in an arc?');
  await page.click('#lessonGuess [data-choice="straight"]');
  ok(await leads(flung1.steps.throw) && await page.locator('#drive [data-hold="throw"]').isVisible() && !await asleep('#drive [data-hold="throw"]')
    && await asleep('#drive [data-hold="up"]'), `Hannes's robot has the big throw button, awake; the arrows sleep – Hannes: "${flung1.steps.throw}"`);
  await hold(page, 'throw', 200);
  ok(await leads(flung1.steps.arc), `it flies in an arc into the ring ahead: "${flung1.steps.arc}"`);
  ok(await leads(flung1.steps.again), `the ball beside the robot hops into the cup: "${flung1.steps.again}"`);
  await hold(page, 'throw', 200);
  const firstDone = await doneCard();
  const flung = (await fromSave(page, learned, l => !!l?.pages?.some(p => p.l === 'c6-first')))?.pages?.find(p => p.l === 'c6-first');
  ok(firstDone.every(Boolean) && await page.locator('#lessonWhy .w-fling').isVisible() && !!flung && flung.g === 'straight' && flung.r === 'arc',
    `two throws: the card opens by itself – an arc, forward and pulled down – and his page: he guessed straight, it flew in an arc (${JSON.stringify(flung)})`);
  await page.click('#lessonWhy [data-act="ok"]');
  await page.locator('#course:not([hidden])').waitFor({ timeout: 30000 }).catch(() => {});
  ok(await page.locator('#course [data-lesson="c6-first"].done').count() === 1, 'one Flott: back on the map, Fyrsta kastið ticked');
  const path = T.lessons['c9-path'];
  ok(await page.locator('#course [data-lesson="c9-path"] span').textContent() === station('c9-path') && !!path,
    `power is on the map after the Moon and Mars: its first station is number ${station('c9-path')}`);
  await page.click('#course [data-lesson="c9-path"]');
  await page.click('#lessonGo');
  await settled(page, 'hall');
  await page.locator('#lessonGuess:not([hidden])').waitFor({ timeout: 30000 }).catch(() => {});
  ok(await page.locator('#lessonGuess [data-choice]').count() === 2, 'Rafmagnsleiðin opens in the hall: the guess card first – everything stops, or the arm still works?');
  await page.click('#lessonGuess [data-choice="allStop"]');
  ok(await leads(path.steps.pull) && await page.locator('#drive .plug[data-group="1"]').isVisible() && await page.locator('#drive .plug[data-group="4"]').isHidden()
    && await page.locator('#drive .plug[data-group="6"]').isHidden() && await asleep('#drive [data-hold="up"]') && await asleep('#drive [data-hold="armUp"]'),
    `only the wheels' plug ring shows (the arm's and the claw's are hidden), the buttons sleep, and Hannes leads: "${path.steps.pull}"`);
  await page.click('#drive .plug[data-group="1"]');
  ok(await leads(path.steps.lift) && await page.locator('#drive .plug[data-group="1"]').isHidden() && !await asleep('#drive [data-hold="armDown"]'),
    `the plug is out: the rings go, the arm buttons wake, and Hannes: "${path.steps.lift}"`);
  await hold(page, 'up', 800);
  ok(Number(await page.locator('#odometer b').textContent()) === 0, 'the arrows: without the wheels\' cable the robot doesn\'t move');
  await hold(page, 'armDown', 1500);
  ok(await leads(path.steps.still), `the arm still moves – Hannes: "${path.steps.still}"`);
  ok(await leads(path.steps.plug) && await page.locator('#drive .plug[data-group="1"].out').isVisible(), `then: "${path.steps.plug}" – the ring shows again, marked out`);
  await page.click('#drive .plug[data-group="1"]');
  ok(await leads(path.steps.drive), `plugged back in: "${path.steps.drive}"`);
  await hold(page, 'up', 1200);
  const pathDone = await doneCard();
  const pulled = (await fromSave(page, learned, l => !!l?.pages?.some(p => p.l === 'c9-path')))?.pages?.find(p => p.l === 'c9-path');
  ok(pathDone.every(Boolean) && await page.locator('#lessonWhy .w-path').isVisible() && !!pulled && pulled.g === 'allStop' && pulled.r === 'armGoes',
    `it drives: the card opens by itself – a pulse stopping at the pulled plug – and his page: he guessed everything stops, the arm still worked (${JSON.stringify(pulled)})`);
  await page.click('#lessonWhy [data-act="ok"]');
  await page.locator('#course:not([hidden])').waitFor({ timeout: 30000 }).catch(() => {});
  ok(await page.locator('#course [data-lesson="c9-path"].done').count() === 1, 'one Flott: back on the map, Rafmagnsleiðin ticked');
  // chapter 9's second station: the hill's marks – the guess, then only the low mark is awake (its round tap button over the
  // glowing tile), a tap sets the cart on it and the let-go button wakes, a press lets it roll down onto the sand and the
  // tape counts the squares; Hannes goes on to the top mark. Hætta puts everything back.
  const hillT = T.lessons['c9-hill'];
  ok(await page.locator('#course [data-lesson="c9-hill"] span').textContent() === station('c9-hill') && !!hillT, `the hill's marks are station ${station('c9-hill')}, after the power path`);
  await page.click('#course [data-lesson="c9-hill"]');
  await page.click('#lessonGo');
  await settled(page, 'hall');
  await page.locator('#lessonGuess:not([hidden])').waitFor({ timeout: 30000 }).catch(() => {});
  ok(await page.locator('#lessonGuess [data-choice]').count() === 2, 'Hærra upp, lengra opens in the hall: the guess card first – further, or just as far?');
  await page.click('#lessonGuess [data-choice="further"]');
  ok(await leads(hillT.steps.low) && await page.locator('#measure .m-mark[data-mark="0"]').isVisible() && !await asleep('#measure .m-mark[data-mark="0"]')
    && await asleep('#measure .m-mark[data-mark="1"]') && await asleep('#measure .m-mark[data-mark="2"]') && await asleep('#drive [data-hold="up"]') && await page.locator('#drive [data-hold="letgo"]').isHidden(),
    `only the low mark's tap button is awake (the others and the arrows sleep, no let-go button yet), and Hannes leads: "${hillT.steps.low}"`);
  await page.click('#measure .m-mark[data-mark="0"]');
  ok(await leads(hillT.steps.let) && await page.locator('#drive [data-hold="letgo"]').isVisible() && !await asleep('#drive [data-hold="letgo"]') && await asleep('#measure .m-mark[data-mark="0"]'),
    `a tap sets the cart on the mark: the let-go button wakes and Hannes points at it – "${hillT.steps.let}"`);
  await hold(page, 'letgo', 150);
  await page.locator('#measure .m-tape:not([hidden])').waitFor({ timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(1500);
  ok(await page.locator('#measure .m-tape b').textContent() === '1' && await page.locator('#drive [data-hold="letgo"]').isHidden() && await leads(hillT.steps.high) && !await asleep('#measure .m-mark[data-mark="2"]'),
    `it rolled down onto the sand: the tape counts 1 square, the let-go button goes, and Hannes goes on to the top mark – "${hillT.steps.high}"`);
  await page.click('#lessonBar [data-act="stop"]');
  await page.locator('body:not([data-lesson])').waitFor({ timeout: 8000 }).catch(() => {});
  await page.click('#courseOpen');
  const stack = T.lessons['c10-stack'];
  ok(await page.locator('#course [data-lesson="c10-stack"] span').textContent() === station('c10-stack') && !!stack,
    `the robot at work is on the map after power: its first station is number ${station('c10-stack')}`);
  await page.click('#course [data-lesson="c10-stack"]');
  await page.click('#lessonGo');
  await settled(page, 'lab');
  await page.locator('#lessonGuess:not([hidden])').waitFor({ timeout: 30000 }).catch(() => {});
  ok(await page.locator('#lessonGuess [data-choice]').count() === 2, 'Sjálfvirki staflarinn opens in the lab: the guess card first – on top of the other crate, or up in the air?');
  await page.click('#lessonGuess [data-choice="stack"]');
  ok(await leads(stack.steps.watch) && JSON.stringify(await labRow()) === '["arm","forward1","arm","forward2"]' && !await asleep('#labRun')
    && await asleep('#labBox [data-kind="arm"]') && await page.locator('#labBox [data-kind="claw"]').isHidden(),
    `Hannes's stacking row is laid (arm down, Áfram 1, arm forward, Áfram 2), only ▶ is awake, the forklift has no claw block – Hannes: "${stack.steps.watch}"`);
  await page.click('#labRun');
  await page.locator('#lab.busy').waitFor({ timeout: 8000 }).catch(() => {});
  await page.locator('#lab:not(.busy)').waitFor({ timeout: 30000 }).catch(() => {});
  ok(await leads(stack.steps.forgot), `the crate stays up in the air: Hannes "${stack.steps.forgot}"`);
  ok(await leads(stack.steps.fix) && !await asleep('#labBox [data-kind="arm"]') && await asleep('#labBox [data-kind="forward"]'),
    `then: "${stack.steps.fix}" – the arm block wakes in the box, Áfram sleeps`);
  await page.click('#labBox [data-kind="arm"]');
  ok(JSON.stringify(await labRow()) === '["arm","forward1","arm","forward2","arm"]', `a tap puts arm down at the end (${await labRow()})`);
  await page.click('#labRun');
  await page.locator('#lab.busy').waitFor({ timeout: 8000 }).catch(() => {});
  ok(await leads(stack.done), `▶ from the start square: the crate lands on the other one – Hannes: "${stack.done}"`);
  const stackDone = await doneCard();
  const stacked = (await fromSave(page, learned, l => !!l?.pages?.some(p => p.l === 'c10-stack')))?.pages?.find(p => p.l === 'c10-stack');
  ok(stackDone.every(Boolean) && await page.locator('#lessonWhy .w-stacker').isVisible() && !!stacked && stacked.g === 'stack' && stacked.r === 'up',
    `its card opens by itself – the moves as a strip – and his page: he guessed on top, Hannes's program left it up (${JSON.stringify(stacked)})`);
  await page.click('#lessonWhy [data-act="ok"]');
  await page.locator('#course:not([hidden])').waitFor({ timeout: 30000 }).catch(() => {});
  ok(await page.locator('#course [data-lesson="c10-stack"].done').count() === 1, 'one Flott: back on the map, Sjálfvirki staflarinn ticked');
  // Sendillinn (L68): the squares' names round the grid, three coloured squares; Hannes's program to the blue one
  // delivers the first parcel, then the red one glows for his own – a square short is "Næstum!", Áfram 4 delivers
  const courier = T.lessons['c10-courier'];
  await page.click('#course [data-lesson="c10-courier"]');
  await page.click('#lessonGo');
  await settled(page, 'lab');
  await page.locator('#lessonGuess:not([hidden])').waitFor({ timeout: 30000 }).catch(() => {});
  const letters = await pixels(page, 'cyan', [430, 85, 975, 150]);
  ok(await page.locator('#lessonGuess [data-choice]').count() === 3 && letters > 800,
    `Sendillinn opens in the lab: the letters A–I stand along the far edge (${letters} bright cyan pixels), the guess card asks which of three coloured squares`);
  await page.click('#lessonGuess [data-choice="red"]');
  ok(await leads(courier.steps.watch) && JSON.stringify(await labRow()) === '["forward3","right","forward2"]',
    `he guesses red; Hannes's row is laid (Áfram 3, right, Áfram 2) – "${courier.steps.watch}"`);
  await page.click('#labRun');
  await page.locator('#lab.busy').waitFor({ timeout: 8000 }).catch(() => {});
  await page.locator('#lab:not(.busy)').waitFor({ timeout: 30000 }).catch(() => {});
  ok(await leads(courier.steps.first) && await leads(courier.steps.one) && JSON.stringify(await labRow()) === '[]',
    `it stops on the blue square: "${courier.steps.first}" – then "${courier.steps.one}" from an empty row`);
  await page.waitForTimeout(800);
  const red = await pixels(page, 'red');
  ok(red > 400, `the red square glows on the grid (${red} red pixels)`);
  for (let i = 0; i < 3; i++) await page.click('#labBox [data-kind="forward"]');
  await page.click('#labRun');
  await page.locator('#lab.busy').waitFor({ timeout: 8000 }).catch(() => {});
  ok(await leads(T.lessons.steps.nearly), `Áfram 1 three times: a square short of red – "${T.lessons.steps.nearly}"`);
  await page.click('#labBox [data-kind="forward"]');
  await page.click('#labRun');
  await page.locator('#lab.busy').waitFor({ timeout: 8000 }).catch(() => {});
  ok(await leads(courier.steps.got) && await leads(courier.steps.two), `four: on the red square – "${courier.steps.got}", and on to the green one`);
  await page.click('#lessonBar [data-act="stop"]');
  await page.locator('body:not([data-lesson])').waitFor({ timeout: 8000 }).catch(() => {});
  await page.click('#courseOpen');
  // chapter 10's sharing lesson, in the hall with the Kastari: six balls into the two left bins, three in each – he guesses
  // with pictures of balls, throws three into the middle bin (the first throw goes there by itself), turns left a little and
  // throws three into the left one
  const shareT = T.lessons['c10-share'];
  ok(await page.locator('#course [data-lesson="c10-share"] span').textContent() === station('c10-share') && !!shareT,
    `sharing the balls is on the map between Mars and the dance: its station is number ${station('c10-share')}`);
  await page.click('#course [data-lesson="c10-share"]');
  await page.click('#lessonGo');
  await settled(page, 'hall');
  await page.locator('#lessonGuess:not([hidden])').waitFor({ timeout: 30000 }).catch(() => {});
  ok(await page.locator('#lessonGuess [data-choice]').count() === 3 && await page.locator('#lessonGuess [data-choice="n3"] svg circle').count() === 3,
    'Deilum boltunum opens in the hall: the guess card first – two, three or four balls in each bin, drawn as balls');
  await page.click('#lessonGuess [data-choice="n3"]');
  ok(await leads(shareT.steps.share) && await page.locator('#drive [data-hold="throw"]').isVisible() && !await asleep('#drive [data-hold="throw"]') && !await asleep('#drive [data-hold="left"]'),
    `the throw button and the arrows are awake – Hannes: "${shareT.steps.share}"`);
  for (let i = 0; i < 3; i++) { await hold(page, 'throw', 200); await page.waitForTimeout(5000); }
  await hold(page, 'left', 300);
  await page.waitForTimeout(800);
  for (let i = 0; i < 3; i++) { await hold(page, 'throw', 200); await page.waitForTimeout(5000); }
  ok(await leads(shareT.done), `three in each of the two bins: Hannes "${shareT.done}"`);
  const shareDone = await doneCard();
  const shared = (await fromSave(page, learned, l => !!l?.pages?.some(p => p.l === 'c10-share')))?.pages?.find(p => p.l === 'c10-share');
  ok(shareDone.every(Boolean) && await page.locator('#lessonWhy .w-deal').isVisible() && !!shared && shared.g === 'n3' && shared.r === 'n3',
    `its card opens by itself – balls dealt into two bins – and his page: he guessed three, three each (${JSON.stringify(shared)})`);
  await page.click('#lessonWhy [data-act="ok"]');
  await page.locator('#course:not([hidden])').waitFor({ timeout: 30000 }).catch(() => {});
  ok(await page.locator('#course [data-lesson="c10-share"].done').count() === 1, 'one Flott: back on the map, Deilum boltunum ticked');
  // chapter 5's seesaw (Vegasaltið), in the hall: Hannes's crates stand on the numbered seats; the guess card sits low (the beam
  // stays in sight), then Stoðir burt! – it tips to the left and the supports lift it back by themselves – a tap on the right's
  // seat 3 puts a crate on, supports out again: it holds level – done, with the card of dots
  const seesawT = T.lessons['c5-seesaw'];
  ok(await page.locator('#course [data-lesson="c5-seesaw"] span').textContent() === station('c5-seesaw') && !!seesawT,
    `the seesaw is on the map after the counterweight: its station is number ${station('c5-seesaw')}`);
  await page.click('#course [data-lesson="c5-seesaw"]');
  await page.click('#lessonGo');
  await settled(page, 'hall');
  await page.locator('#lessonGuess:not([hidden])').waitFor({ timeout: 30000 }).catch(() => {});
  ok(await page.locator('#lessonGuess [data-choice]').count() === 3 && await page.locator('#lessonGuess.low').count() === 1,
    'Vegasaltið opens in the hall: the guess card first, low on the screen (the beam stays in sight) – left down, right down or level');
  await page.click('#lessonGuess [data-choice="leftDown"]');
  const seatsShown = await page.locator('#seesaw .ss-put:visible').count();
  ok(await leads(seesawT.steps.out) && await page.locator('#seesawOut').isVisible() && !await asleep('#seesawOut') && seatsShown === 0,
    `Stoðir burt! is awake, the seats' taps sleep – Hannes: "${seesawT.steps.out}"`);
  await page.click('#seesawOut');
  ok(await leads(seesawT.steps.heavier) && await leads(seesawT.steps.level), `the beam tips and Hannes says "${seesawT.steps.heavier}" – then "${seesawT.steps.level}"`);
  await page.locator('#seesaw:not(.busy)').waitFor({ timeout: 10000 }).catch(() => {});   // (the supports lift it back level by themselves)
  ok(await page.locator('#seesaw .ss-put[data-seat="r3"]:visible').count() === 1 && await page.locator('#seesaw .ss-put[data-seat="l3"]:visible').count() === 0,
    'the supports are back: the right side seats take a tap, the left seats belong to Hannes');
  await page.click('#seesaw .ss-put[data-seat="r3"]');
  await page.click('#seesawOut');
  const seesawDone = await doneCard();
  const seesawPage = (await fromSave(page, learned, l => !!l?.pages?.some(p => p.l === 'c5-seesaw')))?.pages?.find(p => p.l === 'c5-seesaw');
  ok(seesawDone.every(Boolean) && await page.locator('#lessonWhy .w-equal').isVisible() && !!seesawPage && seesawPage.g === 'leftDown' && seesawPage.r === 'leftDown',
    `two crates against two on seat 3: level for 2 s – the card of dots opens by itself, and his page: he guessed left down, left went down (${JSON.stringify(seesawPage)})`);
  await page.click('#lessonWhy [data-act="ok"]');
  await page.locator('#course:not([hidden])').waitFor({ timeout: 30000 }).catch(() => {});
  ok(await page.locator('#course [data-lesson="c5-seesaw"].done').count() === 1, 'one Flott: back on the map, Vegasaltið ticked');
  // chapter 4's first station: Teiknarinn's pen sits between its wheels – Hannes's eight blocks draw a square on the
  // grid; his Aftur does it twice (half a square: "Næstum!"); its chooser set to 4 draws the whole square
  const squareT = T.lessons['c4-square'];
  ok(await page.locator('#course [data-lesson="c4-square"] span').textContent() === station('c4-square') && !!squareT,
    `the loops are on the map after the strong base: their first station is number ${station('c4-square')}`);
  await page.click('#course [data-lesson="c4-square"]');
  await page.click('#lessonGo');
  await settled(page, 'lab');
  await page.locator('#lessonGuess:not([hidden])').waitFor({ timeout: 30000 }).catch(() => {});
  ok(await page.locator('#lessonGuess [data-choice]').count() === 2, 'Ferningurinn opens in the lab: the guess card first – a square, or stairs?');
  await page.click('#lessonGuess [data-choice="stairs"]');
  ok(await leads(squareT.steps.watch) && JSON.stringify(await labRow()) === JSON.stringify(Array(4).fill(['forward1', 'right']).flat()) && !await asleep('#labRun')
    && await page.locator('#labBox [data-kind="forward"]').isHidden(),
    `Hannes's eight blocks are laid (⬆1 ↻, four times), only ▶ is awake – Hannes: "${squareT.steps.watch}"`);
  await page.click('#labRun');
  await page.locator('#lab.busy').waitFor({ timeout: 8000 }).catch(() => {});
  await page.locator('#lab:not(.busy)').waitFor({ timeout: 30000 }).catch(() => {});
  ok(await leads(squareT.steps.eight), `the pen between the wheels drew a square: Hannes "${squareT.steps.eight}"`);
  ok(await leads(squareT.steps.fold) && (await labRow())[0]?.startsWith('repeat') && !await asleep('#labBox [data-kind="repeat"]'),
    `then Hannes's Aftur is laid (it does ⬆1 ↻ twice) – "${squareT.steps.fold}"`);
  await page.click('#labRun');
  await page.locator('#lab.busy').waitFor({ timeout: 8000 }).catch(() => {});
  await page.locator('#lab:not(.busy)').waitFor({ timeout: 30000 }).catch(() => {});
  ok(await leads(T.lessons.steps.nearly), `twice: half a square – Hannes "${T.lessons.steps.nearly}"`);
  await page.click('#labRow [data-at="0"]');
  await page.click('#labChooser [data-times="4"]');
  await page.click('#labRun');
  await page.locator('#lab.busy').waitFor({ timeout: 8000 }).catch(() => {});
  ok(await leads(squareT.done), `Aftur 4: the whole square – Hannes: "${squareT.done}"`);
  const squareDone = await doneCard();
  const squared = (await fromSave(page, learned, l => !!l?.pages?.some(p => p.l === 'c4-square')))?.pages?.find(p => p.l === 'c4-square');
  ok(squareDone.every(Boolean) && await page.locator('#lessonWhy .w-loop').isVisible() && !!squared && squared.g === 'stairs' && squared.r === 'square',
    `its card opens by itself – eight blocks folding into one Aftur – and his page: he guessed stairs, the pen drew a square (${JSON.stringify(squared)})`);
  await page.click('#lessonWhy [data-act="ok"]');
  await page.locator('#course:not([hidden])').waitFor({ timeout: 30000 }).catch(() => {});
  ok(await page.locator('#course [data-lesson="c4-square"].done').count() === 1, 'one Flott: back on the map, Ferningurinn ticked');
  // chapter 8's first station (WRITTEN, NOT RUN – the job had no browser): Hannes's program turns the small wheels exactly
  // once – two squares on the tape – with the stripe on the tyre; the guess card comes first
  const turnT = T.lessons['c8-turn'];
  ok(await page.locator('#course [data-lesson="c8-turn"] span').textContent() === station('c8-turn') && !!turnT,
    `the wheels are on the map between the Moon and Mars and the power: their first station is number ${station('c8-turn')}`);
  await page.click('#course [data-lesson="c8-turn"]');
  await page.click('#lessonGo');
  await settled(page, 'hall');
  await page.locator('#lessonGuess:not([hidden])').waitFor({ timeout: 30000 }).catch(() => {});
  ok(await page.locator('#lessonGuess [data-choice]').count() === 3, 'Einn hringur: the guess card first – the small wheel, the big one or the same');
  await page.click('#lessonGuess [data-choice="wBig"]');
  ok(await leads(turnT.steps.roll) && !await asleep('#programs') && await asleep('#drive [data-hold="up"]'),
    `then only the program button is awake (the arrows sleep) – Hannes: "${turnT.steps.roll}"`);
  ok(await page.locator('#programPanel').isVisible() && await page.locator('#programPanel .pg-card').count() === 1,
    'the lesson opens his program row by itself (he only taps ▶)');
  await page.click('#programGo');
  ok(await leads(turnT.steps.sq2), `▶ rolls the small wheels one turn: the tape reads two squares – Hannes "${turnT.steps.sq2}"`);
  ok(await leads(turnT.steps.swap), `then the workshop: "${turnT.steps.swap}"`);
  await page.click('#lessonBar [data-act="stop"]');
  await page.locator('body:not([data-lesson])').waitFor({ timeout: 8000 }).catch(() => {});
  await page.click('#courseOpen');
  await page.click('#course .panel-x');
  await page.click('#test');
  await settled(page, 'hall');
  await page.click('#toolbox');
  ok(await page.locator('#measure [data-tool="tape"]').isVisible() && await page.locator('#measure [data-tool="clock"]').isVisible()
    && await page.locator('#measure [data-tool="table"]').isVisible(),
    'after the lessons the tape, the stopwatch and the tilt table stay in the hall: a kit button for each');
  await tool(page, '#measure [data-tool="table"]');
  ok(await page.locator('#measure [data-tool="table"][aria-pressed="true"]').count() === 1 && await page.locator('#drive [data-hold="tilt"]').isVisible()
    && await page.locator('#measure .m-tilt:not([hidden])').count() === 1, 'a tap puts the tilt table out: its button and its meter');
  await hold(page, 'tilt', 1500);
  ok(Number(await page.locator('#measure .m-tilt b').textContent()) >= 2, 'held, the table tilts');
  await tool(page, '#measure [data-tool="table"]');
  ok(await page.locator('#drive [data-hold="tilt"]').isHidden() && await page.locator('#measure .m-tilt').isHidden(), 'a tap puts it away again');
  await tool(page, '#measure [data-tool="drop"]');
  ok(await page.locator('#measure [data-tool="drop"][aria-pressed="true"]').count() === 1 && await page.locator('#drive [data-hold="drop"]').isVisible()
    && await page.locator('#measure .m-drop:not([hidden])').count() === 1, 'the drop tower stays too: a tap puts it out – its button and its fall bars');
  await tool(page, '#measure [data-tool="drop"]');
  ok(await page.locator('#drive [data-hold="drop"]').isHidden() && await page.locator('#measure .m-drop').isHidden(), 'a tap puts it away again');
  await tool(page, '#measure [data-tool="clock"]');
  ok(await page.locator('#measure [data-tool="clock"][aria-pressed="true"]').count() === 1 && await page.locator('#measure .m-clock:not([hidden])').count() === 1,
    'a tap puts the stopwatch out');
  ok((await codes(page)).length === 0 && consoleErrors(page).length === 0, `the course: no error codes or console errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);
  await page.context().close();

  // 28. the lab (Tæknistofan, D-106): "Forrita" opens it with his robot on the grid and the box of blocks. A tap puts
  //     a block at the end of his row, a drag puts one between two (it floats above the finger), a block dragged up out
  //     of the row goes in the bin; a tap on a block opens its chooser (2 squares). The flag is planted on a square;
  //     ▶ runs the row – the running block lights gold, a trail grows behind the robot – and at the end Hannes says
  //     how the guess went. The row is saved with the robot's id and is there again after a reload
  {                                                                   // (its own names, apart from the sections above)
    page = await newPage(browser, { date: QUIET_DAY });
    await seed(page, url, {});
    await start(page);
    await page.click('#labOpen');
    await settled(page, 'lab');
    ok((await codes(page)).length === 0 && consoleErrors(page).length === 0 && await page.locator('#lab.on').count() === 1,
      `"Forrita" opens the lab with its blocks, no error codes or console errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);
    ok(await page.locator('#hannesText').textContent() === T.hannesSays.labTip, 'Hannes says how it works');
    /** The kinds of the blocks in his row, in order (and a forward block's number). */
    const row = () => page.locator('#labRow .lb-block').evaluateAll(els => els.map(el => el.dataset.kind + (el.querySelector('.lb-n')?.textContent ?? '')));
    for (const kind of ['forward', 'right', 'forward']) await page.click(`#labBox [data-kind=${kind}]`);
    ok(JSON.stringify(await row()) === '["forward1","right","forward1"]', `a tap puts a block at the end of his row (${await row()})`);
    /** Drag from the middle of element `from` to the point (x, y) of the screen, the finger moving in steps. */
    const drag = async (from, x, y) => {
      const b = await page.locator(from).boundingBox();
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
      await page.mouse.down();
      await page.mouse.move(x, y, { steps: 10 });
      await page.mouse.up();
    };
    const second = await page.locator('#labRow .lb-block').nth(1).boundingBox();
    await drag('#labBox [data-kind=say]', second.x + 10, second.y + second.height / 2);
    ok(JSON.stringify(await row()) === '["forward1","say","right","forward1"]', `a block dragged between two goes there (${await row()})`);
    const said = await page.locator('#labRow .lb-block').nth(1).boundingBox();
    await drag('#labRow .lb-block >> nth=1', said.x + said.width / 2, said.y - 220);
    ok(JSON.stringify(await row()) === '["forward1","right","forward1"]', `a block dragged up out of the row goes in the bin (${await row()})`);
    await page.click('#labRow .lb-block >> nth=0');
    ok(await page.locator('#labChooser').isVisible() && await page.locator('#labChooser [data-squares]').count() === 5, 'a tap on a block opens its chooser: 1 … 5 squares');
    await page.click('#labChooser [data-squares="2"]');
    ok(JSON.stringify(await row()) === '["forward2","right","forward1"]' && await page.locator('#labChooser').isHidden(), `"2" makes it go 2 squares (${await row()})`);
    await page.click('#labFlag');
    ok(await page.locator('#labFlag').getAttribute('aria-pressed') === 'true' && await page.locator('#hannesText').textContent() === T.hannesSays.labPick,
      'the flag: Hannes asks where it will stop');
    await page.mouse.click(640, 330);                                   // a square on the grid, in front of the robot
    ok(await page.locator('#labFlag').getAttribute('aria-pressed') === 'false', 'a tap on a square plants the flag');
    await page.click('#labRun');
    await page.waitForTimeout(1200);
    ok(await page.locator('#lab.busy').count() === 1 && await page.locator('#labRow .lb-lit').count() === 1, '▶ runs it: the running block lights gold');
    await page.locator('#lab:not(.busy)').waitFor({ timeout: 30000 }).catch(() => {});
    const results = ['labRight', 'labSlid', 'labNear', 'labMiss'].map(k => T.hannesSays[k]), told = await page.locator('#hannesText').textContent();
    ok(await page.locator('#lab.busy').count() === 0 && results.includes(told), `at the end Hannes says how the guess went ("${told}")`);
    const labShot = await page.screenshot();
    ok(labShot.length > 100000, `the lab is drawn (screenshot ${Math.round(labShot.length / 1024)} KB)`);
    /** The lab's programs in the save (by robot id: here only the starter robot's). */
    const saved = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)).lab?.programs ?? null, KEY);
    const programs = await fromSave(page, saved, p => p.starter?.length === 3);
    ok(JSON.stringify(programs) === JSON.stringify({ starter: [{ b: 'forward', squares: 2 }, { b: 'turn', dir: 'right', amount: 'quarter' }, { b: 'forward', squares: 1 }] }),
      `his row is saved with his robot's id (${JSON.stringify(programs)})`);
    await page.click('#labHome');
    await page.click('#labBack');
    await settled(page, 'shop');
    ok(await page.locator('#lab.on').count() === 0 && await page.locator('#labOpen').isVisible(), '"Verkstæði" goes back to the workshop');
    await page.reload();
    await waitReady(page);
    await start(page);
    await page.click('#labOpen');
    await settled(page, 'lab');
    ok(JSON.stringify(await row()) === '["forward2","right","forward1"]', `after a reload his row is there again (${await row()})`);
    ok((await codes(page)).length === 0 && consoleErrors(page).length === 0, `the lab: no error codes or console errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);
    await page.context().close();
  }

  // 28b. a long program, on an iPad and on phones (upright and sideways): Ofurheili remembers 20 blocks, his row holds 15
  //      – the map over the row shows 15 blocks and 5 empty places; a drag along the map scrolls the row to its end, a
  //      finger's sideways slide on the row scrolls it back (the blocks stay in their order); on the phones nothing
  //      overlaps, every button is ≥ 72 px and no text under 16 px. On the upright phone (the fewest blocks on the screen) ▶ runs it and
  //      the row follows the running block – it is on the screen all the way; then the row is filled to 20, and a 21st
  //      block is not taken: the row shakes and Hannes says the brain remembers no more. Forritin mín with 12 programs
  //      opens on every size: on the phones nothing overlaps there either (buttons ≥ 72 px, text ≥ 16 px)
  for (const [width, height] of [[1180, 820], [844, 390], [915, 412], [390, 844]]) {
    const size = `${width}×${height}`, phone = width < 1000;
    page = await newPage(browser, { width, height, touch: phone, date: QUIET_DAY });
    const long = { ...freshState(), robots: [{ ...BUILDS.superBrain(), id: 'r000', name: 'Prufa' }] };
    long.lab.programs.r000 = sampleRow(15);
    long.lab.shelf = sampleShelf(12);
    await seed(page, url, { [KEY]: JSON.stringify(long) });
    await start(page);
    await page.click('#labOpen');
    await settled(page, 'lab');
    await page.waitForFunction(() => document.getAnimations().every(a => a.playState !== 'running' || a.effect.getComputedTiming().iterations === Infinity), null, { timeout: 5000 }).catch(() => {});
    if (phone) {                                                        // (the phone's rules: on an iPad Hannes's name tag sits on his orb)
      const p = await layoutProblems(page);
      ok(p.length === 0, `${size} the lab with 15 blocks: buttons whole, ≥ 72 px, not overlapping; text ≥ 16 px${p.length ? ` (${p.slice(0, 4).join('; ')})` : ''}`);
    }
    /** The map's mini tiles by kind, the row's scroll, how far it can scroll, and its blocks in order. */
    const lab = () => page.evaluate(() => {
      const row = document.getElementById('labRow'), minis = [...document.querySelectorAll('#labMap i')];
      return { blocks: minis.filter(i => i.dataset.kind !== 'slot').length, places: minis.length, at: row.scrollLeft, end: row.scrollWidth - row.clientWidth,
        order: [...row.querySelectorAll('.lb-block')].map(b => b.dataset.kind).join(), map: document.getElementById('labMap').checkVisibility({ visibilityProperty: true }) };
    });
    const first = await lab();
    ok(first.blocks === 15 && first.places === 20 && first.map && first.at === 0 && first.end > 0,
      `${size}: the map shows the 15 blocks and the 5 places left; the row starts at its beginning (${JSON.stringify({ ...first, order: undefined })})`);
    const map = await page.locator('#labMap').boundingBox();
    await page.mouse.move(map.x + 10, map.y + map.height / 2);
    await page.mouse.down();
    await page.mouse.move(map.x + map.width - 4, map.y + map.height / 2, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(600);
    const dragged = await lab();
    ok(dragged.at >= dragged.end - 2, `${size}: a drag along the map scrolls the row to its end (${dragged.at} of ${dragged.end})`);
    const from = await page.evaluate(() => {      // the middle of the last block on the screen (a slide may start on a block), else of the row
      const row = document.getElementById('labRow').getBoundingClientRect();
      const r = [...document.querySelectorAll('#labRow .lb-block')].map(b => b.getBoundingClientRect()).filter(b => b.left >= row.left && b.right <= row.right).at(-1) ?? row;
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x + 250, from.y + 6, { steps: 10 });
    await page.mouse.up();
    await page.waitForTimeout(1500);
    const slid = await lab();
    ok(slid.at < dragged.at - 200 && slid.order === first.order, `${size}: a sideways slide on the row scrolls it back, the blocks stay in order (${dragged.at} → ${slid.at})`);
    if (width === 390) {
      await page.click('#labRun');
      let seen = 0, highest = -1, out = '';
      for (let t = 0; t < 120 && await page.locator('#lab.busy').count(); t++) {
        const now = await page.evaluate(() => {
          const lit = document.querySelector('#labRow .lb-lit'), row = document.getElementById('labRow').getBoundingClientRect();
          if (!lit) return null;
          const r = lit.getBoundingClientRect();
          return { i: Number(lit.dataset.at), in: r.left >= row.left - 2 && r.right <= row.right + 2, mini: !!document.querySelector('#labMap i.lb-lit') };
        });
        if (now) {
          seen++;
          highest = Math.max(highest, now.i);
          if (!now.in || !now.mini) out ||= `block ${now.i} ${now.in ? '' : 'off the screen'} ${now.mini ? '' : 'not lit on the map'}`;
        }
        await page.waitForTimeout(250);
      }
      ok(seen > 10 && highest === 14 && !out, `${size}: ▶ runs all 15, the row follows: the running block is always on the screen and lit on the map (${seen} looks, last block ${highest}${out ? `; ${out}` : ''})`);
      for (let i = 0; i < 5; i++) await page.click('#labBox [data-kind=left]');
      ok((await lab()).blocks === 20, `${size}: the row fills to Ofurheili's 20`);
      await page.click('#labBox [data-kind=right]');
      ok((await lab()).blocks === 20 && await page.locator('#labRow.lb-full').count() === 1 && await page.locator('#hannesText').textContent() === T.hannesSays.labFull,
        `${size}: a 21st block is not taken – the row shakes, Hannes says "${T.hannesSays.labFull}"`);
    }
    await page.click('#labShelf');
    await page.waitForTimeout(500);
    const cards = await page.locator('#shelf .ps-card').count();
    const shelfProblems = phone ? await layoutProblems(page) : [];
    ok(cards === 12 && await page.locator('#shelf .gr-count').textContent() === '12 / 12' && shelfProblems.length === 0,
      `${size}: Forritin mín shows his 12 programs as path cards${phone ? ', nothing overlaps, every button ≥ 72 px' : ''} (${cards} cards${shelfProblems.length ? `; ${shelfProblems.slice(0, 4).join('; ')}` : ''})`);
    await page.click('#shelf .ps-close');
    ok((await codes(page)).length === 0 && consoleErrors(page).length === 0, `${size}: the long row causes no error codes or console errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);
    await page.context().close();
  }

  // 28c. a row longer than the brain's memory is kept whole (nothing he made is lost): 80 blocks saved for the starter
  //      robot (Heili: 12) – all 80 are in the row, the 68 past its memory dimmed; ▶ runs only the first 12, the red line
  //      after them pulses and Hannes says the brain's number ("Ég man bara 12!", D-119) – again on the next ▶; a change
  //      to a block keeps all 80 in the save
  {
    page = await newPage(browser, { date: QUIET_DAY });
    const longer = freshState();
    longer.lab.programs.starter = sampleRow(80);
    await seed(page, url, { [KEY]: JSON.stringify(longer) });
    await start(page);
    await page.click('#labOpen');
    await settled(page, 'lab');
    const counts = () => page.evaluate(() => ({ all: document.querySelectorAll('#labRow .lb-block').length, over: document.querySelectorAll('#labRow .lb-over').length, minis: document.querySelectorAll('#labMap i').length }));
    const c = await counts();
    ok(c.all === 80 && c.over === 68 && c.minis === 80, `80 saved blocks with Heili: all in the row, 68 waiting dimmed, 80 on the map (${JSON.stringify(c)})`);
    await page.click('#labRun');
    await page.waitForTimeout(300);
    const forgets = fill(T.hannesSays.labMemory, { n: 12 });
    /** The red line's pulse (on the row and on the map): how many are pulsing. */
    const pulsing = () => page.locator('#labRow .lb-end.lb-pulse, #labMap i[data-end].lb-pulse').count();
    ok(await page.locator('#hannesText').textContent() === forgets && await pulsing() === 2, `▶ with a row too long: the red line pulses, Hannes says "${forgets}"`);
    await page.click('#labRun');                                        // ■
    await page.evaluate(() => { for (const el of document.querySelectorAll('.lb-pulse')) el.classList.remove('lb-pulse'); });
    await page.click('#hannesChip');                                    // (he folds the line away)
    await page.click('#labRun');
    await page.waitForTimeout(300);
    ok(await page.locator('#hannesChip.show').count() === 1 && await page.locator('#hannesText').textContent() === forgets && await pulsing() === 2, 'and again on the next ▶ (the line folded away before): every time');
    let most = -1;
    for (let t = 0; t < 160 && await page.locator('#lab.busy').count(); t++) {
      most = Math.max(most, await page.evaluate(() => Number(document.querySelector('#labRow .lb-lit')?.dataset.at ?? -1)));
      await page.waitForTimeout(200);
    }
    ok(await page.locator('#lab.busy').count() === 0 && most === 11, `only the first 12 run (the last lit: block ${most + 1})`);
    await page.click('#labRow .lb-block >> nth=0');
    await page.click('#labChooser [data-squares="2"]');
    const kept = await fromSave(page, () => page.evaluate(key => JSON.parse(localStorage.getItem(key)).lab.programs.starter, KEY), p => p?.[0]?.squares === 2);
    ok(kept?.length === 80, `a change to a block keeps all 80 in the save (${kept?.length})`);
    ok((await codes(page)).length === 0 && consoleErrors(page).length === 0, `the over-long row: no error codes or console errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);
    await page.context().close();
  }

  // 28d. Hreinsa, Forritin mín, Bíða and the way home (owner, 5 Dec): he lays ⬆ ↻ ⏳ and makes the wait 2 seconds; Hreinsa
  //      sweeps the whole row away at once (the row in the save is empty, the swept row waits in the shelf's bin) and
  //      the broom turns into ↶, which brings it all back; Vista puts the row on a card with its path picture; Hreinsa
  //      again (it is on a card: the bin stays empty), a tap on the card loads it back; ▶ runs it – the wait block stays
  //      lit about 2 s while the robot stands still – and the start-square button puts the robot back on its square
  {
    page = await newPage(browser, { date: QUIET_DAY });
    await seed(page, url, {});
    await start(page);
    await page.click('#labOpen');
    await settled(page, 'lab');
    /** The kinds of the blocks in his row and their numbers (squares or seconds). */
    const row = () => page.locator('#labRow .lb-block').evaluateAll(els => els.map(el => el.dataset.kind + (el.querySelector('.lb-n')?.textContent ?? '')).join());
    /** The lab in the save: this robot's row, how many cards and how many in the bin. */
    const saved = () => page.evaluate(key => { const lab = JSON.parse(localStorage.getItem(key)).lab; return { row: lab.programs.starter?.length ?? -1, shelf: lab.shelf.length, bin: lab.bin.length }; }, KEY);
    for (const kind of ['forward', 'right', 'wait']) await page.click(`#labBox [data-kind=${kind}]`);
    await page.click('#labRow .lb-block >> nth=2');
    ok(await page.locator('#labChooser [data-seconds]').count() === 5, 'a tap on the wait block opens its chooser: 1 … 5 seconds');
    await page.click('#labChooser [data-seconds="2"]');
    ok(await row() === 'forward1,right,wait2', `⬆ ↻ ⏳ in his row, the wait 2 seconds (${await row()})`);
    await page.click('#labClear');
    await page.waitForTimeout(900);
    const swept = await fromSave(page, saved, v => v.row === 0);
    ok(await row() === '' && await page.locator('#labClear.lb-undo').count() === 1 && swept.bin === 1,
      `Hreinsa sweeps the whole row away at once, the broom becomes ↶, the row waits in the shelf's bin (${JSON.stringify(swept)})`);
    await page.click('#labClear');
    const undone = await fromSave(page, saved, v => v.row === 3);
    ok(await row() === 'forward1,right,wait2' && await page.locator('#labClear.lb-undo').count() === 0 && undone.bin === 0,
      `↶ brings the whole row back, and it leaves the bin (${await row()}, ${JSON.stringify(undone)})`);
    await page.click('#labShelf');
    ok(await page.locator('#shelf').isVisible() && await page.locator('#shelf .ps-card').count() === 0, 'Forritin mín opens, no cards yet');
    await page.click('#shelf [data-save]');
    const card = page.locator('#shelf .ps-card');
    ok(await card.count() === 1 && await card.getAttribute('aria-pressed') === 'true' && await card.locator('polyline.ps-trail').count() === 1
      && await card.locator('.ps-dots i').count() === 3 && await page.locator('#hannesText').textContent() === T.hannesSays.labSaved,
      `Vista puts his row on a card (gold: it holds his row) with its path picture and 3 dots; Hannes: "${await page.locator('#hannesText').textContent()}"`);
    await page.click('#shelf [data-save]');
    ok(await card.count() === 1 && await page.locator('#hannesText').textContent() === T.hannesSays.labHad, 'Vista again: no second card, Hannes says it is saved already');
    await page.click('#shelf .ps-close');
    await page.click('#labClear');
    await page.waitForTimeout(900);
    const cleared = await fromSave(page, saved, v => v.row === 0);
    ok(await row() === '' && cleared.shelf === 1 && cleared.bin === 0, `Hreinsa on a row a card holds: empty row, nothing in the bin (${JSON.stringify(cleared)})`);
    await page.click('#labShelf');
    await page.click('#shelf [data-i="0"]');
    const loaded = await fromSave(page, saved, v => v.row === 3);
    ok(await row() === 'forward1,right,wait2' && await page.locator('#shelf').isHidden() && loaded.row === 3
      && await page.locator('#hannesText').textContent() === T.hannesSays.labLoaded,
      `a tap on the card loads it into his row and the shelf closes; Hannes: "${await page.locator('#hannesText').textContent()}"`);
    await page.click('#labRun');
    const lit = [];
    for (let t = 0; t < 150 && (t < 5 || await page.locator('#lab.busy').count()); t++) {
      lit.push({ at: Date.now(), i: await page.evaluate(() => Number(document.querySelector('#labRow .lb-lit')?.dataset.at ?? -1)) });
      await page.waitForTimeout(100);
    }
    const waited = lit.filter(l => l.i === 2), held = waited.length ? waited.at(-1).at - waited[0].at : 0;
    ok(held > 1500 && held < 4000, `▶: the wait block stays lit about 2 s (${held} ms)`);
    const ran = await page.locator('#lab').getAttribute('data-square');
    await page.click('#labHome');
    await page.waitForTimeout(400);
    ok(ran === '0,2' && await page.locator('#lab').getAttribute('data-square') === '0,3',
      `the run ends a square ahead (${ran}); the start-square button puts the robot back on the start square (${await page.locator('#lab').getAttribute('data-square')})`);
    ok((await codes(page)).length === 0 && consoleErrors(page).length === 0, `Hreinsa, the shelf and Bíða: no error codes or console errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);
    await page.context().close();
  }

  // 28e. the step button (chapter 2's prize, D-127): before chapter 2 is won the lab has no step button, not even in
  //      Villuveiðar; he plays Villuveiðar (Hannes's program pushes the crates, he fixes the number by the trail) – its
  //      chapter card shows the step button's icon beside its words. In the lab the step button stands beside ▶ and
  //      Hannes says what it is, pointing at it. His row ⬆ ↻ ⬆ ⏳ ⬆: three taps light three blocks one by one – each runs,
  //      the robot waits, the next block glows; a tap while a block moves is not counted – then ▶ runs the rest and the
  //      robot stops on the same square as ▶ straight through. On phones (sideways and upright) and iPads the button
  //      is whole, ≥ 72 px and overlaps nothing
  {
    page = await newPage(browser, { date: QUIET_DAY });
    await seed(page, url, {});
    await start(page);
    /** Wait until Hannes says `line` (true), or give up after 10 s (false). */
    const leads = line => page.waitForFunction(text => document.querySelector('#hannesText')?.textContent === text, line, { timeout: 20000 }).then(() => true, () => false);
    /** True when the step button is on the screen (shown and awake). */
    const stepShown = () => page.locator('#labStep').evaluate(el => el.checkVisibility({ visibilityProperty: true }));
    await page.click('#labOpen');
    await settled(page, 'lab');
    ok(!await stepShown(), 'before chapter 2 is won the lab has no step button');
    await page.click('#labBack');
    await settled(page, 'shop');
    const bugs = T.lessons['c2-bugs'];
    await page.click('#courseOpen');
    await page.click('#course [data-lesson="c2-bugs"]');
    await page.click('#lessonGo');
    await settled(page, 'lab');
    await page.locator('#lessonGuess:not([hidden])').waitFor({ timeout: 30000 }).catch(() => {});
    await page.click('#lessonGuess [data-choice="crate"]');
    ok(await leads(bugs.steps.watch) && !await stepShown(), `Villuveiðar opens in the lab without the step button; Hannes: "${bugs.steps.watch}"`);
    await page.click('#labRun');
    await page.locator('#lab[data-run="run"]').waitFor({ timeout: 8000 }).catch(() => {});
    await page.locator('#lab[data-run="idle"]').waitFor({ timeout: 30000 }).catch(() => {});
    ok(await leads(bugs.steps.fix), `Hannes's program pushes the crates; then: "${bugs.steps.fix}"`);
    await page.click('#labRow .lb-block >> nth=2');
    await page.click('#labChooser [data-squares="1"]');
    await page.click('#labRun');
    const fixed = await page.locator('#lessonWhy:not([hidden])').waitFor({ timeout: 30000 }).then(() => true, () => false);
    ok(fixed && await page.locator('#lab').getAttribute('data-square') === '1,1', `the last Áfram made 1: on the star (${await page.locator('#lab').getAttribute('data-square')}), the card opens`);
    await page.click('#lessonWhy [data-act="ok"]');
    const prize = await page.locator('#lessonWhy:not([hidden]) .l-prize .icon').waitFor({ timeout: 8000 }).then(() => true, () => false);
    ok(prize && await page.locator('#lessonWhy .w-medal').isVisible() && (await page.locator('#lessonWhy .l-prize').textContent()) === T.lessons.chapters.forritin.card,
      `the chapter's card: the medal, and the step button's icon beside "${T.lessons.chapters.forritin.card}"`);
    await page.click('#lessonWhy [data-act="ok"]');
    await page.locator('#course:not([hidden])').waitFor({ timeout: 30000 }).catch(() => {});
    await page.click('#course .panel-x');
    await page.click('#labOpen');
    await settled(page, 'lab');
    ok(await stepShown() && await leads(T.hannesSays.labStepTip), `now the step button stands beside ▶, and Hannes: "${T.hannesSays.labStepTip}"`);
    for (const kind of ['forward', 'right', 'forward', 'wait', 'forward']) await page.click(`#labBox [data-kind=${kind}]`);
    /** The lab now: what runs (data-run), the lit block, the block that glows next. */
    const now = () => page.evaluate(() => ({
      run: document.getElementById('lab').dataset.run,
      lit: Number(document.querySelector('#labRow .lb-lit')?.dataset.at ?? -1),
      next: Number(document.querySelector('#labRow .lb-next')?.dataset.at ?? -1),
    }));
    /** Tap the step button (force: a tap while a block moves goes through to what is under it, as a finger's would), and watch until the robot waits again: the blocks lit on the way (seen). */
    const tap = async (twice = false) => {
      await page.click('#labStep', { force: true });
      if (twice) { await page.waitForTimeout(150); await page.click('#labStep', { force: true }); }
      const lit = new Set();
      for (let t = 0; t < 150; t++) {
        const n = await now();
        if (n.lit >= 0) lit.add(n.lit);
        if (n.run === 'wait' && lit.size) return { ...n, seen: [...lit] };
        await page.waitForTimeout(60);
      }
      return { ...await now(), seen: [...lit] };
    };
    const taps = [await tap(), await tap(true), await tap()];
    ok(taps.every((t, i) => t.seen.join() === String(i) && t.run === 'wait' && t.next === i + 1),
      `three taps light three blocks one by one: each runs, the robot waits, the next block glows (a second tap while a block moves is not counted) (${JSON.stringify(taps)})`);
    await page.click('#labRun');
    const rest = new Set();
    for (let t = 0; t < 200; t++) {
      const n = await now();
      if (n.lit >= 0) rest.add(n.lit);
      if (n.run === 'idle') break;
      await page.waitForTimeout(60);
    }
    const stepped = await page.locator('#lab').getAttribute('data-square');
    ok([...rest].join() === '3,4' && stepped === '2,2', `▶ runs the rest straight through (${[...rest]}) and the robot stops on ${stepped}`);
    await page.click('#labHome');
    await page.click('#labRun');
    await page.locator('#lab[data-run="run"]').waitFor({ timeout: 8000 }).catch(() => {});
    await page.locator('#lab[data-run="idle"]').waitFor({ timeout: 30000 }).catch(() => {});
    ok(await page.locator('#lab').getAttribute('data-square') === stepped, `▶ straight through from the start square stops on the same square (${await page.locator('#lab').getAttribute('data-square')})`);
    ok((await codes(page)).length === 0 && consoleErrors(page).length === 0, `the step button: no error codes or console errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);
    await page.context().close();
    const won = { ...freshState(), robots: [starterRobotData()] };
    won.learning.lessons['c2-bugs'] = { t: 1, d: '2026-12-05' };
    for (const [width, height] of [[1180, 820], [1024, 768], [844, 390], [390, 844]]) {
      const size = `${width}×${height}`, phone = width < 1000;
      page = await newPage(browser, { width, height, touch: phone, date: QUIET_DAY });
      await seed(page, url, { [KEY]: JSON.stringify(won) });
      await start(page);
      await page.click('#labOpen');
      await settled(page, 'lab');
      await page.waitForFunction(() => document.getAnimations().every(a => a.playState !== 'running' || a.effect.getComputedTiming().iterations === Infinity), null, { timeout: 5000 }).catch(() => {});
      const box = await page.locator('#labStep').boundingBox();
      const clash = await page.evaluate(() => {
        const step = document.getElementById('labStep').getBoundingClientRect();
        return ['#labRun', '#labBox', '#lab .lb-prog', '#labFlag', '#labClear', '#hannes'].filter(s => {
          const r = document.querySelector(s)?.getBoundingClientRect();
          return r && r.width && step.left < r.right && step.right > r.left && step.top < r.bottom && step.bottom > r.top;
        });
      });
      const p = phone ? await layoutProblems(page) : [];
      ok(!!box && box.width >= 72 && box.height >= 72 && box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height && !clash.length && !p.length,
        `${size}: the step button is whole on the screen, ${Math.round(box?.width)} px, overlapping nothing${clash.length ? ` (${clash})` : ''}${p.length ? ` (${p.slice(0, 4).join('; ')})` : ''}`);
      await page.context().close();
    }
  }

  // 28f. his programs in the test hall (hall-program): with programs on his shelf the hall has a program button; a tap
  //      opens his cards (path pictures) with ▶, the first one gold; a tap chooses another, ▶ runs it from where the robot
  //      stands – the strip shows its blocks, the running one lit, the robot drives (the squares meter counts), ■ stops
  //      it and the cards come back; run again, an arrow pressed stops it at once and drives instead. A robot he has a
  //      row for in the lab gets that row as its first card. On the iPad and on phones (sideways and upright) the button
  //      and the open panel are whole, ≥ 72 px, overlapping nothing. No error codes
  for (const [width, height] of [[1180, 820], [844, 390], [390, 844]]) {
    const size = `${width}×${height}`, phone = width < 1000;
    page = await newPage(browser, { width, height, touch: phone, date: QUIET_DAY });
    const saved = freshState();
    saved.lab.shelf = sampleShelf(3);
    saved.lab.programs.starter = [{ b: 'forward', squares: 2 }, { b: 'repeat', times: 2, body: [{ b: 'turn', dir: 'left', amount: 'quarter' }] }];
    await seed(page, url, { [KEY]: JSON.stringify(saved) });
    await start(page);
    await page.click('#test');
    await settled(page, 'hall');
    /** What the program panel shows: hidden, its state, how many cards, the chosen one. */
    const panel = () => page.evaluate(() => { const p = document.getElementById('programPanel'); return { open: !p.hidden, state: p.dataset.state, cards: Number(p.dataset.cards), chosen: Number(p.dataset.chosen) }; });
    await page.click('#toolbox');
    ok(await page.locator('#programs').isVisible() && !(await panel()).open, `${size}: the hall has the program button, its cards closed`);
    await tool(page, '#programs');
    let p = await panel();
    ok(p.open && p.cards === 4 && p.chosen === 0 && await page.locator('#programPanel .pg-card[aria-pressed=true] polyline.ps-trail').count() === 1,
      `${size}: a tap opens his cards – his row for this robot first, then the shelf's 3 – the first gold, each its path picture (${JSON.stringify(p)})`);
    if (phone) {
      const problems = await layoutProblems(page);
      ok(problems.length === 0, `${size}: the open program row: buttons whole, ≥ 72 px, not overlapping; text ≥ 16 px${problems.length ? ` (${problems.slice(0, 4).join('; ')})` : ''}`);
    }
    await page.click('#programPanel .pg-card >> nth=1');
    ok((await panel()).chosen === 1, `${size}: a tap chooses another card`);
    const before = await squares(page);
    await page.click('#programGo');
    await page.waitForFunction(was => Number(document.getElementById('odometer').dataset.squares) > was, before, { timeout: 15000 }).catch(() => {});
    p = await panel();
    ok(p.state === 'run' && await page.locator('#programPanel .pg-row .lb-lit').count() === 1, `${size}: ▶ runs it: the strip shows its blocks, the running one lit (${JSON.stringify(p)})`);
    await page.click('#programGo');
    await page.waitForTimeout(300);
    const driven = await squares(page);
    ok((await panel()).state === 'pick' && driven > before, `${size}: ■ stops it, the cards come back – it drove ${driven - before} squares`);
    await page.click('#programPanel .pg-card >> nth=0');
    await page.click('#programGo');
    await page.waitForTimeout(800);
    ok((await panel()).state === 'run', `${size}: his row from the lab runs too`);
    await holdDrive(page, 'left', 400);
    await page.waitForTimeout(300);
    ok((await panel()).state === 'pick', `${size}: an arrow pressed stops the program at once (the arrows take over)`);
    ok((await codes(page)).length === 0 && consoleErrors(page).length === 0, `${size}: programs in the hall: no error codes or console errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);
    await page.context().close();
  }

  // 28f2. the seesaw (playground): his row – two left turns, forward 5 past the garden, a right turn, forward 5 and 5 –
  //       runs in the hall from the start pad: the robot drives up the seesaw's low end and tips it over; Hannes says
  //       what happened (his line for the seesaw). No error codes
  {
    page = await newPage(browser, { width: 1180, height: 820, date: QUIET_DAY });
    const saved = freshState();
    saved.lab.shelf = sampleShelf(1);
    saved.lab.programs.starter = [
      { b: 'turn', dir: 'left', amount: 'quarter' }, { b: 'turn', dir: 'left', amount: 'quarter' }, { b: 'forward', squares: 5 },
      { b: 'turn', dir: 'right', amount: 'quarter' }, { b: 'forward', squares: 5 }, { b: 'forward', squares: 5 },
    ];
    await seed(page, url, { [KEY]: JSON.stringify(saved) });
    await start(page);
    await page.click('#test');
    await settled(page, 'hall');
    await tool(page, '#programs');
    await page.click('#programGo');
    const tipped = await page.waitForFunction(t => document.getElementById('hannesText').textContent === t, T.hannesSays.seesaw, { timeout: 20000 }).then(() => true, () => false);
    ok(tipped, `the seesaw: his row drives the robot up its low end and tips it – Hannes: "${await page.locator('#hannesText').textContent()}"`);
    ok((await codes(page)).length === 0 && consoleErrors(page).length === 0, `the seesaw: no error codes or console errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);
    await page.context().close();
  }

  // 28g. Aftur in the lab (D-131): a tap on Aftur, then on ⬆ and ↻ – they go inside it (the row ends with it); a tap on
  //      its head opens its chooser 2 … 9 with dots, "4" makes it four; a ↺ dragged from the box onto its end goes in
  //      too, and dragged out again past its end it leaves it; ▶ runs it – a block inside lights, the head's dots count
  //      the rounds – and four rounds of ⬆ ↻ drive a closed square: the robot stops on the start square again. The row
  //      in the save holds the Aftur with its blocks. On an iPad and an upright phone
  for (const [width, height] of [[1180, 820], [390, 844]]) {
    const size = `${width}×${height}`, phone = width < 1000;
    page = await newPage(browser, { width, height, touch: phone, date: QUIET_DAY });
    await seed(page, url, {});
    await start(page);
    await page.click('#labOpen');
    await settled(page, 'lab');
    /** His row as the page shows it: each cell's kind and place ('repeat@0', 'forward@0.0', 'end@0.2' …). */
    const row = () => page.locator('#labRow > :not(.lb-slot)').evaluateAll(els => els.map(el => `${el.dataset.kind ?? (el.classList.contains('lb-loopEnd') ? 'end' : 'hole')}@${el.dataset.at}`).join());
    await page.click('#labBox [data-kind=repeat]');
    ok(await row() === 'repeat@0,hole@0.0,end@0.0', `${size}: a tap puts an empty Aftur in his row, a hole inside it (${await row()})`);
    await page.click('#labBox [data-kind=forward]');
    await page.click('#labBox [data-kind=right]');
    ok(await row() === 'repeat@0,forward@0.0,right@0.1,end@0.2', `${size}: ⬆ and ↻ tapped go inside it (${await row()})`);
    await page.click('#labRow [data-at="0"]');
    ok(await page.locator('#labChooser [data-times]').count() === 8, `${size}: a tap on its head opens its chooser: 2 … 9`);
    await page.click('#labChooser [data-times="4"]');
    /** Drag from the middle of element `from` to the point (x, y) of the screen, the finger pulling it up first (a row block moved sideways slides the row). */
    const drag = async (from, x, y) => {
      const b = await page.locator(from).boundingBox(), cx = b.x + b.width / 2, cy = b.y + b.height / 2;
      await page.mouse.move(cx, cy);
      await page.mouse.down();
      await page.mouse.move(cx, cy - 50, { steps: 5 });
      await page.mouse.move(x, y, { steps: 12 });
      await page.mouse.up();
    };
    const end = await page.locator('#labRow .lb-loopEnd').boundingBox();
    await drag('#labBox [data-kind=left]', end.x + 2, end.y + end.height / 2);
    ok(await row() === 'repeat@0,forward@0.0,right@0.1,left@0.2,end@0.3', `${size}: a ↺ dragged onto its end goes in, at its end (${await row()})`);
    const after = await page.locator('#labRow .lb-loopEnd').boundingBox();
    await drag('#labRow [data-at="0.2"]', after.x + after.width + 70, after.y + after.height / 2);
    ok(await row() === 'repeat@0,forward@0.0,right@0.1,end@0.2,left@1', `${size}: dragged out past its end it leaves it (${await row()})`);
    await page.locator('#labRow [data-at="1"]').evaluate(el => el.scrollIntoView({ inline: 'center', block: 'nearest' }));
    const out = await page.locator('#labRow [data-at="1"]').boundingBox();
    await drag('#labRow [data-at="1"]', out.x + out.width / 2, out.y - 220);
    ok(await row() === 'repeat@0,forward@0.0,right@0.1,end@0.2', `${size}: and up out of the row into the bin (${await row()})`);
    await page.click('#labRun');
    let inside = 0, rounds = 0;
    for (let t = 0; t < 120 && (t < 4 || await page.locator('#lab.busy').count()); t++) {
      const now = await page.evaluate(() => ({ lit: document.querySelector('#labRow .lb-lit')?.dataset.at ?? '', dots: document.querySelectorAll('#labRow .lb-head .lb-rounds i.on').length }));
      if (now.lit.startsWith('0.')) inside++;
      rounds = Math.max(rounds, now.dots);
      await page.waitForTimeout(150);
    }
    const stop = await page.locator('#lab').getAttribute('data-square');
    ok(inside > 5 && rounds === 4 && stop === '0,3', `${size}: ▶ runs it – the blocks inside light (${inside} looks), its dots count to ${rounds}, the closed square ends on the start square (${stop})`);
    const kept = await fromSave(page, () => page.evaluate(key => JSON.parse(localStorage.getItem(key)).lab.programs.starter, KEY), r => r?.[0]?.b === 'repeat');
    ok(JSON.stringify(kept) === JSON.stringify([{ b: 'repeat', times: 4, body: [{ b: 'forward', squares: 1 }, { b: 'turn', dir: 'right', amount: 'quarter' }] }]), `${size}: the save holds the Aftur with its blocks (${JSON.stringify(kept)})`);
    if (phone) {
      const problems = await layoutProblems(page);
      ok(problems.length === 0, `${size}: the lab with an Aftur: buttons whole, ≥ 72 px, not overlapping${problems.length ? ` (${problems.slice(0, 4).join('; ')})` : ''}`);
    }
    ok((await codes(page)).length === 0 && consoleErrors(page).length === 0, `${size}: Aftur: no error codes or console errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);
    await page.context().close();
  }

  //     The Pennaarmur (src/sim/pen.js, src/gfx/ink.js): a robot with a pen arm has the pen block in its box; its row
  //     "pen down, ↻, ⬆ 2" draws a pink line on the grid, the start-square button takes it away again; in the hall the pen
  //     button shows (the pen down), and a tap lifts it
  {
    page = await newPage(browser, { date: QUIET_DAY });
    const pens = { ...freshState(), robots: [{ ...BUILDS.penCar(), id: 'r000', name: 'Prufa' }] };
    pens.lab.programs.r000 = [{ b: 'pen', down: true }, { b: 'turn', dir: 'right', amount: 'quarter' }, { b: 'forward', squares: 2 }];   // (across the picture: the camera looks from behind)
    await seed(page, url, { [KEY]: JSON.stringify(pens) });
    await start(page);
    await page.click('#labOpen');
    await settled(page, 'lab');
    ok(await page.locator('#labBox [data-kind=pen]').isVisible() && await page.locator('#labRow [data-kind=pen]').count() === 1, 'a robot with a pen arm: the pen block is in the box and in his row');
    const before = await pixels(page, 'pink');
    await page.click('#labRun');
    await page.waitForTimeout(800);
    await page.locator('#lab:not(.busy)').waitFor({ timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(400);
    const drawn = await pixels(page, 'pink');
    await page.click('#labHome');
    await page.waitForTimeout(600);
    const cleared = await pixels(page, 'pink');
    ok(drawn > before + 150 && cleared < before + 60, `pen down, ↻, ⬆ 2: a pink line on the grid; the start square takes it away (${before} → ${drawn} → ${cleared} pink pixels)`);
    await page.click('#labBack');
    await settled(page, 'shop');
    await page.click('#test');
    await settled(page, 'hall');
    ok(await page.locator('#pen').isVisible() && await page.locator('#pen').getAttribute('aria-pressed') === 'true', 'in the hall the pen button shows, the pen down');
    await page.click('#pen');
    ok(await page.locator('#pen').getAttribute('aria-pressed') === 'false', 'a tap lifts it');
    ok((await codes(page)).length === 0 && consoleErrors(page).length === 0, `the pen: no error codes or console errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);
    await page.context().close();
  }

  // 28h. the theatre (Leikhúsið, D-053): the red curtain button in the lab's corner opens it and the show begins by
  //      itself – the curtains open, the spots find the robots (his robot and Hannes's) and they play Hannes's duet (the
  //      first show he ever sees, D-175); at the end the curtains close, Hannes says the stage is his now (the first show is
  //      remembered in the save) and the gold ▶ plays it again; the back button goes to the lab
  {
    page = await newPage(browser, { date: QUIET_DAY });
    await seed(page, url, {});
    await start(page);
    await page.click('#labOpen');
    await settled(page, 'lab');
    ok(await page.locator('#labTheatre').isVisible(), 'the lab has the theatre button');
    ok(await page.locator('#labBox [data-kind="arm"]').isVisible() && await page.locator('#labBox [data-kind="claw"]').isVisible(), 'free play from the start: the starter robot box has the arm and claw blocks (what the theatre shows he can build)');
    await page.click('#labTheatre');
    await settled(page, 'theatre');
    /** The show's part (the theatre's buttons say it: data-part). */
    const part = () => page.locator('#theatre').getAttribute('data-part');
    /** Wait until the show is in part `name` (`ms`: what a quiet PC needs; the wait counts drawn frames). */
    const reach = (name, ms) => reachShowPart(page, name, ms * 0.06);      // (the times are what a quiet PC needs; the wait counts drawn frames, 60 a second)
    ok(await page.locator('#theatre.on').count() === 1 && ['dark', 'opening'].includes(await part()), `the show begins by itself, the curtains still shut (${await part()})`);
    ok(await reach('opening', 5000), 'the curtains open');
    ok(await reach('playing', 20000), `the spots find the robots and they play (${await part()})`);
    const stage = await page.screenshot();
    ok(stage.length > 100000, `the stage is drawn (screenshot ${Math.round(stage.length / 1024)} KB)`);
    ok(await reach('bowing', 50000) && await reach('over', 10000) && await page.locator('#theatreAgain').isVisible(), `they bow, the curtains close and the gold ▶ comes up (${await part()})`);
    await page.waitForFunction(line => document.getElementById('hannesText')?.textContent === line, T.hannesSays.theatreHandOver, { timeout: 5000 }).catch(() => {});
    ok(await page.locator('#hannesText').textContent() === T.hannesSays.theatreHandOver, `after the duet Hannes says the stage is his now (${await page.locator('#hannesText').textContent()})`);
    ok(await page.evaluate(k => JSON.parse(localStorage.getItem(k)).theatre?.seen, KEY) === true, 'the first show is remembered in the save');
    await page.click('#theatreAgain');
    ok(await page.locator('#theatreAgain').isHidden() && ['dark', 'opening'].includes(await part()), `▶ plays the show again (${await part()})`);
    await page.click('#theatreBack');
    await settled(page, 'lab');
    ok(await page.locator('#theatre').count() === 0 && await page.locator('#lab.on').count() === 1, 'the back button goes to the lab (the theatre\'s buttons are gone)');
    ok((await codes(page)).length === 0 && consoleErrors(page).length === 0, `the theatre: no error codes or console errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);
    await page.context().close();
  }

  // 28i. the theatre's guard (D-151): his row drives his robot off the front of the stage – the robot is stopped by the rim,
  //      carried back to its mark, Hannes says why (once), and the show ends well: bow, curtains close, ▶
  {
    page = await newPage(browser, { date: QUIET_DAY });
    const dash = { ...freshState() };
    dash.lab.programs.starter = dashRow();
    dash.theatre.seen = true;                        // (he has seen Hannes's duet: his own row plays now)
    await seed(page, url, { [KEY]: JSON.stringify(dash) });
    await start(page);
    await page.click('#labOpen');
    await settled(page, 'lab');
    await page.click('#labTheatre');
    await settled(page, 'theatre');
    const reachPart = (name, ms) => reachShowPart(page, name, ms * 0.06);
    const said = () => page.locator('#hannesText').textContent();
    const guardLines = [T.hannesSays.theatreWall, T.hannesSays.theatreCorner, T.hannesSays.theatreStuck];
    ok(await reachPart('playing', 15000), 'the show plays his row');
    await page.waitForFunction(lines => lines.includes(document.getElementById('hannesText')?.textContent), guardLines, { timeout: 25000 }).catch(() => {});
    ok(guardLines.includes(await said()), `the robot ran into the rim: Hannes says why (${await said()})`);
    ok(await reachPart('bowing', 30000) && await reachPart('over', 12000) && await page.locator('#theatreAgain').isVisible(), 'and the show ends well: they bow, the curtains close, the gold ▶ comes up');
    ok((await codes(page)).length === 0 && consoleErrors(page).length === 0, `the guard: no error codes or console errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);
    await page.context().close();
  }

  // 28j. the chooser is easy to find: every block of his row that has something to choose (a number, a line, where the
  //      arm goes, open or close) wears a gold tab on its top edge – a turn, which has nothing to choose, none; the first
  //      block with a number says "tap the block to change it" and the first arm or claw "tap the block to choose",
  //      pointing at it, once; after he has chosen something himself (two squares, the arm up, the claw closed) they stay
  //      quiet after a reload; and his program with the arm up and the claw closed plays on the theatre's stage
  {
    page = await newPage(browser, { date: QUIET_DAY });
    const seen = freshState();
    seen.theatre.seen = true;                          // (he has seen Hannes's duet: his own row plays now)
    await seed(page, url, { [KEY]: JSON.stringify(seen) });
    await start(page);
    await page.click('#labOpen');
    await settled(page, 'lab');
    const said = () => page.locator('#hannesText').textContent();
    await page.click('#labBox [data-kind="forward"]');
    ok(await said() === T.hannesSays.blockTip, `the first block with a number: Hannes says "${T.hannesSays.blockTip}"`);
    await page.click('#labBox [data-kind="right"]');
    await page.click('#labBox [data-kind="arm"]');
    ok(await said() === T.hannesSays.partBlockTip, `the first arm block: "${T.hannesSays.partBlockTip}"`);
    for (const kind of ['claw', 'wait']) await page.click(`#labBox [data-kind="${kind}"]`);
    await page.waitForTimeout(700);                    // (the last block pops in: its size settles)
    const tabs = await page.locator('#labRow .lb-block').evaluateAll(els => els.map(el => ({ kind: el.dataset.kind, tab: el.querySelector('.lb-pick')?.getBoundingClientRect().width ?? 0, block: el.getBoundingClientRect().width })));
    ok(tabs.map(t => t.kind).join() === 'forward,right,arm,claw,wait' && tabs.filter(t => t.kind !== 'right').every(t => t.tab >= 24 && t.tab < t.block) && tabs.find(t => t.kind === 'right').tab === 0,
      `the forward, arm, claw and wait blocks wear the tab, the turn doesn't (${tabs.map(t => `${t.kind} ${Math.round(t.tab)}`)})`);
    await page.click('#labRow [data-kind="forward"]');
    await page.click('#labChooser [data-squares="2"]');
    await page.click('#labRow [data-kind="arm"]');
    await page.click('#labChooser [data-to="up"]');
    await page.click('#labRow [data-kind="claw"]');
    await page.click('#labChooser [data-open="false"]');
    const program = await fromSave(page, () => page.evaluate(k => JSON.parse(localStorage.getItem(k)).lab.programs.starter, KEY), p => p?.some(b => b.b === 'claw' && b.open === false));
    ok(JSON.stringify(program.filter(b => b.b === 'arm' || b.b === 'claw')) === JSON.stringify([{ b: 'arm', to: 'up' }, { b: 'claw', open: false }]),
      `the arm up and the claw closed, set in their choosers (${JSON.stringify(program.filter(b => b.b === 'arm' || b.b === 'claw'))})`);
    const known = await fromSave(page, () => page.evaluate(k => JSON.parse(localStorage.getItem(k)).help.done, KEY), d => d?.blockTip && d?.partBlockTip === 2);
    ok(known?.blockTip === 1 && known?.partBlockTip === 2, `the save counts that he chose himself (${JSON.stringify(known)})`);
    await page.reload();
    await waitReady(page);
    await start(page);
    await page.click('#labOpen');
    await settled(page, 'lab');
    await page.click('#labBox [data-kind="say"]');
    ok(![T.hannesSays.blockTip, T.hannesSays.partBlockTip].includes(await said()), `after a reload, with a new block, Hannes keeps quiet about the choosers ("${await said()}")`);
    await page.click('#labTheatre');
    await settled(page, 'theatre');
    ok(await reachShowPart(page, 'playing', 900) && await reachShowPart(page, 'over', 3000) && await page.locator('#theatreAgain').isVisible(), 'the show plays his row with the arm up and the claw closed to its end');
    ok((await codes(page)).length === 0 && consoleErrors(page).length === 0, `the choosers: no error codes or console errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);
    await page.context().close();
  }

  // 29. the letter hunt (src/ui/egg.js): six glowing letters hide around the game, each tapped in its place as a child
  //     would find it – a short turn of the camera in the workshop (the parts rack), the paint panel's corner, the top of
  //     the garage shelf, in the test hall beside the crate tower and behind the garden's flowers (the camera turned),
  //     glinting behind a desk screen in the lab. Nothing shows of the hunt before the first find; then each find is saved
  //     at once, the holder under Hannes lights its letter and Hannes is delighted; a found letter is gone from its
  //     place. The sixth: the card opens and the name unfolds into its six words (fireworks, the fanfare), "Mála" takes
  //     him to the workshop's paint screen on the new paint (with its star), which paints the robot. After a reload all
  //     is kept, and a tap on the full holder plays the name again. A lesson puts the holder to sleep. The holder and
  //     the card are whole on the screen, every button 72 px or more, on the iPad and on phones. No error codes.
  {
    page = await newPage(browser, { date: QUIET_DAY });
    await seed(page, url, {});
    await start(page);
    await page.waitForTimeout(1500);
    /** The letters found, as the save has them (waits for the game's short save delay). */
    const found = async () => { await page.waitForTimeout(500); return page.evaluate(k => JSON.parse(localStorage.getItem(k) ?? 'null')?.egg.found ?? [], KEY); };
    /**
     * Turn the camera in small steps (a drag high on the screen, clear of the robot's plug rings) until the button over
     * 3D letter `id` shows, still, and nothing lies over its middle; true when it did. After each drag the camera glides
     * on for a second or more, so the button is watched until it
     * holds still – or stays away for good – before the next drag turns the view further.
     */
    const lookFor = async (id, step, steps) => {
      /** Where the button over the letter is now ([x, y]), or null while it isn't there or something lies over its middle. */
      const where = () => page.evaluate(want => {
        const el = document.querySelector('.egg-spot[data-letter=' + want + ']'), r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
        return !el.hidden && document.elementFromPoint(x, y) === el ? [x, y] : null;
      }, id);
      for (let i = 0; i <= steps; i++) {
        let before = null, away = 0;
        for (let look = 0; look < 16 && away < 6; look++) {      // (up to 4 s of the glide; 1½ s with nothing there: turn on)
          await page.waitForTimeout(250);
          const at = await where();
          if (at && before && Math.hypot(at[0] - before[0], at[1] - before[1]) < 6) return true;
          away = at ? 0 : away + 1;
          before = at;
        }
        await turnCamera(page, step);
      }
      return false;
    };
    /**
     * Tap what `selector` finds (a letter) and wait until letter `id` is saved; true when it was (false, not a crash, when the
     * letter isn't there to tap). Forced: the camera may still glide a hair, and a finger doesn't wait for a button to hold
     * still – the tap lands where the button is, and a letter something covers is not saved.
     */
    const tapLetter = async (selector, id) => {
      if (!await page.click(selector, { force: true, timeout: 5000 }).then(() => true, () => false)) return false;
      return page.waitForFunction(([k, want]) => JSON.parse(localStorage.getItem(k) ?? 'null')?.egg.found.includes(want), [KEY, id], { timeout: 5000 }).then(() => true, () => false);
    };
    /** The letters the holder shows lit. */
    const lit = () => page.locator('#eggHolder i.got').evaluateAll(els => els.map(e => e.dataset.letter).join(''));
    ok(await page.locator('#eggHolder').isHidden() && (await found()).length === 0, 'before the first find nothing of the hunt shows');

    ok(await lookFor('m', 60, 8), 'M: a short turn of the camera in the workshop shows the letter on the parts rack, a button over it');
    ok(await tapLetter('.egg-spot[data-letter=m]', 'm'), 'a tap on it saves the find at once');
    const glad = await page.locator('#hannesText').textContent();
    await page.waitForTimeout(1300);                       // (the letter flies into the holder)
    ok(await page.locator('#eggHolder').isVisible() && await lit() === 'm' && glad === T.hannesSays.eggFirst, `the holder appears with M lit (${await lit()}), Hannes: "${glad}"`);
    const holderBox = await page.locator('#eggHolder').boundingBox();
    ok(holderBox.height >= 72 && holderBox.width >= 72, `the holder is a full-size touch target (${Math.round(holderBox.width)}×${Math.round(holderBox.height)})`);
    await page.waitForTimeout(600);
    ok(!(await page.locator('.egg-spot[data-letter=m]').isVisible()), 'a found letter is gone from its place');

    await page.click('#paintOpen');
    await page.waitForTimeout(600);
    ok(await page.locator('.egg-letter[data-letter=u]').isVisible(), 'U glints at the paint panel\'s corner');
    ok(await tapLetter('.egg-letter[data-letter=u]', 'u') && (await page.locator('.egg-letter[data-letter=u]').isHidden()), 'a tap finds U, and it is gone');
    ok(await page.locator('#paint [data-key="' + EGG_PAINT + '"]').count() === 0, 'the hunt\'s paint is not in the panel yet');
    await page.click('#paintOpen');
    await page.click('#garageOpen');
    await page.waitForTimeout(800);
    ok(await page.locator('.egg-letter[data-letter=s]').isVisible(), 'S sits on top of the garage shelf');
    ok(await tapLetter('.egg-letter[data-letter=s]', 's'), 'a tap finds S');
    await page.click('#garageOpen');
    await page.waitForTimeout(1300);
    ok(await lit() === 'mus', `the holder lights each letter in its place (${await lit()})`);

    await page.click('#test');
    await settled(page, 'hall');
    ok(await lookFor('a', -60, 12), 'A: in the test hall a turn of the camera shows it beside the crate tower');
    ok(await tapLetter('.egg-spot[data-letter=a]', 'a'), 'a tap finds A');
    ok(await page.locator('#eggHolder').isVisible(), 'in the hall the holder shows while the letter flies in');
    ok(await lookFor('g', -60, 16), 'G: turned further, behind the garden\'s flowers');
    ok(await tapLetter('.egg-spot[data-letter=g]', 'g'), 'a tap finds G');
    await page.waitForTimeout(1300);
    ok(await page.locator('#hannesText').textContent() === T.hannesSays.eggLast, 'five found: Hannes says one is left');
    await page.click('#back');
    await settled(page, 'shop');

    await page.click('#labOpen');
    await settled(page, 'lab');
    ok(await lookFor('n', -50, 8), 'N: in the lab it glints behind a desk screen');
    ok(await tapLetter('.egg-spot[data-letter=n]', 'n'), 'a tap finds N: the sixth');
    await page.waitForFunction(() => document.getElementById('eggCard').classList.contains('open'), null, { timeout: 8000 }).catch(() => {});
    const words = await page.locator('#eggCard .h-word').evaluateAll(els => els.map(e => e.firstChild.textContent + e.lastChild.textContent));
    ok(await page.locator('#eggCard').isVisible() && words.join(' ') === T.egg.words.join(' ') && await page.locator('#eggCard .e-made').textContent() === T.egg.made,
      `the card unfolds the name into its words (${words.join(' ')})`);
    ok(await page.locator('#hannesText').textContent() === T.hannesSays.eggAll, 'Hannes: all the letters found');
    ok(JSON.stringify((await found()).sort()) === JSON.stringify(LETTERS.map(l => l.id).sort()), 'all six are saved');
    // (on the iPad Hannes's name reaches up behind his orb on purpose: a bigger target; the phone checks are the strict ones)
    const cardProblems = (await layoutProblems(page)).filter(p => !p.startsWith('#hannesOrb overlaps #hannesName'));
    ok(cardProblems.length === 0, `the card is whole on the iPad's screen, its buttons full size, the place's buttons stepped aside (${cardProblems.slice(0, 3)})`);
    await page.waitForTimeout(1500);                       // (its buttons fade in after the words)
    // (the rest needs the card to have opened: a letter that was not found fails its own check above and stops the run here, with a failed check, not a crash)
    try {
      await page.click('#eggCard [data-paint]');
      await settled(page, 'shop');
      await page.waitForTimeout(800);
      const swatch = page.locator(`#paint [data-slot="main"][data-key="${EGG_PAINT}"]`);
      ok(await page.locator('#paint').isVisible() && await swatch.count() === 1 && await swatch.evaluate(el => el.classList.contains('new') && !!el.querySelector('.p-mark')),
        '"Mála" goes to the workshop and opens the paint screen on the new paint, with its star');
      await swatch.click();
      const golden = await fromSave(page, () => page.evaluate(k => JSON.parse(localStorage.getItem(k) ?? 'null')?.robots[0] ?? null, KEY), r => r.parts.every(p => p.paint.main === EGG_PAINT));
      ok(golden?.parts.every(p => p.paint.main === EGG_PAINT), 'the new paint paints the robot');
      await page.click('#paintOpen');

      await page.reload();
      await waitReady(page);
      await start(page);
      await page.waitForTimeout(1500);
      ok(await lit() === LETTERS.map(l => l.id).join('') && await page.locator('#eggHolder.full').isVisible(), 'after a reload the full holder is still there');
      await page.click('#eggHolder');
      ok(await page.locator('#eggCard').isVisible(), 'a tap on the full holder plays the name again');
      await page.waitForTimeout(2500);
      await page.click('#eggCard [data-thanks]');
      ok(await page.locator('#eggCard').isHidden(), '"Takk!" closes the card');
      await page.click('#courseOpen');
      await page.click('#course [data-lesson="s1-part"]');
      await page.click('#lessonGo');
      await page.waitForTimeout(1500);
      ok(await page.locator('#eggHolder').evaluate(el => el.classList.contains('asleep')), 'in a lesson the holder sleeps');
      await page.click('#lessonBar [data-act="stop"]').catch(() => {});
      ok((await codes(page)).length === 0 && consoleErrors(page).length === 0, `the letter hunt: no error codes or console errors (${await codes(page)} ${consoleErrors(page).slice(0, 2)})`);
    } catch (e) { ok(false, `the hunt after the last find: ${String(e).split('\n')[0]}`); }
    await page.context().close();

    // the holder and the card on phones, upright and sideways: whole on the screen, nothing over another, every button
    // 72 px or more
    for (const [width, height] of [[390, 844], [844, 390]]) {
      page = await newPage(browser, { date: QUIET_DAY, width, height });
      await seed(page, url, { [KEY]: JSON.stringify({ ...freshState(), egg: { found: LETTERS.map(l => l.id), since: 0, hinted: '' } }) });
      await start(page);
      await page.waitForTimeout(1500);
      const holder = await layoutProblems(page);
      await page.click('#eggHolder');
      await page.waitForFunction(() => document.getElementById('eggCard').classList.contains('open'), null, { timeout: 8000 }).catch(() => {});
      await page.waitForTimeout(1800);
      const card = await layoutProblems(page);
      ok(holder.length === 0 && card.length === 0 && await page.locator('#eggHolder').isHidden(),
        `${width}×${height}: the holder and the card fit (${[...holder, ...card].slice(0, 3)})`);
      await page.context().close();
    }

    // B-082: two letters on the screen at once (A beside the crate tower and G in the garden, the hall's camera turned till
    // both show): each has its own button, and a finger on either finds it – G first, then A, on a phone and on the iPad
    for (const [width, height] of [[390, 844], [1180, 820]]) {
      page = await newPage(browser, { date: QUIET_DAY, width, height });
      await seed(page, url, { [KEY]: JSON.stringify({ ...freshState(), egg: { found: ['m', 'u', 's'], since: 0, hinted: '' } }) });
      await start(page);
      await page.waitForTimeout(1500);
      await page.click('#test');
      await settled(page, 'hall');
      /** Where the buttons over the letters are now ({ id: [x, y] }): only those showing with nothing over their middle. */
      const open = () => page.evaluate(() => Object.fromEntries(['a', 'g'].flatMap(id => {
        const el = document.querySelector('.egg-spot[data-letter=' + id + ']'), r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
        return !el.hidden && document.elementFromPoint(x, y) === el ? [[id, [x, y]]] : [];
      })));
      let both = null;
      for (let turn = 0; turn < 16 && !both; turn++) {         // (turn the camera a little, let it glide, look)
        await page.waitForTimeout(1800);
        const now = await open();
        if (now.a && now.g) both = now;
        else await turnCamera(page, -60);
      }
      ok(!!both, `${width}×${height}: A and G both show a button at once in the test hall`);
      if (both) {
        const where = await open();                          // (the camera has glided on: tap where they are now)
        const savedAfter = id => page.waitForFunction(([k, want]) => JSON.parse(localStorage.getItem(k) ?? 'null')?.egg.found.includes(want), [KEY, id], { timeout: 5000 }).then(() => true, () => false);
        ok(!!where.g && (await page.mouse.click(...where.g), await savedAfter('g')) && !(await found()).includes('a'), `${width}×${height}: a tap on G finds G, and only G`);
        await page.waitForTimeout(1300);
        ok((await lit()).includes('g'), `${width}×${height}: G flew into the holder (${await lit()})`);
        const then = await open();
        ok(!!then.a && (await page.mouse.click(...then.a), await savedAfter('a')), `${width}×${height}: a tap on A finds A as well`);
      }
      await page.context().close();
    }
  }
} finally { await chrome.close(); }

console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
process.exit(fails ? 1 : 0);
