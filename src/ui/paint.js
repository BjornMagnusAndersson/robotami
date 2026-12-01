/* ---------------------------------------------------------------
   The paint screen. A "Mála" button in the shop opens a panel with
   three pages: Litur (the gem coat – or a bare metal), Málmur (the
   metal of joints and trim) and Rendur (stripe pattern and colour).
   - A tap on a colour paints at once: the whole robot ("Allt"), or
     the part he tapped on the robot (glowing brackets mark it) and
     its twin on the other side.
   - A colour can also be dragged onto a part: it floats above the
     finger and paints the part it is dropped on.
   - Every paint is saved straight away (the robot in the save keeps
     everything else as it was), the robot on the turntable is rebuilt
     with the new paint, and sparkles pop on the painted parts.
   The panel is DOM + CSS (styles in paint.css); the jewel buttons are
   CSS gradients tinted with each colour, so they cost nothing to draw.
   --------------------------------------------------------------- */
import { Box3, Vector3 } from 'three/webgpu';
import { T } from '../text/is.js';
import { GEMS, METALS } from '../gfx/paint.js';
import { STRIPES } from '../parts/robot.js';
import { starterRobot } from '../parts/starter.js';
import { play } from '../core/sound.js';
import { paintTargets, withPaint, keepRobot } from '../workshop/repaint.js';
import { partAt, partBox, createMarker } from '../workshop/select.js';

const LOCKED = ['chrome', 'gold', 'checker'];      // earned later, in Learning Mode: shown with a lock
const TAP_PX = 12, TAP_MS = 500;                   // a finger that moves less and lifts sooner than this tapped
const FLOAT = 64;                                  // a dragged colour floats this far above the finger (pixels)
// where sparkles pop on a painted part, as fractions of its box (x, y, z)
const SPOTS = [[0.5, 0.95, 0.5], [0.1, 0.6, 0.9], [0.9, 0.35, 0.85], [0.15, 0.2, 0.1], [0.85, 0.9, 0.15]];

/** An icon drawing on a 48 × 48 grid (lines take the text colour; class "f" fills a shape with it). */
const icon = shapes => `<svg class="p-ico" viewBox="0 0 48 48" aria-hidden="true">${shapes}</svg>`;

const ICONS = {
  brush: icon('<path d="M41 7a4.2 4.2 0 0 1 0 6L26 28l-6-6L35 7a4.2 4.2 0 0 1 6 0Z"/><path class="f" d="M17.5 24.5l6 6C23 37 17.5 41.5 7 41.5c4.5-4 3.5-10 10.5-17Z"/>'),
  done: icon('<path class="thick" d="M9 25l10 10 20-23"/>'),
  robot: icon('<rect x="9" y="15" width="30" height="24" rx="7"/><circle class="f" cx="18" cy="27" r="3.2"/><circle class="f" cx="30" cy="27" r="3.2"/><path d="M24 15V8M3.5 24v8M44.5 24v8"/><circle class="f" cx="24" cy="6.5" r="3"/>'),
  main: icon('<path d="M14 8h20l9 11-19 22L5 19Z"/><path d="M5 19h38M14 8l5 11 5 22 5-22 5-11M19 19l5-11 5 11"/>'),
  metal: icon('<path d="M24 5l16.5 9.5v19L24 43 7.5 33.5v-19Z"/><circle cx="24" cy="24" r="7"/>'),
  stripe: icon('<rect x="7" y="7" width="34" height="34" rx="8"/><path class="thick" d="M18.5 8v32M29.5 8v32"/>'),
  lock: icon('<rect class="f" x="10" y="21" width="28" height="21" rx="5"/><path class="thick" d="M16 21v-6a8 8 0 0 1 16 0v6"/>'),
};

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
};

/** A palette colour as CSS text ('#11a66a'). */
const css = key => '#' + (GEMS[key] ?? METALS[key][0]).toString(16).padStart(6, '0');

/** The Icelandic name of a palette colour. */
const colourName = key => T.gems[key] ?? T.metals[key];

/** A round colour button: kind 'gem' or 'metal', for the paint slot 'main', 'metal' or 'stripe'. Locked ones can't be tapped. */
const swatch = (kind, slot, key) => (LOCKED.includes(key)
  ? `<button class="p-sw p-${kind} locked" data-key="${key}" aria-label="${colourName(key)} – ${T.locked}" disabled>${ICONS.lock}</button>`
  : `<button class="p-sw p-${kind}" data-slot="${slot}" data-key="${key}" aria-label="${colourName(key)}"></button>`);

