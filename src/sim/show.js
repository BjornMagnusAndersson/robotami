// @ts-check
/* ---------------------------------------------------------------
   A show's physics (the robot theatre, D-053): the two robots of the
   cast (src/logic/show.js castOf) on the stage, each with its own
   block runner (src/logic/run.js), in one physics world – they can
   bump into each other, and physics decides what happens. The show's
   clock (createShowClock) says what happens when:
     dark      both robots back on their marks, standing still,
               power full
     playing   both programs start on the same step (a dance pair
               keeps in step); a program in acts (the duet: src/logic/duet.js)
               goes on to its next act only when both robots have finished
               the one before – so the high five starts with both robots
               standing face to face, whatever their speeds
     bowing    whatever still runs stops; each robot tips its nose
               down (a nod: gravity and its wheels bring it back up)
               and plays the bow (lights amber, the arm down and up)
   The guard: the stage is the lab's grid with a rim round it (src/scenes/theatre.js). A robot that has left the stage,
   tipped over, or sits stuck (a drive block runs but it goes nowhere for 2 seconds: in a corner, against the rim or the
   other robot) is lifted and carried gently back to its mark, its program ended, before the curtains close – and the
   theatre is told why (hooks.guard), once a show: Hannes says it. The curtains never close on a robot.
   No pictures here: the theatre (src/scenes/showrun.js) draws the
   robots, and gets their notes, lights and speech through `hooks`.
   It also runs in Node (tools/test/show.test.mjs).
   Time only moves in step(): one physics step.
   --------------------------------------------------------------- */
import { addRobot, standOn } from './robot.js';
import { createLimbs } from './limbs.js';
import { createPower } from './power.js';
import { createRunner } from '../logic/run.js';
import { createShowClock, BOW } from '../logic/show.js';
import { smooth } from '../core/ease.js';
import { Quaternion, Vector3 } from 'three/webgpu';

// The guard: steps with no progress before a drive block counts as stuck, the distance (units) that counts as progress, steps
// leaning over before it counts as tipped, how upright (1 = straight) is tipped, the carry's lift (units) and length (steps),
// and how near a rim side (units from the grid's edge, measured to the robot's middle: it is wider than long on the
// sides, and its nose reaches far ahead) counts as at the wall.
const GUARD = { still: 120, away: 0.5, tipped: 60, up: 0.3, lift: 5, carry: 90, side: { x: 2.6, z: 3.4 } };
// The robots touching (the high five): looked for every few physics steps, and a new touch counts only this many steps after
// the last one (a touch that goes on – hands pressed together – is one touch)
const TOUCH = { every: 3, quiet: 60 };
const NOD = 5.5;                         // how fast a robot tips its nose down to bow (radians per second, for one step)

/**
 * Put the cast on the stage. w = a physics world with the stage's fixed shapes in it, STEP = seconds per physics
 * step, players = [{ built (src/parts/build.js), blocks, then }] (blocks = the program; then = more acts after it, each a program: the next act
 * begins when both robots have finished the one before, unless one was brought back by the guard), marks = where each stands ({ pos, yaw, area }, as a
 * place's spawn), statics = the stage's fixed shapes (to find a clear spot), hooks = what the theatre does when a robot
 * acts (each gets the player's number i): lights(i, color) → true for a colour it knows (the bow's light), say(i, line) → true for a line it knows,
 * it knows, say(i, line) → true for a line it knows, power(i, gains) its lights' power, guard(i, reason) = a robot was
 * brought back to its mark ('corner', 'wall', 'stuck', 'off' or 'tipped'; once a show), touch(point) = the two robots
 * touched ({ x, y, z } in the world: the duet's high five clinks, once a touch); report(code, detail) logs.
 * grid = the lab's grid on the stage ({ mid: its middle's z, edge: half its size, out: how far the rim's outer face lies beyond it, at most }).
 * Returns { clock, players: [{ bot, built, runner }], act, step(), restart(), still }: act = the act playing now (0 = the first).
 * @param {{ w: any, STEP: number, grid: { mid: number, edge: number, out: number }, players: { built: Built, blocks: Block[], then?: Block[][] }[], marks: { pos: number[], yaw: number, area: number }[],
 *   statics: any[], hooks: { lights(i: number, color: string): boolean, say(i: number, line: string): boolean, power?(i: number, gains: any): void, guard?(i: number, reason: string): void, touch?(point: { x: number, y: number, z: number }): void },
 *   report: (code: string, detail?: string) => void }} what
 */
