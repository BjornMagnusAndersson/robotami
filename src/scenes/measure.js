// @ts-check
/* ---------------------------------------------------------------
   The measuring tools in the test hall (LEARNING.md chapter 0, §4):
   real toys he can see, our own chunky shiny designs.
   - Málband (the tape): after a drive, a candy-yellow tape case
     drops onto the floor beside where the robot's front stood and its
     tape unrolls along the floor to beside where the front stopped –
     black marks for every square and a number popping up over each
     (1, 2, 3 … with a rising note), the count on the screen. Short
     gold lines show where the front was and where it stopped. When
     the robot moves off again the tape zips back.
   - The flag (the tape lesson's guess): he puts it on the floor where
     he thinks the robot will stop; once measured, a dashed line joins
     it to where the front really stopped (no score – how near it was
     is just there to see).
   - Skeiðklukka (the stopwatch): its own course left of the start
     pad (the robot starts there while the stopwatch is out): glowing
     arrows on the floor flowing from the start to a chequered finish
     line, a big candy-red stopwatch on a stand at the line's end. Its face – and the clock on the screen – fills a ring of ten
     parts (a second each) as it runs: it starts as the robot moves off
     and stops by itself as its front crosses the line (a ding, the
     line flashes); the last run stays as a gold mark. Its stand is
     solid while it is out (a physics box: src/scenes/testdrive.js).
   - Hallaborð and Hallamælir (the tilt table and its tilt meter,
     src/scenes/tilt.js): the table turning as the physics turns it
     (src/sim/tilt.js – the test drive adds it to the world while it is
     out), its gauge reading the slope; a note for every notch it
     passes, a clunk as the robot tips (the gauge keeps a ruby mark
     there), the notch on the screen.
   The sums are src/sim/measure.js and src/sim/tilt.js – the same ones
   the lesson checks use – fed the hall's look after every physics
   step; this file only shows them. Drawing only: nothing here moves
   the physics.
   --------------------------------------------------------------- */
import { BoxGeometry, CircleGeometry, Color, Group, Mesh, MeshStandardNodeMaterial, PlaneGeometry, Vector3 } from 'three/webgpu';
import { uniform, uv, positionLocal, positionWorld, float, abs, fract, step, length, atan, mix, max, color, vec2, smoothstep, sin, cos } from 'three/tsl';
import { roundBox, roundCylinder, cylinder, sheet, ring, ball, at, release } from '../gfx/shapes.js';
import { gem, metal, rubber, glow, waving } from '../gfx/paint.js';
import { overlay, CYAN, AMBER } from '../gfx/holo.js';
import { ink, toLine } from '../gfx/lines.js';
import { motionTime } from '../gfx/motion.js';
import { createTape, createStopwatch, frontOf, shownSeconds, SQUARE } from '../sim/measure.js';
import { createTiltMeter } from '../sim/tilt.js';
import { createTableLooks } from './tilt.js';
import { play, NOTES } from '../core/sound.js';

const TAPE = { width: 0.85, thick: 0.05, aside: 0.9, speed: 6, slowest: 3, zip: 0.35 };   // the tape: units wide, thick; how far beside the robot; unrolls at units/s, at most seconds; zips back in seconds
const CASE = 1.3;                        // the tape case's size (its shape is drawn for 1; the robot is ~6 units wide)
const DROP = 0.35;                       // seconds the tape case takes to drop in
const SCALE = [NOTES.C5, NOTES.D5, NOTES.E5, NOTES.F5, NOTES.G5, NOTES.A5, NOTES.B5, NOTES.C6];   // the notes the squares count up on
const RING = 10;                         // seconds once round the stopwatch's face
const CLOCK = { y: 3.5, r: 1.35, tilt: 0.18, press: 0.12 };   // the stopwatch on its stand: its middle's height, radius, lean back, how far its button goes in
const LINE = { width: 0.9, beacon: 0.4 };   // the finish line: how wide; the beacon puck past its right end
const RUNWAY = { width: 3.4, from: 5, to: 1.6, every: 2.6, speed: 2.2 };   // the arrows to the line: how wide; from this far ahead of the course's start to this far short of the line; one every … units, flowing at units/s
const FLAG = { pole: 3, cloth: 1.3, lift: 0.7, ring: 0.9 };   // the flag: pole height, cloth length, how high it floats while dragged, its floor ring
const EDGE = 24;                         // the flag stays on the driving floor (within this of the middle, units)
const FLASH = 4;                         // how quickly a flash fades (per second)

