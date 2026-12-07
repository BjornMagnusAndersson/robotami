// @ts-check
/* ---------------------------------------------------------------
   The lesson seesaw (Vegasaltið, LEARNING lesson 35) – a balance beam
   with numbered seats, only in its lesson. The lever law as play: it
   hangs level when (crates × seat number) is the same on both sides,
   and the side with more crates × seat goes down.
   - addSeesaw(w, layout, spec): the beam in a physics world – one
     dynamic plank on a pivot (a revolute joint through its middle,
     axis Z, no counterweight), two supports under its ends that hold
     it level, and the crates on its seats. A crate is a block drawn
     on its seat and a weight that acts at the beam's own height
     (pivot level): the beam's middle of weight is then always at the
     pivot, so equal (crates × seat) on the two sides leaves it where
     it is and anything else turns it – the engine decides, nothing is
     faked. A stack of crates is one block in the physics, as heavy as
     all of them; the beam stops at a stop angle (a soft limit, damped:
     a swing down, not a crash).
   - out() takes the supports away (a try). When the beam has come to
     rest down at its stop it waits a moment and the supports lift it
     back level by themselves (the beam is carried up, then the
     supports are back) – a try that tips is never lost. A beam that
     holds level stays as it is.
   - add(side, seat) / take(side, seat): a crate on a seat or off it
     (only while the supports hold it).
   Positions are in units (1 = 10 cm); sides are 'left' and 'right' as
   the camera sees the hall from the start pad (the beam lies along X,
   right = +X). Pure physics, no drawing (src/scenes/seesaw.js).
   --------------------------------------------------------------- */
export const SEESAW = {
  step: 1.5,                             // from one seat to the next (units)
  crate: [1.2, 1.1],                     // a crate: its width and its height
  mass: 1,                               // one crate's weight
  most: 4,                               // the most crates on one seat
  beam: 8,                               // the plank's own weight
  thick: 0.45,                           // the plank's thickness
  depth: 3,                              // …and how wide it is (front to back: the crates stand on its back half, the seat numbers lie on its front half)
  crateZ: -0.55,                         // a crate's middle, from the plank's middle towards the back
  edge: 0.8,                             // the plank goes this many seat steps past the last seat
  slant: 12,                             // the stop: how far it turns either way (degrees)
  damping: 1,                            // the swing is damped (a swing down, not a crash)
  hold: 60,                              // a beam at rest at its stop this many steps (1 s) is lifted back level
  lift: 45,                              // …and takes this many steps to come up
  rest: 0.05,                            // at rest: it turns slower than this (radians a second)
  level: 2,                              // level: within this many degrees of flat
  seconds: 120,                          // …for this many steps (2 s): it holds
};

const RAD = Math.PI / 180;

/** Half the plank's length for a beam with `seats` seats on each side (units). @param {number} seats */
export const halfLength = seats => (seats + SEESAW.edge) * SEESAW.step;

/** How far from the pivot seat `seat` is (units). @param {number} seat */
export const seatX = seat => seat * SEESAW.step;

/**
 * The pull on one side of the beam: its crates times their seats, added up – the number the lever law is about.
 * @param {number[]} counts  crates on each seat (index = the seat's number; index 0 unused)
 */
export const moment = counts => counts.reduce((sum, n, seat) => sum + n * seat, 0);

/**
 * The beam in physics world `w` (src/sim/world.js). layout = LAYOUT.seesaw (src/scenes/hall.js): { at: [x, z] – where
 * the pivot stands, pivot – how high it is }; spec = a lesson's seesaw (src/learn/lessons): { seats – the seats on each
 * side, left / right – the crates Hannes puts on: [[seat, count], …] }.
 * Returns { phase ('held' – the supports hold it level, 'free' – the supports are out, 'lifting'), down (degrees, + = the
 * right side down), tries (how often the supports went out), rest (steps it has lain still at its stop), level (steps it has
 * been level), raise (how far lifted, 0 … 1), crates (per side: crates on each seat), seats, half, out(), add(side, seat), take(side, seat), step() (after
 * every physics step), remove() }.
 * @param {{ RAPIER: any, world: any }} w
 * @param {{ at: number[], pivot: number }} layout
 * @param {{ seats: number, left?: number[][], right?: number[][] }} spec
 */
