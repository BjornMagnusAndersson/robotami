// @ts-check
/* ---------------------------------------------------------------
   The tilt table (Hallaborð) and its tilt meter (Hallamælir) in the
   test hall – our own chunky lab prop: a candy-blue steel table on a
   gunmetal frame, a dark rubber top with chrome grip strips, a
   yellow-and-black stop lip along its hinge, a chrome hinge barrel on
   the floor and a hydraulic ram under its far half that pushes it up.
   On its front edge, out at the far end, the tilt meter: a round gauge bolted
   to the table, a hanging needle that always points straight down (as
   on a real inclinometer), so it reads how far the table leans – a
   tick for every notch (5°), a gold arc filling up to the needle and a
   ruby mark where the last robot tipped.
   The physics is src/sim/tilt.js (the table, its sums); this file only
   shows it: the test drive tells it the slope after every physics
   step. Few pieces, shared materials, one shader for the gauge (cheap
   on the old iPad's floor tier). Drawing only.
   --------------------------------------------------------------- */
import { CircleGeometry, Group, Mesh, MeshStandardNodeMaterial, Vector3 } from 'three/webgpu';
import { uniform, uv, float, abs, step, length, atan, mix, max, color } from 'three/tsl';
import { roundBox, roundCylinder, cylinder, at } from '../gfx/shapes.js';
import { gem, metal, rubber } from '../gfx/paint.js';
import { hazard, CYAN, AMBER } from '../gfx/holo.js';
import { ink, toLine } from '../gfx/lines.js';
import { TILT } from '../sim/tilt.js';

const RAD = Math.PI / 180;
const GAUGE = { r: 1.35, in: 1.8, up: 1.7 };     // the gauge: its radius, how far in from the far edge (clear of the robot), how high over the table's top
const RAM = { at: 0.55, r: 0.28, under: 0.1 };    // the ram: where under the plate (part of its width from the hinge), its sleeve's radius, how far up into the plate it holds
const STRIPS = 6;                                 // chrome grip strips across the rubber top

let face = null;                                  // the gauge's face material and its uniforms: made once for the whole game

/**
 * The gauge's face (a disc, picture coordinates 0–1, facing out of the table's front): dark glass; a tick for every
 * notch from straight down (0) round towards the hinge's side to the top (TILT.top), longer gold ones every five; a
 * gold arc filled up to the slope now (`shown`, radians) and a ruby mark at the slope the last robot tipped at (`tip`,
 * radians; −1: none). Turned with the table, so a needle hanging straight down reads its slope.
 */
function faceOnce() {
  if (face) return face;
  const shown = uniform(0), tip = uniform(-1);
  const c = uv().sub(0.5).mul(2), r = length(c);
  const a = atan(c.x, c.y.negate());                                          // 0 straight down, growing towards +X
  const span = step(-0.02, a).mul(step(a, TILT.top * RAD + 0.02));
  const notch = TILT.notch * RAD, edge = toLine(a, notch).mul(r);              // how far round to the nearest notch (face units)
  const major = toLine(a, notch * 5).mul(r);
  const ticks = ink(edge, 0.025).mul(step(0.74, r)).mul(step(r, 0.9)).mul(span);
  const bigs = ink(major, 0.035).mul(step(0.62, r)).mul(step(r, 0.92)).mul(span);
  const arc = step(0.5, r).mul(step(r, 0.6)).mul(step(0, a)).mul(step(a, shown));
  const mark = ink(abs(a.sub(tip)).mul(r), 0.05).mul(step(0.62, r)).mul(step(r, 0.95)).mul(step(0, tip));
  const m = new MeshStandardNodeMaterial({ metalness: 0, roughness: 0.12 });
  m.colorNode = mix(color(0x0a1422), color(0x16304a), step(0.97, r));
  m.emissiveNode = color(AMBER).mul(arc.mul(2.6).add(bigs.mul(2.2))).add(color(CYAN).mul(ticks.mul(1.4))).add(color(0xff3b5c).mul(mark.mul(3)))
    .add(color(CYAN).mul(max(float(0), float(1).sub(r)).mul(0.08)));
  face = { material: m, shown, tip };
  return face;
}

/**
 * The tilt table's looks for the hall (LAYOUT.table: hinge, width, depth, thick, lip – src/scenes/hall.js), hidden
 * until shown. Returns { group, meshes, show(on), set(degrees, tipped) – the slope now, and the notch the last robot
 * tipped at (null: none) – and spot(at) – the gauge's middle in the world (where Hannes points) }.
 * @param {{ hinge: number[], width: number, depth: number, thick: number, lip: number[] }} table
 */
