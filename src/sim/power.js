// @ts-check
/* ---------------------------------------------------------------
   The power model (DESIGN.md "Power and wires"): what every part of
   a robot gets from the power sources its wires reach, one physics
   step at a time. Three ideas, each with its own picture:

   Styrkur – strength (⚡ 1–3, a source's and a part's `level`):
     a part on a weaker source works weakly (source ⚡ / part ⚡ of its
     speed, and it shakes); the same or one step stronger works; two
     steps too strong is turbo for a moment, then the part runs hot
     and stops for a short cool-down, then it is turbo again.
   Afl – capacity (how much a source can give at the same time, in
     bolts): every working part asks for its `draw`. More than the
     source's capacity → sag: everything on that source slows down.
     Far more for half a second → its fuse rests for a few seconds,
     then comes back by itself.
   Orka – energy (how long a source lasts): one Orka is one bolt for
     a minute. A source runs down while its parts work, and fills up
     again while nothing asks it for anything (`refill` = seconds from
     empty to full) – or, for a solar cell (`light`), all the time it
     stands in the light. An empty source is tired: its parts crawl
     at a quarter of their speed until it has rested enough to have a
     tenth of its energy back. reset() fills everything.

   A part that uses power (a motor, servo, claw …) works only while a
   plugged-in wire from a source reaches it – a wire into one wheel of
   a side reaches every wheel of that side (the Y-cable, feedsOf in
   src/parts/drive.js); a part fed by two sources
   asks each for half, and takes the strength of the stronger one.
   Parts that use no power (an arm, the brain – it talks to the parts
   without wires) always work.

   Pure and deterministic: no clock, no randomness, nothing drawn. The
   same steps give the same result, so the hall, the tests and (later)
   the fights share it.
   --------------------------------------------------------------- */
import { PARTS } from '../parts/registry.js';
import { feedsOf } from '../parts/drive.js';

/**
 * The model's numbers. orka: bolt-steps in one Orka (one bolt for a minute of 60 steps a second). sag: the power of the
 * sag (2 = at 1.25 × the capacity things run at 64 %, at 1.5 × at 44 % – clear to see). trip: this many times the
 * capacity, for tripTicks steps (½ s), and the fuse rests for `rest` steps (3 s). tired: how well the parts on an empty
 * source still work (a quarter: a crawl, not a stop); wake: it is fresh again with this share of its energy back (a
 * tenth: 3 s of standing still for the battery box). tooStrong: a source this many ⚡ over the part is too strong –
 * the part runs at `turbo` speed for `heat` working steps (1.5 s), then runs hot and cools for `cool` steps (2 s).
 */
export const POWER = { orka: 3600, sag: 2, trip: 1.5, tripTicks: 30, rest: 180, tired: 0.25, wake: 0.1, tooStrong: 2, turbo: 1.25, heat: 90, cool: 120 };

const ALWAYS = new Set(['light', 'sensor']);   // parts that work whenever they have power (the rest: while they move)

/** True when this part definition needs a power wire to work. */
export const needsPower = def => def.power !== 'none' && def.power !== 'source';

/**
 * True when a robot has a part that needs power but no power source at all: nothing of it can work until a battery is
 * put on – there is nothing to lay a wire from. Parts this game doesn't know are left out.
 * @param {SavedRobot} robot
 */
export function needsBattery(robot) {
  return robot.parts.some(p => PARTS.get(p.part) && needsPower(PARTS.get(p.part))) && !hasBattery(robot);
}

/**
 * True when a robot has a power source (a battery, a solar cell …) – with none, its lights are almost dark (D-104).
 * @param {SavedRobot} robot
 */
export const hasBattery = robot => robot.parts.some(p => PARTS.get(p.part)?.power === 'source');

/**
 * The numbers (n) of the parts of a robot that need power and have a wire from a power source (a wheel also through
 * its side's Y-cable: feedsOf). `wires` are the wires that are plugged in (the robot's own list unless some are
 * unplugged).
 * @param {SavedRobot} robot
 * @param {Wire[]} [wires]
 */
