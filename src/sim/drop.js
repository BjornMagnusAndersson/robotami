// @ts-check
/* ---------------------------------------------------------------
   The drop tower (Fallturn) – LEARNING.md chapter 7, §4 props. A tall
   lab prop by the left wall: two clear tubes side by side, a heavy
   steel ball in one and a light foam ball of the same size in the
   other. A press of the drop button (src/ui/drive.js) and a carriage
   lifts both balls to the top, holds them a moment and lets go: they
   fall together – the same pull on every kilo, so mass doesn't matter
   (no air in the tubes: neither ball is slowed by it). On the Moon
   they fall much slower, on Mars in between: the world's own pull
   (src/sim/world.js PLANETS) is all that moves them.
   - addDropTower(w, tower): the tower in a physics world – its base
     and tubes as fixed shapes (a ball can only bounce up and down in
     its tube, and no robot gets in), the balls as real bodies: carried
     (kinematic) while the carriage lifts and holds them, falling
     (dynamic) once let go. step(press) runs it one physics step;
     after both balls have landed it says how many steps each fell.
   The fall is timed in physics steps, never by a clock: the same drop
   on the same world lands on the same step every time. The lesson
   check (src/learn/checks.js dropped) reads the landing from the
   hall's look (src/learn/look.js); the tower's picture (src/scenes/
   drop.js) and its screen chip read the same tower.
   Units: the balls drop DROP.high units (2 m) from the bottom of the
   ball to the pad: about 0.64 s on Earth, 1.04 s on Mars and 1.57 s
   on the Moon.
   --------------------------------------------------------------- */
export const DROP = {
  high: 20,                              // how far a ball falls: from its bottom at the top to the pad (units)
  r: 0.7,                                // both balls' radius (the same size: only their weight differs)
  balls: [                               // the heavy steel ball and the light foam one: mass (kg-ish), bounce
    { key: 'heavy', mass: 4, bounce: 0.3 },
    { key: 'light', mass: 0.2, bounce: 0.6 },
  ],
  lift: 96,                              // steps the carriage takes to lift them to the top (1.6 s)
  hold: 30,                              // steps it holds them there before it lets go (½ s)
  ready: 60,                             // steps after both have landed before the next press counts (1 s: the bounces show)
  landed: 0.05,                          // a ball's bottom this near the pad: it has landed
  room: 0.2,                             // a tube's inside is this much wider than a ball on every side
  post: 0.7,                             // the posts' thickness (one each side of the tubes and one between them)
  head: 1.2,                             // the head block's height, on the posts
};

/**
 * The tower's frame, in its own place (x across the hall, z along the tower, from the base's middle): a tube's half
 * width (half), how high the tubes and posts reach (top), where the posts stand – x behind the tubes (postX), z each
 * (posts). Shared by its fixed shapes and its picture (src/scenes/drop.js).
 * @param {{ lanes: number, base: number[] }} tower
 */
export function towerFrame(tower) {
  const { lanes, base: [, bh] } = tower, half = DROP.r + DROP.room, out = lanes / 2 + half + DROP.post / 2 + 0.25;
  return { half, top: bh + DROP.high + 2 * DROP.r + 0.6, postX: -half - DROP.post / 2 - 0.3, posts: [-out, 0, out] };
}

/**
 * The tower's fixed shapes: its base (its top is the pad the balls land on), round each ball's lane a tube of four
 * thin walls from the pad up to the top, the posts and the head block on them. tower = LAYOUT.drop (src/scenes/hall.js):
 * { at: [x, z] – the middle of the base, lanes – from one ball's lane to the other's (along Z), base: [w, h, d] }.
 * @param {{ at: number[], lanes: number, base: number[] }} tower
 */
export function dropShapes(tower) {
  const { at: [x, z], lanes, base: [bw, bh, bd] } = tower, { half, top, postX, posts } = towerFrame(tower), wall = 0.1, y = (bh + top) / 2;
  /** A fixed box of size [w, h, d] with its middle at pos. */
  const box = (size, pos) => ({ type: 'box', size, pos, rot: [0, 0, 0] });
  const shapes = [box([bw, bh, bd], [x, bh / 2, z]), box([2 * half + DROP.post + 1.2, DROP.head, 2 * posts[2] + DROP.post + 0.4], [x - 0.3, top + DROP.head / 2, z])];
  for (const s of [-1, 1]) {
    const lz = z + (s * lanes) / 2;
    shapes.push(box([wall, top - bh, 2 * half], [x - half, y, lz]), box([wall, top - bh, 2 * half], [x + half, y, lz]),
      box([2 * half, top - bh, wall], [x, y, lz - half]), box([2 * half, top - bh, wall], [x, y, lz + half]));
  }
  for (const pz of posts) shapes.push(box([DROP.post, top - bh, DROP.post], [x + postX, y, z + pz]));
  return shapes;
}

