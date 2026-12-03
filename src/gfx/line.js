// @ts-check
/* ---------------------------------------------------------------
   The renderer's background work, one job at a time, in the order
   asked: warming materials up (warm), drawing a picture of its own
   (the build tray's and the garage's pictures) and building a place
   (its environment capture draws the scene into a picture of its own
   and frees it again).

   Warming up: the first time a material is drawn in a new way (in
   another pass of the picture pipeline, into another kind of picture,
   on a skinned or plain mesh …), three.js writes its shader and the
   graphics chip builds a program for it. Done on the spot that stops
   everything – hundreds of milliseconds per program, seconds for a
   room (B-028). So the game makes them ready ahead, on the side: warm
   lets three.js's compile write the shaders in small steps between
   frames and the chip build the programs in the background, for the
   very pictures they will be drawn into; settle does the same for
   drawing that can't be compiled ahead (the picture pipeline's own
   effects, the sun's shadow, one-off pictures).

   Why they must not overlap (B-026): a compile works in small steps
   between frames and keeps a note of the depth picture it draws
   against. three.js shares that note with every picture of the same
   kind (same format, a depth buffer, the same camera type – the size
   does not count), and the environment capture's picture is one of
   them. Freed in the middle of a compile, it left the note pointing at
   a freed depth picture, and the compile's next step failed ("Failed
   to read the 'depthStencil' property … 'format' … is undefined").
   The smoke test checks that three.js still needs this, and that it
   is enough.
   --------------------------------------------------------------- */

import { CubeRenderTarget, PMREMGenerator, PerspectiveCamera, HalfFloatType, LinearSRGBColorSpace } from 'three/webgpu';

/** @type {Promise<any>} */
let line = Promise.resolve();

/**
 * Run job() after every job asked for before it has finished (a failed one doesn't stop the line). Returns a promise of its result.
 * @template T
 * @param {() => T | Promise<T>} job
 * @returns {Promise<T>}
 */
export const inTurn = job => (line = line.catch(() => {}).then(job));

/**
 * While a warm-up is under way: what the renderer drew into before it (its picture, its outputs and its context).
 * @type {{ target: any, outputs: any, context: any } | null}
 */
let held = null;

/** What the renderer draws into now: its picture, outputs and context. */
const stateOf = renderer => ({ target: renderer.getRenderTarget(), outputs: renderer.getMRT(), context: renderer.contextNode });

/** Point the renderer at a picture, outputs and context. */
function use(renderer, s) {
  renderer.setRenderTarget(s.target);
  renderer.setMRT(s.outputs);
  renderer.contextNode = s.context;
}

/**
 * Warm materials up (call it in turn: inside a job of the line). start() points the renderer at the picture they
 * will be drawn into, `target` (with its outputs and context: e.g. a pass of the picture pipeline), and starts
 * three.js's compile (it lists what to make ready at once, then works on in steps between frames). The renderer stays
 * pointed there until the compile is done – a frame drawn meanwhile goes through plainly() – and is then pointed back.
 * onStep(k) tells how far the compile has come (0–1). Returns a promise.
 * @param {any} renderer
 * @param {any} target
 * @param {() => Promise<any>} start
 * @param {(k: number) => void} [onStep]
 */
export async function warm(renderer, target, start, onStep = undefined) {
  held = stateOf(renderer);
  // three.js r187's compile takes "is there a depth (and stencil) buffer" from the renderer even for a picture of its
  // own: the game's renderer has none (gfx/renderer.js), so it would make programs for drawing without depth, which
  // the real drawing (with the picture's depth buffer) can't use
  const { depth, stencil } = renderer, compile = renderer.compileAsync;
  renderer.depth = target.depthBuffer;
  renderer.stencil = target.stencilBuffer;
  // the compile tells how far it has come when it is asked to (its last argument), but a pass starts it without asking
  if (onStep) renderer.compileAsync = (scene, camera, into = null) => compile.call(renderer, scene, camera, into, e => onStep(e.loaded / e.total));
  let compiling;
  try { compiling = start(); } finally { renderer.depth = depth; renderer.stencil = stencil; delete renderer.compileAsync; }
  try { await compiling; } finally { use(renderer, held); held = null; }
}

/**
 * Run start() (a compile listing what to make ready) with everything in `scene` counted in, seen by the camera or not,
 * and `things` with it: hidden ones (or inside something hidden) as if shown – they show later: a gift's crate, the
 * bolts of the assembly show, the lights of a part still to come – and loose ones (not in a scene yet: a gift, the
 * build screen's holograms) as if they stood in the scene, so they get its lights and reflections. All is put back as
 * it was before start()'s result is returned.
 * @template T
 * @param {any} scene
 * @param {any[]} things
 * @param {() => T} start
 * @returns {T}
 */
export function everything(scene, things, start) {
  const loose = things.filter(o => !o.parent), hidden = new Set(), culled = [];
  for (const o of loose) scene.add(o);
  for (const thing of things) for (let o = thing; o; o = o.parent) if (!o.visible) hidden.add(o);
  for (const o of hidden) o.visible = true;
  scene.traverse(o => { if (o.frustumCulled) { o.frustumCulled = false; culled.push(o); } });
  try { return start(); } finally {
    for (const o of culled) o.frustumCulled = true;
    for (const o of hidden) o.visible = false;
    for (const o of loose) scene.remove(o);
  }
}

