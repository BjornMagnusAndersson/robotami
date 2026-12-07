// @ts-check
/* ---------------------------------------------------------------
   The fight's two small helps (D-115) – like the claw's grab help in
   the test hall (D-083): physics does the work, and a help only
   finishes what physics nearly did. It never does what isn't there.
     flip   a flipper snapped up under the other robot (its plate
            swinging up fast while it touches it): for a moment after,
            if that robot is tipped far over and still tipping on – but
            not quite fast enough to go over by itself – it gets the
            little extra turn that carries it over. Never a big one (a
            snap that only lifted its front stays a lift), never
            against a much heavier robot, once a snap. So a flipper on
            a battery box mostly lifts, on a Hleðslupakki it flips.
            What he built against it counts (D-115): a plate that only
            meets a Brynja wedge isn't under the robot (it rides up the
            slope – no snap on it), and a robot with its weight low and
            wide must already lean well past its own tipping point
            (src/arena/read.js tipAngle) – heavy and low is hard to tip.
            A snap on a battery that is too weak for the plate (⚡1 for
            a ⚡2 flipper) that tips nothing over says so in the log
            ('weak', D-119): Hannes can say why it failed.
     grip   the canvas grips what slides on it: for a moment after a
            snap the robot under it loses a little of its sideways
            speed every step, so a flip tosses it a few units (D-156:
            it used to fly across the ring and the bout was over in
            3 s). The same for every robot; physics still decides the
            flip itself.
     right  a robot on its side or back pushes itself up with what it
            has (its brain swings its arms: src/arena/brain.js). When
            an arm that moves has just pressed on the canvas – a servo
            arm, a claw on an arm, a flipper plate, a tentacle – and has
            brought the robot nearly up, rising, it gets the little
            extra turn onto its wheels. Once a time down. A robot with
            nothing that reaches the canvas gets no help (arms help you
            get up).
   Both are the same small push (nudge): what a robot turning at
   `rate` still needs to turn at `spin` – given only when that is at
   most `most`.
   Both go into the bout's log ('help'): the picture shows nothing of
   them – he only sees the flip and the robot getting up. So does each
   new snap ('snap', with the side of the other robot it came at: the
   tip after the bout reads it, src/arena/tips.js).
   Counts physics steps, reads the physics: the same bout gives the
   same helps (replays).
   --------------------------------------------------------------- */
import { Quaternion, Vector3 } from 'three/webgpu';
import { hanging } from '../sim/limbs.js';
import { STEP } from '../sim/world.js';
import { tipAngle } from './read.js';
import { FX } from './effects.js';

/**
 * The helps' numbers.
 * flip: a plate swinging up faster than `snap` radians per second while it touches the other robot (not its armour) is
 *   a snap; for `window` steps after it, a robot whose up has come under `up` (tipped over more than ≈ 55°), leaning
 *   at least `past` degrees beyond its own tipping point that way, while still tipping on gets a nudge towards `spin`
 *   radians per second (at most `most` more) – when it weighs at most `heavier` times the flipper's robot.
 * grip: a snapped robot slides over the canvas for `grip` steps, its pieces losing 1 − `keep` of their sideways speed each step
 *   (the canvas grips what slides on it): a flip tosses it a few units, not across the ring (D-156: bouts lasted 3 s).
 * right: a robot down whose arm moved and pressed on the canvas within the last `recent` steps, risen to `up` or more
 *   (past its side, towards its wheels) and still rising, gets a nudge towards `spin` (at most `most` more).
 */
export const HELP = {
  flip: { snap: 4, window: 40, up: 0.6, past: 25, spin: 5, most: 3, heavier: 1.3, grip: 90, keep: 0.97 },
  right: { recent: 20, up: 0.3, spin: 3.5, most: 2.5 },
};

/**
 * What a robot turning at `rate` radians per second (more than 0 = the way it should go on) still needs to turn at
 * `h.spin`: that (radians per second), or 0 when it isn't turning that way, is fast enough already, or needs more
 * than `h.most` – then physics didn't nearly do it.
 * @param {number} rate
 * @param {{ spin: number, most: number }} h
 */
