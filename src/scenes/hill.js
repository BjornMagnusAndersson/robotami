// @ts-check
/* ---------------------------------------------------------------
   The rolling marks in the test hall (Hæðarmerki, LEARNING 63) –
   only while they are out (a lesson's, or his kit button): three
   glowing tiles lying on the ramp hill's back slope, low, middle and
   high, each in its own colour with one, two or three dots; the sand
   behind the slope's foot, where a roll slows down and stops (dark
   grain, pale lines every square counting from the foot, a gold line
   at the foot – where the tape begins); and the places the last three
   rolls stopped, a bar across the sand in the colour (and dots) of
   the mark each came from, so three rolls side by side show that the
   higher the mark, the farther it rolls. The sums and the physics are
   src/sim/roll.js; the tape is src/scenes/measure.js's. Nothing here
   stands in a robot's way: tiles and bars are flat light on the slope
   and the floor. A tile sleeps (dim) while a lesson step doesn't want
   it and breathes a little when it does. Few meshes, shared
   materials. Drawing only.
   --------------------------------------------------------------- */
import { Color, Group, Mesh, MeshBasicNodeMaterial, MeshStandardNodeMaterial, PlaneGeometry, Vector3 } from 'three/webgpu';
import { uniform, uv, positionWorld, float, abs, max, mix, color, vec2, vec3, sin, smoothstep, step, length, mx_noise_float } from 'three/tsl';
import { overlay, CYAN, AMBER } from '../gfx/holo.js';
import { ink, toLine } from '../gfx/lines.js';
import { motionTime } from '../gfx/motion.js';
import { SQUARE } from '../sim/measure.js';

export const TINTS = [0x3fd8ff, 0x9dff5a, 0xff5fa8];   // the three marks' colours, low to high (cyan, lime, pink)
const TILE = { w: 5.6, d: 2.6, lift: 0.04 };           // a mark's tile: units across the slope and along it, how far it lies over the slope
const BAR = { w: 7.4, d: 0.6, lift: 0.035 };           // a stop bar: units across the sand, deep, how far it lies over the floor
const KEPT = 3;                                         // the rolls whose stops stay
const SLEEP = 0.28;                                     // a sleeping tile's strength (an awake one's is 1)

let looks = null;                                       // the marks' materials and their uniforms: made once for the whole game (a new test drive makes new meshes, not new paint – on an old iPad every new material costs seconds)

/** The distance (units) from the point (x, z) to dot `i` of `dots` (a number or a node), laid side by side in a row along x, 0.85 apart. */
const toDot = (x, z, i, dots) => length(vec2(x.sub(float(i).sub(float(dots).sub(1).mul(0.5)).mul(0.85)), z));

/** The tile's picture: a rim, chevrons flowing down the slope and its dots (`dots`: 1–3); `power` (a uniform) says how strong it glows. */
function tilePaint(tint, dots, power) {
  const p = uv().sub(0.5), x = p.x.mul(TILE.w), z = p.y.mul(TILE.d);          // units across the tile, along it (+ = down the slope)
  const edge = max(abs(x).sub(TILE.w / 2 - 0.35), abs(z).sub(TILE.d / 2 - 0.3));
  const rim = ink(edge.add(0.12), 0.1);
  const lines = ink(toLine(z.add(abs(x).mul(0.45)).sub(motionTime.mul(0.9)), 1.1), 0.12);   // chevrons
  const inside = float(1).sub(smoothstep(-0.9, -0.5, edge));
  const spots = Array.from({ length: dots }, (_, i) => float(1).sub(smoothstep(0.2, 0.26, toDot(x, z, i, dots)))).reduce((a, b) => max(a, b));
  const breathe = sin(motionTime.mul(2.4)).mul(0.12).add(0.88);
  const strength = max(max(rim, lines.mul(inside).mul(0.55)), spots).mul(0.9).add(inside.mul(0.1)).mul(power).mul(breathe);
  return overlay(color(tint), strength);
}

/** A stop bar's picture: a bar in the colour `tint` with `dots` (1–3) white dots in the middle; `tint`, `dots` and `bright` (0–1) are uniforms. */
function barPaint(tint, dots, bright) {
  const x = uv().x.sub(0.5).mul(BAR.w), y = uv().y.sub(0.5).mul(BAR.d);
  const spots = [0, 1, 2].map(i => float(1).sub(smoothstep(0.17, 0.21, toDot(x, y, i, dots))).mul(step(i + 0.5, dots))).reduce((a, b) => max(a, b));
  const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  m.colorNode = mix(tint, color(0xffffff), spots.mul(0.8)).mul(bright.mul(0.5).add(0.8));
  m.opacityNode = bright.mul(0.95);
  return m;
}

