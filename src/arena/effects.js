// @ts-check
/* ---------------------------------------------------------------
   What a fight does to a robot (FIGHTS.md §2): no health bar, but a
   short list of named things that happen to it, each caused by
   something the physics did, each with a tell (a look and a sound
   for the picture) and each undone – by itself after a moment, or
   when the robot is put back in its corner (nothing he built is ever
   lost: after a bout every robot is whole again).
     loose    a hard knock on a moving piece (a wheel, an arm, a
              flipper plate) loosens its bolts: it rattles for half a
              second (the tell), then it comes off and falls away with
              everything on it – a real piece on the canvas
     unplug   a hard knock right at a plug pops its wire out: what
              it fed stops (the cable dangles)
     dizzy    a big knock on the brain, or spun round very fast: for
              a moment its motors run slow and its brain can't think
     hot      its wheels pushed hard and went nowhere for seconds: the
              motors run hot and let go (coast) for 3 s, steaming
     lifted   none of its driven wheels touches the canvas: they spin
              in the air (nothing to push with)
     flipped  on its side or back (the knock-out count starts)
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

export const W0 = 660;           // force units: the starter robot's weight (mass ≈ 6.7 × gravity 98.1)

/**
 * The effects as data: how long each lasts (steps; Infinity = until the robot is put back in its corner), its tell
 * (`tell` steps of warning before it happens, 0: none), what undoes it ('self': it passes by itself, 'corner': back in
 * its corner after the bout), and the look and sound the picture gives it. Their names are in src/text/is.js
 * (T.fight.fx), Hannes's lines (fx…) there too.
 */
export const EFFECTS = {
  loose: { ticks: Infinity, tell: 30, undo: 'corner', look: 'rattle', sound: 'boing' },
  unplug: { ticks: Infinity, tell: 0, undo: 'corner', look: 'plug', sound: 'pop' },
  dizzy: { ticks: 48, tell: 0, undo: 'self', look: 'stars', sound: 'bwoing' },
  hot: { ticks: 180, tell: 60, undo: 'self', look: 'steam', sound: 'whistle' },
  lifted: { ticks: 0, tell: 0, undo: 'self', look: 'whine', sound: 'whine' },
  flipped: { ticks: 0, tell: 0, undo: 'self', look: 'dust', sound: 'thud' },
  grabbed: { ticks: 300, tell: 0, undo: 'self', look: 'grip', sound: 'clank' },
};

/** How much more a hit with each kind of tool counts (src/arena/read.js kinds); a bump with anything else counts once. */
export const PUNCH = { spinner: 2, flipper: 1.5, claw: 1, scoop: 1, arm: 1.2 };

/**
 * The numbers behind the triggers (forces in W0 after the tool's punch):
 * loose: a hit on a piece over `hold` adds (force − hold) / hold to its bolt stress; at 1 it comes off – at most `most`
 *   pieces per robot in a bout; unplug: a hit of at least `force` within `r` units of a plug; dizzy: a hit of at least
 *   `force` on the brain, or the main body spinning faster than `spin` radians per second – then `calm` steps when it
 *   can't get dizzy again, and its motors run at `slow`; hot: steps of pushing at least `push` of full throttle while
 *   rolling slower than `speed` (units/s) against the other robot warm it by 1 (else it cools by `cool`), at `max` it
 *   runs hot, and afterwards it keeps `after` of that; lifted: every driven wheel's bottom `gap` units over the canvas
 *   for `ticks` steps; flipped: its up under `up` for `ticks` steps, righted again over `right`; grip: both fingers on
 *   the other robot for `ticks` steps while the claw closes holds it; a claw may grab again `again` steps after it let go.
 */
export const FX = {
  loose: { hold: 2.2, most: 3 },
  unplug: { force: 1.6, r: 0.6 },
  dizzy: { force: 2.5, spin: 12, calm: 120, slow: 0.3 },
  hot: { push: 0.5, speed: 1, max: 240, cool: 0.5, after: 0.4 },
  lifted: { gap: 0.3, ticks: 18 },
  flipped: { up: 0.5, ticks: 30, right: 0.75 },
  grip: { ticks: 10, again: 60 },
};

/**
 * The effects of a bout. w = the physics world (src/sim/world.js), bots and builts = the two robots in physics and as
 * built, sheets = their fight sheets (src/arena/read.js), powers = their power models (src/sim/power.js), owner =
 * collider handle → { robot, n, key } for every robot collider, note(robot, event) = where each event goes (the bout's
 * log). Returns { state, hit(i, n, key, force, kind, at), step(tick, orders, sights), gone(i, key), clear(i) }: state[i]
 * is robot i's effects now ({ dizzy, hot, lifted, flipped, grabbed (held by the other), holding, heat, lost (pieces
 * that came off), unplugged (wires pulled out) … }).
 * @param {{ w: any, bots: any[], builts: Built[], sheets: import('./read.js').Sheet[], powers: any[], owner: Map<number, { robot: number, n: number, key: string }>, note: (robot: number, event: Record<string, any>) => void }} options
 */
