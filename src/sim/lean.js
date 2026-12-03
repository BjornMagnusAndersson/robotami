// @ts-check
/* ---------------------------------------------------------------
   Leaning far over: a robot that lifts its wheels off the ground and
   leans past LEAN.up without falling is about to tip – a load held far
   out on an arm, or a tall robot braking, backing or turning hard.
   The test hall (src/scenes/testdrive.js) counts the physics steps it
   leans in a row (lean); when the count reaches LEAN.ticks Hannes says
   "Hann hallar!" and, a moment later, why (leanWhy):
     the wheels were driven just now → too fast for how high it is
     it stood still, with an arm that lifts → the weight is far out
     it stood still, no such arm → heavy on one side
   Not leaning: lying on its side (the hall says how to stand it up),
   flying through the air (a jump, the Geysir), and leaning while an
   arm lifts (src/sim/limbs.js strain watches that: "too heavy").
   How far it leans is measured against the ground it touches (robot.js
   tilt: none in the air), so driving up or down a ramp is not leaning.
   Pure: steps and numbers in; no clock, no randomness.
   --------------------------------------------------------------- */

/**
 * up: leaning over means standing less upright than this (the cosine of 25°: the starter robot stands on a slope of
 * about 18° before it tips, so past 25° a wheel is well off the ground); lying: less upright than this is lying on its
 * side, not leaning (the same as the hall's "it tipped"); ticks: leaning this many steps in a row (½ s) is worth a
 * word – a robot bumping over something, or rocking over the top of the jump ramp, leans for less; moved: the wheels
 * driven within this many steps (1 s) means it leaned because it was going fast.
 */
export const LEAN = { up: Math.cos(25 * Math.PI / 180), lying: 0.35, ticks: 30, moved: 60 };

/**
 * One physics step of watching the robot lean (see the top of this file): count = the steps it has leaned over in a
 * row so far; tilt = how upright it stands on the ground it touches (1 = upright, 0 = on its side; null: in the air);
 * lifting = an arm is being told to lift. Returns the new count – Hannes speaks when it reaches LEAN.ticks.
 * @param {number} count
 * @param {{ tilt: number | null, lifting: boolean }} now
 */
export function lean(count, { tilt, lifting }) {
  return tilt !== null && !lifting && tilt < LEAN.up && tilt >= LEAN.lying ? count + 1 : 0;
}

/**
 * Why the robot leans over (a key of T.hannesSays, for after "Hann hallar!"): moved = its wheels were driven within
 * the last LEAN.moved steps; arm = it has an arm that lifts something.
 * @param {{ moved: boolean, arm: boolean }} how
 */
export const leanWhy = ({ moved, arm }) => (moved ? 'leanFast' : arm ? 'leanFar' : 'tipsRest');
