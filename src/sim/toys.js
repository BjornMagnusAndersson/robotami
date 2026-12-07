// @ts-check
/* ---------------------------------------------------------------
   The test hall's physics toys (their places are in LAYOUT in
   src/scenes/hall.js): bowling pins, dominoes, crates and a big ball
   – loose bodies he knocks over with his robot – plus a goal that
   notices the ball, and the Geysir pad that throws the robot up.
   No program needed: he drives into things and physics does the rest.
   A prize (the heavy bowling ball) is a toy he wins: until then it is
   away – out of the physics and not drawn – except while a lesson
   sets it out. A toy he took out of his hall in Brautasmiðja (`gone`,
   src/sim/arrange.js) is away the same way, for good. The seesaw's plank is a toy too, on a hinge: it only
   turns on its stand, is put back like the others, and is never
   carried off; the playground watch sees it tip over and the robot
   slide on the ice (for Hannes).

   Everything here counts physics steps, never the clock, so the same
   drive always gives the same result (and the tests can check it).
   Toys sleep when they lie still (Rapier stops working on them), so a
   still hall costs almost nothing.
   --------------------------------------------------------------- */

const BACK_AFTER = 150;          // after a goal the ball comes back to its spot after 2.5 s (steps)
const BALL_DROP = 5;             // …dropping in from this high over its spot (units), so it bounces in
const GEYSIR = {
  wait: 20,                      // the robot must stand on the pad this long (steps, 1/3 s) before it erupts
  calm: 2,                       // …moving up or down slower than this (units/s): standing on it, not flying over it
  speed: Math.sqrt(2 * 98.1 * 12), // the launch: 12 units (1.2 m) high on Earth…
  top: 22,                       // …and never higher than this anywhere (the hall's ceiling is at 30), so lighter worlds throw it to 22
  cushion: 8,                    // coming down, the steam slows the robot below this height (units)…
  land: 8,                       // …to this falling speed (units/s), so it lands softly on every world and stays on its wheels
};

// toys that settle (the pins: `settles` in LAYOUT) come to rest: when every one of them that is awake has kept within
// `move` units of one spot and its top within `tilt` of how upright it was for `quiet` steps (a second), they are put to
// sleep together – Rapier waits until each is perfectly still, and a pin leaning on another (and the pin it leans on)
// can rock in place for many seconds; and while one lies on its side (its top points up less than `lying`) it rolls
// out with `roll` damping – on its round belly a pin would roll on in long slow circles. Anything that touches one
// wakes it again, as ever
const REST = { move: 0.25, tilt: 0.04, quiet: 60, lying: 0.3, roll: 3 };

// No toy flies faster than this (units per second: 5 m/s) – except a thrown ball (`fast`), which is meant to fly. A
// weird robot can squeeze a light pin between two of its parts and fire it off at 100 to 200 units/s: over the low
// walls and out of the hall, where it falls for ever until it is put back (RA-F02, B-074). Real play is far slower (a
// heavy ball pushed at full speed sends a pin off at about 20), so the limit is felt only when a robot would have made
// a pin fly like a cannonball: it falls and rolls like a real pin instead
export const TOP_SPEED = 50;

/** How much a body's top points up (1 = upright, 0 = on its side). */
const upness = body => { const r = body.rotation(); return 1 - 2 * (r.x * r.x + r.z * r.z); };

/** A rotation round the up axis by yaw (radians), as a quaternion for Rapier. */
const turned = yaw => ({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) });

/**
 * Slow a body that moves faster than TOP_SPEED down to it (it keeps flying the same way).
 * @param {any} body
 */
function slowDown(body) {
  const v = body.linvel(), speed = Math.hypot(v.x, v.y, v.z);
  if (speed <= TOP_SPEED) return;
  const k = TOP_SPEED / speed;
  body.setLinvel({ x: v.x * k, y: v.y * k, z: v.z * k }, false);
}

/**
 * Put a body back at pos, turned by yaw, standing still (and awake, so it settles and then sleeps by itself).
 * @param {any} body
 * @param {number[]} pos
 * @param {number} yaw
 */
function putAt(body, [x, y, z], yaw) {
  body.setTranslation({ x, y, z }, true);
  body.setRotation(turned(yaw), true);
  body.setLinvel({ x: 0, y: 0, z: 0 }, true);
  body.setAngvel({ x: 0, y: 0, z: 0 }, true);
}

/**
 * Put the toys into a physics world `w` (from createWorld). toys = LAYOUT.toys: [{ kind, shape, pos, yaw, mass, … }];
 * goal = LAYOUT.goal: { min: [x, y, z], max: [x, y, z] } – the space inside the net, where the ball's middle counts.
 * report(code, detail) logs an error code (RA.report in the game).
 * Returns { list, step(tick), prizes(kinds), tidy(staged), dropIn(kind, height), still, jumps }: list = [{ toy, body, away }] in the order of
 * toys (away: a prize not in the hall now); jumps counts the times toys were put somewhere at once (the picture
 * shouldn't glide them there).
 */
