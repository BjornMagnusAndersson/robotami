/* ---------------------------------------------------------------
   Dressing for the mechanics shop, so it feels like a real, busy
   robot workshop: tool chests and a tool wall, racks of bins full of
   spare robot parts, a soldering station, a charging dock with a
   blinking charge meter, a radiator, cable drums and blueprints on
   the walls. Chunky, bevelled and shiny, in our own style.

   Everything here stands still, so shop.js bakes it into a few big
   meshes, one per material (see gfx/merge.js).

   Units: 1 = 10 cm. Bench top y = 0, floor y = -9. The robot stands at
   the origin; the camera stays in front of it (z > -2), so the back
   wall is always safe, and the side walls only get flat or low things
   (below y = 3) where the camera can go.
   --------------------------------------------------------------- */
import { Group, Vector3, MeshStandardNodeMaterial } from 'three/webgpu';
import { positionWorld, time, floor, fract, step, max, mix, color, float } from 'three/tsl';
import { roundBox, cylinder, capsule, ball, tyre, rod, bolts, at } from '../gfx/shapes.js';
import { gem, metal, glow, rubber, glass } from '../gfx/paint.js';
import { blueprint, tape, SHEET_ASPECT } from '../gfx/blueprint.js';

const QUARTER = Math.PI / 2;
const BIN_COLOURS = ['sapphire', 'amber', 'emerald', 'ruby', 'turquoise', 'citrine', 'amethyst', 'topaz'];

/** A small deterministic random number 0…1 for prop variety (the same every time the shop is built). */
const rand = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

/**
 * A rounded box for room props: a lighter bevel than robot parts, since props are seen from further away
 * (2 segments; tiny bevels get 1, a simple chamfer, which looks the same from there).
 */
const box = (w, h, d, material, bevel = 0.12) => roundBox(w, h, d, material, bevel, bevel > 0.1 ? 2 : 1);

/** A group made of the given parts. */
const group = (...parts) => { const g = new Group(); g.add(...parts); return g; };

/** Something that glows or is see-through: it shouldn't cast a sun shadow. Returns it. */
function noShadow(o) {
  o.traverse(m => { m.castShadow = false; });
  return o;
}

/** A cable (or any bendy tube) through a list of [x, y, z] points, as round rods end to end. */
function cable(points, r, material) {
  const g = new Group();
  for (let i = 1; i < points.length; i++) g.add(rod(points[i - 1], points[i], r, material));
  return g;
}

/* ---------------- tools on the wall ---------------- */

/** A hanging screwdriver on a wall at depth z: gem handle, steel shaft. */
export function screwdriver(hex, x, y, z) {
  return at(group(capsule(0.28, 1.3, gem(hex)), at(cylinder(0.07, 2.2, metal('steel'), 12), 0, -1.8, 0)), x, y, z);
}

/** A combination spanner of length len, in chrome: ring at the top, open jaw at the bottom (hangs from its ring). */
function wrench(len) {
  const chrome = metal('chrome');
  return group(
    box(0.34, len, 0.14, chrome, 0.06),
    at(tyre(0.36, 0.16, chrome, 16), 0, len / 2 + 0.22, 0, QUARTER),
    at(box(0.66, 0.26, 0.14, chrome, 0.06), 0, -len / 2 - 0.05, 0),
    at(box(0.16, 0.5, 0.14, chrome, 0.06), -0.25, -len / 2 - 0.3, 0, 0, 0, 0.12),
    at(box(0.16, 0.5, 0.14, chrome, 0.06), 0.25, -len / 2 - 0.3, 0, 0, 0, -0.12),
  );
}

/** Pliers hanging jaws-up: two gem handles opening a little, a chrome pivot and steel jaws. */
function pliers(hex) {
  const steel = metal('steel');
  return group(
    at(capsule(0.16, 1.5, gem(hex)), -0.2, -1.0, 0, 0, 0, -0.16), at(capsule(0.16, 1.5, gem(hex)), 0.2, -1.0, 0, 0, 0, 0.16),
    at(cylinder(0.2, 0.3, metal('chrome'), 20), 0, 0, 0, QUARTER),
    at(box(0.2, 0.9, 0.14, steel, 0.06), -0.08, 0.5, 0, 0, 0, 0.08), at(box(0.2, 0.9, 0.14, steel, 0.06), 0.08, 0.5, 0, 0, 0, -0.08),
  );
}

