// @ts-check
/* ---------------------------------------------------------------
   The lab's blocks (styles in lab.css): his program as a row of big
   icon blocks, laid out with a finger, like the block apps he knows –
   but our own hologram look (D-105, D-106).
   - the box of blocks, a column on the left: ⬆ áfram, ↺ and ↻ (a
     quarter turn), 💬 segja. A tap puts that block at the end of his
     row; a drag puts it where he lets it go (the blocks make room).
   - his row along the bottom: up to MOST blocks, the empty places
     shown faintly so he sees where more go. A tap on a block opens
     its chooser above it: how many squares (big numbers with dots),
     or what to say (ready words and emoji – no typing) – and the bin.
     A block dragged along the row moves; dragged up out of the row it
     goes in the bin.
   - ▶ at the start of the row runs it (■ stops it); the block that
     runs lights gold. While it runs the blocks rest.
   - 🚩 the guess (bottom right): a tap, then a tap on a square of the
     grid – or drag the flag onto a square.
   - start again (the robot back on the start square) over the flag,
     and the way back to the workshop, top right under the gear.
   - a speech bubble over the robot while a say block runs.
   Dragged things float above the finger (the hand covers what is
   under it). Works with fingers and the mouse (pointer events).
   --------------------------------------------------------------- */
import { T } from '../text/is.js';
import { iconSvg } from './icons.js';
import { PALETTE, MOST, MOST_SQUARES, SAY, EMOJI, kindOf, insert, move, remove, change } from '../logic/program.js';

const MOVED = 12;                                        // px a finger moves before a press becomes a drag
const LIFT = 70;                                         // px a dragged block floats above the finger
const OUT = 90;                                          // px above the row: a block dragged this far out goes in the bin
const ICON = { forward: 'up', left: 'turnLeft', right: 'turnRight', say: 'say' };

/**
 * The inside of a block: its icon and a forward block's number; a say block in his row shows its line's emoji (in the
 * box, a speech bubble: it may say any of them).
 */
function blockFace(block, inBox = false) {
  const kind = kindOf(block);
  if (kind === 'say' && !inBox) return `<span class="lb-emoji">${EMOJI[block.line]}</span>`;
  return iconSvg(ICON[kind]) + (kind === 'forward' ? `<b class="lb-n">${block.squares}</b>` : '');
}

/** A row of n dots (a number shown as dots, for counting). */
const dots = n => `<span class="lb-dots">${'<i></i>'.repeat(n)}</span>`;

/**
 * Build the lab's blocks (hidden until the lab shows). program = his saved program; onChange(blocks) is called after
 * every edit; onRun(), onStop(), onHome(), onBack() by their buttons; onGuess(on) by a tap on the flag (start or stop
 * choosing a square); onHover(x, y) while he drags the flag (screen point; null, null when it is off the screen),
 * onDrop(x, y) when he lets it go.
 * Returns { show(on), running(on), guessing(on), block(i), say(line), placeBubble(point), remove() }.
 */
