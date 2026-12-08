// @ts-check
/* ---------------------------------------------------------------
   The lab's blocks (styles in lab.css): his program as a row of big
   icon blocks, laid out with a finger, like the block apps he knows –
   but our own hologram look (D-105, D-106).
   - the box of blocks: ⬆ áfram, ↺ and ↻ (a quarter turn), 💬 segja,
     ⏳ bíða, 🔁 aftur. A tap puts that block at the end of his row – into
     the Aftur when the row ends with one; a drag puts it where he lets
     it go (the blocks make room).
   - Aftur (D-131) holds blocks and does them 2–9 times: in the row it is
     drawn round them (src/ui/blocks.js), and a block let go anywhere
     between its head and its end goes inside – an empty one has a hole
     for it. A block dragged out of it leaves it; the head carries the
     whole loop. No Aftur inside an Aftur: one let go inside goes right
     after it. It takes one place of the brain's memory, and the blocks
     inside one each, however many times it does them.
   - his row along the bottom: as many places as his robot's brain
     remembers (memory, src/logic/program.js MEMORY), the empty ones
     shown faintly so he sees room left. A full row takes no more blocks
     (it shakes, and onFull lets Hannes say why). A saved row longer
     than the memory is kept whole: the blocks past it wait, dimmed,
     behind a line, and don't run.
     The row is longer than the screen: a sideways slide on it scrolls
     it (and flicks on); a block is picked up by pulling it up. A held
     block near either end of the row scrolls it. Over the row a slim
     map of the whole program – a mini tile per place, the part on the
     screen outlined, the running block lit – scrolls the row to where
     it is tapped or dragged. While a program runs the row follows the
     running block (the middle of the row).
     A tap on a block opens its chooser above it: how many squares,
     seconds or times (big numbers with dots), what to say (ready
     words and emoji – no typing), where the arm goes (up, forward,
     down), what the claw does (open, close) or the pen (down, up) – and the bin. A block dragged along
     the row moves; dragged up out of the row it goes in the bin.
     ▶ with a row longer than the memory: the red line pulses (pulse).
   - Hreinsa (a broom, over the flag): the whole row is swept away at
     once – and the broom turns into ↶, which brings it all back, until
     he lays the next block (the row he swept is kept in the shelf's bin
     too, if it is on no card: onClear).
   - ▶ at the start of the row runs it (■ stops it); the block that
     runs lights gold (inside an Aftur, its head's dots count the
     rounds). While it runs the blocks rest.
   - the step button beside ▶ (two footprints; only once chapter 2 is
     won, stepper): one block per tap – the block lights and runs, then
     the robot waits and the next block glows; ▶ runs the rest. While a
     block moves the step button rests; while ▶ runs a tap waits after
     the block running now. While it waits his row is awake: a change
     ends the stepped run (onChange).
   - 🚩 the guess, at the row's other end: a tap, then a tap on a square
     of the grid – or drag the flag onto a square.
   - by the gear: the way back to the workshop, Forritin mín (his shelf
     of programs, src/ui/shelf.js) and the robot home to the start
     square (a little robot on the start square: its own button).
   - a speech bubble over the robot while a say block runs.
   The arm, claw and pen blocks show in the box only while offered(kind)
   says so (a robot with that part: src/scenes/labrun.js).
   During a lesson the gate (src/learn/allow.js) says what is awake: the
   box shows only the step's blocks, the row changes only while it shows
   any, and the buttons sleep unless the step names them (data-allow,
   src/ui/asleep.js).
   Dragged things float above the finger (the hand covers what is
   under it). Works with fingers and the mouse (pointer events).
   --------------------------------------------------------------- */
import { T } from '../text/is.js';
import { iconSvg } from './icons.js';
import { allow } from '../learn/allow.js';
import { lull } from './asleep.js';
import { blockFace, numberOf, dots, cellHtml, showRounds, createBubble, ARM_ICON, CLAW_ICON, PEN_ICON } from './blocks.js';
import {
  PALETTE, MOST_SQUARES, MOST_SECONDS, TIMES, SAY, EMOJI, ARMS, kindOf, waitBlock, insert, move, remove, change, sizeOf, cellsOf, placeBefore, placeKey,
  blockAt, sameProgram,
} from '../logic/program.js';

