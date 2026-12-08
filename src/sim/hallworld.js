// @ts-check
/* ---------------------------------------------------------------
   The physics side of a test-hall visit, made in one place.

   Everything the hall puts into Rapier – the hall's fixed shapes, his
   robot with its arm, claw, boosters and pens, the toys, the throwing
   corner – is made by buildHall(). The hall makes it when he comes in
   and again on every "start again" (src/scenes/testdrive.js), each
   time in a brand-new physics world.
   Why a new world and not "put everything back": Rapier keeps hidden
   history in a world that has run (where its bodies sit in its lists,
   what it remembers of each contact). A robot and toys put back into
   such a world play out slightly differently the first time or two –
   the same bowling program knocked 9, then 8, then 10 pins (B-070).
   A new world has no history, so the same program plays out exactly
   the same on every start (a unit test runs it three times).
   --------------------------------------------------------------- */
import { addRobot } from './robot.js';
import { addHill } from './roll.js';
import { createLimbs } from './limbs.js';
import { createBoosters } from './boost.js';
import { addToys, createPlayground } from './toys.js';
import { createGrab } from './grab.js';
import { createThrowers, createRange } from './throw.js';
import { createPens } from './pen.js';
import { createFeats } from './feats.js';
import { hallFor } from './arrange.js';

/**
 * Make a new physics world with the hall and his robot in it, and everything that watches or works the robot there.
 * physics = the physics module (src/sim/world.js; Rapier has started), hall = the hall's layout (LAYOUT of
 * src/scenes/hall.js, or the built hall), built = his robot as built (its drawn pieces stay: only the physics is new),
 * at = where it stands { pos, yaw, pitch? }, jets = the nozzles of its boosters (jetsOf in src/sim/boost.js: the list
 * its picture reads), report(code, detail) = the error log, planet = the world's gravity (a key of PLANETS), prizes =
 * the kinds of prize toy that are in the hall, staged = the places of the toys a lesson set out (see toys.tidy),
 * drawing = the pens are told to draw (they are, in a new visit), share = the bins a sharing lesson fills (their balls stay in
 * them; the balls that miss come home to its heap by the robot, hall.sharing.heap), props = his own hall's props (Brautasmiðja,
 * src/sim/arrange.js: the ones he moved, turned or took away; null = the hall as built – always in a lesson). The toys
 * stand in their places, every ball is in its cup and every pen is up (and goes down by itself when told to draw).
 * Returns { w, bot, hill, limbs, boosters, toys, playground, grab, throwers, range, throws, pens, feats }; the caller
 * frees the world (w.dispose()) when it makes the next one.
 * @param {{ physics: any, hall: any, built: Built, at: { pos: number[], yaw: number, pitch?: number }, jets: any[],
 *   report: (code: string, detail: string) => void, planet?: string, prizes?: string[], staged?: { i: number, pos: number[], yaw: number }[], drawing?: boolean, share?: number[],
 *   props?: import('./arrange.js').Prop[] | null }} options
 */
export function buildHall({ physics, hall, built, at, jets, report, planet = 'earth', prizes = [], staged = [], drawing = true, share = [], props = null }) {
  const { STEP, PLANETS } = physics;
  const w = physics.makeWorld();
  const course = hallFor(hall, props);                 // his own hall's fixed shapes and toys (the hall's own without props)
  w.addStatics(course.statics);
  w.setGravity(PLANETS[planet]);
  const bot = addRobot(w, built, at);
  const hill = addHill(bot, hall.roll);                // the hill's marks: set on one, let go, the sand (src/sim/roll.js)
  const limbs = createLimbs(bot, built, STEP);         // the arm and claw, and which joints belong to which part (for power)
  const boosters = createBoosters(bot, built, STEP, jets);   // its air jets (for the boost button)
  const toys = addToys(w, course.toys, hall.goal, report);
  toys.prizes(prizes);
  toys.tidy(staged);
  const playground = createPlayground(hall.playground, toys.list.find(e => e.toy.hinge));   // the seesaw and the ice
  const grab = createGrab(w, bot, built, limbs, toys.list);   // what each tool (a claw, a gripper) can reach and holds
  // throwing: the robot's throwing arms (it starts with a ball in every cup) and the throwing corner's targets
  const throwers = createThrowers(w, bot, built, toys.list, grab.holds), range = createRange(course.throwing,toys.list, grab.holds, throwers.byCup, share.length ? { keep: share, home: hall.sharing.heap } : undefined);
  throwers.fill();
  const throws = { released: 0, landed: range.landed, hits: range.hits, bins: range.inBins };   // what the throwing did on a step (a lesson's look reads it)
  const pens = createPens(w, bot, built, STEP);        // drawing: the pen arms go down at once, each drawing its own line
  pens.down(drawing);
  const feats = createFeats({ bot, built, toys: toys.list, grab, layout: hall, step: STEP });   // what the hall sees him do (the odometer too)
  return { w, bot, hill, limbs, boosters, toys, playground, grab, throwers, range, throws, pens, feats };
}
