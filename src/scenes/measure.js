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
   - The flag (the tape lesson's): Hannes's flag drops onto the floor
     the lesson's squares ahead of the robot's front as he comes in –
     a little fall, a thunk and a ring of light; he guesses how far it
     is, and drives to it; once
     measured, a dashed line joins it to where the front really
     stopped (no score – how near it was is just there to see).
   - Skeiðklukka (the stopwatch): its own course left of the start
     pad (the robot starts there while the stopwatch is out): glowing
     arrows on the floor flowing from the start to a chequered finish
     line, a big candy-red stopwatch on a stand at the line's end (a
     lesson may lay the line nearer or further: set's `course`). Its face – and the clock on the screen – fills a ring of ten
     parts (a second each) as it runs: it starts as the robot moves off
     and stops by itself as its front crosses the line (a ding, the
     line flashes); the last run stays as a gold mark. Its stand is
     solid while it is out (a physics box: src/scenes/testdrive.js).
   - Fallturn (the drop tower, src/scenes/drop.js): its balls where the
     physics has them (src/sim/drop.js – the test drive adds it to the
     world while it is out), a clunk as they land; on the screen a fall
     bar per world.
   - Vogin (the scale, src/scenes/scale.js): the dial's needle swings to
     the reading (src/sim/scale.js), the number on the screen.
   - Stökkmál (the jump tape): a jump off the jump ramp lays the tape
     out from the ramp's lip, at the lip's height, to over where the
     robot's nose came down (src/sim/jump.js), counting its squares as
     it unrolls; the next jump rolls it up.
   - The let-go line (Hemlunin, only in its lesson): a glowing amber
     striped line across the braking straight that flares as the
     robot's front crosses it – the moment to let go. The tape lies
     from where he let go to where the front stopped (src/sim/brake.js);
     on the next run a gold mark stays across the floor where the last
     one stopped (further or shorter: no counting needed). In the grip
     lesson a flag drops where each of its two slides stopped, side by
     side along the straight: the floor's, then the ice's.
   - The shade (Skugginn, only in the solar cell's lesson,
     src/scenes/shade.js): a dark sail on four posts over the braking
     straight, a dark pool on the floor where the light stops.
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
import { BoxGeometry, CircleGeometry, Group, Mesh, MeshStandardNodeMaterial, PlaneGeometry, Vector3 } from 'three/webgpu';
import { uniform, uv, positionLocal, positionWorld, float, abs, fract, step, length, atan, mix, max, color, vec2, smoothstep, sin, cos } from 'three/tsl';
import { roundBox, roundCylinder, cylinder, sheet, ring, ball, at, release } from '../gfx/shapes.js';
import { gem, metal, rubber, glow, waving } from '../gfx/paint.js';
import { overlay, CYAN, AMBER } from '../gfx/holo.js';
import { ink, toLine } from '../gfx/lines.js';
import { motionTime } from '../gfx/motion.js';
import { createTape, createStopwatch, frontOf, shownSeconds, SQUARE } from '../sim/measure.js';
import { createTiltMeter } from '../sim/tilt.js';
import { createTableLooks } from './tilt.js';
import { createTowerLooks } from './drop.js';
import { createScaleLooks } from './scale.js';
import { createShadeLooks } from './shade.js';
import { createStripLooks } from './playground.js';
import { createHillLooks } from './hill.js';
import { createWeigher } from '../sim/scale.js';
import { createJump } from '../sim/jump.js';
import { createBrake } from '../sim/brake.js';
import { createRoll } from '../sim/roll.js';
import { allow } from '../learn/allow.js';
import { STEP } from '../sim/world.js';
import { play, NOTES } from '../core/sound.js';

const TAPE = { width: 0.85, thick: 0.05, aside: 0.9, speed: 6, slowest: 3, zip: 0.35 };   // the tape: units wide, thick; how far beside the robot; unrolls at units/s, at most seconds; zips back in seconds
const CASE = 1.3;                        // the tape case's size (its shape is drawn for 1; the robot is ~6 units wide)
const DROP = 0.35;                       // seconds the tape case takes to drop in
const SCALE = [NOTES.C5, NOTES.D5, NOTES.E5, NOTES.F5, NOTES.G5, NOTES.A5, NOTES.B5, NOTES.C6];   // the notes the squares count up on
const GRIP_WINDOW = 12;                  // the grip lesson's let-go spots count this far either side of the middle between them (units)
const RING = 10;                         // seconds once round the stopwatch's face
const CLOCK = { y: 3.5, r: 1.35, tilt: 0.18, press: 0.12 };   // the stopwatch on its stand: its middle's height, radius, lean back, how far its button goes in
const LINE = { width: 0.9, beacon: 0.4 };   // the finish line: how wide; the beacon puck past its right end
const RUNWAY = { width: 3.4, from: 5, to: 1.6, every: 2.6, speed: 2.2 };   // the arrows to the line: how wide; from this far ahead of the course's start to this far short of the line; one every … units, flowing at units/s
const FLAG = { pole: 3, cloth: 1.3, size: 1.5, ring: 1.3, drop: 7, fall: 0.5, squash: 0.35 };   // the flag: pole height, cloth length (drawn at `size` – big enough to see across the hall), its floor ring; it falls from this high in this many seconds, then squashes and springs back in this many
const FLASH = 4;                         // how quickly a flash fades (per second)
const STARTS = ['clock', 'table', 'drop', 'scale', 'jump', 'hill'];   // the tools that give the robot its own start: one out at a time
const TAPES = ['tape', 'jump', 'hill']; // the tools that lay the one tape: one out at a time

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
 * The let-go line's paint (the braking straight): glossy dark with glowing amber stripes slanting across it, flaring up
 * as the robot's front crosses it (`flash`, 0–1) – the moment to let go.
 */
function letGoPaint(flash) {
  const p = positionWorld.xz, stripes = step(0.5, fract(p.x.add(p.y).mul(0.8)));
  const m = new MeshStandardNodeMaterial({ metalness: 0.1, roughness: 0.25 });
  m.colorNode = mix(color(0x16181c), color(AMBER), stripes);
  m.emissiveNode = color(AMBER).mul(flash.mul(3).add(0.5)).mul(stripes);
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
  const flagPower = uniform(0);
  const runLen = uniform(1), letGoFlash = uniform(0);
  looks = {
    shown, lineLen, fill, last, flash, lineFlash, flagPower, runLen, letGoFlash,
    tape: tapePaint(shown),
    witness: overlay(color(AMBER), float(0.85)),
    guess: dashed(0xffe08a, lineLen),
    flagRing: floorRing(color(AMBER), flagPower),
    stopRing: floorRing(color(AMBER), float(0.8)),
    chequer: chequerPaint(lineFlash),
    face: facePaint(fill, last, flash),
    runway: runwayPaint(runLen),
    letGo: letGoPaint(letGoFlash),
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
  g.scale.setScalar(FLAG.size);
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
 * The stopwatch's course (`finish`: { z, x: [from, to], clock: [x, z], start: { pos, yaw } } – courseAt in
 * src/scenes/hall.js): the arrows on the floor from the start to the line, the chequered strip across the floor, a
 * glowing gold puck past its left end, and the stopwatch at its right end turned to face the start. Returns { group,
 * button – the stopwatch's button, lay(finish) – move the line, its puck and stopwatch and the arrows to another line
 * of the same course }.
 */
function finishLine(finish, L) {
  const g = new Group(), [x0, x1] = finish.x, { pos: [sx, , sz], yaw } = finish.start;
  const wx = Math.sin(yaw), wz = Math.cos(yaw);
  const runway = flat(1, RUNWAY.width, L.runway);
  runway.geometry.translate(0.5, 0, 0);
  runway.position.set(sx + wx * RUNWAY.from, 0.03, sz + wz * RUNWAY.from);
  runway.rotation.y = Math.atan2(-wz, wx);
  const strip = new Mesh(new BoxGeometry(x1 - x0, 0.04, LINE.width), L.chequer);
  strip.receiveShadow = true;
  const puck = roundCylinder(0.38, 0.1, glow(AMBER, 3), 0.04), watch = stopwatch(L.face);
  g.add(runway, strip, puck, watch.group);

  /** Lay the line (and its puck and stopwatch) at `line`'s z, the arrows reaching to just short of it. */
  function lay(line) {
    const to = (line.z - sz) / wz - RUNWAY.to, [cx, cz] = line.clock;   // (the way runs along z)
    runway.scale.x = L.runLen.value = Math.max(1, to - RUNWAY.from);
    strip.position.set((x0 + x1) / 2, 0.02, line.z);
    puck.position.set(x0 - LINE.beacon, 0.05, line.z);
    watch.group.position.set(cx, 0, cz);
    watch.group.rotation.y = Math.atan2(sx - cx, sz - cz);
  }
  lay(finish);
  return { group: g, button: watch.button, lay };
}

/**
 * The braking straight's let-go line (`line`: { x, z: [from, to] } – LAYOUT.brake.line in src/scenes/hall.js): the
 * striped strip across the floor and a glowing gold puck past each end.
 */
function letGoLine(line, L) {
  const g = new Group(), [z0, z1] = line.z;
  const strip = new Mesh(new BoxGeometry(LINE.width, 0.04, z1 - z0), L.letGo);
  strip.position.set(line.x, 0.02, (z0 + z1) / 2);
  strip.receiveShadow = true;
  g.add(strip);
  for (const z of [z0 - LINE.beacon, z1 + LINE.beacon]) g.add(at(roundCylinder(0.38, 0.1, glow(AMBER, 3), 0.04), line.x, 0.05, z));
  return g;
}

/**
 * The measuring tools for a robot in the hall. hall = the test hall (its scene and LAYOUT: finish, spawn), built = the
 * robot as built, camera = the hall's camera (the flag turns its cloth to it), ui = the tools' screen pieces
 * (src/ui/measure.js), toScreen(p, out) = a world point's screen spot (null: behind the camera), calm() = true with
 * calm motion (the tape unrolls at once, the flag lands at once), tower() = the drop tower in the physics world while
 * it is out (src/sim/drop.js addDropTower), else null; onHeld() = a robot has just held at the top of the tilt table.
 * Returns { see(look), frame(dt, tick), set(tools, lesson, course), reset(), plant(squares, yaw, landed), toggle(key,
 * mode), isOut(key), spot(name, at), shown, meshes, ui, dispose() } (see each).
 * @param {{ hall: any, built: Built, camera: any, ui: ReturnType<typeof import('../ui/measure.js').createMeasureUI>,
 *   toScreen: (p: Vector3, out: { x: number, y: number }) => ({ x: number, y: number } | null), calm: () => boolean,
 *   tower: () => (ReturnType<typeof import('../sim/drop.js').addDropTower> | null), onHeld: () => void }} options
 */
export function createMeasure({ hall, built, camera, ui, toScreen, calm, tower, onHeld }) {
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
  const letGo = letGoLine(hall.brake.line, L), lastMark = flat(0.2, 1, L.witness);   // the let-go line; where the last slide stopped
  const slideFlags = [flagToy(), flagToy()];               // the grip lesson's: one drops where each slide stopped
  const finish = finishLine(hall.finish, L), table = createTableLooks(hall.table), towerLooks = createTowerLooks(hall.drop), scaleLooks = createScaleLooks(hall.scale);
  const shadeLooks = createShadeLooks(hall.shade), hillLooks = createHillLooks(hall.roll), iceLooks = createStripLooks(hall.gripLane);
  iceLooks.visible = false;
  group.add(iceLooks, tapeRoot, flag, flagRing, stopRing, guessLine, finish.group, letGo, lastMark, ...slideFlags, table.group, towerLooks.group, scaleLooks.group, shadeLooks.group, hillLooks.group);
  for (const o of [tapeRoot, flag, flagRing, stopRing, guessLine, finish.group, letGo, lastMark, ...slideFlags]) o.visible = false;
  hall.scene.add(group);
  const meshes = [];
  group.traverse(o => { if (/** @type {any} */ (o).isMesh) meshes.push(o); });

  // what is out, and what it measures
  const out = { tape: false, clock: /** @type {'ring' | 'seconds' | null} */ (null), table: false, drop: false, scale: false, jump: false, hill: false, brake: false, shade: false, grip: false };
  let lesson = false;                                      // a lesson set the tools out (no kit buttons; the tape measures from the start)
  let course = hall.finish;                                // the stopwatch's course and line now (a lesson may lay its own)
  let tape = createTape(), watch = createStopwatch(course);
  let flagAt = null;                                       // where the flag stands ({ x, z }), or null
  let fall = null;                                         // the flag falling: { t – 0 … 1 of its fall, then 1 … of its squash }, or null
  /** @type {{ flag: Group, t: number }[]} */
  const slides = [];                                       // the slide flags dropped so far (the grip lesson's): each one's fall, as `fall`
  let before = null;                                       // the run before this one, in seconds (the face's gold mark), or null
  let run = null;                                          // the stopwatch's run that ended last, in seconds (null: none yet)
  // the tape as shown: its zero, way and length (units), how much of it is out (units), unrolling or zipping back
  const shown = { from: new Vector3(), to: new Vector3(), way: new Vector3(), len: 0, out: 0, drop: 0, state: 'away', count: 0, sgn: 1 };
  const p = new Vector3(), over = new Vector3();
  /** @type {({ x: number, y: number } | null)[]} */
  const numbers = [];                                      // the screen spots of the tape's numbers (filled again every frame)
  const spots = [];                                        // their own { x, y } objects, kept from frame to frame
  let press = 0;                                           // the stopwatch's button: how far in (eases out again)
  let meter = createTiltMeter();                           // the tilt meter's sums (src/sim/tilt.js)
  let tipped = null;                                       // the notch the last robot tipped at on the table (the gauge's ruby mark), or null
  let notch = 0;                                           // the notch the table was at last step (a note as it passes the next)
  const falls = /** @type {Record<string, number | null>} */ ({ earth: null, mars: null, moon: null });   // the seconds the last fall took on each world (the fall bars), null: none yet
  let fallingOn = null;                                    // the world a fall is under way on, or null
  let weigher = createWeigher();                           // the scale's sums (src/sim/scale.js)
  let jump = createJump(hall.kicker.lip);                  // the jump tape's sums (src/sim/jump.js)
  let brake = createBrake(hall.brake.line);                // the braking straight's sums (src/sim/brake.js)
  let crossing = false;                                    // the robot's front is still short of the let-go line (it flares as the front crosses)
  let roll = createRoll(hall.roll);                        // the rolling marks' sums (src/sim/roll.js)
  const mark = new Vector3(), tapAt = hall.roll.marks.map(() => ({ x: 0, y: 0 }));   // a mark's tile in the world, its screen spot (the tap buttons' places)
  const tapOn = hall.roll.marks.map(() => /** @type {{ x: number, y: number } | null} */ (null)), awake = hall.roll.marks.map(() => true);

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
  function lay(from, to, y = 0) {
    shown.way.set(to.x - from.x, 0, to.z - from.z);
    shown.len = shown.way.length();
    if (shown.len < 1e-3) shown.way.set(Math.sin(hall.spawn.yaw), 0, Math.cos(hall.spawn.yaw)); else shown.way.divideScalar(shown.len);
    const across = new Vector3(-shown.way.z, 0, shown.way.x);   // the tape's own +Z
    shown.sgn = Math.sign(across.dot(p.set(camera.position.x - from.x, 0, camera.position.z - from.z))) || 1;
    const aside = side + TAPE.aside;
    shown.from.set(from.x, 0, from.z).addScaledVector(across, shown.sgn * aside);
    shown.to.set(to.x, 0, to.z).addScaledVector(across, shown.sgn * aside);
    shown.from.y = y;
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
      numbers[i] = toScreen(over.copy(shown.way).multiplyScalar((i + 1) * SQUARE).add(shown.from).setY(shown.from.y + 0.6), spots[i]);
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

  /**
   * One physics step's look on the tilt table: the plate turns, the meter counts its notches and sees the robot tip – or
   * hold at the top (a chime, "14 ★", and onHeld).
   */
  function seeTable(look) {
    const e = meter.see(look), held = e === 'done' && meter.held;
    if (e === 'tip') { tipped = meter.at; play('clunk', 1); }
    if (held) { play('chime', 1); onHeld(); }
    table.set(look.table, tipped);
    if (meter.notch === notch && e !== 'tip' && !held) return;
    if (meter.notch > notch) play('note', 0.4, SCALE[Math.min(meter.notch, SCALE.length) - 1]);
    notch = meter.notch;
    ui.tilt(meter.tipped || meter.held ? meter.at : notch, meter.tipped);
  }

  /** The drop tower, its balls on the pad, and the fall bars (none yet), shown while it is out. */
  function showTower() {
    towerLooks.show(out.drop);
    Object.assign(falls, { earth: null, mars: null, moon: null });
    fallingOn = null;
    ui.falls(out.drop ? falls : null, null);
  }

  /** One physics step's look with the drop tower out: its balls follow the physics; a fall's bar grows; they land. */
  function seeTower(look) {
    const t = tower();
    if (!t) return;
    towerLooks.step(t);
    if (t.phase === 'fall') { fallingOn = look.planet; falls[look.planet] = t.falls[0] * STEP; }
    if (look.drop) { falls[look.planet] = look.drop.heavy * STEP; fallingOn = null; play('clunk', 1); }
    if (t.phase === 'fall' || look.drop) ui.falls(falls, fallingOn);
  }

  /** The scale and its reading (0), shown while it is out. */
  function showScale() {
    weigher = createWeigher();
    scaleLooks.show(out.scale);
    scaleLooks.read(0);
    ui.weight(out.scale ? 0 : null);
  }

  /** One physics step's look with the scale out: the weigher reads it; the dial and the number follow; a ding as it settles. */
  function seeScale(look) {
    if (weigher.see(look) === 'steady') play('chime', 0.6);
    scaleLooks.read(weigher.reading);
    ui.weight(Math.round(weigher.reading));
  }

  /** One physics step's look with the jump tape out: a jump rolls the last tape up; a landing lays it from the lip. */
  function seeJump(look) {
    const e = jump.see(look);
    if (e === 'off' && shown.state !== 'away') { Object.assign(shown, { state: 'zip', count: 0 }); stopRing.visible = false; ui.clear(); }
    if (e === 'land') { play('clunk', 0.8); lay(jump.from, jump.to, hall.kicker.lip.y); }
  }

  /**
   * The slide shown last stays as a gold mark across the floor where its front stopped (the tape goes, the mark stays
   * for the next run to slide past – or not).
   */
  function keepLast() {
    if (out.grip || shown.state === 'away' || shown.state === 'zip') return;
    const [z0, z1] = hall.brake.line.z;
    lastMark.position.set(stopRing.position.x, 0.03, (z0 + z1) / 2);
    lastMark.scale.set(0.2, 1, z1 - z0);
    lastMark.visible = true;
  }

  /**
   * One physics step's look on the braking straight: the line flares as the front crosses it; moving off rolls the last
   * tape up (its stop stays marked); a slide that has stopped lays the tape from where he let go.
   */
  function seeBrake(look) {
    const e = brake.see(look), short = look.fx > hall.brake.line.x;
    if (crossing && !short && brake.state === 'run') { L.letGoFlash.value = 1; play('note', 0.7, NOTES.C6); }
    crossing = short;
    if (e === 'go' && shown.state !== 'away') { keepLast(); Object.assign(shown, { state: 'zip', count: 0 }); stopRing.visible = false; ui.clear(); }
    if (e === 'off' && out.grip) play(brake.from.x < hall.gripLane.strips[0].x[1] ? 'whoosh' : 'squeak', 0.9);   // (the ice glides, the floor grips)
    if (e === 'measured') { lay(brake.from, brake.to); if (out.grip) plantSlide(brake.to); }
  }

  /** A flag drops by the straight's side where a slide of the grip lesson stopped (the first two: the floor's, then the ice's). @param {{ x: number, z: number }} to */
  function plantSlide(to) {
    const mark = slideFlags[slides.length];
    if (!mark) return;
    const z = hall.brake.line.z[1] + FLAG.ring;
    mark.visible = true;
    mark.position.set(to.x, FLAG.drop, z);
    mark.rotation.set(0, Math.atan2(z - camera.position.z, camera.position.x - to.x), 0);
    slides.push({ flag: mark, t: 0 });
  }

  /**
   * One physics step's look on the rolling marks: a robot set on a mark or let go rolls the last tape up (its stop stays as a
   * bar on the sand); a roll that has stopped lays the tape from the slope's foot to where the front stopped, and its
   * bar joins the last three.
   */
  function seeHill(look) {
    const e = roll.see(look);
    if ((e === 'held' || e === 'go' || e === 'spoilt') && shown.state !== 'away') { Object.assign(shown, { state: 'zip', count: 0 }); stopRing.visible = false; ui.clear(); }
    if (e === 'measured' && roll.units > 0.5) { play('clunk', 0.8); lay(roll.from, roll.to); hillLooks.keep(roll.mark, roll.to.z); }
  }

  /**
   * Every frame while the marks are out: the tap buttons over the tiles (their screen spots), and which tiles are awake (the
   * lesson gate: only the step's mark glows).
   */
  function showMarks() {
    hall.roll.marks.forEach((_, i) => { tapOn[i] = toScreen(hillLooks.spot(i, mark), tapAt[i]); awake[i] = allow.button(`mark${i + 1}`); });
    hillLooks.wake(awake);
    ui.hill(tapOn);
  }

  /**
   * Every frame while the flag falls: down from FLAG.drop (faster and faster), then a thunk, a ring of light round it
   * and a little squash, until it stands still. Calm motion: it is down at once.
   */
  function fallFlag(dt) {
    for (const slide of slides) if (slide.t < 2) fallOne(slide.flag, slide, dt);
    if (!fall) return;
    const after = fallOne(flag, fall, dt);
    L.flagPower.value = fall.t < 1 ? 0 : 0.8 + 1.6 * (1 - after);   // (its ring flashes as it lands, then glows on)
    if (fall.t >= 2) fall = null;
  }

  /**
   * One frame of one flag's fall (`f.t`: 0 … 1 falling, 1 … 2 squashing): its height and squash, a thunk as it lands.
   * Returns how far through its squash it is (0 … 1).
   * @param {Group} mesh
   * @param {{ t: number }} f
   * @param {number} dt
   */
  function fallOne(mesh, f, dt) {
    const was = f.t;
    f.t = calm() ? 2 : f.t + dt / (f.t < 1 ? FLAG.fall : FLAG.squash);
    if (was < 1 && f.t >= 1) play('clunk', 1);
    const k = Math.min(f.t, 1), after = Math.min(Math.max(f.t - 1, 0), 1), squash = Math.sin(after * Math.PI) * 0.18;
    mesh.position.y = FLAG.drop * (1 - k * k);
    mesh.scale.set(FLAG.size * (1 + squash * 0.5), FLAG.size * (1 - squash), FLAG.size * (1 + squash * 0.5));
    if (f.t >= 2) mesh.scale.setScalar(FLAG.size);
    return after;
  }

  return /** @satisfies {Sealed} */ ({
    /** Every mesh of the tools (made ready with the hall, so the first tape shows at once). */
    meshes,

    /** Their screen pieces (src/ui/measure.js). */
    ui,

    /** True while a tool is out (the test drive reads the look every step then). */
    get shown() { return out.tape || !!out.clock || out.table || out.drop || out.scale || out.jump || out.hill || out.brake || out.shade || out.grip; },

    /**
     * Which tools are out for this visit: `tools` ({ tape, clock, table, drop, scale, jump, hill, brake, shade }; a lesson's – or, in free play, the ones he has put
     * out with the kit buttons); lesson = a lesson set them (the tape measures from the start; no kit buttons);
     * `line` = the stopwatch's course with the line where this visit lays it (courseAt in src/scenes/hall.js; the hall's
     * own when not given).
     * @param {Tools} tools
     * @param {boolean} inLesson
     * @param {any} [line]
     */
    set(tools, inLesson, line = hall.finish) {
      out.tape = !!tools.tape;
      out.clock = tools.clock ?? null;
      out.table = !!tools.table;
      out.drop = !!tools.drop;
      out.scale = !!tools.scale;
      out.jump = !!tools.jump;
      out.hill = !!tools.hill;
      out.brake = !!tools.brake;
      out.shade = !!tools.shade;
      out.grip = !!tools.grip;
      lesson = inLesson;
      course = line;
      finish.lay(course);
      tape = createTape({ fromStart: lesson });
      watch = createStopwatch(course);
      before = run = null;
      flagAt = fall = null;
      flag.visible = flagRing.visible = false;
      tapeAway();
      showClock();
      tipped = null;
      showTable();
      showTower();
      showScale();
      jump = createJump(hall.kicker.lip);
      brake = out.grip ? createBrake({ ...hall.brake.line, x: (hall.brake.line.x + hall.gripLane.letGo) / 2 }, { early: GRIP_WINDOW, late: GRIP_WINDOW }) : createBrake(hall.brake.line);   // (with the ice out Hannes lets go at the line or on the ice: both count)
      crossing = false;
      roll = createRoll(hall.roll);
      hillLooks.show(out.hill);
      hillLooks.clear();
      if (!out.hill) ui.hill(null);
      letGo.visible = out.brake;
      lastMark.visible = false;
      for (const mark of slideFlags) mark.visible = false;
      slides.length = 0;
      shadeLooks.show(out.shade);
      iceLooks.visible = out.grip;
    },

    /**
     * "Start again": the robot is back where it starts – the tape rolls up, the stopwatch waits at 0 (the flag stays), the
     * tilt table lies flat (its gauge keeps the mark where the last robot tipped).
     */
    reset() {
      tape.reset();
      watch.reset();
      if (out.brake) keepLast();
      tapeAway();
      if (out.table) showTable();
      jump.reset();
      brake.reset();
      crossing = false;
      roll.reset();
      hillLooks.clear();
    },

    /** One physics step's look (only while a tool is out): the tape and the stopwatch follow the robot. @param {HallLook} look */
    see(look) {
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
      if (out.drop) seeTower(look);
      if (out.scale) seeScale(look);
      if (out.jump) seeJump(look);
      if (out.brake) seeBrake(look);
      if (out.hill) seeHill(look);
    },

    /** Every drawn frame (dt: real seconds; tick: the physics step now, with the part since). */
    frame(dt, tick) {
      unroll(dt);
      fallFlag(dt);
      L.letGoFlash.value *= Math.exp(-FLASH * dt);
      if (out.drop) towerLooks.frame(dt, tick % 1);
      if (out.scale) scaleLooks.frame(dt);
      if (out.hill) showMarks();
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
     * Hannes plants the tape lesson's flag at floor spot `at` ({ x, z }: src/learn/stage.js flagSpot): it drops onto the
     * floor there, with a thunk and a ring of light.
     * @param {{ x: number, z: number }} at
     */
    plant(at) {
      flagAt = { x: at.x, z: at.z };
      flag.visible = flagRing.visible = true;
      flag.position.set(flagAt.x, FLAG.drop, flagAt.z);
      flag.rotation.set(0, Math.atan2(flagAt.z - camera.position.z, camera.position.x - flagAt.x), 0);   // its cloth broadside to the camera
      flagRing.position.set(flagAt.x, 0.03, flagAt.z);
      L.flagPower.value = 0;
      fall = { t: 0 };
    },

    /**
     * Free play: put a tool out or away (a kit button) – shown from now on. The stopwatch, the tilt table, the drop
     * tower, the scale and the jump tape each give the robot its own start, so one of them out puts the others away;
     * the tape and the jump tape share the one tape.
     * @param {ToolKey} key
     * @param {'ring' | 'seconds'} [mode]
     */
    toggle(key, mode = 'ring') {
      const on = !out[key];
      /** Whether tool k is out after this tap: the one tapped turns; one that can't be out beside it goes away. */
      const after = k => (k === key ? on : on && (STARTS.includes(k) && STARTS.includes(key) || TAPES.includes(k) && TAPES.includes(key)) ? false : !!out[k]);
      if (after('tape') !== out.tape) { out.tape = after('tape'); tape = createTape(); if (!out.tape) tapeAway(); }
      if (after('clock') !== !!out.clock) { out.clock = after('clock') ? mode : null; course = hall.finish; finish.lay(course); watch = createStopwatch(course); before = run = null; showClock(); }
      if (after('table') !== out.table) { out.table = after('table'); showTable(); }
      if (after('drop') !== out.drop) { out.drop = after('drop'); showTower(); }
      if (after('scale') !== out.scale) { out.scale = after('scale'); showScale(); }
      if (after('jump') !== out.jump) { out.jump = after('jump'); jump = createJump(hall.kicker.lip); if (!out.jump) tapeAway(); }
      if (after('hill') !== out.hill) { out.hill = after('hill'); roll = createRoll(hall.roll); hillLooks.show(out.hill); hillLooks.clear(); if (!out.hill) { tapeAway(); ui.hill(null); } }
      play(out[key] ? 'pop' : 'blip', 0.7);
    },

    /** Is tool `key` out now (a kit tool, or a lesson's own: the let-go line, the shade)? @param {keyof Tools} key */
    isOut: key => !!out[key],

    /**
     * Where Hannes points in the hall (a lesson step's `point: 'hall:<name>'`): 'finish' – the finish line's right end,
     * by the stopwatch (its middle is under Hannes's message on some iPads, and he doesn't point under his own
     * message), 'flag' – the flag standing on the floor, 'table' – the tilt meter's gauge, 'tower' – the drop tower's
     * pads, 'scale' – the scale's dial, 'shade' – the middle of the shade's dark floor. The world spot (written into `at`),
     * or null while it isn't there.
     * @param {string} name
     * @param {Vector3} at
     */
    spot(name, at) {
      if (name === 'finish' && out.clock) return at.set(course.x[1] - 1, 0.3, course.z);
      if (name === 'flag' && flagAt) return at.set(flagAt.x, FLAG.pole * FLAG.size * 0.6, flagAt.z);
      if (name === 'table' && out.table) return table.spot(at);
      if (name === 'tower' && out.drop) return towerLooks.spot(at);
      if (name === 'scale' && out.scale) return scaleLooks.spot(at);
      if (name === 'shade' && out.shade) return shadeLooks.spot(at);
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