let looks = null;                        // the tools' own materials and their uniforms: made once for the whole game

/** The tape's paint: candy-yellow steel, a black mark across it every square and a short one every half, black edges. */
function tapePaint(shown) {
  const d = positionLocal.x.mul(shown), z = positionLocal.z.div(TAPE.width / 2);       // along the tape (units from its zero), across it (−1 … 1)
  const squares = ink(toLine(d, SQUARE, 0), 0.06);
  const halves = ink(toLine(d, SQUARE / 2, 0), 0.035).mul(step(0.2, z));
  const edges = ink(abs(z).sub(0.86), 0.06);
  const every = step(0.5, fract(d.div(2 * SQUARE)));                                  // every other square a deeper yellow
  const m = new MeshStandardNodeMaterial({ metalness: 0.35, roughness: 0.3 });
  m.colorNode = mix(mix(color(0xffcc1f), color(0xf3ac00), every.mul(0.45)), color(0x121316), max(squares, max(halves, edges)));
  m.emissiveNode = color(0xffb300).mul(float(0.12).mul(float(1).sub(max(squares, edges))));
  return m;
}

/** The flag's line: a flat glowing line of `tint` dashes running along it (`len`: its length in units, a uniform). */
function dashed(tint, len) {
  const d = uv().x.mul(len), dash = step(0.45, fract(d.div(0.7).sub(motionTime.mul(0.8))));
  const across = ink(abs(uv().y.sub(0.5)), 0.32);
  return overlay(color(tint), dash.mul(across).mul(0.95));
}

/** A ring of light on the floor (round the flag, where the front stopped): a bright rim and a soft fill. */
function floorRing(tint, power) {
  const r = length(uv().sub(0.5).mul(2));
  const rim = ink(r.sub(0.86), 0.06), fill = smoothstep(1, 0.2, r).mul(0.18);
  return overlay(tint, rim.mul(1.4).add(fill).mul(step(r, 1)).mul(power));
}

/**
 * The course's arrows: amber arrow heads (Vs pointing along +X, the way to the line) flowing towards the finish line,
 * soft at both ends, on a strip `len` units long (its picture coordinates running along it).
 */
function runwayPaint(len) {
  const d = uv().x.mul(len), across = abs(uv().y.sub(0.5)).mul(RUNWAY.width);              // along (units from the start end), across (units from the middle)
  const along = fract(d.sub(motionTime.mul(RUNWAY.speed)).div(RUNWAY.every)).mul(RUNWAY.every);
  const vee = ink(abs(along.sub(RUNWAY.every / 2).add(across.mul(0.75))), 0.2).mul(step(across, RUNWAY.width / 2 - 0.2));
  const ends = smoothstep(0, 2.5, d).mul(smoothstep(len, len.sub(1.5), d));
  return overlay(color(AMBER), vee.mul(ends).mul(0.85));
}

/** The finish line's paint: a glossy black-and-white chequer that flashes gold as a robot crosses it. */
function chequerPaint(flash) {
  const p = positionWorld.xz.div(LINE.width / 2), check = abs(step(0.5, fract(p.x.mul(0.5))).sub(step(0.5, fract(p.y.mul(0.5)))));
  const m = new MeshStandardNodeMaterial({ metalness: 0.1, roughness: 0.22 });
  m.colorNode = mix(color(0x16181c), color(0xf2f4f6), check);
  m.emissiveNode = color(AMBER).mul(flash.mul(2.5)).add(color(0xffffff).mul(check.mul(0.06)));
  return m;
}

/**
 * The stopwatch's face (a disc, its picture coordinates 0–1): dark glass with ten ring parts round it that light gold
 * as the time fills them (`fill`, 0–1 of RING seconds), tick marks, the hand at the fill, a gold dot where the last
 * run stopped (`last`, −1: none) and a flash as it stops.
 */