export function poweredParts(robot, wires = robot.wires) {
  const kind = new Map(robot.parts.map(p => [p.n, PARTS.get(p.part)]));
  return new Set(feedsOf(robot, wires)
    .filter(w => kind.get(w.from)?.power === 'source' && kind.get(w.to) && needsPower(kind.get(w.to)))
    .map(w => w.to));
}

/**
 * How hot a part that uses power is (a user of createPower), 0–1: it warms up while it works on too strong a source,
 * is hottest when it has just overheated, and cools to 0 by the end of its cool-down. Only for the picture.
 */
export const heatOf = u => (u.cool ? u.cool / POWER.cool : u.heat / POWER.heat);

/** Nothing works: the first step of a new model only finds out what every part gets. */
const idle = () => 0;

/**
 * The power model of one robot (saved-robot data). Returns { sources, users, gains, events, plug(wires),
 * step(work, light), reset() }:
 * - sources, one per power source: n, level, capacity, full and left (energy, in bolt-steps), load (bolts asked of it
 *   now), rest (steps its fuse still rests), tired (it ran empty: it gives only a trickle until it has rested), live
 *   (it gives power now – also while tired);
 * - users, one per part that needs power: n, level, draw, gain (how well it works now: 0 = not at all, 1 = fully, more
 *   = turbo), state ('off' no wire · 'rest' its source's fuse rests or the part cools · 'tired' its sources are empty ·
 *   'weak' · 'sag' · 'hot' too strong · 'ok'), work (how hard it works now, 0–1), heat (working steps it has run too
 *   strong), cool (steps it still cools) – heatOf(user) says how hot it is;
 * - gains: part n → gain, for the robot's motors (src/sim/robot.js power());
 * - events: what happened in the last step – { kind, n } with kind 'trip', 'back' (a fuse), 'empty' (a source is
 *   tired now), 'awake' (a source is fresh again), 'overheat', 'cooled' (a part);
 * - plug(wires): the wires that are plugged in now (the parts feel it from the next step; a wire into a wheel of a side
 *   feeds the whole side);
 * - step(work, light): one physics step. work(n) = how hard part n works now, 0–1 (src/sim/robot.js work); light =
 *   how much light falls on the robot, 0–1. Returns true when a gain changed (the motors must be told);
 * - reset(): every source full, every fuse and part ready.
 * @param {SavedRobot} robot
 */
