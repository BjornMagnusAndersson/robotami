// @ts-check
/* ---------------------------------------------------------------
   Pictures of parts (the build screen's tray) and of whole robots (the
   garage's cards). Each is drawn by the game's one renderer into a
   small picture of its own – lit like the bay (its reflections, a
   warm key light, a cool rim light) – and kept as an image to show.
   They are made one after the other in the background (a part's
   picture once, starting when the opening show is over), so opening
   the tray never waits or stutters. Each is drawn in turn with the
   renderer's other background work, its materials warmed up first
   for its very picture (gfx/line.js). A robot's picture is made when
   asked for; the garage asks again when the robot has changed.

   The renderer draws into a picture in linear light, without the
   screen's tone mapping, so the pixels are developed here the way the
   picture pipeline develops the screen (the same neutral tone mapping,
   then sRGB).

   The parts' pictures are kept between starts (the browser's Cache
   Storage, 'robotami-pictures', one PNG per part and game build), so
   they are drawn only once per update of the game, not every start.
   Pictures of older builds are thrown away.
   --------------------------------------------------------------- */
import { Scene, PerspectiveCamera, DirectionalLight, HemisphereLight, RenderTarget, HalfFloatType, Box3, Sphere, Vector3, Color, DataUtils } from 'three/webgpu';
import { buildRobot, disposeRobot } from '../parts/build.js';
import { lookOf } from '../gfx/paint.js';
import { isLooseWheel } from '../parts/registry.js';
import { inTurn, warm } from '../gfx/line.js';

const PART_SIZE = 192;                                   // pixels across a part's picture (a tile shows it at about half that)
const ROBOT_SIZE = 256;                                  // pixels across a robot's picture (a garage card shows it at about half that)
const ROBOT_DRAWN = 384;                                 // a robot is drawn bigger, then cut to its own outline and shrunk to ROBOT_SIZE
const VIEW = new Vector3(0.95, 0.7, 1.5).normalize();     // where the camera looks from: in front, to the right, a little above
const STORE = () => RA.home + '-pictures';               // the kept part pictures (src/web/sw.js leaves this cache alone)

/** Where part `id`'s picture is kept: under this build's id, so a new build (new looks) makes them again. */
const keptAt = id => `pictures/${RA.build}/${id}.png`;

/**
 * The kept pictures: Cache Storage, opened once; pictures of other builds are thrown away. A promise of the cache,
 * or of null where there is none (an old browser, a page not served over https): then pictures are just drawn.
 */
function openKept() {
  if (!globalThis.caches) return Promise.resolve(null);
  return caches.open(STORE()).then(async store => {
    for (const old of await store.keys()) if (!old.url.includes(`/pictures/${RA.build}/`)) store.delete(old);
    return store;
  }).catch(() => null);
}

/** @type {Float32Array | null} */
let halves = null;
/**
 * Every half float's value, by its 16 bits (made the first time it is needed, 65 536 of them): reading a picture's
 * pixels is then a lookup – converting each one on its own took a third of a second per picture.
 */
const halfFloats = () => (halves ??= Float32Array.from({ length: 65536 }, (_, bits) => DataUtils.fromHalfFloat(bits)));

/** Linear light (0 … any) to an sRGB byte. */
const toByte = v => Math.round(255 * Math.min(1, v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));

/**
 * The Khronos "PBR Neutral" tone mapping (three.js NeutralToneMapping, the screen's), on one pixel [r, g, b] in place:
 * colours stay true, only highlights are rolled off.
 */
function neutral(c) {
  const low = Math.min(c[0], c[1], c[2]), offset = low < 0.08 ? low - 6.25 * low * low : 0.04;
  for (let i = 0; i < 3; i++) c[i] -= offset;
  const peak = Math.max(c[0], c[1], c[2]), start = 0.76;
  if (peak < start) return;
  const d = 1 - start, top = 1 - (d * d) / (peak + d - start), wash = 1 - 1 / (0.15 * (peak - top) + 1);
  for (let i = 0; i < 3; i++) c[i] = c[i] * (top / peak) * (1 - wash) + top * wash;
}

/**
 * Set up the picture maker. after = a promise: no picture is drawn before it is fulfilled (main.js: the opening show
 * is over) – nor before use() gave it the game's renderer and the bay's reflections (the shop scene's environment map).
 * Returns { of(def, first), into(def, img), robot(data) }: promises of pictures as image addresses (or null if one
 * couldn't be made: RA-G04), and use(renderer, environment): the graphics are there, lost (null) or built again.
 */
