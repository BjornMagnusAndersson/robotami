/* Shared by the program tests (run.test.mjs, dance.test.mjs): the starter robot in headless physics with a block
   runner (src/logic/run.js) wired to it the way the test hall does it (src/scenes/testdrive.js), but with notes,
   lights and error codes written to lists instead of played, shown and logged. Toys can be put down too, and then the
   claw grabs them the way it does in the hall (src/sim/grab.js). */
import '../../src/parts/index.js';
import { starterRobot } from '../../src/parts/starter.js';
import { buildRobot } from '../../src/parts/build.js';
import { createWorld, STEP } from '../../src/sim/world.js';
import { addRobot } from '../../src/sim/robot.js';
import { createLimbs } from '../../src/sim/limbs.js';
import { createGrab } from '../../src/sim/grab.js';
import { createRunner } from '../../src/logic/run.js';
import { LAYOUT } from '../../src/scenes/hall.js';
import { NOTES } from '../../src/core/sound.js';
import { GEMS } from '../../src/gfx/paint.js';

/**
 * The starter robot (or robot `data`) with a runner, settled on its wheels. statics = a place's fixed shapes (default:
 * a big flat floor); pos, yaw = where it starts; wheels: false = the wheels get no power; pull = a robot that drifts:
 * whenever it drives forward or back it also turns this much to the left (a weaker right motor; negative: to the right);
 * toys = hall toys to put down ([{ kind, pos }]; then the claw grabs as in the hall); lines = the say block's ready
 * lines (it says only these).
 * Returns { w, bot, built, limbs, grab, toys, runner, beeps, lights, said, reports, tick(), pose(), run(blocks, beat), still(seconds) }.
 */
export async function starterRig({ data = starterRobot(), statics = null, pos = [0, 0.05, 0], yaw = 0, wheels = true, pull = 0, toys = [], lines = [] } = {}) {
  const w = await createWorld();
  if (statics) w.addStatics(statics); else w.addFloor(400, 400);
  const built = buildRobot(data, () => {});
  const bot = addRobot(w, built, { pos, yaw });
  const limbs = createLimbs(bot, built, STEP);
  const loose = toys.map(({ kind, pos: at }) => {
    const toy = { ...LAYOUT.toys.find(t => t.kind === kind), pos: at };
    return { toy, body: w.addLoose(toy) };
  });
  const grab = loose.length ? createGrab(w, bot, built, limbs, loose) : null;
  const beeps = [], lights = [], said = [], reports = [], at = { x: 0, z: 0 };
  let ticks = 0, began = 0;                              // physics steps so far, and the step the last program began on
  const runner = createRunner({
    /** The robot's main body. */
    get main() { return bot.main; },
    standing: bot.standing, reach: limbs.reach,
    /** Drive (firmly, as programs do), unless the test took the wheels' power away; a drifting robot turns a little as it goes. */
    drive: (f, t) => bot.drive(wheels ? f : 0, wheels ? Math.max(-1, Math.min(1, t + pull * Math.abs(f))) : 0, true),
    /** Note the colour and when (steps since the program began); false for an unknown colour. */
    lights: color => Object.hasOwn(GEMS, color) && lights.push({ color, tick: ticks - began }) > 0,
    /** Note the note and when; false for an unknown note. */
    beep: note => Object.hasOwn(NOTES, note) && beeps.push({ note, tick: ticks - began }) > 0,
    /** Note the line said and when; false for a line it doesn't know. */
    say: line => lines.includes(line) && said.push({ line, tick: ticks - began }) > 0,
  }, (code, detail) => reports.push(`${code} ${detail}`));

  /** One physics step of the world (and the grab, as the hall does it after every step). */
  function world() { w.step(); grab?.step(); ticks++; }

  /** One physics step with the program running. */
  function tick() { runner.step(); world(); }

  /**
   * Where the robot stands (x, z: the middle of its wheels), its heading in degrees, how upright it is (1 = upright),
   * its pitch in degrees (nose up > 0) and whether it went wild.
   */
  function pose() {
    bot.standing(at);
    const r = bot.main.rotation();
    return {
      x: at.x, z: at.z, y: bot.main.translation().y,
      heading: Math.atan2(2 * (r.x * r.z + r.w * r.y), 1 - 2 * (r.x * r.x + r.y * r.y)) * 180 / Math.PI,
      up: 1 - 2 * (r.x * r.x + r.z * r.z), pitch: Math.asin(Math.max(-1, Math.min(1, 2 * (r.y * r.z - r.w * r.x)))) * 180 / Math.PI,
      wild: bot.isWild(),
    };
  }

  /** Run `seconds` of physics without a program step (the robot comes to rest). */
  function still(seconds) { for (let i = 0; i < seconds / STEP; i++) world(); }

  /**
   * Run a program to its end (at most 60 s), then let the robot come to rest for `rest` seconds. each(pose) is
   * called after every step if given. Returns how many steps the program took.
   */
  function run(blocks, beat = 0, each = null, rest = 0.5) {
    began = ticks;
    runner.start(blocks, beat);
    while (runner.running && ticks - began < 3600) { tick(); each?.(pose()); }
    const steps = ticks - began;
    still(rest);
    return steps;
  }

  still(0.5);
  ticks = 0;
  return { w, bot, built, limbs, grab, toys: loose, runner, beeps, lights, said, reports, tick, pose, run, still };
}

/** The difference between two headings in degrees, the short way round (−180 … 180). */
export const turnBetween = (from, to) => ((to - from + 540) % 360) - 180;

/** How far apart two poses are on the floor, in units. */
export const apart = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
