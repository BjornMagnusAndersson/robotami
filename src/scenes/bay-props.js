// @ts-check
/* ---------------------------------------------------------------
   The hi-tech side of the assembly bay: the pedestal the robot stands
   on (its turntable is in shop.js, because it turns), the parts racks
   with their glowing slots, the status screens on the back wall, two
   hologram projectors, and the lighting rig under the ceiling (light
   bars and the halo ring over the pad, which the robot's paint
   reflects). Our own designs: chunky, readable, lots of light.

   Everything here stands still, so shop.js bakes it into a few big
   meshes, one per material. The moving pictures (screens, holograms,
   pad rings) move inside their shaders (gfx/holo.js).

   Units: 1 = 10 cm. The pad's top is y = 0 with the robot on it at
   the origin; the floor is lower (floorY). The camera stays in front
   of the robot (z > -2), so the back half of the bay can hold tall
   things; the side walls only get flat or low ones.
   --------------------------------------------------------------- */
import { Group, Mesh, PlaneGeometry, Vector3 } from 'three/webgpu';
import { cylinder, capsule, tyre, rod, ball, tube, ring, flatRing, at } from '../gfx/shapes.js';
import { gem, metal, glow, rubber } from '../gfx/paint.js';
import { pad, screens, holo, beam, hazard, beacon, cyan, AMBER, GREEN } from '../gfx/holo.js';
import { box, group, noShadow } from './shop-props.js';

const QUARTER = Math.PI / 2;
export const PAD = { r: 5.45, turntable: 3.4 };               // the pad's outer radius, and the turntable's
export const KEY_LAMP = new Vector3(9, 20.2, 12.5);           // the spotlight that lights the robot from the front right
export const HALO_Y = 19.6;                                   // the halo ring's height over the pad

/** A small deterministic random number 0…1 for prop variety (the same every time the bay is built). */
const rand = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

/**
 * A flat sheet w wide (16:9) facing +z that shows readout n of a screen material (see readout() in gfx/holo.js:
 * u runs from n to n + 1). material = screens() for a real screen, holo() for a hologram.
 */
export function sheet(w, n, material) {
  const g = new PlaneGeometry(w, (w * 9) / 16), uvs = g.attributes.uv;
  for (let i = 0; i < uvs.count; i++) uvs.setX(i, n + 0.001 + uvs.getX(i) * 0.998);   // stay inside n … n + 1
  const m = new Mesh(g, material);
  m.receiveShadow = true;
  return m;
}

/** A status screen w wide showing readout n: 0 robot scan, 1 bars, 2 graphs, 3 radar, 4 status blocks. */
export const screenSheet = (w, n) => sheet(w, n, screens());

/** A screen in a chunky bezel with a status light under it (front +z, origin = the middle of the glass). */
function wallScreen(w, n) {
  const h = (w * 9) / 16;
  return group(sheet(w, n, screens()), at(box(w + 0.7, h + 0.7, 0.4, metal('gunmetal'), 0.15), 0, 0, -0.22),
    at(box(w * 0.3, 0.14, 0.1, cyan(), 0.04), -w * 0.3, -h / 2 - 0.2, 0.02), at(ball(0.12, beacon(GREEN), 12), w / 2 - 0.2, -h / 2 - 0.2, 0.02));
}

/* ---------------- the pedestal ---------------- */

/**
 * The pedestal: a round stage from the floor (floorY) up to the pad at y = 0. A hazard-striped bottom step, a second
 * step with a light ring, a slim glossy column with ribs, glowing slits and a light band, struts, and the platform on
 * top: a steel disc with a chrome rim, a ring of light under its edge, and the pad on its top.
 */