export function createPictures({ after }) {
  /** @type {any} */
  let renderer = null;                                 // the game's renderer (use): null until the shop is built, and while the graphics are lost
  const scene = new Scene();
  const key = new DirectionalLight(0xfff0dc, 3.2), rim = new DirectionalLight(0x9fdcff, 2.4);
  key.position.set(5, 8, 7);
  rim.position.set(-7, 4, -6);
  scene.add(key, rim, new HemisphereLight(0x9fc0ff, 0x2a2622, 0.7));
  const camera = new PerspectiveCamera(24, 1, 0.1, 200);
  const clear = new Color(), pixel = [0, 0, 0];
  const sheets = new Map();                            // size → { target, canvas, pen, image }: where pictures of that size are drawn
  const made = new Map();                              // part id → promise of its picture
  const kept = openKept();
  const waiting = [];                                  // picture jobs not started yet: { detail, job, done, first }
  let busy = false;                                    // a picture is being made (one at a time)
  /** @type {Promise<void> | null} */
  let held = null;                                     // while the game is away from the workshop: a promise hold(false) fulfils (no picture is started)
  /** @type {() => void} */
  let release = () => {};                              // fulfils `held`
  let fitted = null;                                   // the canvas a robot's picture is cut and shrunk into (made the first time)
  /** @type {(value?: any) => void} */
  let cameBack = () => {};
  let back = new Promise(done => { cameBack = done; });   // while there are no graphics: a promise use() fulfils when there are

  /** The render target and canvas for pictures `size` pixels across (made the first time). */
  function sheet(size) {
    if (!sheets.has(size)) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      const pen = canvas.getContext('2d');
      sheets.set(size, { target: new RenderTarget(size, size, { type: HalfFloatType, samples: 4 }), canvas, pen, image: pen.createImageData(size, size) });
    }
    return sheets.get(size);
  }

  /**
   * Draw `object` (a part or a robot, already built) into a picture `size` pixels across; returns it as a PNG (a Blob). With
   * `fit`, the picture is cut to the object's own outline and shrunk into one `fit` pixels across (so a tall, thin
   * robot fills its card as well as a wide one).
   */
  async function draw(object, size, fit = 0) {
    const { target, canvas, pen, image } = sheet(size);
    scene.add(object);
    object.updateMatrixWorld(true);
    const ball = new Box3().setFromObject(object).getBoundingSphere(new Sphere());
    const distance = ball.radius / Math.sin((camera.fov * Math.PI) / 360);
    camera.position.copy(ball.center).addScaledVector(VIEW, distance);
    camera.near = distance / 10; camera.far = distance * 3;
    camera.updateProjectionMatrix();
    camera.lookAt(ball.center);
    try {
      await inTurn(async () => {
        // warmed up for this very picture (its format, its samples), then drawn
        await warm(renderer, target, () => { renderer.setRenderTarget(target); return renderer.compileAsync(object, camera, scene); });
        renderer.getClearColor(clear);
        const alpha = renderer.getClearAlpha();
        renderer.setClearColor(0x000000, 0);
        renderer.setRenderTarget(target);
        renderer.render(scene, camera);
        renderer.setRenderTarget(null);
        renderer.setClearColor(clear, alpha);
      });
      develop(await renderer.readRenderTargetPixelsAsync(target, 0, 0, size, size), image, size);
    } finally { disposeRobot(object); }
    pen.putImageData(image, 0, 0);
    const picture = fit ? cut(canvas, image, fit) : canvas;
    return new Promise(done => picture.toBlob(done));
  }

  /** Cut a drawn picture to what isn't see-through, with a small margin, and shrink it into a canvas `fit` pixels across. */
  function cut(canvas, image, fit) {
    const size = canvas.width;
    let x0 = size, y0 = size, x1 = -1, y1 = -1;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (image.data[(y * size + x) * 4 + 3] < 8) continue;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
    if (!fitted) { fitted = document.createElement('canvas'); fitted.width = fitted.height = fit; }
    const pen = fitted.getContext('2d');
    pen.clearRect(0, 0, fit, fit);
    if (x1 < 0) return fitted;
    const w = x1 - x0 + 1, h = y1 - y0 + 1, scale = fit / (Math.max(w, h) * 1.06);
    pen.drawImage(canvas, x0, y0, w, h, (fit - w * scale) / 2, (fit - h * scale) / 2, w * scale, h * scale);
    return fitted;
  }

  /** Draw a part as it comes from the catalogue, in its own paint; returns its picture (a PNG Blob). */
  function drawPart(def) {
    const part = def.build(lookOf(def.paint));
    if (isLooseWheel(def)) part.rotation.set(0, -0.45, -Math.PI / 2);   // stood up as on a robot's left side, its face turned to us: the glow ring (power) or a free wheel's grey hub shows
    if (def.face) part.rotation.set(Math.PI / 2, -0.35, 0, 'YXZ');       // a mask stood up as on a robot's front, its face turned a little to us
    return draw(part, PART_SIZE);
  }

  /**
   * Put a picture job in the line; it gives a promise of its picture. One is made at a time; a `first` job (a robot
   * he is looking at in the garage) goes ahead of the parts still waiting. A picture that can't be made is logged
   * (RA-G04) and is null.
   */
  function inLine(detail, job, first = false) {
    return new Promise(done => {
      const at = first ? waiting.findIndex(w => !w.first) : -1;
      waiting.splice(at < 0 ? waiting.length : at, 0, { detail, job, done, first });
      next();
    });
  }

  /**
   * The graphics are there (next = the renderer, bay = the bay's reflections), were lost (next = null: pictures wait)
   * or were built again (the new renderer and reflections).
   * @param {any} next
   * @param {any} [bay]
   */
  function use(next, bay = null) {
    if (!next) { if (renderer) back = new Promise(done => { cameBack = done; }); } else { scene.environment = bay; cameBack(); }
    renderer = next;
  }

  /**
   * Make the next picture in the line, if none is being made now (nor while the graphics are lost). One the graphics
   * were lost under (use, or lost before the game heard of it: then the pictures wait for use too, instead of trying
   * again and again in a page that never gets to hear) is blank or broken, so it goes back to the front of the line
   * instead – never kept.
   */
  async function next() {
    if (busy || !waiting.length) return;
    busy = true;
    await after;
    await back;
    while (held) await held;
    const waits = /** @type {typeof waiting[number]} */ (waiting.shift()), drawer = renderer;
    /** True if the graphics were lost while the picture was made. */
    const lostMeanwhile = () => renderer !== drawer || drawer.backend.gl?.isContextLost();
    /** Back to the front of the line, to be made once the graphics are back (the game hasn't heard yet: wait for it). */
    const again = () => { waiting.unshift(waits); if (renderer === drawer) use(null); };
    try {
      const picture = await waits.job();
      if (lostMeanwhile()) again(); else waits.done(picture);
    } catch (e) {
      if (lostMeanwhile()) again(); else { RA.report('RA-G04', waits.detail, e); waits.done(null); }
    }
    busy = false;
    next();
  }

  /**
   * Turn the drawn pixels (half floats, linear light, edges mixed with the see-through background) into `image`:
   * tone mapped, sRGB, rows top to bottom. WebGL reads the picture bottom row first, WebGPU top row first.
   */
  function develop(data, image, size) {
    const flip = !renderer.backend.isWebGPUBackend, value = halfFloats();
    for (let y = 0; y < size; y++) {
      const row = flip ? size - 1 - y : y;
      for (let x = 0; x < size; x++) {
        const from = (row * size + x) * 4, to = (y * size + x) * 4, a = value[data[from + 3]];
        for (let i = 0; i < 3; i++) pixel[i] = a > 0.004 ? value[data[from + i]] / a : 0;
        neutral(pixel);
        for (let i = 0; i < 3; i++) image.data[to + i] = toByte(pixel[i]);
        image.data[to + 3] = Math.round(255 * Math.min(1, a));
      }
    }
  }

  /**
   * Part `def`'s picture as an image address: the kept one if there is one, otherwise drawn (in the line) and kept for
   * the next start. Keeping is not important: if it fails, the picture is simply drawn again next time. Null if the
   * picture couldn't be made. first = it goes ahead of the pictures still waiting.
   */
  async function partPicture(def, first) {
    const store = await kept, at = keptAt(def.id);
    const hit = await store?.match(at).catch(() => null);
    if (hit) return URL.createObjectURL(await hit.blob());
    const png = await inLine(def.id, () => drawPart(def), first);
    if (!png) return null;
    store?.put(at, new Response(png, { headers: { 'content-type': 'image/png' } })).catch(() => {});
    return URL.createObjectURL(png);
  }

  /**
   * Keep new pictures from starting (on) or let them go on (off). The game holds them while he is in the test hall (or
   * on the way): making a picture builds shader programs, which on an iPad stops everything for a moment – the first
   * start after an update still has the whole tray to draw, and a press on ⬆ must not wait for that.
   * @param {boolean} on
   */
  function hold(on) {
    if (on && !held) held = new Promise(done => { release = () => done(); });
    else if (!on && held) { release(); held = null; }
  }

  return /** @satisfies {Sealed} */ ({
    use,
    hold,
    /**
     * A promise of part `def`'s picture (an image address, or null if it couldn't be made); each is made once.
     * first = true: when it still has to be drawn, it goes ahead of the pictures waiting (a gift's part, for its card).
     */
    of(def, first = false) {
      if (!made.has(def.id)) made.set(def.id, partPicture(def, first).catch(e => { RA.report('RA-G04', def.id, e); return null; }));
      return made.get(def.id);
    },
    /** Show part `def`'s picture in an <img> (hidden until then) once it is made. @param {PartDef} def @param {HTMLImageElement} img */
    into(def, img) {
      this.of(def).then(url => { if (url) { img.src = url; img.hidden = false; } });
    },
    /**
     * A promise of a picture of a whole robot (saved-robot data), made now: the caller keeps it, and frees an old one
     * with URL.revokeObjectURL when the robot has changed. Null if it couldn't be made, or if the robot has no part
     * this game knows (nothing to draw).
     */
    robot(data) {
      return inLine(`robot ${data?.id}`, () => {
        const built = buildRobot(data, RA.report);
        if (!built.parts.length) { disposeRobot(built.group); return null; }
        return draw(built.group, ROBOT_DRAWN, ROBOT_SIZE).then(png => URL.createObjectURL(png));
      }, true);
    },
  });
}
