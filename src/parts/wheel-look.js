// @ts-check
/* ---------------------------------------------------------------
   The look of a driven wheel, shared by the ready cars and the loose
   wheels (one wheel look, many sizes). It only makes meshes: the
   physics of a wheel is its link in the part (see PARTS.md).
   --------------------------------------------------------------- */
import { Group } from 'three/webgpu';
import { at, box, cylinder, tyre } from '../gfx/shapes.js';
import { glow, rubber } from '../gfx/paint.js';

const CYAN = 0x3fd8ff;                     // power glows cyan (the HUD's cyan)
const TURN = Math.PI * 2;

/**
 * One wheel's shapes round its axle, the Y axis, with its outside towards +Y: a black tyre with chunky tread blocks
 * in a zigzag, a candy rim in the main paint, and on the outside a metal hub ring, a glowing cyan power ring and a
 * metal cap with spokes across the glow (a turbine). The ready car's wheel is the measure: r = 0.93 tyre radius,
 * w = 0.85 wide; other sizes scale it (radial sizes with r, sizes along the axle with w).
 * sides = how smooth the tyre is, treads = tread blocks round it, spokes = spokes across the glow.
 */
export function wheelShapes(paint, { r = 0.93, w = 0.85, sides = 20, treads = 10, spokes = 3 } = {}) {
  const g = new Group(), dark = rubber(), k = r / 0.93, a = w / 0.85;
  /** A size across the wheel (radial), and one along the axle, both scaled from the ready car's wheel. */
  const R = v => +(v * k).toFixed(3), A = v => +(v * a).toFixed(3);
  g.add(tyre(r, w, dark, sides));
  for (let i = 0; i < treads; i++) {                                         // tread blocks, one side then the other
    const t = (i / treads) * TURN;
    g.add(at(box(R(0.12), A(0.42), R(0.3), dark), Math.cos(t) * R(0.94), A(i % 2 ? 0.2 : -0.2), Math.sin(t) * R(0.94), 0, -t, 0));
  }
  g.add(cylinder(R(0.64), A(0.76), paint.main, 16));                         // rim
  g.add(cylinder(R(0.44), A(0.8), paint.metal, 12));                         // hub ring
  g.add(cylinder(R(0.36), A(0.82), glow(CYAN, 3), 16));                      // power ring
  g.add(cylinder(R(0.17), A(0.9), paint.metal, 12));                         // cap
  for (let i = 0; i < spokes; i++) {                                         // spokes across the glow, on the outside
    const t = (i / spokes) * TURN;
    g.add(at(box(R(0.3), A(0.05), R(0.1), paint.metal), Math.cos(t) * R(0.27), A(0.43), Math.sin(t) * R(0.27), 0, -t, 0));
  }
  return g;
}
