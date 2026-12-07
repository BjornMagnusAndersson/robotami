/* ---------------------------------------------------------------
   The build screen ("Smíða"). A button in the shop opens it (and
   closes the paint panel: one job at a time); the turntable stops,
   turned so the robot faces him.
   - The tray (left in landscape, along the bottom in portrait): a tab
     for each job that has parts (TABS in src/parts/registry.js: wheels,
     arms, tools …), and a tile for each part with its picture
     (src/workshop/pictures.js) and its name. It lists the whole
     catalogue (PARTS.all()), so a new part appears by itself – but a
     part that comes as a gift (src/rewards/gifts.js) only once he has
     opened that gift (then "Prófa núna" on the gift's card opens the
     tray on it, chosen, its tile pulsing), and the strong power packs
     only once the power chapter has begun (keptBack).
   - Drag a tile: a hologram of the part floats above the finger, the
     free sockets glow as rings on the robot, and near a ring the
     hologram snaps on and shows exactly how the part will sit. Let go
     there: the bay's assembly show flies the real part in. Let go
     anywhere else: the hologram drifts back to the tray. Tap-tap
     works too: tap a tile (it turns gold, the rings glow), tap a ring.
     A new part wears the robot's colours (paintFor in place.js).
   - A part of the same kind on the robot (a servo for a servo, a
     wheel for a wheel, a battery for a battery: kindOf in edit.js)
     glows with brackets while he holds one: dropped on it, the new
     part takes its place (KID-REVIEW #4) – the old one flies back to
     the racks, the new one flies in under what sat on it, its wires
     stay; a mirrored pair swaps both. One change: one undo.
   - Tap a part on the robot: four big buttons round it – Snúa (a
     quarter turn), Spegla (a mirror copy on the other side), Taka af
     (it comes off with everything on it and lifts away as a
     hologram) and Upplýsingar (a card: what it is for – and how to use
     it, where that is easy to get wrong – its ⚡ and how heavy it is,
     as one to three weights: no numbers). On a wheel, once he has won
     Gírval (chapter 8) or a lesson lends it, a fifth: Gír – each tap
     gives the wheels of its kind the next gear (none → a small cyan cog,
     Hratt → a big gold cog, Sterkt → none), drawn on the hub.
   - A part that moves (or rides on one: an arm on a servo) shows how
     with the motion arrow and a small wiggle (src/workshop/motion.js)
     when it is added, tapped, turned or its card is opened. Before it
     is added, the same arrow shows the motion it would have: held over
     a ring on a moving piece, or chosen for tap-tap (then for every
     such ring) – a small twist in the middle of a servo's disk, the big
     swing on its edge. Rings off a joint's axis (what goes on them
     swings) wear a curved-arrow mark (src/workshop/ghost.js).
   - The weight button (last among the tabs) is a weight in the colour
     of whether the robot will tip (green, amber, red:
     src/workshop/balance.js) – no kilos; a tap turns the weight view on
     or off (src/workshop/weight.js: the support shape on the pad, the
     centre of weight and its plumb point). It is worked out again after
     every change. A robot that would tip is not warned about before
     anything has happened – tipping over in the hall is the funny
     lesson; once it has tipped there, Hannes says so after a pause here
     without a change (createTipWatch in src/workshop/goal.js).
   - Undo is the workshop's shared ↶ button (src/ui/modes.js).
   - Limits (30 parts, as many parts that use power as the brain can
     run, one brain, the base stays, no free spot on the other side) are
     explained by Hannes, never a bare "no" – and with no numbers.
   - Asked (woken from calm), Hannes explains the part chosen
     on the robot or in the tray – how to use it, or what it is for –
     or, with nothing chosen, suggests one small next goal
     (src/workshop/goal.js; for a robot that tips: its balance, and
     the weight view opens). The first times he picks up an arm, a tip
     says that a ring with arrows lifts it (pointing at one).
   - A part that misses every ring three times in a row is noted in
     the play diary (src/core/diary.js), and so are the robot's facts
     each time it is built again (src/workshop/facts.js: what the
     learning report compares to tell a fix).
   - While an assembly show plays, a tap on the 3D view skips it, and a
     new change ends it first: one change at a time.
   - In a lesson the gate (src/learn/allow.js) decides what shows: the
     tray only the step's parts (none: no tray), only its sockets glow,
     a tap opens the round menu only on its part, with only its button.
   Every change goes through the workbench (src/workshop/bench.js).
   The tray, menu and card are DOM + CSS (styles in build.css); the
   holograms in the bay are src/workshop/ghost.js. The state a player
   can see is also on the panel as data- attributes (parts, chosen,
   snap, menu, busy, motion, preview, weight) for the browser tests.
   --------------------------------------------------------------- */
import { screenPoint } from '../gfx/screen.js';
import { Box3, Plane, Raycaster, Sphere, Vector2, Vector3 } from 'three/webgpu';
import { T } from '../text/is.js';
import { ICONS } from './icons.js';
import { pointAt } from './hannes.js';
import { PARTS, tabOf } from '../parts/registry.js';
import { isDriveWheel } from '../parts/drive.js';
import { keptBack, isLocked } from '../rewards/gifts.js';
import { begun, canGear } from '../learn/course.js';
import { canGearPart } from '../parts/gear.js';
import { play } from '../core/sound.js';
import { feel } from '../core/feel.js';
import { addPart, removePart, turnPart, gearPart, mirrorPart, mirrorSpot, whyNot, plugIn, canSwap, swapping, swapPart, fitGift, kindOf } from '../workshop/edit.js';
import { cssNumber } from './layout.js';
import { trayOf, socketSpots, swapSpots, seatOn, nearest, paintFor, factsOf, fitDistance } from '../workshop/place.js';
import { createHolograms } from '../workshop/ghost.js';
import { partAt, partBox, createMarker } from '../workshop/select.js';
import { createMotion, motionThere } from '../workshop/motion.js';
import { nextGoal, isArm, createTipWatch } from '../workshop/goal.js';
import { balanceOf } from '../workshop/balance.js';
import { robotFacts } from '../workshop/facts.js';
import { createWeightView } from '../workshop/weight.js';
import { diary } from '../core/diary.js';
import { allow } from '../learn/allow.js';
import { needsBattery } from '../sim/power.js';

