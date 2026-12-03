// @ts-check
/* ---------------------------------------------------------------
   RobotAmI – start of the game.
   1. Load the save (or a fresh state).
   2. Start the 3D renderer (WebGPU, or WebGL 2 as a fallback).
   3. Build the mechanics shop and its picture pipeline.
   4. Run the frame loop with adaptive quality.
   The title shows how far the start has come (core/start.js): its
   steps, a loading bar, and a note that tells the next start if this
   one was cut off.
   The places: title → "Byrja" → the opening show (the bay assembles
   his robot; a tap skips it) → the shop → "Prófa" → the test hall
   (built the first time it is opened) → "Verkstæði" → the shop …
   A wipe covers the screen while the place changes. Each place keeps
   its scene and its camera; only one picture pipeline exists at a time
   (see gfx/pipeline.js: the screen-sized effect pictures are big).
   errors.js (the error log, RA) is loaded before this file.
   --------------------------------------------------------------- */
import { PerspectiveCamera, Timer, Vector3 } from 'three/webgpu';
import { T } from './text/is.js';
import { createStart, textOf } from './core/start.js';
import { createStore } from './core/save.js';
import { startDiary } from './core/diary.js';
import { startRenderer, watchStart } from './gfx/renderer.js';
import { createPipeline } from './gfx/pipeline.js';
import { createQuality, smallDevice } from './gfx/quality.js';
import { createOrbit } from './gfx/camera.js';
import { setMotionCalm } from './gfx/motion.js';
import { createShop } from './scenes/shop.js';
import { createHall } from './scenes/hall.js';
import { createTestDrive } from './scenes/testdrive.js';
import { createBench } from './workshop/bench.js';
import { setupMenu } from './ui/menu.js';
import { play, unlock } from './core/sound.js';
import { placeMusic, playFanfare } from './core/music.js';
import { applySettings, onBump } from './core/feel.js';
import { createHannes, pointAt } from './ui/hannes.js';
import { applyFont } from './core/fonts.js';
import { smooth } from './core/ease.js';
import { paceFor, shadowDue } from './core/pace.js';
import { inTurn } from './gfx/line.js';
import { createPaint } from './ui/paint.js';
import { createBuild } from './ui/build.js';
import { createWiring } from './ui/wires.js';
import { createModes, createUndo } from './ui/modes.js';
import { createDelivery } from './ui/delivery.js';
import { isLocked } from './rewards/gifts.js';
import { createGarage } from './ui/garage.js';
import { createZoom } from './ui/zoom.js';
import { createPictures } from './workshop/pictures.js';
import { padReady, freshId } from './workshop/garage.js';
import { starterRobot } from './parts/starter.js';
import { cssNumber } from './ui/layout.js';

// the sound Hannes makes with each kind of message
const HANNES_SOUND = { info: 'chime', tip: 'blip', success: 'success', warning: 'warning', overload: 'zap' };
// what Hannes says (and its icon) when asked about a workshop mode (the build screen explains itself: ui/build.js)
const EXPLAIN = { paint: ['paintTip', 'brush'], wires: ['wireTip', 'plug'], garage: ['garageTip', 'garage'] };

const LENS = 38, ACROSS = [24, 56];                 // degrees: how tall the camera's view is; how narrow and how wide it may get across

/**
 * Notices when nothing is happening: no touch, pointer or wheel input and a still camera.
 * still(dt) is called once per frame and says for how many seconds it has been so (core/pace.js decides what that means).
 */
function createIdle(camera) {
  let still = 0;
  const last = camera.matrixWorld.clone();
  for (const type of ['pointerdown', 'pointermove', 'wheel', 'keydown']) addEventListener(type, () => { still = 0; }, { passive: true });
  return {
    /**
     * Count still time; a camera that moved (orbit glide, follow) starts it again. A glide ends in movements far too
     * small to see, so "moved" means more than a hundredth of a millimetre.
     */
    still(dt) {
      const a = camera.matrixWorld.elements, b = last.elements;
      let moved = false;
      for (let i = 0; i < 16; i++) if (Math.abs(a[i] - b[i]) > 1e-4) { moved = true; break; }
      if (moved) { last.copy(camera.matrixWorld); still = 0; } else still += dt;
      return still;
    },
  };
}

