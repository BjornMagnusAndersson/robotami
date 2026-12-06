// @ts-check
/* ---------------------------------------------------------------
   Throwing (the Kastari): a robot's throwing arms, the balls
   they throw, and the throwing corner's targets – the floor rings and
   the bins – with the ball rack the balls come home to.

   The arm (src/parts/tool.js 'thrower'; its joint is a 'fling', moved
   only from here – never by the arm buttons):
   - loading: a ball lying still near an empty cup hops into it (the
     game does the fiddly part, like the claw's catch: it is drawn
     into the cup and held there by a ball joint). While it rides in
     the cup it no longer bumps into its own robot (its collision
     groups are the robot's), but its weight still hangs on the arm.
     The robot starts with a ball in every cup (fill): the first
     throw is one press away.
   - the throw: a press lets the spring go – the arm swings round with
     a steady push, as hard as the part's power lets it (on a strong
     source a turbo throw goes further, on a tired one it flops) – and
     as the arm points half way up it lets the ball go: it flies off
     at an eighth of a turn upwards, the throw that goes furthest. The
     arm swings on to just past upright, holds a moment and winds back
     to rest; the ball keeps clear of its own robot for a moment.
     Without a ball the arm swings all the same (a dry throw).
   - the rack: a ball that has lain still away from the rack for a
     while comes home – put in at the rack's top end, where it rolls
     down behind the others – so the rack is never empty for long. A
     ball lying by a robot's cup waits there for its turn (a lesson
     sets a few out beside the robot: each throw, the next hops in).
   The targets (LAYOUT.throwing in src/scenes/hall.js): a thrown ball
   that comes down inside a floor ring is a hit on that ring (its
   first touch down after the throw); any ball that drops into a bin
   is a hit on that bin. A hit lights it and chimes (the test drive,
   D-131): no numbers, no score.

   Everything counts physics steps, never the clock: the same presses
   throw the same way (tests, replays).
   --------------------------------------------------------------- */
import { Matrix4, Quaternion, Vector3 } from 'three/webgpu';

/**
 * push: how hard the spring swings the arm round (a torque, at full power); launch: the way the ball leaves, above
 * level (radians: an eighth of a turn); follow: the arm's angle it swings on to after letting go (just past upright)
 * and `hold` steps it stays there; wind: how fast it winds back (radians per second); most: steps a swing may take
 * before it lets go anyway (an arm that is held back); clear: steps after it is let go before a ball bumps into its
 * own robot again; reach: a ball lying still this near an empty cup (units, across the floor; `high` up or down) hops
 * in, if it moves slower than `calm` (units/s); hop: a hopping ball comes 1/hop of the rest of the way each step,
 * first to `lift` units over the cup (out of the rack's trough), and is held once within `seat` of its place (it gives
 * up after `tries` steps: something is in its way); home: steps a ball lies still away from the rack before it comes
 * home; still: slower than this (units/s) is lying still.
 */
export const THROW = {
  push: 380, launch: 0.72, follow: 1.9, hold: 20, wind: 3, most: 40, clear: 12,
  reach: 5, high: 6, calm: 1.5, hop: 5, lift: 1.5, seat: 0.12, tries: 60, home: 360, still: 0.05,
};

/**
 * The throwing arms of a built robot: one per part that throws (`throws` on its definition). Each: n (the part), key
 * (the body of its arm, 'n:link'), parent (the body it turns on) and axis (its joint's axis, in that body's frame), seat (where a ball's middle sits in its cup, in the arm body's own frame) and
 * release (the arm's angle at which the ball is let go: the seat then moves THROW.launch above the part's level – it
 * moves square to the line from the pivot, so that is when the line points THROW.launch above straight back).
 * @param {Built} built
 */
export function throwersOf(built) {
  const inv = new Matrix4();
  return built.parts.filter(p => p.def.throws).map(p => {
    const { link, seat } = p.def.throws, key = `${p.n}:${link}`, pivot = p.def.links[link].pos;
    const body = built.bodies.find(b => b.key === key);
    const at = new Vector3(...seat).applyMatrix4(p.matrix).applyMatrix4(inv.copy(body.frame).invert());
    const resting = Math.atan2(seat[1] - pivot[1], pivot[2] - seat[2]);   // how far over straight back the line points at rest
    return { n: p.n, key, parent: body.parent, axis: body.joint.axis.clone(), seat: at, release: THROW.launch - resting };
  });
}