const TAP_PX = 12, TAP_MS = 500;      // a finger that moves less and lifts sooner than this tapped
const FLOAT = 60;                     // a dragged part floats this far above the finger (pixels)
const MENU = { turn: 'spin', mirror: 'mirror', remove: 'remove', info: 'info', gear: 'cogNone' };     // the round menu: what each button does, its icon (the gear button's changes with the gear)
const COG_ICONS = { fast: 'cogSmall', strong: 'cogBig' };   // the gear button's face for each gear (no gear: MENU's)
const FIRST_TAB = 'arm';              // the tab the tray opens on (servos and arms: the most fun to add), if it has parts
// each tab's icon (TABS in src/parts/registry.js; its name is T.tabs, its colour .f-<tab> in build.css)
const TAB_ICONS = { brain: 'brain', power: 'battery', chassis: 'car', mover: 'wheel', arm: 'arm', tool: 'clawOpen', sensor: 'glow', look: 'star' };
// Hannes's next goals (goal.js): the icon he shows with each, and the button his line points at
const GOALS = { goalBalance: ['weight', '#weightOpen'], goalBattery: ['battery', '#build [data-tab="power"]'], goalArm: ['arm', '#build [data-tab="arm"]'], goalTool: ['clawOpen', '#build [data-tab="tool"]'], goalWire: ['plug', '#wireOpen'], goalDrive: ['wheel', '#test'] };
// why a change can't be made (whyNot, addPart, mirrorPart and swapPart in edit.js; 'base' = the robot's first part; 'wheel' = a wheel
// past the brain's ports, which would have fitted on a side of wheels: src/parts/drive.js; 'swap': something on the part has no
// place on the new one – the normal "something sits there"): what Hannes says, with which icon
const REASONS = { full: ['full', 'robot'], ports: ['ports', 'brain'], wheel: ['portsWheel', 'wheel'], brain: ['oneBrain', 'brain'], socket: ['socketTaken', 'warning'], swap: ['socketTaken', 'warning'], side: ['noSide', 'mirror'], base: ['baseStays', 'car'] };
const GOLD = 0xffc247;                // the brackets round the part a dropped part would take the place of
// a brain that is full → the bigger one: Hannes's follow-up to "the brain can't handle any more", at most once while the
// game is open – still to come in a crate (soon), or his to try (now); none on the biggest brain (BRAIN-PLAN)
const BIGGER = { brain: { part: 'brain-super', soon: 'bigBrainSoon', now: 'bigBrainTry' } };
const FOLLOW = 2;                     // seconds between Hannes's reason and his follow-up

/** An icon drawing for this screen's buttons (lines take the text colour). */
const icon = name => `<svg class="b-ico" viewBox="0 0 48 48" aria-hidden="true">${ICONS[name] ?? ICONS.gear}</svg>`;

/** A number kept between a lowest and a highest value. */
const clamp = (value, low, high) => Math.min(Math.max(value, low), high);

/**
 * Build the build screen and wire it up. Its button sits first in the workshop's button row `row` (so it shows only
 * in the shop). game: { state } (which gifts he has opened); bench: the workbench; shop: the shop scene (turn(), view, scene); camera and orbit
 * (src/gfx/camera.js); hannes: the helper; pictures: the picture maker (src/workshop/pictures.js) for the tray's tiles;
 * prepare(...objects): makes the holograms ready on the GPU (in the background); modes: one mode at a time (src/ui/modes.js);
 * calm(): true when motion should be calm. Returns { busy, unlocked(), open(), fit(id, paint, brings), show(id), explain(), update(dt) }.
 */
