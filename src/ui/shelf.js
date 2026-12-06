// @ts-check
/* ---------------------------------------------------------------
   Forritin mín – his shelf of programs in the lab (styles in lab.css,
   the cards in the garage's look: src/ui/garage.css). Programs are
   his, not a robot's: every robot can run every card.
   - A card shows a picture of the program's path – the trail drawn
     from the plan (src/logic/program.js plan()) on the lab's grid, in
     the run's gold, from the start square to where the robot ends,
     with a pink dot where it speaks and a green ring where it waits –
     and its blocks as coloured dots. No words to read.
   - The first card, "Vista", shows his row now: a tap puts it on a new
     card (a card that holds it already shines instead). At most 12
     cards (MAX_PROGRAMS, like the garage's robots); Hannes says when
     the shelf is full.
   - A tap on a card loads it into his row (the panel closes, Hannes
     points at ▶). The row he had is never lost: a card holds it
     already, or it goes to the bin.
   - The card that holds his row now is gold; under the cards Afrita
     (a copy, next to it) and Henda (into the bin) work on that card.
   - Ruslið: the last 5 programs thrown away or left (src/core/save.js
     BIN_SIZE, as the garage's); a tap fetches one back onto the shelf.
   The lists are changed by the pure functions in src/logic/program.js.
   What a player can see is on the panel as data- attributes too
   (view, cards, bin, gold) for the browser tests.
   --------------------------------------------------------------- */
import { T } from '../text/is.js';
import { ICONS } from './icons.js';
import { play } from '../core/sound.js';
import { pointAt } from './hannes.js';
import { LAYOUT } from '../scenes/lab.js';
import { SQUARE } from '../logic/run.js';
import { MAX_PROGRAMS, plan, kindOf, cardOf, saveCard, copyCard, throwCard, restoreCard, setAside } from '../logic/program.js';

const START = { x: LAYOUT.spawn.pos[0], z: LAYOUT.spawn.pos[2], heading: LAYOUT.spawn.yaw };   // where every program starts on a card: the start square
const E = LAYOUT.edge;                                   // the grid's edge: the picture shows the grid and nothing round it
const VIEW = 5;                                          // squares across a card's picture at least (a short path is shown big)

/** An icon drawing for this panel's buttons (the garage's: lines take the text colour). */
const icon = name => `<svg class="gr-ico" viewBox="0 0 48 48" aria-hidden="true">${ICONS[name]}</svg>`;

/** A number for an SVG attribute (two decimals are plenty for a picture this small). */
const n2 = v => Math.round(v * 100) / 100;

/** A place along the floor kept on the grid: a robot that drives off it stops at the rim (about its half width inside; behind the grid the picture stops at its edge). */
const onFloor = v => Math.max(-E + 0.8, Math.min(E - 0.8, v));

/** The lab's grid lines: every square's edge, from rim to rim (one path). */
const GRID_LINES = Array.from({ length: 2 * LAYOUT.grid }, (_, k) => {
  const at = n2(-E + (k + 1) * SQUARE);
  return `M${at} ${-E}V${E}M${-E} ${at}H${E}`;
}).join('');

/**
 * A picture of where program `blocks` takes a robot from the start square (an SVG, as text): the lab's grid seen from
 * above as he sees it (the robot starts looking away from him), the start square in gold, the path as a glowing gold
 * trail, a pink dot where a say block speaks, a green ring where a wait block waits, and the robot's end pose as a
 * bright dot with an arrow the way it faces. The picture shows the part of the grid the path uses (at least VIEW
 * squares across, so a short path is big); a path that runs off the grid stops at its rim, as the robot does.
 * @param {Block[]} blocks
 */