/** A chunky cordless drill, side on, bit pointing +x: topaz body, black grip and battery, chrome chuck. */
function drill() {
  return group(
    box(2.3, 1.05, 0.9, gem('topaz'), 0.4),
    at(cylinder(0.5, 0.3, gem('onyx'), 24), -1.2, 0, 0, 0, 0, QUARTER),
    at(cylinder(0.34, 0.55, metal('chrome'), 24), 1.4, 0, 0, 0, 0, QUARTER),
    at(cylinder(0.2, 0.3, metal('chrome'), 20), 1.8, 0, 0, 0, 0, QUARTER),
    at(cylinder(0.07, 1.1, metal('steel'), 8), 2.45, 0, 0, 0, 0, QUARTER),
    at(box(0.7, 1.6, 0.75, gem('onyx'), 0.25), -0.35, -1.05, 0, 0, 0, 0.18),
    at(box(1.5, 0.6, 1.05, gem('onyx'), 0.2), -0.55, -2.0, 0),
    at(box(0.22, 0.4, 0.3, gem('ruby'), 0.08), 0.15, -0.65, 0),
  );
}

/** The tool wall on the back wall (front face at z): spanners, pliers, the drill, screwdrivers, two cable coils, pegs. */
function toolWall(z) {
  const g = new Group();
  [1.9, 2.2, 2.5, 2.8, 3.1, 3.4].forEach((len, i) => g.add(at(wrench(len), 13.9 + i * 0.62, 11.2 - len / 2, z + 0.22)));
  g.add(at(pliers('sapphire'), 18.0, 10.2, z + 0.25), at(pliers('emerald'), 18.9, 10.0, z + 0.25, 0, 0, 0.1));
  g.add(at(drill(), 15.6, 7.6, z + 0.5));
  g.add(screwdriver('amethyst', 18.4, 7.6, z + 0.4), screwdriver('citrine', 19.2, 7.4, z + 0.4));
  g.add(at(tyre(0.9, 0.3, gem('ruby'), 32), 13.9, 4.9, z + 0.25, QUARTER), at(tyre(0.75, 0.3, gem('sapphire'), 32), 13.9, 4.7, z + 0.55, QUARTER));
  for (const [x, y] of [[15.4, 8.75], [17.5, 8.75], [13.9, 5.95]]) g.add(at(cylinder(0.07, 0.6, metal('steel'), 8), x, y, z + 0.3, QUARTER));
  return g;
}

/* ---------------- tool chests ---------------- */

/** A caster wheel under a tool chest, at (x, y, z). */
function caster(x, y, z) {
  return group(at(cylinder(0.4, 0.34, rubber(), 20), x, y, z, 0, 0, QUARTER), at(box(0.5, 0.5, 0.5, metal('gunmetal'), 0.1), x, y + 0.5, z));
}

/**
 * A rolling tool chest (front +z) with its top box: black frame, ruby drawer fronts with chrome handles,
 * a push handle on the side, and a tray of sockets and a spanner on top. Origin = floor under its middle.
 */
function toolChest() {
  const g = new Group(), w = 5.8, front = 1.7, paint = gem('ruby'), chrome = metal('chrome'), black = gem('onyx');
  for (const sx of [-2.4, 2.4]) for (const sz of [-1.2, 1.2]) g.add(caster(sx, 0.4, sz));
  g.add(at(box(w, 6.9, 3.4, black, 0.25), 0, 4.65, 0));
  let top = 7.85;
  for (const h of [0.85, 0.85, 1.1, 1.4, 2.0]) {             // drawers, top to bottom
    g.add(at(box(w - 0.5, h - 0.14, 0.3, paint, 0.1), 0, top - h / 2, front + 0.05));
    g.add(at(box(w * 0.6, 0.18, 0.24, chrome, 0.08), 0, top - 0.28, front + 0.3));
    top -= h;
  }
  // the top box: two drawers and a lid with a handle
  g.add(at(box(5.6, 2.3, 3.0, black, 0.22), 0, 9.3, -0.1));
  for (const y of [9.75, 8.95]) g.add(at(box(5.1, 0.66, 0.26, paint, 0.1), 0, y, 1.45), at(box(3.2, 0.16, 0.22, chrome, 0.07), 0, y + 0.12, 1.66));
  g.add(at(box(5.75, 0.65, 3.15, paint, 0.22), 0, 10.75, -0.1), at(box(2.4, 0.22, 0.4, chrome, 0.1), 0, 11.15, -0.1));
  // push handle on the left side
  g.add(at(cylinder(0.13, 2.4, chrome, 16), -w / 2 - 0.55, 7.4, 0, QUARTER));
  for (const z of [-1.0, 1.0]) g.add(rod([-w / 2, 7.4, z], [-w / 2 - 0.55, 7.4, z], 0.1, chrome));
  // a tray of sockets and a spanner on the lid
  g.add(at(box(2.2, 0.25, 1.3, black, 0.08), 1.4, 11.2, 0.3));
  const sockets = [];
  for (let i = 0; i < 8; i++) sockets.push([0.6 + (i % 4) * 0.52, 11.4, Math.floor(i / 4) * 0.6, 'y']);
  g.add(bolts(sockets, chrome, 0.2), at(wrench(2.6), -1.3, 11.15, 0.4, QUARTER, 0, 1.2));
  return g;
}