export function createPower(robot) {
  const sources = [], users = [], byN = new Map();
  for (const p of robot.parts) {
    const def = PARTS.get(p.part);
    if (!def || byN.has(p.n)) continue;
    if (def.power === 'source') {
      const full = def.energy * POWER.orka;
      // refill: bolt-steps back per step – a solar cell gets its capacity's worth in full light, the others fill in `refill` seconds of rest
      sources.push({ n: p.n, level: def.level, capacity: def.capacity, full, left: full, light: !!def.light,
        refill: def.light ? def.capacity : full / ((def.refill ?? 30) * 60), load: 0, over: 0, rest: 0, tired: false, live: true });
      byN.set(p.n, sources.at(-1));
    } else if (needsPower(def)) {
      users.push({ n: p.n, level: def.level, draw: def.draw, always: ALWAYS.has(def.power), from: [], work: 0, heat: 0, cool: 0, gain: 0, state: 'off' });
      byN.set(p.n, users.at(-1));
    }
  }
  const gains = new Map(users.map(u => [u.n, 0])), events = [];

  /** Which wires are plugged in now (a side's wheels share theirs: feedsOf): every part's list of sources is worked out again. */
  function plug(wires) {
    for (const u of users) u.from = [];
    for (const w of feedsOf(robot, wires)) {
      const from = byN.get(w?.from), to = byN.get(w?.to);
      if (from && to && 'capacity' in from && 'draw' in to && !to.from.includes(from)) to.from.push(from);
    }
  }

  /** One physics step of the model (see createPower). */
  function step(work, light = 1) {
    events.length = 0;
    // 1. the fuses that rest come back
    for (const s of sources) {
      if (s.rest > 0 && --s.rest === 0) events.push({ kind: 'back', n: s.n });
      s.live = !s.rest;
      s.load = 0;
    }
    // 2. every working part asks its live sources for its draw, shared evenly – only the fresh ones while it has any
    //    (an empty battery beside a full one gives nothing: the full one carries the part)
    for (const u of users) {
      if (u.cool > 0 && --u.cool === 0) events.push({ kind: 'cooled', n: u.n });
      let live = 0, fresh = 0;
      for (const s of u.from) if (s.live) { live++; if (!s.tired) fresh++; }
      u.work = u.cool || !live ? 0 : u.always ? 1 : Math.min(1, Math.abs(work(u.n)) || 0);
      if (u.work) for (const s of u.from) if (s.live && !(fresh && s.tired)) s.load += u.draw * u.work / (fresh || live);
    }
    // 3. each source: far too much trips its fuse; it gives what it can, fills up when it may, and is tired when empty
    //    (a tired one has nothing left to give: its trickle costs nothing, and it fills up only while nothing is asked)
    for (const s of sources) {
      s.over = s.live && s.load > s.capacity * POWER.trip ? s.over + 1 : 0;
      if (s.over >= POWER.tripTicks) {
        s.over = 0; s.rest = POWER.rest; s.live = false; s.load = 0;
        events.push({ kind: 'trip', n: s.n });
      }
      if (s.live && !s.tired) s.left -= Math.min(s.load, s.capacity);
      if (s.light) s.left += s.refill * light; else if (!s.load) s.left += s.refill;
      if (s.left > s.full) s.left = s.full;
      if (!s.tired && s.left <= 0) {
        s.left = 0; s.tired = true;
        events.push({ kind: 'empty', n: s.n });
      } else if (s.tired && s.left >= s.full * POWER.wake) {
        s.tired = false;
        events.push({ kind: 'awake', n: s.n });
      }
    }
    // 4. each part: how well it works on what its sources give now (only tired ones: a crawl)
    let changed = false;
    for (const u of users) {
      let level = 0, share = 1, tired = true;
      for (const s of u.from) {
        if (!s.live) continue;
        level = Math.max(level, s.level);
        tired &&= s.tired;
        if (s.load > s.capacity) share = Math.min(share, (s.capacity / s.load) ** POWER.sag);
      }
      let gain = share, state = share < 1 ? 'sag' : 'ok';
      if (!u.from.length) { gain = 0; state = 'off'; }
      else if (!level || u.cool) { gain = 0; state = 'rest'; }
      else if (tired) { gain = POWER.tired; state = 'tired'; }
      else if (level < u.level) { gain *= level / u.level; state = 'weak'; }
      else if (level - u.level >= POWER.tooStrong) {
        gain *= POWER.turbo; state = 'hot';
        if (u.work && ++u.heat >= POWER.heat) {
          u.heat = 0; u.cool = POWER.cool; gain = 0; state = 'rest';
          events.push({ kind: 'overheat', n: u.n });
        }
      }
      if (u.heat > 0 && !(state === 'hot' && u.work)) u.heat--;      // it cools whenever it isn't working too hot
      u.state = state;
      if (gain !== u.gain) { u.gain = gain; gains.set(u.n, gain); changed = true; }
    }
    return changed;
  }

  /** Everything as new: the sources full, no fuse resting, no part hot. */
  function reset() {
    for (const s of sources) Object.assign(s, { left: s.full, load: 0, over: 0, rest: 0, tired: false, live: true });
    for (const u of users) Object.assign(u, { heat: 0, cool: 0 });
  }

  plug(robot.wires ?? []);
  step(idle);
  return { sources, users, gains, events, plug, step, reset };
}

/**
 * What a robot asks of its power with every part working fully at once – the same model's numbers, one step of it:
 * sources: per power source { n, part (its id), level, cap (capacity), energy (Orka), need (bolts asked of it) };
 * users: per part that uses power { n, state } ('off' = no wire, 'hot' = a source two ⚡ too strong, … as in createPower).
 * need over cap is a sag, over POWER.trip × cap the fuse rests.
 * @param {SavedRobot} robot
 */
export function demandOf(robot) {
  const model = createPower(robot), part = new Map(robot.parts.map(p => [p.n, p.part]));
  model.step(() => 1);
  return {
    sources: model.sources.map(s => ({ n: s.n, part: part.get(s.n), level: s.level, cap: s.capacity, energy: s.full / POWER.orka, need: s.load })),
    users: model.users.map(u => ({ n: u.n, state: u.state })),
  };
}
