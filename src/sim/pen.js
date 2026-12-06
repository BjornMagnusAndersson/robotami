// @ts-check
/* ---------------------------------------------------------------
   Drawing (the Pennaarmur, src/parts/tool.js 'pen-arm'): a robot's
   pen arms, lowered onto the floor and lifted, and where their nibs
   touch it – the line the picture draws (src/gfx/ink.js).

   A pen arm's lift is a joint of its own kind ('pen': the arm buttons
   never move it). Down, it walks its pen towards its own floor place
   – where the nib, swung down from how the part was built, first
   touches the floor the robot stands on (src/sim/limbs.js floorPlace)
   – so on a low socket it stops sooner and on a higher one reaches
   further; from too high, turned the wrong way or upside down it never
   gets there and swings all the way down (physics decides: no line).
   Up, it walks back to how it was built (raised). It walks slower on
   less power, and without power it stays where it is.

   After every physics step each pen looks straight down from the tip
   of its nib: the nib draws where it is within TOUCH of the ground
   under it – only fixed ground (the floor, the ramps, the hill): not a
   crate, not a ball, not the tilt table, not the robot itself – so
   a pen on a wheel goes round with it and dots the floor, and a robot
   that tips over or jumps lifts its pen off. The line lies on the
   ground under the nib.

   A pen that is told to draw while the robot drives about 2 squares
   (DRY) without a single touch says why once (dry): it has no power,
   or it doesn't reach the floor.

   Everything counts physics steps and units, never the clock.
   --------------------------------------------------------------- */
import { Vector3, Matrix4 } from 'three/webgpu';
import { floorPlace } from './limbs.js';

/**
 * rate: how fast a pen goes down or up (radians per second, on full power); touch: the nib draws within this many units
 * of the ground; look: how far above the nib its look straight down starts (units: a nib pressed a little into a slope
 * still finds it); dry: units the robot drives with its pens down and none touching before they say why (dry).
 */
export const PEN = { rate: 4, touch: 0.15, look: 0.5, dry: 4 };

/**
 * The pen arms of a built robot: one per part that draws (`pen` on its definition). Each: n (the part), key (the body
 * of its pen, 'n:link'), tip (the tip of its nib, in that body's own frame), ink (its paint's main colour key: the
 * colour it draws in), floor (how far down from how it was built its nib meets the floor, in radians) and reaches
 * (false: it never does – it swings all the way, `span`, and the nib stays in the air).
 * @param {Built} built
 */
export function pensOf(built) {
  const inv = new Matrix4();
  return built.parts.filter(p => p.def.pen).map(p => {
    const { link, tip } = p.def.pen, key = `${p.n}:${link}`, [, span] = p.def.links[link].limits ?? [0, Math.PI];
    const body = built.bodies.find(b => b.key === key);
    const at = new Vector3(...tip).applyMatrix4(p.matrix).applyMatrix4(inv.copy(body.frame).invert());
    const floor = floorPlace(built, body, 0, span, 0);
    return { n: p.n, key, tip: at, ink: p.paint.main, floor, span, reaches: floor < span };
  });
}

/**
 * The pen arms of robot `bot` (src/sim/robot.js) in physics world `w`: built = what buildRobot made, dt = seconds per
 * physics step. Every pen starts as built (up) and is told to draw: down(true) is the first thing a session does, so a
 * pen put on a robot draws without a button. Call step() after every physics step.
 * Returns { pens, down(on), drawing, there, step(), reset(), dry }: there = every pen is where it was told (down or up); pens = [{ n, key, ink, reaches, at (radians down now),
 * touching (its nib draws now), point ({ x, y, z }: where, on the ground) }]; dry = 'power' | 'high' once, on the step
 * its pens have been down too long with no line (then null again until it is reset), else null.
 * @param {any} w
 * @param {any} bot
 * @param {Built} built
 * @param {number} dt
 */
export function createPens(w, bot, built, dt) {
  const { RAPIER, world } = w;
  const pens = pensOf(built).map(p => ({ ...p, at: 0, touching: false, point: { x: 0, y: 0, z: 0 } }));
  const ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
  const tip = new Vector3(), turn = { x: 0, y: 0, z: 0, w: 1 };
  const ground = RAPIER.QueryFilterFlags.EXCLUDE_DYNAMIC | RAPIER.QueryFilterFlags.EXCLUDE_KINEMATIC;
  let drawing = false;                   // the pens are told to draw (down) or not (up)
  let dried = 0;                         // units driven with the pens down and no nib touching
  let told = false;                      // they have said why (dry) since the last reset
  let was = null;                        // where the main body was a step ago ({ x, z }), for dried
  /** @type {'power' | 'high' | null} */
  let dry = null;

  /** Where pen p's nib tip is now (into `tip`). */
  function tipOf(p) {
    const body = bot.body(p.key), t = body.translation(), r = body.rotation();
    turn.x = r.x; turn.y = r.y; turn.z = r.z; turn.w = r.w;
    return tip.copy(p.tip).applyQuaternion(/** @type {any} */ (turn)).add(/** @type {any} */ (t));
  }

  /** Pen p looks straight down from its nib: touching, and its point on the ground under it. */
  function look(p) {
    tipOf(p);
    ray.origin.x = tip.x; ray.origin.y = tip.y + PEN.look; ray.origin.z = tip.z;
    const hit = world.castRay(ray, PEN.look + PEN.touch, true, ground);
    p.touching = !!hit;
    if (!hit) return;
    p.point.x = tip.x; p.point.y = ray.origin.y - hit.timeOfImpact; p.point.z = tip.z;
  }

  return {
    pens,

    /** Tell every pen to draw (on = true: down to the floor) or to lift (up, as it was built). */
    down(on) { drawing = on; },

    /** True while the pens are told to draw. */
    get drawing() { return drawing; },

    /** True when every pen is where it was told to be: down at its floor place, or up (none: true). */
    get there() { return pens.every(p => p.at === (drawing ? p.floor : 0)); },

    /** Why the pens drew no line (see the top), on the one step they say so; else null. */
    get dry() { return dry; },

    /**
     * After a physics step: each pen walks one step towards down (its floor place) or up – slower on less power, not at
     * all without – then looks where its nib is.
     */
    step() {
      dry = null;
      for (const p of pens) {
        const want = drawing ? p.floor : 0, gap = want - p.at, step = PEN.rate * dt * bot.gain(p.n);
        if (gap) {
          p.at += Math.abs(gap) <= step ? gap : Math.sign(gap) * step;
          bot.aim(p.key, p.at);
        }
        look(p);
      }
      const m = bot.main.translation();
      if (was && drawing && pens.length && !told && !pens.some(p => p.touching)) {
        dried += Math.hypot(m.x - was.x, m.z - was.z);
        if (dried > PEN.dry) {
          told = true;
          dry = pens.some(p => bot.gain(p.n) > 0) ? 'high' : 'power';
        }
      } else if (pens.some(p => p.touching)) dried = 0;
      was ??= { x: 0, z: 0 };
      was.x = m.x; was.z = m.z;
    },

    /** The robot was put back as built: every pen up again (it goes down again from there if it is told to draw). */
    reset() {
      for (const p of pens) { p.at = 0; p.touching = false; }
      dried = 0; told = false; was = null;
    },
  };
}