/**
 * The throwing arms of robot `bot` (src/sim/robot.js) in physics world `w`: built = what buildRobot made, toys = the
 * hall's toys (src/sim/toys.js list: { toy, body, away, riding? } – riding is set here while a ball sits in a cup, so
 * the claws leave it alone), grabbed(i) = true while a claw holds toy i (src/sim/grab.js). Call step() after every
 * physics step. Returns { arms, step(pressed), fill(), filled, letGo(), reset() }: arms = [{ n, key, phase ('rest' | 'swing' | 'follow' | 'back'), ball (the toy index in its cup, −1:
 * none), held (it is fastened there, not still hopping in), at (Vector3: the cup's seat now) }].
 * @param {any} w
 * @param {any} bot
 * @param {Built} built
 * @param {{ toy: any, body: any, away?: boolean, riding?: boolean }[]} toys
 * @param {(i: number) => boolean} grabbed
 */
export function createThrowers(w, bot, built, toys, grabbed) {
  const { RAPIER, world } = w;
  const balls = toys.flatMap((t, i) => (t.toy.kind === 'throwBall' ? [i] : []));
  const arms = throwersOf(built).map(t => ({
    ...t, phase: 'rest', ball: -1, held: false, joint: null, ticks: 0, angle: 0, at: new Vector3(),
  }));
  const freed = new Map();                       // balls just let go: toy index → steps until they bump into the robot again
  let filled = 0;                                // balls put straight into a cup so far (fill)
  const p = new Vector3(), q = new Quaternion(), v = new Vector3(), spin = new Quaternion();
  /** @type {{ kind: 'load' | 'throw' | 'release', arm: number, ball: number }[]} */
  const events = [];

  /** Where the seat of arm `arm` is now (written into arm.at). */
  function seatOf(arm) {
    const body = bot.body(arm.key), t = body.translation(), r = body.rotation();
    return arm.at.copy(arm.seat).applyQuaternion(q.set(r.x, r.y, r.z, r.w)).add(p.set(t.x, t.y, t.z));
  }

  /** Every collider of toy i bumps into `groups` (the robot's: it rides along; 0xffffffff: everything again). */
  function groupsOf(i, groups) {
    const body = toys[i].body;
    for (let k = 0; k < body.numColliders(); k++) body.collider(k).setCollisionGroups(groups);
  }

  /** Arm `arm` takes ball i into its cup: it rides along (no bumping into its robot) and hops in from where it lies. */
  function take(arm, i) {
    arm.ball = i; arm.held = false; arm.ticks = 0;
    toys[i].riding = true;
    freed.delete(i);
    groupsOf(i, bot.groups);
    toys[i].body.wakeUp();
  }

  /** Fasten arm `arm`'s ball in its cup: a ball joint from its middle to the seat. */
  function fasten(arm) {
    const data = RAPIER.JointData.spherical({ x: arm.seat.x, y: arm.seat.y, z: arm.seat.z }, { x: 0, y: 0, z: 0 });
    arm.joint = world.createImpulseJoint(data, bot.body(arm.key), toys[arm.ball].body, true);
    arm.held = true;
  }

  /**
   * Arm `arm` lets its ball go (thrown: true – it flies off and keeps clear of the robot for a moment; false – it just
   * drops, and bumps into the robot again at once).
   */
  function letBallGo(arm, thrown) {
    if (arm.ball < 0) return;
    if (arm.joint) world.removeImpulseJoint(arm.joint, true);
    const i = arm.ball;
    toys[i].riding = false;
    toys[i].body.wakeUp();
    if (thrown) freed.set(i, THROW.clear); else groupsOf(i, 0xffffffff);
    arm.ball = -1; arm.held = false; arm.joint = null;
  }

  /**
   * Arm `arm`'s ball as if it was let go exactly at the arm's release angle, not at this step's (the arm turns a third
   * of a radian between two steps): the ball is turned on along the arm's swing, or back, by the angle between, round
   * the arm's axis through its pivot – its speed with it – so every throw leaves at the same angle.
   */
  function onTime(arm) {
    const body = toys[arm.ball].body, pivot = bot.body(arm.key).translation(), r = bot.body(arm.parent).rotation();
    spin.setFromAxisAngle(v.copy(arm.axis).applyQuaternion(q.set(r.x, r.y, r.z, r.w)), arm.release - bot.angle(arm.key));
    const c = body.translation(), s = body.linvel();
    p.set(c.x - pivot.x, c.y - pivot.y, c.z - pivot.z).applyQuaternion(spin);
    body.setTranslation({ x: pivot.x + p.x, y: pivot.y + p.y, z: pivot.z + p.z }, true);
    p.set(s.x, s.y, s.z).applyQuaternion(spin);
    body.setLinvel({ x: p.x, y: p.y, z: p.z }, true);
  }

  /**
   * One step of a ball hopping into arm `arm`'s cup: it flies along with the cup towards its seat (first up over it,
   * out of whatever it lay in), a part of the rest of the way each step; near enough, it is fastened. It gives up when
   * it can't get there (something in its way).
   */
  function hop(arm) {
    const body = toys[arm.ball].body, c = body.translation();
    if (++arm.ticks > THROW.tries) { letBallGo(arm, false); return; }
    const up = arm.ticks < THROW.hop ? THROW.lift : 0;
    v.set(arm.at.x - c.x, arm.at.y + up - c.y, arm.at.z - c.z);
    if (!up && v.length() < THROW.seat) { fasten(arm); return; }
    const cup = bot.body(arm.key).linvel();
    v.divideScalar(THROW.hop * world.timestep);
    body.setLinvel({ x: cup.x + v.x, y: cup.y + v.y, z: cup.z + v.z }, true);
    body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  }

  /** The nearest ball arm `arm` could take: lying still, free, within reach of its cup. −1 for none. */
  function nearest(arm) {
    let best = -1, gap = THROW.reach;
    for (const i of balls) {
      const t = toys[i];
      if (t.away || t.riding || grabbed(i) || freed.has(i)) continue;
      const c = t.body.translation(), s = t.body.linvel();
      if (Math.abs(c.y - arm.at.y) > THROW.high || Math.hypot(s.x, s.y, s.z) > THROW.calm) continue;
      const d = Math.hypot(c.x - arm.at.x, c.z - arm.at.z);
      if (d < gap) { gap = d; best = i; }
    }
    return best;
  }

  /**
   * One step of arm `arm` (index k) in its throw: swinging (it lets the ball go on the step it has turned past pointing
   * half way up – as if exactly there: onTime – then swings on), following through (held just past upright for a moment)
   * and winding back to rest.
   */
  function swing(arm, k) {
    arm.ticks++;
    if (arm.phase === 'swing') {
      bot.busy(arm.n, 1);
      if (bot.angle(arm.key) < arm.release && arm.ticks < THROW.most) return;
      if (arm.held) { onTime(arm); events.push({ kind: 'release', arm: k, ball: arm.ball }); }
      letBallGo(arm, arm.held);
      bot.busy(arm.n, 0);
      bot.aim(arm.key, THROW.follow);
      bot.fling(arm.key, 0);
      arm.angle = THROW.follow;
      arm.phase = 'follow'; arm.ticks = 0;
    } else if (arm.phase === 'follow') {
      if (arm.ticks >= THROW.hold) arm.phase = 'back';
    } else {
      arm.angle = Math.max(0, arm.angle - THROW.wind * world.timestep * Math.max(bot.gain(arm.n), 0.25));
      bot.aim(arm.key, arm.angle);
      if (arm.angle === 0) { arm.phase = 'rest'; arm.ticks = 0; }
    }
  }

  /**
   * A ball fastened in a cup sleeps and wakes with its robot. The robot is put to sleep when it has stood still a while
   * (src/sim/robot.js park, which runs before this): an awake ball on a joint to a sleeping arm is a tug of war the
   * sleeping side loses – the robot sank through the floor and was flung across the hall (the sharing lesson, 12 throws in).
   */
  w.beforeStep(() => {
    for (const arm of arms) {
      if (!arm.held) continue;
      const ball = toys[arm.ball].body, asleep = bot.body(arm.key).isSleeping();
      if (asleep && !ball.isSleeping()) ball.sleep();
      else if (!asleep && ball.isSleeping()) ball.wakeUp();
    }
  });

  return {
    arms,

    /**
     * After every physics step: pressed = the throw button went down this step. Each arm with power at rest throws (with
     * or without a ball); a swinging arm lets its ball go at the right moment and winds back; an empty arm at rest takes
     * the nearest ball lying still within reach; balls let go keep clear of the robot for a moment. Returns this step's
     * events: [{ kind: 'load' | 'throw' | 'release', arm, ball }] (read them before the next step).
     * @param {boolean} pressed
     */
    step(pressed) {
      events.length = 0;
      for (const [i, left] of freed) if (left <= 1) { freed.delete(i); groupsOf(i, 0xffffffff); } else freed.set(i, left - 1);
      arms.forEach((arm, k) => {
        seatOf(arm);
        if (arm.ball >= 0 && w.isWild(toys[arm.ball].body)) letBallGo(arm, false);
        if (arm.phase !== 'rest') { swing(arm, k); return; }
        if (arm.ball >= 0 && !arm.held) hop(arm);
        if (pressed && bot.gain(arm.n) > 0 && (arm.ball < 0 || arm.held)) {
          events.push({ kind: 'throw', arm: k, ball: arm.ball });
          bot.fling(arm.key, THROW.push * bot.gain(arm.n));
          arm.phase = 'swing'; arm.ticks = 0;
          return;
        }
        if (arm.ball >= 0) return;
        const i = nearest(arm);
        if (i >= 0) { take(arm, i); events.push({ kind: 'load', arm: k, ball: i }); }
      });
      return events;
    },

    /**
     * A ball into every empty cup at once (the robot starts loaded): the free balls in the order of the toys, put on the
     * seat and fastened there.
     */
    fill() {
      for (const arm of arms) {
        if (arm.ball >= 0) continue;
        const i = balls.find(b => !toys[b].away && !toys[b].riding && !grabbed(b));
        if (i === undefined) return;
        take(arm, i);
        const { x, y, z } = seatOf(arm), body = toys[i].body;
        body.setTranslation({ x, y, z }, true);
        body.setLinvel(bot.body(arm.key).linvel(), true);
        body.setAngvel({ x: 0, y: 0, z: 0 }, true);
        fasten(arm);
        filled++;
      }
    },

    /** How many balls have been put straight into a cup (the picture must not glide them there). */
    get filled() { return filled; },

    /**
     * True while ball i (a toy index) lies within reach of a cup – waiting for its turn (the throwing corner leaves it
     * there: createRange waits). @param {number} i
     */
    byCup(i) {
      const c = toys[i].body.translation();
      return !toys[i].riding && arms.some(arm => Math.hypot(c.x - arm.at.x, c.z - arm.at.z) < THROW.reach);
    },

    /** Every arm lets its ball drop (the toys are about to be put back, or the robot is). */
    letGo() { for (const arm of arms) letBallGo(arm, false); },

    /** The robot was put back as built: every ball dropped, every arm at rest (call before the robot is put back). */
    reset() {
      for (const arm of arms) {
        letBallGo(arm, false);
        Object.assign(arm, { phase: 'rest', ticks: 0, angle: 0 });
      }
      for (const i of freed.keys()) groupsOf(i, 0xffffffff);
      freed.clear();
    },
  };
}