export function createEffects({ w, bots, builts, sheets, powers, owner, note }) {
  const { RAPIER, world } = w;
  const brains = builts.map(b => new Set(b.parts.filter(p => p.def.family === 'brain').map(p => p.n)));
  const driven = builts.map(b => b.bodies.filter(x => x.joint?.link.joint === 'motor').map(x => ({ key: x.key, r: x.joint.link.collider[0].r })));
  /** Robot i's effects as new: nothing has happened to it. */
  const fresh = () => ({
    dizzy: 0, calm: 0, hot: 0, heat: 0, lifted: false, flipped: false, grabbed: false, holding: false,
    up: 0, air: 0, down: 0,                       // steps it has been lifted / flipped (or righted / down again)
    stress: new Map(), shaking: new Map(),        // body key → bolt stress; piece coming off → the step it goes
    lost: [], unplugged: [],                      // pieces that came off (keys); wires pulled out (their indices)
    grip: null, gripFor: 0, gripAt: 0, touching: 0, freeAt: -Infinity,   // the claw's hold on the other robot
  });
  const state = [fresh(), fresh()];
  let tick = 0;
  const p = new Vector3(), q = new Quaternion(), a = new Vector3();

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
    if (brains[i].has(n) && f >= FX.dizzy.force) dizzy(i, 'knock');
    const { hold, most } = FX.loose;
    if (f > hold && key !== 'main' && bots[i].body(key) && !s.lost.includes(key) && !s.shaking.has(key) && s.lost.length + s.shaking.size < most) {
      const b = builts[i].bodies.find(x => x.key === key);
      if (b?.joint && ['motor', 'servo'].includes(b.joint.link.joint)) {
        const stress = (s.stress.get(key) ?? 0) + (f - hold) / hold;
        s.stress.set(key, stress);
        if (stress >= 1) {
          s.shaking.set(key, tick + EFFECTS.loose.tell);
          tell(i, 'loose', true, { key, n: b.joint.n, tell: EFFECTS.loose.tell });
        }
      }
    }
    const spot = f >= FX.unplug.force ? at() : null;
    if (spot) {
      let best = null, gap = FX.unplug.r;
      for (const port of sheets[i].ports) {
        if (s.unplugged.includes(port.wire) || s.lost.includes(port.key)) continue;
        const d = worldOf(i, port.key, port.at, a).distanceTo(spot);
        if (d < gap) { gap = d; best = port; }
      }
      if (best) {
        s.unplugged.push(best.wire);
        powers[i].plug(builts[i].robot.wires.filter((_, k) => !s.unplugged.includes(k)));
        tell(i, 'unplug', true, { wire: best.wire, n: best.n });
      }
    }
  }

  /** Robot i gets dizzy (why: 'knock' or 'spin'), unless it was just dizzy. */
  function dizzy(i, why) {
    const s = state[i];
    if (s.dizzy || tick < s.calm) return;
    s.dizzy = EFFECTS.dizzy.ticks;
    s.calm = tick + EFFECTS.dizzy.ticks + FX.dizzy.calm;
    tell(i, 'dizzy', true, { why });
  }

  /** Robot i's piece `key` comes off now (its rattle is over). */
  function comeOff(i, key) {
    const s = state[i];
    s.shaking.delete(key);
    if (!bots[i].shed(key)) return;
    s.lost.push(key);
    // a claw that hung on it lets go of what it held
    if (s.grip && builts[i].bodies.some(b => b.key === s.grip.palm) && lostWith(i, key, s.grip.palm)) letGo(i, 'lost');
    tell(i, 'loose', false, { key });
  }

  /** True when body `palm` of robot i hangs on piece `key` (or is it): it came off with it. */
  function lostWith(i, key, palm) {
    for (let k = palm; k; k = builts[i].bodies.find(b => b.key === k)?.parent) if (k === key) return true;
    return false;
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
   * Robot i's claws after a step: one that is closing (the claw button held closed) and pinches the other robot with
   * both fingers for a moment grabs it; a hold ends when the claw opens, loses power, or has held long enough.
   */
  function claws(i, order) {
    const s = state[i], c = sheets[i].claws[0];
    if (!c) return;
    if (s.grip) {
      const why = order.claw > 0 ? 'open' : !bots[i].gain(c.n) ? 'power' : tick - s.gripAt >= EFFECTS.grabbed.ticks ? 'time' : null;
      if (why) letGo(i, why);
      return;
    }
    const key = order.claw < 0 && tick - s.freeAt >= FX.grip.again && bots[i].gain(c.n) && !s.lost.some(k => lostWith(i, k, c.palm)) ? pinch(i, c) : null;
    s.touching = key ? s.touching + 1 : 0;
    if (s.touching >= FX.grip.ticks) fasten(i, c, key);
  }

  /** Robot i's wheels after a step: lifted off the canvas? pushing and going nowhere (warming up)? */
  function wheels(i, order, sight) {
    const s = state[i], wheels = driven[i].filter(d => !s.lost.includes(d.key));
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
        claws(i, orders[i]);
        wheels(i, orders[i], sight);
        s.up = sight.up < FX.flipped.up ? s.up + 1 : 0;
        if (!s.flipped && s.up >= FX.flipped.ticks) { s.flipped = true; tell(i, 'flipped', true); }
        if (s.flipped && sight.up > FX.flipped.right) { s.flipped = false; tell(i, 'flipped', false); }
        const v = bots[i].main.angvel();
        if (Math.hypot(v.x, v.y, v.z) > FX.dizzy.spin) dizzy(i, 'spin');
      }
    },

    /** True when robot i's body `key` came off in this bout, or hangs on a piece that did. */
    gone: (i, key) => state[i].lost.some(k => lostWith(i, k, key)),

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
