// @ts-check
/* ---------------------------------------------------------------
   The paint screen. A "Mála" button in the shop opens a panel with
   three pages: Litur (the gem coat – or a bare metal), Málmur (the
   metal of joints and trim) and Rendur (stripe pattern and colour) –
   and a fourth, Ljós (the colour of the robot's own lights), once a
   gift has brought colours for it. Paints that arrive as gifts
   (src/rewards/gifts.js) are locked until their gift is opened, and
   the letter hunt's own paint (src/rewards/egg.js) until he has found
   every letter – then it wears a small star.
   - A tap on a colour paints at once: the whole robot ("Allt"), or
     the part he tapped on the robot (glowing brackets mark it) and
     its twin on the other side.
   - A colour can also be dragged onto a part: it floats above the
     finger and paints the part it is dropped on.
   - Every paint is a change on the workbench (src/workshop/bench.js):
     saved straight away (the robot in the save keeps everything else
     as it was), undoable, the robot on the pad rebuilt with the new
     paint – and sparkles pop on the painted parts.
   The panel is DOM + CSS (styles in paint.css); the jewel buttons are
   CSS gradients tinted with each colour, so they cost nothing to draw.
   --------------------------------------------------------------- */
import { Box3, Vector3 } from 'three/webgpu';
import { T } from '../text/is.js';
import { ICONS as SHARED } from './icons.js';
import { GEMS, METALS, GLOWS, CHAPTER_PAINT } from '../gfx/paint.js';
import { STRIPES } from '../parts/robot.js';
import { play } from '../core/sound.js';
import { isLocked } from '../rewards/gifts.js';
import { eggLocks, EGG_PAINT } from '../rewards/egg.js';
import { won } from '../learn/course.js';
import { paintTargets, withPaint } from '../workshop/repaint.js';
import { partAt, partBox, createMarker } from '../workshop/select.js';

const TABS = ['main', 'metal', 'stripe', 'glow'];  // the panel's pages; "glow" (the robot's lights) shows once a gift brought a colour for it
const TAP_PX = 12, TAP_MS = 500;                   // a finger that moves less and lifts sooner than this tapped
const FLOAT = 64;                                  // a dragged colour floats this far above the finger (pixels)
// where sparkles pop on a painted part, as fractions of its box (x, y, z)
const SPOTS = [[0.5, 0.95, 0.5], [0.1, 0.6, 0.9], [0.9, 0.35, 0.85], [0.15, 0.2, 0.1], [0.85, 0.9, 0.15]];

/** An icon drawing on a 48 × 48 grid (lines take the text colour; class "f" fills a shape with it). */
const icon = shapes => `<svg class="p-ico" viewBox="0 0 48 48" aria-hidden="true">${shapes}</svg>`;

// the paint screen's icons: the shared drawings (src/ui/icons.js) in this screen's own size and style
const ICONS = Object.fromEntries(['brush', 'done', 'robot', 'main', 'metal', 'stripe', 'glow', 'lock'].map(name => [name, icon(SHARED[name])]));

const TILE = '<rect x="6" y="6" width="36" height="36" rx="8"/>';
// the little pictures on the stripe pattern buttons: a part seen from above with its stripes ('' = no stripes)
const PATTERN_ICONS = {
  '': icon(TILE),
  racing: icon(`<rect class="s" x="18.5" y="7" width="11" height="34"/>${TILE}`),
  twin: icon(`<rect class="s" x="14" y="7" width="6.5" height="34"/><rect class="s" x="27.5" y="7" width="6.5" height="34"/>${TILE}`),
  pin: icon(`<rect class="s" x="12.5" y="7" width="3" height="34"/><rect class="s" x="32.5" y="7" width="3" height="34"/>${TILE}`),
  bands: icon(`<rect class="s" x="7" y="11.5" width="34" height="5"/><rect class="s" x="7" y="21.5" width="34" height="5"/><rect class="s" x="7" y="31.5" width="34" height="5"/>${TILE}`),
  chevron: icon(`<path class="sl" d="M8 20l16-9 16 9M8 30l16-9 16 9M8 40l16-9 16 9"/>${TILE}`),
  checker: icon(`<path class="s" d="M6 6h12v12H6ZM30 6h12v12H30ZM18 18h12v12H18ZM6 30h12v12H6ZM30 30h12v12H30Z"/>${TILE}`),
  zigzag: icon(`<path class="sl" d="M24 7l-9 8.5 18 8.5-18 8.5 9 8.5"/>${TILE}`),
};

