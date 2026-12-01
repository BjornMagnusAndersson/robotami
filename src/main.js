/* ---------------------------------------------------------------
   RobotAmI – start of the game.
   1. Load the save (or a fresh state).
   2. Start the 3D renderer (WebGPU, or WebGL 2 as a fallback).
   3. Build the mechanics shop (or, with ?hall, the test hall) and the
      picture pipeline.
   4. Run the frame loop with adaptive quality.
   errors.js (the error log, RA) is loaded before this file.
   --------------------------------------------------------------- */
import { PerspectiveCamera, Timer } from 'three/webgpu';
import { T } from './text/is.js';
import { createStore } from './core/save.js';
import { startRenderer } from './gfx/renderer.js';
import { createPipeline } from './gfx/pipeline.js';
import { createQuality } from './gfx/quality.js';
import { createOrbit } from './gfx/camera.js';
import { createShop } from './scenes/shop.js';
import { createHall } from './scenes/hall.js';
import { showbot } from './scenes/showbot.js';
import { setupMenu } from './ui/menu.js';
import { play, unlock } from './core/sound.js';
import { applySettings } from './core/feel.js';
import { createHannes } from './ui/hannes.js';
import { starterRobot } from './parts/starter.js';
import { applyFont } from './core/fonts.js';
import { createPaint } from './ui/paint.js';

// the sound Hannes makes with each kind of message
const HANNES_SOUND = { info: 'chime', tip: 'blip', success: 'success', warning: 'warning', overload: 'zap' };

/** Shorthand: the element with this id. */
const $ = id => document.getElementById(id);

// how the picture pipeline is tuned per place: light-shaft colour and density, bloom, reflections (see gfx/pipeline.js)
const LOOK = {
  shop: { rays: 0xffe2b8, shafts: 2, bloom: 0.8, ssr: 0.6 },
  hall: { rays: 0xffffff, shafts: 0, bloom: 0.6, ssr: 0.9 },
};
// testing aid until the test hall's button exists: add ?hall to the address to open the hall instead of the shop
const HALL = new URLSearchParams(location.search).has('hall');

const store = createStore(localStorage, RA.report);
const game = {
  state: store.load(),
  /** Save soon (several quick changes become one write). */
  persist() { clearTimeout(game.saveTimer); game.saveTimer = setTimeout(() => store.save(game.state), 300); },
  /** Replace everything (an imported backup), save it now and start again with it. */
  replaceState(next) { game.state = next; store.save(next); location.reload(); },
  info: () => ({ backend: '–', tier: '–', fps: 0 }),
};
addEventListener('pagehide', () => store.save(game.state));
navigator.storage?.persisted?.().then(p => p || navigator.storage.persist()).catch(() => {});

/** Put the Icelandic text into the page (all words live in text/is.js). */
function fillText() {
  for (const el of document.querySelectorAll('[data-t]')) el.textContent = T[el.dataset.t];
}

/** Start everything; shows a friendly message instead of a broken page if 3D can't start. */
async function boot() {
  fillText();
  applySettings(game.state.settings);
  applyFont(game.state.settings.font);
  setupMenu(game);
  const hannes = createHannes({ reducedMotion: game.state.settings.reducedMotion, onSay: level => play(HANNES_SOUND[level]) });
  $('status').textContent = T.loading;

  let gfx;
  try { gfx = await startRenderer($('stage'), restart); }
  catch (e) { RA.report('RA-G01', '', e); $('status').textContent = T.noGraphics; RA.started(); return; }
  const { renderer, backend } = gfx;

  const camera = new PerspectiveCamera(38, innerWidth / innerHeight, 0.3, 200);
  camera.position.set(8, 8.5, 17);
  const place = HALL ? await createHall(renderer) : await createShop(renderer);
  if (HALL) standShowbot(place);
  else place.showRobot(game.state.robots[0] ?? starterRobot());       // his robot (the ready car until he has one)
  const pipeline = createPipeline(renderer, place.scene, camera, place.sun, LOOK[HALL ? 'hall' : 'shop']);

  const orbit = createOrbit(camera, renderer.domElement, place.view);
  if (!HALL) createPaint({ game, place, camera, orbit, hannes });

  const quality = createQuality(tier => {
    renderer.setPixelRatio(Math.min(devicePixelRatio, tier.pixelRatio));
    pipeline.setQuality(tier.effects);
  });
  game.info = () => ({ backend, tier: quality.tier.name, fps: quality.fps });
  if (new URLSearchParams(location.search).has('fps')) showSpeed();

  let resizeTimer = 0;
  addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
      renderer.setSize(innerWidth, innerHeight);
    }, 150);
  });

  // compile every material before the first frame, so nothing stutters the first time it appears
  await renderer.compileAsync(place.scene, camera);

  const timer = new Timer();
  renderer.setAnimationLoop(now => {
    timer.update(now);
    const dt = Math.min(timer.getDelta(), 0.1);
    quality.frame(dt * 1000);
    orbit.update(dt);
    hannes.update();
    place.update(timer.getElapsed(), dt, game.state.settings.reducedMotion);
    pipeline.render();
  });

  $('status').textContent = '';
  $('start').hidden = false;
  $('start').addEventListener('click', () => {
    $('title').classList.add('gone');
    // iPad Safari only lets sound start inside a tap; Hannes says hello once it can be heard
    unlock().then(() => hannes.say('info', 'hello'));
    setTimeout(() => hannes.say('tip', 'pressTest', { icon: 'wheel' }), 7000);
  });
  document.body.classList.add('ready');
  RA.started();
  loadPhysics();
}

/** The showcase robot on the hall's start spot, for scale (until real robots drive there). */
function standShowbot(hall) {
  const { bot } = showbot();
  bot.position.fromArray(hall.spawn.pos);
  bot.rotation.y = hall.spawn.yaw;
  hall.scene.add(bot);
}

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

/** Testing aid (add ?fps to the address): renderer, quality tier and frames per second, updated every second. */
function showSpeed() {
  const el = $('fps');
  el.hidden = false;
  setInterval(() => { const i = game.info(); el.textContent = `${i.backend} · ${i.tier} · ${i.fps || '…'} fps`; }, 1000);
}

/** After a lost graphics device: save and reload the page (the simplest, most reliable recovery). */
function restart() {
  $('status').textContent = T.restarting;
  store.save(game.state);
  setTimeout(() => location.reload(), 300);
}

// Safari: stop pinch-zooming the page itself (the 3D view handles pinch on its own)
document.addEventListener('gesturestart', e => e.preventDefault());

boot();