/**
 * A tall locker (front +z): black body, two sapphire doors with chrome handles and air slots, and on top
 * an amber toolbox and a cable reel. Origin = floor under its middle.
 */
function locker() {
  const g = new Group(), chrome = metal('chrome'), black = gem('onyx');
  g.add(at(box(3.8, 0.45, 2.8, black, 0.12), 0, 0.22, 0), at(box(4.0, 11.6, 3.0, black, 0.25), 0, 6.2, 0));
  for (const s of [-1, 1]) {
    g.add(at(box(1.82, 11.0, 0.24, gem('sapphire'), 0.12), s * 0.97, 6.2, 1.55), at(box(0.22, 1.8, 0.26, chrome, 0.09), s * 0.22, 6.6, 1.75));
    for (let i = 0; i < 4; i++) g.add(at(box(1.1, 0.14, 0.08, black, 0.05), s * 1.05, 10.6 - i * 0.4, 1.68));
  }
  g.add(at(box(2.6, 1.2, 1.4, gem('amber'), 0.25), -0.4, 12.6, 0), at(box(1.6, 0.18, 0.3, chrome, 0.08), -0.4, 13.4, 0));
  g.add(at(box(0.15, 0.5, 0.15, chrome, 0.05), -1.1, 13.15, 0), at(box(0.15, 0.5, 0.15, chrome, 0.05), 0.3, 13.15, 0));
  g.add(at(cylinder(0.85, 0.9, gem('citrine'), 32), 1.15, 12.85, 0.2, 0, 0, QUARTER));
  for (const x of [0.66, 1.64]) g.add(at(cylinder(1.1, 0.12, black, 32), x, 12.85, 0.2, 0, 0, QUARTER));
  return g;
}

/* ---------------- shelves and bins of spare parts ---------------- */

/** What sticks out of a parts bin (the bin's top is at y = 0): one of six kinds of robot parts. */
function binContents(kind, seed) {
  const tilt = (rand(seed) - 0.5) * 0.5, steel = metal('steel');
  switch (kind) {
    case 0: return group(                                   // wheels, standing up facing out
      at(tyre(0.55, 0.4, rubber(), 24), -0.45, 0.15, -0.2, QUARTER, 0, tilt), at(cylinder(0.33, 0.42, steel, 20), -0.45, 0.15, -0.2, QUARTER, 0, tilt),
      at(tyre(0.5, 0.38, rubber(), 24), 0.45, 0.1, 0.25, QUARTER, 0, -tilt), at(cylinder(0.3, 0.4, metal('brass'), 20), 0.45, 0.1, 0.25, QUARTER, 0, -tilt));
    case 1: return group(                                   // servo disks
      ...[0, 1, 2, 3].map(i => at(cylinder(0.42, 0.1, metal(i % 2 ? 'brass' : 'steel'), 24), -0.5 + i * 0.33, 0.05 + i * 0.03, 0, QUARTER - 0.3 + tilt, 0, 0)));
    case 2: return group(                                   // arm links with joints
      at(capsule(0.2, 1.2, gem('pearl')), -0.3, 0.3, 0, 0.7 + tilt, 0, 0.3), at(cylinder(0.26, 0.5, steel, 20), -0.3, 0.85, -0.45, 0, 0, QUARTER),
      at(capsule(0.2, 1.0, gem('emerald')), 0.4, 0.25, 0.1, -0.6, 0, -0.4));
    case 3: return group(                                   // claw fingers on a pivot
      ...[0, 1, 2].map(i => at(box(0.22, 1.0, 0.4, steel, 0.09), -0.5 + i * 0.5, 0.3, (i - 1) * 0.3, 0.2 * (i - 1), 0, 0.35 - i * 0.35)),
      at(cylinder(0.18, 0.5, metal('brass'), 16), 0.1, 0.75, 0, 0, 0, QUARTER));
    case 4: return group(                                   // little cable spools
      ...[[-0.45, 'ruby'], [0.45, 'emerald']].flatMap(([x, hex]) => [
        at(cylinder(0.32, 0.55, gem(hex), 20), x, 0.2, 0, 0, 0, QUARTER),
        at(cylinder(0.5, 0.07, gem('onyx'), 24), x - 0.3, 0.2, 0, 0, 0, QUARTER), at(cylinder(0.5, 0.07, gem('onyx'), 24), x + 0.3, 0.2, 0, 0, 0, QUARTER)]));
    default: {                                              // a heap of bolts
      const spots = [];
      for (let i = 0; i < 12; i++) spots.push([(rand(seed + i) - 0.5) * 1.6, 0.04 + rand(seed + i + 50) * 0.08, (rand(seed + i + 99) - 0.5) * 1.5, 'y']);
      return bolts(spots, metal('chrome'), 0.15);
    }
  }
}

