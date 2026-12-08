// @ts-check
/* ---------------------------------------------------------------
   Brautasmiðja (D-155): he arranges the test hall himself (styles in
   arrange.css; the props as data: src/sim/arrange.js).
   The hall button with the crate over the squares opens it: the
   robot parks on its start pad and the physics rests, the camera
   rises over the hall, and the squares glow. Then:
   - move: drag a prop – it floats above the finger, and the square
     it would land on glows on the floor (green: it fits; orange: it
     doesn't) – or tap a prop, then tap a square;
   - turn: the round turn button by the prop he picked (a quarter
     turn; one that doesn't fit where it stands goes to the nearest
     square it fits on);
   - take away: drag it onto the bin that shows while he drags, or
     the bin button by the prop he picked;
   - add: the tray at the bottom has a picture of each thing he can add (a
     crate, a pin, a ball, a cone, a ramp, a low wall, a bin and a ring that
     count the balls thrown into them) – drag one onto a
     square, or tap it and then tap squares. When the hall is full (what the
     quality tier has room for: src/sim/arrange.js) the tray dims and Hannes
     says so once; taking something away makes room again;
   - three courses: three little pictures of the hall from above – tap one
     and that is his hall now (the one he is on saves itself);
   - undo (↶) takes back the last change, "Raða aftur" puts the hall
     back the way it was (undo takes that back too), and the gold
     ✓ ends it: he drives his own course.
   Everything snaps to the squares, and nothing can go wrong: a prop
   dropped where it can't stand (off the hall, onto the start pad,
   the goal, another prop …) gives a little shake and stays where it
   was – no message. A drop a square off goes to the nearest square
   it fits on. Every change is saved at once (his hall is still there
   tomorrow). A lesson never sees his hall (src/scenes/testdrive.js).
   --------------------------------------------------------------- */
import { Vector2, Vector3, Plane, Raycaster, Matrix4, Object3D } from 'three/webgpu';
import { T } from '../text/is.js';
import { iconSvg } from './icons.js';
import { play } from '../core/sound.js';
import { feel } from '../core/feel.js';
import { createArrangement, placeOf, rectAt, whyNot, toysAt, hasRoom, freeSpare, courseMap, SQUARE } from '../sim/arrange.js';

const FLOAT = 60;                 // a dragged prop floats this far above the finger (pixels; as the build screen's parts)
const LIFT = 1.5;                 // …and this high over the floor (units)
const DRAG = 10;                  // a finger that moves this far (pixels) drags; less is a tap
const REACH = 0.8;                // a tap this close to a prop (units) picks it: small props are easy to hit
const PICK = [1, 4, 7];           // the heights (units) a tap looks for a prop at, low first
const SHAKE = { time: 0.45, size: 0.35, hz: 9 };   // a prop that can't go there shakes (seconds, units, shakes a second)
// the camera over the hall: where it looks first (over the middle, a little towards the start pad – inside the room, as
// the camera control wants), from where (from there:
// high and steep, under the ceiling's lights), with a wider lens (degrees tall) – about two thirds of the hall shows; a
// drag on the floor slides the view, as far as `reach` units from the middle each way
// (and at least `across` degrees wide: a phone held upright gets a taller lens, so the view isn't a narrow strip)
const VIEW = { target: new Vector3(3, 3, 4), eye: new Vector3(0, 23, 13), lens: 58, across: 50, reach: 17 };
const RIM = 0.5;                  // the glowing box on the floor reaches this far round the prop (units)
const TINT = { picked: 0x3fd8ff, fits: 0x5dff8a, no: 0xff8a2a };   // the box on the floor: picked, a drop that fits, one that doesn't
const NOWHERE = new Matrix4().makeScale(0, 0, 0);
const TILES = ['crate', 'pin', 'ball', 'cone', 'ramp', 'wall', 'bin', 'ring'];   // the tray: what he can add, in this order
const MAP = 26;                   // a course's picture shows the hall from −MAP to MAP units each way