export function addToys(w, toys, goal, report) {
  const list = toys.map(toy => ({ toy, body: w.addLoose(toy), away: false }));
  let won = new Set();                        // the kinds of prize that are in the hall (he has won them)
  for (const e of list) if (e.toy.prize || e.toy.gone) put(e, false);
  // per toy that settles: the spot and uprightness it has kept to and for how many steps, and whether it rolls out lying
  const calm = list.map(() => ({ x: 0, y: 0, z: 0, up: 1, steps: 0, lies: false }));
  const ball = list.find(e => e.toy.kind === 'ball');
  let scoredAt = null;                        // the step of the last goal, until the ball is back on its spot
  let jumps = 0;

  /** Put a toy into the hall (in = true) or take it away: out of the physics, and not drawn. */
  function put(e, inside) {
    e.away = !inside;
    e.body.setEnabled(inside);
  }

  /** Put a toy somewhere at once (see putAt), counted in jumps. */
  function jump(body, pos, yaw) {
    putAt(body, pos, yaw);
    jumps++;
  }

  /**
   * After a step, for a toy that settles: whether it has kept to one spot (c: where, how upright, for how many steps),
   * and it rolls out while it lies on its side (see REST).
   */
  function keep(e, c) {
    const p = e.body.translation(), up = upness(e.body);
    if (Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z) > REST.move || Math.abs(up - c.up) > REST.tilt) Object.assign(c, { x: p.x, y: p.y, z: p.z, up, steps: 0 });
    else c.steps++;
    const lies = up < REST.lying;
    if (lies === c.lies) return;
    e.body.setAngularDamping(lies ? REST.roll : e.toy.damping ?? 0);
    c.lies = lies;
  }

  /**
   * True when something awake that isn't one of the settling toys touches one of them – a robot resting against a lying
   * pin. A toy put to sleep then is left out of its island: with no contacts to hold it up it falls through the floor,
   * asleep, and goes wild (B-074). They are put to rest once nothing awake touches them.
   */
  function pushedOn() {
    const mine = new Set(list.filter(e => e.toy.settles).map(e => e.body));
    let found = false;
    for (const body of mine) {
      for (let k = 0; k < body.numColliders(); k++) {
        w.world.contactPairsWith(body.collider(k), other => { const o = other.parent(); if (o && !o.isFixed() && !mine.has(o) && !o.isSleeping()) found = true; });
      }
    }
    return found;
  }

  /** True when the ball's middle is inside the goal. */
  function inGoal() {
    const p = ball.body.translation();
    return p.x > goal.min[0] && p.x < goal.max[0] && p.y < goal.max[1] && p.z > goal.min[2] && p.z < goal.max[2];
  }

  return {
    list,

    /**
     * After every physics step: a toy whose physics went wild goes back to its place (RA-F02); one that flies faster
     * than TOP_SPEED is slowed down to it; the pins come to rest when they all lie still; the ball in the goal counts
     * once and comes back to its spot after a while. Returns true on the step a goal is scored.
     */
    step(tick) {
      let awake = 0, quiet = true;
      list.forEach((e, i) => {
        if (e.away || e.body.isSleeping()) { calm[i].steps = 0; return; }   // (woken, it starts counting again)
        if (w.isWild(e.body)) {
          report('RA-F02', e.toy.kind);
          jump(e.body, e.toy.pos, e.toy.yaw);
        } else if (!e.toy.fast) slowDown(e.body);
        if (!e.toy.settles) return;
        awake++;
        keep(e, calm[i]);
        quiet &&= calm[i].steps >= REST.quiet;
      });
      if (awake && quiet && !pushedOn()) list.forEach((e, i) => { if (e.toy.settles) e.body.sleep(); calm[i].steps = 0; });
      if (!ball) return false;
      if (scoredAt === null) {
        if (!inGoal()) return false;
        scoredAt = tick;
        return true;
      }
      if (tick - scoredAt >= BACK_AFTER) {
        const [x, y, z] = ball.toy.pos;
        jump(ball.body, [x, y + BALL_DROP, z], 0);
        scoredAt = null;
      }
      return false;
    },

    /**
     * The prizes in the hall from the next tidy on: the kinds he has won (none while a lesson watches – it sets out
     * what it needs).
     * @param {Iterable<string>} kinds
     */
    prizes(kinds) { won = new Set(kinds); },

    /**
     * Every toy back in its place, standing still: the pins up, the dominoes in their row, the tower built, the ball on
     * its spot, the prizes he has won on theirs – or, for the toys a lesson set out (staged: [{ i, pos, yaw }],
     * src/learn/stage.js), the lesson's place (a prize too).
     * @param {{ i: number, pos: number[], yaw: number }[]} [staged]
     */
    tidy(staged = []) {
      list.forEach((e, i) => {
        calm[i].steps = 0;
        putAt(e.body, e.toy.pos, e.toy.yaw);
        if (e.toy.prize || e.toy.gone) put(e, !e.toy.gone && won.has(e.toy.kind));
      });
      for (const { i, pos, yaw } of staged) { putAt(list[i].body, pos, yaw); put(list[i], true); }
      jumps++;
      scoredAt = null;
    },

    /**
     * A prize he has won comes into the hall: it is put `height` units over its spot, awake, and falls onto it (a toy
     * that isn't a prize, or one that is away, stays as it is). Returns its body, or null.
     * @param {string} kind
     * @param {number} height
     */
    dropIn(kind, height) {
      const e = list.find(t => t.toy.kind === kind && t.toy.prize && !t.away);
      if (!e) return null;
      const [x, y, z] = e.toy.pos;
      jump(e.body, [x, y + height, z], e.toy.yaw);
      return e.body;
    },

    /** True while every toy in the hall lies still (asleep), so the picture may be drawn calmly. */
    get still() { return list.every(e => e.away || e.body.isSleeping()); },

    /** How many times toys have been put somewhere at once (tidied, put back, the ball back on its spot). */
    get jumps() { return jumps; },
  };
}