/**
 * Fit the camera's lens to the screen's shape: LENS degrees tall, as long as that is between ACROSS[0] and ACROSS[1]
 * degrees wide. A phone held upright gets a taller view, so the robot still fits across it; a phone held sideways a
 * shorter one, so the robot isn't tiny between the buttons. (An iPad's shape is always in between: its lens stays LENS.)
 */
function fitLens(camera) {
  camera.aspect = innerWidth / innerHeight;
  /** The tangent of half an angle given in degrees (how far a view that wide reaches, per unit of distance). */
  const tanHalf = deg => Math.tan((deg * Math.PI) / 360);
  const across = tanHalf(LENS) * camera.aspect;
  const wide = Math.min(Math.max(across, tanHalf(ACROSS[0])), tanHalf(ACROSS[1]));
  camera.fov = wide === across ? LENS : (Math.atan(wide / camera.aspect) * 360) / Math.PI;
  camera.updateProjectionMatrix();
}

/** Shorthand: the element with this id. */
const $ = id => document.getElementById(id);

// how the picture pipeline is tuned per place: light-shaft colour and density, bloom, reflections (see gfx/pipeline.js)
const LOOK = {
  shop: { rays: 0xffd9a8, shafts: 0.5, bloom: 0.8, ssr: 0.6 },
  hall: { rays: 0xffffff, shafts: 0, bloom: 0.6, ssr: 0.9 },
};

// the start note, first of all (core/start.js): if the last start was cut off, this logs where (RA-A08)
const start = createStart(localStorage, RA.home + '.start', RA.report);
const store = createStore(localStorage, RA.report, RA.home + '.v1');
/** @type {Game} */
const game = {
  state: store.load(),
  /** Save soon (several quick changes become one write). */
  persist() { clearTimeout(game.saveTimer); game.saveTimer = setTimeout(() => store.save(game.state), 300); },
  /** Replace everything (an imported backup) and start again with it. */
  replaceState(next) { game.state = next; reload(); },
  info: () => ({ backend: '–', tier: '–', ceiling: '–', fps: 0 }),
};
addEventListener('pagehide', () => store.save(game.state));
// the play diary (src/core/diary.js): under its own key, beside the save; its time stops while the page is out of view
const diary = startDiary(localStorage, RA.home + '.diary');
addEventListener('visibilitychange', () => (document.hidden ? diary.pause() : diary.resume()));
addEventListener('pagehide', () => diary.pause());
navigator.storage?.persisted?.().then(p => p || navigator.storage.persist()).catch(() => {});

/** True when motion should be calm: reduced motion in the grown-up menu or on the device. */
const calm = () => game.state.settings.reducedMotion || deviceCalm.matches;
const deviceCalm = matchMedia('(prefers-reduced-motion: reduce)');   // the device's own "reduce motion" setting

/**
 * Start everything; shows a friendly message instead of a broken page if 3D can't start. (The page's own words and
 * drawings are put in when it is built: tools/build.mjs.)
 */