export function pedestal(floorY) {
  const g = new Group(), dark = metal('gunmetal'), steel = metal('steel');
  const step1 = floorY + 0.7, step2 = step1 + 0.7, deckY = -0.9, colH = deckY - step2, mid = step2 + colH / 2;
  g.add(at(cylinder(8.2, 0.7, hazard(), 96), 0, floorY + 0.35, 0), at(cylinder(6.9, 0.7, dark, 96), 0, step1 + 0.35, 0));
  g.add(noShadow(at(flatRing(6.55, 6.75, cyan(true), 128), 0, step2 + 0.01, 0)));
  g.add(at(cylinder(3.6, colH, gem('onyx'), 64), 0, mid, 0), noShadow(at(ring(3.66, 0.14, cyan(true), 64), 0, deckY - 1.4, 0)));
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a);
    if (i % 2) g.add(noShadow(at(box(0.14, colH - 3.4, 0.12, cyan(), 0.05), s * 3.62, mid - 0.9, c * 3.62, 0, a, 0)));
    else g.add(at(box(0.5, colH, 0.4, dark, 0.1), s * 3.62, mid, c * 3.62, 0, a, 0), rod([s * 3.7, deckY - 3.2, c * 3.7], [s * 5.0, deckY, c * 5.0], 0.2, dark));
  }
  g.add(at(cylinder(5.55, -deckY, steel, 96), 0, deckY / 2, 0), at(cylinder(5.62, 0.3, metal('chrome'), 96), 0, -0.17, 0));
  g.add(noShadow(at(flatRing(4.3, 5.3, cyan(), 96), 0, deckY - 0.01, 0, Math.PI, 0, 0)));
  g.add(at(flatRing(PAD.turntable + 0.1, PAD.r, pad(), 128), 0, 0.01, 0));
  return g;
}

/* ---------------- parts racks ---------------- */

/** What sits in a rack slot (its floor at y = 0): one of six kinds of robot parts. */
function slotContents(kind, seed) {
  const tilt = (rand(seed) - 0.5) * 0.5, steel = metal('steel');
  switch (kind) {
    case 0: return group(                                   // two wheels, standing up facing out
      at(tyre(0.62, 0.42, rubber(), 24), -0.32, 0.62, 0, QUARTER, 0, tilt), at(cylinder(0.36, 0.44, steel, 20), -0.32, 0.62, 0, QUARTER, 0, tilt),
      at(tyre(0.5, 0.38, rubber(), 24), 0.45, 0.5, 0.2, QUARTER, 0, -tilt), at(cylinder(0.3, 0.4, metal('brass'), 20), 0.45, 0.5, 0.2, QUARTER, 0, -tilt));
    case 1: return group(                                   // a stack of servo disks
      ...[0, 1, 2, 3].map(i => at(cylinder(0.5, 0.12, metal(i % 2 ? 'brass' : 'steel'), 24), 0, 0.08 + i * 0.16, 0)));
    case 2: return group(                                   // an arm link with a joint
      at(capsule(0.22, 1.2, gem('pearl')), 0, 0.9, 0, 0, 0, 0.3 + tilt), at(cylinder(0.3, 0.55, steel, 20), 0.25, 0.3, 0, QUARTER));
    case 3: return group(                                   // claw fingers on a pivot
      ...[0, 1, 2].map(i => at(box(0.22, 1.0, 0.36, steel, 0.09), -0.4 + i * 0.4, 0.6, 0, 0, 0, 0.3 - i * 0.3)),
      at(cylinder(0.18, 0.5, metal('brass'), 16), 0, 0.15, 0, 0, 0, QUARTER));
    case 4: return group(                                   // a cable spool
      at(cylinder(0.36, 0.7, gem('ruby'), 20), 0, 0.55, 0, 0, 0, QUARTER),
      at(cylinder(0.55, 0.08, gem('onyx'), 24), -0.38, 0.55, 0, 0, 0, QUARTER), at(cylinder(0.55, 0.08, gem('onyx'), 24), 0.38, 0.55, 0, 0, 0, QUARTER));
    default: return group(                                  // a battery pack with its terminals
      at(box(1.1, 0.8, 0.7, gem('amber'), 0.18), 0, 0.4, 0), at(cylinder(0.1, 0.2, metal('chrome'), 12), -0.25, 0.9, 0), at(cylinder(0.1, 0.2, metal('chrome'), 12), 0.25, 0.9, 0));
  }
}

const RACK = { cols: 3, rows: 5, w: 2.0, h: 3.7, d: 3.0 };     // slots per rack, and each slot's size

/**
 * A tall parts rack (front +z, origin = floor under its middle): a dark frame of slots, each with a cradle, a part,
 * a light strip along its top and a status light; one slot glows amber ("next part"). A lift runs up the front
 * on chrome rails with a part on its platform, and a beacon sits on top. seed varies the parts.
 * Returns { rack: Group, slots: [[x, y, z] the middle of each slot, rack coordinates] }.
 */
