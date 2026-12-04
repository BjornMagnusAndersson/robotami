// @ts-check
/* ---------------------------------------------------------------
   Garðsláttur – the mowing mission in the test hall's garden: a bed
   of grass with a few flowers in it. He drives a robot with a mower
   (the part "Sláttuvél", src/parts/tool.js) over the bed; its spinning
   blade cuts the grass under it – and a flower, if it goes over one.
   A cut flower looks shocked, droops, and stands up again after a
   while (nothing is ever lost). Stars, no timer:
     ★    some of the grass mowed (STARS.some of it)
     ★★   all the grass mowed (STARS.all of it: the last few tufts by
          a flower's soil or a corner don't stop him)
     ★★★  all the grass mowed and no flower hurt on the way
   The point is fine control: creeping, tight turns, a route round the
   flowers.

   The bed is a grid of grass tufts (GARDEN.cell apart), each standing
   or cut, and the flowers, each standing or drooping. Round every
   flower is a little circle of bare soil (no grass), so every tuft can
   be reached without touching a flower.

   How the blade cuts, as in real life: it is a spinning disc (the
   part's `mows` circle: round its link's pivot, across its axis). A
   tuft is cut where the disc crosses it – below the grass's top, within
   the disc's radius – while the blade turns faster than GARDEN.spin
   (a blade without power coasts to a stop and stops cutting). A disc
   held too high misses the grass but may still catch a flower (they are
   taller); a disc on its side cuts nothing. A flower is hit when the
   disc crosses its stem within the flower's own radius.

   Pure and step-counted: no clock and no randomness, so the same
   blades on the same steps always cut the same tufts (tests check it).
   --------------------------------------------------------------- */
import { Quaternion, Vector3 } from 'three/webgpu';

export const GARDEN = {
  cell: 0.25,             // a grass tuft every 0.25 units (2.5 cm) each way
  grass: 0.6,             // the grass's height: a blade lower than this cuts it
  flower: { h: 1.5, r: 0.35, soil: 0.8 },   // a flower's height, how far its leaves reach round its stem, the bare soil round it
  regrow: 1200,           // steps (20 s) until a hit flower stands up again
  spin: 5,                // the blade cuts while it turns faster than this against its robot (radians per second)
  level: 0.5,             // …and lies at least this flat (the up part of its axis): a blade on its side cuts nothing
};
export const STARS = { some: 0.3, all: 0.95 };   // the share of the grass mowed for ★ and for ★★

/**
 * The garden of a bed: bed = { centre: [x, z], half: [hx, hz], flowers: [[x, z], …] } (the test hall's LAYOUT.garden).
 * Returns { cols, rows, x0, z0, grass, cut, flowers, events, step(tick, blades), reset(), share, stars, hurt }:
 * grass[k] = 1 where tuft k grows (not on a flower's soil), cut[k] = 1 once it is cut (k = row × cols + col; its middle
 * at x0 + (col + ½)·cell, z0 + (row + ½)·cell); flowers = [{ x, z, hitAt }] (hitAt = the step it was hit, −1 standing);
 * events = what the last step did: [{ kind: 'cut', n } | { kind: 'hit' | 'regrow', i } | { kind: 'star', stars }].
 * @param {{ centre: [number, number], half: [number, number], flowers: [number, number][] }} bed
 */