async function boot() {
  let watch = { alive() {}, done() {} };                // the watch on a WebGPU start (gfx/renderer.js), once there is one
  /**
   * The start has come a part k (0–1) of the way through a step (core/start.js): the step's words and the loading
   * bar on the title, the start note, and a sign of life for the watch.
   * @param {import('./core/start.js').Step} step
   */
  const progress = (step, k = 0) => {
    if (restarting) return;                             // the title says why it starts again instead
    $('status').textContent = T[textOf(step, start.why)];
    $('warmth').style.setProperty('--k', start.step(step, k).toFixed(3));
    watch.alive();
  };
  progress('workshop');
  applySettings(game.state.settings);
  applyFont(game.state.settings.font);
  setupMenu(game);
  const hannes = createHannes({ game, calm, onSay: level => play(HANNES_SOUND[level]) });
  loadPhysics();                                        // the physics engine downloads meanwhile (the test hall needs it)

  const switches = takeSwitches();
  let gfx, quality = null;
  try { gfx = await startRenderer($('stage'), () => lostGraphics(quality), switches.webgpu); }
  catch (e) {
    RA.report('RA-G01', '', e);
    $('status').textContent = T.noGraphics;
    $('warmth').hidden = true;
    document.body.classList.add('failed');
    start.done();
    RA.started();
    return;
  }
  const { renderer, backend } = gfx;
  progress('workshop', 0.1);
  // the quality tier (gfx/quality.js): the screen's resolution here, the effects' in the picture pipeline (made later)
  let pipeline = null, ready = false;                   // ready: the pipeline is warmed up (until then nothing is drawn)
  quality = createQuality(tier => {
    renderer.setPixelRatio(Math.min(devicePixelRatio, tier.pixelRatio));
    if (pipeline && pipeline.ssr !== tier.ssr) newPipeline(); else pipeline?.setQuality(tier);
  }, { pinned: switches.tier });
  start.about(`${backend} ${quality.tier.name}`);
  // on WebGPU: if starting fails or gets stuck, or the first frames fail, start again a tier lower, then on WebGL 2
  watch = watchStart(renderer, { lower: () => quality.lost(), restart: () => restart(true) });
  let firstFrames = 5;                                  // the start is done once this many frames are drawn
  /** @type {(value?: any) => void} */
  let drewFirst = () => {};
  const firstDrawn = new Promise(done => { drewFirst = done; });

  const camera = new PerspectiveCamera(LENS, innerWidth / innerHeight, 0.3, 200);
  fitLens(camera);
  camera.position.set(8, 8.5, 17);

  // the places: each keeps its scene, camera control and look; the hall gets its test drive when first opened
  const shop = await inTurn(() => createShop(renderer, k => progress('workshop', 0.1 + 0.8 * k)));
  progress('workshop', 0.9);
  // his robot on the pad (every change to it goes through the bench): one the game can build (B-013)
  game.state.robots = padReady(game.state.robots, starterRobot(), freshId());
  const bench = createBench({ game, shop, calm });
  const built = bench.show();
  // (later: what shows in a place later and is made ready with it, see newPipeline – in the shop the assembly show's
  // bolts and sparks, the robot's lights until their part has arrived, its cables and port markers during the show)
  /** @type {{ shop: Place, hall?: Place }} */
  const places = { shop: { ...shop, later: () => [...shop.hidden, ...bench.built.lights, ...wiring.later()], look: LOOK.shop, orbit: createOrbit(camera, renderer.domElement, shop.view) } };
  let here = places.shop, moving = false;
  const zoom = createZoom(() => here.orbit);            // the magnifier button works the camera of the place he is in
  /**
   * Build the picture pipeline of the place we are in, at the quality tier's settings (the old one is freed first),
   * and warm it up with everything in the place, in turn (gfx/line.js): until it is ready nothing is drawn – the last
   * picture stays on the screen (and the title or the wipe covers it) instead of the game stopping on its first frames
   * while the graphics chip builds programs. onStep(k) tells how far it has come (0–1). Returns a promise.
   */
  function newPipeline(onStep = undefined) {
    return inTurn(async () => {
      ready = false;
      pipeline?.dispose();
      pipeline = createPipeline(renderer, here.scene, camera, here.sun, here.look, quality.tier);
      try { await pipeline.warmUp(here.later?.() ?? [], onStep); } finally { ready = true; }   // (a warm-up that failed still lets it draw)
    });
  }
  // the shop's warm-up starts as soon as everything below is set up (when boot() next waits); the first frames drawn
  // after it are the graphics step's last bit
  progress('graphics');
  const warmed = newPipeline(k => progress('graphics', 0.95 * k));
  const modes = createModes();                          // one workshop mode at a time (paint, build, wires, garage)
  const paint = createPaint({ game, bench, camera, orbit: places.shop.orbit, hannes, modes, calm });
  const row = $('paintBar');                            // the workshop's button row (made by the paint screen)

  /**
   * Make things that will show in the shop later (not in its scene yet, or hidden) ready on the GPU as the shop's
   * picture pipeline will draw them, with the shop's lights and reflections, so nothing stutters the first time they
   * are drawn: in turn, in the background (gfx/line.js). Returns a promise.
   */
  const prepare = (...things) => inTurn(() => here === places.shop && ready ? pipeline.prepare(things) : undefined);

  // pictures of parts and robots, drawn by the one renderer (the parts' pictures for the build screen's tray are made
  // in the background once the opening show is over); the build screen, wiring mode and the undo button they share
  // with painting; the garage
  /** @type {(value?: any) => void} */
  let showDone = () => {};
  const pictures = createPictures({ renderer, environment: shop.scene.environment, after: new Promise(done => { showDone = done; }) });
  const build = createBuild({ game, bench, shop, camera, orbit: places.shop.orbit, hannes, pictures, prepare, modes, row, calm });
  const wiring = createWiring({ bench, shop, camera, orbit: places.shop.orbit, hannes, modes, row });
  createUndo({ bench, row, modes });
  const garage = createGarage({ game, bench, hannes, pictures, orbit: places.shop.orbit, calm, modes });

  // the delivery crate with its gifts (a robot it gives joins the garage); a new gift's materials are made ready before they are shown
  const delivery = createDelivery({ game, shop, camera, orbit: places.shop.orbit, hannes, paint, build, garage, pictures, modes, calm, prepare });

  // Hannes keeps his unasked tips back while a show plays or he drives, and, asked (woken from calm, with a fresh
  // explanation or nothing to repeat), explains what is on the screen now: the hall, the open workshop mode (the build screen: the
  // chosen part), or the workshop itself
  hannes.connect({
    busy: () => shop.assembling || delivery.busy || !!here.drive?.busy,
    explain: () => {
      if (here !== places.shop) return { level: 'info', key: 'driveTip', icon: 'wheel' };
      if (modes.now === 'build') return build.explain();
      const [key, icon] = EXPLAIN[modes.now] ?? ['explainShop', 'robot'];
      return { level: 'info', key, icon, target: modes.now ? null : pointAt($('test')) };
    },
  });

  // the opening show: on "Byrja" the bay assembles his robot (until then it is a hologram on the pad), while the
  // camera glides from a close look out to the shop's own view; with calm motion the camera stays where it is
  const intro = shop.assemble(built, { paused: true, calm: calm(), onDone: showOver });
  const glide = { from: new Vector3(), eye: new Vector3(), k: 1 };     // k: how far the camera has come, 0–1 (1 = not gliding)
  if (!calm()) places.shop.orbit.place(shop.view.close);

  /**
   * The opening show is over (skipped = he cut it short with a tap): the workshop's buttons appear, and Hannes's
   * first tips follow – the crate, when a gift is waiting in it, then the test button.
   */
  function showOver(skipped) {
    $('skip').hidden = true;
    delete document.body.dataset.show;
    showDone();
    if (!skipped) { hannes.say('success', 'assembled', { icon: 'robot' }); playFanfare('built'); }
    placeMusic('shop');                                  // the workshop radio (after the fanfare)
    setTimeout(() => { if (here === places.shop) delivery.remind(); }, 3000);
    setTimeout(() => { if (here === places.shop && !modes.now && !delivery.count) hannes.tip('tip', 'pressTest', { icon: 'wheel', target: pointAt($('test')) }); }, 7000);
  }

  let pace = paceFor(0);                                // how calmly the place is drawn right now (core/pace.js)
  // what the last picture cost: draw calls and triangles (all passes), and the processor's time for a frame (ms, smoothed)
  const drawn = { calls: 0, triangles: 0, cpu: 0 };
  // (for the grown-up menu also the screen – CSS pixels × pixel ratio: it tells which iPad this is – whether it counts
  // as a small iPad (the light start on WebGL 2), and how long this start took)
  game.info = () => ({
    backend, tier: quality.tier.name + (quality.pinned ? ' (?tier)' : ''), ceiling: quality.ceiling.name, mb: quality.mb,
    fps: quality.fps, calm: pace.fps, ...drawn,
    screen: `${screen.width}×${screen.height} @${devicePixelRatio}`, small: smallDevice(), startSeconds: start.seconds,
  });
  if (new URLSearchParams(location.search).has('fps')) showSpeed();

  let resizeTimer = 0;
  addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      fitLens(camera);
      renderer.setSize(innerWidth, innerHeight);
      places.hall?.orbit.makeRoom(0, cssNumber('--hall-room'));
    }, 150);
  });

  /**
   * Build the test hall, its robot and physics (the first time he presses "Prófa"; the physics engine was already
   * loading in the background). Returns the place, or null if it can't open (RA-F01 or RA-G03 is logged).
   */
  async function openHall() {
    const physics = await loadPhysics();
    if (!physics) return null;
    try {
      const hall = await inTurn(() => createHall(renderer));     // not while a compile is under way (gfx/line.js)
      const orbit = createOrbit(camera, renderer.domElement, hall.view);
      orbit.makeRoom(0, cssNumber('--hall-room'));       // on a phone the drive buttons cover the bottom: the robot is lifted above them
      // (later: what shows in the hall later and is made ready with it – an overload's sparks, the test drive's servo rings)
      const place = { ...hall, look: LOOK.hall, orbit, physics, drive: null, later: () => [...hall.hidden, ...(place.drive?.later() ?? [])] };
      await freshDrive(place);
      return place;
    } catch (e) { RA.report('RA-G03', 'hall', e); return null; }
  }

  /**
   * Give the hall a test drive with his robot as it is now. A drive made for an older version of the robot (he has
   * painted it since) is ended first, so the hall always shows the robot he sees in the workshop.
   */
  async function freshDrive(hall) {
    const robotData = bench.robot;
    if (hall.drive?.robotData === robotData) return;
    hall.drive?.dispose();
    /** True while part id is still in a gift he hasn't opened. */
    const locked = id => isLocked(game.state.gifts.opened, 'part', id);
    hall.drive = await createTestDrive({ hall, physics: hall.physics, robotData, hannes, camera, orbit: hall.orbit, onBack: () => go('shop'), calm, locked });
  }

  /**
   * Go to another place ('shop' or 'hall'): cover the screen, swap the scene, camera control, pipeline and
   * buttons, uncover. Taps during the change are ignored.
   */
  async function go(name) {
    if (moving || places[name] === here) return;
    moving = true;
    await veil(true, T.placeNames[name]);
    places[name] ??= await openHall();
    const next = places[name];
    if (next?.physics) await freshDrive(next);
    if (next) {
      here.drive?.leave();
      modes.close();                         // leaving the shop: painting, building, wiring or the garage closes
      diary.closed(document.body.dataset.place);
      diary.opened(name);
      here = next;
      for (const p of Object.values(places)) if (p) p.orbit.controls.enabled = p === here;
      await newPipeline();
      document.body.dataset.place = name;
      placeMusic(name);
      here.drive?.enter();
      await frames(2);                       // the new place's first (slowest) frame is drawn while the screen is still covered
    } else hannes.say('warning', 'hallClosed');
    await veil(false);
    moving = false;
  }

  const timer = new Timer(), idle = createIdle(camera);
  // a felt bump (src/core/feel.js – the iPad's stand-in for vibration): the camera gives a short, small shake
  let shake = 0;
  onBump(level => { shake = Math.max(shake, level); });
  let sinceDrawn = 0, shadowAge = 0;
  renderer.setAnimationLoop(now => {
    timer.update(now);
    // calm: a still place nobody touches is drawn 30 (later 20) times a second (battery and heat; the iPad stays cool).
    // Between calm frames nothing is worked out at all; the next frame catches up on the time in one step.
    const real = timer.getDelta();
    sinceDrawn += real;
    const quiet = (!here.drive || here.drive.still) && !delivery.busy && !shop.assembling && !build.busy;
    const next = paceFor(quiet ? idle.still(real) : 0);
    if (next !== pace) {
      if (next.rest !== pace.rest) { if (next.rest) diary.pause(); else diary.resume(); }   // resting: nobody is playing
      pace = next;
      document.body.toggleAttribute('data-rest', pace.rest);
    }
    if (sinceDrawn < pace.gap || !ready) return;
    const began = performance.now();                    // the processor's time for this frame, for ?fps (not the simulation's)
    const dt = Math.min(sinceDrawn, 0.1);              // capped for the simulation (a long pause is not caught up)
    here.drive?.frame(dt);
    if (glide.k < 1) {                                  // the opening show's camera; after a skip it finishes its way in half a second
      glide.k = Math.min(1, intro.running ? Math.max(glide.k, intro.progress) : glide.k + dt * 2);
      places.shop.orbit.place(glide.eye.lerpVectors(glide.from, shop.view.eye, smooth(glide.k)));
    }
    if (here === places.shop) build.update(dt);
    here.orbit.update(dt);
    zoom.update();
    if (shake > 0) {                                   // ~80 ms, a few millimetres; the camera control resets it next frame
      camera.position.y += Math.sin(timer.getElapsed() * 90) * shake * 0.08;
      shake = Math.max(0, shake - dt * 12);
    }
    hannes.update();
    const still = calm();
    setMotionCalm(still);                              // paints, lights and cables that move by themselves stand still
    here.update(timer.getElapsed(), dt, still);
    if (here === places.shop) { delivery.update(dt); wiring.update(dt); }
    if (!pace.gap) quality.frame(sinceDrawn * 1000);     // only full-speed frames tell how fast the iPad is
    // the sun's shadow: every lively frame; when calm only while something in it still moves, 10 times a second
    shadowAge += sinceDrawn;
    if (shadowDue(!pace.gap, here.stirs?.() ?? false, shadowAge)) { here.sun.shadow.needsUpdate = true; shadowAge = 0; }
    sinceDrawn = 0;
    pipeline.render();
    if (firstFrames && --firstFrames === 0) drewFirst();
    drawn.calls = renderer.info.render.drawCalls;
    drawn.triangles = renderer.info.render.triangles;
    drawn.cpu += (performance.now() - began - drawn.cpu) * 0.1;
  });

  await warmed;
  await firstDrawn;
  watch.done();
  start.done();
  $('status').textContent = '';
  $('warmth').hidden = true;
  $('start').hidden = false;
  $('start').addEventListener('click', () => {
    $('title').classList.add('gone');
    document.body.dataset.place = 'shop';
    document.body.dataset.show = 'assembly';
    diary.note('session');
    diary.opened('shop');
    $('skip').hidden = false;
    // iPad Safari only lets sound start inside a tap; Hannes says hello once it can be heard
    unlock().then(() => hannes.say('info', 'hello'));
    if (!calm()) { glide.from.copy(camera.position); glide.k = 0; }
    intro.play();
  });
  $('skip').addEventListener('pointerdown', () => intro.skip());
  // Prófa: to the hall; a robot that would tip gets Hannes's warning as the hall opens (not while he was still building)
  $('test').addEventListener('click', async () => {
    hannes.did('pressTest');
    await go('hall');
    if (here === places.hall) build.testing();
  });
  document.body.classList.add('ready');
  RA.started();
}

