// @ts-check
/* ---------------------------------------------------------------
   Tæknistofan – the lab (D-106): where he programs his robot.
   LAYOUT is the part without pictures (tests and physics use it).
   --------------------------------------------------------------- */
import { SQUARE } from '../logic/run.js';

const GRID = 4;                                     // squares from the middle square to the edge: a 9 × 9 grid
const EDGE = (GRID + 0.5) * SQUARE;                 // the grid's edge (units from the middle)
const RIM = { h: 0.7, t: 0.6 };                     // the low glowing rim round the grid: height, thickness
const ROOM = { half: 24, height: 18 };              // the lab room round it

/** A static box for the physics world: { type: 'box', size: [w, h, d], pos: [x, y, z] }. */
const box = (size, pos) => ({ type: 'box', size, pos });

/** The lab's layout for the game, also usable without drawing anything (tests, physics). */
export const LAYOUT = {
  grid: GRID, edge: EDGE,
  // the floor, and the rim round the grid: a robot driving off the grid stops at it
  statics: [
    box([2 * ROOM.half, 1, 2 * ROOM.half], [0, -0.5, 0]),
    ...[-1, 1].flatMap(s => [
      box([2 * EDGE + 2 * RIM.t, RIM.h, RIM.t], [0, RIM.h / 2, s * (EDGE + RIM.t / 2)]),
      box([RIM.t, RIM.h, 2 * EDGE], [s * (EDGE + RIM.t / 2), RIM.h / 2, 0]),
    ]),
  ],
  // the start square: the middle of the second row from the camera (a row behind it for a long robot), looking away from
  // the camera (−Z), so his left is the robot's left; it stands on it with the middle of its wheels (standOn, src/sim/robot.js)
  spawn: { pos: [0, 0.05, (GRID - 1) * SQUARE], yaw: Math.PI, area: EDGE - 1 },
};