/**
 * Draw (a frame on the screen) from the renderer's own state, even while a warm-up has it pointed elsewhere: its
 * picture, outputs and context are put back for the drawing and the warm-up's again afterwards.
 * @param {any} renderer
 * @param {() => void} draw
 */
export function plainly(renderer, draw) {
  if (!held) { draw(); return; }
  const warming = stateOf(renderer);
  use(renderer, held);
  try { draw(); } finally { use(renderer, warming); }
}

/**
 * For drawing that can't be compiled ahead (call it in turn): draw() with every GPU program it needs and doesn't have
 * yet built on the side – what isn't ready is left out of that drawing – then, once they are ready, again, until a
 * drawing needed nothing new (so the last one is complete; at most 8 rounds). Whatever draw() keeps from one round to
 * the next (a shadow drawn only when asked) it must ask for again each round, or it stays as incomplete as the first.
 * On WebGL 2 the programs a drawing asked for are built after it, a few between frames: Safari 16 (and a browser
 * without KHR_parallel_shader_compile) builds each while the page waits, so one drawing asking for forty of them froze
 * the page – and its loading bar – for as long as all forty took; now each gets its own frame.
 * onStep(k) tells how far it has come (0–1; nobody knows how many rounds there will be, so the first fills half the
 * way, the next half of what is left, and so on). Returns a promise.
 * @param {any} renderer
 * @param {() => void} draw
 * @param {(k: number) => void} [onStep]
 */
export async function settle(renderer, draw, onStep = () => {}) {
  const backend = renderer.backend, create = backend.createRenderPipeline, later = !backend.isWebGPUBackend;
  for (let round = 0; round < 8; round++) {
    /** @type {Promise<void>[]} */
    const building = [];
    const asked = [];                                 // (WebGL 2) what the drawing asked a program for
    // three.js builds a program on the side when it is handed a list to put the promise of it in (its compile does that)
    backend.createRenderPipeline = (object, promises) => (later ? asked.push(object) : create.call(backend, object, promises ?? building));
    try { draw(); } finally { backend.createRenderPipeline = create; }
    const count = later ? asked.length : building.length;
    if (!count) return;
    let built = 0;
    /** One more program is built. */
    const tick = () => onStep(1 - 0.5 ** round * (1 - 0.5 * ++built / count));
    let since = performance.now();
    for (const object of asked) {
      if (performance.now() - since > STEP_MS) { await nextFrame(); since = performance.now(); }
      const before = building.length;
      create.call(backend, object, building);
      if (building.length === before) tick();         // built at once, while the page waited
    }
    await Promise.all(building.map(p => p.then(tick)));
  }
}

const STEP_MS = 12;                                   // building programs after a drawing: at most this long before the page gets a frame
/** A promise fulfilled at the next frame. */
const nextFrame = () => new Promise(done => requestAnimationFrame(done));

/**
 * Capture a room into its environment map (what shiny things in it reflect), seen from `position` out to `far`; call
 * it in turn. Only the room itself shows in it: `room` lists the scene's children it is made of (those it had when it
 * was first captured), and anything added since – a robot, toys, dust – is hidden meanwhile (captured again after the
 * graphics were lost). The room's materials are warmed up first for the capture's own kind of picture (a cube of half
 * floats with depth, as three.js's PMREMGenerator makes it), and the capture is settled, so the map is whole.
 * onStep(k) tells how far it has come (0–1). Returns a promise of the map (a texture).
 * @param {any} renderer
 * @param {any} scene
 * @param {{ far: number, position: any, room: any[] }} where
 * @param {(k: number) => void} [onStep]
 */
export async function captureRoom(renderer, scene, { far, position, room }, onStep = () => {}) {
  const away = scene.children.filter(o => o.visible && !room.includes(o));
  for (const o of away) o.visible = false;
  try { return await capture(renderer, scene, far, position, onStep); } finally { for (const o of away) o.visible = true; }
}

/**
 * Capture what shows of `scene` into an environment map, seen from `position` out to `far` (captureRoom). Returns a
 * promise of the map.
 * @param {any} renderer
 * @param {any} scene
 * @param {number} far
 * @param {any} position
 * @param {(k: number) => void} onStep
 */
async function capture(renderer, scene, far, position, onStep) {
  const size = 256, near = 0.1;
  const stand = new CubeRenderTarget(size, { type: HalfFloatType, colorSpace: LinearSRGBColorSpace, depthBuffer: true });
  const eye = new PerspectiveCamera(90, 1, near, far);
  await warm(renderer, stand, () => everything(scene, [], () => {
    renderer.setRenderTarget(stand);
    return renderer.compileAsync(scene, eye);
  }), k => onStep(k / 2));
  stand.dispose();
  const pmrem = new PMREMGenerator(renderer);
  let map = null;
  await settle(renderer, () => {
    // the shadows are drawn again with every drawing: the sun's shadow is only drawn when asked (src/core/pace.js), so
    // it would keep the first drawing's, which left out every wall not ready yet – the sun then shone through the walls
    // onto the engineer's corner, and chrome facing it showed a pink disc (B-033)
    scene.traverse(o => { if (o.isLight && o.castShadow) o.shadow.needsUpdate = true; });
    map?.dispose();
    map = pmrem.fromScene(scene, 0.02, near, far, { position, size });
  }, k => onStep(0.5 + k / 2));
  pmrem.dispose();
  return map.texture;
}
