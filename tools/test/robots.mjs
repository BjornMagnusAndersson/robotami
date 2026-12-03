/* Robots made for the tests (saved-robot data, a fresh copy every call): builds that tip and their fixed twins, for the
   weight view's sums (balance.test.mjs), a robot's facts (facts.test.mjs) and the learning report (learn.test.mjs).
   The player's kind of builds that all work live in tools/builds.mjs. And powerDrive: a robot driven in physics. */
import '../../src/parts/index.js';
import { PARTS } from '../../src/parts/registry.js';
import { starterRobot } from '../../src/parts/starter.js';
import { buildRobot } from '../../src/parts/build.js';
import { createWorld, STEP } from '../../src/sim/world.js';
import { addRobot } from '../../src/sim/robot.js';
import { createPower } from '../../src/sim/power.js';
import { BUILDS } from '../builds.mjs';

/** `count` long arms in a row out from socket `socket` of part `from`, numbered from n, with part `end` on the last one. */
const arms = (from, socket, n, count, end) => [
  ...Array.from({ length: count }, (_, i) => ({ n: n + i, part: 'arm-long', on: i ? [n + i - 1, 'end'] : [from, socket], turn: 0 })),
  { n: n + count, part: end, on: [n + count - 1, 'end'], turn: 0 },
];
/** A robot from a list of parts, a wire from the battery numbered `source` to every part that uses power. */
const robot = (parts, source) => ({ id: 't', v: 1, name: '', parts, wires: parts.filter(p => !['none', 'source'].includes(PARTS.get(p.part).power)).map(p => ({ from: source, to: p.n })) });

const plateCar = () => BUILDS.plateCar().parts;            // plate, two wheels, a caster, the brain (5) and a battery (6)
const car3 = [{ n: 1, part: 'chassis-car3' }, { n: 2, part: 'brain', on: [1, 'top'], turn: 0 }, { n: 3, part: 'power-aa', on: [1, 'back'], turn: 0 }];

export const ROBOTS = {
  /** The plate car without its caster: two wheels only. It falls on its nose. */
  noCaster: () => robot(plateCar().filter(p => p.part !== 'mover-caster'), 6),
  /** The plate car with three long arms and a battery sticking out of the brain's left ear: heavy on one side. */
  lopsided: () => robot([...plateCar(), ...arms(5, 'left', 10, 3, 'power-aa')], 6),
  /** The same with the same weight out of the right ear too: balanced. */
  balanced: () => robot([...plateCar(), ...arms(5, 'left', 10, 3, 'power-aa'), ...arms(5, 'right', 20, 3, 'power-aa')], 6),
  /** The 3-wheeler with a servo on the brain's ear lifting two long arms with a battery on the end: fine with the arm up. */
  longReach: () => robot([...car3, { n: 4, part: 'servo-disk', on: [2, 'left'], turn: 3 }, ...arms(4, 'horn', 10, 2, 'power-aa')], 3),
  /** …and with three long arms. */
  longerReach: () => robot([...car3, { n: 4, part: 'servo-disk', on: [2, 'left'], turn: 3 }, ...arms(4, 'horn', 10, 3, 'power-aa')], 3),
  /** The starter robot with a long arm in place of its short one. */
  longArm: () => ({ ...starterRobot(), parts: starterRobot().parts.map(p => (p.part === 'arm-short' ? { ...p, part: 'arm-long' } : p)) }),
};

/**
 * Drive a robot full ahead in physics for `seconds`, with its power model, the way the hall does it
 * (src/scenes/testdrive.js); returns the power events' kinds, in order ('trip', 'empty' …).
 */
export async function powerDrive(data, seconds) {
  const w = await createWorld();
  w.addFloor(800, 800);
  const built = buildRobot(data, () => {}), bot = addRobot(w, built, { pos: [0, 0.05, 0] }), power = createPower(built.robot), kinds = [];
  bot.power(power.gains);
  for (let i = 0; i < seconds / STEP; i++) {
    bot.drive(1, 0);
    if (power.step(bot.work)) bot.power(power.gains);
    kinds.push(...power.events.map(e => e.kind));
    w.step();
    bot.remember();
  }
  return kinds;
}
