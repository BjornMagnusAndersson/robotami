// @ts-check
/* ---------------------------------------------------------------
   A robot's own lights: the glowing eyes, core ring and antenna tip of
   its brain (src/parts/brain.js names them) can change
   colour – the "lights" block of a program (src/logic/run.js) – and
   go dim when the robot's power sags (src/sim/power.js).
   Glow materials are shared by every robot (src/gfx/paint.js), so this
   robot gets its own copies; changing their colour afterwards is only
   a number for the GPU (nothing is compiled or made while playing).
   --------------------------------------------------------------- */
import { GEMS } from './paint.js';

/** The names of a robot's lights (src/parts/brain.js names them): they stay meshes of their own when it is built. */
export const LIGHTS = ['eyes', 'coreRing', 'antennaTip'];

/**
 * Give the robot in `group` (from buildRobot) its own lights. Returns { set(color), dim(share) }: color = a gem colour
 * key (GEMS in src/gfx/paint.js) or null for the colour it was built with; set() returns false for an unknown colour.
 * dim(share) makes them shine with that share (0–1) of their brightness.
 * A robot without a brain has no lights: set() still answers, nothing shows.
 */
export function createRobotLights(group) {
  const lamps = [];                                        // per glow material of this robot: { material, home colour, own brightness }
  const copies = new Map();                                // shared material → this robot's copy
  for (const name of LIGHTS) {
    group.getObjectByName(name)?.traverse(mesh => {
      if (!mesh.isMesh) return;
      if (!copies.has(mesh.material)) {
        const material = mesh.material.clone();
        copies.set(mesh.material, material);
        lamps.push({ material, home: material.emissive.getHex(), bright: material.emissiveIntensity });
      }
      mesh.material = copies.get(mesh.material);
    });
  }

  return {
    /** Change the lights' colour (see createRobotLights). */
    set(color) {
      if (color !== null && !Object.hasOwn(GEMS, color)) return false;
      for (const lamp of lamps) lamp.material.emissive.setHex(color === null ? lamp.home : GEMS[color]);
      return true;
    },
    /** The lights shine with this share (0–1) of their own brightness. */
    dim(share) { for (const lamp of lamps) lamp.material.emissiveIntensity = lamp.bright * share; },
  };
}