/**
 * The Brautasmiðja mode for one test drive. hall = the built hall (src/scenes/hall.js: its layout, arrange and toyLooks),
 * camera and orbit = the hall's camera and its control, element = the picture (where fingers touch the hall), layer =
 * where its buttons go (the drive buttons' layer, so they show and hide with it), away(i) = true while toy i is away for
 * another reason (a prize he hasn't won), store = his hall in the save ({ props, keep(props), courses, course, choose(i),
 * tier() }), hannes = the helper, onDone() = he finished (the game makes a new world from his hall).
 * Returns { open(), close(), frame(dt), isOpen }.
 * @param {{ hall: any, camera: any, orbit: any, element: HTMLElement, layer: HTMLElement, away: (i: number) => boolean,
 *   store: { props: HallProp[] | null, keep: (props: HallProp[] | null) => void, courses: (HallProp[] | null)[], course: number,
 *   choose: (i: number) => void, tier: () => string }, hannes: any, onDone: () => void }} options
 */
export function createArranging({ hall, camera, orbit, element, layer, away, store, hannes, onDone }) {
  const { table } = hall.propLooks, { blocked } = hall.arrange;
  const root = document.createElement('div');
  root.id = 'arrange';
  root.innerHTML = `
<div class="ar-bar">
  <button id="arHome" aria-label="${T.arrange.home}">${iconSvg('hallBack')}</button>
  <button id="arUndo" aria-label="${T.undo}">${iconSvg('undo')}</button>
  <button id="arDone" class="word">${iconSvg('done')}<span>${T.arrange.done}</span></button>
</div>
<div id="arPick" hidden>
  <button id="arTurn" aria-label="${T.arrange.turn}">${iconSvg('spin')}</button>
  <button id="arBinIt" aria-label="${T.arrange.bin}">${iconSvg('trash')}</button>
</div>
<div id="arBin" aria-label="${T.arrange.bin}" hidden>${iconSvg('trash')}</div>
<div id="arTray">${TILES.map(kind => `<button class="ar-tile" data-kind="${kind}" aria-label="${T.arrange.add[kind]}">${iconSvg(kind)}</button>`).join('')}</div>
<div id="arCourses">${T.arrange.courses.map((name, i) => `<button class="ar-course" data-course="${i}" aria-label="${name}"></button>`).join('')}</div>
${table.map(e => `<i class="ar-spot" data-prop="${e.id}" aria-hidden="true"></i>`).join('')}`;
  layer.append(root);
  const pick = /** @type {HTMLElement} */ (root.querySelector('#arPick')), bin = /** @type {HTMLElement} */ (root.querySelector('#arBin'));
  const spots = /** @type {HTMLElement[]} */ ([...root.querySelectorAll('.ar-spot')]);
  const tray = /** @type {HTMLElement} */ (root.querySelector('#arTray')), tiles = /** @type {HTMLElement[]} */ ([...tray.querySelectorAll('.ar-tile')]);
  const courseButtons = /** @type {HTMLElement[]} */ ([...root.querySelectorAll('.ar-course')]);
  const undoButton = /** @type {HTMLButtonElement} */ (root.querySelector('#arUndo')), homeButton = /** @type {HTMLButtonElement} */ (root.querySelector('#arHome'));

  /** @type {ReturnType<typeof createArrangement> | null} */
  let editing = null;
  let picked = '';                                     // the prop he picked (its id), '' none
  /** @type {{ id: string, x: number, y: number, fx: number, fy: number, prop: boolean, dragging: boolean, pointer: number, grab: number[] | null, kind?: string } | null} */
  let press = null;                                    // a finger down in the hall: on a prop (prop) or the floor (grab: the floor point it holds); or on a tray tile (kind: what it adds, id: the spare prop it would add); (fx, fy): where the finger is now
  let armed = '';                                      // the tray tile he tapped (its kind): the next squares he taps get one
  let wasFull = false;                                 // the hall was full at the last change (Hannes says so once, when it becomes so)
  /** @type {{ centre: number[], turn: number, square: number[] } | null} */
  let held = null;                                     // the prop he drags: where it floats and the square under it
  /** @type {{ id: string, t: number } | null} */
  let shaking = null;                                  // a prop that couldn't go there: its shake so far (seconds)
  let overBinNow = false;                              // the dragged prop is over the bin (it would go)
  let eyeBefore = new Vector3(), lensBefore = 0;       // the camera as he left it (back to it when he is done): from the robot, its lens
  const ray = new Raycaster(), ndc = new Vector2(), hit = new Vector3(), floor = new Plane(new Vector3(0, 1, 0), 0), placer = new Object3D();
  const screen = new Vector3();

  /** The point on the floor (y = height) under screen point (x, y), as [x, z] – or null when the ray misses it. */
  function floorAt(x, y, height = 0) {
    ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    floor.constant = -height;
    return ray.ray.intersectPlane(floor, hit) ? [hit.x, hit.z] : null;
  }

  /** The table entry of prop id. */
  const entryOf = id => table.find(e => e.id === id);
  /** His prop `id` as placed now (or undefined: taken away). */
  const propOf = id => editing.props.find(p => p.id === id);
  /** The floor a placed prop takes. */
  const rectOf = prop => { const e = entryOf(prop.id), { centre, turn } = placeOf(e, prop); return rectAt(e, centre, turn); };

  /** Is there room for one more thing of this kind (`kind` '': of the lightest kind)? */
  const roomFor = (kind = '') => hasRoom(table, editing.props, store.tier(), kind) && (!kind || !!freeSpare(table, editing.props, kind));

  /** The prop under floor point [x, z] (a little round each counts too), or ''. The smallest wins (a crate by the pins). */
  function propAt(at) {
    let best = '', size = Infinity;
    for (const prop of editing.props) {
      const r = rectOf(prop), s = (r.x[1] - r.x[0]) * (r.z[1] - r.z[0]);
      if (at[0] > r.x[0] - REACH && at[0] < r.x[1] + REACH && at[1] > r.z[0] - REACH && at[1] < r.z[1] + REACH && s < size) { best = prop.id; size = s; }
    }
    return best;
  }

  /**
   * The prop under screen point (x, y), or '': looked for low down first, then higher up (a finger on the crate tower's
   * top is far from its foot on the floor).
   */
  function propUnder(x, y) {
    for (const height of PICK) {
      const at = floorAt(x, y, height), id = at ? propAt(at) : '';
      if (id) return id;
    }
    return '';
  }

  /** The square nearest floor point [x, z]. */
  const squareAt = at => [Math.round(at[0] / SQUARE), Math.round(at[1] / SQUARE)];

  /** His hall changed: save it (null when it is the hall as built), the buttons say what can be done now. */
  function changed() {
    store.keep(editing.isHome ? null : editing.props);
    refresh();
  }

  /**
   * The undo and Raða aftur buttons sleep while there is nothing for them to do; a picked prop that is gone is let go; the
   * tray dims when the hall is full (and Hannes says so, once, as it becomes so) – a tile alone when there is no room for
   * that thing though there is for a lighter one; the course on show is drawn again.
   */
  function refresh() {
    undoButton.disabled = !editing.canUndo;
    homeButton.disabled = editing.isHome;
    if (picked && !propOf(picked)) picked = '';
    const full = !roomFor();
    tray.classList.toggle('full', full);
    for (const tile of tiles) tile.classList.toggle('no', !roomFor(tile.dataset.kind));
    if (armed && !roomFor(armed)) armed = '';
    for (const tile of tiles) tile.setAttribute('aria-pressed', String(tile.dataset.kind === armed));
    if (full && !wasFull) hannes.say('info', 'hallFull', { icon: 'crate' });
    wasFull = full;
    courseButtons.forEach((button, i) => {
      button.setAttribute('aria-pressed', String(i === store.course));
      button.innerHTML = mapSvg(i === store.course ? (editing.isHome ? null : editing.props) : store.courses[i]);
    });
  }

  /** A course seen from above as a small picture: the hall's floor, what stands fixed there (faint) and his props (by kind). */
  function mapSvg(props) {
    /** One floor box as a rectangle (the hall's z runs down the picture). */
    const rect = (b, klass) => `<rect class="${klass}" x="${b.x[0]}" y="${b.z[0]}" width="${b.x[1] - b.x[0]}" height="${b.z[1] - b.z[0]}"/>`;
    return `<svg viewBox="${-MAP} ${-MAP} ${2 * MAP} ${2 * MAP}" aria-hidden="true"><rect class="m-floor" x="-25" y="-25" width="50" height="50"/>${
      blocked.map(b => rect(b, 'm-fixed')).join('')}${courseMap(table, props).map(b => rect(b, 'm-' + b.kind)).join('')}</svg>`;
  }

  /** A change was done (why = '': it was): a click and a buzz – or it couldn't be: prop `id` shakes, a low thump. */
  function answer(why, id) {
    if (!why) { play('pop'); feel('snap'); changed(); return true; }
    shaking = { id, t: 0 };
    play('thump');
    feel('bump');
    return false;
  }

  /** Add a thing of kind `kind` with its middle on square [i, j]: a click and a buzz – or no room (or no place for it): its tile shakes and a low thump. */
  function addAt(kind, square) {
    const why = editing.add(kind, square);
    if (!why) { play('pop'); feel('snap'); changed(); return; }
    const tile = tiles.find(t => t.dataset.kind === kind);
    tile?.classList.remove('shake');
    void tile?.offsetWidth;
    tile?.classList.add('shake');
    play('thump');
    feel('bump');
  }

  /** Move the prop he drags or picked (id) to the square [i, j]. */
  function moveTo(id, square) { answer(editing.move(id, square), id); }

  /**
   * Finger down in the hall: on a prop – a drag or a pick; on the floor – a tap, or a drag that slides the view. The camera
   * never turns here: every finger's press stops short of the camera control (a second finger would turn it).
   */
  function down(e) {
    if (!editing || e.target !== element) return;
    e.stopImmediatePropagation();
    if (press) return;
    const id = propUnder(e.clientX, e.clientY);
    press = { id, x: e.clientX, y: e.clientY, fx: e.clientX, fy: e.clientY, prop: !!id, dragging: false, pointer: e.pointerId, grab: id ? null : floorAt(e.clientX, e.clientY) };
    e.preventDefault();
    element.setPointerCapture(e.pointerId);
  }

  /** Finger down on a tray tile: it starts a drag that brings a new thing into the hall (or a tap that arms the tile) – if there is room. */
  function downOnTile(e) {
    const tile = e.target.closest?.('.ar-tile');
    if (!editing || !tile || press) return;
    const kind = tile.dataset.kind, id = freeSpare(table, editing.props, kind);
    e.preventDefault();
    if (!id || !roomFor(kind)) { addAt(kind, [0, 0]); return; }       // (no room: it only shakes, the same way)
    press = { id, kind, x: e.clientX, y: e.clientY, fx: e.clientX, fy: e.clientY, prop: true, dragging: false, pointer: e.pointerId, grab: null };
  }

  /**
   * The finger moves (once it has moved far enough): a prop under it floats above it and follows it; on the floor the
   * hall slides along under it (the floor point it took stays under the finger – once a frame, see slide).
   */
  function moved(e) {
    if (!press || e.pointerId !== press.pointer) return;
    press.fx = e.clientX;
    press.fy = e.clientY;
    if (!press.dragging && Math.hypot(e.clientX - press.x, e.clientY - press.y) < DRAG) return;
    if (!press.prop) { press.dragging = true; return; }
    if (!press.dragging) { press.dragging = true; picked = press.kind ? '' : press.id; bin.hidden = !!press.kind; armed = ''; play('blip'); }
    const at = floorAt(e.clientX, e.clientY - FLOAT), prop = press.kind ? { id: press.id, turn: 0 } : propOf(press.id);
    if (!at || !prop) return;
    held = { centre: at, turn: prop.turn, square: squareAt(at) };
    bin.classList.toggle('hot', overBin(e));
  }

  /** True when the finger is over the tray (a thing dragged back onto it is not added). */
  function overTray(e) {
    const r = tray.getBoundingClientRect();
    return e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom;
  }

  /**
   * Slide the view so that the floor point the finger took (press.grab) is under it again, within VIEW.reach of the middle.
   * Once a frame, from the camera as drawn: a finger can send several moves between two frames, and each would measure the
   * floor with the camera before the first one's slide – and slide the view again by the whole way (it ran off).
   */
  function slide() {
    const at = floorAt(press.fx, press.fy);
    if (!at || !press.grab) return;
    const { target } = orbit.controls, before = target.clone();
    target.x = Math.min(Math.max(target.x + press.grab[0] - at[0], -VIEW.reach), VIEW.reach);
    target.z = Math.min(Math.max(target.z + press.grab[1] - at[1], -VIEW.reach), VIEW.reach);
    orbit.follow(target);
    orbit.place(camera.position.clone().add(target).sub(before));
  }

  /** True when the finger is over the bin. */
  function overBin(e) {
    const r = bin.getBoundingClientRect();
    return !bin.hidden && e.clientX > r.left - 12 && e.clientX < r.right + 12 && e.clientY > r.top - 12 && e.clientY < r.bottom + 12;
  }

  /** The finger lifts: a dragged prop lands (or goes into the bin); a tap picks a prop, or moves the picked one to the floor tapped. */
  function up(e) {
    if (!press || e.pointerId !== press.pointer) return;
    const was = press, binned = overBin(e), drop = held;
    press = held = null;
    bin.hidden = true;
    bin.classList.remove('hot');
    if (was.kind) {                                    // (from the tray: dropped on a square it is added, a tap arms the tile)
      if (was.dragging) { if (drop && !overTray(e)) addAt(was.kind, drop.square); }
      else { armed = armed === was.kind ? '' : was.kind; picked = ''; play('blip'); refresh(); }
      return;
    }
    if (was.dragging && was.prop) {
      if (binned) answer(editing.remove(was.id), was.id);
      else if (drop) moveTo(was.id, drop.square);
      return;
    }
    if (was.dragging) return;                          // (the view slid)
    if (was.prop) { picked = picked === was.id ? '' : was.id; armed = ''; play('blip'); refresh(); return; }
    const at = floorAt(e.clientX, e.clientY);
    if (armed && at) addAt(armed, squareAt(at));
    else if (picked && at) moveTo(picked, squareAt(at));
  }

  /** A drag that the system took away (a call, the home gesture): the prop stays where it was. */
  function cancel(e) {
    if (!press || e.pointerId !== press.pointer) return;
    press = null;
    held = null;
    bin.hidden = true;
  }

  addEventListener('pointerdown', down, { capture: true });
  tray.addEventListener('pointerdown', downOnTile);
  addEventListener('pointermove', moved);
  addEventListener('pointerup', up);
  addEventListener('pointercancel', cancel);
  root.querySelector('#arTurn').addEventListener('click', () => { if (picked) answer(editing.turn(picked), picked); });
  root.querySelector('#arBinIt').addEventListener('click', () => { if (picked) answer(editing.remove(picked), picked); });
  courseButtons.forEach((button, i) => button.addEventListener('click', () => {
    if (i === store.course) return;
    store.choose(i);
    editing = createArrangement(table, blocked, store.props, store.tier);
    picked = armed = '';
    play('chime');
    refresh();
  }));
  undoButton.addEventListener('click', () => { if (editing.undo()) { play('blip'); changed(); } });
  homeButton.addEventListener('click', () => { if (!editing.home()) { play('success'); changed(); } });
  root.querySelector('#arDone').addEventListener('click', () => close());

  /** Draw every toy where his hall puts it now (the dragged prop's floating under the finger, a shaking one shaking). */
  function drawToys() {
    const drawn = new Set(), shown = held && press?.kind ? [...editing.props, { id: press.id, square: held.square, turn: 0 }] : editing.props;   // (a thing from the tray floats too)
    for (const prop of shown) {
      const entry = entryOf(prop.id);
      if (!entry) continue;
      let { centre, turn } = placeOf(entry, prop), lift = 0;
      if (held && prop.id === press?.id) ({ centre, turn } = held), lift = LIFT;
      if (shaking?.id === prop.id) centre = [centre[0] + SHAKE.size * Math.sin(shaking.t * SHAKE.hz * 2 * Math.PI) * (1 - shaking.t / SHAKE.time), centre[1]];
      hall.propLooks.pose(prop.id, centre, turn, true, lift);
      for (const { i, pos, yaw } of toysAt(hall, entry, centre, turn, lift)) {
        placer.position.set(pos[0], pos[1], pos[2]);
        placer.rotation.set(0, yaw, 0);
        placer.updateMatrix();
        hall.toyLooks.put(i, placer.matrix);
        drawn.add(i);
      }
    }
    for (const entry of table) {
      if (shown.some(p => p.id === entry.id)) continue;
      hall.propLooks.pose(entry.id, entry.pivot, 0, false);
      for (const i of entry.toys) { hall.toyLooks.put(i, NOWHERE); drawn.add(i); }
    }
    hall.toys.forEach((toy, i) => {
      if (drawn.has(i)) return;
      if (away(i)) { hall.toyLooks.put(i, NOWHERE); return; }
      placer.position.set(toy.pos[0], toy.pos[1], toy.pos[2]);
      placer.rotation.set(0, toy.yaw ?? 0, 0);
      placer.updateMatrix();
      hall.toyLooks.put(i, placer.matrix);
    });
    hall.toyLooks.flush();
  }

  /** A floor box made RIM units bigger all round (the glowing box shows round a prop, not only under it). */
  const around = r => ({ x: [r.x[0] - RIM, r.x[1] + RIM], z: [r.z[0] - RIM, r.z[1] + RIM] });

  /** The glowing box on the floor: where the dragged prop would land (green: it fits; orange: it doesn't), else round the picked prop. */
  function markFloor() {
    if (held && press) {
      const entry = entryOf(press.id), tried = { id: press.id, square: held.square, turn: held.turn };
      const fits = !overBinNow && !whyNot(table, blocked, editing.props, tried);
      hall.propLooks.mark(overBinNow ? null : around(rectAt(entry, placeOf(entry, tried).centre, held.turn)), fits ? TINT.fits : TINT.no);
    } else {
      const prop = picked && propOf(picked);
      hall.propLooks.mark(prop ? around(rectOf(prop)) : null, TINT.picked);
    }
  }

  /**
   * Each prop's spot on the screen (an empty mark at its middle – where the tests find it; data-at = 'gone' when it is
   * taken away).
   */
  function placeSpots() {
    for (const el of spots) {
      const prop = propOf(el.dataset.prop);
      el.dataset.at = prop ? 'here' : 'gone';
      if (!prop) continue;
      const { centre } = placeOf(entryOf(prop.id), prop);
      screen.set(centre[0], 1, centre[1]).project(camera);
      el.style.setProperty('--x', `${(screen.x + 1) / 2 * innerWidth}px`);
      el.style.setProperty('--y', `${(1 - screen.y) / 2 * innerHeight}px`);
    }
  }

  /** The turn and bin buttons by the picked prop (above it on the screen), or hidden. */
  function placePick() {
    const prop = picked && !press?.dragging ? propOf(picked) : null;
    pick.hidden = !prop;
    if (!prop) return;
    const { centre } = placeOf(entryOf(prop.id), prop);
    screen.set(centre[0], 2, centre[1]).project(camera);
    const x = Math.min(Math.max((screen.x + 1) / 2 * innerWidth, 110), innerWidth - 110);
    const y = Math.min(Math.max((1 - screen.y) / 2 * innerHeight - 100, 70), innerHeight - 200);
    pick.style.setProperty('--x', `${x}px`);
    pick.style.setProperty('--y', `${y}px`);
  }

  /** Close the mode: the camera back as he had it, the squares stop glowing, and the game makes his hall. */
  function close() {
    if (!editing) return;
    editing = null;
    picked = armed = '';
    press = held = shaking = null;
    root.classList.remove('on');
    layer.classList.remove('arranging');
    hall.propLooks.grid(0);
    hall.propLooks.mark(null);
    camera.fov = lensBefore;
    camera.updateProjectionMatrix();
    orbit.place(orbit.controls.target.clone().add(eyeBefore));
    play('success');
    onDone();
  }

  return /** @satisfies {Sealed} */ ({
    /** True while he arranges. */
    get isOpen() { return !!editing; },
    /** Open the mode on his hall as saved: the camera rises over the hall, the squares glow, Hannes says what to do. */
    open() {
      editing = createArrangement(table, blocked, store.props, store.tier);
      picked = armed = '';
      wasFull = !roomFor();                            // (a hall that is full as he comes in is not news)
      eyeBefore = camera.position.clone().sub(orbit.controls.target);
      lensBefore = camera.fov;
      camera.fov = Math.max(VIEW.lens, 2 * Math.atan(Math.tan(VIEW.across * Math.PI / 360) / camera.aspect) * 180 / Math.PI);
      camera.updateProjectionMatrix();
      orbit.controls.target.copy(VIEW.target);
      orbit.follow(VIEW.target);
      orbit.place(VIEW.target.clone().add(VIEW.eye));
      root.classList.add('on');
      layer.classList.add('arranging');
      hall.propLooks.grid(1);
      refresh();
      play('chime');
      hannes.say('info', 'arrangeHello', { icon: 'arrange' });
    },
    close,
    /** Every frame while open (dt: seconds since the last one): the toys where his hall has them, the floor's box, the buttons by the picked prop. */
    frame(dt) {
      if (!editing) return;
      if (shaking && (shaking.t += dt) >= SHAKE.time) shaking = null;
      if (press?.dragging && !press.prop) slide();
      overBinNow = bin.classList.contains('hot');
      drawToys();
      markFloor();
      placeSpots();
      placePick();
    },
    /** Take its buttons off the page and stop listening (the test drive is ending). */
    remove() {
      removeEventListener('pointerdown', down, { capture: true });
      tray.removeEventListener('pointerdown', downOnTile);
      removeEventListener('pointermove', moved);
      removeEventListener('pointerup', up);
      removeEventListener('pointercancel', cancel);
      root.remove();
    },
  });
}
