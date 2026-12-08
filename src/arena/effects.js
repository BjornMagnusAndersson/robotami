// @ts-check
/* ---------------------------------------------------------------
   What a fight does to a robot (FIGHTS.md §2): no health bar, but a
   short list of named things that happen to it, each caused by
   something the physics did, each with a tell (a look and a sound
   for the picture) and each undone – by itself after a moment, or
   when the robot is put back in its corner (nothing he built is ever
   lost: after a bout every robot is whole again).
     loose    a hard knock on a moving piece (a wheel, an arm, a
              flipper plate) or a bolted-on part with nothing on it (a
              horn, an antenna, a battery box) loosens its bolts: it
              rattles for half a second (the tell), then it comes off
              and falls away with everything on it – a real piece on
              the canvas; its wires go with it (a battery that falls
              off leaves its robot without power)
     flat     a tool's knock on a driven wheel's tyre lets the air out
              ("pfffsss"): it grips much less, so that side pushes less
              and the robot pulls to the other side
     unplug   a hard knock right at a plug pops its wire out, and so
              does a claw closing with the plug in its mouth (it pulls
              it out): what it fed stops (the cable dangles)
     dizzy    a big knock on the brain, or spun round very fast: for
              a moment its motors run slow and its brain can't think
     hot      its wheels pushed hard and went nowhere for seconds: the
              motors run hot and let go (coast) for 3 s, steaming
     lifted   none of its driven wheels touches the canvas: they spin
              in the air (nothing to push with)
     flipped  on its side or back (the knock-out count starts) – it
              tries to get up by itself (pushing with its arms),
              and is up again in its corner after the bout
     grabbed  the other robot's claw closed on it: held fast (a ball
              joint at the claw's middle) – at most 5 s, or until the
              claw opens or loses its power or its arm comes off
   A hit with a tool counts more (PUNCH: a spinner twice as hard).
   Forces are counted in W0, the starter robot's weight (≈ 660 force
   units), as in FIGHTS.md §2.2.
   Everything counts physics steps and reads the physics: the same
   bout gives the same effects (replays). The look of each effect is
   for the picture (src/scenes/fight.js): the events say what to show.
   --------------------------------------------------------------- */
import { Quaternion, Vector3 } from 'three/webgpu';
import { TOP } from './ring.js';
import { hanging } from '../sim/limbs.js';

/** The moving joints a hard knock can break (wheels, servos, flipper plates, spinner rotors: not fingers or bends). */
const BREAKS = new Set(['motor', 'free', 'servo', 'spin']);

/**
 * What of a built robot can be knocked loose: pieces (a moving body's key → the numbers of the parts on it and on
 * everything hanging from it) and bolted (bolted-on parts with nothing on them and no moving piece of their own – a
 * horn, an antenna, a battery box, a scoop). Never the root part or a brain: a robot always stays a robot.
 * @param {Built} built
 */
function looseOf(built) {
  const carries = new Set(built.robot.parts.map(p => p.on?.[0]));
  const pieces = new Map(built.bodies.filter(b => b.joint && BREAKS.has(b.joint.link.joint)).map(b => {
    const keys = new Set(hanging(built, b.key).map(x => x.key));
    return [b.key, built.parts.filter(p => keys.has(p.group)).map(p => p.n)];
  }));
  const bolted = new Set(built.robot.parts.filter(p => p.on && !carries.has(p.n)).map(p => built.parts.find(q => q.n === p.n))
    .filter(p => p && p.def.family !== 'brain' && !Object.keys(p.def.links).length).map(p => p.n));
  return { pieces, bolted };
}

export const W0 = 660;           // force units: the starter robot's weight (mass ≈ 6.7 × gravity 98.1)

/**
 * The effects as data: how long each lasts (steps; Infinity = until the robot is put back in its corner, 0 = as long as
 * what causes it lasts), its tell
 * (`tell` steps of warning before it happens, 0: none), what undoes it ('self': it passes by itself, 'corner': back in
 * its corner after the bout), and the look and sound the picture gives it. Their names are in src/text/is.js
 * (T.fight.fx), Hannes's lines (fx…) there too.
 */
