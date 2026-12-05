// @ts-check
/* ---------------------------------------------------------------
   One sumo bout in the ring (FIGHTS.md format 1, its smallest
   version): two built robots in their own physics world, each driven
   by a fight brain (src/arena/brain.js) through its wheels – the same
   power rule as in the test hall (src/sim/power.js: no battery, no
   drive). He only watches.
   The steps, counted from 0 (60 a second, src/sim/world.js STEP):
     'count'  3 s: the robots stand in their corners (3, 2, 1 …)
     'fight'  at most 30 s: the brains drive
     'over'   someone won; the loser stops, the winner wiggles
   How a bout is won (the referee, checked after every step):
     out     the other robot's main body dropped off the platform,
             or hangs past its edge (its centre of mass out there for
             half a second) – a ring-out
     ko      the other robot lay on its side or back for 1 s, and
             then 5 more seconds while Hannes counted 1 … 5
     points  the time ran out: the one nearer the middle wins, plus a
             little for every second it was pushing forward into the
             other one (so a robot that only waits doesn't win)
   Hits: Rapier reports the contacts between the two robots (contact
   force events): touching (for the brains), a scrape (pushing hard:
   small sparks) or a hit (a crash: big sparks, a clang). Each gives
   { tick, force, at, hard } – at most one every few steps – for the
   picture and the sound only: the physics already did the pushing.
   Deterministic: a fresh world for every bout, the robots put in the
   same order, every random number from the bout's seed, only step
   counts – so the same robots and seed give the same bout every time
   (a bout can be replayed), and another seed another bout.
   A robot whose physics goes wild (NaN, flown off: RA-F02) is put
   back in its corner.
   --------------------------------------------------------------- */
import { addRobot } from '../sim/robot.js';
import { createPower } from '../sim/power.js';
import { createRng } from '../core/rng.js';
import { createBrain, STYLES } from './brain.js';
import { RING, HALF, TOP, edgeOf } from './ring.js';

export const BOUT = {
  count: 180,              // steps of the countdown (3 s)
  fight: 1800,             // the most steps the fight runs (30 s)
  koAfter: 60,             // steps on its side before the count starts (1 s)
  koCount: 5,              // the count goes 1 … this, one a second; at the end it is a knock-out
  outDrop: 1.2,            // a main body this far under the canvas is out
  outPast: 0.3,            // … or its centre of mass this far past the edge
  outTicks: 30,            // … for this many steps
  touchForce: 60,          // the two robots touch: their contact pushes at least this hard (force units)
  scrapeForce: 250,        // a contact this hard is a scrape (pushing: small sparks)
  hitForce: 1500,          // … this hard a hit (a crash; the starter robot weighs ≈ 660)
  hitGap: 10,              // at most one hit every this many steps
  scrapeGap: 14,           // and one scrape every this many
  pressNear: 5.5,          // pushing forward counts for points within this distance of the other robot
  cheer: 200,              // the winner wiggles this many steps after the bout
};
const JITTER = { pos: 0.6, yaw: 0.2 };   // each bout's start spots and turns wander by up to this much (the seed's)

/**
 * Make a bout. physics = the physics module (src/sim/world.js), builts = [his robot, the other robot] as built
 * (src/parts/build.js buildRobot – the same builts can be used for bout after bout), styles = their brains' style
 * names (src/arena/brain.js STYLES), seed = a number or text: the same seed gives the same bout, report = the error
 * log (RA-F02). Returns { step(), tick, phase, result, bots, count, tactics, sights, canDrive, back(i), dispose() }: step() runs one
 * physics step (60 a second) and returns the hits of that step; result = null while it runs, else { winner (0 = his,
 * 1 = the other), how ('out' | 'ko' | 'points'), tick }; count = the knock-out count (0, or 1 … 5) of the robot that is
 * down now; bots = the two physics robots (src/sim/robot.js: remember/sync for drawing).
 * @param {{ physics: any, builts: Built[], styles?: string[], seed: number | string, report?: LogProblem }} options
 */