export function addSeesaw(w, layout, spec) {
  const { RAPIER, world } = w, [cx, cz] = layout.at, { seats } = spec, half = halfLength(seats), slant = SEESAW.slant * RAD;
  const stand = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(cx, layout.pivot, cz));
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(cx, layout.pivot, cz).setAngularDamping(SEESAW.damping).setCanSleep(false));
  world.createCollider(RAPIER.ColliderDesc.cuboid(half, SEESAW.thick / 2, SEESAW.depth / 2).setMass(SEESAW.beam).setFriction(0.8), body);
  const hinge = world.createImpulseJoint(RAPIER.JointData.revolute({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }), stand, body, true);
  hinge.setLimits(-slant, slant);

  // the supports: two blocks on the floor just under the plank's ends
  const legs = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  const under = layout.pivot - SEESAW.thick / 2 - 0.01;
  /** The shape of the support under one end (side: -1 left, 1 right): a block on the floor just under the plank. @param {number} side */
  const supportAt = side => RAPIER.ColliderDesc.cuboid(0.6, under / 2, SEESAW.depth / 2).setTranslation(cx + side * (half - 1), under / 2, cz).setFriction(0.8);
  let supports = [-1, 1].map(side => world.createCollider(supportAt(side), legs));

  const crates = { left: Array(seats + 1).fill(0), right: Array(seats + 1).fill(0) };
  const parts = { left: /** @type {any[][]} */ ([]), right: /** @type {any[][]} */ ([]) };   // per side and seat: its colliders (the block and the weight)
  /** Put `n` crates on a seat (replacing what was there): a block drawn there and a weight at the pivot's height. */
  function stack(side, seat, n) {
    for (const c of parts[side][seat] ?? []) world.removeCollider(c, true);
    crates[side][seat] = n;
    parts[side][seat] = [];
    if (!n) return;
    const x = (side === 'left' ? -1 : 1) * seatX(seat), [cw, ch] = SEESAW.crate;
    parts[side][seat] = [
      world.createCollider(RAPIER.ColliderDesc.cuboid(cw / 2, (n * ch) / 2, cw / 2).setTranslation(x, SEESAW.thick / 2 + (n * ch) / 2, SEESAW.crateZ).setDensity(0), body),
      world.createCollider(RAPIER.ColliderDesc.ball(0.05).setTranslation(x, 0, 0).setMass(n * SEESAW.mass).setCollisionGroups(0), body),
    ];
  }
  for (const side of /** @type {const} */ (['left', 'right'])) for (const [seat, n] of spec[side] ?? []) stack(side, seat, n);

  const m = { phase: /** @type {'held' | 'free' | 'lifting'} */ ('held'), tries: 0, rest: 0, level: 0, lift: 0, from: 0 };

  /** How far the plank is turned about Z now (radians; + = the right end up). */
  const angle = () => { const q = body.rotation(); return 2 * Math.atan2(q.z, q.w); };

  /** Turn the carried plank to `a` radians (it is kinematic while the supports lift it). */
  function carry(a) {
    body.setNextKinematicRotation({ x: 0, y: 0, z: Math.sin(a / 2), w: Math.cos(a / 2) });
  }

  return {
    seats, half, crates,
    get phase() { return m.phase; },
    get tries() { return m.tries; },
    get rest() { return m.rest; },
    get level() { return m.level; },
    /** How far the supports have lifted the beam back level: 0 … 1 (0 unless they are lifting it). */
    get raise() { return m.phase === 'lifting' ? m.lift / SEESAW.lift : 0; },
    /** How far the right side is down, in degrees (+: right down, −: left down). */
    get down() { return -angle() / RAD; },

    /** The supports go out: the beam is free to turn. False unless they were in. */
    out() {
      if (m.phase !== 'held') return false;
      for (const s of supports) world.removeCollider(s, true);
      supports = [];
      body.wakeUp();
      Object.assign(m, { phase: 'free', rest: 0, level: 0 });
      m.tries++;
      return true;
    },

    /** One more crate on seat `seat` of `side` (while the supports hold the beam; false when the seat is full). @param {'left' | 'right'} side @param {number} seat */
    add(side, seat) {
      if (m.phase !== 'held' || seat < 1 || seat > seats || crates[side][seat] >= SEESAW.most) return false;
      stack(side, seat, crates[side][seat] + 1);
      return true;
    },

    /** One crate off seat `seat` of `side` (while the supports hold the beam; false when it has none). @param {'left' | 'right'} side @param {number} seat */
    take(side, seat) {
      if (m.phase !== 'held' || !crates[side][seat]) return false;
      stack(side, seat, crates[side][seat] - 1);
      return true;
    },

    /** After every physics step: how long it has lain tipped or held level; a tipped beam is lifted back by the supports. */
    step() {
      if (m.phase === 'free') {
        const turn = angle(), still = Math.abs(body.angvel().z) < SEESAW.rest;
        m.level = Math.abs(turn) < SEESAW.level * RAD ? m.level + 1 : 0;
        m.rest = still && Math.abs(turn) > slant - 0.5 * RAD ? m.rest + 1 : 0;
        if (m.rest < SEESAW.hold) return;
        Object.assign(m, { phase: 'lifting', lift: 0, from: turn });
        body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true);
      }
      if (m.phase !== 'lifting') return;
      const k = Math.min(1, ++m.lift / SEESAW.lift), ease = k * k * (3 - 2 * k);
      carry(m.from * (1 - ease));
      if (k < 1) return;
      body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
      body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
      body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      supports = [-1, 1].map(side => world.createCollider(supportAt(side), legs));
      Object.assign(m, { phase: 'held', rest: 0, level: 0 });
    },

    /** Take the beam out of the world. */
    remove() {
      world.removeRigidBody(body);
      world.removeRigidBody(stand);
      world.removeRigidBody(legs);
    },
  };
}
