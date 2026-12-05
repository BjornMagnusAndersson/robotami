// @ts-check
/* ---------------------------------------------------------------
   The ring (Hringurinn, D-020): its size and shapes as numbers, the
   same for the picture (src/scenes/ring.js) and the physics
   (src/arena/bout.js) – usable without drawing anything (tests).
   A square platform raised above the arena floor. Its ropes are light
   (no physics): a robot pushed out goes through them, drops off the
   apron onto the soft mats below, and the ropes on that side flash.
   His robot starts in the blue corner (front left, seen from the
   camera), the other robot in the red corner across from it; each
   faces the middle.
   Units: 1 = 10 cm (PARTS.md); the arena floor is y = 0.
   --------------------------------------------------------------- */

export const HALF = 10;                   // the platform: 20 × 20 units (2 m square), x and z from −10 to 10
export const TOP = 2;                     // the platform's top (the canvas) is this high over the arena floor
export const ROPES = [2.4, 4.4, 6.4];     // the light ropes' heights over the canvas
export const POST = { inset: 0.6, h: 7.4 }; // the corner posts: this far in from the corner, this tall over the canvas
const FLOOR = 40;                         // the arena floor reaches this far out from the middle each way
const START = 6;                          // the corners' start spots, this far out along x and z

/** A fixed box for the physics world: { size: [w, h, d], pos: [x, y, z] } (src/sim/world.js addStatics). */
const box = (size, pos) => ({ size, pos });

/**
 * The ring's layout: its fixed shapes (the arena floor and the platform) and the two corners' start spots – floor
 * spots [x, y, z] on the canvas, each facing the middle (yaw, radians; a robot faces +z at yaw 0).
 */
export const RING = {
  statics: [
    box([2 * FLOOR, 1, 2 * FLOOR], [0, -0.5, 0]),
    box([2 * HALF, TOP, 2 * HALF], [0, TOP / 2, 0]),
  ],
  corners: [
    { pos: [-START, TOP, START], yaw: Math.atan2(START, -START) },     // blue: his robot
    { pos: [START, TOP, -START], yaw: Math.atan2(-START, START) },     // red: the other robot
  ],
};

/** How far the floor spot (x, z) is from the nearest edge of the platform (units; below 0 when outside it). */
export const edgeOf = (x, z) => HALF - Math.max(Math.abs(x), Math.abs(z));