function facePaint(fill, last, flash) {
  const c = uv().sub(0.5).mul(2), r = length(c);
  const turn = fract(atan(c.x, c.y.add(1e-4)).div(Math.PI * 2).add(1));               // 0 at twelve o'clock, round clockwise
  const part = fract(turn.mul(RING));
  const band = step(0.55, r).mul(step(r, 0.78)).mul(step(0.05, part)).mul(step(part, 0.95));
  const lit = band.mul(step(turn, fill)), dim = band.sub(lit);
  const edge = float(0.5).sub(abs(part.sub(0.5))).mul(r.mul(Math.PI * 2 / RING));     // how far round to the nearest second's mark (units of the face)
  const ticks = ink(edge, 0.03).mul(step(0.84, r)).mul(step(r, 0.95));
  const angle = fill.mul(Math.PI * 2), along = c.x.mul(sin(angle)).add(c.y.mul(cos(angle)));
  const hand = ink(c.x.mul(cos(angle)).sub(c.y.mul(sin(angle))), 0.03).mul(step(-0.12, along)).mul(step(along, 0.74));
  const hub = step(r, 0.09);
  const mark = vec2(sin(last.mul(Math.PI * 2)), cos(last.mul(Math.PI * 2))).mul(0.9);
  const dot = step(length(c.sub(mark)), 0.07).mul(step(0, last));
  const m = new MeshStandardNodeMaterial({ metalness: 0, roughness: 0.12 });
  m.colorNode = color(0x0a1422);
  m.emissiveNode = color(AMBER).mul(lit.mul(3).add(hand.mul(2.4)).add(hub.mul(2)).add(dot.mul(3)).add(flash.mul(0.6)))
    .add(color(CYAN).mul(dim.mul(0.35).add(ticks.mul(1.4))));
  return m;
}

/** The tools' materials and their uniforms, made the first time they are needed. */
function looksOnce() {
  if (looks) return looks;
  const shown = uniform(0), lineLen = uniform(1), fill = uniform(0), last = uniform(-1), flash = uniform(0), lineFlash = uniform(0);
  const flagTint = uniform(new Color(CYAN)), flagPower = uniform(0), stopTint = uniform(new Color(AMBER)), stopPower = uniform(0);
  const runLen = uniform(1);
  looks = {
    shown, lineLen, fill, last, flash, lineFlash, flagTint, flagPower, stopTint, stopPower, runLen,
    tape: tapePaint(shown),
    witness: overlay(color(AMBER), float(0.85)),
    guess: dashed(0xffe08a, lineLen),
    flagRing: floorRing(flagTint, flagPower),
    stopRing: floorRing(stopTint, stopPower),
    chequer: chequerPaint(lineFlash),
    face: facePaint(fill, last, flash),
    runway: runwayPaint(runLen),
  };
  return looks;
}

/** A flat mesh lying on the floor, `w` along its x and `d` along its z, its picture coordinates running along x. */
function flat(w, d, material) {
  const m = new Mesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), material);
  m.scale.set(w, 1, d);
  m.castShadow = m.receiveShadow = false;
  return m;
}

/**
 * The tape case (its mouth at the group's middle, the tape coming out along +X): a candy-yellow body with a black
 * rubber grip, chrome hubs on its sides, a ruby lock button on top and a chrome belt clip at the back.
 */
function tapeCase() {
  const g = new Group();
  g.add(at(roundBox(1.5, 1.6, 1.25, gem('citrine'), 0.4), -0.8, 0.85, 0));
  g.add(at(roundBox(1.58, 0.42, 1.33, rubber(), 0.16, 2), -0.8, 0.28, 0));
  for (const s of [-1, 1]) {
    g.add(at(roundCylinder(0.5, 0.1, metal('chrome'), 0.04), -0.8, 0.95, s * 0.66, Math.PI / 2));
    g.add(at(roundCylinder(0.16, 0.08, gem('ruby'), 0.03), -0.8, 0.95, s * 0.72, Math.PI / 2));
  }
  g.add(at(roundBox(0.5, 0.24, 0.5, gem('ruby'), 0.09, 2), -0.5, 1.72, 0));
  g.add(at(roundBox(0.12, 0.9, 0.62, metal('chrome'), 0.05, 2), -1.6, 0.95, 0));
  g.add(at(roundBox(0.1, 0.22, 0.86, rubber(), 0.04, 2), -0.04, 0.16, 0));
  g.scale.setScalar(CASE);
  return g;
}

/** The hook at the tape's end: a little bent steel tab standing up. */
function tapeHook() {
  const g = new Group();
  g.add(at(roundBox(0.32, 0.06, TAPE.width + 0.1, metal('steel'), 0.02, 2), -0.12, TAPE.thick + 0.03, 0));
  g.add(at(roundBox(0.07, 0.45, TAPE.width + 0.1, metal('steel'), 0.03, 2), 0.02, 0.24, 0));
  return g;
}