function partsRack(seed) {
  const g = new Group(), dark = metal('gunmetal'), slots = [];
  const W = RACK.cols * RACK.w + 0.6, H = RACK.rows * RACK.h + 1.4, front = RACK.d / 2;
  g.add(at(box(W, H, RACK.d, dark, 0.2), 0, H / 2, -0.1), at(box(W + 0.4, 0.6, RACK.d + 0.4, hazard(), 0.1), 0, 0.3, 0));
  for (let r = 0; r < RACK.rows; r++) {
    for (let c = 0; c < RACK.cols; c++) {
      const n = seed + r * RACK.cols + c, x = (c - (RACK.cols - 1) / 2) * RACK.w, y = 1.0 + r * RACK.h, next = n % 7 === 3;
      g.add(at(box(RACK.w - 0.2, RACK.h - 0.3, 0.2, gem('onyx'), 0.06), x, y + RACK.h / 2, front - 1.7));          // back of the slot
      g.add(at(box(RACK.w - 0.3, 0.12, 1.6, metal('steel'), 0.04), x, y + 0.15, front - 0.9));                    // its cradle
      g.add(noShadow(at(box(RACK.w - 0.3, 0.1, 0.1, next ? beacon(AMBER) : cyan(), 0.03), x, y + RACK.h - 0.35, front + 0.02)));
      g.add(noShadow(at(ball(0.09, beacon(next ? AMBER : GREEN), 10), x + RACK.w / 2 - 0.35, y + 0.4, front + 0.02)));
      g.add(at(slotContents(Math.floor(rand(n) * 6), n), x, y + 0.2, front - 0.9));
      slots.push([x, y + 1.2, front - 0.6]);
    }
    g.add(at(box(W, 0.2, RACK.d, metal('steel'), 0.05), 0, 1.0 + r * RACK.h, 0));                               // shelf
  }
  // the lift: chrome rails up the front, a platform with a part on it, and a beacon on top
  for (const s of [-1, 1]) g.add(at(cylinder(0.12, H - 1, metal('chrome'), 12), s * (W / 2 + 0.25), H / 2, front + 0.3));
  g.add(at(box(W - 0.6, 0.3, 1.2, gem('topaz'), 0.1), 0, 9.4, front + 0.75), at(slotContents(0, seed + 99), 0, 9.55, front + 0.75));
  g.add(at(cylinder(0.5, 0.4, dark, 24), 0, H + 0.2, 0), at(ball(0.42, beacon(AMBER), 20), 0, H + 0.6, 0));
  return { rack: g, slots };
}

/* ---------------- holograms, ceiling, light wall ---------------- */

/**
 * A hologram projector on the floor (origin = floor under it) throwing a fan of light up to a floating hologram:
 * readout n, w wide, its bottom edge `up` units above the floor. Front +z.
 */
function projector(n, w, up) {
  const g = new Group(), dark = metal('gunmetal'), lens = 1.5, h = (w * 9) / 16;
  g.add(at(box(2.2, 1.0, 1.8, dark, 0.2), 0, 0.5, 0), at(box(1.4, 0.5, 1.2, gem('onyx'), 0.15), 0, 1.15, 0));
  g.add(noShadow(at(cylinder(0.42, 0.12, cyan(true), 24), 0, lens - 0.08, 0)), at(tyre(0.5, 0.16, metal('chrome'), 24), 0, lens - 0.1, 0));
  const fan = noShadow(at(tube(w * 0.5, 0.3, up - lens, beam(), 4), 0, (up + lens) / 2, 0));
  fan.scale.set(1, 1, 0.12);                                       // a four-sided cone squashed flat: a fan of light under the hologram
  g.add(fan, noShadow(at(sheet(w, n, holo()), 0, up + h / 2, 0)));
  return g;
}

/**
 * The lighting rig under the ceiling (y = top): a halo ring over the pad (the robot's paint reflects it as a ring
 * of light), steel trusses across the bay and long light bars between them. x0 … x1, z0 … z1 = the room's walls.
 */