/** A stripe pattern button ('' = no stripes). Locked ones can't be tapped. */
const patternButton = pattern => (LOCKED.includes(pattern)
  ? `<button class="p-pat locked" aria-label="${T.stripes[pattern]} – ${T.locked}" disabled>${PATTERN_ICONS[pattern]}${ICONS.lock}</button>`
  : `<button class="p-pat" data-pattern="${pattern}" aria-label="${T.stripes[pattern || 'none']}">${PATTERN_ICONS[pattern]}</button>`);

/** A new id for a saved robot (the time and a random bit, so two are never the same). */
const freshId = () => `r${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;

/**
 * Build the paint screen and wire it up. It shows its button once "Byrja" is pressed.
 * game: { state, persist() }; place: the shop (showRobot); camera and orbit (src/gfx/camera.js); hannes: the helper.
 */
export function createPaint({ game, place, camera, orbit, hannes }) {
  const gems = Object.keys(GEMS), metals = Object.keys(METALS);
  const bar = Object.assign(document.createElement('div'), { id: 'paintBar', hidden: true });
  bar.innerHTML = `<button id="paintOpen"></button><button id="paintAll" hidden>${ICONS.robot}${T.paintAll}</button><span id="paintPart" role="status" hidden></span>`;
  const panel = Object.assign(document.createElement('section'), { id: 'paint', className: 'panel', hidden: true });
  panel.innerHTML = `
