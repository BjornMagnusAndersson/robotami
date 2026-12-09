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
   "Forrita" → the lab (Tæknistofan, also built on first use: his
   robot on a grid of squares and his program of blocks, D-106) →
   the theatre button → the theatre (Leikhúsið, built on first use: two
   of his robots play their programs on a stage, D-053).
   "Bardagi" → the ring (built the first time too: his robot fights
   Kubbur, src/scenes/fight.js) → "Verkstæði" → the shop …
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
import { startReportHome } from './core/report-home.js';
import { startRenderer, watchStart, regained } from './gfx/renderer.js';
import { createPipeline } from './gfx/pipeline.js';
import { createQuality, smallDevice, oldSafari } from './gfx/quality.js';
import { createOrbit } from './gfx/camera.js';
import { setMotionCalm } from './gfx/motion.js';
import { createShop } from './scenes/shop.js';
import { createHall } from './scenes/hall.js';
import { createTestDrive } from './scenes/testdrive.js';
import { createLab } from './scenes/lab.js';
import { createLabRun } from './scenes/labrun.js';
import { createTheatre } from './scenes/theatre.js';
import { createShowRun } from './scenes/showrun.js';
import { castOf } from './logic/show.js';
import { EXAMPLES } from './learn/stage.js';
import { cleanProgram, cardOf } from './logic/program.js';
import { createRing } from './scenes/ring.js';
import { createFight } from './scenes/fight.js';
import { iconSvg } from './ui/icons.js';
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
import { createWish } from './ui/wish.js';
import { createEgg } from './ui/egg.js';
import { keptBack } from './rewards/gifts.js';
import { begun, won } from './learn/course.js';
import { createGarage } from './ui/garage.js';
import { createCourse } from './ui/course.js';
import { createZoom } from './ui/zoom.js';
import { endToy } from './ui/toy.js';
import { createPictures } from './workshop/pictures.js';
import { padReady, freshId, canBuild } from './workshop/garage.js';
import { lend } from './workshop/edit.js';
import { starterRobot } from './parts/starter.js';
import { cssNumber } from './ui/layout.js';

// the sound Hannes makes with each kind of message
const HANNES_SOUND = { info: 'chime', tip: 'blip', success: 'success', warning: 'warning', overload: 'zap' };
// what Hannes says (and its icon) when asked about a workshop mode (the build screen and wiring explain themselves: ui/build.js, ui/wires.js)
const EXPLAIN = { paint: ['paintTip', 'brush'], garage: ['garageTip', 'garage'] };