/**
 * The Geysir pad: a robot that stands on it for a moment is thrown straight up with a whoosh of steam, and comes
 * down again on a cushion of steam (straight up and down and softly, so it lands on its wheels). It erupts once,
 * then waits until the robot has driven off it before it can erupt again. pad = LAYOUT.geysir: { centre: [x, z], r }.
 * Returns { step(bot, gravity), reset() }.
 */
export function createGeysir({ centre: [cx, cz], r }) {
  const at = { x: 0, z: 0 };
  let onFor = 0, armed = true;
  return {
    /**
     * After every physics step: bot = the robot (src/sim/robot.js), gravity = how hard the world pulls now. Returns
     * true on the step it throws the robot up.
     */
    step(bot, gravity) {
      bot.standing(at);
      const off = Math.hypot(at.x - cx, at.z - cz) - r;
      if (off > 0) {
        onFor = 0;
        if (off > 1) armed = true;                    // well off the pad: ready for the next time
        return false;
      }
      const vy = bot.main.linvel().y;
      if (!armed && vy < -GEYSIR.land && bot.main.translation().y < GEYSIR.cushion) bot.lift(Math.min(-GEYSIR.land, vy * 0.8));
      onFor = Math.abs(vy) < GEYSIR.calm ? onFor + 1 : 0;
      if (!armed || onFor < GEYSIR.wait) return false;
      armed = false;
      bot.lift(Math.min(GEYSIR.speed, Math.sqrt(2 * gravity * GEYSIR.top)));
      return true;
    },

    /** Ready again, as at the start (the robot was put back on the start pad). */
    reset() { onFor = 0; armed = true; },
  };
}

const PLAY = { over: 1.5, slide: 4 };   // the seesaw is tipped over once it has turned this many times its resting tilt; the robot slides on ice faster than this (units/s)

/**
 * What the playground sees (LAYOUT.playground in src/scenes/hall.js): playground = { strips }, plank = the seesaw's plank
 * (its toy and body, from addToys' list; its resting pose is its place). Returns { step(bot) }: after every physics
 * step, 'seesaw' on the step the plank tips over onto its other end, 'ice' on the step the robot starts going fast on
 * the ice strip, else ''.
 * @param {{ strips: { kind: string, x: number[], z: number[] }[] }} playground
 * @param {{ toy: any, body: any } | undefined} plank
 */
export function createPlayground({ strips }, plank) {
  const ice = strips.filter(s => s.kind === 'ice'), feet = { x: 0, z: 0 }, rest = Math.abs(plank?.toy.plank.tilt ?? 0);
  let over = false, sliding = false;
  return {
    /** After every physics step: bot = the robot (src/sim/robot.js). */
    step(bot) {
      let seen = '';
      if (plank) {
        const turned = Math.abs(2 * Math.asin(Math.max(-1, Math.min(1, plank.body.rotation().z))));
        if (turned > PLAY.over * rest !== over) { over = !over; if (over) seen = 'seesaw'; }
      }
      bot.standing(feet);
      const v = bot.main.linvel(), fast = Math.hypot(v.x, v.z) > PLAY.slide;
      const onIce = fast && ice.some(({ x, z }) => feet.x > x[0] && feet.x < x[1] && feet.z > z[0] && feet.z < z[1]);
      if (onIce !== sliding) { sliding = onIce; if (onIce) seen ||= 'ice'; }
      return seen;
    },
  };
}
