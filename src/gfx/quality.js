// @ts-check
/* ---------------------------------------------------------------
   Adaptive quality: keep the game smooth by lowering resolution, never
   by making it look basic.

   Graphics memory comes first. Every tier draws into screen-sized
   pictures (see gfx/pipeline.js), and too many of them make the iPad
   take the 3D away from the game (an iPad 9 did, at "ultra"). So each
   tier's memory is worked out (tierMB) and a device only goes as high
   as its budget allows: its ceiling. Safari doesn't say how much memory
   an iPad has, but its screen does: the iPads with 2–3 GB are the ones
   with the smaller screens (768 × 1024, 810 × 1080, 834 × 1112).
   If the graphics run out of memory anyway (or WebGPU fails to start),
   the tier below becomes this device's ceiling for good (lost()).
   These small iPads also start light: on WebGL 2 (gfx/renderer.js; its
   programs are made quicker than WebGPU's, which took an iPad 9 over a
   minute) and at the cheapest tier, climbing from there.

   Then speed. A new device starts in the middle ('medium') and climbs a
   tier after a while of quick frames, as long as it stays under its
   ceiling; if the climb makes frames slow, it goes back and doesn't try
   again until the next start. Slow frames step down a tier. A step down
   must help: if the next frames are not clearly faster, the slowness
   came from something a smaller picture can't fix (Low Power Mode holds
   Safari at 30 frames a second; a busy processor), so the better tier
   comes back and the game only tries again if frames get clearly
   slower than that. The tier it settled on is remembered on this device
   (its own small storage key, not the save) and is where the next
   start begins.
   --------------------------------------------------------------- */
/** This device's remembered tier (its own small key, named after this copy of the game). */
const key = () => RA.home + '.quality';

/**
 * Tiers from best to cheapest: screen pixel ratio (capped by the device), effects resolution (ambient occlusion,
 * reflections and light shafts, as a part of the screen's resolution), the sun's shadow picture (pixels across) and
 * screen-space reflections on or off (without them shiny floors still mirror the room's own light picture).
 */
export const TIERS = [
  { name: 'ultra', pixelRatio: 2, effects: 0.5, shadow: 2048, ssr: true },
  { name: 'high', pixelRatio: 1.5, effects: 0.5, shadow: 2048, ssr: true },
  { name: 'medium', pixelRatio: 1.25, effects: 0.4, shadow: 2048, ssr: true },
  { name: 'low', pixelRatio: 1, effects: 0.5, shadow: 1024, ssr: false },
];
const LOWEST = TIERS.length - 1;
const START = 2;                // a new device starts at 'medium' (a small iPad at 'low'; never above its ceiling) and climbs when it is quick
const PHONE_TOP = 1;            // phones go no higher than 'high': at 1.5 pixels per CSS pixel a phone is as sharp as an iPad at 2, and it heats up sooner

const SLOW_MS = 1000 / 50;      // a window of frames averaging slower than 50 fps counts as slow
const QUICK_MS = 1000 / 55;     // … and quicker than 55 fps as quick (a 60 Hz screen at full speed)
const WINDOW_MS = 1500;         // length of one measurement window (time, so slow devices adapt as fast as quick ones)
const WARMUP_MS = 3000;         // ignore the first seconds (shaders compiling)
const CLIMB_MS = 20000;         // this long of quick frames in a row (while he plays: calm frames don't count) before a climb
const CLIMB_CHECK = 2;          // windows after a climb that must stay quick, or it goes back
const HELPED = 0.9;             // a step down helped if frames got at least 10 % faster
const WORSE = 1.25;             // after a step that didn't help: frames must get 25 % slower before it tries again

// What the pictures of one frame cost in graphics memory (bytes), for the memory budget. See gfx/pipeline.js for what
// they are; checked in Chrome by adding up the textures the game makes (within a few per cent).
const PER_PIXEL = {             // every screen pixel (at the tier's pixel ratio)
  prePass: 8 + 4 + 4,           // normals (4 half floats), motion (2 half floats), depth
  beauty: 8 + 8 + 2 + 4,        // colour and glow (4 half floats each), metal + roughness (2 bytes), depth
  finished: 8,                  // the scene with shafts, reflections and glow added, for the smoothing
  smoothing: 8 + 8 + 4,         // TRAA: last frame's picture, this frame's, last frame's depth
  screen: 3 * 4,                // the screen itself: up to three pictures in turn
  bloom: (3 * 8) / 4 + (2 * 8) / 12, // glow: its bright parts and two blur pictures at half size, then smaller and smaller ones
};
const PER_EFFECT_PIXEL = { ao: 1, shafts: 3 * 4, ssr: 8 + 8 * 4 / 3 };   // at the effects' resolution
const FIXED_MB = 4 + 3.7 + 2;   // the room's light picture (environment map), the blueprint drawings, the parts' pictures
const MB = 1024 * 1024;