export function createGarden(bed) {
  const { cell } = GARDEN, soil2 = GARDEN.flower.soil ** 2;
  const cols = Math.round(2 * bed.half[0] / cell), rows = Math.round(2 * bed.half[1] / cell);
  const x0 = bed.centre[0] - bed.half[0], z0 = bed.centre[1] - bed.half[1];
  const flowers = bed.flowers.map(([x, z]) => ({ x, z, hitAt: -1 }));
  const grass = new Uint8Array(cols * rows), cut = new Uint8Array(cols * rows);
  for (let k = 0; k < grass.length; k++) {
    const x = x0 + (k % cols + 0.5) * cell, z = z0 + (Math.floor(k / cols) + 0.5) * cell;
    grass[k] = flowers.every(f => (x - f.x) ** 2 + (z - f.z) ** 2 > soil2) ? 1 : 0;
  }
  const total = grass.reduce((a, b) => a + b, 0);
  /** @type {({ kind: 'cut', n: number } | { kind: 'hit' | 'regrow', i: number } | { kind: 'star', stars: number })[]} */
  const events = [];
  let mowed = 0, hurt = 0, stars = 0;

  /**
   * Where a blade's disc crosses the upright line at (x, z): its height there, or NaN when it doesn't (out of its
   * radius r, or a disc too steep to cross it).
   */
  function crossing(b, x, z, r) {
    const dx = x - b.x, dz = z - b.z, dy = -(b.nx * dx + b.nz * dz) / b.ny;      // the disc's plane over (x, z)
    return dx * dx + dy * dy + dz * dz <= r * r ? b.y + dy : NaN;
  }

  /** Cut every standing tuft blade b crosses below the grass's top. Returns how many it cut. */
  function mow(b) {
    let n = 0;
    const c0 = Math.max(0, Math.floor((b.x - b.r - x0) / cell)), c1 = Math.min(cols - 1, Math.floor((b.x + b.r - x0) / cell));
    const r0 = Math.max(0, Math.floor((b.z - b.r - z0) / cell)), r1 = Math.min(rows - 1, Math.floor((b.z + b.r - z0) / cell));
    for (let row = r0; row <= r1; row++) {
      for (let col = c0; col <= c1; col++) {
        const k = row * cols + col;
        if (!grass[k] || cut[k]) continue;
        const y = crossing(b, x0 + (col + 0.5) * cell, z0 + (row + 0.5) * cell, b.r);
        if (y >= 0 && y < GARDEN.grass) { cut[k] = 1; n++; }
      }
    }
    return n;
  }

  /** The stars the grass and the flowers give now (they never go down until the bed starts again). */
  function earned() {
    const share = mowed / total;
    return share >= STARS.all ? (hurt ? 2 : 3) : share >= STARS.some ? 1 : 0;
  }

  return /** @satisfies {Sealed} */ ({
    cols, rows, x0, z0, grass, cut, flowers, events,

    /**
     * One physics step: every blade (a list from bladeOf – only blades that spin fast enough) cuts what it crosses,
     * hits a standing flower it crosses, and hit flowers that have drooped long enough stand up again. Fills events.
     * @param {number} tick
     * @param {Blade[]} blades
     */
    step(tick, blades) {
      events.length = 0;
      let n = 0;
      for (const b of blades) {
        n += mow(b);
        for (let i = 0; i < flowers.length; i++) {
          const f = flowers[i];
          if (f.hitAt >= 0) continue;
          const y = crossing(b, f.x, f.z, b.r + GARDEN.flower.r);
          if (y >= 0 && y < GARDEN.flower.h) { f.hitAt = tick; hurt++; events.push({ kind: 'hit', i }); }
        }
      }
      for (let i = 0; i < flowers.length; i++) {
        const f = flowers[i];
        if (f.hitAt >= 0 && tick - f.hitAt >= GARDEN.regrow) { f.hitAt = -1; events.push({ kind: 'regrow', i }); }
      }
      if (n) { mowed += n; events.push({ kind: 'cut', n }); }
      const now = earned();
      if (now > stars) { stars = now; events.push({ kind: 'star', stars }); }
    },

    /** "Byrja aftur": all the grass stands again, every flower stands, no stars yet. */
    reset() {
      cut.fill(0);
      for (const f of flowers) f.hitAt = -1;
      mowed = hurt = stars = 0;
      events.length = 0;
    },

    /** The share of the grass mowed so far, 0–1. */
    get share() { return mowed / total; },
    /** The stars of this round so far (0–3). */
    get stars() { return stars; },
    /** How many times a flower was hit in this round. */
    get hurt() { return hurt; },
  });
}

/**
 * The mowers of a built robot (parts with a `mows` blade): [{ n, key, parent, axis, r }] – the blade's physics body
 * key ('n:link'), the body it turns on, its axis in robot space (the body's own frame at rest: frames are shifts) and
 * its cutting radius.
 * @param {Built} built
 */
export function mowersOf(built) {
  return built.parts.filter(p => p.def.mows).map(p => {
    const key = `${p.n}:${p.def.mows.link}`, body = built.bodies.find(b => b.key === key);
    return { n: p.n, key, parent: body.parent, axis: body.joint.axis.clone(), r: p.def.mows.r };
  });
}

const q = new Quaternion(), normal = new Vector3();
/**
 * Where mower m's blade is now and whether it cuts: written into out ({ x, y, z, nx, ny, nz, r }: its middle, the way
 * its axis points – turned up, if it points down – and its radius) and true when it turns fast enough against its
 * robot and lies flat enough to cut; false otherwise (out is then left half written).
 * @param {{ body(key: string): any }} bot  the robot in the physics world (src/sim/robot.js)
 * @param {ReturnType<typeof mowersOf>[number]} m
 * @param {Blade} out
 */
export function bladeOf(bot, m, out) {
  const blade = bot.body(m.key), parent = bot.body(m.parent);
  const r = blade.rotation();
  normal.copy(m.axis).applyQuaternion(q.set(r.x, r.y, r.z, r.w));
  if (normal.y < 0) normal.negate();
  if (normal.y < GARDEN.level) return false;
  const a = blade.angvel(), p = parent.angvel();
  if (Math.abs((a.x - p.x) * normal.x + (a.y - p.y) * normal.y + (a.z - p.z) * normal.z) < GARDEN.spin) return false;
  const t = blade.translation();
  out.x = t.x; out.y = t.y; out.z = t.z; out.nx = normal.x; out.ny = normal.y; out.nz = normal.z; out.r = m.r;
  return true;
}
