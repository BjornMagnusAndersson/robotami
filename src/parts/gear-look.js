// @ts-check
/* ---------------------------------------------------------------
   The look of a wheel's gear (Gírval, src/parts/gear.js): a chunky
   cog on the wheel's hub, so a geared wheel reads at a glance without
   a word – a small cyan cog for Hratt (the hare), a big gold cog for
   Sterkt (the snail with muscles). No gear, no cog: the wheel is as it
   always was. The cog is one glued piece per gear and wheel size
   (bakePiece), so a robot's four geared wheels cost a handful of draw
   calls; it sits on the wheel's outer face, on the wheel's own pivot,
   and turns with the wheel.
   --------------------------------------------------------------- */
import { Group, Vector3, Quaternion } from 'three/webgpu';
import { at, box, cylinder } from '../gfx/shapes.js';
import { glow, rubber } from '../gfx/paint.js';
import { bakePiece } from '../gfx/merge.js';

const TURN = Math.PI * 2;
const UP = new Vector3(0, 1, 0);

/**
 * How each gear's cog looks: its glow, how wide it is (a share of the tyre's radius) and how many teeth it has. Hratt's is
 * small and quick (a few teeth), Sterkt's big and strong (many) – the small cog turns the big one round slowly.
 * @type {Record<string, { colour: number, size: number, teeth: number }>}
 */
export const COGS = {
  fast: { colour: 0x3fd8ff, size: 0.36, teeth: 8 },
  strong: { colour: 0xffc247, size: 0.58, teeth: 12 },
};

/**
 * The cog's shapes round the Y axis, its face (at the top) on the wheel's outer side: a glowing toothed disc with a
 * dark axle hole. r = the tyre's radius, w = its width.
 * @param {string} gear
 * @param {number} r
 * @param {number} w
 */
function cogShapes(gear, r, w) {
  const { colour, size, teeth } = COGS[gear], g = new Group(), body = glow(colour, 2.5), R = r * size, t = Math.max(0.1, w * 0.16);
  const y = w * 0.5 + t / 2;                                                    // sits on the wheel's outer face (just past its cap)
  g.add(at(cylinder(R * 0.8, t, body, 20), 0, y, 0));                           // the disc
  for (let i = 0; i < teeth; i++) {                                             // chunky teeth round it
    const a = (i / teeth) * TURN;
    g.add(at(box(R * 0.42, t, R * 0.36, body), Math.cos(a) * R * 0.86, y, Math.sin(a) * R * 0.86, 0, -a, 0));
  }
  g.add(at(cylinder(R * 0.26, t + 0.04, rubber(), 12), 0, y, 0));              // the axle hole
  return g;
}

/**
 * A wheel's cog for `link` (a wheel motor link of a part): pointing out along the link's axis, on the side the wheel's
 * pivot lies out from the part's middle (a ready car's left wheel: out to the left; a loose wheel: up its own Y).
 * @param {string} gear
 * @param {Link} link
 * @param {{ [key: string]: any }} look  the part's look (the cog has no paint of its own)
 */
export function gearCog(gear, link, look) {
  const { r, h } = link.collider[0], axis = new Vector3(...link.axis), out = Math.sign(axis.dot(new Vector3(...link.pos))) || 1;
  const piece = bakePiece(`gear:${gear}:${r}:${h}`, () => cogShapes(gear, r, h), look), turned = new Group();
  turned.quaternion.copy(new Quaternion().setFromUnitVectors(UP, axis.multiplyScalar(out).normalize()));
  return turned.add(piece);
}
