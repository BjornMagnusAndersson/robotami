// @ts-check
/* ---------------------------------------------------------------
   What he sees over the ring (styles in fight.css): he only watches,
   so there is little to press.
   - two name plates at the top: his robot in blue (left, with a gold
     star and the bouts he has won) against the other robot in red;
   - the big words in the middle: the countdown 3, 2, 1, "Af stað!",
     and the knock-out count 1 … 5 in red while a robot lies on its
     back;
   - after the bout a banner: a cup and "Sigur!" when his robot won,
     "Næstum!" when it didn't, and how it was decided under it;
   - "Aftur!" (another bout), big and gold, once the bout is over, and
     the way back to the workshop, top right under the gear.
   The page tells the tests where the bout is: #fight's data-phase
   ('count', 'fight', 'over') and data-winner (0 his, 1 the other).
   --------------------------------------------------------------- */
import { T } from '../text/is.js';
import { iconSvg } from './icons.js';

/**
 * Build the ring's screen (hidden until the ring shows). onAgain() is called by "Aftur!", onBack() by the way back.
 * Returns { show(on), plates(mine, foe, wins), big(text, kind), phase(name, winner), result(won, how), again(on), remove() }.
 * @param {{ onAgain: () => void, onBack: () => void }} handlers
 */
export function createFightUI({ onAgain, onBack }) {
  const root = document.createElement('div');
  root.id = 'fight';
  root.innerHTML = `
<div class="f-plates">
  <div class="f-plate f-blue">${iconSvg('robot')}<b class="f-mine"></b><span class="f-wins" aria-label="${T.fight.wins}">${iconSvg('star')}<i></i></span></div>
  <div class="f-vs">${iconSvg('bolt')}</div>
  <div class="f-plate f-red"><b class="f-foe"></b>${iconSvg('robot')}</div>
</div>
<div class="f-big" aria-live="polite"></div>
<div class="f-result" hidden><span class="f-cup">${iconSvg('trophy')}</span><b></b><span class="f-how"></span></div>
<button id="again" class="big" hidden>${iconSvg('reset')}<span>${T.fight.again}</span></button>
<button id="ringBack" class="word">${iconSvg('shop')}<span>${T.drive.back}</span></button>`;
  document.getElementById('stage').after(root);
  const $ = sel => root.querySelector(sel);
  const bigText = $('.f-big'), result = $('.f-result'), again = $('#again');
  again.addEventListener('click', onAgain);
  $('#ringBack').addEventListener('click', onBack);
  let shown = '';                                       // the big words on show (the page changes only when they do)

  return {
    /** Show the screen (the ring is on the screen) or hide it. */
    show(on) { root.classList.toggle('on', on); },
    /** The name plates: his robot's name (or "your robot"), the other robot's, and how many bouts he has won. */
    plates(mine, foe, wins) {
      $('.f-mine').textContent = mine || T.fight.mine;
      $('.f-foe').textContent = foe;
      $('.f-wins i').textContent = String(wins);
    },
    /** The big words in the middle ('' = none); kind 'count' (the countdown), 'go', or 'ko' (the knock-out count, red). */
    big(text, kind = 'count') {
      if (text + kind === shown) return;
      shown = text + kind;
      bigText.textContent = text;
      bigText.dataset.kind = kind;
      bigText.classList.remove('pop');
      void bigText.offsetWidth;                         // (start the pop again for every new word)
      if (text) bigText.classList.add('pop');
    },
    /** Where the bout is ('count', 'fight', 'over'), and who won (0 his robot, 1 the other; for the tests and the styles). */
    phase(name, winner = -1) {
      root.dataset.phase = name;
      if (winner >= 0) root.dataset.winner = String(winner); else delete root.dataset.winner;
    },
    /** The banner after a bout: won = his robot won, how = 'out' | 'ko' | 'points'; null hides it. */
    result(won, how = '') {
      result.hidden = won === null;
      if (won === null) return;
      result.classList.toggle('f-won', won);
      result.querySelector('b').textContent = won ? T.fight.won : T.fight.lost;
      result.querySelector('.f-how').textContent = T.fight.how[how] ?? '';
    },
    /** Show "Aftur!" (on) or hide it. */
    again(on) { again.hidden = !on; },
    /** Take the screen off the page for good. */
    remove() { root.remove(); },
  };
}