// the palette of each kind of paint: its colours as numbers, and their Icelandic names
const PALETTE = {
  gem: { hex: key => GEMS[key], names: T.gems },
  metal: { hex: key => METALS[key][0], names: T.metals },
  glow: { hex: key => GLOWS[key], names: T.glows },
};

/** A palette colour as CSS text ('#11a66a'); kind = 'gem', 'metal' or 'glow'. */
const css = (kind, key) => '#' + PALETTE[kind].hex(key).toString(16).padStart(6, '0');

/**
 * A round colour button: kind 'gem', 'metal' or 'glow', for the paint slot 'main', 'metal', 'stripe' or 'glow'.
 * A locked one (a gift he hasn't opened yet) shows a lock and can't be tapped; the letter hunt's paint wears a star.
 */
const swatch = (kind, slot, key, locked = false) => (locked
  ? `<button class="p-sw p-${kind} locked" data-kind="${kind}" data-key="${key}" aria-label="${PALETTE[kind].names[key]} – ${T.locked}" disabled>${ICONS.lock}</button>`
  : `<button class="p-sw p-${kind}" data-kind="${kind}" data-slot="${slot}" data-key="${key}" aria-label="${PALETTE[kind].names[key]}">${key === EGG_PAINT ? '<i class="p-mark"></i>' : ''}</button>`);

/** A stripe pattern button ('' = no stripes). A locked one shows a lock and can't be tapped. */
const patternButton = (pattern, locked = false) => (locked
  ? `<button class="p-pat locked" aria-label="${T.stripes[pattern]} – ${T.locked}" disabled>${PATTERN_ICONS[pattern]}${ICONS.lock}</button>`
  : `<button class="p-pat" data-pattern="${pattern}" aria-label="${T.stripes[pattern || 'none']}">${PATTERN_ICONS[pattern]}</button>`);

/** How to find the button of a paint in the panel: the page it is on and a CSS selector. slot = 'gem', 'metal', 'stripe' or 'glow' (as in gifts). */
const buttonOf = (slot, key) => ({
  gem: { tab: 'main', selector: `[data-slot="main"][data-key="${key}"]` },
  metal: { tab: 'metal', selector: `[data-slot="metal"][data-key="${key}"]` },
  stripe: { tab: 'stripe', selector: `[data-pattern="${key}"]` },
  glow: { tab: 'glow', selector: `[data-slot="glow"][data-key="${key}"]` },
})[slot];

/**
 * A picture of one paint for a card (not a button): the same jewel, metal disc, lamp or stripe drawing as in the
 * panel. slot = 'gem', 'metal', 'stripe' or 'glow' (as in gifts).
 */
export function paintChip(slot, key) {
  const chip = document.createElement('span');
  if (slot === 'stripe') {
    chip.className = 'p-chip p-pat';
    chip.innerHTML = PATTERN_ICONS[key];
    chip.style.setProperty('--stripe', css('gem', 'ruby'));
  } else {
    chip.className = `p-chip p-sw p-${slot}`;
    chip.dataset.key = key;
    chip.style.setProperty('--c', css(slot, key));
  }
  return chip;
}

/**
 * Build the paint screen and wire it up. Its button shows only in the shop (CSS: body[data-place=shop]).
 * game: { state }; bench: the workbench (his robot on the pad, src/workshop/bench.js); camera and orbit
 * (src/gfx/camera.js); hannes: the helper; modes: one mode at a time (src/ui/modes.js); calm(): true while motion
 * should be calm (no sparkles then).
 * Returns { unlocked(), show(slot, key) }.
 * @param {{ game: Game, bench: Bench, camera: import('three/webgpu').PerspectiveCamera, orbit: Orbit, hannes: Hannes, modes: Modes, calm: () => boolean }} options
 */