export function createShowStage({ w, STEP, grid, players, marks, statics, hooks, report }) {
  const clock = createShowClock();
  const cast = players.map(({ built, blocks, then = [] }, i) => {
    const bot = addRobot(w, built, { ...marks[i], team: i });
    const home = standOn(bot, built, marks[i], statics);
    const limbs = createLimbs(bot, built, STEP);
    const power = createPower(built.robot);
    /** Tell the motors (and the theatre, for the robot's lights) how well each part works on its power now. */
    const regain = () => { bot.power(power.gains); hooks.power?.(i, power.gains); };
    regain();
    const wheels = limbs.joints.wheel;
    const runner = createRunner({
      /** The robot's main body (a new one after every reset). */
      get main() { return bot.main; },
      standing: bot.standing,
      reach: limbs.reach,
      /** Drive the wheels firmly (programs measure their moves) – those that get power. */
      drive(forward, turn) {
        const live = wheels.some(j => (power.gains.get(j.n) ?? 0) > 0);
        bot.drive(live ? forward : 0, live ? turn : 0, true);
      },
      lights: color => hooks.lights(i, color),
      say: line => hooks.say(i, line),
      /** A pen block: there is no ink on the stage – the pen arm stays as it is and the program goes on. */
      pen: () => true,
    }, report);
    return { bot, built, limbs, power, runner, regain, home, acts: [blocks, ...then], mark: marks[i], rest: poseOf(bot), carry: null, leaning: 0, still: null };
  });
  const at = { x: 0, z: 0 }, pos = new Vector3(), quat = new Quaternion();
  let told = false;                                  // Hannes was told why a robot was brought back (once a show)
  let act = 0;                                       // the act playing now (see the top of this file)
  let lost = false;                                  // the guard brought a robot back: the acts that are left are not played (the robots are not where they planned)
  let touched = -TOUCH.quiet;                        // the show's tick when the robots last touched

  /** Where the robot's main body is, and how it is turned, now (a pose: pos and quat). */
  function poseOf(bot) {
    const t = bot.main.translation(), r = bot.main.rotation();
    return { pos: new Vector3(t.x, t.y, t.z), quat: new Quaternion(r.x, r.y, r.z, r.w) };
  }

  /** Every robot back on its mark, standing still, its arm up and its power full. */
  function homeAll() {
    for (const p of cast) {
      p.runner.stop();
      p.bot.reset(p.home, p.mark.yaw);
      p.limbs.reset();
      p.power.reset();
      p.regain();
      p.rest = poseOf(p.bot);
      p.carry = p.still = null;
      p.leaning = 0;
    }
    told = false;
    act = 0;
    lost = false;
    touched = -TOUCH.quiet;
  }

  /** What is wrong with robot p now: 'off' the stage, 'tipped' over, stuck ('corner', 'wall' or 'stuck'), or '' when all is well. */
  function trouble(p) {
    const m = p.bot.main.translation(), r = p.bot.main.rotation(), reach = grid.edge + grid.out + 1;
    p.bot.standing(at);
    if (m.y < p.rest.pos.y - 2 || Math.abs(at.x) > reach || Math.abs(at.z - grid.mid) > reach) return 'off';
    p.leaning = 1 - 2 * (r.x * r.x + r.z * r.z) < GUARD.up ? p.leaning + 1 : 0;
    if (p.leaning > GUARD.tipped) return 'tipped';
    const block = p.runner.block, driving = block?.b === 'forward' || block?.b === 'back';
    if (!driving) { p.still = null; return ''; }
    if (p.still?.block !== block || Math.hypot(at.x - p.still.x, at.z - p.still.z) > GUARD.away) p.still = { block, x: at.x, z: at.z, steps: 0 };
    else if (++p.still.steps > GUARD.still) {
      const sides = (grid.edge - Math.abs(at.x) < GUARD.side.x ? 1 : 0) + (grid.edge - Math.abs(at.z - grid.mid) < GUARD.side.z ? 1 : 0);
      return ['stuck', 'wall', 'corner'][sides];
    }
    return '';
  }

  /** Robot i is brought back to its mark: its program ends, it is lifted (carry() moves it on from here), and the theatre is told why. */
  function bringBack(i, reason) {
    const p = cast[i];
    p.runner.stop();
    p.carry = { n: 0, from: poseOf(p.bot) };
    p.leaning = 0;
    p.still = null;
    lost = true;
    if (!told) { told = true; hooks.guard?.(i, reason); }
  }

  /** Where the two robots touch now (a point in the world), or null when they don't. */
  function meeting() {
    const theirs = new Set(cast[1].built.bodies.map(b => cast[1].bot.body(b.key).handle));
    let point = null;
    for (const { key } of cast[0].built.bodies) {
      const body = cast[0].bot.body(key);
      for (let c = 0; c < body.numColliders() && !point; c++) {
        const own = body.collider(c);
        w.world.contactPairsWith(own, other => {
          if (!point && theirs.has(other.parent()?.handle)) w.world.contactPair(own, other, contact => { if (contact.numSolverContacts()) point = contact.solverContactPoint(0); });
        });
      }
    }
    return point;
  }

  /** One step of the carry: the robot lifts, glides over its mark and comes down on it, upright and facing the audience. */
  function carried(p) {
    const k = smooth(++p.carry.n / GUARD.carry);
    pos.lerpVectors(p.carry.from.pos, p.rest.pos, k);
    pos.y += GUARD.lift * Math.sin(Math.PI * k);
    p.bot.carry(pos, quat.copy(p.carry.from.quat).slerp(p.rest.quat, k), STEP);
    if (p.carry.n >= GUARD.carry) p.carry = null;
  }

  /** A part of the show begins: what the robots do at its start (see the top of this file). */
  function begin(part) {
    if (part === 'dark') homeAll();
    else if (part === 'playing') for (const p of cast) p.runner.start(p.acts[0]);
    else if (part === 'bowing') {
      for (const p of cast) {
        p.runner.start(BOW);
        p.bot.nod(NOD);
      }
    }
  }

  /** One physics step: the part of the show that begins now, the programs → motors, the power, the world, the clock. */
  function step() {
    if (clock.began) begin(clock.part);
    cast.forEach((p, i) => {
      if (clock.part === 'playing' && !p.carry) {
        const wrong = trouble(p);
        if (wrong) bringBack(i, wrong);
      }
      if (p.carry) carried(p);
      p.runner.step();
      if (p.power.step(p.bot.work)) p.regain();
    });
    w.step();
    for (const p of cast) {
      p.bot.remember();
      if (p.bot.isWild()) {
        report('RA-F02', 'theatre');
        p.runner.stop();
        p.bot.reset(p.home, p.mark.yaw);
        lost = true;
      }
    }
    if (clock.part === 'playing' && clock.steps % TOUCH.every === 0) {
      const point = meeting();
      if (point && clock.tick - touched > TOUCH.quiet) hooks.touch?.(point);
      if (point) touched = clock.tick;
    }
    const resting = cast.every(p => !p.runner.running && !p.carry && !p.leaning);
    const more = clock.part === 'playing' && resting && !lost && cast.some(p => p.acts[act + 1]);
    if (more) {                                                          // both are done: the next act begins together
      act++;
      for (const p of cast) p.runner.start(p.acts[act] ?? []);
    }
    clock.step(resting && !more);
  }

  return /** @satisfies {Sealed} */ ({
    clock,
    players: cast,
    /** The act playing now: 0 = the program itself, 1 = the first act after it … */
    get act() { return act; },
    step,
    /** The show from the start again (the robots go back to their marks on its first step). */
    restart() { clock.restart(); },
    /** True while nothing moves: the show is over and both robots are asleep. */
    get still() { return clock.part === 'over' && cast.every(p => p.bot.main.isSleeping()); },
  });
}
