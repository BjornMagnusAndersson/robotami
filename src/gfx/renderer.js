// @ts-check
/* ---------------------------------------------------------------
   The renderer: three.js WebGPURenderer. It uses WebGPU where the
   browser has it (Safari on iPadOS 26, Chrome) and falls back to
   WebGL 2 by itself. Add ?webgl to the address to force the fallback
   (for testing). If the graphics device is lost (the iPad ran short of
   memory) the game logs RA-G02 and calls onLost so it can restart.
   If WebGPU fails on a device while the game starts (an uncaught error,
   a start that never finishes, or first frames that throw – seen on an
   iPad 9: a GPU buffer came back too small), the game logs RA-G05,
   remembers it on this device and starts again on WebGL 2 – once,
   never in a loop.
   --------------------------------------------------------------- */
import { WebGPURenderer, NeutralToneMapping } from 'three/webgpu';

const WEBGL_KEY = 'robotami.webgl';      // '1' once WebGPU failed on this device: it starts on WebGL 2 from then on
const STUCK_MS = 45000;                  // a start (with the page in view) that takes longer than this is stuck

/** True when this device should start on WebGL 2: ?webgl in the address, or WebGPU failed here before. */
function wantWebGL() {
  if (new URLSearchParams(location.search).has('webgl')) return true;
  try { return localStorage.getItem(WEBGL_KEY) === '1'; } catch (e) { return false; }
}

/** Start the renderer inside `host`. Returns { renderer, backend } or throws if 3D can't start (caller logs RA-G01). */
export async function startRenderer(host, onLost) {
  // no depth buffer for the screen itself: the picture pipeline draws the scenes into its own pictures (with depth) and
  // only the finished picture goes to the screen – a screen-sized depth buffer would be cleared and written for nothing
  const renderer = new WebGPURenderer({ antialias: false, depth: false, forceWebGL: wantWebGL() });
  renderer.toneMapping = NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.setSize(innerWidth, innerHeight);
  await renderer.init();
  host.appendChild(renderer.domElement);
  renderer.onDeviceLost = info => { RA.report('RA-G02', info.api, info.message); onLost(); };
  return { renderer, backend: /** @type {any} */ (renderer.backend).isWebGPUBackend ? 'WebGPU' : 'WebGL 2' };
}

/**
 * Watch the start on WebGPU. An uncaught error, or a start that hasn't called done() after STUCK_MS in view, means
 * WebGPU fails on this device: log RA-G05 (why), remember WebGL 2 for this device, save (save()) and start again.
 * On WebGL 2 there is nothing to fall back to, so nothing is watched. Returns { done() }: call it once the first
 * frames have been drawn.
 */
export function watchStart(renderer, save) {
  if (!renderer.backend.isWebGPUBackend) return { done() {} };
  let timer = 0;
  /** Stop watching. */
  const stop = () => { clearTimeout(timer); removeEventListener('error', onError); removeEventListener('unhandledrejection', onReject); };
  /** WebGPU failed: log, remember, save and start again on WebGL 2. */
  const fail = (why, err) => {
    stop();
    RA.report('RA-G05', why, err);
    try { localStorage.setItem(WEBGL_KEY, '1'); } catch (e) { return; }      // can't remember it: don't reload in a loop
    save();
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
  return { done: stop };
}
