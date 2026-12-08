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
   minute) and at 'low', climbing from there.
   The oldest iPads the game runs on (iPadOS 16: no WebGPU, a graphics
   chip about half an iPad 9's driving a bigger screen, D-085) start at
   the 'floor' tier, below 'low', and climb no higher than 'low'. They
   are told apart by what their Safari can't do (oldSafari), not by
   the name it gives itself.

   Then speed. A new device starts in the middle ('medium') and climbs a
   tier after a while of quick frames, as long as it stays under its
   ceiling; if the climb makes frames slow, it goes back and doesn't try
   again until the next start. Slow frames step down a tier. A step down
   must help: if the next frames are not clearly faster, the slowness
   came from something a smaller picture can't fix (Low Power Mode holds
   Safari at 30 frames a second; a busy processor), so the better tier
   comes back and the game only tries again if frames get clearly
   slower than that. 'floor' is drawn at an even 30 frames a second
   (on a 60 Hz screen a steady 30 looks smoother than a wobbly 40), so
   there quick means "keeps its 30 easily", and a climb to 'low' must
   then hold the usual 50. The tier it settled on is remembered on this
   device (its own small storage key, not the save) and is where the
   next start begins.
   --------------------------------------------------------------- */
/** This device's remembered tier (its own small key, named after this copy of the game). */
const key = () => RA.home + '.quality';

/**
 * Tiers from best to cheapest: screen pixel ratio (capped by the device), effects resolution (ambient occlusion,
 * reflections and light shafts, as a part of the screen's resolution), the sun's shadow picture (pixels across),
 * screen-space reflections on or off (without them shiny floors still mirror the room's own light picture), the
 * ambient occlusion's samples per pixel (fewer is noisier; the smoothing over frames hides it) and the frames a second
 * it is drawn at while he plays (0 = every frame the screen offers).
 * 'floor' is sized for the oldest iPads (D-085): at a 2732 × 2048 screen it draws about as many pixels as an iPad 9's
 * 'low' and keeps everything else – shadows, ambient occlusion, light shafts, glow, smoothing, reflections of the room.
 */
export const TIERS = [
  { name: 'ultra', pixelRatio: 2, effects: 0.5, shadow: 2048, ssr: true, aoSamples: 16, fps: 0 },
  { name: 'high', pixelRatio: 1.5, effects: 0.5, shadow: 2048, ssr: true, aoSamples: 16, fps: 0 },
  { name: 'medium', pixelRatio: 1.25, effects: 0.4, shadow: 2048, ssr: true, aoSamples: 16, fps: 0 },
  { name: 'low', pixelRatio: 1, effects: 0.5, shadow: 1024, ssr: false, aoSamples: 16, fps: 0 },
  { name: 'floor', pixelRatio: 0.75, effects: 0.5, shadow: 1024, ssr: false, aoSamples: 8, fps: 30 },
];
/** The index of the tier with this name, or null. @param {string | null} name */
const indexOf = name => { const i = TIERS.findIndex(t => t.name === name); return i < 0 ? null : i; };
const LOWEST = TIERS.length - 1;
const START = indexOf('medium');  // a new device starts at 'medium' (a small iPad at 'low', an old one at 'floor'; never above its ceiling) and climbs when it is quick
const SMALL_START = indexOf('low');
const PHONE_TOP = indexOf('high');  // phones go no higher than 'high': at 1.5 pixels per CSS pixel a phone is as sharp as an iPad at 2, and it heats up sooner
const OLD_TOP = indexOf('low');   // an old iPad goes no higher than 'low': above it, frames and memory are spent for nothing

const SLOW_MS = 1000 / 50;      // a window of frames averaging slower than 50 fps counts as slow
const QUICK_MS = 1000 / 55;     // … and quicker than 55 fps as quick (a 60 Hz screen at full speed)
const SLOW_PART = 0.9, QUICK_PART = 0.97;   // at a tier with its own pace: under 90 % of it is slow, 97 % or more quick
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
 * pictures, so a small device (and an old iPad) gets 240 MB: room for the browser's own pages and buffers beside the game.
 * @param {Device} device
 */
export const budgetMB = device => (smallDevice(device) || oldIPad(device) ? 240 : 400);

/**
 * True in Safari 16 or older (and only there): no WebGPU (Safari 26 brought it, Chrome and newer Firefox have it) and
 * no <link rel=modulepreload> (Safari 17 brought it; Chrome and Firefox have had it for years). Not read from the
 * browser's name: a web app on the home screen doesn't always say its Safari version.
 */