/**
 * Graphics memory (MB) a tier needs for its pictures on a screen of width × height CSS pixels with dpr screen pixels
 * per CSS pixel: the pipeline's screen-sized pictures, the effects, the sun's shadow and a few fixed ones.
 * @param {Tier} tier
 * @param {Device} device
 */
export function tierMB(tier, { width, height, dpr }) {
  const ratio = Math.min(dpr, tier.pixelRatio);
  const pixels = Math.round(width * ratio) * Math.round(height * ratio), effectPixels = pixels * tier.effects ** 2;
  const perPixel = Object.values(PER_PIXEL).reduce((a, b) => a + b, 0);
  const perEffect = PER_EFFECT_PIXEL.ao + PER_EFFECT_PIXEL.shafts + (tier.ssr ? PER_EFFECT_PIXEL.ssr : 0);
  const shadow = tier.shadow ** 2 * (4 + 4);           // three.js keeps a colour picture beside the shadow's depth
  return Math.round((pixels * perPixel + effectPixels * perEffect + shadow) / MB + FIXED_MB);
}

/**
 * How much graphics memory (MB) the game may use on this device. The iPad 9 lost its graphics at about 400 MB of
 * pictures, so a small device gets 240 MB: room for the browser's own pages and buffers beside the game.
 * @param {Device} device
 */
export const budgetMB = device => (smallDevice(device) ? 240 : 400);

/**
 * True on a device with 2–3 GB of memory. memory = navigator.deviceMemory (GB; Chrome tells, Safari doesn't): 4 or
 * less. Otherwise the screen tells: an iPad with 2–3 GB (iPad 9 and older, iPad Air 3, iPad mini 5) has a screen of at
 * most 834 × 1112 CSS pixels; newer ones (4 GB and more) have bigger screens.
 * @param {Device} [device] this screen by default
 */
export function smallDevice({ width, height, memory } = deviceOf()) {
  if (memory) return memory <= 4;
  const short = Math.min(width, height), long = Math.max(width, height);
  return short >= 744 && long <= 1112;
}

/** True on a phone: the screen's short side is under 600 CSS pixels (an iPad's is 744 or more). @param {Device} device */
const isPhone = ({ width, height }) => Math.min(width, height) > 0 && Math.min(width, height) < 600;

/** The best tier (its index) that fits this device's memory budget (and, on a phone, 'high' at most). @param {Device} device */
export function ceilingOf(device) {
  const budget = budgetMB(device), first = isPhone(device) ? PHONE_TOP : 0;
  for (let i = first; i < LOWEST; i++) if (tierMB(TIERS[i], device) <= budget) return i;
  return LOWEST;
}

/** This device's screen: CSS size, pixel ratio and (where the browser tells) memory in GB. @returns {Device} */
const deviceOf = () => ({
  width: globalThis.screen?.width ?? 0, height: globalThis.screen?.height ?? 0,
  dpr: globalThis.devicePixelRatio ?? 1, memory: /** @type {any} */ (globalThis.navigator)?.deviceMemory,
});

/** The index of the tier with this name, or null. @param {string | null} name */
const indexOf = name => { const i = TIERS.findIndex(t => t.name === name); return i < 0 ? null : i; };

/**
 * What this device remembers: { tier (index, or null for a new device), ceiling (index: the best tier its graphics
 * memory held, 0 until it ran out once) }. Up to 0.3.2 only the tier's index was stored.
 */
function recall() {
  try {
    const text = localStorage.getItem(key());
    if (text === null) return { tier: null, ceiling: 0 };
    if (/^\d$/.test(text)) return { tier: Math.min(LOWEST, Number(text)), ceiling: 0 };
    const kept = JSON.parse(text);
    return { tier: indexOf(kept.tier), ceiling: indexOf(kept.ceiling) ?? 0 };
  } catch (e) { return { tier: null, ceiling: 0 }; }
}