/** A parts bin (front +z): a gem-coloured box with a blank pale label, parts poking out of the top. */
function bin(paint, kind, seed) {
  return group(box(2.1, 1.5, 2.1, gem(paint), 0.16), at(box(1.0, 0.42, 0.06, gem('pearl'), 0.04), 0, 0.25, 1.06),
    at(binContents(kind, seed), 0, 0.7, 0));
}

/**
 * A steel shelf unit (front +z, origin = floor under its middle): four uprights, shelves (heights) with an amber
 * lip, cross braces at the back, and three bins on each of binShelves. seed varies the bins' colours and contents.
 */
function shelfUnit(width, depth, shelves, binShelves, seed) {
  const g = new Group(), frame = metal('gunmetal'), hx = width / 2 - 0.15, hz = depth / 2 - 0.15, height = shelves.at(-1) + 0.3;
  for (const sx of [-hx, hx]) for (const sz of [-hz, hz]) g.add(at(box(0.3, height, 0.3, frame, 0.08), sx, height / 2, sz));
  for (const y of shelves) g.add(at(box(width, 0.18, depth, metal('steel'), 0.06), 0, y, 0), at(box(width, 0.36, 0.1, gem('amber'), 0.05), 0, y - 0.05, hz + 0.18));
  for (let i = 1; i < shelves.length; i++) {
    g.add(rod([-hx, shelves[i - 1], -hz], [hx, shelves[i], -hz], 0.06, frame), rod([hx, shelves[i - 1], -hz], [-hx, shelves[i], -hz], 0.06, frame));
  }
  binShelves.forEach((y, row) => {
    for (let i = 0; i < 3; i++) {
      const n = seed + row * 3 + i;
      g.add(at(bin(BIN_COLOURS[n % BIN_COLOURS.length], Math.floor(rand(n) * 6), n), (i - 1) * (width / 3 - 0.05), y + 0.84, 0.05));
    }
  });
  return g;
}

/** A spare robot head (switched off, so no glowing eyes): pearl box, black visor, brass ears, an antenna. */
function spareHead() {
  return group(
    box(2.4, 1.9, 2.0, gem('pearl'), 0.45), at(box(1.8, 0.6, 0.2, glass(), 0.12), 0, 0.15, 1.0),
    at(cylinder(0.4, 0.3, metal('brass'), 24), -1.3, 0, 0, 0, 0, QUARTER), at(cylinder(0.4, 0.3, metal('brass'), 24), 1.3, 0, 0, 0, 0, QUARTER),
    at(cylinder(0.06, 1.0, metal('steel'), 8), 0.5, 1.4, 0), at(ball(0.15, gem('ruby')), 0.5, 1.95, 0),
  );
}

