// @ts-check
/* ---------------------------------------------------------------
   The theatre's buttons (src/scenes/showrun.js): back to the lab, by
   the gear (as the lab's own back button), and – once the curtains are
   down – a big gold play-again button in the middle at the bottom.
   No reading needed: both are pictures.
   --------------------------------------------------------------- */
import { T } from '../text/is.js';
import { iconSvg } from './icons.js';
import { createBubble } from './blocks.js';

/**
 * Make the theatre's buttons (hidden until show(true)). onAgain = the show again, onBack = back to the lab.
 * Returns { show(on), part(name), bubbles, back, remove() }: bubbles = a speech bubble for each of the two robots (src/ui/blocks.js), back = the back button (Hannes points at it).
 */
export function createTheatreUI({ onAgain, onBack }) {
  const root = document.createElement('div');
  root.id = 'theatre';
  root.innerHTML = `
<div class="th-corner"><button id="theatreBack" class="word" data-allow="back">${iconSvg('blocks')}<span>${T.theatre.back}</span></button></div>
<button id="theatreAgain" aria-label="${T.theatre.again}" hidden>${iconSvg('play')}</button>`;
  document.getElementById('stage').after(root);
  const again = /** @type {HTMLButtonElement} */ (root.querySelector('#theatreAgain'));
  again.addEventListener('click', onAgain);
  const back = root.querySelector('#theatreBack');
  back.addEventListener('click', onBack);
  const bubbles = [createBubble(root), createBubble(root)];
  return /** @satisfies {Sealed} */ ({
    bubbles, back,
    /** Show the buttons, or hide them. */
    show(on) { root.classList.toggle('on', on); },
    /** The show's part now (src/logic/show.js ORDER) – on the page as data-part; once it is over the play-again button comes up. */
    part(name) {
      root.dataset.part = name;
      again.hidden = name !== 'over';
    },
    /** Take the buttons off the page for good. */
    remove() { root.remove(); },
  });
}