/**
 * Remember the tier and the ceiling for the next start (not important if storage is off).
 * @param {number} tier
 * @param {number} ceiling
 */
function remember(tier, ceiling) {
  try { localStorage.setItem(key(), JSON.stringify({ tier: TIERS[tier].name, ceiling: TIERS[ceiling].name })); } catch (e) { /* not important */ }
}

/**
 * Create the controller. apply(tier) changes the renderer; it is called once at the start and on every change.
 * Call frame(ms) once per full-speed frame with that frame's duration. device = { width, height, dpr, memory } (this
 * screen by default); pinned = a tier's name to start at and hold (the ?tier= address switch, for testing).
 * @param {(tier: Tier) => void} apply
 * @param {{ device?: Device, pinned?: string | null }} [options]
 */
export function createQuality(apply, { device = deviceOf(), pinned = null } = {}) {
  const known = recall(), hold = indexOf(pinned);
  const top = Math.max(ceilingOf(device), known.ceiling);           // the best tier allowed here (a bigger index is cheaper)
  let index = hold ?? Math.max(top, known.tier ?? (smallDevice(device) ? LOWEST : START));
  let sum = 0, count = 0, slowWindows = 0, quick = 0, age = 0, climbing = true;
  /** @type {{ from: number, up?: boolean, ms?: number, windows?: number } | null} */
  let trial = null;             // a step being tried: { from (the tier before it), up (a climb), ms (the slow frame time), windows }
  let floor = SLOW_MS;          // windows slower than this (ms per frame) count as slow
  apply(TIERS[index]);

  /** Change to tier i. @param {number} i */
  const set = i => { index = i; apply(TIERS[index]); };

  return /** @satisfies {Sealed} */ ({
    get tier() { return TIERS[index]; },
    /** The best tier this device may climb to. */
    get ceiling() { return TIERS[top]; },
    /** The current tier's graphics memory (MB, estimated: see tierMB). */
    get mb() { return tierMB(TIERS[index], device); },
    /** True while a tier from the address is held (no adapting). */
    pinned: hold !== null,
    fps: 0,
    /**
     * Feed one frame's duration. Two slow windows in a row step down a tier (and the step is taken back if the window
     * after it was not clearly faster); a long run of quick windows climbs one, taken back if it makes frames slow.
     * @param {number} ms
     */
    frame(ms) {
      age += ms;
      if (age < WARMUP_MS || ms > 250) return;          // skip start-up and pauses (tab hidden, debugger)
      sum += ms; count++;
      if (sum < WINDOW_MS) return;
      const avg = sum / count, span = sum;
      this.fps = Math.round(1000 / avg);
      sum = count = 0;
      if (hold !== null) return;
      if (trial?.up) {                                  // just climbed: frames must stay quick
        if (avg > SLOW_MS) { set(trial.from); climbing = false; trial = null; remember(index, known.ceiling); }
        else if (++trial.windows >= CLIMB_CHECK) { trial = null; remember(index, known.ceiling); }
        return;
      }
      if (trial) {                                      // the first window after a step down: did it help?
        if (avg > trial.ms * HELPED) { set(trial.from); floor = Math.max(floor, trial.ms * WORSE); }
        remember(index, known.ceiling);
        trial = null;
        return;
      }
      slowWindows = avg > floor ? slowWindows + 1 : 0;
      quick = avg <= QUICK_MS ? quick + span : 0;
      if (slowWindows >= 2 && index < LOWEST) {
        trial = { from: index, ms: avg };
        slowWindows = quick = 0;
        set(index + 1);
      } else if (climbing && quick >= CLIMB_MS && index > top) {
        trial = { from: index, up: true, windows: 0 };
        quick = 0;
        set(index - 1);
      }
    },
    /**
     * The graphics ran out of memory (the device was lost) or WebGPU failed to start: the tier below this one becomes
     * the tier and the ceiling of this device for good. Call it before the game starts again.
     */
    lost() {
      const below = Math.min(LOWEST, index + 1);
      remember(below, Math.max(below, known.ceiling));
    },
  });
}