export function createPaint({ game, bench, camera, orbit, hannes, modes, calm }) {
  const bar = Object.assign(document.createElement('div'), { id: 'paintBar' });
  bar.innerHTML = `<button id="paintOpen" data-allow="paint"></button><button id="paintAll" hidden>${ICONS.robot}${T.paintAll}</button><span id="paintPart" role="status" hidden></span>`;
  const panel = Object.assign(document.createElement('section'), { id: 'paint', className: 'panel', hidden: true });
  panel.innerHTML = '<div class="p-tabs"></div><p id="paintName" role="status"></p><div class="p-pages"></div>';
  const sparks = Object.assign(document.createElement('div'), { id: 'paintSparks' });
  sparks.innerHTML = '<i><b></b></i>'.repeat(12);
  document.getElementById('gear').before(bar, panel, sparks);

  const openButton = bar.querySelector('#paintOpen'), all = bar.querySelector('#paintAll'), partName = bar.querySelector('#paintPart');
  const name = panel.querySelector('#paintName');
  let patterns = null;              // the row of stripe pattern buttons (made by fill())
  const canvas = document.querySelector('#stage canvas'), stars = /** @type {HTMLElement[]} */ ([...sparks.children]);
  const marker = createMarker(), box = new Box3(), point = new Vector3();

  let open = false, tab = 'main';
  let chosen = null;                // the number of the part he tapped, or null = the whole robot
  let stripeColour = 'amber';       // the stripe colour he picked last (used when a part has no stripes yet)
  let praised = false;              // Hannes has cheered the first paint
  let press = null;                 // a finger down on a colour: { button, x, y, ghost (once it is being dragged) }
  let touch = null;                 // a finger down on the 3D view: { x, y, time }
  let dragged = false;              // the last finger on the panel dragged a colour (so its tap doesn't count)

  /**
   * True while a gift he hasn't opened yet keeps this paint locked, the letter hunt keeps its own, or chapter 10 its own
   * (until its Lokaverk is done: won 'brush') (slot as in gifts:
   * 'gem', 'metal', 'stripe', 'glow').
   */
  const locked = (slot, key) => isLocked(game.state.gifts.opened, slot, key) || eggLocks(game.state.egg, slot, key)
    || (slot === 'gem' && key === CHAPTER_PAINT && !won(game.state.learning, 'brush'));

  /**
   * Fill the panel's tabs and pages with the paints he has now (again when a gift has brought a new one).
   * Coats and light colours that are still locked are left out; locked metals and stripe patterns show with a lock.
   */
  function fill() {
    const gems = Object.keys(GEMS).filter(k => !locked('gem', k)), metals = Object.keys(METALS);
    const glows = Object.keys(GLOWS).filter(k => !locked('glow', k)), bare = metals.filter(k => !locked('metal', k));
    const pages = {
      main: `<div class="p-grid">${gems.map(k => swatch('gem', 'main', k)).join('')}${bare.map(k => swatch('metal', 'main', k)).join('')}</div>`,
      metal: `<div class="p-grid">${metals.map(k => swatch('metal', 'metal', k, locked('metal', k))).join('')}</div>`,
      stripe: `<div class="p-grid" id="paintPatterns">${['', ...STRIPES].map(p => patternButton(p, locked('stripe', p))).join('')}</div><div class="p-grid">${gems.map(k => swatch('gem', 'stripe', k)).join('')}</div>`,
      glow: `<div class="p-grid">${glows.map(k => swatch('glow', 'glow', k)).join('')}</div>`,
    };
    const tabs = TABS.filter(t => t !== 'glow' || glows.length > 1);
    panel.querySelector('.p-tabs').innerHTML = tabs.map(t => `<button data-tab="${t}">${ICONS[t]}${T.paintTabs[t]}</button>`).join('');
    panel.querySelector('.p-pages').innerHTML = tabs.map(t => `<div class="p-page" data-page="${t}">${pages[t]}</div>`).join('');
    for (const b of panel.querySelectorAll('.p-sw')) b.style.setProperty('--c', css(b.dataset.kind, b.dataset.key));
    patterns = panel.querySelector('#paintPatterns');
    // beside the robot (landscape) the panel gets wider as his collection grows, so no page is ever taller than six rows
    /** How many rows the fullest page needs with this many buttons in a row. */
    const rows = cols => Math.max(Math.ceil((gems.length + bare.length) / cols), Math.ceil((STRIPES.length + 1) / cols) + Math.ceil(gems.length / cols));
    let cols = 4;
    while (rows(cols) > 6 && cols < 7) cols++;
    panel.style.setProperty('--cols', cols);
  }

  /** The numbers of the parts the next paint goes on. */
  const targets = () => paintTargets(bench.robot, chosen);

  /** Of these part numbers, the ones that are really on the pad (the save may hold parts this version can't build). */
  const shown = ns => ns.filter(n => bench.built.parts.some(p => p.n === n));

  /** The paint the panel shows as "now": the chosen part's, or the first part's for the whole robot. */
  const paintNow = () => (bench.built.robot.parts.find(p => p.n === chosen) ?? bench.built.robot.parts[0])?.paint ?? {};

  /** Mark the chosen colours and pattern in gold, show the right page and the names. */
  function refresh() {
    const paint = paintNow(), stripe = paint.stripe?.color ?? stripeColour;
    const now = { main: paint.main, metal: paint.metal, stripe, glow: paint.glow ?? 'cyan' };
    const names = { main: T.gems[paint.main] ?? T.metals[paint.main], metal: T.metals[paint.metal], stripe: T.stripes[paint.stripe?.pattern ?? 'none'], glow: T.glows[now.glow] };
    for (const b of panel.querySelectorAll('[data-slot]')) b.setAttribute('aria-pressed', b.dataset.key === now[b.dataset.slot]);
    for (const b of patterns.children) b.setAttribute('aria-pressed', b.dataset.pattern === (paint.stripe?.pattern ?? ''));
    for (const b of panel.querySelectorAll('[data-tab]')) b.setAttribute('aria-pressed', b.dataset.tab === tab);
    for (const page of panel.querySelectorAll('.p-page')) page.classList.toggle('on', page.dataset.page === tab);
    patterns.style.setProperty('--stripe', css('gem', stripe));
    name.textContent = names[tab] ?? '';
    all.setAttribute('aria-pressed', chosen === null);
    const part = bench.built.parts.find(p => p.n === chosen);
    partName.hidden = !part;
    partName.textContent = part ? T.parts[part.def.id] ?? '' : '';
    partName.dataset.n = chosen ?? '';
  }

  /** The robot on the pad was built again (painted, changed or undone): keep the marker on it, show the paint now. */
  function rebuilt() {
    if (!open) return;
    if (!bench.built.parts.some(p => p.n === chosen)) chosen = null;
    marker.mark(bench.built.group, chosen === null ? [] : shown(targets()));
    refresh();
  }

  /** Choose the part to paint (its number), or the whole robot (null). */
  function choose(n) {
    if (n === chosen) return;
    chosen = n;
    marker.mark(bench.built.group, n === null ? [] : shown(targets()));
    play('beep');
    refresh();
  }

  /** Pop sparkles on the parts with these numbers: where they are on the screen right now. */
  function sparkle(ns) {
    if (calm()) return;
    const parts = shown(ns), each = parts.length > 2 ? 2 : SPOTS.length;
    parts.slice(0, stars.length / each).forEach((n, i) => {
      partBox(bench.built.group, n, box);
      for (let j = 0; j < each; j++) {
        const [fx, fy, fz] = SPOTS[(i + j) % SPOTS.length], star = stars[i * each + j];
        point.set(box.min.x + (box.max.x - box.min.x) * fx, box.min.y + (box.max.y - box.min.y) * fy, box.min.z + (box.max.z - box.min.z) * fz)
          .applyMatrix4(bench.built.group.matrixWorld).project(camera);
        star.style.left = `${((point.x + 1) / 2) * innerWidth}px`;
        star.style.top = `${((1 - point.y) / 2) * innerHeight}px`;
        star.classList.remove('pop'); void star.offsetWidth; star.classList.add('pop');     // start the animation again
      }
    });
  }

  /** The change of paint a button stands for (see withPaint in workshop/repaint.js). */
  function changeOf(button) {
    const { slot, key, pattern } = button.dataset;
    if (pattern !== undefined) return { stripe: pattern ? { pattern, color: paintNow().stripe?.color ?? stripeColour } : null };
    if (slot === 'stripe') return { stripe: { pattern: paintNow().stripe?.pattern ?? 'racing', color: key } };
    return { [slot]: key };
  }

  /** Paint: change the save, show it, sparkle, blip. `button` is the colour or pattern he picked (a light colour is for the whole robot). */
  function paint(button) {
    const change = changeOf(button), ns = button.dataset.slot === 'glow' ? paintTargets(bench.robot, null) : targets();
    if (change.stripe) stripeColour = change.stripe.color;
    bench.change(withPaint(bench.robot, ns, change));
    sparkle(ns);
    play('blip');
    hannes.did('paintTip');
    if (!praised) hannes.say('success', 'paintNice', { icon: 'star' });
    praised = true;
  }

  /** Tell the camera how much of the screen the panel covers, so the robot stands in the middle of the rest. */
  function makeRoom() {
    const r = panel.getBoundingClientRect(), beside = matchMedia('(orientation: landscape)').matches;
    orbit.makeRoom(open && beside ? 1 - r.left / innerWidth : 0, open && !beside ? 1 - r.top / innerHeight : 0);
  }

  /** Open or close the paint panel. */
  function setOpen(on) {
    open = on;
    if (on) modes.opened('paint', () => setOpen(false)); else modes.closed('paint');
    panel.hidden = all.hidden = !on;
    openButton.innerHTML = on ? `${ICONS.done}<span>${T.paintDone}</span>` : `${ICONS.brush}<span>${T.paint}</span>`;
    if (on) rebuilt(); else choose(null);
    makeRoom();
    if (!(on && hannes.tip('tip', 'paintTip', { icon: 'brush' }))) play('beep');
  }

  /** Move the colour he is dragging to float above the finger. */
  function floatGhost(e) {
    press.ghost.style.left = `${e.clientX}px`;
    press.ghost.style.top = `${e.clientY - FLOAT}px`;
  }

  openButton.addEventListener('click', () => setOpen(!open));
  all.addEventListener('click', () => choose(null));
  addEventListener('resize', makeRoom);

  // the panel: a tap on a tab shows its page (from its start: on a phone the pages scroll), a tap on a colour or pattern paints
  panel.addEventListener('click', e => {
    const b = /** @type {HTMLElement} */ (e.target).closest('button');
    if (!b || dragged) return;
    if (b.dataset.tab) { tab = b.dataset.tab; play('beep'); refresh(); panel.querySelector('.p-pages').scrollTo(0, 0); } else paint(b);
  });

  // dragging a colour or pattern: once the finger has moved a little, a copy of the button floats above it;
  // dropped on a part of the robot it paints that part (and chooses it), dropped anywhere else nothing happens
  panel.addEventListener('pointerdown', e => {
    const b = /** @type {HTMLElement} */ (e.target).closest('.p-page button');
    dragged = false;
    press = b && e.isPrimary ? { button: b, x: e.clientX, y: e.clientY, ghost: null } : null;
  });
  addEventListener('pointermove', e => {
    if (!press || !e.isPrimary) return;
    if (!press.ghost && Math.hypot(e.clientX - press.x, e.clientY - press.y) > TAP_PX) {
      press.ghost = press.button.cloneNode(true);
      press.ghost.classList.add('p-ghost');
      press.ghost.style.setProperty('--c', press.button.style.getPropertyValue('--c'));
      press.ghost.style.setProperty('--stripe', patterns.style.getPropertyValue('--stripe'));
      document.body.append(press.ghost);
      dragged = true;
    }
    if (press.ghost) floatGhost(e);
  });
  /** The finger lifted (dropped = true) or the drag was interrupted: take the floating colour away, paint if it was dropped on a part. */
  const endPress = (e, dropped) => {
    if (!press || !e.isPrimary) return;
    const { button, ghost } = press;
    press = null;
    if (!ghost) return;
    ghost.remove();
    const n = dropped ? partAt(bench.built.group, camera, e.clientX, e.clientY - FLOAT) : null;
    if (n === null) return;
    choose(n);
    paint(button);
  };
  addEventListener('pointerup', e => endPress(e, true));
  addEventListener('pointercancel', e => endPress(e, false));

  // the 3D view: a short tap chooses the part under the finger (empty space = the whole robot); a drag turns the camera
  canvas.addEventListener('pointerdown', e => { touch = e.isPrimary ? { x: e.clientX, y: e.clientY, time: e.timeStamp } : null; });
  canvas.addEventListener('pointerup', e => {
    if (!open || !touch || !e.isPrimary) return;
    if (Math.hypot(e.clientX - touch.x, e.clientY - touch.y) < TAP_PX && e.timeStamp - touch.time < TAP_MS) choose(partAt(bench.built.group, camera, e.clientX, e.clientY));
  });

  bench.onChange(rebuilt);
  fill();
  openButton.innerHTML = `${ICONS.brush}<span>${T.paint}</span>`;
  return /** @satisfies {Sealed} */ ({
    /** A gift has brought new paints: put them in the panel. */
    unlocked() { fill(); if (open) refresh(); },
    /**
     * Open the panel on the page of one paint and make its button pulse, so he finds his new paint (slot as in gifts).
     * On a phone the page scrolls: it is scrolled so the button is in the middle.
     */
    show(slot, key) {
      const { tab: page, selector } = buttonOf(slot, key);
      tab = page;
      if (open) refresh(); else setOpen(true);
      const button = panel.querySelector(selector), pages = panel.querySelector('.p-pages');
      if (!button) return;
      button.classList.add('new');
      pages.scrollTo(button.offsetLeft - pages.offsetLeft - (pages.clientWidth - button.offsetWidth) / 2,
        button.offsetTop - pages.offsetTop - (pages.clientHeight - button.offsetHeight) / 2);
    },
  });
}