/** The tall rack for the back-left corner: four shelves of bins, big tyres at the bottom, a spare head on top. */
function tallRack() {
  const g = shelfUnit(7.4, 2.6, [0.8, 4.6, 8.4, 12.2, 16.0, 19.8], [4.6, 8.4, 12.2, 16.0], 0);
  for (const [x, y] of [[-2.2, 1.25], [-2.2, 1.95], [0.2, 1.25]]) g.add(at(tyre(1.05, 0.7, rubber(), 32), x, y, 0));
  g.add(at(cylinder(0.65, 0.72, metal('steel'), 24), 0.2, 1.25, 0));
  g.add(at(spareHead(), -1.6, 20.95, 0.1, 0, 0.35, 0), at(tyre(0.9, 0.3, gem('emerald'), 32), 1.9, 20.05, 0));
  return g;
}

/** The low shelf for the right wall: bins on two shelves, a wheel, an arm and a cable reel on top. */
function lowRack() {
  const g = shelfUnit(8, 2.6, [0.5, 3.4, 6.3, 9.2], [3.4, 6.3], 12), steel = metal('steel');
  g.add(at(tyre(0.9, 0.6, rubber(), 32), -2.6, 9.95, 0, QUARTER), at(cylinder(0.55, 0.62, steel, 24), -2.6, 9.95, 0, QUARTER));
  g.add(at(capsule(0.3, 2.0, gem('amber')), 0.2, 9.6, 0.2, 0, 0, QUARTER));
  for (const x of [-1.0, 1.4]) g.add(at(cylinder(0.4, 0.7, steel, 24), x, 9.6, 0.2, QUARTER));
  g.add(at(cylinder(0.75, 1.0, gem('ruby'), 32), 2.8, 10.0, 0, 0, 0, QUARTER));
  for (const x of [2.25, 3.35]) g.add(at(cylinder(1.0, 0.12, gem('onyx'), 32), x, 10.0, 0, 0, 0, QUARTER));
  return g;
}

/** A wall cabinet of little parts drawers (front +z, origin = its middle): black case, gem drawer fronts, chrome pulls. */
function drawerCabinet(cols, rows) {
  const g = group(at(box(cols * 0.9 + 0.3, rows * 0.75 + 0.3, 1.2, gem('onyx'), 0.15), 0, 0, -0.6)), pulls = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = (c - (cols - 1) / 2) * 0.9, y = (r - (rows - 1) / 2) * 0.75;
      g.add(at(box(0.8, 0.62, 0.12, gem(BIN_COLOURS[(r + c * 3) % BIN_COLOURS.length]), 0.06), x, y, 0.02));
      pulls.push([x, y - 0.1, 0.12, 'z']);
    }
  }
  g.add(bolts(pulls, metal('chrome'), 0.1));
  return g;
}

/* ---------------- soldering station ---------------- */

const IRON_TIP = new Vector3(-7.0, 0.78, -3.8);           // where the hot tip is (the smoke rises from here)
const IRON_DIR = [Math.cos(0.6), Math.sin(0.6)];          // the iron leans back up to the right in its holder

/** A point along the iron, s units from the tip. */
const alongIron = s => [IRON_TIP.x + IRON_DIR[0] * s, IRON_TIP.y + IRON_DIR[1] * s, IRON_TIP.z];

/** Put a part on the iron, centred s units from the tip, with its own Y axis turned to lie along the iron. */
const onIron = (m, s) => at(m, ...alongIron(s), 0, 0, -(QUARTER - 0.6));

/** The lens of the magnifier: clear glass you can see through, with a shine. */
const lens = () => new MeshStandardNodeMaterial({ color: 0xd8ecff, roughness: 0.03, metalness: 0, transparent: true, opacity: 0.28 });

/**
 * The soldering station on the left of the bench (room coordinates): the control box with a warm display, the
 * iron resting in its spring holder with a glowing tip, a helping-hands clamp holding a circuit board under a
 * magnifier, and a solder spool.
 */
