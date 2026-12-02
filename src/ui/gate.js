// @ts-check
/* ---------------------------------------------------------------
   The grown-up gate (D-057): in front of the grown-up menu, one small sum
   an adult works out at a glance and an 8-year-old won't by accident
   (a × b + c, e.g. 7 × 8 + 13), answered on an on-screen number pad – big
   buttons, no keyboard. A new sum each time it opens. A wrong answer gives
   a gentle shake and a fresh try; "Loka" goes back to the game.
   --------------------------------------------------------------- */
import { T } from '../text/is.js';
import { iconSvg } from './icons.js';
import { play } from '../core/sound.js';

/** The longest answer the pad takes (a × b + c stays under 1000). */
const MAX_DIGITS = 3;

/**
 * A new sum a × b + c: both factors 4–9 (times tables an adult knows, past the ones a 2nd-grader may), plus 11–29.
 * random() gives a number in [0, 1) (Math.random in the game; a fixed one in the tests).
 * Returns { text ('7 × 8 + 13'), answer (69) }.
 * @param {() => number} [random]
 * @returns {{ text: string, answer: number }}
 */
export function makeSum(random = Math.random) {
  /** A whole number from lo to hi (both included). */
  const pick = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1));
  const a = pick(4, 9), b = pick(4, 9), c = pick(11, 29);
  return { text: `${a} × ${b} + ${c}`, answer: a * b + c };
}

/**
 * Make the gate's panel (hidden) and put it in the page. Returns { ask(onPass) }: show the gate with a new sum;
 * onPass() runs once, after the right answer (the gate closes first).
 * @returns {{ ask: (onPass: () => void) => void }}
 */
export function createGate() {
  const panel = Object.assign(document.createElement('section'), { id: 'gate', className: 'panel', hidden: true });
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'erase', '0', 'ok'];
  panel.innerHTML = `<div class="gt-ask"><h2>${T.menuTitle}</h2><p class="small">${T.gateAsk}</p>
<p class="gt-sum"><span></span> = <output aria-live="polite"></output></p>
<button id="gateClose" class="big">${T.menuClose}</button></div>
<div class="gt-pad">${keys.map(k => `<button data-key="${k}" aria-label="${k === 'erase' ? T.gateErase : k === 'ok' ? T.gateOk : k}">${
    k === 'erase' ? iconSvg('back') : k === 'ok' ? iconSvg('done') : k}</button>`).join('')}</div>`;
  document.getElementById('menu').before(panel);
  const sumText = panel.querySelector('.gt-sum span'), typed = panel.querySelector('output');
  let sum = makeSum(), onPass = () => {};

  /** Show what has been typed so far (a dash when nothing). */
  const showTyped = (/** @type {string} */ text) => { typed.textContent = text || '–'; typed.dataset.v = text; };

  /** A wrong answer: a gentle shake and a low sound, then the pad is empty again for another try. */
  function wrong() {
    play('warning');
    panel.classList.remove('gt-no'); void panel.offsetWidth; panel.classList.add('gt-no');
    showTyped('');
  }

  panel.querySelector('.gt-pad').addEventListener('click', e => {
    const key = /** @type {HTMLElement} */ (e.target).closest('button')?.dataset.key;
    if (!key) return;
    const now = typed.dataset.v ?? '';
    if (key === 'erase') { play('blip'); showTyped(now.slice(0, -1)); }
    else if (key !== 'ok') { play('beep'); showTyped((now + key).slice(0, MAX_DIGITS)); }
    else if (now === String(sum.answer)) { panel.hidden = true; play('chime'); onPass(); }
    else wrong();
  });
  panel.querySelector('#gateClose').addEventListener('click', () => { panel.hidden = true; });

  return {
    /** Show the gate with a new sum; pass() runs after the right answer. */
    ask(pass) {
      sum = makeSum();
      onPass = pass;
      sumText.textContent = sum.text;
      showTyped('');
      panel.classList.remove('gt-no');
      panel.hidden = false;
    },
  };
}
