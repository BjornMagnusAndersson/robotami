// @ts-check
/* ---------------------------------------------------------------
   The fight brain (Bardagaheili, first version: FIGHTS.md §3): it
   drives one robot in a sumo bout by pressing the same drive buttons
   he has (forward and turn), nothing more.
   Every few physics steps it thinks: it looks at the ring (a picture
   of the other robot a little old – its reaction time) and scores a
   handful of tactics, each 0–1, times its style's liking for it:
     push    drive at the other robot (aiming a little ahead of it)
             and shove it towards the nearest edge
     flank   swing round to the other robot's side, then push
     dodge   it charges at me: step aside at the last moment
     centre  back to the middle, facing it (the middle is safest)
     unstick wheels turning but going nowhere (not touching it):
             back off and turn
     wriggle being lifted (tipping back while nose to nose): back
             off hard, turning, before it goes over
     break   touching it, and it gets no nearer an edge: after a
             while (its patience) back off and come again from the
             side – no stalemate lasts long
   Two reflexes come first and are never scored: edge guard (heading
   out near the edge – steer for the middle) and, once the bout is
   over, the winner's little victory wiggle.
   The running tactic gets a bonus and runs at least a moment, so it
   doesn't dither; among tactics nearly as good as the best it picks
   at random (its own seeded numbers), and now and then it makes a
   sensible mistake (the second best). So the same seed always gives
   the same fight, and another seed another one.
   Pure: no clock, no Math.random – only tick counts and the seeded
   random numbers it is given (src/core/rng.js).
   --------------------------------------------------------------- */

/**
 * A style: how much it likes each tactic (push, flank, dodge, centre), how many steps old its picture of the other
 * robot is (react), how often it thinks (every, in steps), how far from the edge it starts to worry (edge, units), how
 * far its aim wanders (aim, units), its chance of a sensible mistake (slip) and how many steps it pushes against the
 * other robot without getting it nearer an edge before it tries something else (patience).
 * @typedef {{ push: number, flank: number, dodge: number, centre: number, react: number, every: number, edge: number, aim: number, slip: number, patience: number }} Style
 */

/** @type {Record<string, Style>} */
export const STYLES = {
  // his robot: as clever as Hannes can make it, the same in every fight (FIGHTS.md §3.5)
  his: { push: 1.25, flank: 0.35, dodge: 0.8, centre: 0.5, react: 8, every: 6, edge: 3, aim: 0.4, slip: 0.05, patience: 110 },
  // pushy (Frekja): loves to shove, charges straight, rides close to the edge, reacts a little slower
  pushy: { push: 1.25, flank: 0.35, dodge: 0.45, centre: 0.5, react: 16, every: 8, edge: 2.2, aim: 0.9, slip: 0.15, patience: 110 },
};

const HOLD = 24;             // a tactic runs at least this many steps (0.4 s) before another may take over
const KEEP = 1.25;           // the running tactic's score counts this much more (commitment)
const NEAR_BEST = 0.9;       // tactics within this share of the best one may be picked
const STUCK = { ticks: 50, speed: 0.8, back: 36 };   // wheels driven, slower than this for this many steps: back off this many
// pushed it this much nearer an edge in a while, or else back off this many steps – and then rather come from the side
// for this many more
const BREAK = { gain: 1.2, back: 30, side: 75 };
const WRIGGLE = { up: 0.88, ticks: 28 };            // tipped this far (its up) against it: back off, turning, this many steps
const DODGE = { ticks: 40, closing: 5, near: 7.5, side: 6 };   // a sidestep: how long, how fast it must come, how near, how far aside
const TURN_GAIN = 1.8;       // how hard it turns for each radian it faces away from where it wants to go

/** -1 … 1: a number held inside the range. */
const clamp = (v, lo = -1, hi = 1) => Math.max(lo, Math.min(hi, v));
/** An angle brought into −π … π. */
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
/** A soft step from 0 (at a) to 1 (at b), in either direction. */
const ramp = (v, a, b) => clamp((v - a) / (b - a), 0, 1);

/**
 * What a robot looks like to a brain at one step: where it stands (x, z), the way it faces (heading: radians, 0 =
 * +z, growing towards +x), its speed over the floor (vx, vz), how upright it is (up: 1 upright, 0 on its side) and how
 * far it is from the nearest edge of the ring (edge, units; below 0 outside), and whether the two robots touch (touch).
 * @typedef {{ x: number, z: number, heading: number, vx: number, vz: number, up: number, edge: number, touch: boolean }} Sight
 */