const MOVED = 12;                                        // px a finger moves before a press becomes a drag
const LIFT = 70;                                         // px a dragged block floats above the finger
const OUT = 90;                                          // px above the row: a block dragged this far out goes in the bin
const EDGE = 70;                                         // px from either end of the row: a block held there scrolls it
const SLOW = 0.996;                                      // a flick of the row slows down by this much every millisecond
const SWEEP = { ms: 360, each: 30 };                     // Hreinsa: how long a block takes to fly off, and how much later the next one starts

/** A place from a cell's data-at ('3', or '3.1' inside a repeat: src/logic/program.js placeKey). @returns {number | [number, number]} */
const placeOf = key => (key.includes('.') ? /** @type {[number, number]} */ (key.split('.').map(Number)) : Number(key));

/**
 * Build the lab's blocks (hidden until the lab shows). program = his saved program; memory = how many blocks his robot's
 * brain runs (the row's places); calm() = true for calm motion (Hreinsa's sweep is then just gone); onChange(blocks) is
 * called after every edit; onFull() when he tries to add a block to a full row; onClear(blocks) when Hreinsa sweeps his
 * row away (those blocks), onUndo(blocks) when ↶ brought it back; onRun(), onStop(), onHome(), onBack(), onTheatre(), onShelf() by
 * their buttons; onGuess(on) by a tap on the flag (start or stop choosing a square); onHover(x, y) while he drags the
 * flag (screen point; null, null when it is off the screen), onDrop(x, y) when he lets it go; onPick(kind) when he chose something in
 * a block's chooser (kind: the block's palette key); onStep() by the step button;
 * offered(kind) = true when the box may show block `kind` at all (the arm, claw and pen blocks: only for a robot with that part).
 * Returns { show(on), stepper(on), running(mode), mark(square), guessing(on), load(blocks), block(at, next, round), pulse(), say(line),
 * placeBubble(point), remove() }.
 */
