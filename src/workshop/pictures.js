/* ---------------------------------------------------------------
   Pictures of the parts for the build screen's tray. Each part is
   drawn once, in its own paint, by the game's one renderer into a
   small picture of its own – lit like the bay (its reflections, a
   warm key light, a cool rim light) – and kept as an image the tiles
   show. They are made one after the other in the background, starting
   while the title shows, so opening the tray never waits or stutters.

   The renderer draws into a picture in linear light, without the
   screen's tone mapping, so the pixels are developed here the way the
   picture pipeline develops the screen (the same neutral tone mapping,
   then sRGB).

   The finished pictures are kept between starts (the browser's Cache
   Storage, 'robotami-pictures', one PNG per part and game build), so
   they are drawn only once per update of the game, not every start.
   Pictures of older builds are thrown away.
   --------------------------------------------------------------- */
import { Scene, PerspectiveCamera, DirectionalLight, HemisphereLight, RenderTarget, HalfFloatType, Box3, Sphere, Vector3, Color, DataUtils } from 'three/webgpu';
import { lookOf, disposeRobot } from '../parts/build.js';

const SIZE = 192;                                        // pixels across a picture (a tile shows it at about half that)
const VIEW = new Vector3(0.95, 0.7, 1.5).normalize();     // where the camera looks from: in front, to the right, a little above
const STORE = 'robotami-pictures';                       // the kept pictures (see src/web/sw.js: it leaves this one alone)

/** Where part `id`'s picture is kept: under this build's id, so a new build (new looks) makes them again. */
const keptAt = id => `pictures/${RA.build}/${id}.png`;

/**
 * The kept pictures: Cache Storage, opened once; pictures of other builds are thrown away. A promise of the cache,
 * or of null where there is none (an old browser, a page not served over https): then pictures are just drawn.
 */
function openKept() {
  if (!globalThis.caches) return Promise.resolve(null);
  return caches.open(STORE).then(async store => {
    for (const old of await store.keys()) if (!old.url.includes(`/pictures/${RA.build}/`)) store.delete(old);
    return store;
  }).catch(() => null);
}

/** Linear light (0 … any) to an sRGB byte. */
const toByte = v => Math.round(255 * Math.min(1, v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));

/**
 * The Khronos "PBR Neutral" tone mapping (three.js NeutralToneMapping, the screen's), on one pixel [r, g, b] in place:
 * colours stay true, only highlights are rolled off.
 */
function neutral(c) {
  const low = Math.min(...c), offset = low < 0.08 ? low - 6.25 * low * low : 0.04;
  for (let i = 0; i < 3; i++) c[i] -= offset;
  const peak = Math.max(...c), start = 0.76;
  if (peak < start) return;
  const d = 1 - start, top = 1 - (d * d) / (peak + d - start), wash = 1 - 1 / (0.15 * (peak - top) + 1);
  for (let i = 0; i < 3; i++) c[i] = c[i] * (top / peak) * (1 - wash) + top * wash;
}

/**
 * Set up the picture maker. renderer = the game's renderer; environment = the bay's reflections (the shop scene's
 * environment map); prepare(object, scene) = makes an object's materials ready on the GPU (main.js's compile queue).
 * Returns { of(def) }: a promise of a part's picture as an image address (or null if it couldn't be made: RA-G04).
 */
export function createPictures({ renderer, environment, prepare }) {
  const scene = new Scene();
  scene.environment = environment;
  const key = new DirectionalLight(0xfff0dc, 3.2), rim = new DirectionalLight(0x9fdcff, 2.4);
  key.position.set(5, 8, 7);
  rim.position.set(-7, 4, -6);
  scene.add(key, rim, new HemisphereLight(0x9fc0ff, 0x2a2622, 0.7));
  const camera = new PerspectiveCamera(24, 1, 0.1, 200);
  const target = new RenderTarget(SIZE, SIZE, { type: HalfFloatType, samples: 4 });
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const pen = canvas.getContext('2d'), image = pen.createImageData(SIZE, SIZE);
  const clear = new Color(), pixel = [0, 0, 0];
  const made = new Map();                              // part id → promise of its picture
  const kept = openKept();
  let queue = Promise.resolve();                       // one picture to draw at a time

  /** Part `def`'s picture as a PNG (a Blob): drawn by the renderer. */
  async function draw(def) {
    const part = def.build(lookOf(def.paint));
    // a loose wheel spins about its own +Y, so lying flat it looks like a puck: stand it up as it sits on a robot's left side
    if (def.family === 'mover' && Object.values(def.links).some(l => l.joint === 'motor' && l.axis[1] === 1)) part.rotation.z = -Math.PI / 2;
    scene.add(part);
    part.updateMatrixWorld(true);
    const ball = new Box3().setFromObject(part).getBoundingSphere(new Sphere());
    const distance = ball.radius / Math.sin((camera.fov * Math.PI) / 360);
    camera.position.copy(ball.center).addScaledVector(VIEW, distance);
    camera.near = distance / 10; camera.far = distance * 3;
    camera.updateProjectionMatrix();
    camera.lookAt(ball.center);
    try {
      await prepare(part, scene);
      renderer.getClearColor(clear);
      const alpha = renderer.getClearAlpha();
      renderer.setClearColor(0x000000, 0);
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.setClearColor(clear, alpha);
      develop(await renderer.readRenderTargetPixelsAsync(target, 0, 0, SIZE, SIZE));
    } finally { disposeRobot(part); }
    pen.putImageData(image, 0, 0);
    return new Promise(done => canvas.toBlob(done));
  }

  /**
   * Part `def`'s picture as an image address: the kept one if there is one, otherwise drawn (one at a time, in the
   * background) and kept for the next start. Keeping is not important: if it fails the picture is simply drawn again.
   */
  async function picture(def) {
    const store = await kept, at = keptAt(def.id);
    const hit = await store?.match(at).catch(() => null);
    if (hit) return URL.createObjectURL(await hit.blob());
    const png = await (queue = queue.catch(() => {}).then(() => draw(def)));
    store?.put(at, new Response(png, { headers: { 'content-type': 'image/png' } })).catch(() => {});
    return URL.createObjectURL(png);
  }

  /**
   * Turn the drawn pixels (half floats, linear light, edges mixed with the see-through background) into the image:
   * tone mapped, sRGB, rows top to bottom. WebGL reads the picture bottom row first, WebGPU top row first.
   */
  function develop(data) {
    const flip = !renderer.backend.isWebGPUBackend;
    for (let y = 0; y < SIZE; y++) {
      const row = flip ? SIZE - 1 - y : y;
      for (let x = 0; x < SIZE; x++) {
        const from = (row * SIZE + x) * 4, to = (y * SIZE + x) * 4, a = DataUtils.fromHalfFloat(data[from + 3]);
        for (let i = 0; i < 3; i++) pixel[i] = a > 0.004 ? DataUtils.fromHalfFloat(data[from + i]) / a : 0;
        neutral(pixel);
        for (let i = 0; i < 3; i++) image.data[to + i] = toByte(pixel[i]);
        image.data[to + 3] = Math.round(255 * Math.min(1, a));
      }
    }
  }

  return {
    /** A promise of part `def`'s picture (an image address, or null if it couldn't be made); each is made once. */
    of(def) {
      if (!made.has(def.id)) made.set(def.id, picture(def).catch(e => { RA.report('RA-G04', def.id, e); return null; }));
      return made.get(def.id);
    },
  };
}