/** The flag: a ruby cloth (a marker flag, like on a golf green) on a chrome pole, a gold ball on top, a heavy ruby base. */
function flagToy() {
  const g = new Group(), cloth = new Group();
  g.add(at(roundCylinder(0.5, 0.24, gem('ruby'), 0.08), 0, 0.12, 0));
  g.add(at(cylinder(0.075, FLAG.pole, metal('chrome'), 16), 0, 0.2 + FLAG.pole / 2, 0));
  g.add(at(ball(0.19, metal('gold')), 0, FLAG.pole + 0.3, 0));
  cloth.add(sheet(0.06, 0.95, FLAG.cloth, waving('ruby', FLAG.cloth)));
  g.add(at(cloth, 0, FLAG.pole - 0.35, -FLAG.cloth / 2 - 0.05));
  return g;
}

/**
 * The stopwatch on its stand, facing +Z: a gunmetal foot and a chrome post; the watch a thick candy-red disc with a
 * chrome bezel, the face (facePaint), a chrome crown with a gold button on top (`button`, pressed as it starts and
 * stops) and two chrome side buttons.
 */
function stopwatch(face) {
  const g = new Group(), watch = new Group(), button = new Group();
  g.add(at(roundCylinder(1.05, 0.3, metal('gunmetal'), 0.1), 0, 0.15, 0));
  g.add(at(cylinder(0.2, 2, metal('chrome'), 24), 0, 1.3, 0));
  g.add(at(roundCylinder(0.4, 0.28, metal('gunmetal'), 0.08), 0, 2.3, 0));
  watch.add(at(roundCylinder(CLOCK.r, 0.72, gem('ruby'), 0.26, 48), 0, 0, 0, Math.PI / 2));
  watch.add(at(ring(CLOCK.r - 0.13, 0.1, metal('chrome')), 0, 0, 0.36, Math.PI / 2));
  const dial = new Mesh(new CircleGeometry(CLOCK.r - 0.2, 64), face);
  dial.position.z = 0.37;
  watch.add(dial);
  watch.add(at(cylinder(0.14, 0.4, metal('chrome'), 16), 0, CLOCK.r + 0.12, 0));
  button.add(at(roundCylinder(0.32, 0.22, metal('chrome'), 0.07), 0, 0, 0));
  button.add(at(roundCylinder(0.2, 0.14, gem('citrine'), 0.05), 0, 0.16, 0));
  watch.add(at(button, 0, CLOCK.r + 0.38, 0));
  for (const s of [-1, 1]) watch.add(at(roundBox(0.24, 0.3, 0.3, metal('chrome'), 0.08, 2), s * 0.98, 0.98, 0, 0, 0, -s * 0.78));
  watch.rotation.x = -CLOCK.tilt;
  g.add(at(watch, 0, CLOCK.y, 0));
  return { group: g, button };
}

/**
 * The stopwatch's course (`finish`: { z, x: [from, to], clock: [x, z], start: { pos, yaw } } – LAYOUT.finish in
 * src/scenes/hall.js): the arrows on the floor from the start to the line, the chequered strip across the floor, a
 * glowing gold puck past its left end, and the stopwatch at its right end turned to face the start.
 */
function finishLine(finish, L) {
  const g = new Group(), [x0, x1] = finish.x, len = x1 - x0, { pos: [sx, , sz], yaw } = finish.start;
  const wx = Math.sin(yaw), wz = Math.cos(yaw), from = RUNWAY.from, to = (finish.z - sz) / wz - RUNWAY.to;   // (the way runs along z)
  const runway = flat(1, RUNWAY.width, L.runway);
  runway.geometry.translate(0.5, 0, 0);
  runway.position.set(sx + wx * from, 0.03, sz + wz * from);
  runway.rotation.y = Math.atan2(-wz, wx);
  runway.scale.x = to - from;
  L.runLen.value = to - from;
  g.add(runway);
  const strip = new Mesh(new BoxGeometry(len, 0.04, LINE.width), L.chequer);
  strip.position.set((x0 + x1) / 2, 0.02, finish.z);
  strip.receiveShadow = true;
  g.add(strip);
  g.add(at(roundCylinder(0.38, 0.1, glow(AMBER, 3), 0.04), x0 - LINE.beacon, 0.05, finish.z));
  const watch = stopwatch(L.face), [cx, cz] = finish.clock;
  watch.group.position.set(cx, 0, cz);
  watch.group.rotation.y = Math.atan2(sx - cx, sz - cz);
  g.add(watch.group);
  return { group: g, button: watch.button };
}

