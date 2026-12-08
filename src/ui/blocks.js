// @ts-check
/* ---------------------------------------------------------------
   How a program's blocks look on the page – the same wherever a
   program shows: the lab's box and row (src/ui/lab.js) and the strip
   that shows a program running in the test hall (src/ui/programs.js).
   Styles in lab.css (.lb-block …).
   - a block: its icon, and the number of a forward block (squares), a
     wait block (seconds) or a repeat (times); a say block shows its
     line's emoji.
   - a block of his row that has something to choose (its number, its line, where the arm goes …) wears a small gold tab
     on its top edge pointing up, to where the chooser opens: "tap me" (not in the strip that only shows a program).
   - a repeat (Aftur) is drawn round the blocks it holds: its head (the
     loop icon, its number and a dot for every time round – lit as the
     rounds go by), the blocks inside on an orange band, an empty one a
     hole to drop a block in, and its end, which bends back to the head.
   - the speech bubble over the robot while a say block runs.
   --------------------------------------------------------------- */
import { T } from '../text/is.js';
import { iconSvg } from './icons.js';
import { EMOJI, kindOf, secondsOf, placeKey, choosable } from '../logic/program.js';

const ICON = { forward: 'up', left: 'turnLeft', right: 'turnRight', say: 'say', wait: 'hourglass', repeat: 'repeat' };
/** The arm block's icon by its place, and the claw block's by open (true) or closed. */
export const ARM_ICON = { up: 'armUp', middle: 'armHalf', floor: 'armDown' };
export const CLAW_ICON = { true: 'clawOpen', false: 'clawClose' };
/** The pen block's icon by down (true: it draws) or up. */
export const PEN_ICON = { true: 'penDown', false: 'penUp' };

/** The icon of a block: by its kind – an arm block's by where it goes, a claw block's by open or closed, a pen block's by down or up. */
const iconOf = block => (block.b === 'arm' ? ARM_ICON[block.to] : block.b === 'claw' ? CLAW_ICON[String(block.open)]
  : block.b === 'pen' ? PEN_ICON[String(block.down)] : ICON[kindOf(block)]);

/** The number on a block: a forward block's squares, a wait block's seconds, a repeat's times; null for the others. */
export const numberOf = block => (block.b === 'forward' ? block.squares : block.b === 'wait' ? secondsOf(block) : block.b === 'repeat' ? block.times : null);

/** A row of n dots (a number shown as dots, for counting). */
export const dots = n => `<span class="lb-dots">${'<i></i>'.repeat(n)}</span>`;

/**
 * The inside of a block: its icon and its number (numberOf); a say block in a row shows its line's emoji (in the box, a
 * speech bubble: it may say any of them); a repeat in a row its times as dots too, to count the rounds by.
 */
export function blockFace(block, inBox = false) {
  const kind = kindOf(block), n = numberOf(block);
  if (kind === 'say' && !inBox) return `<span class="lb-emoji">${EMOJI[block.line]}</span>`;
  const rounds = kind === 'repeat' && !inBox ? `<span class="lb-rounds">${'<i></i>'.repeat(n)}</span>` : '';
  return iconSvg(iconOf(block)) + (n === null ? '' : `<b class="lb-n">${n}</b>`) + rounds;
}

/**
 * One cell of a row (a cell of cellsOf in src/logic/program.js) as the page draws it. memory = how many blocks the brain
 * runs: a block past it is dimmed, and when the row is longer the last one that runs carries the red line (end);
 * tag = the element a block is ('button' in the lab's row, where a finger moves it; 'span' where it only shows).
 * @param {ReturnType<typeof import('../logic/program.js').cellsOf>[number]} cell
 * @param {{ memory: number, long: boolean, tag?: string }} options
 */
export function cellHtml(cell, { memory, long, tag = 'button' }) {
  const key = placeKey(cell.at);
  if (cell.kind === 'hole') return `<span class="lb-hole lb-in" data-at="${key}"></span>`;
  if (cell.kind === 'end') return `<span class="lb-loopEnd" data-at="${key}"></span>`;
  const classes = ['lb-block', cell.kind === 'head' ? 'lb-head' : '', cell.kind === 'in' ? 'lb-in' : '',
    cell.n >= memory ? 'lb-over' : '', long && cell.n === memory - 1 ? 'lb-end' : ''].filter(Boolean).join(' ');
  return `<${tag} class="${classes}" data-kind="${kindOf(cell.block)}" data-at="${key}"${tag === 'button' ? ' data-from="row"' : ''} role="listitem">${blockFace(cell.block)}${tag === 'button' && choosable(kindOf(cell.block)) ? '<i class="lb-pick"></i>' : ''}</${tag}>`;
}

/**
 * Light the round dots of every repeat head in `row` (an element holding a row's cells): the repeat at place `loop` (its
 * place in the row; −1: none) has `round` of its dots lit, the others none.
 * @param {Element} row
 * @param {number} loop
 * @param {number} round
 */
export function showRounds(row, loop, round) {
  for (const head of row.querySelectorAll('.lb-head')) {
    const lit = /** @type {HTMLElement} */ (head).dataset.at === String(loop) ? round : 0;
    [...head.querySelectorAll('.lb-rounds i')].forEach((dot, k) => dot.classList.toggle('on', k < lit));
  }
}

/**
 * A speech bubble over the robot (in `parent`): say(line) shows ready line `line` (src/logic/program.js SAY), place(point)
 * puts its tip at a screen point (or hides it: null), hide() takes it away; `speaking` while it shows.
 * @param {Element} parent
 */
export function createBubble(parent) {
  const el = Object.assign(document.createElement('div'), { className: 'lb-bubble', hidden: true });
  el.innerHTML = '<span class="lb-emoji"></span><span class="lb-word"></span>';
  parent.append(el);
  let speaking = false;
  return {
    /** Show ready line `line` (place moves it). */
    say(line) {
      el.querySelector('.lb-emoji').textContent = EMOJI[line];
      el.querySelector('.lb-word').textContent = T.lab.say[line];
      el.hidden = false;
      speaking = true;
    },
    /** Put the bubble's tip at screen point { x, y } (or hide it: null) – only while it shows. */
    place(point) {
      if (!speaking) return;
      el.style.visibility = point ? '' : 'hidden';
      if (point) el.style.transform = `translate(${Math.round(point.x)}px, ${Math.round(point.y)}px)`;
    },
    /** Take the bubble away. */
    hide() { speaking = false; el.hidden = true; },
    /** True while it shows. */
    get speaking() { return speaking; },
  };
}
