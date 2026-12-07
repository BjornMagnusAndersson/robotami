// @ts-check
/* ---------------------------------------------------------------
   The look of a wheel's gear (Gírval, src/parts/gear.js): a chunky
   toy cog bolted onto the wheel's hub, so a geared wheel reads at a
   glance without a word – a small cyan cog for Hratt (the hare), a big
   gold cog for Sterkt (the snail with muscles). No gear, no cog: the
   wheel is as it always was. Each cog is a thick toothed plate with
   bevelled teeth (shapes.js cog), a raised hub boss in the part's own
   metal and a dark hex axle hole – Hratt's candy cyan with a glowing
   ring round its boss, Sterkt's polished gold with four bolts. It is
   one glued piece per gear and wheel size (bakePiece), in materials
   robots already draw with (and one more: the gold or the cyan), so
   geared wheels add no draw calls of their own; it sits on the wheel's
   outer face, on the wheel's own pivot, and turns with the wheel.
   --------------------------------------------------------------- */
import { Group, Vector3, Quaternion } from 'three/webgpu';
import { at, bolts, cog, cylinder, flatRing, lathe } from '../gfx/shapes.js';
import { gem, glow, metal, rubber } from '../gfx/paint.js';
import { bakePiece } from '../gfx/merge.js';

const UP = new Vector3(0, 1, 0);
const CYAN = 0x3fd8ff;                     // the wheel's own power glow (wheel-look.js): the same material, so no new draw call

/**
 * How each gear's cog looks: its body's material, how wide it is (a share of the tyre's radius), how many teeth it
 * has and how thick it is (a share of its own width). Hratt's is small and quick (a few teeth), Sterkt's big and
 * strong (many) – the small cog turns the big one round slowly.
 * @type {Record<string, { body: () => any, size: number, teeth: number, thick: number }>}
 */
const COGS = {
  fast: { body: () => gem('aquamarine'), size: 0.44, teeth: 8, thick: 0.34 },
  strong: { body: () => gem('citrine'), size: 0.62, teeth: 12, thick: 0.27 },
};

/**
 * The cog's shapes round the Y axis, its face (at the top) on the wheel's outer side: the toothed plate, the raised
 * boss in the part's metal with a dark hex axle hole, and Hratt's glowing ring or Sterkt's four bolts round the boss.
 * r = the tyre's radius, w = its width; the cog starts just past the wheel's cap and spokes (0.54 of the width out).
 * @param {string} gear
 * @param {number} r
 * @param {number} w
 * @param {{ metal: any }} paint  the part's paint slots (bakePiece's stand-ins)
 */
function cogShapes(gear, r, w, paint) {
  const { body, size, teeth, thick } = COGS[gear], g = new Group(), steel = metal('steel'), round = v => +v.toFixed(3);
  const R = round(r * size), t = round(R * thick), base = w * 0.54, face = base + t;
  const boss = round(R * (gear === 'fast' ? 0.4 : 0.32)), lift = round(R * 0.14);
  g.add(at(cog(R, t, teeth, body(), 0.76, round(t * 0.22)), 0, base + t / 2, 0));                 // the toothed plate
  g.add(at(lathe([[boss, -lift], [boss, lift * 0.45], [round(boss * 0.8), lift], [0, lift]], steel, 12), 0, face, 0));   // the hub boss, its top edge chamfered
  g.add(at(cylinder(round(boss * 0.42), 0.02, rubber(), 6), 0, face + lift, 0));                 // the hex axle hole
  if (gear === 'fast') {
    g.add(at(flatRing(round(boss * 1.06), round(boss * 1.32), glow(CYAN, 3), 24), 0, face + 0.004, 0));   // the glowing ring round the boss
  } else {
    const spots = [0, 1, 2, 3].map(i => [Math.cos((i + 0.5) * Math.PI / 2) * R * 0.52, face, Math.sin((i + 0.5) * Math.PI / 2) * R * 0.52]);
    g.add(bolts(spots, steel, round(R * 0.07)));                                            // four bolts holding it on
  }
  return g;
}

/**
 * A wheel's cog for `link` (a wheel motor link of a part): pointing out along the link's axis, on the side the wheel's
 * pivot lies out from the part's middle (a ready car's left wheel: out to the left; a loose wheel: up its own Y).
 * @param {string} gear
 * @param {Link} link
 * @param {{ [key: string]: any }} look  the part's look (the boss and bolts are in its metal)
 */
export function gearCog(gear, link, look) {
  const { r, h } = link.collider[0], axis = new Vector3(...link.axis), out = Math.sign(axis.dot(new Vector3(...link.pos))) || 1;
  const piece = bakePiece(`gear:${gear}:${r}:${h}`, paint => cogShapes(gear, r, h, paint), look), turned = new Group();
  turned.quaternion.copy(new Quaternion().setFromUnitVectors(UP, axis.multiplyScalar(out).normalize()));
  return turned.add(piece);
}
