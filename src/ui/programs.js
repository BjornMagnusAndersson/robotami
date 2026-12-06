// @ts-check
/* ---------------------------------------------------------------
   His programs in the test hall (styles in drive.css): the robot runs
   a program right where it stands – knocking the pins, driving up the
   ramp, mowing a stripe of the garden.
   - the program button ("Forrit", over the dance button; only once he
     has a program – a row in the lab or a card on his shelf): a tap
     opens a small row of his program cards, drawn as in Forritin mín
     (src/ui/shelf.js: the path picture and the blocks as dots), and a
     big ▶. The chosen card is gold (the first time: the first card);
     a tap on another chooses it, ▶ runs it.
   - while it runs the cards give way to a slim strip of its blocks
     (src/ui/blocks.js – an Aftur round the blocks it holds, its dots
     counting the rounds) with the running block lit gold, and ▶
     becomes ■. When it is over the cards come back, so ▶ runs it
     again. The arrows take over at once: that is the test drive's.
   - In a lesson the program button and ▶ sleep unless its step wakes
     them ('programs', src/learn/allow.js); the row shows the lesson's
     own program, opens by itself when a step wakes them (he only taps
     ▶) and closes when the step lets them sleep.
   What a player can see is on the panel as data- attributes too
   (state, cards, chosen) for the browser tests.
   --------------------------------------------------------------- */
import { T } from '../text/is.js';
import { iconSvg } from './icons.js';
import { play } from '../core/sound.js';
import { allow } from '../learn/allow.js';
import { lull } from './asleep.js';
import { pathPicture, blockDots } from './shelf.js';
import { cellHtml, showRounds } from './blocks.js';
import { cellsOf, placeKey, sizeOf } from '../logic/program.js';

/**
 * Build the program button and its panel in the test hall's buttons (root: their layer, src/ui/drive.js; the button goes
 * where `before` is, the panel over the buttons). onRun(blocks) is called by ▶ with the chosen program, onStop() by ■.
 * Returns { cards(list, memory), running(blocks), block(at, round), close(), remove() }.
 * @param {HTMLElement} root
 * @param {Element} before
 * @param {{ onRun: (blocks: Block[]) => void, onStop: () => void }} options
 */
export function createProgramUI(root, before, { onRun, onStop }) {
  const button = Object.assign(document.createElement('button'), { id: 'programs', className: 'word', hidden: true });
  button.dataset.allow = 'programs';
  button.setAttribute('aria-expanded', 'false');
  button.innerHTML = `${iconSvg('programs')}<span>${T.drive.programs}</span>`;
  before.before(button);
  const panel = Object.assign(document.createElement('section'), { id: 'programPanel', hidden: true });
  panel.dataset.state = 'pick';
  panel.innerHTML = `<div class="pg-cards" role="group" aria-label="${T.lab.programs}"></div><div class="pg-row" role="list"></div>
<button id="programGo" data-allow="programs" aria-label="${T.lab.run}">${iconSvg('play')}</button>`;
  root.append(panel);
  const deck = panel.querySelector('.pg-cards'), strip = panel.querySelector('.pg-row'), go = panel.querySelector('#programGo');
  /** @type {Block[][]} */
  let list = [];
  let chosen = 0, memory = 12, lit = '';

  /** Draw the cards: the chosen one gold. */
  function deal() {
    deck.innerHTML = list.map((blocks, i) => `<button class="pg-card" data-i="${i}" aria-pressed="${i === chosen}"><i class="ps-pic">${pathPicture(blocks)}</i>${blockDots(blocks)}</button>`).join('');
    panel.dataset.cards = String(list.length);
    panel.dataset.chosen = String(chosen);
  }

  /** The program button: open the row of cards (or close it again); while a program runs, stop it. */
  function toggle() {
    if (panel.dataset.state === 'run') { onStop(); return; }
    show(panel.hidden);
    play('blip');
  }

  /** Show the panel (on) or close it. @param {boolean} on */
  function show(on) {
    panel.hidden = !on;
    button.setAttribute('aria-expanded', String(on));
  }

  /** Close the panel. */
  const close = () => show(false);

  button.addEventListener('click', toggle);
  go.addEventListener('click', () => (panel.dataset.state === 'run' ? onStop() : list[chosen] && onRun(list[chosen])));
  deck.addEventListener('click', e => {
    const card = /** @type {HTMLElement} */ (e.target).closest('[data-i]');
    if (!card) return;
    chosen = Number(/** @type {HTMLElement} */ (card).dataset.i);
    deal();
    play('pop');
  });

  /** The lesson gate changed: the buttons sleep or wake; the panel closes when they sleep – and opens when a lesson wakes them. */
  function gate() {
    lull(root);
    if (!allow.button('programs')) { if (panel.dataset.state === 'pick') close(); }
    else if (allow.held && list.length) show(true);
  }
  const ungate = allow.onChange(gate);

  return {
    /**
     * His programs to choose from now (each a list of blocks; none: the button goes away), for a robot whose brain
     * remembers `memory` blocks. The chosen card stays chosen while it is there.
     * @param {Block[][]} programs
     * @param {number} brain
     */
    cards(programs, brain) {
      list = programs;
      memory = brain;
      chosen = Math.min(chosen, Math.max(0, list.length - 1));
      button.hidden = !list.length;
      if (!list.length) close();
      deal();
      gate();
    },

    /**
     * A program runs now (its blocks: the strip shows them, ▶ is ■) – or none (null): the cards again, ready for ▶. The
     * panel shows while it runs.
     * @param {Block[] | null} blocks
     */
    running(blocks) {
      const on = !!blocks;
      if ((panel.dataset.state === 'run') === on) return;
      panel.dataset.state = on ? 'run' : 'pick';
      go.innerHTML = iconSvg(on ? 'stop' : 'play');
      go.setAttribute('aria-label', on ? T.lab.stop : T.lab.run);
      lit = '';
      if (on) {
        const long = sizeOf(blocks) > memory;
        strip.innerHTML = cellsOf(blocks).map(cell => cellHtml(cell, { memory, long, tag: 'span' })).join('');
        show(true);
      }
    },

    /**
     * Light the strip's block at place `at` (−1: none – the last one stays lit between two blocks), its Aftur's dots
     * counting `round`; the strip glides so it is in the middle. Touches the page only when it changes.
     * @param {number | [number, number]} at
     * @param {number} round
     */
    block(at, round) {
      if (at === -1) return;
      const key = placeKey(at), loop = Array.isArray(at) ? at[0] : -1;
      showRounds(strip, loop, round);
      if (key === lit) return;
      strip.querySelector('.lb-lit')?.classList.remove('lb-lit');
      const cell = /** @type {HTMLElement | null} */ (strip.querySelector(`.lb-block[data-at="${key}"]`));
      cell?.classList.add('lb-lit');
      if (cell) strip.scrollTo({ left: cell.offsetLeft + cell.offsetWidth / 2 - strip.clientWidth / 2, behavior: lit ? 'smooth' : 'auto' });
      lit = key;
    },

    close,

    /** Take the button and the panel off the page (the test drive is ending). */
    remove() {
      ungate();
      button.remove();
      panel.remove();
    },
  };
}