export async function createBout({ physics, builts, styles = ['his', 'pushy'], seed, report = () => {} }) {
  const w = await physics.createWorld(), { RAPIER, world } = w;
  w.addStatics(RING.statics);
  const rng = createRng(`bout:${seed}`);
  const spots = RING.corners.map(c => ({
    pos: [c.pos[0] + rng.range(-JITTER.pos, JITTER.pos), c.pos[1] + 0.05, c.pos[2] + rng.range(-JITTER.pos, JITTER.pos)],
    yaw: c.yaw + rng.range(-JITTER.yaw, JITTER.yaw),
  }));
  const bots = builts.map((built, i) => addRobot(w, built, { ...spots[i], team: i }));
  const powers = builts.map(b => createPower(b.robot));
  const brains = builts.map((_, i) => createBrain(createRng(`brain:${seed}:${i}`), STYLES[styles[i]]));
  const events = new RAPIER.EventQueue(true);
  /** @type {Map<number, number>} */
  const owner = new Map();                     // collider handle → which robot (0 or 1)

  /** Robot i's colliders report hard contacts, and are known as robot i's (again after it was put back: new bodies). */
  function listen(i) {
    for (const b of builts[i].bodies) {
      const body = bots[i].body(b.key);
      for (let k = 0; k < body.numColliders(); k++) {
        const c = body.collider(k);
        c.setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS);
        c.setContactForceEventThreshold(BOUT.touchForce);
        owner.set(c.handle, i);
      }
    }
  }
  builts.forEach((_, i) => { listen(i); bots[i].power(powers[i].gains); });

  const sights = [0, 1].map(() => ({ x: 0, z: 0, heading: 0, vx: 0, vz: 0, up: 1, edge: HALF, touch: false }));
  const spot = { x: 0, z: 0 };
  /** What robot i looks like now (written into sights[i]): where it stands, which way it faces, its speed, how upright. */
  function look(i) {
    const s = sights[i], main = bots[i].main, r = main.rotation(), v = main.linvel();
    bots[i].standing(spot);
    s.x = spot.x; s.z = spot.z;
    s.heading = Math.atan2(2 * (r.x * r.z + r.w * r.y), 1 - 2 * (r.x * r.x + r.y * r.y));   // its front (+z) turned by r
    s.vx = v.x; s.vz = v.z;
    s.up = 1 - 2 * (r.x * r.x + r.z * r.z);
    s.edge = edgeOf(s.x, s.z);
    return s;
  }
  builts.forEach((_, i) => look(i));

  const state = { tick: 0, down: [0, 0], press: [0, 0], past: [0, 0], lastHit: -Infinity, lastScrape: -Infinity, count: 0 };
  /** @type {{ winner: number, how: string, tick: number } | null} */
  let result = null;
  /** @type {{ tick: number, force: number, at: { x: number, y: number, z: number }, hard: boolean }[]} */
  const hits = [];

  /** True when robot i is out of the ring: its main body dropped off the platform, or has hung past its edge a while. */
  function isOut(i) {
    const c = bots[i].main.worldCom();
    state.past[i] = edgeOf(c.x, c.z) < -BOUT.outPast ? state.past[i] + 1 : 0;
    return c.y < TOP - BOUT.outDrop || state.past[i] >= BOUT.outTicks;
  }

  /** The bout is decided: robot `winner` won, `how`. */
  function decide(winner, how) {
    result = { winner, how, tick: state.tick };
    state.count = 0;
  }

  /** The referee after a fight step: a ring-out, the knock-out count, the bell at the end of the time. */
  function referee(fightTick) {
    const out = [isOut(0), isOut(1)];
    if (out[0] || out[1]) {
      // both out in the same step: the one still nearer the middle wins
      decide(out[0] && out[1] ? (sights[0].edge >= sights[1].edge ? 0 : 1) : out[0] ? 1 : 0, 'out');
      return;
    }
    state.count = 0;
    for (let i = 0; i < 2; i++) {
      state.down[i] = sights[i].up < 0.3 ? state.down[i] + 1 : 0;
      const counted = state.down[i] - BOUT.koAfter;
      if (counted >= 0) state.count = Math.floor(counted / 60) + 1;
      if (counted >= BOUT.koCount * 60) { decide(1 - i, 'ko'); return; }
    }
    if (fightTick >= BOUT.fight) {
      /** Robot i's points: how far it is from the edge, and a little for every second it pushed forward. */
      const score = i => sights[i].edge + state.press[i] / 60;
      decide(score(0) >= score(1) ? 0 : 1, 'points');
    }
  }

  /** Pushing forward into the other robot counts a little for points. */
  function pressing(i) {
    const me = sights[i], foe = sights[1 - i], dx = foe.x - me.x, dz = foe.z - me.z, d = Math.hypot(dx, dz) || 1;
    if (d < BOUT.pressNear && (me.vx * dx + me.vz * dz) / d > 1) state.press[i]++;
  }

  /**
   * Read the contacts between the two robots in the last step: do they touch (both sights' touch), and was it a hard
   * one – a hit, or a scrape (at most one every few steps)?
   */
  function noteHits() {
    hits.length = 0;
    let strongest = null;
    events.drainContactForceEvents(e => {
      const a = owner.get(e.collider1()), b = owner.get(e.collider2());
      if (a === undefined || b === undefined || a === b) return;
      const force = e.totalForceMagnitude();
      if (!strongest || force > strongest.force) strongest = { force, h1: e.collider1(), h2: e.collider2() };
    });
    sights[0].touch = sights[1].touch = !!strongest;
    if (!strongest) return hits;
    const hard = strongest.force >= BOUT.hitForce && state.tick - state.lastHit >= BOUT.hitGap;
    if (!hard && (strongest.force < BOUT.scrapeForce || state.tick - state.lastScrape < BOUT.scrapeGap)) return hits;
    if (hard) state.lastHit = state.tick; else state.lastScrape = state.tick;
    const at = { x: 0, y: 0, z: 0 };
    let found = false;
    world.contactPair(world.getCollider(strongest.h1), world.getCollider(strongest.h2), m => {
      if (found || !m.numSolverContacts()) return;
      const p = m.solverContactPoint(0);
      at.x = p.x; at.y = p.y; at.z = p.z; found = true;
    });
    if (!found) {                                   // (no contact point left: half way between the two main bodies)
      const p = bots[0].main.translation(), q = bots[1].main.translation();
      at.x = (p.x + q.x) / 2; at.y = (p.y + q.y) / 2; at.z = (p.z + q.z) / 2;
    }
    hits.push({ tick: state.tick, force: strongest.force, at, hard });
    return hits;
  }

  return {
    /** The bout's step now (0 = the countdown's first). */
    get tick() { return state.tick; },
    /** 'count' (the countdown), 'fight' or 'over'. */
    get phase() { return result ? 'over' : state.tick < BOUT.count ? 'count' : 'fight'; },
    /** How it was decided: { winner, how, tick }, or null while it runs. */
    get result() { return result; },
    /** The knock-out count shown now: 0, or 1 … 5. */
    get count() { return state.count; },
    /** What each brain is doing ('push', 'flank' …): for the tests and a look at the fight. */
    get tactics() { return brains.map(b => b.tactic); },
    /** The two robots as the brains see them after the last step. */
    sights,
    /** Whether each robot can drive at all: a wheel with power (a robot that can't still fights – it is pushed out). */
    canDrive: builts.map((b, i) => b.bodies.some(x => x.joint?.link.joint === 'motor' && (powers[i].gains.get(x.joint.n) ?? 0) > 0)),
    bots,
    /**
     * One physics step: the brains drive (once the countdown is over; after the bout only the winner, wiggling), the
     * power models, the world, the referee. Returns the hits of this step (an array that is reused).
     */
    step() {
      const fightTick = state.tick - BOUT.count;
      for (let i = 0; i < 2; i++) {
        let order = { forward: 0, turn: 0 };
        if (result) order = i === result.winner && state.tick - result.tick < BOUT.cheer ? brains[i].cheer(state.tick) : order;
        else if (fightTick >= 0) order = brains[i].think(sights[i], sights[1 - i], fightTick);
        bots[i].drive(order.forward, order.turn);
        if (powers[i].step(bots[i].work)) bots[i].power(powers[i].gains);
      }
      w.step(events);
      for (let i = 0; i < 2; i++) {
        bots[i].remember();
        if (bots[i].isWild()) {
          report('RA-F02', 'ring');
          bots[i].reset(spots[i].pos, spots[i].yaw);
          listen(i);
        }
        look(i);
      }
      noteHits();
      if (!result && fightTick >= 0) {
        pressing(0); pressing(1);
        referee(fightTick);
      }
      state.tick++;
      return hits;
    },
    /**
     * Put robot i back in the ring, whole and standing still (the loser bounces back after the bout): in the corner
     * furthest from the other robot (the winner may stand in its own corner). Returns where: [x, y, z].
     */
    back(i) {
      const foe = sights[1 - i];
      /** How far corner c is from the other robot. */
      const away = c => Math.hypot(c.pos[0] - foe.x, c.pos[2] - foe.z);
      const spot = RING.all.reduce((best, c) => (away(c) > away(best) ? c : best));
      bots[i].reset(spot.pos, spot.yaw);
      listen(i);
      look(i);
      return spot.pos;
    },
    /** End the bout: its world goes (the built robots stay, for the next bout). */
    dispose() {
      events.free();
      for (const bot of bots) bot.remove();
      w.dispose();
    },
  };
}