function ceilingRig({ x0, x1, z0, z1, y1: top }) {
  const g = new Group(), dark = metal('gunmetal'), halo = HALO_Y;
  g.add(noShadow(at(ring(5.4, 0.2, glow(0xe6f6ff, 5), 96), 0, halo, 0)), at(ring(5.4, 0.42, dark, 96), 0, halo + 0.4, 0));
  for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) g.add(rod([x * 3.9, halo + 0.6, z * 3.9], [x * 3.9, top, z * 3.9], 0.06, metal('steel')));
  for (let z = z0 + 5; z < z1; z += 9) {                           // trusses across the bay: top and bottom chords
    g.add(at(box(x1 - x0, 0.5, 0.5, dark, 0.06), (x0 + x1) / 2, top - 0.25, z), at(box(x1 - x0, 0.3, 0.3, dark, 0.05), (x0 + x1) / 2, top - 2.2, z));
    for (let x = x0 + 2; x < x1; x += 4) g.add(rod([x, top - 0.3, z], [x + 2, top - 2.2, z], 0.08, dark), rod([x + 2, top - 2.2, z], [x + 4, top - 0.3, z], 0.08, dark));
  }
  // the key spotlight's lamp, hanging from the ceiling and pointing at the robot
  const lamp = at(new Group(), KEY_LAMP.x, KEY_LAMP.y, KEY_LAMP.z);
  lamp.lookAt(0, 3, 0);
  lamp.add(at(cylinder(0.9, 1.6, dark, 32), 0, 0, -0.5, QUARTER), noShadow(at(cylinder(0.75, 0.1, glow(0xfff2e2, 6), 32), 0, 0, 0.32, QUARTER)));
  lamp.add(at(ring(0.92, 0.08, metal('chrome'), 32), 0, 0, 0.3, QUARTER));
  g.add(lamp, rod([KEY_LAMP.x, KEY_LAMP.y + 0.6, KEY_LAMP.z], [KEY_LAMP.x, top, KEY_LAMP.z], 0.1, dark));
  for (const x of [-12, 12]) {                                       // light bars running front to back
    g.add(at(box(1.0, 0.4, z1 - z0 - 4, dark, 0.1), x, top - 0.4, (z0 + z1) / 2), noShadow(at(box(0.6, 0.12, z1 - z0 - 4.4, glow(0xeaf4ff, 3), 0.05), x, top - 0.62, (z0 + z1) / 2)));
  }
  return g;
}

/**
 * The bay's dressing, in room coordinates. room = the room box (walls at x0 / x1 / z0 / z1, floor y0, ceiling y1).
 * Returns { props: Group, slots: [[x, y, z]] the world middles of the rack slots (where parts can fly from) }.
 */
export function bayProps(room) {
  const g = new Group(), { x0, x1, z0: back, z1, y0 } = room, slots = [];
  // parts racks in both back corners, turned a little towards the pad
  for (const s of [-1, 1]) {
    const { rack, slots: own } = partsRack(s > 0 ? 20 : 0);
    const x = s * (x1 - 4.2), z = back + 3.0, turn = -s * 0.35;
    g.add(at(rack, x, y0, z, 0, turn, 0));
    for (const [sx, sy, sz] of own) slots.push([x + sx * Math.cos(turn) + sz * Math.sin(turn), y0 + sy, z - sx * Math.sin(turn) + sz * Math.cos(turn)]);
  }
  // the back wall: a big screen with the robot scan in the middle, bars and graphs either side
  g.add(at(wallScreen(14, 0), 0, 7.6, back + 0.45), at(wallScreen(5.6, 1), -10.6, 11.6, back + 0.45), at(wallScreen(5.6, 2), 10.6, 11.6, back + 0.45));
  g.add(at(wallScreen(4.2, 3), x0 + 0.45, 7.5, 10, 0, QUARTER, 0), at(wallScreen(4.2, 4), x1 - 0.45, 7.5, 10, 0, -QUARTER, 0));
  // hologram projectors behind the pad, either side, their holograms turned towards it
  g.add(at(projector(3, 5.6, 9.6), -10.8, y0, back + 6.5, 0, 0.42, 0), at(projector(0, 5.6, 9.6), 10.8, y0, back + 6.5, 0, -0.42, 0));
  // the lighting rig, and a wall of soft light panels on the front wall (behind the camera: the robot's face reflects it)
  g.add(ceilingRig(room));
  for (const x of [-12, 0, 12]) g.add(noShadow(at(box(8, 12, 0.3, glow(0xdfe9f5, 2), 0.1), x, y0 + 15, z1 - 0.2)));
  return { props: g, slots };
}
