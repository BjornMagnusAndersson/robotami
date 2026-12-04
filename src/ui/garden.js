// @ts-check
/* ---------------------------------------------------------------
   The garden's card in the test hall (styles in garden.css; the
   garden itself is src/sim/garden.js): opened by the garden button
   (src/ui/drive.js). It shows the three stars to earn – an icon and a
   few words each, the ones he has earned in gold – and one big
   button: "Byrja" takes the robot to the garden (the grass grows back
   for a new round), "Byrja aftur" once he has mowed. No timer.
   Also here: the "Æ!" bubble that pops up over a flower the blade
   went over, and floats away.
   --------------------------------------------------------------- */
import { T } from '../text/is.js';
import { iconSvg } from './icons.js';

/**
 * Build the garden's card (hidden until opened). onGo() is called by its big button (the card closes first).
 * Returns { open(best, started), close(), stars(best), ouch(point), remove(), isOpen }: open shows it with the most
 * stars he has earned (0–3) lit and the button's word ("Byrja", or "Byrja aftur" when this round has started);
 * stars(best) lights them while it is open; ouch(point) pops an "Æ!" over the screen point { x, y }.
 * @param {{ onGo: () => void }} handlers
 */
export function createGardenCard({ onGo }) {
  const card = Object.assign(document.createElement('section'), { id: 'gardenCard', className: 'panel', hidden: true });
  card.innerHTML = `
<button class="gd-close" aria-label="${T.garden.close}">${iconSvg('close')}</button>
<h2>${iconSvg('flower')}<span>${T.garden.title}</span></h2>
<ol class="gd-stars">${T.garden.stars.map((words, i) =>
    `<li data-k="${i + 1}"><span class="gd-pips">${iconSvg('star').repeat(i + 1)}</span><span>${words}</span></li>`).join('')}</ol>
<button id="gardenGo" class="word">${iconSvg('mower')}<span></span></button>`;
  const bubbles = Object.assign(document.createElement('div'), { className: 'gd-bubbles' });
  document.getElementById('stage').after(card, bubbles);
  const word = card.querySelector('#gardenGo span'), rows = [...card.querySelectorAll('.gd-stars li')];

  /** Close the card. */
  const close = () => { card.hidden = true; };
  /** Light the rows of the stars he has earned (best: 0–3). */
  const stars = best => rows.forEach((row, i) => row.classList.toggle('on', i < best));
  card.querySelector('.gd-close').addEventListener('click', close);
  card.querySelector('#gardenGo').addEventListener('click', () => { close(); onGo(); });

  return {
    /** Show the card: the stars he has earned lit, and "Byrja" – or "Byrja aftur" when this round has started. */
    open(best, started) {
      stars(best);
      word.textContent = started ? T.garden.again : T.garden.go;
      card.hidden = false;
    },
    close,
    stars,
    /** True while the card shows. */
    get isOpen() { return !card.hidden; },
    /** Pop an "Æ!" over screen point { x, y } (a flower); it floats up and fades by itself. */
    ouch(point) {
      const b = Object.assign(document.createElement('b'), { textContent: T.garden.ouch });
      b.style.left = `${Math.round(point.x)}px`;
      b.style.top = `${Math.round(point.y)}px`;
      b.addEventListener('animationend', () => b.remove());
      bubbles.append(b);
    },
    /** Take the card and any bubbles off the page (the test drive is ending). */
    remove() { card.remove(); bubbles.remove(); },
  };
}