export function createLabUI({ program, memory, calm, offered, onChange, onFull, onClear, onUndo, onPick, onRun, onStep, onStop, onHome, onBack, onTheatre, onShelf, onGuess, onHover, onDrop }) {
  const root = document.createElement('div');
  root.id = 'lab';
  root.dataset.run = 'idle';
  root.innerHTML = `
<div id="labBox" role="group" aria-label="${T.lab.box}">${PALETTE.map(({ key, make }) =>
    `<button class="lb-block" data-kind="${key}" data-from="box" aria-label="${T.lab.blocks[key]}">${blockFace(make(), true)}</button>`).join('')}</div>
<div class="lb-bar">
  <button id="labRun" data-allow="run" aria-label="${T.lab.run}">${iconSvg('play')}</button>
  <button id="labStep" data-allow="step" aria-label="${T.lab.step}" hidden>${iconSvg('step')}</button>
  <div class="lb-prog">
    <div id="labMap" aria-label="${T.lab.map}"><span class="lb-minis"></span><b class="lb-view"></b></div>
    <div id="labRow" role="list" aria-label="${T.lab.row}"></div>
  </div>
  <button id="labFlag" data-allow="flag" aria-label="${T.lab.flag}" aria-pressed="false">${iconSvg('flag')}</button>
</div>
<button id="labClear" data-allow="clear" aria-label="${T.lab.clear}">${iconSvg('sweep')}</button>
<div class="lb-corner">
  <button id="labBack" class="word" data-allow="back">${iconSvg('shop')}<span>${T.drive.back}</span></button>
  <button id="labShelf" class="word" data-allow="shelf">${iconSvg('programs')}<span>${T.lab.programs}</span></button>
  <button id="labHome" data-allow="home" aria-label="${T.lab.home}">${iconSvg('startSquare')}</button>
  <button id="labTheatre" data-allow="theatre" aria-label="${T.theatre.open}">${iconSvg('theatre')}</button>
</div>
<div id="labChooser" hidden></div>`;
  document.getElementById('stage').after(root);

  const row = root.querySelector('#labRow'), runButton = root.querySelector('#labRun'), stepButton = /** @type {HTMLButtonElement} */ (root.querySelector('#labStep'));
  const flag = root.querySelector('#labFlag');
  const map = root.querySelector('#labMap'), minis = map.querySelector('.lb-minis'), seen = /** @type {HTMLElement} */ (map.querySelector('.lb-view'));
  const chooser = root.querySelector('#labChooser'), clear = /** @type {HTMLButtonElement} */ (root.querySelector('#labClear'));
  const bubble = createBubble(root);
  let blocks = program, busy = false, lit = -1, cue = -1, flick = 0;
  /** @type {number | [number, number] | null} */
  let open = null;                                       // the place of the block whose chooser is open
  /** @type {ReturnType<typeof cellsOf>} */
  let cells = [];                                        // the row's cells as drawn (src/logic/program.js cellsOf)
  /** @type {'idle' | 'run' | 'step' | 'wait'} */
  let mode = 'idle';                                     // no program runs, ▶ runs it, one block runs (step button), it waits for the next tap
  let fresh = true;                                      // nothing of this run lit yet (the row jumps to its first block, then glides)
  /** @type {Block[] | null} */
  let swept = null;                                      // the row Hreinsa swept away, while ↶ can still bring it back

  /**
   * Draw his row: a cell for every block in order (an Aftur round the blocks it holds) and the empty places after them,
   * up to the brain's memory (blocks past it dimmed, a red line after the last one that runs), and the map over it.
   * gap = a cell held open where a dragged block would go, before cell `gap` of the row as drawn (−1: none); lifted =
   * the place of the block being dragged out of the row (not drawn – nor, for an Aftur, the blocks inside it).
   * @param {number} [gap]
   * @param {number | [number, number] | null} [lifted]
   */
  function draw(gap = -1, lifted = null) {
    const shown = lifted === null ? blocks : remove(blocks, lifted), held = lifted === null ? 1 : sizeOf([blockAt(blocks, lifted)]);
    cells = cellsOf(shown);
    const long = sizeOf(blocks) > memory, html = cells.map(cell => cellHtml(cell, { memory, long }));
    if (gap >= 0) html.splice(gap, 0, `<span class="lb-slot lb-gap${inside(gap, lifted) ? ' lb-in' : ''}"></span>`);
    for (let free = memory - sizeOf(shown) - (gap >= 0 ? held : 0); free > 0; free--) html.push('<span class="lb-slot"></span>');
    row.innerHTML = html.join('');
    minis.innerHTML = [...row.children].map(c => {
      const { kind = c.classList.contains('lb-loopEnd') ? 'repeat' : 'slot' } = /** @type {HTMLElement} */ (c).dataset;
      return `<i data-kind="${kind}"${c.classList.contains('lb-over') ? ' data-over' : ''}${c.classList.contains('lb-end') ? ' data-end' : ''}></i>`;
    }).join('');
    lit = cue = -1;
    view();
    clear.disabled = !blocks.length && !swept;
  }

  /** True when a block let go before drawn cell `gap` goes inside an Aftur (not an Aftur itself: it goes after). */
  function inside(gap, lifted) {
    const kind = cells[gap]?.kind, moving = lifted === null ? press?.el.dataset.kind : kindOf(blockAt(blocks, lifted));
    return (kind === 'in' || kind === 'hole' || kind === 'end') && moving !== 'repeat';
  }

  /** The drawn cell (its place in the row's children, the map's tiles) of the block at place `at` (−1: none). */
  const cellOf = at => (at === -1 ? -1 : cells.findIndex(c => c.kind !== 'end' && c.kind !== 'hole' && placeKey(c.at) === placeKey(at)));

  /** The map's outline over the part of the row on the screen (the map hides while the whole row fits). */
  function view() {
    const whole = row.scrollWidth;
    map.classList.toggle('lb-fits', whole <= row.clientWidth + 1);
    seen.style.left = `${(row.scrollLeft / whole) * 100}%`;
    seen.style.width = `${(row.clientWidth / whole) * 100}%`;
  }
  row.addEventListener('scroll', view, { passive: true });
  addEventListener('resize', view);
  draw();

  /**
   * The lesson gate changed (or the blocks were just made): the box shows the blocks it allows (a block not offered for
   * this robot is not there at all), the buttons it names.
   */
  function gate() {
    for (const tile of /** @type {NodeListOf<HTMLElement>} */ (root.querySelectorAll('#labBox [data-kind]'))) {
      tile.hidden = !offered(tile.dataset.kind);
      tile.classList.toggle('asleep', !allow.block(tile.dataset.kind));
    }
    if (!allow.edits) closeChooser();
    lull(root);
  }
  const ungate = allow.onChange(gate);
  gate();

  /** Scroll the row so place `cell` (a child of the row) is in its middle (as far as the row goes); smooth = glide there. */
  function centre(cell, smooth = true) {
    const el = /** @type {HTMLElement} */ (cell);
    if (el) row.scrollTo({ left: el.offsetLeft + el.offsetWidth / 2 - row.clientWidth / 2, behavior: smooth ? 'smooth' : 'auto' });
  }

  /** Scroll the row to the place under screen x on the map (the outline's middle there); smooth = glide there. */
  function jump(x, smooth) {
    const box = map.getBoundingClientRect();
    row.scrollTo({ left: ((x - box.left) / box.width) * row.scrollWidth - row.clientWidth / 2, behavior: smooth ? 'smooth' : 'auto' });
  }

  /** A flick: the row slides on at `speed` (px per ms, + = towards the end) and slows down. */
  function slide(speed) {
    cancelAnimationFrame(flick);
    let then = performance.now(), v = speed;
    /** One frame of the slide. */
    const on = now => {
      row.scrollLeft += v * (now - then);
      v *= SLOW ** (now - then);
      then = now;
      if (Math.abs(v) > 0.03) flick = requestAnimationFrame(on);
    };
    flick = requestAnimationFrame(on);
  }

  /** His program is now `next`: draw it and tell the game (which saves it). After any edit ↶ is the broom again. */
  function edit(next) {
    if (next === blocks) return;
    blocks = next;
    unsweep();
    draw();
    onChange(blocks);
  }

  /** ↶ can no longer bring a swept row back: the button is Hreinsa's broom again. */
  function unsweep() {
    swept = null;
    clear.innerHTML = iconSvg('sweep');
    clear.setAttribute('aria-label', T.lab.clear);
    clear.classList.remove('lb-undo');
  }

  /** Every block of the row pops in (a row that came back, or a program from his shelf). */
  function popIn() {
    for (const el of row.querySelectorAll('.lb-block')) el.classList.add('lb-new');
  }

  /**
   * Hreinsa: the whole row is swept away – the blocks fly off one after another (calm motion: at once) – and the broom
   * becomes ↶. ↶ (before he lays a new block) brings the row back.
   */
  function sweep() {
    closeChooser();
    if (swept) {
      const back = swept;
      edit(back);
      popIn();
      centre(row.children[0], false);
      onUndo(back);
      return;
    }
    if (!blocks.length) return;
    const gone = blocks, cells = [...row.querySelectorAll('.lb-block')];
    root.classList.add('sweeping');                      // (meanwhile the buttons rest: lab.css)
    onClear(gone);
    const flights = calm() ? [] : cells.map((el, i) => el.animate(
      [{ transform: 'none', opacity: 1 }, { transform: `translate(${140 + (i % 3) * 30}px, -${120 + (i % 4) * 25}px) rotate(${i % 2 ? 40 : -30}deg) scale(.3)`, opacity: 0 }],
      { duration: SWEEP.ms, delay: Math.min(i, 12) * SWEEP.each, easing: 'cubic-bezier(.5, 0, .9, .5)', fill: 'forwards' }).finished);
    Promise.all(flights).catch(() => {}).then(() => {
      root.classList.remove('sweeping');
      edit([]);
      swept = gone;
      clear.innerHTML = iconSvg('undo');
      clear.setAttribute('aria-label', T.undo);
      clear.classList.add('lb-undo');
      clear.disabled = false;
    });
  }

  /** The row is full: it shakes, and the game says why. */
  function full() {
    row.classList.remove('lb-full');
    void row.offsetWidth;                                // (so the shake plays again)
    row.classList.add('lb-full');
    onFull();
  }

  /**
   * The cell of his row as drawn (without the lifted block) a block let go at screen point (x, y) goes before: how many
   * cells' middles lie left of x – where they stand without the open gap, so the gap doesn't move the answer (no
   * flicker) – or −1 when y is not near the row.
   */
  function placeAt(x, y) {
    const box = row.getBoundingClientRect();
    if (y < box.top - OUT || y > box.bottom + 40) return -1;
    let g = 0, shift = 0;
    for (const el of row.children) {
      const r = el.getBoundingClientRect();
      if (el.classList.contains('lb-gap')) { shift = r.width + parseFloat(getComputedStyle(row).columnGap); continue; }
      if (el.classList.contains('lb-slot') || r.left - shift + r.width / 2 >= x) break;
      g++;
    }
    return g;
  }

  /** Close the chooser. */
  function closeChooser() { chooser.hidden = true; open = null; }

  /** Open the chooser over the block at place `at` of his row: its numbers or its lines, and the bin. */
  function openChooser(at) {
    const b = blockAt(blocks, at), kind = kindOf(b);
    /** The chooser's numbers from … most, with dots (`field`: what a tap sets), the block's own pressed. */
    const numbers = (field, most, from = 1) => Array.from({ length: most - from + 1 }, (_, k) => k + from)
      .map(n => `<button data-${field}="${n}" aria-pressed="${numberOf(b) === n}"><b>${n}</b>${dots(n)}</button>`);
    const choices = kind === 'forward' ? numbers('squares', MOST_SQUARES)
      : kind === 'wait' ? numbers('seconds', MOST_SECONDS)
        : kind === 'repeat' ? numbers('times', TIMES.most, TIMES.fewest)
          : kind === 'say' ? SAY.map(line => `<button data-line="${line}" aria-pressed="${b.line === line}"><span class="lb-emoji">${EMOJI[line]}</span><span>${T.lab.say[line]}</span></button>`)
            : kind === 'arm' ? ARMS.map(to => `<button data-to="${to}" aria-pressed="${b.to === to}" aria-label="${T.lab.arms[to]}">${iconSvg(ARM_ICON[to])}</button>`)
              : kind === 'claw' ? [true, false].map(o => `<button data-open="${o}" aria-pressed="${b.open === o}" aria-label="${T.lab.claws[o ? 'open' : 'close']}">${iconSvg(CLAW_ICON[String(o)])}</button>`)
                : kind === 'pen' ? [true, false].map(d => `<button data-down="${d}" aria-pressed="${b.down === d}" aria-label="${T.lab.pens[d ? 'down' : 'up']}">${iconSvg(PEN_ICON[String(d)])}</button>`)
                  : [];
    chooser.innerHTML = `${choices.join('')}<button class="lb-bin" data-bin aria-label="${T.lab.bin}">${iconSvg('trash')}</button>`;
    chooser.dataset.kind = kind;
    chooser.hidden = false;
    open = at;
    const cell = row.children[cellOf(at)].getBoundingClientRect(), w = chooser.offsetWidth, h = chooser.offsetHeight;   // (its size as laid out: it pops in)
    chooser.style.left = `${Math.round(Math.max(8, Math.min(innerWidth - w - 8, cell.left + cell.width / 2 - w / 2)))}px`;
    chooser.style.top = `${Math.round(Math.max(8, cell.top - h - 16))}px`;
  }
  chooser.addEventListener('click', e => {
    const b = /** @type {HTMLElement} */ (e.target).closest('button');
    if (!b || open === null) return;
    if (b.dataset.bin !== undefined) edit(remove(blocks, open));
    else if (b.dataset.squares) edit(change(blocks, open, { squares: Number(b.dataset.squares) }));
    else if (b.dataset.seconds) edit(change(blocks, open, waitBlock(Number(b.dataset.seconds))));
    else if (b.dataset.times) edit(change(blocks, open, { times: Number(b.dataset.times) }));
    else if (b.dataset.line) edit(change(blocks, open, { line: b.dataset.line }));
    else if (b.dataset.to) edit(change(blocks, open, { to: b.dataset.to }));
    else if (b.dataset.open) edit(change(blocks, open, { open: b.dataset.open === 'true' }));
    else if (b.dataset.down) edit(change(blocks, open, { down: b.dataset.down === 'true' }));
    if (b.dataset.bin === undefined) onPick(kindOf(blockAt(blocks, open)));
    closeChooser();
  });

  // fingers on the blocks, the row and the map. A press on a block (the box's or the row's) becomes a drag once the
  // finger moves – a row block only when pulled up: sideways it slides the row. A press on the map scrolls the row
  // there. The finger is followed on the whole page (a row block lifted out of the row is no longer there to follow it)
  /** @type {{ el: HTMLElement, from: string, at: number | [number, number] | null, x: number, y: number, fx: number, fy: number, id: number, ghost: HTMLElement | null, gap: number, pan: { left: number, x: number, t: number, v: number } | null, edge: number } | null} */
  let press = null;
  root.addEventListener('pointerdown', e => {
    const el = /** @type {HTMLElement} */ (/** @type {HTMLElement} */ (e.target).closest('[data-from], #labFlag, #labMap, #labRow'));
    if (!el || press) return;
    // (a row block in a lesson step that leaves the row as it is only slides the row; a sleeping box block does nothing)
    const from = el.id === 'labFlag' ? 'flag' : el.id === 'labMap' ? 'map' : el.id === 'labRow' || (el.dataset.from === 'row' && !allow.edits) ? 'pan' : el.dataset.from;
    if (busy && from !== 'map' && from !== 'pan') return;    // (while it runs he may only look along the row)
    if (from === 'box' && !allow.block(el.dataset.kind)) return;
    e.preventDefault();
    cancelAnimationFrame(flick);
    press = { el, from, at: from === 'row' ? placeOf(el.dataset.at) : null, x: e.clientX, y: e.clientY, fx: e.clientX, fy: e.clientY, id: e.pointerId, ghost: null, gap: -2, pan: null, edge: 0 };
    if (from === 'map') jump(e.clientX, true);
  });

  /** The finger moves: the map scrolls the row, a slide pans it; past MOVED a press becomes a drag or a slide. */
  const moving = e => {
    if (!press || e.pointerId !== press.id) return;
    press.fx = e.clientX;
    press.fy = e.clientY;
    if (press.from === 'map') { jump(e.clientX, false); return; }
    if (!press.ghost && !press.pan) {
      const dx = e.clientX - press.x, dy = e.clientY - press.y;
      if (Math.hypot(dx, dy) < MOVED) return;
      if (press.from === 'pan' || (press.from === 'row' && Math.abs(dx) > Math.abs(dy))) {
        closeChooser();
        press.pan = { left: row.scrollLeft, x: e.clientX, t: e.timeStamp, v: 0 };
      } else lift(press);
    }
    if (press.pan) { pan(press.pan, e); return; }
    press.ghost.style.transform = `translate(${Math.round(e.clientX)}px, ${Math.round(e.clientY - LIFT)}px)`;
    if (press.from === 'flag') { onHover(e.clientX, e.clientY - LIFT); return; }
    regap();
  };

  /** The finger slides the row (scroll, the finger's speed for the flick when it lets go). */
  function pan(p, e) {
    const was = row.scrollLeft;
    row.scrollLeft = p.left - (e.clientX - p.x);
    const dt = Math.max(1, e.timeStamp - p.t);
    p.v = 0.6 * p.v + 0.4 * ((row.scrollLeft - was) / dt);
    p.t = e.timeStamp;
  }

  /** A held block: open the place it would go (none for a new block on a full row); off the row, a row block turns red (the bin). */
  function regap() {
    const lifted = press.from === 'row' ? press.at : null, near = placeAt(press.fx, press.fy);
    const at = press.from === 'box' && sizeOf(blocks) >= memory ? -1 : near;
    press.ghost.classList.toggle('lb-out', press.from === 'row' && near < 0);
    if (at !== press.gap) { press.gap = at; draw(at, lifted); }
  }

  /** While a block is held near either end of the row, the row scrolls that way (faster nearer the end); every frame. */
  function edgeScroll() {
    if (!press?.ghost) return;
    const box = row.getBoundingClientRect(), x = press.fx, y = press.fy;
    if (y > box.top - OUT && y < box.bottom + 40) {
      const push = x < box.left + EDGE ? x - box.left - EDGE : x > box.right - EDGE ? x - box.right + EDGE : 0;
      if (push) {
        row.scrollLeft += push * 0.2;
        regap();
      }
    }
    press.edge = requestAnimationFrame(edgeScroll);
  }

  /** The finger is lifted (or taken by the system: cancel): a tap does its tap, a drag drops, a slide flicks on. */
  const release = (e, cancel) => {
    if (!press || e.pointerId !== press.id) return;
    const p = press;
    press = null;
    cancelAnimationFrame(p.edge);
    if (p.from === 'map') return;
    if (p.pan) { if (!cancel) slide(p.pan.v); return; }
    if (!p.ghost) { if (!cancel && !busy) tap(p); return; }
    p.ghost.remove();
    if (p.from === 'flag') {
      onHover(null, null);
      if (!cancel) onDrop(e.clientX, e.clientY - LIFT);
      return;
    }
    const g = cancel ? -1 : placeAt(e.clientX, e.clientY);    // (the cells as drawn now: without the lifted block)
    if (p.from === 'box') {
      if (g >= 0 && sizeOf(blocks) >= memory) { draw(); full(); }
      else if (g >= 0) edit(insert(blocks, placeBefore(cells, g, blocks), make(p.el.dataset.kind), memory));
      else draw();
    } else if (g >= 0) {
      const rest = remove(blocks, p.at), next = move(blocks, p.at, placeBefore(cells, g, rest));
      if (sameProgram(next, blocks)) draw(); else edit(next);
    } else edit(remove(blocks, p.at));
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
    p.ghost.classList.remove('lb-over', 'lb-end', 'lb-in', 'lb-lit', 'lb-next');
    p.ghost.removeAttribute('id');
    root.append(p.ghost);
    if (p.from === 'row') draw(-1, p.at);
    if (p.from === 'row' && p.el.dataset.kind === 'repeat') p.ghost.classList.add('lb-carry');   // (it carries the blocks inside it)
    if (p.from !== 'flag') p.edge = requestAnimationFrame(edgeScroll);
  }

  /** A new block of palette key `kind`. */
  const make = kind => PALETTE.find(k => k.key === kind).make();

  /**
   * A tap: a box block goes to the end of his row – into the Aftur when the row ends with one (not another Aftur: no
   * repeat in a repeat) – a row block opens its chooser (again: closes it), the flag starts the guess.
   */
  function tap(p) {
    if (p.from === 'flag') { onGuess(flag.getAttribute('aria-pressed') !== 'true'); return; }
    if (p.from === 'row') { if (open !== null && placeKey(open) === placeKey(p.at)) closeChooser(); else openChooser(p.at); return; }
    if (p.from !== 'box') return;
    closeChooser();
    if (sizeOf(blocks) >= memory) { full(); return; }
    const kind = p.el.dataset.kind, last = blocks.length - 1;
    /** @type {number | [number, number]} */
    const at = blocks[last]?.b === 'repeat' && kind !== 'repeat' ? [last, blocks[last].body.length] : blocks.length;
    edit(insert(blocks, at, make(kind), memory));
    const added = row.children[cellOf(at)];
    added?.classList.add('lb-new');
    centre(added);
  }

  runButton.addEventListener('click', () => (mode === 'run' ? onStop() : onRun()));
  stepButton.addEventListener('click', onStep);
  root.querySelector('#labHome').addEventListener('click', onHome);
  root.querySelector('#labBack').addEventListener('click', onBack);
  root.querySelector('#labTheatre').addEventListener('click', onTheatre);
  root.querySelector('#labShelf').addEventListener('click', () => { closeChooser(); onShelf(); });
  clear.addEventListener('click', () => { if (!busy) sweep(); });
  /** A finger anywhere else closes the chooser. */
  const elsewhere = e => { if (open !== null && !e.target.closest?.('#labChooser, #labRow')) closeChooser(); };
  addEventListener('pointerdown', elsewhere);

  /** Move mark `name` (a class) from block `from` of his row (and its mini tile on the map) to block `to` (−1: none). */
  function mark(name, from, to) {
    row.children[from]?.classList.remove(name);
    minis.children[from]?.classList.remove(name);
    row.children[to]?.classList.add(name);
    minis.children[to]?.classList.add(name);
  }

  /**
   * Light the block at place `at` of his row (and its mini tile on the map) as the one running now, and the block at
   * place `next` as the one the next step runs while it waits (−1: none); inside an Aftur its head's dots show the
   * round it is on (`round`). The row glides so the lit one is in the middle (a run's first one: it jumps there). A say
   * block's bubble goes when another block runs, or it waits.
   * @param {number | [number, number]} at
   * @param {number | [number, number]} [next]
   * @param {number} [round]
   */
  function light(at, next = -1, round = 0) {
    const i = cellOf(at), k = cellOf(next), loop = [at, next].find(Array.isArray)?.[0] ?? -1;
    showRounds(row, loop, round);
    if (i === lit && k === cue) return;
    mark('lb-lit', lit, i);
    mark('lb-next', cue, k);
    lit = i;
    cue = k;
    const focus = i >= 0 ? i : k;
    if (focus >= 0) { centre(row.children[focus], !fresh); fresh = false; }
    if (bubble.speaking && cells[i]?.block?.b !== 'say') bubble.hide();
  }

  return {
    /** Show or hide the blocks. */
    show(on) {
      root.classList.toggle('on', on);
      if (on) view();
      else closeChooser();
    },

    /** The step button shows (on: chapter 2 is won) or not. */
    stepper(on) { stepButton.hidden = !on; },

    /**
     * What runs now (`next`): nothing ('idle'), his program by ▶ ('run': ▶ becomes ■), one block by the step button
     * ('step') or nothing while it waits for the next tap ('wait': ▶ runs the rest). While a block moves the blocks rest;
     * when it is over the lit blocks go.
     * @param {'idle' | 'run' | 'step' | 'wait'} next
     */
    running(next) {
      if (next === mode) return;
      mode = next;
      busy = next === 'run' || next === 'step';
      root.classList.toggle('busy', busy);
      root.dataset.run = next;
      const stopping = next === 'run';
      runButton.innerHTML = iconSvg(stopping ? 'stop' : 'play');
      runButton.setAttribute('aria-label', stopping ? T.lab.stop : T.lab.run);
      if (busy) closeChooser();
      if (next === 'idle') { light(-1); fresh = true; }
    },

    /** Note the square the robot stands on ({ c, r }) when a run ends or it went home – as data on the page, for the browser tests. */
    mark({ c, r }) { root.dataset.square = `${c},${r}`; },

    /** He is choosing a square for the flag (on) or not: the flag button glows. */
    guessing(on) { flag.setAttribute('aria-pressed', String(on)); },

    /** His row is now `next` (a program from his shelf): it pops in from its beginning, and the game is told (it saves it). */
    load(next) {
      closeChooser();
      edit(next);
      popIn();
      centre(row.children[0], false);
    },

    block: light,

    /** ▶ with a row longer than the brain's memory: the red line after the last block that runs pulses once (its mini tile too). */
    pulse() {
      for (const el of root.querySelectorAll('#labRow .lb-end, #labMap i[data-end]')) {
        el.classList.remove('lb-pulse');
        void (/** @type {HTMLElement} */ (el).offsetWidth);   // (so the pulse plays again)
        el.classList.add('lb-pulse');
      }
    },

    /** Show a speech bubble with ready line `line` over the robot (placeBubble moves it). */
    say: bubble.say,

    /** Put the speech bubble's tip at screen point { x, y } (or hide it: null) – only while it shows. */
    placeBubble: bubble.place,

    /** Take the blocks off the page (the session is ending). */
    remove() {
      cancelAnimationFrame(flick);
      if (press) cancelAnimationFrame(press.edge);
      removeEventListener('pointerdown', elsewhere);
      removeEventListener('pointermove', moving);
      removeEventListener('pointerup', up);
      removeEventListener('pointercancel', cancel);
      removeEventListener('resize', view);
      ungate();
      root.remove();
    },
  };
}