function solderingStation() {
  const chrome = metal('chrome'), steel = metal('steel'), dark = metal('gunmetal'), warm = glow(0xff8a3a, 2.5);
  const g = new Group();
  // control box with a knob, a display and a power light
  g.add(at(box(2.6, 1.5, 2.1, gem('onyx'), 0.25), -8.6, 0.75, -5.4), at(cylinder(0.34, 0.3, chrome, 24), -7.85, 0.7, -4.25, QUARTER));
  g.add(noShadow(group(at(box(0.95, 0.42, 0.06, warm, 0.05), -8.9, 0.85, -4.34), at(box(0.2, 0.2, 0.06, warm, 0.05), -9.55, 0.4, -4.34))));
  // iron holder: base, sponge, a spring of rings around the iron, a post
  g.add(at(box(2.1, 0.3, 1.3, dark, 0.1), -6.0, 0.15, -3.8), at(box(0.8, 0.26, 0.9, gem('citrine'), 0.1), -5.4, 0.43, -3.8));
  for (let i = 0; i < 6; i++) g.add(onIron(tyre(0.22 + i * 0.06, 0.1, steel, 16), 0.7 + i * 0.28));
  g.add(rod([-6.3, 0.3, -3.8], alongIron(1.3), 0.08, steel));
  // the iron: glowing tip, steel shaft, chrome collar, ruby grip, black cable to the control box
  g.add(noShadow(onIron(capsule(0.06, 0.45, glow(0xff5a18, 7)), 0.22)));
  g.add(onIron(cylinder(0.09, 1.7, steel, 12), 1.3), onIron(cylinder(0.19, 0.3, chrome, 16), 2.2), onIron(capsule(0.27, 1.3, gem('ruby')), 3.0));
  g.add(cable([alongIron(3.9), [-3.6, 2.4, -4.6], [-3.4, 0.12, -6.45], [-7.3, 0.12, -6.5], [-7.4, 0.6, -6.0]], 0.07, rubber()));
  // helping hands: heavy base, post, two clips holding a circuit board, a magnifier on a third arm
  const [hx, hz] = [-6.2, -5.6];
  g.add(at(box(1.8, 0.35, 1.3, dark, 0.12), hx, 0.17, hz), rod([hx, 0.3, hz], [hx, 2.5, hz], 0.07, steel), at(ball(0.16, metal('brass')), hx, 2.5, hz));
  for (const s of [-1, 1]) {
    g.add(rod([hx, 2.5, hz], [hx + s * 0.95, 2.15, hz + 0.7], 0.05, steel));
    g.add(at(box(0.5, 0.16, 0.22, metal('copper'), 0.05), hx + s * 1.05, 2.12, hz + 0.75, 0, 0, s * 0.25));
  }
  g.add(at(box(1.5, 0.07, 0.9, gem('emerald'), 0.03), hx, 2.05, hz + 0.9, 0.3));
  g.add(bolts([[hx - 0.4, 2.12, hz + 0.8, 'y'], [hx, 2.12, hz + 0.95, 'y'], [hx + 0.4, 2.12, hz + 0.7, 'y']], gem('onyx'), 0.13));
  g.add(rod([hx, 2.5, hz], [hx + 0.1, 3.3, hz + 1.15], 0.05, steel), at(tyre(0.62, 0.16, chrome, 32), hx + 0.1, 3.4, hz + 1.3, QUARTER - 0.55));
  g.add(noShadow(at(cylinder(0.56, 0.04, lens(), 32), hx + 0.1, 3.4, hz + 1.3, QUARTER - 0.55)));
  // solder spool on a little stand, with a strand of solder running off it
  g.add(at(box(1.3, 0.2, 0.9, dark, 0.06), -9.3, 0.1, -3.2));
  for (const s of [-1, 1]) g.add(at(box(0.15, 1.15, 0.15, dark, 0.05), -9.3 + s * 0.5, 0.75, -3.2));
  g.add(at(cylinder(0.4, 0.58, metal('titanium'), 28), -9.3, 1.05, -3.2, 0, 0, QUARTER));
  for (const s of [-1, 1]) g.add(at(cylinder(0.56, 0.07, gem('sapphire'), 28), -9.3 + s * 0.32, 1.05, -3.2, 0, 0, QUARTER));
  g.add(cable([[-9.3, 0.7, -2.85], [-8.6, 0.05, -2.4], [-7.6, 0.05, -2.8]], 0.03, metal('titanium')));
  return g;
}

/* ---------------- charging dock ---------------- */

const LED = { y: 1.4, step: 0.7, count: 6 };              // the dock's charge meter: lowest LED above the floor, spacing, number

/**
 * Charge-meter LEDs: they light up one by one from the bottom (one step a second, so each LED flashes far
 * below 2 times a second), stay full for a moment, then start again. Red at the bottom to green at the top.
 * When calm (reduced motion) they all glow steadily. y0 = the lowest LED's height in the room.
 */