/**
 * The throwing corner (LAYOUT.throwing: { rack: { home: [x, y, z] – where a ball comes home, min / max: [x, z] – the
 * rack's floor space }, rings: [{ at: [x, z], r }], bins: [{ at: [x, z], r, h }] }) watching the hall's toys (its
 * balls: kind 'throwBall'). thrown(i) tells it toy i was just thrown. Call step() after every physics step. Returns
 * { step(), thrown(i), reset(), hits, landed, inBins }: step() returns this step's hits [{ kind: 'ring' | 'bin', i (which one),
 * ball }] (also in `hits`), notes in `landed` where thrown balls touched down on this step ([{ ball, x, z, ring }]: the
 * floor ring it came down in, −1: none, or not on the floor), how many balls lie in each bin now (`inBins`) and puts
 * home a ball that has lain still away from the rack long enough (counted in `homed`). grabbed(i) = true while a claw
 * holds toy i; waits(i) = true while ball i lies by a robot's cup, waiting for its turn (createThrowers byCup): neither
 * is sent home.
 * A sharing lesson (share: { keep: the bins whose balls stay in them – no ball in one goes home –, home: where the others
 * come home to [x, y, z], by the robot, not at the rack }) counts what each bin holds.
 * @param {any} layout
 * @param {{ toy: any, body: any, away?: boolean, riding?: boolean }[]} toys
 * @param {(i: number) => boolean} grabbed
 * @param {(i: number) => boolean} [waits]
 * @param {{ keep: number[], home: number[] }} [share]
 */