export const EFFECTS = {
  loose: { ticks: Infinity, tell: 30, undo: 'corner', look: 'rattle', sound: 'boing' },
  unplug: { ticks: Infinity, tell: 0, undo: 'corner', look: 'plug', sound: 'pop' },
  flat: { ticks: Infinity, tell: 0, undo: 'corner', look: 'puff', sound: 'hiss' },
  dizzy: { ticks: 48, tell: 0, undo: 'self', look: 'stars', sound: 'bwoing' },
  hot: { ticks: 180, tell: 60, undo: 'self', look: 'steam', sound: 'whistle' },
  lifted: { ticks: 0, tell: 0, undo: 'self', look: 'whine', sound: 'whine' },
  flipped: { ticks: 0, tell: 0, undo: 'corner', look: 'dust', sound: 'thud' },   // (it may get up by itself, pushing with its arms)
  grabbed: { ticks: 300, tell: 0, undo: 'self', look: 'grip', sound: 'clank' },
};

/** How much more a hit with each kind of tool counts (src/arena/read.js kinds); a bump with anything else counts once. */
export const PUNCH = { spinner: 2, flipper: 1.5, claw: 1, scoop: 1, arm: 1.2 };

/**
 * The numbers behind the triggers (forces in W0 after the tool's punch):
 * (dizzy: only a tool's knock on the brain counts, not two noses bumping.)
 * loose: a hit on a piece over `hold` adds (force − hold) / hold to its bolt stress (a bump with no tool only `bump` of
 *   that; a fight tool built for knocks holds `sturdy` times as much); at 1 it comes off – at most `most` pieces per
 *   robot in a bout; unplug: a hit of at least `force` within `r` units of a plug, or a claw closing (still more than
 *   `open` open) with a plug within `pull` units of its mouth's middle; flat: a hit of at least `force` by a tool of kind
 *   `by` on a driven wheel – its tyre then grips `grip` times as much; dizzy: a hit of at least
 *   `force` on the brain, or the main body spinning faster than `spin` radians per second – then `calm` steps when it
 *   can't get dizzy again, and its motors run at `slow`; hot: steps of pushing at least `push` of full throttle while
 *   rolling slower than `speed` (units/s) against the other robot warm it by 1 (else it cools by `cool`), at `max` it
 *   runs hot, and afterwards it keeps `after` of that; lifted: every driven wheel's bottom `gap` units over the canvas
 *   for `ticks` steps; flipped: its up under `up` for `ticks` steps, righted again over `right`; grip: both fingers on
 *   the other robot for `ticks` steps while the claw closes holds it; a claw may grab again `again` steps after it let go.
 */
export const FX = {
  loose: { hold: 3.8, bump: 0.5, sturdy: { flipper: 2, spinner: 2, scoop: 2 }, most: 3 },
  unplug: { force: 1.1, r: 0.6, pull: 0.9, open: 0.3 },
  flat: { force: 2.2, grip: 0.4, by: ['flipper', 'spinner', 'arm', 'claw', 'scoop'] },
  dizzy: { force: 4, spin: 12, calm: 120, slow: 0.3 },
  hot: { push: 0.5, speed: 1, max: 300, cool: 0.5, after: 0.4 },
  lifted: { gap: 0.3, ticks: 18 },
  flipped: { up: 0.5, ticks: 30, right: 0.75 },
  grip: { ticks: 10, again: 60 },
};

/**
 * The effects of a bout. w = the physics world (src/sim/world.js), bots and builts = the two robots in physics and as
 * built, sheets = their fight sheets (src/arena/read.js), powers = their power models (src/sim/power.js), owner =
 * collider handle → { robot, n, key } for every robot collider, note(robot, event) = where each event goes (the bout's
 * log). Returns { state, hit(i, n, key, force, kind, at), step(tick, orders, sights), gone(i, n), plugged(i, k) (wire k still carries power), clear(i) }: state[i]
 * is robot i's effects now ({ dizzy, hot, lifted, flipped, grabbed (held by the other), holding, heat, lost (pieces
 * that came off), unplugged (wires pulled out) … }).
 * @param {{ w: any, bots: any[], builts: Built[], sheets: import('./read.js').Sheet[], powers: any[], owner: Map<number, { robot: number, n: number, key: string }>, note: (robot: number, event: Record<string, any>) => void }} options
 */
