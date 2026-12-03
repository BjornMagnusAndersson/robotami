// @ts-check
/* ---------------------------------------------------------------
   The renderer: three.js WebGPURenderer. It uses WebGPU where the
   browser has it (Safari on iPadOS 26, Chrome) and WebGL 2 where it
   doesn't (Safari 16 and older: the oldest iPads, D-085). A small
   iPad (2–3 GB, gfx/quality.js) starts on WebGL 2 straight away: on
   an iPad 9, WebGPU made the start's programs so slowly that a first
   start took over a minute. Add ?webgl to the
   address to force WebGL 2 (for testing), or ?webgpu to try WebGPU
   (on a small iPad too, and forgetting that WebGPU failed here).
   If the graphics are lost (the iPad ran short of memory, or – iPadOS
   16 – it was locked and woken again) the game logs RA-G02 and calls
   onLost, which builds them again on the same canvas once they can be
   had (regained) – in place: he stays where he was.
   If WebGPU fails on a device while the game starts (an uncaught error,
   a start that stops moving on, or first frames that throw – seen on an
   iPad 9: a GPU buffer came back too small, most likely short of
   memory), the game logs RA-G05 and starts again on WebGPU one quality
   tier lower; if it fails again, it remembers that on this device and
   starts on WebGL 2 from then on. Never in a loop: every new try needs
   a new failure, and there are only two.
   --------------------------------------------------------------- */
import { WebGPURenderer, LinearSRGBColorSpace } from 'three/webgpu';
import { smallDevice } from './quality.js';

/** '1' once WebGPU failed twice here: it starts on WebGL 2 from then on (a key named after this copy of the game). */
const webglKey = () => RA.home + '.webgl';
const RETRY = 'retry';                   // … or 'retry' after it failed once: the next start tries WebGPU again, a tier lower
const STUCK_MS = 45000;                  // a start (with the page in view) that moves on no further for this long is stuck
const RESTORE_MS = 10000;                // lost WebGL graphics that don't come back this long after the page is in view never will

/** What this device remembered about WebGPU failing (null, RETRY or '1'). */
function remembered() {
  try { return localStorage.getItem(webglKey()); } catch (e) { return null; }
}

/** Forget that WebGPU failed here (the ?webgpu switch, or WebGPU started fine on its second try). */
function forget() {
  try { localStorage.removeItem(webglKey()); } catch (e) { /* not important */ }
}

/**
 * Start the renderer on `canvas` (also to build the graphics again after they were lost: the same canvas, so
 * everything that listens to it stays). tryWebGPU = the ?webgpu switch (try WebGPU, also on a small iPad, and forget a
 * WebGPU failure first). Returns { renderer, backend } or throws if 3D can't start (caller logs RA-G01).
 */
export async function startRenderer(canvas, onLost, tryWebGPU = false) {
  if (tryWebGPU) forget();
  // a browser without WebGPU goes straight to WebGL 2 (three.js would get there too, after a try that fails)
  const webgl = !('gpu' in navigator) || new URLSearchParams(location.search).has('webgl') || remembered() === '1' || (smallDevice() && !tryWebGPU);
  // no depth buffer for the screen itself: the picture pipeline draws the scenes into its own pictures (with depth) and
  // only the finished picture goes to the screen – a screen-sized depth buffer would be cleared and written for nothing.
  // The pipeline also makes the colours ready for the screen (gfx/pipeline.js), so the renderer is told to leave them
  // as they are: otherwise it keeps a screen-sized picture of its own for that (made when materials are compiled).
  const renderer = new WebGPURenderer({ canvas, antialias: false, depth: false, forceWebGL: webgl });
  renderer.outputColorSpace = LinearSRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.setSize(innerWidth, innerHeight);
  await renderer.init();
  renderer.onDeviceLost = info => { RA.report('RA-G02', info.api, info.message); onLost(); };
  return { renderer, backend: /** @type {any} */ (renderer.backend).isWebGPUBackend ? 'WebGPU' : 'WebGL 2' };
}

/**
 * After the graphics were lost: a promise that is true once they can be had again – on WebGL 2 when the browser gives
 * the canvas its context back (three.js asked it to; on an iPad that is when it is woken and in view), on WebGPU at
 * once (a new device is asked for) – or false if WebGL 2 didn't come back within RESTORE_MS of the page being in view.
 * Call it as soon as they are lost (before the renderer is disposed), so the moment they come back isn't missed.
 */
export function regained(renderer) {
  const gl = renderer.backend.gl;
  if (!gl?.isContextLost()) return Promise.resolve(true);
  const canvas = renderer.domElement;
  return new Promise(done => {
    let timer = 0;
    /** Stop waiting: back (true) or given up (false). */
    const finish = back => { clearTimeout(timer); canvas.removeEventListener('webglcontextrestored', onBack); done(back); };
    /** The context is back. */
    const onBack = () => finish(true);
    /** Time is up – unless the page was out of view (then it can't come back: wait again). */
    const arm = () => { timer = setTimeout(() => (document.hidden ? arm() : finish(false)), RESTORE_MS); };
    canvas.addEventListener('webglcontextrestored', onBack);
    arm();
  });
}

/**
 * Watch the start on WebGPU. An uncaught error, or a start that hasn't moved on (alive()) for STUCK_MS in view, means
 * WebGPU failed: log RA-G05 (why); the first time, lower the quality tier for good (lower()) and try WebGPU again, the
 * second time remember WebGL 2 for this device; then start again (restart()). On WebGL 2 there is nothing to fall
 * back to, so nothing is watched. Returns { alive(), done() }: call alive() each time the start moves on, and done()
 * once the first frames have been drawn.
 */
export function watchStart(renderer, { lower, restart }) {
  if (!renderer.backend.isWebGPUBackend) return { alive() {}, done() {} };
  let timer = 0, watching = true;
  /** Stop watching. */
  const stop = () => { watching = false; clearTimeout(timer); removeEventListener('error', onError); removeEventListener('unhandledrejection', onReject); };
  /** WebGPU failed: log, remember and start again (on WebGPU a tier lower the first time, then on WebGL 2). */
  const fail = (why, err) => {
    stop();
    RA.report('RA-G05', why, err);
    const again = remembered() !== RETRY;
    try { localStorage.setItem(webglKey(), again ? RETRY : '1'); } catch (e) { return; }   // can't remember it: don't reload in a loop
    if (again) lower();
    restart();
  };
  /** An uncaught error (not a file that failed to download: those have no message). */
  const onError = e => { if (e.message) fail('error', e.error || e.message); };
  /** A promise that failed with nobody to catch it. */
  const onReject = e => fail('error', e.reason);
  /** Time is up – unless the page was out of view (then the iPad didn't let it run: wait again). */
  const arm = () => { clearTimeout(timer); timer = setTimeout(() => (document.hidden ? arm() : fail('stuck', `${STUCK_MS / 1000} s`)), STUCK_MS); };
  addEventListener('error', onError);
  addEventListener('unhandledrejection', onReject);
  arm();
  return {
    /** The start moved on: it isn't stuck, so the time starts again. */
    alive() { if (watching) arm(); },
    /** The start worked: stop watching (and if this was WebGPU's second try, a later failure gets a second try again). */
    done() {
      stop();
      if (remembered() === RETRY) forget();
    },
  };
}