/**
 * Make a brain for one robot. rng: its own seeded random numbers (src/core/rng.js); style: one of STYLES; half: half
 * the ring's width (the ring is a square round 0, 0). Returns { think(me, foe, tick), tactic, cheer(tick) }:
 * think gives the drive order { forward, turn } for this step from what it sees of itself (me) and of the other
 * robot (foe) – it keeps its own memory of the other robot, so the picture it acts on is `react` steps old.
 * @param {{ next: () => number, range: (a: number, b: number) => number, chance: (p: number) => boolean }} rng
 * @param {Style} style
 * @param {number} half
 */
export function createBrain(rng, style, half) {
  const seen = [];                                   // the other robot as seen at the last react + 1 steps (oldest first)
  let tactic = 'centre', since = -Infinity, side = 1, aimX = 0, aimZ = 0, slowFor = 0, backUntil = -1, dodgeUntil = -1;
  let stall = 0, stallEdge = 0;                      // steps touching it without getting anywhere; its edge distance when they began
  let sideUntil = -1;                                // after a break: it would rather come from the side until this step
  const order = { forward: 0, turn: 0 };

  /** Drive towards the point (x, z) at `throttle` (0–1): turn to face it, and drive only while facing it roughly. */
  function toward(me, x, z, throttle) {
    const err = wrap(Math.atan2(x - me.x, z - me.z) - me.heading);
    order.turn = clamp(err * TURN_GAIN);
    const facing = Math.cos(err);
    order.forward = facing > 0.35 ? throttle * facing * facing : 0;
    return order;
  }

  /** Score every tactic for this moment (0–1 each, times the style's liking). */
  function scores(me, foe, tick) {
    const dx = foe.x - me.x, dz = foe.z - me.z, dist = Math.hypot(dx, dz) || 1e-6;
    // how much it comes at me: its speed towards me, and whether its front points at me
    const closing = (foe.vx * -dx + foe.vz * -dz) / dist;
    const faces = Math.cos(wrap(Math.atan2(-dx, -dz) - foe.heading));
    const myFace = Math.cos(wrap(Math.atan2(dx, dz) - me.heading));
    return {
      push: style.push * (0.55 + 0.3 * ramp(dist, 9, 3) + 0.35 * ramp(foe.edge, 5, 1) + 0.15 * ramp(myFace, 0.3, 0.9)),
      flank: style.flank * ramp(faces, 0.4, 0.9) * ramp(dist, 3.5, 6) * ramp(dist, 14, 9) * 0.95 + (tick < sideUntil ? 1 : 0),
      // (near the edge a sidestep is the matador's trick: the one charging may fly out)
      dodge: style.dodge * ramp(closing, DODGE.closing * 0.6, DODGE.closing * 1.6) * ramp(faces, 0.6, 0.95) * ramp(dist, DODGE.near, 3) * (0.6 + 1.4 * ramp(me.edge, 6, 2)),
      centre: style.centre * (tick < 20 ? 0.9 : ramp(me.edge, 4.5, 1.5) * ramp(dist, 3, 6) * 0.9 + 0.1),
    };
  }

  /** Think: pick the tactic for the next moment (with commitment, a pick among the nearly best, and now and then a slip). */
  function choose(me, foe, tick) {
    const s = scores(me, foe, tick);
    if (tick - since < HOLD && tactic in s) s[tactic] *= KEEP * 2; else if (tactic in s) s[tactic] *= KEEP;
    const ranked = Object.entries(s).map(([k, v]) => [k, v * rng.range(0.9, 1.1)]).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
    const good = ranked.filter(([, v]) => v >= ranked[0][1] * NEAR_BEST);
    let pick = good[Math.floor(rng.next() * good.length)][0];
    if (ranked.length > 1 && rng.chance(style.slip)) pick = ranked[1][0];
    if (pick !== tactic) {
      tactic = pick; since = tick;
      side = rng.chance(0.5) ? 1 : -1;
      if (tactic === 'dodge') dodgeUntil = tick + DODGE.ticks;
    }
    // where it aims on the other robot wanders a little each think (a sloppier style wanders further)
    aimX = rng.range(-style.aim, style.aim); aimZ = rng.range(-style.aim, style.aim);
  }

  return {
    /** The tactic it is following now ('push', 'flank', 'dodge', 'centre', 'unstick', 'wriggle', 'break'). */
    get tactic() { return tactic; },

    /**
     * The drive order for this step. me = how its own robot is now, foe = how the other robot is now (it is remembered
     * and acted on `react` steps late), tick = the bout's step.
     * @param {Sight} me
     * @param {Sight} foe
     * @param {number} tick
     */
    think(me, foe, tick) {
      seen.push(foe);
      if (seen.length > style.react + 1) seen.shift();
      const old = seen[0];
      if (tick % style.every === 0) choose(me, old, tick);
      const speed = Math.hypot(me.vx, me.vz), dist = Math.hypot(old.x - me.x, old.z - me.z);

      // a reflex: heading out near the edge (not while pushing the other robot right in front of it) – steer for the middle
      const out = Math.cos(wrap(Math.atan2(me.x, me.z) - me.heading));   // > 0: its front points away from the middle
      const shoving = me.touch && Math.cos(wrap(Math.atan2(old.x - me.x, old.z - me.z) - me.heading)) > 0.7;
      if (me.edge < style.edge && out > 0.2 && !shoving) { slowFor = 0; return toward(me, 0, 0, 0.8); }

      // stuck: told to drive, going nowhere, not against the other robot – back off, turning
      const pushing = order.forward > 0.5 && speed < STUCK.speed;
      slowFor = pushing && !me.touch ? slowFor + 1 : 0;
      if (slowFor > STUCK.ticks) { backUntil = tick + STUCK.back; slowFor = 0; tactic = 'unstick'; }
      // touching, and the other robot gets no nearer an edge: out of patience, it backs off to come again from the side
      if (!me.touch || tick < backUntil) stall = 0;
      else if (stall++ === 0 || foe.edge < stallEdge - BREAK.gain) { stall = 1; stallEdge = foe.edge; }
      if (stall > (me.edge < 3 ? style.patience / 2 : style.patience)) {     // (pressed against the edge itself: sooner)
        stall = 0; side = rng.chance(0.5) ? 1 : -1;
        backUntil = tick + BREAK.back; sideUntil = backUntil + BREAK.side; tactic = 'break'; since = tick;
      }
      // being lifted: wriggle free before it goes over (it notices at its own reaction speed)
      if (me.up < WRIGGLE.up && me.touch && tick >= backUntil && tick % style.every === 0) {
        backUntil = tick + WRIGGLE.ticks; tactic = 'wriggle'; side = rng.chance(0.5) ? 1 : -1;
      }
      if (tick < backUntil) { order.forward = -1; order.turn = side; return order; }   // backwards in a tight arc, out of its way

      const lead = clamp(dist / 14, 0, 0.45);          // aim where it will be soon
      const fx = old.x + old.vx * lead + aimX, fz = old.z + old.vz * lead + aimZ;
      if (tactic === 'dodge' && tick < dodgeUntil) {
        // aside, at right angles to the line between us – the side nearer the middle
        const dx = old.x - me.x, dz = old.z - me.z, l = Math.hypot(dx, dz) || 1;
        let px = -dz / l, pz = dx / l;
        if (px * -me.x + pz * -me.z < 0) { px = -px; pz = -pz; }
        return toward(me, me.x + px * DODGE.side, me.z + pz * DODGE.side, 1);
      }
      if (tactic === 'flank') {
        // a spot beside the other robot (its left or right), then in at its side
        const hx = Math.sin(old.heading), hz = Math.cos(old.heading);
        const sx = old.x + hz * 4 * side - hx * 1.5, sz = old.z - hx * 4 * side - hz * 1.5;
        return Math.hypot(sx - me.x, sz - me.z) > 1.8 ? toward(me, sx, sz, 1) : toward(me, fx, fz, 1);
      }
      if (tactic === 'centre') {
        const far = Math.hypot(me.x, me.z);
        if (far > 1.5) return toward(me, 0, 0, clamp(far / 4, 0.3, 0.8));
        toward(me, fx, fz, 0);                          // in the middle: just face it
        return order;
      }
      // push (and anything else): at it – and the nearer it is to an edge, the more on through towards that edge
      const ex = Math.abs(old.x) > Math.abs(old.z) ? Math.sign(old.x) : 0, ez = ex ? 0 : Math.sign(old.z), lean = 2 * ramp(old.edge, 7, 2);
      return toward(me, fx + ex * lean, fz + ez * lean, 1);
    },

    /** After winning: a happy wiggle on the spot (turning left and right, a little forward and back). */
    cheer(tick) {
      const beat = Math.floor(tick / 14) % 4;
      order.turn = beat % 2 ? 1 : -1;
      order.forward = beat < 2 ? 0.25 : -0.25;
      return order;
    },
  };
}