const LENS = 38;                                    // degrees: how tall the camera's view is
// how narrow and how wide (degrees) the view may get across: on an iPad (or a computer), and on a phone – wider both
// ways there, so the whole robot and some room fit on the small screen between the buttons (B-049)
const ACROSS = { tablet: [24, 56], phone: [32, 66] };
// how much of the ring's show each quality tier has room for (src/scenes/ring.js: 0 a sparse crowd, thin fog and
// fountains; 1 more; 2 – 'high' and 'ultra' – the full show): the old iPad loses show pieces before frames (D-149)
const SHOW_LEVEL = { floor: 0, low: 0, medium: 1 };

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
 * Fit the camera's lens to the screen's shape: LENS degrees tall, as long as that is between the narrowest and the
 * widest view across that ACROSS allows on this screen. A phone held upright gets a taller view, so the robot still fits
 * across it; a phone held sideways a shorter one. (An iPad's shape is always in between: its lens stays LENS.)
 */
function fitLens(camera) {
  camera.aspect = innerWidth / innerHeight;
  /** The tangent of half an angle given in degrees (how far a view that wide reaches, per unit of distance). */
  const tanHalf = deg => Math.tan((deg * Math.PI) / 360);
  const across = tanHalf(LENS) * camera.aspect, [narrowest, widest] = onPhone() ? ACROSS.phone : ACROSS.tablet;
  const wide = Math.min(Math.max(across, tanHalf(narrowest)), tanHalf(widest));
  camera.fov = wide === across ? LENS : (Math.atan(wide / camera.aspect) * 360) / Math.PI;
  camera.updateProjectionMatrix();
}

/** True when the page has its phone layout (src/ui/phone.css sets --phone). */
const onPhone = () => cssNumber('--phone') > 0;

/** Shorthand: the element with this id. */
const $ = id => document.getElementById(id);

// how the picture pipeline is tuned per place: light-shaft colour and density, bloom, reflections (see gfx/pipeline.js)
const LOOK = {
  shop: { rays: 0xffd9a8, shafts: 0.5, bloom: 0.8, ssr: 0.6 },
  hall: { rays: 0xffffff, shafts: 0, bloom: 0.6, ssr: 0.9 },
  lab: { rays: 0x9fd8ff, shafts: 0, bloom: 0.6, ssr: 0.8 },
  ring: { rays: 0xcfe4ff, shafts: 0, bloom: 0.6, ssr: 0.6 },
  theatre: { rays: 0xffe0b0, shafts: 0, bloom: 0.85, ssr: 0.45 },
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
  // the canvas the 3D is drawn on: the same one all along, also when the graphics are built again after being lost
  const canvas = $('stage').appendChild(document.createElement('canvas'));
  let gfx;
  try { gfx = await startRenderer(canvas, () => lostGraphics(), switches.webgpu); }
  catch (e) {
    RA.report('RA-G01', '', e);
    $('status').textContent = T.noGraphics;
    $('warmth').hidden = true;
    endToy();                                         // (Hannes's orb on the title flies off: ui/toy.js, started by early.js)
    document.body.classList.add('failed');
    start.done();
    RA.started();
    return;
  }
  let { renderer } = gfx;                               // a new one after the graphics were lost (regain)
  const { backend } = gfx;
  progress('workshop', 0.1);
  // the quality tier (gfx/quality.js): the screen's resolution here, the effects' in the picture pipeline (made later)
  let pipeline = null, ready = false;                   // ready: the pipeline is warmed up (until then nothing is drawn)
  /** The screen's resolution at a quality tier. @param {Tier} tier */
  const fit = tier => renderer.setPixelRatio(Math.min(devicePixelRatio, tier.pixelRatio));
  const quality = createQuality(tier => {
    fit(tier);
    if (pipeline && pipeline.ssr !== tier.ssr) newPipeline();
    else if (pipeline) { here.setTier?.(tier); pipeline.setQuality(tier); }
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

  // pictures of parts and robots, drawn by the one renderer in the bay's reflections, once the shop is built (the parts'
  // pictures for the build screen's tray are made in the background once the opening show is over)
  /** @type {(value?: any) => void} */
  let showDone = () => {};
  const pictures = createPictures({ after: new Promise(done => { showDone = done; }) });

  // the places: each keeps its scene, camera control and look; the hall gets its test drive when first opened
  const shop = await inTurn(() => createShop(renderer, k => progress('workshop', 0.1 + 0.8 * k)));
  const rooms = [shop.relight];                         // what keeps pictures only the graphics chip has: each built place's relight
  pictures.use(renderer, shop.scene.environment);
  progress('workshop', 0.9);
  // his robot on the pad (every change to it goes through the bench): one the game can build (B-013)
  game.state.robots = padReady(game.state.robots, starterRobot(), freshId());
  const bench = createBench({ game, shop, calm });
  const built = bench.show();
  // the letter hunt: its letters hide in each place as it is built (their sparks are made ready with the place)
  const egg = createEgg({ game, hannes, camera, calm });
  const shopLetters = egg.dress('shop', shop.scene);
  // (later: what shows in a place later and is made ready with it, see newPipeline – in the shop the assembly show's
  // bolts and sparks, the robot's lights until their part has arrived, its cables and port markers during the show)
  /** @type {{ shop: Place, hall?: HallPlace, lab?: LabPlace, theatre?: TheatrePlace, ring?: Place }} */
  const places = { shop: { ...shop, later: () => [...shop.hidden, ...bench.built.lights, ...wiring.later(), ...shopLetters], look: LOOK.shop, orbit: createOrbit(camera, renderer.domElement, shop.view) } };
  places.shop.orbit.onPhone(onPhone());                // on a phone the camera may back away further (B-049)
  let here = places.shop, moving = false;
  const zoom = createZoom(() => here.orbit);            // the magnifier button works the camera of the place he is in
  /**
   * Build the picture pipeline of the place we are in, at the quality tier's settings (the old one is freed first),
   * and warm it up with everything in the place, in turn (gfx/line.js): until it is ready nothing is drawn – the last
   * picture stays on the screen (and the title or the wipe covers it) instead of the game stopping on its first frames
   * while the graphics chip builds programs; the game itself goes on meanwhile (the frame loop). onStep(k) tells how
   * far it has come (0–1). Returns a promise.
   */
  function newPipeline(onStep = undefined) {
    return inTurn(async () => {
      ready = false;
      pipeline?.dispose();
      here.setTier?.(quality.tier);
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
   * Make things that will show in a place later (not in its scene yet, or hidden) ready on the GPU as that place's
   * picture pipeline will draw them, with its lights and reflections, so nothing stutters the first time they are
   * drawn: in turn, in the background (gfx/line.js). preparer(place) gives the function that does it for that place
   * (it does nothing when we are somewhere else); prepare is the shop's. Returns a promise.
   */
  const preparer = place => (...things) => inTurn(() => here === place && ready ? pipeline.prepare(things) : undefined);
  const prepare = preparer(places.shop);

  // the build screen, wiring mode and the undo button they share with painting; the garage
  const build = createBuild({ game, bench, shop, camera, orbit: places.shop.orbit, hannes, pictures, prepare, modes, row, calm });
  const wiring = createWiring({ bench, shop, camera, orbit: places.shop.orbit, hannes, modes, row });
  createUndo({ bench, row, modes });
  const garage = createGarage({ game, bench, hannes, pictures, orbit: places.shop.orbit, calm, modes });

  // the delivery crate with its gifts (a robot it gives joins the garage); a new gift's materials are made ready before they are shown
  const delivery = createDelivery({ game, shop, camera, orbit: places.shop.orbit, hannes, paint, build, garage, pictures, modes, calm, prepare });
  // Hannes's wish of the day: its star by the magnifier; the hall and his changes tell it when it is done
  const wish = createWish({ game, hannes, bench, calm });
  egg.connect({ paint, modes, go });

  // the course: the map, the lessons and their cards (a lesson sets its stage behind the wipe, and watches the hall)
  const course = createCourse({
    game, bench, hannes, modes, build, wiring, here: () => (here === places.shop ? 'shop' : here === places.lab ? 'lab' : 'hall'), go, cover, refit,
    hallSpot: (name, out) => places.hall?.drive?.onScreen(name, out) ?? null,
  });

  // Hannes keeps his unasked tips back while a show plays or he drives, and, asked (woken from calm, with a fresh
  // explanation or nothing to repeat), explains what is on the screen now: the hall, the open workshop mode (the build screen: the
  // chosen part), or the workshop itself
  hannes.connect({
    busy: () => shop.assembling || delivery.busy || !!here.drive?.busy,
    explain: () => {
      if (course.active) return course.explain();
      if (here === places.lab) return { level: 'info', key: 'labTip', icon: 'robot' };
      if (here === places.ring) return { level: 'info', key: 'fightTip', icon: 'boxing' };
      if (here === places.theatre) return { level: 'info', key: 'theatreTip', icon: 'theatre' };
      if (here !== places.shop) return { level: 'info', key: 'driveTip', icon: 'wheel' };
      if (modes.now === 'build') return build.explain();
      if (modes.now === 'wires') return wiring.explain();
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
   * first tips follow – the crate, when a gift is waiting in it, then the test button, or (once he knows it) the
   * wish of the day.
   */
  function showOver(skipped) {
    $('skip').hidden = true;
    delete document.body.dataset.show;
    showDone();
    if (!skipped) { hannes.say('success', 'assembled', { icon: 'robot' }); playFanfare('built'); }
    placeMusic('shop');                                  // the workshop radio (after the fanfare)
    setTimeout(whenQuiet, 3000, () => here !== places.shop || delivery.remind());
    setTimeout(whenQuiet, 7000, nudgeTest, () => wish.arrived());
  }

  /**
   * One of Hannes's unasked nudges: `attempt()` tries it and answers true when it is done with (said, or nothing to
   * say) and false when a line was still on his chip – a nudge never covers his cheer for a find (src/core/help.js).
   * Then it tries again every 3 s, up to 10 times, and after that gives up (`giveUp`).
   * @param {() => boolean} attempt
   * @param {() => void} [giveUp]
   * @param {number} [tries]
   */
  function whenQuiet(attempt, giveUp = () => {}, tries = 0) {
    if (attempt()) return;
    if (tries < 10) setTimeout(whenQuiet, 3000, attempt, giveUp, tries + 1);
    else giveUp();
  }

  /** Hannes's nudge to press Prófa, or – once he knows it (the nudge doesn't come) – the wish of the day; false while he is still talking. */
  function nudgeTest() {
    if (here !== places.shop || modes.now || delivery.count) return true;
    if (hannes.tip('tip', 'pressTest', { icon: 'wheel', target: pointAt($('test')) })) return true;
    if (hannes.talking()) return false;
    wish.arrived();
    return true;
  }

  let pace = paceFor(0);                                // how calmly the place is drawn right now (core/pace.js)
  // what the last picture cost: draw calls and triangles (all passes), and the processor's time for a frame (ms, smoothed)
  const drawn = { calls: 0, triangles: 0, cpu: 0 };
  // (for the grown-up menu also the screen – CSS pixels × pixel ratio: it tells which iPad this is – whether it counts
  // as a small iPad (the light start on WebGL 2) or an old Safari (an old iPad's 'floor' start), how long this start took,
  // whether WebGL 2 can draw into half floats – every picture of the pipeline is one: without, the 3D stays black –
  // and how often the graphics were lost on this device)
  game.info = () => ({
    backend, tier: quality.tier.name + (quality.pinned ? ' (?tier)' : ''), ceiling: quality.ceiling.name, mb: quality.mb,
    fps: quality.fps, calm: pace.calm ? pace.fps : 0, ...drawn,
    screen: `${screen.width}×${screen.height} @${devicePixelRatio}`, small: smallDevice(), old: oldSafari(), startSeconds: start.seconds,
    floats: renderer.backend.gl ? renderer.backend.extensions.has('EXT_color_buffer_float') : null,
    lost: RA.list().find(e => e.code === 'RA-G02')?.n ?? 0,
  });
  if (new URLSearchParams(location.search).has('fps')) showSpeed();

  let resizeTimer = 0;
  addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      fitLens(camera);
      renderer.setSize(innerWidth, innerHeight);
      for (const place of Object.values(places)) place?.orbit.onPhone(onPhone());
      places.hall?.orbit.makeRoom(0, cssNumber('--hall-room'));
      places.lab?.orbit.makeRoom(0, cssNumber('--lab-room'), cssNumber('--lab-left'));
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
      rooms.push(hall.relight);
      const letters = egg.dress('hall', hall.scene);
      const orbit = createOrbit(camera, renderer.domElement, hall.view);
      orbit.onPhone(onPhone());
      orbit.makeRoom(0, cssNumber('--hall-room'));       // on a phone the drive buttons cover the bottom: the robot is lifted above them
      // (later: what shows in the hall later and is made ready with it – an overload's sparks, the test drive's servo rings)
      const place = {
        ...hall, look: LOOK.hall, orbit, physics, drive: null, later: () => [...hall.hidden, ...letters, ...(place.drive?.later() ?? [])],
        /** A test drive with robotData (his robot, or it with a part lent to it). */
        start(robotData) {
          /** True while part id is still kept back from him (a gift he hasn't opened, a chapter he hasn't begun). */
          const locked = id => keptBack(game.state.gifts.opened, begun(game.state.learning), id);
          return createTestDrive({
            hall, physics, robotData, hannes, camera, orbit, onBack: () => go('shop'), calm, locked,
            garden, onLend: () => lendMower(place), watch: wish.hall, onTipped: build.tipped, measuring: course.measuring, arranged,
            /** His programs to run in the hall: the row he is building for this robot in the lab (unless a card holds it), then his shelf's cards. */
            programs() {
              const { programs, shelf } = game.state.lab, row = cleanProgram(programs[robotData.id]), cards = shelf.map(c => c.blocks);
              return row.length && cardOf(shelf, row) < 0 ? [row, ...cards] : cards;
            },
          });
        },
      };
      await freshDrive(place);
      return place;
    } catch (e) { RA.report('RA-G03', 'hall', e); return null; }
  }

  /**
   * Build the lab, his robot there and its physics (the first time he presses "Forrita"). Returns the place, or null if
   * it can't open (RA-F01 or RA-G03 is logged).
   */
  async function openLab() {
    const physics = await loadPhysics();
    if (!physics) return null;
    try {
      const lab = await inTurn(() => createLab(renderer));
      rooms.push(lab.relight);
      const letters = egg.dress('lab', lab.scene);
      const orbit = createOrbit(camera, renderer.domElement, lab.view);
      orbit.onPhone(onPhone());
      orbit.makeRoom(0, cssNumber('--lab-room'), cssNumber('--lab-left'));   // the blocks cover the left and the bottom: the grid sits in what is left
      /** His shelf of programs in the save (Forritin mín: every robot's), read anew each time (a backup may replace the save). */
      const store = {
        get shelf() { return game.state.lab.shelf; },
        get bin() { return game.state.lab.bin; },
        /** Keep a new shelf and bin, and save. */
        keep(shelf, bin) { Object.assign(game.state.lab, { shelf, bin }); game.persist(); },
      };
      const place = {
        ...lab, look: LOOK.lab, orbit, physics, drive: null, later: () => [...lab.hidden, ...letters],
        /** A lab session with robotData (his robot) and the row he was building for it last time. */
        start: robotData => createLabRun({
          lab, physics, robotData, program: cleanProgram(game.state.lab.programs[robotData.id]), store, hannes, camera, orbit, calm, onBack: () => go('shop'),
          /** The step button is his once he has finished chapter 2 (Fyrstu forritin). */
          canStep: () => won(game.state.learning, 'step'),
          onTheatre: () => go('theatre'),
          /** He changed his row: keep it with his robot's id, and save. */
          onProgram(blocks) { game.state.lab.programs[robotData.id] = blocks; game.persist(); },
        }),
      };
      await freshDrive(place);
      return place;
    } catch (e) { RA.report('RA-G03', 'lab', e); return null; }
  }

  /**
   * Build the ring and a fight with his robot (the first time he presses "Bardagi"). Returns the place, or null if it
   * can't open (RA-F01 or RA-G03 is logged).
   */
  async function openRing() {
    const physics = await loadPhysics();
    if (!physics) return null;
    try {
      const ring = await inTurn(() => createRing(renderer));
      rooms.push(ring.relight);
      const orbit = createOrbit(camera, renderer.domElement, ring.view);
      orbit.onPhone(onPhone());
      const place = {
        ...ring, look: LOOK.ring, orbit, physics, drive: null, later: () => [...ring.hidden, ...(place.drive?.later() ?? [])],
        /** A fight with robotData (his robot); the fights fought and won are kept in the save. */
        start: robotData => createFight({
          ring, physics, robotData, hannes, orbit, camera, pictures, calm, prepare: preparer(place), level: () => SHOW_LEVEL[quality.tier.name] ?? 2,
          onBack: () => go('shop'), record: game.state.fights, persist: () => game.persist(),
        }),
      };
      await freshDrive(place);
      return place;
    } catch (e) { RA.report('RA-G03', 'ring', e); return null; }
  }

  /**
   * Build the theatre and its physics (the first time he taps the theatre button in the lab). Every visit is a new show
   * (fresh): the robots and their programs may have changed since the last. Returns the place, or null if it can't
   * open (RA-F01 or RA-G03 is logged).
   */
  async function openTheatre() {
    const physics = await loadPhysics();
    if (!physics) return null;
    try {
      const theatre = await inTurn(() => createTheatre(renderer));
      rooms.push(theatre.relight);
      const orbit = createOrbit(camera, renderer.domElement, theatre.view);
      orbit.onPhone(onPhone());
      // (later: what shows in the theatre later and is made ready with it – the high five's stars)
      const place = {
        ...theatre, look: LOOK.theatre, orbit, physics, drive: null, fresh: true,
        /**
         * A show with two of his robots (or his and Hannes's) and their programs as they are now (src/logic/show.js castOf) –
         * the very first one is Hannes's duet, and then it is his own to make.
         */
        start() {
          const first = !game.state.theatre.seen;
          game.state.theatre.seen = true;
          game.persist();
          return createShowRun({
            theatre, physics, camera, orbit, hannes, first, calm, onBack: () => go('lab'),
            cast: castOf({ pad: bench.robot, robots: game.state.robots, rows: game.state.lab.programs, spare: EXAMPLES.hannes(), canPlay: canBuild, first }),
          });
        },
        later: () => [...theatre.hidden, ...(place.drive?.later() ?? [])],
      };
      return place;
    } catch (e) { RA.report('RA-G03', 'theatre', e); return null; }
  }

  // his own test hall in the save (Brautasmiðja, src/sim/arrange.js): the props as he placed them, read anew each time (a
  // backup may replace the save)
  const arranged = {
    /** His props (null: the hall as built). */
    get props() { return game.state.hall.props; },
    /** Keep his props (null: the hall as built) – on the course he is on too – and save. @param {HallProp[] | null} props */
    keep(props) { game.state.hall.props = game.state.hall.courses[game.state.hall.course] = props; game.persist(); },
    /** His three courses (null: the hall as built) and the one he is on (0–2). */
    get courses() { return game.state.hall.courses; },
    get course() { return game.state.hall.course; },
    /** Go to course i: its hall is his hall now, and saved so. @param {number} i */
    choose(i) { game.state.hall.course = i; game.state.hall.props = game.state.hall.courses[i]; game.persist(); },
    /** The name of the quality tier now (how much hall there is room for). */
    tier: () => quality.tier.name,
  };

  // the garden's stars in the save: the most he has earned (src/sim/garden.js)
  const garden = {
    /** The most stars he has earned in the garden (0–3). */
    get best() { return game.state.garden.stars; },
    /** He has earned this many stars in a round now: kept when it is more than before. */
    earned(stars) {
      if (stars <= game.state.garden.stars) return;
      game.state.garden.stars = stars;
      game.persist();
    },
  };

  /**
   * Give a place with physics (the hall, the lab) a session with his robot as it is now (or with robotData: his robot
   * with a part lent to it). One made for an older version of the robot (he has painted it since, or it was a lent one)
   * is ended first, so the place always shows the robot he sees in the workshop.
   */
  async function freshDrive(place, robotData = bench.robot) {
    if (place.drive?.robotData === robotData) return;
    place.drive?.dispose();
    place.drive = null;                      // no frames for the old session while the new one is made
    place.drive = await place.start(robotData);
  }

  /**
   * A lesson put another of Hannes's ready robots on the workbench while he is in the hall (a step's `robot`: the same robot with
   * two battery boxes more, or without): under a quick wipe (the old robot's graphics programs go with it, and the new one's are
   * built again while the screen is covered) the hall gets a drive of it, the lesson still watching and the speed switch as it was –
   * and, the wipe gone, a pop of sparks marks where parts came or went. He never leaves the hall: the robot stands where it stood.
   */
  async function refit() {
    const place = places.hall, old = place.drive, robot = bench.robot;
    if (here !== place || old.robotData === robot || moving) return;
    moving = true;
    veilAt(1);
    await veil(true, '');
    const now = robot.parts.map(p => p.n), was = old.robotData.parts.map(p => p.n);
    const gone = old.pointsOf(was.filter(n => !now.includes(n)));
    old.leave();
    await freshDrive(place);
    await place.drive.teach(course.hall(), course.kit(), course.won(), course.wonToday(), true);
    place.drive.enter();
    await frames(2);
    await uncover();
    place.drive.pop([...gone, ...place.drive.pointsOf(now.filter(n => !was.includes(n)))]);
  }

  /**
   * The place under the wipe is ready: taps work again from now – a button he can see is a button he can press, also
   * while the panel is still sliding away (a new change of place then cuts the old wipe short). Resolves when it is gone.
   */
  function uncover() {
    moving = false;
    return veil(false);
  }

  /**
   * He started the garden with a robot that has no mower: behind the wipe, the hall gets a test drive of his robot with
   * a mower lent to it (src/workshop/edit.js lend – never saved), standing in front of the garden. A robot with no
   * free spot facing forward: Hannes says to put a mower on its front.
   */
  async function lendMower(hall) {
    const lent = lend(bench.robot, 'mower');
    if (!lent) { hannes.say('tip', 'mowNeed', { icon: 'mower' }); return; }
    if (moving) return;
    moving = true;
    await veil(true, T.garden.title);
    hall.drive.leave();
    await freshDrive(hall, lent);
    hall.drive.enter();
    hall.drive.toGarden(true);
    await frames(2);
    await uncover();
  }

  /**
   * Go to another place ('shop', 'hall', 'lab', 'ring' or 'theatre'): cover the screen, swap the scene, camera control, pipeline
   * and buttons, uncover. Taps during the change are ignored. A place that starts anew every visit (fresh: the theatre)
   * ends its session when he leaves it. whileCovered() runs first behind the wipe (a lesson sets its
   * stage there: the robot it lends drives in the hall). Going to where he is only runs it, under the wipe.
   * @param {string} name
   * @param {() => void} [whileCovered]
   */
  async function go(name, whileCovered) {
    if (places[name] === here) { if (whileCovered) await cover(T.placeNames[name], whileCovered); return; }
    if (moving) return;
    moving = true;
    pictures.hold(name !== 'shop');          // (no part pictures are drawn away from the workshop: their shaders would stall the hall's first drive)
    veilAt(0);
    await veil(true, T.placeNames[name]);
    modes.close();                           // leaving the shop: painting, building, wiring or the garage closes
    whileCovered?.();                        // (after it: a lesson may open the screen its step needs)
    places[name] ??= await ({ lab: openLab, ring: openRing, theatre: openTheatre }[name] ?? openHall)();
    const next = places[name];
    if (next?.physics) await freshDrive(next);
    if (next) {
      const left = here;
      left.drive?.leave();
      diary.closed(document.body.dataset.place);
      diary.opened(name);
      here = next;
      if (left.fresh) { left.drive?.dispose(); left.drive = null; }
      for (const p of Object.values(places)) if (p) p.orbit.controls.enabled = p === here;
      await newPipeline(veilAt);
      document.body.dataset.place = name;
      placeMusic(name);
      if (here === places.hall) await places.hall.drive.teach(course.hall(), course.kit(), course.won(), course.wonToday());   // a lesson watches the hall (or nothing does: the measuring tools and prizes he has)
      if (here === places.lab) places.lab.drive.teach(course.lab());                         // a lesson sets out its things in the lab (or nothing does)
      here.drive?.enter();
      await frames(2);                       // the new place's first (slowest) frame is drawn while the screen is still covered
    } else hannes.say('warning', 'hallClosed');
    pictures.hold(here !== places.shop);
    quality.arrived();                       // (the new place's first, hitchy seconds don't count as slow)
    await uncover();
    if (!moving && here === places.shop) wish.arrived();             // (the wish of the day, if he hasn't heard it yet today)
  }

  /**
   * The wipe over the screen, with `name` on it, while fn() changes what is under it (a lesson sets its stage in the
   * workshop). Taps meanwhile are ignored, as while going to another place; once the screen is uncovered they work.
   * @param {string} name
   * @param {() => void} fn
   */
  async function cover(name, fn) {
    if (moving) return;
    moving = true;
    veilAt(1);
    await veil(true, name);
    fn();
    await frames(2);
    await uncover();
  }

  const timer = new Timer(), idle = createIdle(camera);
  // a felt bump (src/core/feel.js – the iPad's stand-in for vibration): the camera gives a short, small shake
  let shake = 0;
  onBump(level => { shake = Math.max(shake, level); }, calm);
  let sinceDrawn = 0, shadowAge = 0;
  let shownMove = '';                                  // the move a robot on screen plays by itself (body data-move, for the tests)
  let shownGhost = false;                              // a ghost run is drawn in the hall (body data-ghost, for the tests)
  /**
   * One frame of the game: the simulation, the camera, Hannes and the buttons, then the picture – unless the picture
   * pipeline is warming up (ready) or the graphics are lost: then the game goes on and the screen keeps its last
   * picture (a drive button held meanwhile still drives: B-054).
   */
  const loop = now => {
    timer.update(now);
    // calm: a still place nobody touches is drawn 30 (later 20) times a second (battery and heat; the iPad stays cool).
    // Between calm frames nothing is worked out at all; the next frame catches up on the time in one step. A tier with
    // a pace of its own ('floor', gfx/quality.js) is drawn at that pace while he plays too.
    const real = timer.getDelta();
    sinceDrawn += real;
    const quiet = (!here.drive || here.drive.still) && !delivery.busy && !shop.assembling && !build.busy && !egg.busy;
    const next = paceFor(quiet ? idle.still(real) : 0, quality.tier.fps);
    if (next !== pace) {
      if (next.rest !== pace.rest) { if (next.rest) diary.pause(); else diary.resume(); }   // resting: nobody is playing
      pace = next;
      document.body.toggleAttribute('data-rest', pace.rest);
    }
    if (sinceDrawn < pace.gap) return;
    const drawing = ready && !lost, began = performance.now();                    // the processor's time for this frame, for ?fps (not the simulation's)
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
    here.update(timer.getElapsed(), dt, still, camera.position);
    egg.update(dt, still);
    if (here === places.shop) { delivery.update(dt); wiring.update(dt); }
    if (drawing && !pace.calm) quality.frame(sinceDrawn * 1000);   // only lively frames drawn in full tell how fast the iPad is
    // the robot on screen moving by itself (its character, src/gfx/character.js: an idle move, its answer, a bow)
    const move = (here === places.shop ? shop.character?.moving : here.drive && 'moving' in here.drive ? here.drive.moving : '') || '';
    if (move !== shownMove) document.body.dataset.move = shownMove = move;
    const ghosted = !!(here.drive && 'ghosted' in here.drive && here.drive.ghosted);
    if (ghosted !== shownGhost) document.body.toggleAttribute('data-ghost', shownGhost = ghosted);
    // the sun's shadow: every lively frame; when calm only while something in it still moves, 10 times a second
    shadowAge += sinceDrawn;
    if (shadowDue(!pace.calm, (here.stirs?.() ?? false) || !!move, shadowAge)) { here.sun.shadow.needsUpdate = true; shadowAge = 0; }
    sinceDrawn = 0;
    if (!drawing) return;
    pipeline.render();
    if (firstFrames && --firstFrames === 0) drewFirst();
    drawn.calls = renderer.info.render.drawCalls;
    drawn.triangles = renderer.info.render.triangles;
    drawn.cpu += (performance.now() - began - drawn.cpu) * 0.1;
  };
  renderer.setAnimationLoop(loop);

  let lost = false;                                     // true from losing the graphics until they are built again
  let losses = 0;                                       // how often they were lost in this start
  let setUp = false, lostEarly = false;                 // set up: everything regain() needs exists (lost before that: dealt with then)
  /** @type {Promise<void> | null} */
  let regaining = null;

  /**
   * The graphics were lost (RA-G02 is logged: gfx/renderer.js). In view it means the iPad ran short of graphics
   * memory: one quality tier lower for good (gfx/quality.js). Out of view or just back it says nothing about the tier
   * (iPadOS may take the graphics of a page in the background, and iPadOS 16 loses them when it is locked and woken:
   * D-085). Either way they are built again in place (regain): he stays where he was.
   */
  function lostGraphics() {
    if (!setUp) { lostEarly = true; return; }
    if (!document.hidden && performance.now() - shownAt > 2000) quality.lost();
    lost = true;
    losses++;
    pictures.use(null);
    regaining ??= regain().finally(() => { regaining = null; });
  }

  /**
   * Build the graphics again on the same canvas once they can be had (gfx/renderer.js), behind the wipe with its bar:
   * the old renderer and pipeline are freed, a new renderer made at the quality tier, the pictures only the graphics
   * chip kept drawn again (the blueprints, each built place's reflections), and the place's pipeline warmed up.
   * Everything else – the place, the camera, his robot, the test drive, the save – was never touched. Lost again
   * meanwhile: once more. If they don't come back (or can't be built), the game starts again – the last resort (RA-G06).
   */
  async function regain() {
    let back = regained(renderer);                      // listening at once, so their coming back isn't missed
    veilAt(0);
    await veil(true, T.waking);
    let seen = -1;
    while (seen !== losses) {
      seen = losses;
      try {
        await inTurn(async () => {
          ready = false;
          pipeline?.dispose();
          pipeline = null;
          await renderer.dispose();                     // (its graphics are gone: this frees what the game kept of them)
          if (!await back) throw new Error('not back');
          ({ renderer } = await startRenderer(canvas, () => lostGraphics(), switches.webgpu));
          fit(quality.tier);
          renderer.setSize(innerWidth, innerHeight);
          for (const [i, relight] of rooms.entries()) await relight(renderer, k => veilAt(0.3 * (i + k) / rooms.length));
          pictures.use(renderer, shop.scene.environment);
          lost = false;
          renderer.setAnimationLoop(loop);
        });
      } catch (e) {
        RA.report('RA-G06', String(e?.message ?? e).slice(0, 40), e);
        restart(false);
        return;
      }
      await newPipeline(k => veilAt(0.3 + 0.7 * k));
      back = regained(renderer);                        // (lost again meanwhile: once more)
    }
    await frames(2);
    await veil(false);
  }
  setUp = true;
  if (lostEarly) lostGraphics();

  await warmed;
  await firstDrawn;
  watch.done();
  start.done();
  $('status').textContent = '';
  $('warmth').hidden = true;
  endToy();
  $('start').hidden = false;
  $('start').addEventListener('click', () => {
    $('title').classList.add('gone');
    document.body.dataset.place = 'shop';
    document.body.dataset.show = 'assembly';
    diary.note('session');
    egg.session();
    diary.opened('shop');
    $('skip').hidden = false;
    // iPad Safari only lets sound start inside a tap; Hannes says hello once it can be heard
    unlock().then(() => hannes.say('info', 'hello'));
    if (!calm()) { glide.from.copy(camera.position); glide.k = 0; }
    intro.play();
  });
  $('skip').addEventListener('pointerdown', () => intro.skip());
  // Forrita: to the lab – its button on the right above the garage's (asleep in a lesson: src/ui/asleep.js)
  const labButton = Object.assign(document.createElement('button'), { id: 'labOpen', innerHTML: `${iconSvg('blocks')}<span>${T.lab.open}</span>` });
  labButton.dataset.allow = 'lab';
  $('test').before(labButton);
  labButton.addEventListener('click', () => go('lab'));
  // Prófa: to the hall (no warning that it would tip: tipping over there is the funny lesson)
  $('test').addEventListener('click', () => {
    hannes.did('pressTest');
    go('hall');
  });
  // Bardagi: to the ring (built in JavaScript: its words are T.fight's; hidden while a mode or a lesson is open, fight.css)
  const ringButton = Object.assign(document.createElement('button'), { id: 'ringOpen', innerHTML: `${iconSvg('boxing')}<span>${T.fight.open}</span>` });
  $('test').after(ringButton);
  ringButton.addEventListener('click', () => go('ring'));
  document.body.classList.add('ready');
  RA.started();
  startReportHome({ game, diary });                     // the daily report to the owner, if a grown-up turned it on (a little later)
}

/**
 * Cover the screen (cover = true, showing the name of the place we go to) or uncover it again: a dark hologram
 * panel wipes in from the left and away to the right; with calm motion it only fades. Resolves when done.
 */
function veil(cover, name = '') {
  const el = $('veil'), move = calm() ? FADE : WIPE;
  if (cover) el.querySelector('b').textContent = name;
  el.hidden = false;
  el.toggleAttribute('data-leaving', !cover);          // (a wipe on its way out never takes a touch: the buttons under it are already his)
  for (const a of el.getAnimations()) a.cancel();
  return el.animate(cover ? move.in : move.out, { duration: cover ? 320 : 420, easing: cover ? 'ease-in' : 'ease-out', fill: 'forwards' })
    .finished.then(() => { el.hidden = !cover; }, () => {});   // (a wipe cut short by the next one: that one shows it)
}
/** How far the next place's graphics have come (0–1): the bar under its name on the wipe. @param {number} k */
const veilAt = k => $('veil').style.setProperty('--k', k.toFixed(3));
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
 * Start the game again after its graphics failed (WebGPU at the start, or graphics lost that couldn't be built again), saying why on the title for a moment first (instead of the loading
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

boot();
