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
               keeps in step)
     bowing    whatever still runs stops; each robot tips its nose
               down (a nod: gravity and its wheels bring it back up)
               and plays the bow (lights amber, the arm down and up)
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

const NOD = 5.5;                         // how fast a robot tips its nose down to bow (radians per second, for one step)

/**
 * Put the cast on the stage. w = a physics world with the stage's fixed shapes in it, STEP = seconds per physics
 * step, players = [{ built (src/parts/build.js), blocks, beat }], marks = where each stands ({ pos, yaw, area }, as a
 * place's spawn), statics = the stage's fixed shapes (to find a clear spot), hooks = what the theatre does when a robot
 * acts (each gets the player's number i): lights(i, color) → true for a colour it knows, beep(i, note) → true for a note
 * it knows, say(i, line) → true for a line it knows, power(i, gains) its lights' power; report(code, detail) logs.
 * Returns { clock, players: [{ bot, built, runner }], step(), restart(), still }.
 * @param {{ w: any, STEP: number, players: { built: Built, blocks: Block[], beat: number }[], marks: { pos: number[], yaw: number, area: number }[],
 *   statics: any[], hooks: { lights(i: number, color: string): boolean, beep(i: number, note: string): boolean, say(i: number, line: string): boolean, power?(i: number, gains: any): void },
 *   report: (code: string, detail?: string) => void }} what
 */
export function createShowStage({ w, STEP, players, marks, statics, hooks, report }) {
  const clock = createShowClock();
  const cast = players.map(({ built, blocks, beat }, i) => {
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
      beep: note => hooks.beep(i, note),
      say: line => hooks.say(i, line),
      /** A pen block: there is no ink on the stage – the pen arm stays as it is and the program goes on. */
      pen: () => true,
    }, report);
    return { bot, built, limbs, power, runner, regain, home, blocks, beat, mark: marks[i] };
  });

  /** Every robot back on its mark, standing still, its arm up and its power full. */
  function homeAll() {
    for (const p of cast) {
      p.runner.stop();
      p.bot.reset(p.home, p.mark.yaw);
      p.limbs.reset();
      p.power.reset();
      p.regain();
    }
  }

  /** A part of the show begins: what the robots do at its start (see the top of this file). */
  function begin(part) {
    if (part === 'dark') homeAll();
    else if (part === 'playing') for (const p of cast) p.runner.start(p.blocks, p.beat);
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
    for (const p of cast) {
      p.runner.step();
      if (p.power.step(p.bot.work)) p.regain();
    }
    w.step();
    for (const p of cast) {
      p.bot.remember();
      if (p.bot.isWild()) {
        report('RA-F02', 'theatre');
        p.runner.stop();
        p.bot.reset(p.home, p.mark.yaw);
      }
    }
    clock.step(cast.every(p => !p.runner.running));
  }

  return /** @satisfies {Sealed} */ ({
    clock,
    players: cast,
    step,
    /** The show from the start again (the robots go back to their marks on its first step). */
    restart() { clock.restart(); },
    /** True while nothing moves: the show is over and both robots are asleep. */
    get still() { return clock.part === 'over' && cast.every(p => p.bot.main.isSleeping()); },
  });
}
