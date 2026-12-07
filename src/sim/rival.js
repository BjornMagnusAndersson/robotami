// @ts-check
/* ---------------------------------------------------------------
   Hannes's second car in a race (chapter 8, Stórt hjól, lítið hjól):
   a ready robot (src/learn/stage.js EXAMPLES) standing in the next
   lane, started with his: the moment his wheels are told to turn (an
   arrow held) Hannes's car drives full ahead, as a held arrow does it
   (the real wheels, the real power model), and brakes once it is a
   little way past the finish line. Pure physics in the same world as his robot: the hall
   (src/scenes/testdrive.js) draws it, and the Node tests play it
   (tools/test/lessonrig.mjs). The lesson reads where its front is
   (the look's `rival`, src/learn/look.js).
   --------------------------------------------------------------- */
import { addRobot } from './robot.js';
import { createPower } from './power.js';
import { frontOf, frontOn } from './measure.js';

const SIDE = 5.6;                        // the lanes are this far apart (units): a car's width and a bit
const PAST = 3;                          // Hannes's car brakes this far (units) past the finish line

/**
 * Where Hannes's car starts: the robot's own start `start` ({ pos, yaw }), one lane to its left (its left as it faces).
 * @param {{ pos: number[], yaw: number }} start
 * @returns {{ pos: number[], yaw: number }}
 */
export const rivalSpot = ({ pos, yaw }) => ({ pos: [pos[0] + SIDE * Math.cos(yaw), pos[1], pos[2] - SIDE * Math.sin(yaw)], yaw });

/**
 * Put Hannes's car (a built robot) into world `w` on its start `start` ({ pos, yaw }) for a race to the finish line at
 * floor z `line` (the course runs along z: its way is the way it faces). Returns { bot, at, step(look), reset() }: step()
 * gives the orders for one physics step – full ahead once his robot's wheels have been told to turn (`look.going`), brakes past the line;
 * at = where its front is now ({ x, z }, filled by step and reset); reset() puts it back on its start.
 * @param {any} w
 * @param {Built} built
 * @param {{ pos: number[], yaw: number }} start
 * @param {number} line
 */
export function addRival(w, built, start, line) {
  const bot = addRobot(w, built, start), power = createPower(built.robot), { ahead } = frontOf(built);
  const way = Math.cos(start.yaw), at = { x: 0, z: 0 };   // (1: along +z, −1: along −z)
  bot.power(power.gains);
  let go = false;                        // the race has begun: his wheels have been told to turn
  return {
    bot, at,
    /** One step's orders for Hannes's car; `look` is what the lesson sees of his robot now. @param {HallLook} look */
    step(look) {
      go ||= look.going;
      frontOn(bot.main, ahead, at);
      bot.drive(go && (line - at.z) * way > -PAST ? 1 : 0, 0, false);
      if (power.step(bot.work)) bot.power(power.gains);
    },
    /** Back on its start, waiting for the next race. */
    reset() {
      bot.reset(start.pos, start.yaw);
      power.reset();
      bot.power(power.gains);
      go = false;
      frontOn(bot.main, ahead, at);
    },
  };
}