/**
 * Cover the screen (cover = true, showing the name of the place we go to) or uncover it again: a dark hologram
 * panel wipes in from the left and away to the right; with calm motion it only fades. Resolves when done.
 */
function veil(cover, name = '') {
  const el = $('veil'), move = calm() ? FADE : WIPE;
  if (cover) el.querySelector('b').textContent = name;
  el.hidden = false;
  for (const a of el.getAnimations()) a.cancel();
  return el.animate(cover ? move.in : move.out, { duration: cover ? 320 : 420, easing: cover ? 'ease-in' : 'ease-out', fill: 'forwards' })
    .finished.then(() => { el.hidden = !cover; });
}
const WIPE = { in: [{ transform: 'translateX(-102%)' }, { transform: 'none' }], out: [{ transform: 'none' }, { transform: 'translateX(102%)' }] };
const FADE = { in: [{ opacity: 0 }, { opacity: 1 }], out: [{ opacity: 1 }, { opacity: 0 }] };

/** Wait until the screen has been drawn `n` more times. @returns {Promise<void>} */
const frames = n => new Promise(done => { const tick = () => (--n > 0 ? requestAnimationFrame(tick) : done()); requestAnimationFrame(tick); });

/**
 * Download and start the physics engine in the background (a separate file, not needed for the shop), so the test
 * hall opens at once later. Returns a promise of the physics module (src/sim/world.js), or of null if it failed (RA-F01).
 */