/**
 * The measuring tools for a robot in the hall. hall = the test hall (its scene and LAYOUT: finish, spawn), built = the
 * robot as built, camera = the hall's camera (to put the flag where his finger points), ui = the tools' screen pieces
 * (src/ui/measure.js), toScreen(p, out) = a world point's screen spot (null: behind the camera), calm() = true with
 * calm motion (the tape unrolls at once). Returns { see(look), frame(dt, tick), set(tools, lesson), reset(), flag(x,
 * y, planted), askFlag(done), toggle(key, mode), isOut(key), spot(name, at), shown, meshes, ui, dispose() } (see each).
 * @param {{ hall: any, built: Built, camera: any, ui: ReturnType<typeof import('../ui/measure.js').createMeasureUI>,
 *   toScreen: (p: Vector3, out: { x: number, y: number }) => ({ x: number, y: number } | null), calm: () => boolean }} options
 */
export function createMeasure({ hall, built, camera, ui, toScreen, calm }) {
  const L = looksOnce(), { side } = frontOf(built), group = new Group();
  // the tape: the case, the ribbon (1 unit long, laid along +X from the case's mouth; stretched to the length shown),
  // its hook, and the two witness lines from the tape to where the front was and stopped
  const tapeRoot = new Group(), box = tapeCase(), hook = tapeHook();
  const ribbon = new Mesh(new BoxGeometry(1, TAPE.thick, TAPE.width).translate(0.5, TAPE.thick / 2 + 0.01, 0), L.tape);
  ribbon.receiveShadow = true;
  const witnesses = [flat(0.12, 1, L.witness), flat(0.12, 1, L.witness)];
  tapeRoot.add(box, ribbon, hook, ...witnesses);
  // the flag, its ring, the ring where the front stopped and the dashed line between them
  const flag = flagToy(), flagRing = flat(2 * FLAG.ring, 2 * FLAG.ring, L.flagRing), stopRing = flat(1.6, 1.6, L.stopRing);
  const guessLine = new Mesh(new PlaneGeometry(1, 0.28).translate(0.5, 0, 0).rotateX(-Math.PI / 2), L.guess);
  guessLine.castShadow = guessLine.receiveShadow = false;
  const finish = finishLine(hall.finish, L), table = createTableLooks(hall.table);
  group.add(tapeRoot, flag, flagRing, stopRing, guessLine, finish.group, table.group);
  for (const o of [tapeRoot, flag, flagRing, stopRing, guessLine, finish.group]) o.visible = false;
  hall.scene.add(group);
  const meshes = [];
  group.traverse(o => { if (/** @type {any} */ (o).isMesh) meshes.push(o); });

  // what is out, and what it measures
  const out = { tape: false, clock: /** @type {'ring' | 'seconds' | null} */ (null), table: false };
  let lesson = false;                                      // a lesson set the tools out (no kit buttons; the tape measures from the start)
  let tape = createTape(), watch = createStopwatch(hall.finish);
  let last = null;                                         // the last look (where the robot's front is now)
  let start = null;                                        // where the front stood at the start of the visit ({ x, z })
  let flagAt = null;                                       // where the flag stands ({ x, z }), or null
  let asking = null;                                       // the lesson waits for the flag: called with the squares to it
  let before = null;                                       // the run before this one, in seconds (the face's gold mark), or null
  let run = null;                                          // the stopwatch's run that ended last, in seconds (null: none yet)
  // the tape as shown: its zero, way and length (units), how much of it is out (units), unrolling or zipping back
  const shown = { from: new Vector3(), to: new Vector3(), way: new Vector3(), len: 0, out: 0, drop: 0, state: 'away', count: 0, sgn: 1 };
  const p = new Vector3(), ray = new Vector3(), over = new Vector3();
  /** @type {({ x: number, y: number } | null)[]} */
  const numbers = [];                                      // the screen spots of the tape's numbers (filled again every frame)
  const spots = [];                                        // their own { x, y } objects, kept from frame to frame
  let press = 0;                                           // the stopwatch's button: how far in (eases out again)
  let meter = createTiltMeter();                           // the tilt meter's sums (src/sim/tilt.js)
  let tipped = null;                                       // the notch the last robot tipped at on the table (the gauge's ruby mark), or null
  let notch = 0;                                           // the notch the table was at last step (a note as it passes the next)

  /** Put the tape away at once (nothing shown), and its numbers and count off the screen. */
  function tapeAway() {
    shown.state = 'away';
    tapeRoot.visible = stopRing.visible = guessLine.visible = false;
    ui.clear();
  }

  /**
   * The tape has measured: lay it out from where the front was (`from`) to where it stopped (`to`), beside the way the
   * robot went – on the camera's side, so the robot doesn't hide it – and start unrolling it.
   */
  function lay(from, to) {
    shown.way.set(to.x - from.x, 0, to.z - from.z);
    shown.len = shown.way.length();
    if (shown.len < 1e-3) shown.way.set(Math.sin(hall.spawn.yaw), 0, Math.cos(hall.spawn.yaw)); else shown.way.divideScalar(shown.len);
    const across = new Vector3(-shown.way.z, 0, shown.way.x);   // the tape's own +Z
    shown.sgn = Math.sign(across.dot(p.set(camera.position.x - from.x, 0, camera.position.z - from.z))) || 1;
    const aside = side + TAPE.aside;
    shown.from.set(from.x, 0, from.z).addScaledVector(across, shown.sgn * aside);
    shown.to.set(to.x, 0, to.z).addScaledVector(across, shown.sgn * aside);
    tapeRoot.position.copy(shown.from);
    tapeRoot.rotation.y = Math.atan2(-shown.way.z, shown.way.x);
    for (const [i, x] of [[0, 0], [1, shown.len]]) {
      witnesses[i].scale.set(0.12, 1, aside);
      witnesses[i].position.set(x, 0.03, -shown.sgn * aside / 2);
    }
    Object.assign(shown, { out: 0, drop: 0, state: 'unroll', count: 0 });
    tapeRoot.visible = true;
    stopRing.position.set(to.x, 0.03, to.z);
    stopRing.visible = false;
    guessLine.visible = false;
  }

  /** Every frame while the tape unrolls or zips back: how much is out, its numbers, its count and notes. */
  function unroll(dt) {
    if (shown.state === 'away') return;
    shown.drop = Math.min(1, shown.drop + dt / DROP);
    if (shown.state === 'unroll' && shown.drop >= 1) {
      const speed = calm() ? Infinity : Math.max(TAPE.speed, shown.len / TAPE.slowest);
      shown.out = Math.min(shown.len, shown.out + speed * dt);
      const passed = Math.floor(shown.out / SQUARE);
      while (shown.count < passed) {
        shown.count++;
        play('note', 0.5, SCALE[(shown.count - 1) % SCALE.length]);
        ui.tape(shown.count);
      }
      if (shown.out >= shown.len) measuredShown();
    } else if (shown.state === 'zip') {
      shown.out = Math.max(0, shown.out - (shown.len / TAPE.zip) * dt);
      if (shown.out <= 0) tapeAway();
    }
    // the case drops in with a little bounce; the ribbon and hook follow how much is out
    const k = shown.drop, bounce = k < 1 ? (1 - k) * 2.2 - Math.sin(k * Math.PI) * 0.15 : 0;
    box.position.y = Math.max(0, bounce);
    ribbon.scale.x = Math.max(1e-3, shown.out);
    L.shown.value = ribbon.scale.x;
    hook.position.x = shown.out;
    witnesses[1].visible = shown.state === 'done';
    numbers.length = shown.count;
    for (let i = 0; i < shown.count; i++) {
      spots[i] ??= { x: 0, y: 0 };
      numbers[i] = toScreen(over.copy(shown.way).multiplyScalar((i + 1) * SQUARE).add(shown.from).setY(0.6), spots[i]);
    }
    if (shown.state !== 'away') ui.marks(numbers);
  }

  /** The tape is all out: the last note, the count stays; the flag's line to where the front stopped. */
  function measuredShown() {
    shown.state = 'done';
    play('chime', 0.8);
    ui.tape(shown.count);
    stopRing.visible = true;
    if (!flagAt) return;
    const dx = stopRing.position.x - flagAt.x, dz = stopRing.position.z - flagAt.z, len = Math.hypot(dx, dz);
    guessLine.position.set(flagAt.x, 0.035, flagAt.z);
    guessLine.rotation.y = Math.atan2(-dz, dx);
    guessLine.scale.set(Math.max(len, 1e-3), 1, 1);
    L.lineLen.value = len;
    guessLine.visible = len > 0.3;
  }

  /** The finish line and the stopwatch: shown (and the HUD clock) while the stopwatch is out. */
  function showClock() {
    finish.group.visible = !!out.clock;
    if (!out.clock) ui.clock(null, 0, null, false, 0);
  }

  /** The tilt table, flat, and its meter at 0: shown (and the HUD meter) while it is out. */
  function showTable() {
    meter = createTiltMeter();
    notch = 0;
    table.show(out.table);
    table.set(0, tipped);
    ui.tilt(out.table ? 0 : null, false);
  }

  /** One physics step's look on the tilt table: the plate turns, the meter counts its notches and sees the robot tip. */
  function seeTable(look) {
    const e = meter.see(look);
    if (e === 'tip') { tipped = meter.at; play('clunk', 1); }
    table.set(look.table, tipped);
    if (meter.notch === notch && e !== 'tip') return;
    if (meter.notch > notch) play('note', 0.4, SCALE[Math.min(meter.notch, SCALE.length) - 1]);
    notch = meter.notch;
    ui.tilt(meter.tipped ? meter.at : notch, meter.tipped);
  }

  /** The floor spot under screen point (x, y), or null when it isn't on the driving floor. */
  function floorAt(x, y) {
    p.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2, 0.5).unproject(camera);
    ray.copy(p).sub(camera.position).normalize();
    if (ray.y > -1e-3) return null;
    const t = -camera.position.y / ray.y, fx = camera.position.x + ray.x * t, fz = camera.position.z + ray.z * t;
    return Math.abs(fx) <= EDGE && Math.abs(fz) <= EDGE ? { x: fx, z: fz } : null;
  }

  /** Stand the flag at floor spot `at` ({ x, z }), floating (while dragged) or down on the floor. */
  function standFlag(spotOn, floating) {
    flag.visible = flagRing.visible = !!spotOn;
    if (!spotOn) return;
    flag.position.set(spotOn.x, floating ? FLAG.lift : 0, spotOn.z);
    flag.rotation.set(0, Math.atan2(spotOn.z - camera.position.z, camera.position.x - spotOn.x), floating ? 0.12 : 0);   // its cloth broadside to the camera
    flagRing.position.set(spotOn.x, 0.03, spotOn.z);
    L.flagTint.value.set(floating ? CYAN : AMBER);
    L.flagPower.value = floating ? 1 : 0.8;
  }

  return /** @satisfies {Sealed} */ ({
    /** Every mesh of the tools (made ready with the hall, so the first tape shows at once). */
    meshes,

    /** Their screen pieces (src/ui/measure.js). */
    ui,

    /** True while a tool is out (the test drive reads the look every step then). */
    get shown() { return out.tape || !!out.clock || out.table; },

    /**
     * Which tools are out for this visit: `tools` ({ tape, clock, table }; a lesson's – or, in free play, the ones he has put
     * out with the kit buttons); lesson = a lesson set them (the tape measures from the start; no kit buttons).
     * @param {Tools} tools
     * @param {boolean} inLesson
     */
    set(tools, inLesson) {
      out.tape = !!tools.tape;
      out.clock = tools.clock ?? null;
      out.table = !!tools.table;
      lesson = inLesson;
      tape = createTape({ fromStart: lesson });
      watch = createStopwatch(hall.finish);
      before = run = null;
      start = last = flagAt = null;
      asking = null;
      flag.visible = flagRing.visible = false;
      ui.flag(false);
      tapeAway();
      showClock();
      tipped = null;
      showTable();
    },

    /**
     * "Start again": the robot is back where it starts – the tape rolls up, the stopwatch waits at 0 (the flag stays), the
     * tilt table lies flat (its gauge keeps the mark where the last robot tipped).
     */
    reset() {
      tape.reset();
      watch.reset();
      start = last = null;
      tapeAway();
      if (out.table) showTable();
    },

    /** One physics step's look (only while a tool is out): the tape and the stopwatch follow the robot. @param {HallLook} look */
    see(look) {
      last = look;
      start ??= { x: look.fx, z: look.fz };
      if (out.tape) {
        const e = tape.see(look);
        if (e === 'off' && shown.state !== 'away') { Object.assign(shown, { state: 'zip', count: 0 }); stopRing.visible = guessLine.visible = false; ui.clear(); }
        if (e === 'measured' && tape.squares >= 1) lay(tape.from, tape.to);
      }
      if (out.clock) {
        const e = watch.see(look);
        if (e === 'go') { play('blip', 0.8); press = 1; before = run; }
        if (e === 'stop') { play('chime', 1); press = 1; L.flash.value = L.lineFlash.value = 1; run = watch.seconds(look.tick); }
      }
      if (out.table) seeTable(look);
    },

    /** Every drawn frame (dt: real seconds; tick: the physics step now, with the part since). */
    frame(dt, tick) {
      unroll(dt);
      if (out.clock) {
        const s = watch.seconds(tick);
        L.fill.value = Math.min(s / RING, 1);
        L.last.value = before === null ? -1 : Math.min(before / RING, 1);
        ui.clock(out.clock, s, before, watch.state === 'run', shownSeconds(s));
        L.flash.value *= Math.exp(-FLASH * dt);
        L.lineFlash.value *= Math.exp(-FLASH * dt);
        press = Math.max(0, press - dt * 6);
        finish.button.position.y = CLOCK.r + 0.38 - CLOCK.press * Math.min(1, press * 2);
      }
    },

    /**
     * The lesson asks where he thinks the robot will stop: the flag button shows; once he puts the flag on the floor,
     * done(squares) is told how many squares (the nearest whole) it stands from the robot's front.
     * @param {(squares: number) => void} done
     */
    askFlag(done) {
      asking = done;
      flagAt = null;
      ui.flag(true);
    },

    /**
     * The flag is over screen point (x, y) (null: it went back to its button): floating while dragged; planted – down
     * on the floor there, and the guess is made (a spot off the floor: the flag goes back to its button).
     * @param {number | null} x
     * @param {number | null} y
     * @param {boolean} planted
     */
    flag(x, y, planted) {
      const spotOn = x === null ? null : floorAt(x, y);
      if (!planted) { standFlag(spotOn, true); return; }
      if (!spotOn || !asking) { standFlag(null, false); return; }
      standFlag(spotOn, false);
      play('clunk', 0.8);
      flagAt = spotOn;
      ui.flag(false);
      const from = start ?? (last ? { x: last.fx, z: last.fz } : { x: hall.spawn.pos[0], z: hall.spawn.pos[2] });
      const done = asking;
      asking = null;
      done(Math.round(Math.hypot(spotOn.x - from.x, spotOn.z - from.z) / SQUARE));
    },

    /**
     * Free play: put a tool out or away (a kit button) – shown from now on. The stopwatch and the tilt table each give
     * the robot its own start, so one of them out puts the other away.
     * @param {'tape' | 'clock' | 'table'} key
     * @param {'ring' | 'seconds'} [mode]
     */
    toggle(key, mode = 'ring') {
      const on = !out[key];
      if (key === 'tape') { out.tape = on; tape = createTape(); if (!on) tapeAway(); }
      const clock = key === 'clock' ? on : !(key === 'table' && on) && !!out.clock, tilt = key === 'table' ? on : !(key === 'clock' && on) && out.table;
      if (clock !== !!out.clock) { out.clock = clock ? mode : null; watch = createStopwatch(hall.finish); before = run = null; showClock(); }
      if (tilt !== out.table) { out.table = tilt; showTable(); }
      start = null;
      play(out[key] ? 'pop' : 'blip', 0.7);
    },

    /** Is tool `key` out now? @param {'tape' | 'clock' | 'table'} key */
    isOut: key => !!out[key],

    /**
     * Where Hannes points in the hall (a lesson step's `point: 'hall:<name>'`): 'finish' – the finish line's right end,
     * by the stopwatch (its middle is under Hannes's message on some iPads, and he doesn't point under his own
     * message), 'flag' – the flag standing on the floor, 'table' – the tilt meter's gauge. The world spot (written into
     * `at`), or null while it isn't there.
     * @param {string} name
     * @param {Vector3} at
     */
    spot(name, at) {
      if (name === 'finish' && out.clock) return at.set(hall.finish.x[1] - 1, 0.3, hall.finish.z);
      if (name === 'flag' && flagAt) return at.set(flagAt.x, FLAG.pole * 0.6, flagAt.z);
      if (name === 'table' && out.table) return table.spot(at);
      return null;
    },

    /** Take the tools out of the hall for good. */
    dispose() {
      ui.remove();
      hall.scene.remove(group);
      release(group);
    },
  });
}