/** Ease in and out (0 → 1) for the carriage's ride. @param {number} k */
const smooth = k => k * k * (3 - 2 * k);

/**
 * The drop tower in physics world `w` (src/sim/world.js), the balls resting on its pad. tower = LAYOUT.drop.
 * Returns { phase ('ready' | 'lift' | 'hold' | 'fall' | 'landed'), carriage (how far up the carriage has lifted the
 * balls: 0 at the pad, 1 at the top; 0 again once it has let go), balls (their bodies, heavy first), falls (steps each ball has fallen so far – or took, once landed),
 * step(press) – one physics step after the world's, with the drop button held (press true) or not: a new press while
 * ready starts a lift; returns { heavy, light } (the steps each took to fall) on the step the last ball lands, else
 * null – reset() (the balls back on the pad, ready), remove() }.
 * @param {{ RAPIER: any, world: any, addStatics: (shapes: any[]) => any, removeStatics: (body: any) => void }} w
 * @param {{ at: number[], lanes: number, base: number[] }} tower
 */
export function addDropTower(w, tower) {
  const { RAPIER, world } = w, { at: [x, z], lanes, base: [, bh] } = tower;
  const fixed = w.addStatics(dropShapes(tower));
  const low = bh + DROP.r, high = bh + DROP.high + DROP.r;          // a ball's middle resting on the pad, and held at the top
  const balls = DROP.balls.map(({ mass, bounce }, i) => {
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, low, z + (i ? 1 : -1) * lanes / 2).setCcdEnabled(true));
    world.createCollider(RAPIER.ColliderDesc.ball(DROP.r).setMass(mass).setFriction(0.5).setRestitution(bounce)
      .setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Max), body);
    return body;
  });
  const falls = [0, 0], landed = [false, false];
  let phase = 'ready', ticks = 0, from = low, up = 0, was = false;   // up: how far up the carriage is (0 – 1)

  /** Every ball carried (kinematic) at height y in its lane – or let go (dynamic, still). */
  function carry(on) {
    balls.forEach((b, i) => {
      b.setBodyType(on ? RAPIER.RigidBodyType.KinematicPositionBased : RAPIER.RigidBodyType.Dynamic, true);
      b.setLinvel({ x: 0, y: 0, z: 0 }, true);
      b.setAngvel({ x: 0, y: 0, z: 0 }, true);
      if (on) b.setTranslation({ x, y: b.translation().y, z: z + (i ? 1 : -1) * lanes / 2 }, true);
    });
  }

  /** The carriage's balls to height y from the next step on. */
  const ride = y => balls.forEach((b, i) => b.setNextKinematicTranslation({ x, y, z: z + (i ? 1 : -1) * lanes / 2 }));

  /** The balls back on the pad, carried and still: ready for a press. */
  function rest() {
    carry(true);
    balls.forEach((b, i) => b.setTranslation({ x, y: low, z: z + (i ? 1 : -1) * lanes / 2 }, true));
    ride(low);
    Object.assign(falls, [0, 0]);
    Object.assign(landed, [false, false]);
    phase = 'ready'; ticks = 0; up = 0;
  }
  rest();

  return {
    get phase() { return phase; },
    /** How far up the carriage is: 0 at the pad, 1 at the top (it goes back down while the balls fall). */
    get carriage() { return up; },
    balls,
    falls,
    /** One physics step (after the world's) with the drop button held or not. @param {boolean} press */
    step(press) {
      const pressed = press && !was;
      was = press;
      ticks++;
      if (phase === 'ready' && pressed) {
        carry(true);
        from = Math.max(...balls.map(b => b.translation().y));
        phase = 'lift'; ticks = 0;
      } else if (phase === 'lift') {
        const y = from + (high - from) * smooth(Math.min(1, (ticks + 1) / DROP.lift));
        ride(y);
        up = (y - low) / (high - low);
        if (ticks >= DROP.lift) { phase = 'hold'; ticks = 0; }
      } else if (phase === 'hold' && ticks >= DROP.hold) {
        carry(false);
        up = 0;
        Object.assign(falls, [0, 0]);
        Object.assign(landed, [false, false]);
        phase = 'fall'; ticks = 0;
      } else if (phase === 'fall') {
        balls.forEach((b, i) => {
          if (landed[i]) return;
          falls[i]++;
          landed[i] = b.translation().y - DROP.r <= bh + DROP.landed || b.linvel().y >= 0;   // down on the pad, or bouncing back up
        });
        if (landed[0] && landed[1]) { phase = 'landed'; ticks = 0; return { heavy: falls[0], light: falls[1] }; }
      } else if (phase === 'landed' && ticks >= DROP.ready) phase = 'ready';
      return null;
    },
    /** The balls back on the pad, ready ("start again"). */
    reset: rest,
    /** Take the tower and its balls out of the world. */
    remove() {
      for (const b of balls) world.removeRigidBody(b);
      w.removeStatics(fixed);
    },
  };
}