/** The sand: dark volcanic grain with soft ripples, pale lines every square from the foot, a gold line at the foot, cyan edges. */
function sandPaint(roll) {
  const p = positionWorld.xz, [x0, x1] = roll.sand.x;
  const grain = mx_noise_float(vec3(p.mul(2.2), 0.3)).mul(0.5).add(0.5), wind = mx_noise_float(vec3(p.x.mul(0.35), p.y.mul(0.9), 1.7));
  const ripples = ink(toLine(p.y.add(wind.mul(0.5)), 0.7), 0.06).mul(0.5);
  const m = new MeshStandardNodeMaterial({ roughness: 0.96, metalness: 0 });
  m.colorNode = mix(color(0x1d1a19), color(0x3b342e), grain).mul(float(1).sub(ripples.mul(0.35)));
  const squares = ink(toLine(p.y.sub(roll.foot), SQUARE), 0.035).mul(0.2);
  const start = ink(p.y.sub(roll.foot), 0.09);
  const sides = max(ink(p.x.sub(x0), 0.06), ink(p.x.sub(x1), 0.06));
  m.emissiveNode = color(0xdfe9f2).mul(squares).add(color(AMBER).mul(start.mul(1.6))).add(color(CYAN).mul(sides.mul(0.9)));
  return m;
}

/** The materials of the tiles, the bars and the sand, with the uniforms that light them (see the top), made the first time they are needed. @param {RollLayout} roll */
function looksOnce(roll) {
  if (looks) return looks;
  const power = TINTS.map(() => uniform(1));
  const bars = Array.from({ length: KEPT }, () => {
    const bar = { tint: uniform(new Color(TINTS[0])), dots: uniform(1), bright: uniform(1) };
    return { ...bar, paint: barPaint(bar.tint, bar.dots, bar.bright) };
  });
  looks = { power, bars, sand: sandPaint(roll), tiles: TINTS.map((tint, i) => tilePaint(tint, i + 1, power[i])) };
  return looks;
}

/** A flat mesh lying on the floor (or along the slope once turned), `w` across and `d` deep, its picture coordinates running over it. */
function flat(w, d, material) {
  const m = new Mesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), material);
  m.scale.set(w, 1, d);
  m.castShadow = m.receiveShadow = false;
  return m;
}

/**
 * The marks' looks for hill layout `roll` (LAYOUT.roll in src/scenes/hall.js), hidden until shown. Returns { group, meshes,
 * show(on), wake(awake) – which tiles are awake (a list of booleans), spot(i, out) – tile i's middle, written into `out` (where
 * the tap buttons sit), keep(mark, z) – a roll from `mark` stopped at z: its bar joins the last three (the newest brightest),
 * clear() – no bars }. The tools' dispose (src/scenes/measure.js) frees them with the rest.
 * @param {RollLayout} roll
 */
export function createHillLooks(roll) {
  const group = new Group(), { power, bars: barLooks, tiles: tilePaints, sand } = looksOnce(roll);
  const tiles = TINTS.map((_, i) => {
    const tile = flat(TILE.w, TILE.d, tilePaints[i]);
    tile.position.set(roll.x, roll.marks[i].y + TILE.lift, roll.marks[i].z);
    tile.rotation.x = -roll.pitch;                                 // lying along the slope (it rises towards +Z)
    tile.renderOrder = 1;
    return tile;
  });
  const [x0, x1] = roll.sand.x, [z0, z1] = roll.sand.z;
  const floor = flat(x1 - x0, z0 - z1, sand);
  floor.position.set((x0 + x1) / 2, 0.025, (z0 + z1) / 2);
  floor.receiveShadow = true;
  // a bar for each of the last rolls: its own colour, dots and brightness (uniforms of its paint)
  const bars = barLooks.map(b => ({ ...b, mesh: flat(BAR.w, BAR.d, b.paint) }));
  for (const b of bars) { b.mesh.visible = false; b.mesh.renderOrder = 2; }
  group.add(floor, ...tiles, ...bars.map(b => b.mesh));
  group.visible = false;
  const meshes = [];
  group.traverse(o => { if (/** @type {any} */ (o).isMesh) meshes.push(o); });
  let next = 0;                                                    // the bar the next stop takes (the oldest)

  return {
    group,
    meshes,
    /** Show the marks (they are out) or hide them. @param {boolean} on */
    show(on) { group.visible = on; },
    /** Which tiles are awake (glowing, breathing) – the others sleep, dim. @param {boolean[]} awake */
    wake(awake) { TINTS.forEach((_, i) => { power[i].value = awake[i] ? 1 : SLEEP; }); },
    /** Tile i's middle, written into `out`. @param {number} i @param {Vector3} out */
    spot: (i, out) => out.set(roll.x, roll.marks[i].y + 0.3, roll.marks[i].z),
    /** A roll from `mark` stopped at z: a bar there (the oldest of the last three goes), in the mark's colour. @param {number} mark @param {number} z */
    keep(mark, z) {
      const bar = bars[next];
      next = (next + 1) % KEPT;
      bar.tint.value.set(TINTS[mark]);
      bar.dots.value = mark + 1;
      bar.mesh.position.set(roll.x, BAR.lift, z);
      bar.mesh.visible = true;
      for (const b of bars) b.bright.value = b === bar ? 1 : 0.6;
    },
    /** No bars (a new visit, or the marks put away). */
    clear() {
      for (const b of bars) b.mesh.visible = false;
      next = 0;
    },
  };
}