function ledMaterial(calm, y0) {
  const level = floor(positionWorld.y.sub(y0).div(LED.step).add(0.5));
  const filled = floor(fract(time.div(LED.count + 2)).mul(LED.count + 2));
  const lit = max(step(level.add(0.5), filled), calm);
  const hue = mix(color(0xff4a2a), color(0x3dff8e), level.div(LED.count - 1).clamp());
  return new MeshStandardNodeMaterial({ color: 0x050505, roughness: 0.3, emissiveNode: hue.mul(mix(float(0.08), float(3.2), lit)) });
}

/**
 * The charging dock (front +z, origin = floor under the pad, standing on a floor at height floorY): a black pad
 * with a glowing ring and an amber battery pack charging on it, and a sapphire tower with the LED charge meter,
 * a status light, a plug and a cable to the battery.
 */
function chargingDock(calm, floorY) {
  const g = new Group(), black = gem('onyx'), chrome = metal('chrome'), cyan = glow(0x3fd8ff, 2.5), led = ledMaterial(calm, floorY + LED.y);
  g.add(at(box(4.2, 0.5, 3.6, black, 0.2), 0, 0.25, 0.4), at(box(1.8, 2.2, 1.3, gem('amber'), 0.3), 0, 1.6, 0.5));
  for (const x of [-0.45, 0.45]) g.add(at(cylinder(0.16, 0.25, chrome, 16), x, 2.75, 0.5));
  g.add(at(box(3.0, 6.4, 1.3, gem('sapphire'), 0.35), 0, 3.2, -1.35), at(cylinder(0.45, 0.25, chrome, 24), -0.75, 4.2, -0.65, QUARTER));
  for (let i = 0; i < 3; i++) g.add(at(box(1.0, 0.1, 0.06, black, 0.03), -0.75, 1.3 + i * 0.3, -0.68));
  const lights = group(at(tyre(1.3, 0.16, cyan, 40), 0, 0.52, 0.5), at(ball(0.3, cyan), 0, 6.45, -1.35));
  for (let i = 0; i < LED.count; i++) lights.add(at(box(0.9, 0.38, 0.2, led, 0.08), 0.6, LED.y + i * LED.step, -0.68));
  g.add(noShadow(lights), cable([[-0.75, 4.2, -0.5], [-0.9, 3.4, 0.1], [-0.45, 2.9, 0.5]], 0.09, rubber()));
  g.add(bolts([[-1.25, 0.5, 2.05, 'z'], [1.25, 0.5, 2.05, 'z'], [-1.25, 5.9, -0.68, 'z'], [1.25, 5.9, -0.68, 'z']], chrome, 0.14));
  return g;
}

/* ---------------- odds and ends ---------------- */

/** A column radiator for under the window (front +z, origin = floor under its middle): pearl fins, pipes, a brass valve. */
function radiator() {
  const g = new Group(), paint = gem('pearl');
  for (let i = 0; i < 11; i++) g.add(at(box(0.42, 4.4, 0.7, paint, 0.18), -3.0 + i * 0.6, 3.6, 0));
  for (const y of [1.6, 5.6]) g.add(at(cylinder(0.16, 6.6, paint, 16), 0, y, 0, 0, 0, QUARTER));
  for (const x of [-2.8, 2.8]) g.add(at(box(0.3, 1.4, 0.4, paint, 0.1), x, 0.7, -0.1));
  g.add(at(cylinder(0.2, 0.6, metal('brass'), 16), 3.6, 1.6, 0, 0, 0, QUARTER));
  return g;
}

/** A big cable drum lying on its side (axis along z): gunmetal flanges, sapphire cable wound on it, a loose end. */
function cableDrum() {
  return group(
    at(cylinder(1.3, 1.6, gem('sapphire'), 40), 0, 0, 0, QUARTER),
    at(cylinder(1.6, 0.2, metal('gunmetal'), 40), 0, 0, 0.9, QUARTER), at(cylinder(1.6, 0.2, metal('gunmetal'), 40), 0, 0, -0.9, QUARTER),
    at(cylinder(0.3, 2.2, metal('chrome'), 20), 0, 0, 0, QUARTER),
    cable([[0, -1.25, 0.4], [1.2, -1.55, 1.4], [2.6, -1.58, 1.6]], 0.12, gem('sapphire')),
  );
}

