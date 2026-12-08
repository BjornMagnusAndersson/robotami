// @ts-check
/* ---------------------------------------------------------------
   The oil can of the ring's corner (src/scenes/swig.js): a chunky
   toy can – a round ruby body with gold bands, a glowing gold stripe
   (the oil inside is gold, like the glow it gives a robot), a little
   gold cap and a long gold spout – hanging by its chrome handle from
   the referee crane's hook (src/scenes/ring.js). It is drawn round the
   point it hangs from: (0, 0, 0) is the top of its handle, the spout
   points along +X, and tipping it about Z pours.
   Baked into a few meshes (one per material); nothing here moves by
   itself.
   --------------------------------------------------------------- */
import { Group } from 'three/webgpu';
import { lathe, cylinder, rod, ball, ring, merged, at } from '../gfx/shapes.js';
import { gem, metal, glow } from '../gfx/paint.js';

const GOLD = 0xffc247;
const SIZE = 2.2;                                    // drawn at one unit across, then made this big (a toy can a robot's head can drink from)
const TIP = [0.97, -0.19, 0];                        // the spout's tip, at one unit
// where the spout's tip is, from the top of the handle (the can hangs from there)
export const SPOUT = /** @type {[number, number, number]} */ (TIP.map(v => v * SIZE));

/** Build the oil can (see the top of this file). Returns its group, hanging from (0, 0, 0). */
export function oilCan() {
  const g = new Group(), gold = metal('gold'), chrome = metal('chrome');
  // the body: a wide round tin with a sloping shoulder up to a short neck
  g.add(lathe([[0, -1.05], [0.4, -1.05], [0.44, -1.01], [0.44, -0.6], [0.36, -0.48], [0.14, -0.4], [0.12, -0.32], [0, -0.32]], gem('ruby'), 32));
  g.add(at(ring(0.445, 0.03, gold, 32), 0, -1, 0), at(ring(0.445, 0.03, gold, 32), 0, -0.62, 0));
  g.add(at(cylinder(0.447, 0.1, glow(GOLD, 2.5), 32), 0, -0.81, 0));
  g.add(at(cylinder(0.14, 0.08, gold, 20), 0, -0.3, 0));
  // the spout: thick at the body, a long thin pipe up and out, a little ball at its tip
  g.add(rod([0.22, -0.66, 0], [0.48, -0.5, 0], 0.08, gold, 12), rod([0.4, -0.55, 0], TIP, 0.04, gold, 10), at(ball(0.055, gold, 12), TIP[0], TIP[1], TIP[2]));
  // the handle: an arch over the top that hangs on the hook, with its two legs down to the shoulder
  g.add(at(ring(0.26, 0.04, chrome, 24, Math.PI), 0, -0.26, 0, -Math.PI / 2, 0, 0));
  g.add(rod([-0.26, -0.26, 0], [-0.26, -0.47, 0], 0.04, chrome, 8), rod([0.26, -0.26, 0], [0.26, -0.47, 0], 0.04, chrome, 8));
  const can = merged(g);
  can.scale.setScalar(SIZE);
  return can;
}