export function createRange(layout, toys, grabbed, waits = () => false, share = { keep: [], home: layout.rack.home }) {
  const { rack, rings, bins } = layout;
  const inBins = bins.map(() => 0);
  const balls = toys.flatMap((t, i) => (t.toy.kind === 'throwBall' ? [{ i, r: t.toy.shape.r, air: false, fall: 0, still: 0, bin: -1 }] : []));
  const byToy = new Map(balls.map(b => [b.i, b]));
  /** @type {{ kind: 'ring' | 'bin', i: number, ball: number }[]} */
  const hits = [];
  /** @type {{ ball: number, x: number, z: number, ring: number }[]} */
  const landed = [];
  let homed = 0;

  /** The bin ball b's middle is in now (inside its wall, under its rim), or −1. */
  const binOf = (b, c) => bins.findIndex(({ at: [x, z], r, h }) => Math.hypot(c.x - x, c.z - z) < r - b.r * 0.5 && c.y < h);
  /** True when (x, z) is on the rack. */
  const onRack = c => c.x > rack.min[0] && c.x < rack.max[0] && c.z > rack.min[1] && c.z < rack.max[1];

  return {
    /** Toy i was just thrown: its first touch down counts for the floor rings. @param {number} i */
    thrown(i) { const b = byToy.get(i); if (b) Object.assign(b, { air: true, fall: 0, bin: -1 }); },

    /** True while toy i is thrown and hasn't come down yet (its trail is drawn). @param {number} i */
    flying: i => !!byToy.get(i)?.air,

    /** After every physics step: the hits of this step (see above), and balls that come home. */
    step() {
      hits.length = landed.length = 0;
      inBins.fill(0);
      for (const b of balls) {
        const t = toys[b.i];
        if (t.away) continue;
        const c = t.body.translation(), s = t.body.linvel();
        if (t.riding || grabbed(b.i)) { b.air = false; b.still = 0; continue; }
        const bin = binOf(b, c);
        if (bin >= 0) inBins[bin]++;
        if (bin >= 0 && bin !== b.bin) { hits.push({ kind: 'bin', i: bin, ball: b.i }); b.bin = bin; }   // (once: a ball bouncing about in it lights it no more)
        if (b.air) {
          // it touches down: on the floor, or anything that turns its fall upwards (a crate, a pin, a bin's rim)
          const down = c.y < b.r + 0.1 || (b.fall < -1 && s.y > b.fall + 1);
          b.fall = s.y;
          if (down) {
            b.air = false;
            const ring = c.y < b.r + 0.1 ? rings.findIndex(({ at: [x, z], r }) => Math.hypot(c.x - x, c.z - z) < r) : -1;
            if (ring >= 0) hits.push({ kind: 'ring', i: ring, ball: b.i });
            landed.push({ ball: b.i, x: c.x, z: c.z, ring });
          }
        }
        const lying = t.body.isSleeping() || Math.hypot(s.x, s.y, s.z) < THROW.still;
        b.still = lying && !onRack(c) && !waits(b.i) && !share.keep.includes(bin) ? b.still + 1 : 0;
        if (b.still < THROW.home) continue;
        const [x, y, z] = share.home;
        t.body.setTranslation({ x, y, z }, true);
        t.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
        t.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
        Object.assign(b, { still: 0, air: false, bin: -1 });
        homed++;
      }
      return hits;
    },

    /** How many times balls have come home (the picture must not glide them there). */
    get homed() { return homed; },

    /** This step's hits (what step() returned). */
    hits,

    /** Where thrown balls touched down on this step (see above). */
    landed,

    /** How many balls lie in each bin now (after the last step; the list is the same one every time). */
    inBins,

    /** Everything as at the start (the toys were put back). */
    reset() { for (const b of balls) Object.assign(b, { air: false, fall: 0, still: 0, bin: -1 }); },
  };
}