<div class="p-tabs">${['main', 'metal', 'stripe'].map(tab => `<button data-tab="${tab}">${ICONS[tab]}${T.paintTabs[tab]}</button>`).join('')}</div>
<p id="paintName" role="status"></p>
<div class="p-pages"><div class="p-page" data-page="main"><div class="p-grid">${gems.map(k => swatch('gem', 'main', k)).join('')}${metals.filter(k => !LOCKED.includes(k)).map(k => swatch('metal', 'main', k)).join('')}</div></div>
<div class="p-page" data-page="metal"><div class="p-grid">${metals.map(k => swatch('metal', 'metal', k)).join('')}</div></div>
<div class="p-page" data-page="stripe"><div class="p-grid" id="paintPatterns">${['', ...STRIPES].map(patternButton).join('')}</div><div class="p-grid">${gems.map(k => swatch('gem', 'stripe', k)).join('')}</div></div></div>`;
  const sparks = Object.assign(document.createElement('div'), { id: 'paintSparks' });
  sparks.innerHTML = '<i><b></b></i>'.repeat(12);
  document.getElementById('gear').before(bar, panel, sparks);
  for (const b of panel.querySelectorAll('.p-sw')) b.style.setProperty('--c', css(b.dataset.key));

  const openButton = bar.querySelector('#paintOpen'), all = bar.querySelector('#paintAll'), partName = bar.querySelector('#paintPart');
  const name = panel.querySelector('#paintName'), patterns = panel.querySelector('#paintPatterns');
  const canvas = document.querySelector('#stage canvas'), stars = [...sparks.children];
  const marker = createMarker(), box = new Box3(), point = new Vector3();

  let open = false, tab = 'main';
  let built = null;                 // the robot on the turntable, as built (see showRobot in scenes/shop.js)
  let chosen = null;                // the number of the part he tapped, or null = the whole robot
  let stripeColour = 'amber';       // the stripe colour he picked last (used when a part has no stripes yet)
  let tipped = false, praised = false;
  let press = null;                 // a finger down on a colour: { button, x, y, ghost (once it is being dragged) }
  let touch = null;                 // a finger down on the 3D view: { x, y, time }
  let dragged = false;              // the last finger on the panel dragged a colour (so its tap doesn't count)

  /** The robot being painted, as saved (the ready starter robot until he has painted one). */
  const saved = () => game.state.robots[0] ?? starterRobot();

  /** The numbers of the parts the next paint goes on. */
  const targets = () => paintTargets(saved(), chosen);

  /** Of these part numbers, the ones that are really on the turntable (the save may hold parts this version can't build). */
  const shown = ns => ns.filter(n => built.parts.some(p => p.n === n));

  /** The paint the panel shows as "now": the chosen part's, or the first part's for the whole robot. */
  const paintNow = () => (built.robot.parts.find(p => p.n === chosen) ?? built.robot.parts[0])?.paint ?? {};

  /** Mark the chosen colours and pattern in gold, show the right page and the names. */
  function refresh() {
    const paint = paintNow(), stripe = paint.stripe?.color ?? stripeColour;
    const now = { main: paint.main, metal: paint.metal, stripe };
    for (const b of panel.querySelectorAll('[data-slot]')) b.setAttribute('aria-pressed', b.dataset.key === now[b.dataset.slot]);
    for (const b of patterns.children) b.setAttribute('aria-pressed', b.dataset.pattern === (paint.stripe?.pattern ?? ''));
    for (const b of panel.querySelectorAll('[data-tab]')) b.setAttribute('aria-pressed', b.dataset.tab === tab);
    for (const page of panel.querySelectorAll('.p-page')) page.classList.toggle('on', page.dataset.page === tab);
    patterns.style.setProperty('--stripe', css(stripe));
    name.textContent = tab === 'stripe' ? T.stripes[paint.stripe?.pattern ?? 'none'] : colourName(paint[tab]) ?? '';
    all.setAttribute('aria-pressed', chosen === null);
    const part = built.parts.find(p => p.n === chosen);
    partName.hidden = !part;
    partName.textContent = part ? T.parts[part.def.id] ?? '' : '';
    partName.dataset.n = chosen ?? '';
  }

  /** Build the robot on the turntable again from the save (new meshes in the shared materials), keep the marker on it. */
  function rebuild() {
    built = place.showRobot(saved());
    if (!built.parts.some(p => p.n === chosen)) chosen = null;
    marker.mark(built.group, chosen === null ? [] : shown(targets()));
    refresh();
  }

  /** Choose the part to paint (its number), or the whole robot (null). */
  function choose(n) {
    if (n === chosen) return;
    chosen = n;
    marker.mark(built.group, n === null ? [] : shown(targets()));
    play('beep');
    refresh();
  }

  /** Pop sparkles on the parts with these numbers: where they are on the screen right now. */
  function sparkle(ns) {
    if (game.state.settings.reducedMotion) return;
    const parts = shown(ns), each = parts.length > 2 ? 2 : SPOTS.length;
    parts.slice(0, stars.length / each).forEach((n, i) => {
      partBox(built.group, n, box);
      for (let j = 0; j < each; j++) {
        const [fx, fy, fz] = SPOTS[(i + j) % SPOTS.length], star = stars[i * each + j];
        point.set(box.min.x + (box.max.x - box.min.x) * fx, box.min.y + (box.max.y - box.min.y) * fy, box.min.z + (box.max.z - box.min.z) * fz)
          .applyMatrix4(built.group.matrixWorld).project(camera);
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

  /** Paint: change the save, show it, sparkle, blip. `button` is the colour or pattern he picked. */
  function paint(button) {
    const change = changeOf(button), ns = targets();
    if (change.stripe) stripeColour = change.stripe.color;
    keepRobot(game.state.robots, withPaint(saved(), ns, change), freshId);
    game.persist();
    rebuild();
    sparkle(ns);
    play('blip');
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
    panel.hidden = all.hidden = !on;
    openButton.innerHTML = on ? ICONS.done + T.paintDone : ICONS.brush + T.paint;
    if (on) rebuild(); else choose(null);
    makeRoom();
    if (on && !tipped) hannes.say('tip', 'paintTip', { icon: 'brush' }); else play('beep');
    tipped = true;
  }

  /** Move the colour he is dragging to float above the finger. */
  function floatGhost(e) {
    press.ghost.style.left = `${e.clientX}px`;
    press.ghost.style.top = `${e.clientY - FLOAT}px`;
  }

  openButton.addEventListener('click', () => setOpen(!open));
  all.addEventListener('click', () => choose(null));
  addEventListener('resize', makeRoom);
  document.getElementById('start').addEventListener('click', () => { bar.hidden = false; });

  // the panel: a tap on a tab shows its page, a tap on a colour or pattern paints
  panel.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b || dragged) return;
    if (b.dataset.tab) { tab = b.dataset.tab; play('beep'); refresh(); } else paint(b);
  });

  // dragging a colour or pattern: once the finger has moved a little, a copy of the button floats above it;
  // dropped on a part of the robot it paints that part (and chooses it), dropped anywhere else nothing happens
  panel.addEventListener('pointerdown', e => {
    const b = e.target.closest('.p-page button');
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
    const n = dropped ? partAt(built.group, camera, e.clientX, e.clientY - FLOAT) : null;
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
    if (Math.hypot(e.clientX - touch.x, e.clientY - touch.y) < TAP_PX && e.timeStamp - touch.time < TAP_MS) choose(partAt(built.group, camera, e.clientX, e.clientY));
  });

  openButton.innerHTML = ICONS.brush + T.paint;
}
