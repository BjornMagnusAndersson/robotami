// @ts-check
/* ---------------------------------------------------------------
   The drop tower (Fallturn) in the test hall – our own chunky lab
   prop: a gunmetal base with hazard stripes and two rubber landing
   pads, candy-blue posts holding a head block up high, and over each
   pad a cage of chrome rods with gold hoops – the ball's tube (see-
   through, so the fall shows from any side). A gold cradle rides up
   the middle with both balls on it – a mirror-bright steel ball and a
   matte orange foam ball of the same size – opens its jaws at the top
   and lets them go, then slides back down. Cyan marks up the middle
   post every two units (a square) show the height.
   The physics is src/sim/drop.js (the balls are real bodies; the
   carriage is how far up it has lifted them); this file only shows
   it: the test drive gives it the tower after every physics step, and
   the balls are drawn between steps. The frame is baked into a mesh
   per material (few draws on the old iPad); shared materials. Drawing
   only.
   --------------------------------------------------------------- */
import { Group, Vector3 } from 'three/webgpu';
import { roundBox, roundCylinder, ball, ring, rod, at, merged } from '../gfx/shapes.js';
import { gem, metal, rubber, glow } from '../gfx/paint.js';
import { hazard, CYAN } from '../gfx/holo.js';
import { DROP, towerFrame } from '../sim/drop.js';

const HOOP = 4;                          // a gold hoop round each tube every this many units
const BACK = 1.2;                        // how fast the open cradle slides back down (of the whole height, per second)

/**
 * The drop tower's looks for the hall (LAYOUT.drop: at, lanes, base – src/scenes/hall.js), hidden until shown.
 * Returns { group, meshes, show(on), step(tower) – the tower after a physics step (src/sim/drop.js), frame(dt, alpha) –
 * every drawn frame: the balls between the last two steps, the cradle, spot(out) – the pads' middle in the world (where
 * Hannes points) }.
 * @param {{ at: number[], lanes: number, base: number[] }} tower
 */
export function createTowerLooks(tower) {
  const { at: [x, z], lanes, base: [bw, bh, bd] } = tower, { half, top, postX, posts } = towerFrame(tower), P = DROP.post;
  const group = new Group();
  group.position.set(x, 0, z);
  /** Where ball i's tube stands along the tower (Z, from its middle): the heavy ball's first. */
  const lane = i => (i ? 1 : -1) * lanes / 2;
  const frame = new Group();                      // what never moves: baked into a few meshes (one per material)
  // the base: gunmetal with a hazard band round its foot, a rubber pad under each tube
  frame.add(at(roundBox(bw, bh, bd, metal('gunmetal'), 0.12, 2), 0, bh / 2, 0));
  frame.add(at(roundBox(bw + 0.06, 0.16, bd + 0.06, hazard(), 0.05, 1), 0, 0.08, 0));
  for (const i of [0, 1]) frame.add(at(roundCylinder(half + 0.15, 0.08, rubber(0x1b2026), 0.03, 32), 0, bh + 0.04, lane(i)));
  // the posts (outside each tube and between them) and the head block on top, with a citrine band
  for (const pz of posts) frame.add(at(roundBox(P, top - bh, P, gem('sapphire'), 0.15, 2), postX, (top + bh) / 2, pz));
  frame.add(at(roundBox(2 * half + P + 1.2, DROP.head, 2 * posts[2] + P + 0.4, metal('gunmetal'), 0.18, 2), -0.3, top + DROP.head / 2, 0));
  frame.add(at(roundBox(2 * half + P + 1.26, 0.3, 2 * posts[2] + P + 0.46, gem('citrine'), 0.08, 1), -0.3, top + 0.35, 0));
  // each tube: four chrome rods and gold hoops up it
  for (const i of [0, 1]) {
    for (const [dx, dz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const c = 0.72 * half;
      frame.add(rod([dx * c, bh, lane(i) + dz * c], [dx * c, top, lane(i) + dz * c], 0.06, metal('chrome'), 8));
    }
    for (let y = bh + HOOP; y < top; y += HOOP) frame.add(at(ring(half, 0.06, metal('gold'), 48), 0, y, lane(i)));
  }
  // height marks on the middle post's front: a cyan bar every two units (a square)
  for (let y = bh + 2; y < top - 0.5; y += 2) frame.add(at(roundBox(0.06, 0.12, 0.5, glow(CYAN, 2), 0.02, 1), postX + P / 2 + 0.03, y, 0));
  group.add(merged(frame));
  // the cradle: a bar along the posts' side and, per ball, two gold jaws that hold it from below (they slide apart to
  // let go)
  const cradle = new Group(), jaws = [];
  cradle.add(at(roundBox(0.5, 0.3, 2 * posts[2], metal('gunmetal'), 0.1, 1), postX + P / 2 + 0.15, 0, 0));
  for (const i of [0, 1]) {
    for (const s of [-1, 1]) {
      const jaw = at(roundBox(0.5, 0.18, 1.1 * half, metal('gold'), 0.06, 1), s * 0.3, 0, lane(i));
      jaw.userData.s = s;
      jaws.push(jaw);
      cradle.add(jaw);
    }
  }
  group.add(cradle);
  // the balls: mirror steel and matte orange foam
  const balls = [ball(DROP.r, metal('chrome'), 32), ball(DROP.r, rubber(0xff7a2a), 32)];
  group.add(...balls);
  group.visible = false;
  const meshes = [];
  group.traverse(o => { if (/** @type {any} */ (o).isMesh) meshes.push(o); });

  // the balls' places at the last two physics steps (in the group's frame), the cradle's lift and how open its jaws are
  const was = [new Vector3(), new Vector3()], now = [new Vector3(), new Vector3()];
  let lift = 0, open = 0, falling = false;

  return {
    group,
    meshes,
    /** Show the tower (it is out) or hide it. @param {boolean} on */
    show(on) { group.visible = on; },
    /**
     * The tower after a physics step: where its balls are, how far up the carriage holds them, whether it has let go.
     * @param {ReturnType<typeof import('../sim/drop.js').addDropTower>} t
     */
    step(t) {
      t.balls.forEach((b, i) => {
        const p = b.translation();
        was[i].copy(now[i]);
        now[i].set(p.x - x, p.y, p.z - z);
      });
      falling = t.phase === 'fall' || t.phase === 'landed';
      if (!falling) lift = t.carriage;
    },
    /** Every drawn frame: the balls between the last two steps (alpha), the cradle sliding back down once it let go. */
    frame(dt, alpha) {
      balls.forEach((b, i) => b.position.lerpVectors(was[i], now[i], alpha));
      if (falling) lift = Math.max(0, lift - BACK * dt);
      open += ((falling && lift > 0 ? 1 : 0) - open) * Math.min(1, dt * 10);
      cradle.position.y = bh - 0.09 + lift * DROP.high;
      for (const jaw of jaws) jaw.position.x = jaw.userData.s * (0.3 + open * 0.6);
    },
    /** The pads' middle in the world, written into `out` (where Hannes points at the tower). @param {Vector3} out */
    spot(out) { return out.set(x, bh + 1.5, z); },
  };
}