function pathPicture(blocks) {
  const path = plan(blocks, START).map(p => ({ ...p, x: onFloor(p.x), z: onFloor(p.z) })), stops = [];
  let moves = 0;
  for (const b of blocks) {
    if (b.b === 'forward' || b.b === 'turn') moves++;
    else if (b.b === 'say' || b.b === 'wait') stops.push({ kind: b.b, at: path[moves] });
  }
  // the view: the path's box with a square to spare all round, made square, at least VIEW squares across, kept on the grid
  const xs = path.map(p => p.x), zs = path.map(p => p.z);
  const span = Math.min(2 * E, Math.max(VIEW * SQUARE, Math.max(...xs) - Math.min(...xs) + 2 * SQUARE, Math.max(...zs) - Math.min(...zs) + 2 * SQUARE));
  /** Where the view starts along one axis: round the middle of `values`, kept on the grid. */
  const from = values => Math.max(-E, Math.min(E - span, (Math.max(...values) + Math.min(...values)) / 2 - span / 2));
  const x0 = n2(from(xs)), z0 = n2(from(zs)), size = n2(span), r = span / 24;   // r: the markers' size, the same on every card
  const points = path.map(p => `${n2(p.x)},${n2(p.z)}`).join(' '), end = path.at(-1), s = START;
  const ahead = { x: Math.sin(end.heading), z: Math.cos(end.heading) }, side = { x: ahead.z, z: -ahead.x };
  /** A point of the end arrow: `f` (times r) ahead of the end and `l` to its side. */
  const tip = (f, l) => `${n2(end.x + (ahead.x * f + side.x * l) * r)},${n2(end.z + (ahead.z * f + side.z * l) * r)}`;
  return `<svg class="ps-path" viewBox="${x0} ${z0} ${size} ${size}" aria-hidden="true">
<rect class="ps-floor" x="${-E}" y="${-E}" width="${2 * E}" height="${2 * E}"/>
<path class="ps-grid" d="${GRID_LINES}"/><rect class="ps-rim" x="${-E}" y="${-E}" width="${2 * E}" height="${2 * E}"/>
<rect class="ps-start" x="${n2(s.x - SQUARE / 2 + 0.15)}" y="${n2(s.z - SQUARE / 2 + 0.15)}" width="${SQUARE - 0.3}" height="${SQUARE - 0.3}" rx=".25"/>
<polyline class="ps-glow" points="${points}"/><polyline class="ps-trail" points="${points}"/>
${stops.map(({ kind, at }) => `<circle class="ps-${kind}" cx="${n2(at.x)}" cy="${n2(at.z)}" r="${n2(r * (kind === 'say' ? 1 : 1.3))}"/>`).join('')}
<circle class="ps-bot" cx="${n2(end.x)}" cy="${n2(end.z)}" r="${n2(r * 1.3)}"/><path class="ps-way" d="M${tip(3, 0)}L${tip(1.5, 1.1)}L${tip(1.5, -1.1)}Z"/>
</svg>`;
}

/** The blocks of a program as dots in their colours (how many blocks it has, to count; small dots for a long one). */
const blockDots = blocks => `<span class="ps-dots${blocks.length > 24 ? ' ps-many' : ''}">${blocks.map(b => `<i data-kind="${kindOf(b)}"></i>`).join('')}</span>`;

/**
 * Build the shelf panel (hidden). store = his programs in the save: { shelf, bin, keep(shelf, bin) }; row() = his row
 * now; load(blocks) = put a program in his row; hannes = the helper.
 * Returns { open(), close(), remove() }.
 * @param {{ store: { shelf: ProgramCard[], bin: ProgramCard[], keep(shelf: ProgramCard[], bin: ProgramCard[]): void }, row: () => Block[], load: (blocks: Block[]) => void, hannes: any }} options
 */
