// @ts-check
/* ---------------------------------------------------------------
   The magnifier button: zooming with one finger. A tap glides the
   camera in to a close look at the robot, the next tap back out to the
   far view (src/gfx/camera.js: zoomFlip). Its picture shows which way
   the next tap goes – a magnifier with + (nearer) or with − (further
   away) – and follows the camera, so it is also right after a pinch.
   It shows in the workshop and the test hall (styles: page.css, and
   phone.css for where it sits on a phone).
   --------------------------------------------------------------- */
import { T } from '../text/is.js';
import { iconSvg } from './icons.js';
import { play } from '../core/sound.js';

/**
 * Make the magnifier button. orbit(): the camera control of the place he is in now. Returns { update() }.
 * @param {() => Orbit} orbit
 */
export function createZoom(orbit) {
  const button = Object.assign(document.createElement('button'), { id: 'zoom' });
  document.getElementById('gear').before(button);
  let near = null;                  // which way the button shows now: true = the next tap backs away

  /** Show which way the next tap goes; the page is only touched when that has changed. */
  function update() {
    if (orbit().near === near) return;
    near = orbit().near;
    button.dataset.goes = near ? 'out' : 'in';
    button.setAttribute('aria-label', near ? T.zoomOut : T.zoomIn);
    button.innerHTML = iconSvg(near ? 'zoomOut' : 'zoomIn');
  }

  button.addEventListener('click', () => { orbit().zoomFlip(); play('beep'); update(); });
  update();
  return /** @satisfies {Sealed} */ ({
    /** Call once per frame: the picture follows the camera (a pinch, another place). */
    update,
  });
}