export function oldSafari() {
  const nav = /** @type {any} */ (globalThis.navigator), doc = globalThis.document;
  return !!nav && !!doc && !('gpu' in nav) && !doc.createElement('link').relList?.supports?.('modulepreload');
}

/**
 * True on an old iPad: Safari 16 or older on a touch screen of iPad size (short side 744 CSS pixels or more). An iPad
 * still on iPadOS 16 is almost always one that can't have 17: an A9 or A9X, about half an iPad 9 (D-085).
 * @param {Device} device
 */
export const oldIPad = ({ width, height, old }) => !!old && Math.min(width, height) >= 744;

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

/**
 * The best tier (its index) that fits this device's memory budget (on a phone 'high' at most, on an old iPad 'low').
 * @param {Device} device
 */
export function ceilingOf(device) {
  const budget = budgetMB(device), first = oldIPad(device) ? OLD_TOP : isPhone(device) ? PHONE_TOP : 0;
  for (let i = first; i < LOWEST; i++) if (tierMB(TIERS[i], device) <= budget) return i;
  return LOWEST;
}

/**
 * This device: its screen's CSS size and pixel ratio, its memory in GB (where the browser tells) and whether it is an
 * old Safari on a touch screen (old: see oldIPad).
 * @returns {Device}
 */
const deviceOf = () => ({
  width: globalThis.screen?.width ?? 0, height: globalThis.screen?.height ?? 0,
  dpr: globalThis.devicePixelRatio ?? 1, memory: /** @type {any} */ (globalThis.navigator)?.deviceMemory,
  old: oldSafari() && globalThis.navigator.maxTouchPoints > 1,
});

/** The tier this device starts at when it remembers none: 'floor' on an old iPad, 'low' on a small one, else 'medium'. @param {Device} device */
const startOf = device => (oldIPad(device) ? LOWEST : smallDevice(device) ? SMALL_START : START);

/**
 * Frame times (ms) that count as slow and as quick at a tier: measured against its own pace where it has one
 * ('floor': 30 fps), otherwise against a 60 Hz screen.
 * @param {Tier} tier
 */
const speedOf = tier => (tier.fps ? { slow: 1000 / (tier.fps * SLOW_PART), quick: 1000 / (tier.fps * QUICK_PART) } : { slow: SLOW_MS, quick: QUICK_MS });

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
  let top = Math.max(ceilingOf(device), known.ceiling);             // the best tier allowed here (a bigger index is cheaper)
  let index = hold ?? Math.max(top, known.tier ?? startOf(device));
  let sum = 0, count = 0, slowWindows = 0, quick = 0, age = 0, climbing = true;
  /** @type {{ from: number, up?: boolean, ms?: number, windows?: number } | null} */
  let trial = null;             // a step being tried: { from (the tier before it), up (a climb), ms (the slow frame time), windows }
  let raised = 0;               // after a step down that didn't help: windows count as slow only when slower than this (ms)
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
      const speed = speedOf(TIERS[index]);
      if (trial?.up) {                                  // just climbed: frames must stay quick
        if (avg > speed.slow) { set(trial.from); climbing = false; trial = null; remember(index, known.ceiling); }
        else if (++trial.windows >= CLIMB_CHECK) { trial = null; remember(index, known.ceiling); }
        return;
      }
      if (trial) {                                      // the first window after a step down: did it help?
        if (avg > trial.ms * HELPED) { set(trial.from); raised = Math.max(raised, trial.ms * WORSE); }
        remember(index, known.ceiling);
        trial = null;
        return;
      }
      slowWindows = avg > Math.max(speed.slow, raised) ? slowWindows + 1 : 0;
      quick = avg <= speed.quick ? quick + span : 0;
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
     * The game came to another place: its first seconds (shaders being made, the first drawings) say nothing about
     * how fast this device is, so the measuring starts over, with the start-up seconds ignored again. Without this a
     * hall that opens with a few hitches looked slow, and the tier stepped down at once – which can make the whole
     * picture pipeline again (the screen stands still meanwhile).
     */
    arrived() { age = sum = count = slowWindows = quick = 0; },
    /**
     * The graphics ran out of memory (the device was lost) or WebGPU failed to start: the tier below this one becomes
     * the tier and the ceiling of this device, for good. Not applied here: the caller builds the graphics again (or
     * starts again) at the new tier.
     */
    lost() {
      index = Math.min(LOWEST, index + 1);
      known.ceiling = Math.max(known.ceiling, index);
      top = Math.max(top, known.ceiling);
      trial = null;
      remember(index, known.ceiling);
    },
  });
}