/** A crate of spare wheels (origin = floor under its middle). */
function wheelCrate() {
  const g = group(at(box(3.2, 2.0, 2.4, gem('topaz'), 0.2), 0, 1.0, 0));
  for (const [x, z, r] of [[-0.85, 0.3, 0.2], [0.8, 0.45, -0.25], [0.0, -0.45, 0.1]]) {      // standing up, facing out
    g.add(at(tyre(0.75, 0.5, rubber(), 32), x, 2.2, z, QUARTER, 0, r), at(cylinder(0.45, 0.52, metal('steel'), 20), x, 2.2, z, QUARTER, 0, r));
  }
  return g;
}

/** A thin metal frame around a sheet (w × h); front +z. */
function sheetFrame(w, h, material) {
  const t = 0.18;
  return group(
    at(box(w + t * 2, t, 0.14, material, 0.05), 0, h / 2 + t / 2, 0), at(box(w + t * 2, t, 0.14, material, 0.05), 0, -h / 2 - t / 2, 0),
    at(box(t, h, 0.14, material, 0.05), -w / 2 - t / 2, 0, 0), at(box(t, h, 0.14, material, 0.05), w / 2 + t / 2, 0, 0),
  );
}

/** A blueprint sheet (front +z) w wide showing drawing n: in a thin frame of metal `framed`, or (null) taped up. */
function poster(w, n, framed) {
  const h = w / SHEET_ASPECT, g = group(at(blueprint(w, n), 0, 0, 0.01));
  if (framed) g.add(sheetFrame(w, h, metal(framed)));
  else for (const [sx, sy, r] of [[-1, 1, 0.5], [1, 1, -0.5], [-1, -1, -0.4], [1, -1, 0.45]]) g.add(at(tape(0.9, 0.32), sx * (w / 2 - 0.1), sy * (h / 2 - 0.1), 0.03, 0, 0, r));
  return g;
}

/**
 * All the dressing, in room coordinates. room = the room box (walls at x0 / x1 / z0, floor at y0).
 * calm = a 0–1 uniform for reduced motion (the LEDs stop blinking). Returns { props: Group, ironTip: Vector3 }.
 */
export function shopProps(room, calm) {
  const g = new Group(), { x0, x1, z0: back, y0 } = room;
  const faceLeft = -QUARTER, faceRight = QUARTER;            // turn a +z front towards -x / +x

  // back-right corner: rolling tool chest, tall locker, and the tool wall above
  g.add(at(toolChest(), 16.5, y0, back + 1.75), at(locker(), 21.75, y0, back + 1.6), toolWall(back));
  // back-left corner: the tall rack of parts bins
  g.add(at(tallRack(), x0 + 4.0, y0, back + 1.4));
  // the bench: soldering station on the left, a blueprint lying next to the robot
  g.add(solderingStation(), at(blueprint(4.2, 3), -7.3, 0.02, 0.35, -QUARTER, 0, 0.12));
  // under the bench: a cable drum and a crate of wheels
  g.add(at(cableDrum(), -6.6, y0 + 1.6, -3.0), at(wheelCrate(), -1.8, y0, -3.6, 0, 0.15, 0));
  // left wall: radiator under the window, the charging dock further forward, another crate of wheels on the floor
  g.add(at(radiator(), x0 + 0.5, y0, 1.0, 0, faceRight, 0), at(chargingDock(calm, y0), x0 + 2.4, y0, 9.6, 0, faceRight, 0));
  g.add(at(wheelCrate(), x0 + 4.2, y0, 5.6, 0, 0.5, 0));
  // right wall: the low parts shelf and a cabinet of little drawers (far enough forward that the camera never gets there)
  g.add(at(lowRack(), x1 - 1.4, y0, 13.2, 0, faceLeft, 0), at(drawerCabinet(6, 5), x1, 6.2, 16.6, 0, faceLeft, 0));
  // blueprints on the walls
  g.add(at(poster(6.2, 0, null), 7.4, 9.7, back), at(poster(4.6, 1, 'brass'), 4.6, 4.2, back));
  g.add(at(poster(7.0, 2, 'gunmetal'), x1, 6.6, 2.6, 0, faceLeft, 0), at(poster(5.0, 3, null), x1, 5.4, 10.3, 0, faceLeft, 0));
  g.add(at(poster(5.6, 4, null), x0, 5.2, 9.8, 0, faceRight, 0), at(poster(4.4, 0, 'brass'), x0, 5.6, 15.6, 0, faceRight, 0));
  return { props: g, ironTip: IRON_TIP };
}
