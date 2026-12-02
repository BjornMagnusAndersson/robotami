// @ts-check
/* ---------------------------------------------------------------
   The renderer: three.js WebGPURenderer. It uses WebGPU where the
   browser has it (Safari on iPadOS 26, Chrome) and falls back to
   WebGL 2 by itself. Add ?webgl to the address to force the fallback
   (for testing), or ?webgpu to forget that WebGPU failed on this device
   and try it again. If the graphics device is lost (the iPad ran short
   of memory) the game logs RA-G02 and calls onLost so it can restart.
   If WebGPU fails on a device while the game starts (an uncaught error,
   a start that never finishes, or first frames that throw – seen on an
   iPad 9: a GPU buffer came back too small, most likely short of
   memory), the game logs RA-G05 and starts again on WebGPU one quality
   tier lower; if it fails again, it remembers that on this device and
   starts on WebGL 2 from then on. Never in a loop: every new try needs
   a new failure, and there are only two.
   --------------------------------------------------------------- */
import { WebGPURenderer, LinearSRGBColorSpace } from 'three/webgpu';

/** '1' once WebGPU failed twice here: it starts on WebGL 2 from then on (a key named after this copy of the game). */
const webglKey = () => RA.home + '.webgl';
const RETRY = 'retry';                   // … or 'retry' after it failed once: the next start tries WebGPU again, a tier lower
const STUCK_MS = 45000;                  // a start (with the page in view) that takes longer than this is stuck

/** What this device remembered about WebGPU failing (null, RETRY or '1'). */
function remembered() {
  try { return localStorage.getItem(webglKey()); } catch (e) { return null; }
}

/** Forget that WebGPU failed here (the ?webgpu switch, or WebGPU started fine on its second try). */
function forget() {
  try { localStorage.removeItem(webglKey()); } catch (e) { /* not important */ }
}

/**
 * Start the renderer inside `host`. retryWebGPU = the ?webgpu switch (forget a WebGPU failure first). Returns
 * { renderer, backend } or throws if 3D can't start (caller logs RA-G01).
 */
export async function startRenderer(host, onLost, retryWebGPU = false) {
  if (retryWebGPU) forget();
  const webgl = new URLSearchParams(location.search).has('webgl') || remembered() === '1';
  // no depth buffer for the screen itself: the picture pipeline draws the scenes into its own pictures (with depth) and
  // only the finished picture goes to the screen – a screen-sized depth buffer would be cleared and written for nothing.
  // The pipeline also makes the colours ready for the screen (gfx/pipeline.js), so the renderer is told to leave them
  // as they are: otherwise it keeps a screen-sized picture of its own for that (made when materials are compiled).
  const renderer = new WebGPURenderer({ antialias: false, depth: false, forceWebGL: webgl });
  renderer.outputColorSpace = LinearSRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.setSize(innerWidth, innerHeight);
  await renderer.init();
  host.appendChild(renderer.domElement);
  renderer.onDeviceLost = info => { RA.report('RA-G02', info.api, info.message); onLost(); };
  return { renderer, backend: /** @type {any} */ (renderer.backend).isWebGPUBackend ? 'WebGPU' : 'WebGL 2' };
}

/**
 * Watch the start on WebGPU. An uncaught error, or a start that hasn't called done() after STUCK_MS in view, means
 * WebGPU failed: log RA-G05 (why); the first time, lower the quality tier for good (lower()) and try WebGPU again, the
 * second time remember WebGL 2 for this device; save (save()) and start again. On WebGL 2 there is nothing to fall
 * back to, so nothing is watched. Returns { done() }: call it once the first frames have been drawn.
 */
export function watchStart(renderer, { save, lower }) {
  if (!renderer.backend.isWebGPUBackend) return { done() {} };
  let timer = 0;
  /** Stop watching. */
  const stop = () => { clearTimeout(timer); removeEventListener('error', onError); removeEventListener('unhandledrejection', onReject); };
  /** WebGPU failed: log, remember, save and start again (on WebGPU a tier lower the first time, then on WebGL 2). */
  const fail = (why, err) => {
    stop();
    RA.report('RA-G05', why, err);
    const again = remembered() !== RETRY;
    try { localStorage.setItem(webglKey(), again ? RETRY : '1'); } catch (e) { return; }   // can't remember it: don't reload in a loop
    if (again) lower();
    save();
    RA.leave();
    location.reload();
  };
  /** An uncaught error (not a file that failed to download: those have no message). */
  const onError = e => { if (e.message) fail('error', e.error || e.message); };
  /** A promise that failed with nobody to catch it. */
  const onReject = e => fail('error', e.reason);
  /** Time is up – unless the page was out of view (then the iPad didn't let it run: wait again). */
  const arm = () => { timer = setTimeout(() => (document.hidden ? arm() : fail('stuck', `${STUCK_MS / 1000} s`)), STUCK_MS); };
  addEventListener('error', onError);
  addEventListener('unhandledrejection', onReject);
  arm();
  return {
    /** The start worked: stop watching (and if this was WebGPU's second try, a later failure gets a second try again). */
    done() {
      stop();
      if (remembered() === RETRY) forget();
    },
  };
}