export function nudge(rate, h) {
  const need = h.spin - rate;
  return rate > 0 && need > 0 && need <= h.most ? need : 0;
}

/**
 * The flip help's nudge for a robot after a snap (radians per second, 0 = none): up = how upright it is (1 upright,
 * 0 on its side), past = how many degrees it leans beyond its own tipping point that way (tipAngle; a steady robot is
 * less far past), rate = how fast it tips further over, heavier = its weight ÷ the flipper robot's, given = it was
 * helped after this snap already.
 * @param {{ up: number, past: number, rate: number, heavier: number, given?: boolean }} now
 */
export function flipNudge({ up, past, rate, heavier, given = false }) {
  const h = HELP.flip;
  return given || heavier > h.heavier || up > h.up || past < h.past ? 0 : nudge(rate, h);
}

/**
 * The getting-up help's nudge for a robot that is down (radians per second, 0 = none): up = how upright it is, rate =
 * how fast it rises towards upright, pushed = an arm of it moved and pressed on the canvas just now, given = it was
 * helped this time down already.
 * @param {{ up: number, rate: number, pushed: boolean, given?: boolean }} now
 */
export function rightNudge({ up, rate, pushed, given = false }) {
  const h = HELP.right;
  return given || !pushed || up < h.up ? 0 : nudge(rate, h);
}

/**
 * The helps of a bout. w = the physics world, bots and builts = the two robots in physics and as built, limbs = their
 * arms and claws (src/sim/limbs.js), sheets = their fight sheets (src/arena/read.js), owner = collider handle →
 * { robot, n, key } for every robot collider (anything else is the ring, or a piece that fell off), note(robot, event)
 * = into the bout's log. Returns { step(tick, flipped), clear(i) }: step after each fight step (flipped[i]: robot i is
 * on its side or back now), clear when robot i is put back whole.
 * @param {{ w: any, bots: any[], builts: Built[], limbs: any[], sheets: import('./read.js').Sheet[], owner: Map<number, { robot: number, n: number, key: string }>, note: (robot: number, event: Record<string, any>) => void }} options
 */
