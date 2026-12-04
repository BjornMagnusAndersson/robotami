// @ts-check
/* ---------------------------------------------------------------
   The lesson gate on the page (src/learn/allow.js): every button that
   carries data-allow="<name>" (a name of BUTTONS) sleeps while the
   gate doesn't allow that name – class "asleep" (page.css): not seen,
   deaf to fingers, its place kept so nothing else moves. With no
   lesson every button is awake. The course (src/ui/course.js) lulls
   the whole page each time the gate changes; the hall's buttons,
   made new for every visit, lull themselves (src/ui/drive.js).
   --------------------------------------------------------------- */
import { allow } from '../learn/allow.js';

/** Put every gated button in `root` to sleep or wake it, as the gate says now. @param {ParentNode} [root] */
export function lull(root = document) {
  for (const el of root.querySelectorAll('[data-allow]')) el.classList.toggle('asleep', !allow.button(/** @type {HTMLElement} */ (el).dataset.allow));
}