function loadPhysics() {
  game.physics ??= import('./sim/world.js')
    .then(async physics => { await physics.startPhysics(); return physics; })
    .catch(e => { RA.report('RA-F01', '', e); game.physics = null; return null; });
  return game.physics;
}

/**
 * Testing aid (add ?fps to the address), updated every second: renderer; quality tier and, after the slash, the best
 * tier this device may climb to; frames per second ("calm 30" or 20 while a still place is drawn calmly); the
 * processor's milliseconds per frame (the game's own work: over ~16 the processor is what holds it back); the
 * graphics memory of the tier's pictures (estimated); the last picture's draw calls and thousands of triangles.
 */
function showSpeed() {
  const el = $('fps');
  el.hidden = false;
  setInterval(() => {
    const i = game.info();
    el.textContent = `${i.backend} · ${i.tier}/${i.ceiling} · ${i.calm ? 'calm ' + i.calm : i.fps || '…'} fps · ${i.cpu.toFixed(1)} ms · ` +
      `${i.mb} MB · ${i.calls} draws · ${Math.round(i.triangles / 1000)}k tris`;
  }, 1000);
}

/**
 * Read the address switches that are only for one start (for testing: ?tier=low|medium|high|ultra starts at that
 * quality tier and holds it; ?webgpu tries WebGPU again after it failed here) and take them out of the address, so
 * the game's own restarts (after lost graphics) don't repeat them. Returns { tier (a name or null), webgpu }.
 */
