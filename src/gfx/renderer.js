/* ---------------------------------------------------------------
   The renderer: three.js WebGPURenderer. It uses WebGPU where the
   browser has it (Safari on iPadOS 26, Chrome) and falls back to
   WebGL 2 by itself. Add ?webgl to the address to force the fallback
   (for testing). If the graphics device is lost (the iPad ran short of
   memory) the game logs RA-G02 and calls onLost so it can restart.
   --------------------------------------------------------------- */
import { WebGPURenderer, NeutralToneMapping } from 'three/webgpu';

/** Start the renderer inside `host`. Returns { renderer, backend } or throws if 3D can't start (caller logs RA-G01). */
export async function startRenderer(host, onLost) {
  const forceWebGL = new URLSearchParams(location.search).has('webgl');
  // no depth buffer for the screen itself: the picture pipeline draws the scenes into its own pictures (with depth) and
  // only the finished picture goes to the screen – a screen-sized depth buffer would be cleared and written for nothing
  const renderer = new WebGPURenderer({ antialias: false, depth: false, forceWebGL });
  renderer.toneMapping = NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.setSize(innerWidth, innerHeight);
  await renderer.init();
  host.appendChild(renderer.domElement);
  renderer.onDeviceLost = info => { RA.report('RA-G02', info.api, info.message); onLost(); };
  return { renderer, backend: renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL 2' };
}