export function createShelf({ store, row, load, hannes }) {
  const panel = Object.assign(document.createElement('section'), { id: 'shelf', className: 'panel', hidden: true });
  panel.innerHTML = `
    <div class="gr-head">
      <button class="ps-close" aria-label="${T.garage.back}">${icon('back')}</button>
      <h2 class="ps-title"></h2>
      <span class="gr-count"></span>
      <button class="ps-binOpen" aria-label="${T.garage.bin}">${icon('trash')}<b></b></button>
    </div>
    <div class="gr-body"></div>
    <div class="gr-acts ps-acts">
      <button data-act="copy">${icon('copy')}<span>${T.garage.copy}</span></button>
      <button data-act="remove">${icon('toss')}<span>${T.garage.remove}</span></button>
    </div>`;
  document.getElementById('lab').append(panel);
  const body = panel.querySelector('.gr-body');
  let view = 'shelf';
  let fresh = -1;                                        // a card that just came onto the shelf (it pops in), or −1
  let shine = -1;                                        // the card that holds his row already (Vista on it: it shines), or −1

  /** A card for program `card` (data- attribute `key` = its place in its list); gold = it holds his row now. */
  const cardHtml = (card, key, i, gold = false) => `<button class="gr-card ps-card${i === fresh ? ' lb-new' : ''}${i === shine ? ' ps-shine' : ''}" data-${key}="${i}" aria-pressed="${gold}">
      <i class="ps-pic">${pathPicture(card.blocks)}</i>${blockDots(card.blocks)}</button>`;

  /** Fill the panel for the view it is on: the shelf (Vista first, then his cards) or the bin. */
  function render() {
    const { shelf, bin } = store, now = row(), gold = cardOf(shelf, now);
    panel.dataset.view = view;
    panel.dataset.cards = String(shelf.length);
    panel.dataset.bin = String(bin.length);
    panel.dataset.gold = String(gold);
    panel.querySelector('.ps-title').innerHTML = view === 'bin' ? T.garage.bin : `${icon('programs')}${T.lab.programs}`;
    panel.querySelector('.gr-count').textContent = `${shelf.length} / ${Math.max(shelf.length, MAX_PROGRAMS)}`;   // (an old save may hold more)
    panel.querySelector('.ps-binOpen b').textContent = bin.length ? String(bin.length) : '';
    panel.classList.toggle('ps-hasGold', gold >= 0 && view === 'shelf');
    if (view === 'shelf') {
      body.innerHTML = `<div class="gr-cards"><button class="gr-card gr-new ps-save" data-save>
          <i class="ps-pic">${now.length ? `${pathPicture(now)}<span class="ps-plus">${icon('plus')}</span>` : icon('plus')}</i><b>${T.lab.save}</b></button>
        ${shelf.map((card, i) => cardHtml(card, 'i', i, i === gold)).join('')}</div>`;
    } else {
      body.innerHTML = bin.length ? `<p class="gr-hint">${T.lab.binTip}</p><div class="gr-cards">${bin.map((card, j) => cardHtml(card, 'bin', j)).join('')}</div>`
        : `<p class="gr-hint">${T.garage.binEmpty}</p>`;
    }
    fresh = shine = -1;
  }

  /** Hannes says `key` (a tip: the shelf is full, the row is empty …). */
  const say = (level, key, iconName, target) => hannes.say(level, key, { icon: iconName, target });

  /** Vista: his row on a new card (it pops in), or the card that holds it shines; an empty row or a full shelf: Hannes says why. */
  function save() {
    const done = saveCard(store.shelf, row());
    if (done.why) { say('tip', done.why === 'full' ? 'labShelfFull' : 'labEmpty', done.why === 'full' ? 'programs' : 'robot'); return; }
    if (done.shelf === store.shelf) { shine = done.at; say('info', 'labHad', 'programs'); play('beep'); }
    else {
      store.keep(done.shelf, store.bin);
      fresh = done.at;
      say('success', 'labSaved', 'star');
      play('pop');
    }
    render();
    body.querySelector(`[data-i="${done.at}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  /** A card was tapped: its program becomes his row (the row he had: on a card already, or into the bin); the panel closes. */
  function choose(i) {
    const { shelf, bin } = store, card = shelf[i];
    if (!card) return;
    store.keep(shelf, setAside(shelf, bin, row()));
    load([...card.blocks]);
    close();
    play('whoosh', 0.5);
    say('success', 'labLoaded', 'play', pointAt(document.getElementById('labRun')));
  }

  /** Afrita or Henda on the gold card (the one that holds his row). */
  function act(what) {
    const { shelf, bin } = store, gold = cardOf(shelf, row());
    if (gold < 0) return;
    if (what === 'copy') {
      const done = copyCard(shelf, gold);
      if (done.why) { say('tip', 'labShelfFull', 'programs'); return; }
      store.keep(done.shelf, bin);
      fresh = done.at;
      play('pop');
    } else {
      const done = throwCard(shelf, bin, gold);
      store.keep(done.shelf, done.bin);
      play('whoosh', 0.4);
    }
    render();
  }

  /** A program in the bin was tapped: back onto the shelf (full: Hannes says why), and the shelf shows it. */
  function fetch(j) {
    const done = restoreCard(store.shelf, store.bin, j);
    if (done.why) { say('tip', 'labShelfFull', 'programs'); return; }
    store.keep(done.shelf, done.bin);
    view = 'shelf';
    fresh = done.at;
    play('pop');
    render();
  }

  panel.addEventListener('click', e => {
    const b = /** @type {HTMLElement} */ (e.target).closest('button');
    if (!b) return;
    if (b.classList.contains('ps-close')) { if (view === 'bin') { view = 'shelf'; render(); } else close(); }
    else if (b.classList.contains('ps-binOpen')) { view = 'bin'; render(); }
    else if (b.dataset.save !== undefined) save();
    else if (b.dataset.i !== undefined) choose(Number(b.dataset.i));
    else if (b.dataset.bin !== undefined) fetch(Number(b.dataset.bin));
    else if (b.dataset.act) act(b.dataset.act);
  });

  /** Close the panel. */
  function close() {
    panel.hidden = true;
    document.body.removeAttribute('data-shelf');
  }

  return {
    /** Open the panel on the shelf (again: close it). */
    open() {
      if (!panel.hidden) { close(); return; }
      view = 'shelf';
      render();
      panel.hidden = false;
      document.body.dataset.shelf = '';
      hannes.hide();                                     // (a tip pointing at the blocks would point under the panel)
      play('blip');
    },
    close,
    /** Take the panel off the page (the session is ending). */
    remove() { close(); panel.remove(); },
  };
}