function takeSwitches() {
  const params = new URLSearchParams(location.search), tier = params.get('tier'), webgpu = params.has('webgpu');
  const others = location.search.slice(1).split('&').filter(p => p && !/^(tier|webgpu)(=|$)/.test(p));
  if (tier !== null || webgpu) history.replaceState(history.state, '', location.pathname + (others.length ? '?' + others.join('&') : '') + location.hash);
  return { tier, webgpu };
}

let shownAt = -Infinity;   // when the page last came back into view (ms since it opened; in view from the start)
let restarting = false;    // true once the game is about to start again by itself (restart)
addEventListener('visibilitychange', () => { if (!document.hidden) shownAt = performance.now(); });

/**
 * After a lost graphics device: one quality tier lower for good (gfx/quality.js) – unless it happened while the page
 * was out of view or just back (iPadOS may take the graphics of a page in the background: that says nothing about
 * the tier) – then start again (the simplest, most reliable recovery).
 */
function lostGraphics(quality) {
  const lower = !!quality && !document.hidden && performance.now() - shownAt > 2000;
  if (lower) quality.lost();
  restart(lower);
}

/**
 * Start the game again after its graphics failed, saying why on the title for a moment first (instead of the loading
 * bar silently starting over), and on the next start too: lighter = the graphics were made lighter (a lower tier, or
 * WebGL 2), so it tries again with lighter graphics.
 */
function restart(lighter) {
  restarting = true;
  $('status').textContent = lighter ? T.startLighter : T.restarting;
  setTimeout(() => reload(lighter ? 'lighter' : 'again'), 1500);
}

/**
 * Reload the page ourselves: save, leave the start note the reason (why: the next start says it; without one it
 * just starts) – so the next start doesn't take this for a start that was cut off – and reload.
 * @param {'lighter' | 'again' | ''} [why]
 */
function reload(why = '') {
  store.save(game.state);
  start.leave(why);
  RA.leave();
  location.reload();
}

// Safari: stop pinch-zooming the page itself (the 3D view handles pinch on its own)
document.addEventListener('gesturestart', e => e.preventDefault());

boot();