export function createTableLooks(table) {
  const { hinge: [hx, hz], width: w, depth: d, thick: t, lip: [lw, lh] } = table, F = faceOnce();
  const group = new Group(), plate = new Group();
  group.position.set(hx, 0, hz);
  // the frame on the floor: two long feet, a cross beam under the ram, the hinge's barrel and its knuckles
  for (const s of [-1, 1]) group.add(at(roundBox(w, 0.18, 0.5, metal('gunmetal'), 0.06, 2), -w / 2, 0.09, s * (d / 2 - 0.5)));
  group.add(at(roundBox(0.6, 0.22, d - 0.6, metal('gunmetal'), 0.08, 2), -w * RAM.at, 0.11, 0));
  group.add(at(cylinder(0.2, d, metal('chrome'), 20), 0, 0.2, 0, Math.PI / 2));
  for (const z of [-d / 2 + 0.4, 0, d / 2 - 0.4]) group.add(at(roundBox(0.55, 0.5, 0.6, metal('gunmetal'), 0.12, 2), 0, 0.22, z));
  // the plate (it turns round the hinge): steel, a rubber top with grip strips, the stop lip, the gauge on its front edge
  plate.add(at(roundBox(w, t, d, gem('sapphire'), 0.12, 2), -w / 2, t / 2, 0));
  plate.add(at(roundBox(w - lw - 0.3, 0.06, d - 0.4, rubber(0x1b2026), 0.03, 1), -(w + lw) / 2, t + 0.01, 0));
  for (let i = 0; i < STRIPS; i++) plate.add(at(roundBox(0.12, 0.04, d - 0.7, metal('chrome'), 0.02, 1), -lw - 1 - i * (w - lw - 2) / (STRIPS - 1), t + 0.05, 0));
  plate.add(at(roundBox(lw, lh, d, hazard(), 0.1, 2), -lw / 2, t + lh / 2, 0));
  const gauge = new Group(), needle = new Group();
  gauge.add(at(roundCylinder(GAUGE.r + 0.15, 0.3, metal('gunmetal'), 0.08, 40), 0, 0, -0.15, Math.PI / 2));
  gauge.add(at(cylinder(GAUGE.r + 0.05, 0.08, metal('chrome'), 40), 0, 0, 0.02, Math.PI / 2));
  const dial = new Mesh(new CircleGeometry(GAUGE.r, 64), F.material);
  dial.position.z = 0.07;
  gauge.add(dial);
  needle.add(at(roundBox(0.09, GAUGE.r * 0.9, 0.04, gem('ruby'), 0.03, 1), 0, -GAUGE.r * 0.45, 0.12));
  needle.add(at(roundCylinder(0.16, 0.1, metal('chrome'), 0.03, 20), 0, 0, 0.14, Math.PI / 2));
  gauge.add(needle);
  gauge.add(at(roundBox(0.3, GAUGE.up, 0.2, metal('gunmetal'), 0.06, 1), 0, -GAUGE.up / 2, -0.1));    // its post down to the table
  plate.add(at(gauge, -w + GAUGE.in, t + GAUGE.up, d / 2 - 0.35));
  group.add(plate);
  // the ram (it lies folded under the plate when it is flat): a sleeve turning on the cross beam, its rod sliding out
  // of it to the plate's underside – both as long as the way between them needs (scaled pieces of length 1)
  const ram = new Group(), sleeve = new Group(), rod = new Group(), collar = cylinder(RAM.r * 1.3, 0.2, metal('chrome'), 20);
  const base = new Vector3(-w * RAM.at, 0.05, 0), top = new Vector3(), up = new Vector3(0, 1, 0), dir = new Vector3();
  sleeve.add(at(cylinder(RAM.r, 1, metal('gunmetal'), 20), 0, 0.5, 0));
  rod.add(at(cylinder(RAM.r * 0.5, 1, metal('chrome'), 16), 0, 0.5, 0));
  ram.add(sleeve, collar, rod);
  ram.position.copy(base);
  group.add(ram);
  group.visible = false;
  const meshes = [];
  group.traverse(o => { if (/** @type {any} */ (o).isMesh) meshes.push(o); });

  return {
    group,
    meshes,
    /** Show the table (it is out) or hide it. @param {boolean} on */
    show(on) { group.visible = on; },
    /**
     * The slope now (degrees: the plate turns, the ram reaches up to it, the needle hangs straight down, the arc fills to
     * it) and the notch the last robot tipped at (null: none yet).
     * @param {number} degrees
     * @param {number | null} tipped
     */
    set(degrees, tipped) {
      const a = degrees * RAD;
      plate.rotation.z = -a;
      needle.rotation.z = a;
      F.shown.value = a;
      F.tip.value = tipped === null ? -1 : tipped * TILT.notch * RAD;
      const x = -w * RAM.at, y = RAM.under;                          // the point under the plate the rod holds, turned with it
      top.set(x * Math.cos(a) + y * Math.sin(a), -x * Math.sin(a) + y * Math.cos(a), 0);
      dir.copy(top).sub(base);
      const len = Math.max(0.01, dir.length());
      ram.quaternion.setFromUnitVectors(up, dir.divideScalar(len));
      sleeve.scale.y = 0.55 * len;
      collar.position.y = 0.55 * len;
      rod.position.y = 0.45 * len;
      rod.scale.y = 0.55 * len;
    },
    /** The gauge's middle in the world, written into `at` (where Hannes points at the tilt meter). @param {Vector3} out */
    spot(out) { return out.set(0, 0, 0).applyMatrix4(dial.matrixWorld); },
  };
}