export function createLabUI({ program, onChange, onRun, onStop, onHome, onBack, onGuess, onHover, onDrop }) {
  const root = document.createElement('div');
  root.id = 'lab';
  root.innerHTML = `
<div id="labBox" role="group" aria-label="${T.lab.box}">${PALETTE.map(({ key, make }) =>
    `<button class="lb-block" data-kind="${key}" data-from="box" aria-label="${T.lab.blocks[key]}">${blockFace(make(), true)}</button>`).join('')}</div>
<div class="lb-bar">
  <button id="labRun" aria-label="${T.lab.run}">${iconSvg('play')}</button>
  <div id="labRow" role="list" aria-label="${T.lab.row}"></div>
</div>
<div class="lb-corner">
  <button id="labBack" class="word">${iconSvg('shop')}<span>${T.drive.back}</span></button>
  <button id="labHome" aria-label="${T.lab.home}">${iconSvg('reset')}</button>
</div>
<button id="labFlag" aria-label="${T.lab.flag}" aria-pressed="false">${iconSvg('flag')}</button>
<div id="labChooser" hidden></div>
<div id="labBubble" hidden><span class="lb-emoji"></span><span class="lb-word"></span></div>`;
  document.getElementById('stage').after(root);

  const row = root.querySelector('#labRow'), runButton = root.querySelector('#labRun'), flag = root.querySelector('#labFlag');
  const chooser = root.querySelector('#labChooser'), bubble = root.querySelector('#labBubble');
  let blocks = program, busy = false, lit = -1, open = -1, speaking = false;

  /**
   * Draw his row: his blocks in order and the empty places after them. gap = a place held open where a dragged block
   * would go (−1: none); lifted = the block being dragged out of the row (not drawn).
   */
  function draw(gap = -1, lifted = -1) {
    const shown = blocks.map((b, i) => ({ b, i })).filter(({ i }) => i !== lifted);
    const cells = shown.map(({ b, i }) => `<button class="lb-block" data-kind="${kindOf(b)}" data-at="${i}" data-from="row" role="listitem">${blockFace(b)}</button>`);
    if (gap >= 0) cells.splice(gap, 0, '<span class="lb-slot lb-gap"></span>');
    while (cells.length < MOST) cells.push('<span class="lb-slot"></span>');
    row.innerHTML = cells.join('');
    lit = -1;
  }
  draw();

  /** His program is now `next`: draw it and tell the game (which saves it). */
  function edit(next) {
    if (next === blocks) return;
    blocks = next;
    draw();
    onChange(blocks);
  }

  /**
   * The place in his row (0 … blocks without the lifted one) for screen point (x, y): how many places' middles lie left
   * of x – counted on the row's even spacing, so an open gap doesn't move the answer (no flicker) – or −1 when y is not
   * near the row.
   */
  function placeAt(x, y, lifted) {
    const box = row.getBoundingClientRect();
    if (y < box.top - OUT || y > box.bottom + 40) return -1;
    const first = row.children[0].getBoundingClientRect(), pitch = first.width + parseFloat(getComputedStyle(row).columnGap);
    const count = blocks.length - (lifted >= 0 ? 1 : 0);
    return Math.max(0, Math.min(count, Math.floor((x - first.left - first.width / 2) / pitch) + 1));
  }

  /** Close the chooser. */
  function closeChooser() { chooser.hidden = true; open = -1; }

  /** Open the chooser over block i of his row: its numbers or its lines, and the bin. */
  function openChooser(i) {
    const b = blocks[i], kind = kindOf(b);
    const choices = kind === 'forward'
      ? Array.from({ length: MOST_SQUARES }, (_, k) => `<button data-squares="${k + 1}" aria-pressed="${b.squares === k + 1}"><b>${k + 1}</b>${dots(k + 1)}</button>`)
      : kind === 'say' ? SAY.map(line => `<button data-line="${line}" aria-pressed="${b.line === line}"><span class="lb-emoji">${EMOJI[line]}</span><span>${T.lab.say[line]}</span></button>`)
        : [];
    chooser.innerHTML = `${choices.join('')}<button class="lb-bin" data-bin aria-label="${T.lab.bin}">${iconSvg('trash')}</button>`;
    chooser.dataset.kind = kind;
    chooser.hidden = false;
    open = i;
    const cell = row.children[i].getBoundingClientRect(), w = chooser.offsetWidth, h = chooser.offsetHeight;   // (its size as laid out: it pops in)
    chooser.style.left = `${Math.round(Math.max(8, Math.min(innerWidth - w - 8, cell.left + cell.width / 2 - w / 2)))}px`;
    chooser.style.top = `${Math.round(cell.top - h - 16)}px`;
  }
  chooser.addEventListener('click', e => {
    const b = /** @type {HTMLElement} */ (e.target).closest('button');
    if (!b || open < 0) return;
    if (b.dataset.bin !== undefined) edit(remove(blocks, open));
    else if (b.dataset.squares) edit(change(blocks, open, { squares: Number(b.dataset.squares) }));
    else if (b.dataset.line) edit(change(blocks, open, { line: b.dataset.line }));
    closeChooser();
  });

  // dragging and tapping blocks: a press on a block, the box's or the row's, becomes a drag once the finger moves. The
  // finger is followed on the whole page (a row block lifted out of the row is no longer there to follow it)
  let press = null;                                      // { el, from: 'box' | 'row' | 'flag', at, x, y, id, ghost, gap }
  root.addEventListener('pointerdown', e => {
    const el = /** @type {HTMLElement} */ (/** @type {HTMLElement} */ (e.target).closest('[data-from], #labFlag'));
    if (!el || press || busy) return;
    e.preventDefault();
    press = { el, from: el.id === 'labFlag' ? 'flag' : el.dataset.from, at: Number(el.dataset.at ?? -1), x: e.clientX, y: e.clientY, id: e.pointerId, ghost: null, gap: -2 };
  });
  /** The finger moves: past MOVED a press becomes a drag; a dragged block makes room where it would go. */
  const moving = e => {
    if (!press || e.pointerId !== press.id) return;
    if (!press.ghost && Math.hypot(e.clientX - press.x, e.clientY - press.y) < MOVED) return;
    if (!press.ghost) lift(press);
    const x = e.clientX, y = e.clientY - LIFT;
    press.ghost.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    if (press.from === 'flag') { onHover(x, y); return; }
    const at = placeAt(e.clientX, e.clientY, press.from === 'row' ? press.at : -1);
    const toBin = press.from === 'row' && at < 0;
    press.ghost.classList.toggle('lb-out', toBin);
    if (at !== press.gap) { press.gap = at; draw(at, press.from === 'row' ? press.at : -1); }
  };
  /** The finger is lifted (or taken by the system: cancel): a tap does its tap, a drag drops. */
  const release = (e, cancel) => {
    if (!press || e.pointerId !== press.id) return;
    const p = press;
    press = null;
    if (!p.ghost) { if (!cancel) tap(p); return; }
    p.ghost.remove();
    if (p.from === 'flag') {
      onHover(null, null);
      if (!cancel) onDrop(e.clientX, e.clientY - LIFT);
      return;
    }
    const at = cancel ? -1 : placeAt(e.clientX, e.clientY, p.from === 'row' ? p.at : -1);
    if (p.from === 'box') { if (at >= 0) edit(insert(blocks, at, PALETTE.find(k => k.key === p.el.dataset.kind).make())); else draw(); }
    else if (at >= 0) { if (at === p.at) draw(); else edit(move(blocks, p.at, at)); }
    else edit(remove(blocks, p.at));
  };
  /** The finger is lifted. */
  const up = e => release(e, false);
  /** The system took the finger (a swipe from the edge …). */
  const cancel = e => release(e, true);
  addEventListener('pointermove', moving);
  addEventListener('pointerup', up);
  addEventListener('pointercancel', cancel);
  root.addEventListener('contextmenu', e => e.preventDefault());   // no menu on a long press

  /** A press became a drag: a copy of the block (or the flag) floats above the finger; a row block leaves its place. */
  function lift(p) {
    closeChooser();
    p.ghost = /** @type {HTMLElement} */ (p.el.cloneNode(true));
    p.ghost.classList.add('lb-ghost');
    p.ghost.removeAttribute('id');
    root.append(p.ghost);
    if (p.from === 'row') draw(-1, p.at);
  }

  /** A tap: a box block goes to the end of his row, a row block opens its chooser (again: closes it), the flag starts the guess. */
  function tap(p) {
    if (p.from === 'flag') { onGuess(flag.getAttribute('aria-pressed') !== 'true'); return; }
    if (p.from === 'row') { if (open === p.at) closeChooser(); else openChooser(p.at); return; }
    closeChooser();
    if (blocks.length >= MOST) { row.classList.remove('lb-full'); void row.offsetWidth; row.classList.add('lb-full'); return; }
    edit(insert(blocks, blocks.length, PALETTE.find(k => k.key === p.el.dataset.kind).make()));
    row.children[blocks.length - 1].classList.add('lb-new');
  }

  runButton.addEventListener('click', () => (busy ? onStop() : onRun()));
  root.querySelector('#labHome').addEventListener('click', onHome);
  root.querySelector('#labBack').addEventListener('click', onBack);
  /** A finger anywhere else closes the chooser. */
  const elsewhere = e => { if (open >= 0 && !e.target.closest?.('#labChooser, #labRow')) closeChooser(); };
  addEventListener('pointerdown', elsewhere);

  /** Light block i of his row as the one running now (−1: none); a say block's bubble goes when another block runs. */
  function light(i) {
    if (i === lit) return;
    row.children[lit]?.classList.remove('lb-lit');
    lit = i;
    row.children[i]?.classList.add('lb-lit');
    if (speaking && blocks[i]?.b !== 'say') { speaking = false; bubble.hidden = true; }
  }

  return {
    /** Show or hide the blocks. */
    show(on) { root.classList.toggle('on', on); if (!on) closeChooser(); },

    /** A program runs (on) or has stopped: ▶ becomes ■, the blocks rest, the bubble goes. */
    running(on) {
      busy = on;
      root.classList.toggle('busy', on);
      runButton.innerHTML = iconSvg(on ? 'stop' : 'play');
      runButton.setAttribute('aria-label', on ? T.lab.stop : T.lab.run);
      if (on) closeChooser();
      else light(-1);
    },

    /** He is choosing a square for the flag (on) or not: the flag button glows. */
    guessing(on) { flag.setAttribute('aria-pressed', String(on)); },

    block: light,

    /** Show a speech bubble with ready line `line` over the robot (placeBubble moves it). */
    say(line) {
      bubble.querySelector('.lb-emoji').textContent = EMOJI[line];
      bubble.querySelector('.lb-word').textContent = T.lab.say[line];
      bubble.hidden = false;
      speaking = true;
    },

    /** Put the speech bubble's tip at screen point { x, y } (or hide it: null) – only while it shows. */
    placeBubble(point) {
      if (!speaking) return;
      bubble.style.visibility = point ? '' : 'hidden';
      if (point) bubble.style.transform = `translate(${Math.round(point.x)}px, ${Math.round(point.y)}px)`;
    },

    /** Take the blocks off the page (the session is ending). */
    remove() {
      removeEventListener('pointerdown', elsewhere);
      removeEventListener('pointermove', moving);
      removeEventListener('pointerup', up);
      removeEventListener('pointercancel', cancel);
      root.remove();
    },
  };
}
