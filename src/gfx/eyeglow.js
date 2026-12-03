// @ts-check
/* ---------------------------------------------------------------
   A robot's own lights: the glowing eyes, core ring and antenna tip of
   its brain (src/parts/brain.js names them) and the lights of the look
   parts (src/parts/look.js: a light bar's lamps, a lamp, an antenna's
   tip, an eye screen's face). In the test hall they can change colour –
   the "lights" block of a program (src/logic/run.js) – and the lamps
   of a part that uses power are dark while no wire feeds it.
   Glow materials are shared by every robot (src/gfx/paint.js), so this
   robot gets its own copies, one for each part's lights; changing
   their colour or brightness afterwards is only a number for the GPU
   (nothing is compiled or made while playing).
   --------------------------------------------------------------- */
import { GEMS } from './paint.js';
import { needsPower } from '../sim/power.js';

/** The names of a robot's lights (its parts name them): they stay meshes of their own when it is built. */
export const LIGHTS = ['eyes', 'coreRing', 'antennaTip', 'lightBar', 'lamp', 'eyeScreen'];
const DARK = 0.03;                                         // how much of its glow a lamp without power keeps (a faint ember)

/**
 * Give a built robot (from buildRobot) its own lights. Returns { set(color), power(powered), dispose() }: color = a gem
 * colour key (GEMS in src/gfx/paint.js) or null for the colour it was built with; set() returns false for an unknown
 * colour. A robot without lights still answers, nothing shows.
 * @param {Built} built
 */
export function createRobotLights(built) {
  const lamps = [];                                        // per glow material and part: { shared, material, home, strength, n, wired }
  for (const mesh of built.lights) {
    let part = mesh;
    while (!part.userData.n) part = part.parent;           // the part (or moving piece of one) the light belongs to
    const n = part.userData.n;
    let lamp = lamps.find(l => l.shared === mesh.material && l.n === n);
    if (!lamp) {
      const material = mesh.material.clone();
      lamp = { shared: mesh.material, material, home: material.emissive.getHex(), strength: material.emissiveIntensity, n,
        wired: needsPower(built.parts.find(p => p.n === n).def) };
      lamps.push(lamp);
    }
    mesh.material = lamp.material;
  }

  return {
    /** Change the lights' colour (see createRobotLights). */
    set(color) {
      if (color !== null && !Object.hasOwn(GEMS, color)) return false;
      for (const lamp of lamps) lamp.material.emissive.setHex(color === null ? lamp.home : GEMS[color]);
      return true;
    },
    /**
     * Which parts get power now (a Set of part numbers, or null for all): the lights of a part that uses power glow
     * only while it gets some.
     * @param {Set<number> | null} powered
     */
    power(powered) {
      for (const lamp of lamps) lamp.material.emissiveIntensity = lamp.strength * (!lamp.wired || !powered || powered.has(lamp.n) ? 1 : DARK);
    },
    /** The robot is gone: free its own copies of the glow materials. */
    dispose() { for (const lamp of lamps) lamp.material.dispose(); },
  };
}