export function createHelp({ w, bots, builts, limbs, sheets, owner, note }) {
  const { world } = w;
  const mass = sheets.map(s => s.mass);
  // each robot's flipper plates (their arm joints, src/sim/limbs.js, and the place each was at a step ago) and its
  // lifting arms (the joint, the place it was told a step ago – it moves while that walks – and the bodies that turn
  // with it)
  const plates = sheets.map((s, i) => s.flippers.map(f => ({ n: f.n, j: limbs[i].joints.arm.find(a => a.key === `${f.n}:plate`), last: 0 })));
  const arms = sheets.map((s, i) => s.arms.filter(a => a.lifts).map(a => ({ j: limbs[i].joints.arm[a.index], last: 0, keys: hanging(builts[i], a.key).map(b => b.key) })));
  /**
   * What each robot has had: the snap it is under (the step, by whom, with which plate – on too little power or not;
   * −1 none), how upright it has been at least since, and whether it was helped over after it; the step an arm of it
   * last pressed on the canvas while down, and whether it was helped up this time down.
   */
  const fresh = () => ({ gripUntil: -1, snapAt: -1, snapBy: -1, plate: 0, weak: false, least: 1, flipped: false, pushAt: -Infinity, righted: false });
  const state = [fresh(), fresh()];
  /** Where plate p of robot i is now, along its way from up (radians: 0 = up, as src/sim/limbs.js counts). */
  const placeOf = (i, p) => (bots[i].angle(p.j.key) - p.j.from) * p.j.dir;
  plates.forEach((list, i) => list.forEach(p => { p.last = placeOf(i, p); }));
  const axis = { x: 0, y: 0, z: 0 }, edge = { x: 0, y: 0, z: 0 }, way = new Vector3(), turn = new Quaternion();

  /** True when a collider of robot i's body `key` touches something `which(its owner entry, or undefined)` accepts. */
  function touches(i, key, which) {
    const body = bots[i].body(key);
    let found = false;
    for (let k = 0; k < body.numColliders() && !found; k++) {
      const mine = body.collider(k);
      world.contactPairsWith(mine, other => {
        if (!found && which(owner.get(other.handle))) world.contactPair(mine, other, m => { found ||= m.numContacts() > 0; });
      });
    }
    return found;
  }

  /**
   * Robot i's up (its main body's up: { x, y, z }; y = how upright, 1 upright, 0 on its side) and how fast it turns
   * (rate) about `axis` – written as the line it tips over about (way = 1: from upright towards where its up leans) or
   * rights itself about (way = −1). null when it stands straight up (it leans nowhere).
   */
  function lean(i, way) {
    const r = bots[i].main.rotation(), v = bots[i].main.angvel();
    const ux = 2 * (r.x * r.y - r.w * r.z), uy = 1 - 2 * (r.x * r.x + r.z * r.z), uz = 2 * (r.y * r.z + r.w * r.x);
    const l = Math.hypot(ux, uz);
    if (l < 1e-3) return null;
    axis.x = (way * uz) / l; axis.z = (-way * ux) / l;                  // (straight up × its up, flattened)
    return { x: ux, y: uy, z: uz, up: uy, rate: v.x * axis.x + v.z * axis.z };
  }

  /**
   * Robot i's flipper plates: one swinging up fast while it touches the other robot – not only its armour, which the
   * plate rides up – is a snap on it.
   */
  function snaps(i, tick) {
    const armour = sheets[1 - i].armour;
    for (const p of plates[i]) {
      const place = placeOf(i, p), up = (p.last - place) / STEP;          // how fast it swings up (radians per second)
      p.last = place;
      if (up < HELP.flip.snap || !touches(i, p.j.key, o => o?.robot === 1 - i && !armour.has(o.n))) continue;
      const foe = state[1 - i];
      if (foe.snapBy !== i || tick - foe.snapAt > HELP.flip.window) Object.assign(foe, { flipped: false, least: 1 });
      if (foe.snapBy !== i || tick - foe.snapAt > 1) note(i, { kind: 'snap', side: sideHit(1 - i, i) });   // a new snap
      foe.gripUntil = tick + HELP.flip.grip;
      foe.snapAt = tick; foe.snapBy = i; foe.plate = p.n; foe.weak = bots[i].gain(p.n) < 1;
    }
  }

  /** Which side of robot i robot k is on, as robot i sees it: 'front', 'back' or 'side'. */
  function sideHit(i, k) {
    const a = bots[i].main.translation(), b = bots[k].main.translation(), r = bots[i].main.rotation();
    way.set(b.x - a.x, 0, b.z - a.z).applyQuaternion(turn.set(r.x, r.y, r.z, r.w).invert());
    return way.z > Math.abs(way.x) ? 'front' : -way.z > Math.abs(way.x) ? 'back' : 'side';
  }

  /**
   * How many degrees robot i, leaning its up `now` (lean()), is beyond its own tipping point that way (tipAngle: its
   * weight over the edge it stands on) – below 0 while it would still fall back onto its wheels.
   */
  function pastTip(i, now) {
    const r = bots[i].main.rotation();
    way.set(now.x, 0, now.z).applyQuaternion(turn.set(r.x, r.y, r.z, r.w).invert());   // the way it leans, in its own space
    return (Math.acos(Math.min(1, Math.max(-1, now.up))) * 180) / Math.PI - tipAngle(sheets[i], way.x, way.z);
  }

  /** Robot i, snapped: the canvas grips it – its pieces lose a little of their sideways speed (HELP.flip.keep). */
  function grip(i) {
    for (const b of builts[i].bodies) {
      const body = bots[i].body(b.key), v = body.linvel();
      body.setLinvel({ x: v.x * HELP.flip.keep, y: v.y, z: v.z * HELP.flip.keep }, false);
    }
  }

  /**
   * Robot i is under a snap: it is carried over if it nearly goes over by itself (flipNudge). When the snap is over and
   * it never went past its side, a snap on too little power has failed: 'weak' in the flipper robot's log.
   */
  function flip(i, tick) {
    const s = state[i];
    if (s.snapBy < 0) return;
    if (tick - s.snapAt > HELP.flip.window) {
      if (s.weak && !s.flipped && s.least > FX.flipped.up) note(s.snapBy, { kind: 'weak', n: s.plate });
      s.snapBy = -1;
      return;
    }
    const now = lean(i, 1);
    s.least = Math.min(s.least, now?.up ?? 1);
    if (s.flipped) return;
    const extra = now && flipNudge({ ...now, past: pastTip(i, now), heavier: mass[i] / mass[s.snapBy] });
    if (!extra) return;
    s.flipped = true;
    bots[i].tumble(axis, extra);
    note(i, { kind: 'help', what: 'flip', up: Math.round(now.up * 100) / 100, extra: Math.round(extra * 100) / 100 });
  }

  /**
   * The edge robot i rests on as it rolls up (written into `edge`): of the places where it touches the canvas, the one
   * furthest towards its own bottom (along −up, its up = { x, y, z }) – it rolls over that. False when it touches nothing.
   */
  function restsOn(i, up) {
    const c = bots[i].main.worldCom();
    let low = Infinity;
    for (const b of builts[i].bodies) {
      const body = bots[i].body(b.key);
      for (let k = 0; k < body.numColliders(); k++) {
        const mine = body.collider(k);
        world.contactPairsWith(mine, other => {
          if (owner.get(other.handle)) return;
          world.contactPair(mine, other, m => {
            for (let n = 0; n < m.numSolverContacts(); n++) {
              const p = m.solverContactPoint(n), along = (p.x - c.x) * up.x + (p.y - c.y) * up.y + (p.z - c.z) * up.z;
              if (along < low) { low = along; edge.x = p.x; edge.y = p.y; edge.z = p.z; }
            }
          });
        });
      }
    }
    return low < Infinity;
  }

  /**
   * Robot i, down: its arms that move and press on the canvas; risen nearly up after that, it is helped over the edge
   * it rests on onto its wheels – once a rise (falling back on its side, it may be helped again).
   */
  function right(i, tick, down) {
    const s = state[i];
    for (const arm of arms[i]) {
      const moving = arm.j.at !== arm.last;
      arm.last = arm.j.at;
      if (down && moving && arm.keys.some(key => touches(i, key, o => !o))) s.pushAt = tick;
    }
    if (!down) { s.righted = false; s.pushAt = -Infinity; return; }
    const now = lean(i, -1);
    if (now && now.up < 0) s.righted = false;
    const extra = now && rightNudge({ ...now, pushed: tick - s.pushAt <= HELP.right.recent, given: s.righted });
    if (!extra || !restsOn(i, now)) return;
    s.righted = true;
    bots[i].tumble(axis, extra, edge);
    note(i, { kind: 'help', what: 'right', up: Math.round(now.up * 100) / 100, extra: Math.round(extra * 100) / 100 });
  }

  return {
    /**
     * After every fight step: snaps, flips nearly made, robots nearly up. flipped[i] = robot i lies on its side or back
     * now (src/arena/effects.js).
     * @param {number} tick
     * @param {boolean[]} flipped
     */
    step(tick, flipped) {
      for (let i = 0; i < 2; i++) snaps(i, tick);
      for (let i = 0; i < 2; i++) { flip(i, tick); right(i, tick, flipped[i]); if (tick < state[i].gripUntil) grip(i); }
    },

    /** Robot i is put back whole: nothing of the helps is left on it. */
    clear(i) {
      state[i] = fresh();
      for (const p of plates[i]) p.last = placeOf(i, p);
    },
  };
}
