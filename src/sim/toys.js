// @ts-check
/* ---------------------------------------------------------------
   The test hall's physics toys (their places are in LAYOUT in
   src/scenes/hall.js): bowling pins, dominoes, crates and a big ball
   – loose bodies he knocks over with his robot – plus a goal that
   notices the ball, and the Geysir pad that throws the robot up.
   No program needed: he drives into things and physics does the rest.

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

/** A rotation round the up axis by yaw (radians), as a quaternion for Rapier. */
const turned = yaw => ({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) });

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
 * Returns { list, step(tick), tidy(staged), still, jumps }: list = [{ toy, body }] in the order of toys; jumps counts the
 * times toys were put somewhere at once (the picture shouldn't glide them there).
 */
export function addToys(w, toys, goal, report) {
  const list = toys.map(toy => ({ toy, body: w.addLoose(toy) }));
  const ball = list.find(e => e.toy.kind === 'ball');
  let scoredAt = null;                        // the step of the last goal, until the ball is back on its spot
  let jumps = 0;

  /** Put a toy somewhere at once (see putAt), counted in jumps. */
  function jump(body, pos, yaw) {
    putAt(body, pos, yaw);
    jumps++;
  }

  /** True when the ball's middle is inside the goal. */
  function inGoal() {
    const p = ball.body.translation();
    return p.x > goal.min[0] && p.x < goal.max[0] && p.y < goal.max[1] && p.z > goal.min[2] && p.z < goal.max[2];
  }

  return {
    list,

    /**
     * After every physics step: a toy whose physics went wild goes back to its place (RA-F02); the ball in the goal
     * counts once and comes back to its spot after a while. Returns true on the step a goal is scored.
     */
    step(tick) {
      for (const { toy, body } of list) {
        if (body.isSleeping() || !w.isWild(body)) continue;
        report('RA-F02', toy.kind);
        jump(body, toy.pos, toy.yaw);
      }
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
     * Every toy back in its place, standing still: the pins up, the dominoes in their row, the tower built, the ball on
     * its spot – or, for the toys a lesson set out (staged: [{ i, pos, yaw }], src/learn/stage.js), the lesson's place.
     * @param {{ i: number, pos: number[], yaw: number }[]} [staged]
     */
    tidy(staged = []) {
      for (const { toy, body } of list) putAt(body, toy.pos, toy.yaw);
      for (const { i, pos, yaw } of staged) putAt(list[i].body, pos, yaw);
      jumps++;
      scoredAt = null;
    },

    /** True while every toy lies still (asleep), so the picture may be drawn calmly. */
    get still() { return list.every(e => e.body.isSleeping()); },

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