export function createEffects({ w, bots, builts, sheets, powers, owner, note }) {
  const { RAPIER, world } = w;
  const brains = builts.map(b => new Set(b.parts.filter(p => p.def.family === 'brain').map(p => p.n)));
  const driven = builts.map(b => b.bodies.filter(x => x.joint?.link.joint === 'motor').map(x => ({ key: x.key, r: x.joint.link.collider[0].r })));
  const loose = builts.map(looseOf);
  /** Robot i's effects as new: nothing has happened to it. */
  const fresh = () => ({
    dizzy: 0, calm: 0, hot: 0, heat: 0, lifted: false, flipped: false, grabbed: false, holding: false,
    up: 0, air: 0, down: 0,                       // steps it has been lifted / flipped (or righted / down again)
    stress: new Map(), shaking: new Map(),        // what may come off (see looseOf) → bolt stress; coming off → the step it goes
    off: new Set(), lost: [], unplugged: [],      // the pieces that came off; the parts that went with them (numbers); wires pulled out (indices)
    flat: [],                                     // the wheels (body keys) whose tyres went flat
    grip: null, gripAt: 0, touching: 0, freeAt: -Infinity,   // the claw's hold on the other robot: since, pinching for, let go at
  });
  const state = [fresh(), fresh()];
  let tick = 0;
  const p = new Vector3(), q = new Quaternion(), a = new Vector3(), mouth = new Vector3();

  /** Effect `kind` starts (or ends: on = false) for robot i, with what else the picture needs to know. */
  function tell(i, kind, on, more = {}) { note(i, { kind: 'fx', fx: kind, on, ...more }); }

  /** Where point `at` (in body `key`'s own frame) of robot i is now, written into out. */
  function worldOf(i, key, at, out) {
    const body = bots[i].body(key), t = body.translation(), r = body.rotation();
    return out.copy(at).applyQuaternion(q.set(r.x, r.y, r.z, r.w)).add(p.set(t.x, t.y, t.z));
  }

  /**
   * Robot i was hit on part n (body `key`) this hard (force units), by a tool of `kind` (or by any other part: null);
   * at() = where (a world point, or null when not known – asked only for a hit hard enough to pull a plug): bolts
   * loosen, plugs pop out, the brain gets dizzy.
   * @param {number} i
   * @param {number} n
   * @param {string} key
   * @param {number} force
   * @param {string | null} kind
   * @param {() => Vector3 | null} at
   */
  function hit(i, n, key, force, kind, at) {
    const s = state[i], f = force * (kind ? PUNCH[kind] ?? 1 : 1) / W0;
    if (kind && brains[i].has(n) && f >= FX.dizzy.force) dizzy(i, 'knock');
    const { most, sturdy } = FX.loose, piece = loose[i].bolted.has(n) ? `part:${n}` : loose[i].pieces.has(key) ? key : null;
    const hold = FX.loose.hold * (sturdy[sheets[i].tools.get(n)] ?? 1);
    if (piece && f > hold && !s.off.has(piece) && !s.lost.includes(n) && s.shaking.size + s.off.size < most) {
      const stress = (s.stress.get(piece) ?? 0) + ((f - hold) / hold) * (kind ? 1 : FX.loose.bump);
      s.stress.set(piece, stress);
      if (stress >= 1 && !s.shaking.has(piece)) {
        s.shaking.set(piece, tick + EFFECTS.loose.tell);
        tell(i, 'loose', true, { piece, n, tell: EFFECTS.loose.tell });
      }
    }
    if (kind && FX.flat.by.includes(kind) && f >= FX.flat.force && driven[i].some(d => d.key === key) && !s.flat.includes(key) && !s.off.has(key)) flat(i, key, n);
    const spot = f >= FX.unplug.force ? at() : null;
    if (spot) unplug(i, spot, FX.unplug.r, 'knock');
  }

  /**
   * Robot i's plug nearest the world point `spot`, if one still plugged in is within `reach` units of it, pops out (how:
   * 'knock' – a hard knock there, 'pull' – a claw pinched it): what it fed stops. True when one did.
   * @param {number} i
   * @param {Vector3} spot
   * @param {number} reach
   * @param {string} how
   */
  function unplug(i, spot, reach, how) {
    let best = null, gap = reach;
    for (const port of sheets[i].ports) {
      if (!plugged(i, port.wire)) continue;
      const d = worldOf(i, port.key, port.at, a).distanceTo(spot);
      if (d < gap) { gap = d; best = port; }
    }
    if (!best) return false;
    state[i].unplugged.push(best.wire);
    replug(i);
    tell(i, 'unplug', true, { wire: best.wire, n: best.n, how });
    return true;
  }

  /** Robot i's driven wheel `key` (part n) gets a flat tyre: its tyre grips FX.flat.grip as much from now on (until it is put back in its corner: a new wheel). */
  function flat(i, key, n) {
    state[i].flat.push(key);
    const body = bots[i].body(key);
    for (let k = 0; k < body.numColliders(); k++) body.collider(k).setFriction(body.collider(k).friction() * FX.flat.grip);
    tell(i, 'flat', true, { key, n });
  }

  /** Robot i gets dizzy (why: 'knock' or 'spin'), unless it was just dizzy. */
  function dizzy(i, why) {
    const s = state[i];
    if (s.dizzy || tick < s.calm) return;
    s.dizzy = EFFECTS.dizzy.ticks;
    s.calm = tick + EFFECTS.dizzy.ticks + FX.dizzy.calm;
    tell(i, 'dizzy', true, { why });
  }

  /** True when wire k of robot i still carries power: not pulled out, and no part at either end of it came off. */
  const plugged = (i, k) => {
    const wire = builts[i].robot.wires[k], s = state[i];
    return !s.unplugged.includes(k) && !s.lost.includes(wire.from) && !s.lost.includes(wire.to);
  };

  /** Robot i's power model hears which wires still carry power: not the pulled ones, nor those to parts that came off. */
  function replug(i) {
    powers[i].plug(builts[i].robot.wires.filter((_, k) => plugged(i, k)));
  }

  /**
   * Robot i's piece comes off now (its rattle is over): a moving piece (a body key: its joint breaks, everything on it
   * goes) or a bolted-on part ('part:n': its own shapes fall off). Its wires go with it, and a claw on it lets go.
   */
  function comeOff(i, piece) {
    const s = state[i];
    s.shaking.delete(piece);
    s.off.add(piece);
    const n = piece.startsWith('part:') ? Number(piece.slice(5)) : 0;
    if (n ? !bots[i].drop(n) : !bots[i].shed(piece)) return;
    const parts = n ? [n] : loose[i].pieces.get(piece);
    s.lost.push(...parts);
    replug(i);
    if (s.grip && parts.includes(s.grip.n)) letGo(i, 'lost');
    const other = state[1 - i];                             // the other robot's claw held this piece: it holds nothing now
    if (other.grip && !n && hanging(builts[i], piece).some(b => b.key === other.grip.key)) letGo(1 - i, 'lost');
    tell(i, 'loose', false, { piece, parts });
  }

  /**
   * The fingers of claw `c` of robot i (sheet.claws) both touch the other robot now: the key of the body of it they
   * touch (the first finger's), or null.
   */
  function pinch(i, c) {
    let body = null;
    for (const key of c.fingers) {
      const finger = bots[i].body(key);
      let found = null;
      for (let k = 0; k < finger.numColliders() && !found; k++) {
        const mine = finger.collider(k);
        world.contactPairsWith(mine, other => {
          const o = owner.get(other.handle);
          if (found || !o || o.robot === i) return;
          world.contactPair(mine, other, m => { if (m.numContacts() > 0) found = o.key; });
        });
      }
      if (!found) return null;
      body ??= found;
    }
    return body;
  }

  /** Robot i's claw holds the other robot fast: a ball joint at the claw's middle (its palm) to the piece it pinches. */
  function fasten(i, c, key) {
    const s = state[i], foe = 1 - i, palm = bots[i].body(c.palm), held = bots[foe].body(key);
    const mid = worldOf(i, c.palm, c.grip, new Vector3()), t = held.translation(), r = held.rotation();
    const anchor = mid.clone().sub(p.set(t.x, t.y, t.z)).applyQuaternion(q.set(r.x, r.y, r.z, r.w).invert());
    const data = RAPIER.JointData.spherical({ x: c.grip.x, y: c.grip.y, z: c.grip.z }, { x: anchor.x, y: anchor.y, z: anchor.z });
    s.grip = { joint: world.createImpulseJoint(data, palm, held, true), palm: c.palm, n: c.n, key };
    s.gripAt = tick; s.holding = true;
    state[foe].grabbed = true;
    tell(foe, 'grabbed', true, { by: c.n, key });
  }

  /** Robot i's claw lets go of the other robot (why: 'open', 'time', 'power', 'lost', 'reset'). */
  function letGo(i, why) {
    const s = state[i];
    if (!s.grip) return;
    if (world.getImpulseJoint(s.grip.joint.handle)) world.removeImpulseJoint(s.grip.joint, true);
    s.grip = null; s.holding = false; s.freeAt = tick; s.touching = 0;
    state[1 - i].grabbed = false;
    tell(1 - i, 'grabbed', false, { why });
  }

  /**
   * Robot i's claws after a step: one that is closing (the claw button held closed) with a plug of the other robot in its
   * mouth pulls it out; one that pinches the other robot with both fingers for a moment grabs it; a hold ends when the
   * claw opens, loses power, or has held long enough. sight = how robot i is now (how open its claw is).
   */
  function claws(i, order, sight) {
    const s = state[i], c = sheets[i].claws[0];
    if (!c) return;
    if (s.grip) {
      const why = order.claw > 0 ? 'open' : !bots[i].gain(c.n) ? 'power' : tick - s.gripAt >= EFFECTS.grabbed.ticks ? 'time' : null;
      if (why) letGo(i, why);
      return;
    }
    const works = order.claw < 0 && bots[i].gain(c.n) && !s.lost.includes(c.n);
    if (works && sight.claw > FX.unplug.open) unplug(1 - i, worldOf(i, c.palm, c.grip, mouth), FX.unplug.pull, 'pull');
    const key = works && tick - s.freeAt >= FX.grip.again ? pinch(i, c) : null;
    s.touching = key ? s.touching + 1 : 0;
    if (s.touching >= FX.grip.ticks) fasten(i, c, key);
  }

  /** Robot i's wheels after a step: lifted off the canvas? pushing and going nowhere (warming up)? */
  function wheels(i, order, sight) {
    const s = state[i], wheels = driven[i].filter(d => !s.off.has(d.key));
    // lifted: every driven wheel's bottom is off the canvas, the robot otherwise right way up and over the canvas
    const up = wheels.length > 0 && sight.up > FX.flipped.up && sight.edge > 0 && wheels.every(d => bots[i].body(d.key).translation().y - d.r > TOP + FX.lifted.gap);
    s.air = up ? s.air + 1 : 0;
    s.down = up ? 0 : s.down + 1;
    if (!s.lifted && s.air >= FX.lifted.ticks) { s.lifted = true; tell(i, 'lifted', true); }
    if (s.lifted && s.down >= FX.lifted.ticks / 2) { s.lifted = false; tell(i, 'lifted', false); }
    // hot motors: pushing hard against the other robot without moving
    if (s.hot) {
      if (--s.hot === 0) { s.heat = FX.hot.max * FX.hot.after; bots[i].coast(false, 'rest'); tell(i, 'hot', false); }
      return;
    }
    const stall = sight.touch && Math.abs(order.forward) >= FX.hot.push && Math.hypot(sight.vx, sight.vz) < FX.hot.speed;
    const was = s.heat, warn = FX.hot.max - EFFECTS.hot.tell;
    s.heat = Math.max(0, s.heat + (stall ? 1 : -FX.hot.cool));
    if (was < warn && s.heat >= warn) note(i, { kind: 'tell', what: 'steam' });     // it starts to steam: a second to go
    if (s.heat >= FX.hot.max) {
      s.hot = EFFECTS.hot.ticks;
      bots[i].coast(true, 'rest');
      tell(i, 'hot', true);
    }
  }

  return {
    state,
    hit,

    /**
     * After every physics step of the fight: the timers, the pieces that come off now, grabbing, lifted wheels, hot
     * motors, flipping and spinning. orders = what each robot's buttons said this step, sights = how each robot is now
     * (src/arena/bout.js).
     * @param {number} now
     * @param {{ forward: number, claw: number }[]} orders
     * @param {import('./brain.js').Sight[]} sights
     */
    step(now, orders, sights) {
      tick = now;
      for (let i = 0; i < 2; i++) {
        const s = state[i], sight = sights[i];
        if (s.dizzy && --s.dizzy === 0) tell(i, 'dizzy', false);
        for (const [key, at] of s.shaking) if (tick >= at) comeOff(i, key);
        claws(i, orders[i], sight);
        wheels(i, orders[i], sight);
        s.up = sight.up < FX.flipped.up ? s.up + 1 : 0;
        if (!s.flipped && s.up >= FX.flipped.ticks) { s.flipped = true; tell(i, 'flipped', true); }
        if (s.flipped && sight.up > FX.flipped.right) { s.flipped = false; tell(i, 'flipped', false); }
        const v = bots[i].main.angvel();
        if (Math.hypot(v.x, v.y, v.z) > FX.dizzy.spin) dizzy(i, 'spin');
      }
    },

    /** True when robot i's part n came off in this bout (on its own, or with the piece it was on). */
    gone: (i, n) => state[i].lost.includes(n),

    plugged,

    /** Robot i is whole and new again (put back in its corner): every effect on it is undone, its wires plugged back in. */
    clear(i) {
      letGo(i, 'reset'); letGo(1 - i, 'reset');
      const s = state[i];
      if (s.unplugged.length) powers[i].plug(builts[i].robot.wires);
      if (s.hot) bots[i].coast(false, 'rest');
      state[i] = Object.assign(s, fresh());
    },
  };
}