export function createBuild({ game, bench, shop, camera, orbit, hannes, pictures, prepare, modes, row, calm }) {
  const openButton = Object.assign(document.createElement('button'), { id: 'buildOpen' });
  openButton.dataset.allow = 'build';
  row.querySelector('#paintOpen').before(openButton);
  const tray = Object.assign(document.createElement('section'), { id: 'build', className: 'panel', hidden: true });
  tray.innerHTML = '<div class="b-tabs"></div><div class="b-shelf"><h2 id="buildTab"></h2><div class="b-tiles"></div></div>';
  const menu = Object.assign(document.createElement('div'), { id: 'buildMenu', hidden: true });
  menu.innerHTML = Object.entries(MENU).map(([what, name]) => `<button data-do="${what}">${icon(name)}<span>${T.partMenu[what]}</span></button>`).join('');
  const gearButton = /** @type {HTMLElement} */ (menu.querySelector('[data-do="gear"]'));
  const card = Object.assign(document.createElement('section'), { id: 'buildInfo', className: 'panel', hidden: true });
  card.innerHTML = `<div class="b-card"><i class="b-pic"><img alt="" draggable="false" hidden></i><div><h2></h2><p class="b-does"></p>
    <p class="b-how">${icon('bulb')}<span></span></p><p class="b-facts"><span class="b-power"></span><span class="b-weight" aria-label="${T.partInfo.weight}">${icon('weight').repeat(3)}</span></p></div></div>
    <button class="b-close">${icon('done')}<span>${T.menuClose}</span></button>`;
  document.getElementById('gear').before(tray, menu, card);
  const weighButton = Object.assign(document.createElement('button'), { id: 'weightOpen', innerHTML: icon('weight') });
  weighButton.setAttribute('aria-label', T.partInfo.weight);
  weighButton.setAttribute('aria-pressed', 'false');
  weighButton.dataset.allow = 'weight';

  const canvas = document.querySelector('#stage canvas'), tiles = tray.querySelector('.b-tiles');
  const holograms = createHolograms(), marker = createMarker(), motion = createMotion({ calm }), weightView = createWeightView();
  const swapMarks = createMarker(), swapHot = createMarker(GOLD);     // brackets round the parts of its kind, and round the ones it would swap
  const raycaster = new Raycaster(), ndc = new Vector2(), plane = new Plane(), point = new Vector3(), dir = new Vector3(), eye = new Vector3();
  const box = new Box3(), ball = new Sphere(), aim = new Vector3(), menuAt = { x: 0, y: 0 };

  let open = false, tab = null;      // tab: the tray's tab showing
  let stocked = false;               // the tray has parts to show (in a lesson's step it may have none: then it stays away)
  let hinted = false, praised = false, swapCheered = false, toldBigger = false;   // Hannes's first-time lines said already
  let then = null;                  // Hannes's follow-up still to come: { key, wait (seconds) }, or null
  let chosen = null;                // the part id he tapped in the tray (tap-tap), or null
  let press = null;                 // a finger down on a tile: { id, tile, x, y, dragging }
  let dragged = false;              // the last finger in the tray dragged a part (so its click doesn't count)
  let touch = null;                 // a finger down on the 3D view: { x, y, time }
  let spots = [];                   // while a part is held: the free sockets with rings (socketSpots in place.js), then the parts it
                                    // could take the place of (swapSpots)
  let rings = 0;                    // how many of spots are rings
  const centres = new Map();        // the middle of each part in spots that it could take the place of (the robot's space), by number
  let snapped = -1;                 // the ring the dragged part sits on now (an index of spots), or -1
  let menuN = null;                 // the number of the part the round menu is open on, or null
  let menuEdge = 0;                 // how far the round menu reaches from its middle (pixels): its buttons stand --r across
                                    // and --r down from it (build.css, phone.css), their words hang under them
  let show = null;                  // the assembly show of the last change (it may still be playing)
  let balance = null;               // where the robot's weight is and whether it tips (balanceOf in balance.js), as it is now
  let weighing = false;             // he has turned the weight view on (it stays on while the game is open)
  const tipWatch = createTipWatch(); // when Hannes says that the robot would tip (only once it has tipped in the hall)

  /** Show a piece of state on the panel as a data- attribute (null takes it away). */
  const state = (name, value) => { if (value === null) delete tray.dataset[name]; else tray.dataset[name] = value; };

  /** The saved part numbered n, or undefined. */
  const savedPart = n => bench.robot.parts.find(p => p?.n === n);

  /**
   * Hannes explains why a change can't be made (a reason from REASONS); false when there is no reason (it can). When the
   * brain is full and a bigger one exists, he follows up a moment later, once while the game is open (BIGGER).
   */
  function explain(why) {
    if (!why) return false;
    const [key, name] = REASONS[why];
    hannes.say('tip', key, { icon: name });
    const brain = bench.robot.parts.map(p => PARTS.get(p?.part)).find(def => def?.family === 'brain');
    const bigger = why === 'ports' && !toldBigger && BIGGER[brain?.id];
    if (bigger) {
      then = { key: isLocked(game.state.gifts.opened, 'part', bigger.part) ? bigger.soon : bigger.now, wait: FOLLOW };
      toldBigger = true;
    }
    return true;
  }

  /** End the last change's assembly show now, if it still plays (every part goes home). */
  function skip() {
    if (show?.running) show.skip();
    show = null;
  }

  /**
   * Fill the tray: a tab per job with parts, a tile per part – all but the parts kept back (a gift he hasn't opened
   * yet, a chapter he hasn't begun: keptBack in src/rewards/gifts.js) unless a lesson lends it, and in a lesson only the
   * parts its step allows (none: the tray stays away). The pictures come in as they are made.
   */
  function fill() {
    const { gifts, learning } = game.state, chapters = begun(learning);
    const groups = trayOf(PARTS.all().filter(d => (allow.lends(d.id) || !keptBack(gifts.opened, chapters, d.id)) && allow.part(d.id)));
    stocked = groups.length > 0;
    tray.hidden = !open || !stocked;
    tab = [tab, FIRST_TAB, groups[0]?.tab].find(t => groups.some(g => g.tab === t)) ?? null;
    tray.querySelector('.b-tabs').innerHTML = groups.map(g => `<button class="f-${g.tab}" data-tab="${g.tab}" aria-label="${T.tabs[g.tab] ?? g.tab}">${icon(TAB_ICONS[g.tab])}</button>`).join('');
    tray.querySelector('.b-tabs').append(weighButton);
    tiles.innerHTML = groups.flatMap(g => g.parts.map(d => `<button class="b-tile f-${g.tab}" data-part="${d.id}"><i class="b-pic"><img alt="" draggable="false" hidden></i><span>${T.parts[d.id] ?? d.id}</span></button>`)).join('');
    for (const tile of tiles.children) pictures.into(PARTS.get(tile.dataset.part), tile.querySelector('img'));
  }

  /** Show the chosen tab's tiles; mark the chosen tab, and the tile chosen for tap-tap in gold. */
  function refresh() {
    for (const b of tray.querySelectorAll('[data-tab]')) b.setAttribute('aria-pressed', b.dataset.tab === tab);
    for (const tile of tiles.children) {
      tile.hidden = !tile.classList.contains(`f-${tab}`);
      tile.setAttribute('aria-pressed', tile.dataset.part === chosen);
    }
    tray.querySelector('#buildTab').textContent = T.tabs[tab] ?? '';
    state('chosen', chosen);
  }

  /** The point of the 3D view under (x, y) of the screen, as deep as the robot's middle, in the robot's own space. */
  function robotPoint(x, y) {
    ndc.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2);
    raycaster.setFromCamera(ndc, camera);
    plane.setFromNormalAndCoplanarPoint(camera.getWorldDirection(dir), orbit.controls.target);
    if (!raycaster.ray.intersectPlane(plane, point)) point.copy(orbit.controls.target);
    bench.built.group.updateWorldMatrix(true, false);
    return bench.built.group.worldToLocal(point);
  }

  /**
   * Where each spot is on the screen now – a free socket's ring, or the middle of a part it could take the place of –
   * and how much it faces the camera: [{ x, y, facing }] (see nearest()).
   */
  function onScreen() {
    const { matrixWorld } = bench.built.group;
    bench.built.group.updateWorldMatrix(true, false);
    return spots.map(s => {
      point.copy(s.swap === null ? s.pos : centres.get(s.swap)).applyMatrix4(matrixWorld);
      const facing = dir.copy(s.normal).transformDirection(matrixWorld).dot(eye.subVectors(camera.position, point).normalize());
      const out = { x: 0, y: 0, facing };
      screenPoint(camera, point, out);
      return out;
    });
  }

  /**
   * The first times he picks up an arm (part `id`), Hannes's tip: a ring with arrows lifts it – his line pointing at
   * one while the rings show. True when the tip was said.
   * @param {string} id
   */
  function armTip(id) {
    if (!isArm(PARTS.get(id))) return false;
    const swing = spots.find(s => s.swing);
    const target = swing && (out => (spots.includes(swing) ? screenPoint(camera, point.copy(swing.pos).applyMatrix4(bench.built.group.matrixWorld), out) : null));
    return hannes.tip('tip', 'armTip', { icon: 'arm', target });
  }

  /**
   * Light up where part `id` can go on the robot as it is now: a ring on every free socket (none when it can't be added:
   * whyNot) and brackets round every part it could take the place of (swapSpots) – in a lesson only what its step
   * allows (the sockets, the parts it lets him take off); the ones it calls best for this part glow green.
   */
  function showRings(id) {
    const free = whyNot(bench.robot, [id]) ? [] : socketSpots(bench.robot, bench.built).filter(s => allow.socket(s.n, s.socket));
    const swaps = swapSpots(bench.robot, bench.built, id).filter(s => allow.swap(s.swap));
    spots = [...free, ...swaps];
    rings = free.length;
    centres.clear();
    for (const s of swaps) centres.set(s.swap, partBox(bench.built.group, s.swap, new Box3()).getCenter(new Vector3()));
    holograms.rings.show(free, free.flatMap((s, i) => (allow.best(id, s.n, s.socket) ? [i] : [])));
    swapMarks.mark(bench.built.group, swaps.map(s => s.swap));
    hot(-1, id);
  }

  /** Put the rings and brackets out (and the motion a part would have on them). */
  function hideRings() {
    spots = [];
    rings = 0;
    holograms.rings.hide();
    swapMarks.mark(bench.built.group, []);
    hot(-1, null);
    preview(null, []);
  }

  /**
   * Spot i (an index of spots, -1 for none) is the one part `id` would go on: its ring turns gold – or, for a part it
   * would take the place of, gold brackets round that part and its mirror twin (both swap: swapping in edit.js). The
   * panel says which (data-snap, data-swap).
   */
  function hot(i, id) {
    snapped = i;
    const spot = spots[i];
    holograms.rings.hot(i < rings ? i : -1);
    swapHot.mark(bench.built.group, spot && spot.swap !== null ? swapping(bench.robot, spot.swap, id) : []);
    state('snap', spot ? `${spot.n}:${spot.socket}` : null);
    state('swap', spot && spot.swap !== null ? spot.swap : null);
  }

  /** The spot a finger at (x, y) points at: a part under it that the held part could take the place of, else the nearest ring or such part – an index of spots, or -1. */
  function aimAt(x, y) {
    const n = rings < spots.length ? partAt(bench.built.group, camera, x, y) : null, i = spots.findIndex(s => s.swap !== null && s.swap === n);
    return i >= 0 ? i : nearest(onScreen(), x, y);
  }

  /**
   * Hannes's reason when part `id` can go nowhere on the robot – it can't be added (whyNot) and there is no part of its
   * kind it could take the place of. True when he said it.
   */
  function refuse(id) {
    const why = whyNot(bench.robot, [id]);
    return !!why && !bench.robot.parts.some(p => canSwap(bench.robot, p.n, id)) && explain(why);
  }

  /**
   * Show the motion part `id` would have on each of the socket spots `these` that sits on a moving piece (the motion
   * arrow as a preview), or – with none – put the preview away (a part's own arrow stays).
   * @param {string | null} id
   * @param {ReturnType<typeof socketSpots>} these
   */
  function preview(id, these) {
    const def = PARTS.get(id), moving = def ? these.filter(s => s.body) : [];
    if (moving.length) motion.preview(bench.built, moving.map(s => motionThere(bench.built, s.body, seatOn(s, def).matrix, def.size)));
    else if (motion.showing === null) motion.clear();
    state('preview', moving.length ? moving.map(s => `${s.n}:${s.socket}`).join(' ') : null);
  }

  /** Choose a part in the tray for tap-tap (its id), or nothing (null). A part that can't be added gets Hannes's reason instead. */
  function choose(id) {
    if (id && refuse(id)) id = null;
    chosen = id;
    if (id) {
      closeMenu();
      showRings(id);
      preview(id, spots);
      play('beep');
      if (!armTip(id) && !hinted) { hannes.say('tip', 'tapRing', { icon: 'build' }); hinted = true; }
    } else hideRings();
    refresh();
  }

  /** Hannes's line to the weight view: at the plumb point of the worst case on the pad while it shows, else at its button. */
  function weightTarget() {
    if (!weighing) return pointAt(weighButton);
    return out => screenPoint(camera, point.set(balance.worst.com.x, balance.floor, balance.worst.com.z).applyMatrix4(bench.built.group.matrixWorld), out);
  }

  /**
   * Weigh the robot as it is now (after a change, or as the build screen opens): the button takes its verdict's
   * colour, the weight view (if it is on) is drawn again, and the tipping warning waits again.
   */
  function weigh() {
    balance = balanceOf(bench.built);
    const { verdict } = balance.worst;
    weighButton.dataset.verdict = verdict;
    state('weight', open && weighing ? verdict : null);
    if (open && weighing) weightView.show(bench.built, balance); else weightView.clear();
    tipWatch.weighed(verdict === 'red');
  }

  /**
   * Hannes says the robot would tip: heavy on one side as built, or once an arm swings out (his line points at the
   * weight view while the build screen is open).
   */
  function warnTip() {
    hannes.say('warning', balance.verdict === 'red' ? 'tipsRest' : 'tipsArm', { icon: 'weight', target: open ? weightTarget() : null });
  }

  /** Turn the weight view on or off (his tap on the weight button, or Hannes showing it); the first times Hannes says how to read it. */
  function setWeighing(on) {
    weighing = on;
    weighButton.setAttribute('aria-pressed', String(on));
    if (on) {
      weigh();
      hannes.tip('info', 'weightTip', { icon: 'weight', target: weightTarget() });
      hannes.did('weightTip');
    } else {
      weightView.hide();
      state('weight', null);
    }
  }

  /** Show how part n moves (the motion arrow and a wiggle), if it does; the panel says which part it is for. */
  function showMotion(n) {
    state('motion', motion.show(bench.built, n) ? n : null);
  }

  /**
   * Add part `id` on a free socket (a spot from socketSpots) with the assembly show, plugged in in the same change
   * (plugIn: its cable lays itself once the show is over – where the lesson gate allows that wire); once it is on, how
   * it moves shows, and Hannes cheers the first one.
   */
  function add(id, spot) {
    skip();
    const def = PARTS.get(id);
    const { robot, n, why } = addPart(bench.robot, { part: id, on: [spot.n, spot.socket], paint: paintFor(bench.robot, spot.n, def) });
    if (explain(why === 'ports' && isDriveWheel(def) ? 'wheel' : why)) return;
    diary.ok('missed', id);
    hannes.did('buildTip');
    if (isArm(def) && spot.swing) hannes.did('armTip');
    show = bench.change(plugIn(robot, [n], allow.wire), {
      added: [n],
      onDone: () => {
        if (open) showMotion(n);
        if (!praised) hannes.say('success', 'partOn', { icon: 'star' });
        praised = true;
      },
    });
  }

  /**
   * Part `id` takes the place of the part at a swap spot (from swapSpots) – and of its mirror twin – with the assembly
   * show: the old part flies back to the racks (what sat on it waits in its place), the new one flies in under it. Its
   * wires stay (swapPart: moved to a battery that suits it, laid where it had none – where the lesson gate allows).
   * Once it is on, how it moves shows, and Hannes cheers the first swap.
   */
  function swap(id, spot) {
    skip();
    const { robot, ns, why } = swapPart(bench.robot, spot.swap, id, { may: allow.wire });
    if (explain(why)) return;
    diary.ok('missed', id);
    hannes.did('buildTip');
    show = bench.change(robot, {
      removed: ns, added: ns,
      onDone: () => {
        if (open) showMotion(spot.swap);
        if (kindOf(PARTS.get(id)) === 'brain') hannes.say('success', 'brainSwapped', { icon: 'brain' });   // (everything on it came along)
        else if (!swapCheered) hannes.say('success', 'swapped', { icon: 'star' });
        swapCheered = true;
      },
    });
  }

  /** Put part `id` on the spot he chose: on a free socket (add), or in the place of a part of its kind (swap). */
  function put(id, spot) {
    if (spot.swap === null) add(id, spot); else swap(id, spot);
  }

  /** The finger on a tile has moved far enough: the part's hologram starts to float above it and the rings light up. */
  function startDrag(e) {
    if (refuse(press.id)) { press = null; return; }
    chosen = null;
    closeMenu();
    refresh();
    press.dragging = dragged = true;
    showRings(press.id);
    armTip(press.id);
    holograms.ghost.hold(PARTS.get(press.id), robotPoint(e.clientX, e.clientY - FLOAT));
  }

  /**
   * The dragged part follows the finger: it snaps onto the ring it is near (the ring turns gold) or into the place of
   * the part of its kind it is over (gold brackets round it), else it floats.
   */
  function moveDrag(e) {
    const x = e.clientX, y = e.clientY - FLOAT, i = aimAt(x, y);
    if (i !== snapped) {
      hot(i, press.id);
      preview(press.id, i < 0 ? [] : [spots[i]]);
      if (i >= 0) play('blip', 0.5);
    }
    if (i >= 0) holograms.ghost.snap(seatOn(spots[i], PARTS.get(press.id))); else holograms.ghost.float(robotPoint(x, y));
  }

  /** The finger lifted (dropped = true) or the drag was interrupted: add the part where it snapped, or float it back. */
  function endDrag(dropped) {
    const { id, tile } = press, spot = spots[snapped];
    press = null;
    hideRings();
    if (dropped && spot) {
      holograms.ghost.drop();
      put(id, spot);
    } else {
      if (dropped) diary.note('missed', id);          // let go away from every ring
      const r = tile.getBoundingClientRect();
      holograms.ghost.back(robotPoint(r.left + r.width / 2, r.top + r.height / 2));
    }
  }

  /** Open the round menu on part n of the robot. */
  function openMenu(n) {
    menuN = n;
    markMenu();
    menu.hidden = false;
    card.hidden = true;
    state('menu', n);
    const r = cssNumber('--r', menu);
    menuEdge = Math.max(Math.SQRT2 * r + 56, 1.75 * r + 52);        // (the gear button stands above the others)
    placeMenu();
    play('beep');
    showMotion(n);
  }

  /**
   * Glowing brackets round the menu's part; the buttons that can't be used now are greyed (a tap still says why), the
   * ones a lesson's step doesn't offer are left out.
   */
  function markMenu() {
    const base = !Array.isArray(savedPart(menuN)?.on);
    for (const b of /** @type {HTMLCollectionOf<HTMLElement>} */ (menu.children)) {
      if (b === gearButton) continue;
      b.hidden = !allow.act(b.dataset.do, menuN);
      b.classList.toggle('off', b.dataset.do !== 'info' && (base || (b.dataset.do === 'mirror' && !mirrorSpot(bench.robot, menuN))));
    }
    const gear = savedPart(menuN)?.gear;
    gearButton.hidden = !gearOffered(menuN);
    gearButton.dataset.gear = gear ?? '';
    gearButton.querySelector('svg').innerHTML = ICONS[COG_ICONS[gear] ?? MENU.gear];
    marker.mark(bench.built.group, [menuN]);
  }

  /** True when the round menu on part n offers the gear button: a wheel with a motor, once he has won Gírval – or a lesson step lends it. @param {number} n */
  function gearOffered(n) {
    const def = PARTS.get(savedPart(n)?.part);
    return !!def && canGearPart(def) && (allow.held ? allow.act('gear', n) : canGear(game.state));
  }

  /** The gear button was tapped on part n: its wheels get the next gear (one undo step). Hannes says the idea the first time. @param {number} n */
  function setGear(n) {
    const { robot, ns } = gearPart(bench.robot, n);
    if (!ns.length) return;
    skip();
    const before = bench.robot;
    bench.change(robot);
    if (bench.robot === before) return;                  // (the lesson gate didn't let it)
    feel('snap');
    play('beep');
    if (savedPart(n)?.gear && !allow.held) {
      hannes.tip('info', 'gearTip', { icon: 'cogBig' });
      hannes.did('gearTip');
    }
  }

  /** Close the round menu (and the info card). */
  function closeMenu() {
    if (menuN === null) return;
    menuN = null;
    marker.mark(bench.built.group, []);
    menu.hidden = card.hidden = true;
    state('menu', null);
  }

  /** Keep the round menu round its part as the camera moves (always whole on the screen, menuEdge from its edges). */
  function placeMenu() {
    const { group } = bench.built, edge = menuEdge;
    partBox(group, menuN, box).getCenter(point).applyMatrix4(group.matrixWorld).project(camera);
    const x = Math.round(clamp(((point.x + 1) / 2) * innerWidth, edge, innerWidth - edge));
    const y = Math.round(clamp(((1 - point.y) / 2) * innerHeight, edge, innerHeight - edge));
    if (x === menuAt.x && y === menuAt.y) return;
    menuAt.x = x; menuAt.y = y;
    menu.style.transform = `translate(${x}px, ${y}px)`;
  }

  /** The info card of part n: its picture, name, what it is for (and how to use it), its ⚡ and how heavy it is (1–3 weights lit) – and how it moves (the arrow). */
  function showInfo(n) {
    const def = PARTS.get(savedPart(n)?.part);
    if (!def) return;
    const facts = factsOf(def), img = card.querySelector('img');
    card.className = `panel f-${tabOf(def)}`;
    card.dataset.part = def.id;
    card.querySelector('h2').textContent = T.parts[def.id] ?? def.id;
    card.querySelector('.b-does').textContent = T.partDoes[def.id] ?? '';
    card.querySelector('.b-how span').textContent = T.partHow[def.id] ?? '';
    card.querySelector('.b-how').hidden = !T.partHow[def.id];
    card.querySelector('.b-power').innerHTML = `${facts.power === 'none' ? '' : icon('bolt').repeat(facts.level)}<b>${T.partInfo[facts.power]}</b>`;
    card.querySelector('.b-power').classList.toggle('gives', facts.power === 'gives');
    card.querySelectorAll('.b-weight .b-ico').forEach((weight, i) => weight.classList.toggle('on', i < facts.heft));
    img.hidden = true;
    pictures.of(def).then(url => { if (url && card.dataset.part === def.id) { img.src = url; img.hidden = false; } });
    card.hidden = false;
    play('chime', 0.6);
    showMotion(n);
  }

  /** A button of the round menu was tapped: turn, mirror or take off the part, or show its card. */
  function act(what) {
    const n = menuN;
    if (what === 'info') { showInfo(n); return; }
    if (what === 'gear') { setGear(n); return; }
    if (!Array.isArray(savedPart(n)?.on)) { explain('base'); return; }
    if (what === 'turn') {
      skip();
      bench.change(turnPart(bench.robot, n));
      feel('snap');
      showMotion(n);
    } else if (what === 'mirror') {
      const { robot, ns, why } = mirrorPart(bench.robot, n);
      if (explain(why)) return;
      skip();
      closeMenu();
      show = bench.change(plugIn(robot, ns, allow.wire), { added: ns });
    } else {
      skip();
      const { robot, gone } = removePart(bench.robot, n);
      closeMenu();
      show = bench.change(robot, { removed: gone });
    }
  }

  /**
   * A tap on the 3D view: skips a show; in tap-tap adds the chosen part on the ring tapped; else opens the round menu
   * on a part (in a lesson only on the part its step is about).
   */
  function tapView(x, y) {
    if (show?.running) { skip(); return; }
    if (chosen) {
      const spot = spots[aimAt(x, y)], id = chosen;
      if (!spot) { diary.note('missed', id); hannes.say('tip', 'tapRing', { icon: 'build' }); return; }
      chosen = null;
      hideRings();
      refresh();
      put(id, spot);
      return;
    }
    const n = partAt(bench.built.group, camera, x, y);
    if (n === null || n === menuN || !allow.tap(n)) closeMenu(); else openMenu(n);
  }

  /**
   * After a change: keep the whole robot in view – the camera aims a little higher for a tall robot and backs away
   * (gliding) when the robot no longer fits in the free part of the screen.
   */
  function frame() {
    const { group } = bench.built;
    box.makeEmpty();
    for (const p of bench.built.parts) box.union(partBox(group, p.n, new Box3()).applyMatrix4(group.matrixWorld));
    if (box.isEmpty()) return;
    box.getBoundingSphere(ball);
    const { target } = shop.view;
    orbit.follow(aim.set(target.x, Math.max(target.y, ball.center.y), target.z));
    // the free part of the screen: w of its width (the tray on the left) and h of its height (the tray at the bottom)
    const r = tray.getBoundingClientRect(), beside = matchMedia('(orientation: landscape)').matches;
    const w = beside ? 1 - r.right / innerWidth : 1, h = beside ? 1 : Math.max(0.3, r.top / innerHeight);
    const fov = (Math.atan(Math.tan((camera.fov * Math.PI) / 360) * h) * 360) / Math.PI;
    const need = Math.min(orbit.controls.maxDistance, fitDistance(ball.radius, fov, (camera.aspect * w) / h));
    if (need > camera.position.distanceTo(orbit.controls.target) + 0.1) orbit.zoomTo(need);
  }

  /**
   * The robot on the pad was built again (why: a change, an undo, or put on the pad): the holograms, menu and buttons
   * follow it; the play diary hears its facts (the learning report).
   * @param {Built} built
   * @param {Rebuilt} why
   */
  function rebuilt(built, why) {
    holograms.follow(built);
    if (motion.busy) { motion.clear(); state('motion', null); state('preview', null); }
    state('parts', bench.robot.parts.length);
    weigh();
    diary.robot(bench.robot.id, robotFacts(built, balance), why);
    if (!open) return;
    if (menuN !== null && !built.parts.some(p => p.n === menuN)) closeMenu();
    else if (menuN !== null) markMenu();
    if (chosen) { showRings(chosen); preview(chosen, spots); }
    frame();
  }

  /** Tell the camera how much of the screen the tray covers, so the robot stands in the middle of the rest. */
  function makeRoom() {
    const r = tray.getBoundingClientRect(), beside = matchMedia('(orientation: landscape)').matches;
    orbit.makeRoom(0, open && !beside ? 1 - r.top / innerHeight : 0, open && beside ? r.right / innerWidth : 0);
  }

  /** Open or close the build screen – on the Rafmagn tab while the robot has parts that use power and no battery. */
  function setOpen(on) {
    if (on) modes.opened('build', () => setOpen(false)); else modes.closed('build');
    open = on;
    tray.hidden = !on || !stocked;
    openButton.innerHTML = on ? `${icon('done')}<span>${T.paintDone}</span>` : `${icon('build')}<span>${T.build}</span>`;
    shop.turn(!on);
    if (on) weigh(); else weightView.hide();
    if (!on) {
      motion.clear();
      state('motion', null);
      state('weight', null);
      if (press?.dragging) endDrag(false);
      press = null;
      choose(null);
      closeMenu();
      hideRings();
    } else {
      if (needsBattery(bench.robot) && tray.querySelector('[data-tab="power"]')) tab = 'power';
      refresh();
    }
    makeRoom();
    if (!(on && hannes.tip('tip', 'buildTip', { icon: 'build', target: pointAt(tiles) }))) play('beep');
  }

  openButton.addEventListener('click', () => setOpen(!open));
  addEventListener('resize', makeRoom);

  // the tray: a tap on a tab shows its parts; a tap on a tile chooses that part (tap-tap), a second tap lets it go
  tray.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b || dragged) return;
    if (b === weighButton) { play('beep'); setWeighing(!weighing); } else if (b.dataset.tab) { tab = b.dataset.tab; play('beep'); refresh(); } else if (b.dataset.part) choose(chosen === b.dataset.part ? null : b.dataset.part);
  });
  // dragging a tile: once the finger has moved a little, the part's hologram floats above it (see startDrag)
  tray.addEventListener('pointerdown', e => {
    const tile = e.target.closest('.b-tile');
    dragged = false;
    press = tile && e.isPrimary ? { id: tile.dataset.part, tile, x: e.clientX, y: e.clientY, dragging: false } : null;
  });
  addEventListener('pointermove', e => {
    if (!press || !e.isPrimary) return;
    if (!press.dragging && Math.hypot(e.clientX - press.x, e.clientY - press.y) > TAP_PX) startDrag(e);
    if (press?.dragging) moveDrag(e);
  });
  addEventListener('pointerup', e => { if (press && e.isPrimary) { if (press.dragging) endDrag(true); press = null; } });
  addEventListener('pointercancel', e => { if (press && e.isPrimary) { if (press.dragging) endDrag(false); press = null; } });

  // the round menu and the info card
  menu.addEventListener('click', e => { const b = e.target.closest('[data-do]'); if (b && menuN !== null) act(b.dataset.do); });
  card.addEventListener('click', () => { card.hidden = true; });

  // the 3D view: a short tap (see tapView); a drag turns the camera as always
  canvas.addEventListener('pointerdown', e => { touch = open && e.isPrimary ? { x: e.clientX, y: e.clientY, time: e.timeStamp } : null; });
  canvas.addEventListener('pointerup', e => {
    if (!open || !touch || !e.isPrimary) return;
    const tapped = Math.hypot(e.clientX - touch.x, e.clientY - touch.y) < TAP_PX && e.timeStamp - touch.time < TAP_MS;
    touch = null;
    if (tapped) tapView(e.clientX, e.clientY);
  });

  /**
   * The lesson gate changed (a step opened, or the lesson ended): the tray shows what is allowed now, a part chosen
   * for tap-tap that isn't any more is let go (its rings go out), the round menu shows only what is offered.
   */
  function gateChanged() {
    if (chosen && !allow.part(chosen)) choose(null);
    if (menuN !== null && !allow.tap(menuN)) closeMenu(); else if (menuN !== null) markMenu();
    fill();
    refresh();
    if (chosen) showRings(chosen);
    makeRoom();
  }

  bench.onChange(rebuilt);
  allow.onChange(gateChanged);
  holograms.follow(bench.built);
  prepare(holograms.samples, motion.samples, weightView.samples, swapMarks.sample, swapHot.sample);
  state('parts', bench.robot.parts.length);
  fill();
  weigh();
  diary.robot(bench.robot.id, robotFacts(bench.built, balance), 'show');
  refresh();
  openButton.innerHTML = `${icon('build')}<span>${T.build}</span>`;
  return /** @satisfies {Sealed} */ ({
    /** True while its holograms move (a ghost drifting back, a motion arrow, the weight view fading): the picture is then drawn at full speed. */
    get busy() { return holograms.busy || motion.busy || weightView.busy; },
    /** A gift has brought a new part: put it in the tray. */
    unlocked() { fill(); refresh(); },
    /** Open the build screen (a lesson step happens there). */
    open() { if (!open) setOpen(true); },
    /**
     * A callout target for Hannes: the middle of part n of the robot on the pad on the screen (a lesson's step points
     * at the part to tap), or nowhere while it isn't there.
     * @param {number} n
     */
    pointAtPart: n => out => (bench.built.parts.some(p => p.n === n) ? screenPoint(camera, partBox(bench.built.group, n, box).getCenter(point).applyMatrix4(bench.built.group.matrixWorld), out) : null),
    /**
     * A callout target for Hannes: the free socket `socket` of part n (where a ring would glow), or nowhere while it is
     * taken or not there.
     * @param {number} n
     * @param {string} socket
     */
    pointAtSocket: (n, socket) => out => {
      const spot = socketSpots(bench.robot, bench.built).find(s => s.n === n && s.socket === socket);
      return spot ? screenPoint(camera, point.copy(spot.pos).applyMatrix4(bench.built.group.matrixWorld), out) : null;
    },
    /**
     * Fit a gift's part `id` on his robot for him ("Prófa núna" on the gift's card, KID-REVIEW #4: fitGift in edit.js) –
     * in place of the part of its kind he has, wearing `paint` (as in the crate), with the part the gift `brings` – with
     * the assembly show, the turntable holding the robot towards him: the old part flies off, the new one flies in under
     * what sat on it, the cables lay themselves; then Hannes says it is on and points at Prófa. False when it can't (no part of its kind on his robot, or the
     * lesson gate holds it): nothing happens then.
     * @param {string} id
     * @param {Paint} paint
     * @param {string} [brings]
     */
    fit(id, paint, brings) {
      const fitted = fitGift(bench.robot, id, { paint, brings });
      if (!fitted) return false;
      skip();
      shop.turn(false);                    // the turntable holds still, the robot facing him, while the arms work
      show = bench.change(fitted.robot, {
        removed: fitted.removed, added: fitted.added,
        onDone: () => {
          if (!modes.now) shop.turn(true);
          hannes.say('success', 'giftFitted', { icon: 'wheel', target: pointAt(document.getElementById('test')) });
        },
      });
      if (!show && !modes.now) shop.turn(true);
      return show !== null;
    },
    /**
     * Open the tray on part `id` (a gift's new part): its tab shows, its tile pulses and is scrolled into view, and it
     * is chosen for tap-tap – the rings glow on the robot, ready for it.
     * @param {string} id
     */
    show(id) {
      tab = tabOf(PARTS.get(id));
      if (!open) setOpen(true);
      choose(id);
      const tile = tiles.querySelector(`[data-part="${id}"]`);
      tile.classList.add('new');
      tile.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    },
    /**
     * What Hannes says when asked about the build screen (always fresh: it is about what is chosen now): the part chosen
     * on the robot – how to use it or what it is for, with its motion arrow – or in the tray, or else one small next
     * goal (goal.js), his line pointing at where to start; for a robot that tips the weight view opens with it.
     * @returns {Said}
     */
    explain() {
      const n = menuN, def = PARTS.get(savedPart(n)?.part) ?? PARTS.get(chosen);
      if (def) return { level: 'info', key: T.partHow[def.id] ?? T.partDoes[def.id], icon: 'info', fresh: true, act: () => { if (n !== null && menuN === n) showMotion(n); } };
      const goal = nextGoal(bench.robot, balance.worst.verdict === 'red'), [name, where] = GOALS[goal], button = document.querySelector(where);
      return { level: 'info', key: goal, icon: name, fresh: true, target: button && pointAt(button), act: () => { if (goal === 'goalBalance' && open && !weighing) setWeighing(true); } };
    },
    /** The robot tipped over in the hall: from now on a pause here may bring Hannes's line that it would tip. */
    tipped() { tipWatch.tipped(); },
    /**
     * Every frame (in the shop; dt = seconds since the last one): the holograms move, the round menu follows its part,
     * Hannes's follow-up comes when its moment has come; after a pause in the build screen without a change, Hannes says
     * the robot would tip (if it would).
     */
    update(dt) {
      holograms.update(dt);
      motion.update(dt);
      weightView.update(dt);
      if (motion.showing === null && 'motion' in tray.dataset) state('motion', null);
      if (then && (then.wait -= dt) <= 0) {
        hannes.say('tip', then.key, { icon: 'brain' });
        then = null;
      }
      if (!open) return;
      if (tipWatch.wait(dt, !!press?.dragging)) warnTip();
      if (menuN !== null) placeMenu();
      const busy = !!show?.running;
      if (busy !== ('busy' in tray.dataset)) state('busy', busy ? '' : null);
    },
  });
}
