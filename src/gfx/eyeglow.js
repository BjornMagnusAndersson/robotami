// @ts-check
/* ---------------------------------------------------------------
   A robot's own lights: the glowing eyes, core ring and antenna tip of
   its brain (src/parts/brain.js names them) and the lights of the look
   parts (src/parts/look.js: a light bar's lamps, a lamp, an antenna's
   tip, an eye screen's face). In the test hall they can change colour –
   the "lights" block of a program (src/logic/run.js). The lights of a
   part that uses power shine as well as that part gets power
   (src/sim/power.js): dimmer when it sags, dark with no wire or while
   its source rests. The lights of a part that needs no wire (the
   brain, an antenna) go dim when the robot's power as a whole sags,
   and almost dark on a robot with no battery at all – in the hall and
   on the workshop's pad alike (D-104: a hint he sees without reading).
   Glow materials are shared by every robot (src/gfx/paint.js), so this
   robot gets its own copies, one for each part's lights; changing
   their colour or brightness afterwards is only a number for the GPU
   (nothing is compiled or made while playing).
   --------------------------------------------------------------- */
import { Color } from 'three/webgpu';
import { GEMS } from './paint.js';
import { needsPower } from '../sim/power.js';

/** The names of a robot's lights (its parts name them): they stay meshes of their own when it is built. */
export const LIGHTS = ['eyes', 'coreRing', 'antennaTip', 'lightBar', 'lamp', 'eyeScreen'];
const DARK = 0.03;                                         // how much of its glow a lamp without power keeps (a faint ember)
export const DIM = { sag: 0.45, out: 0.12 };               // the brain's lights: this bright while the power sags or is tired / while no source gives any

/**
 * Give a built robot (from buildRobot) its own lights. Returns { set(color), power(gains), dim(share), warm(color, k), out(), dispose() }:
 * color = a gem colour key (GEMS in src/gfx/paint.js) or null for the colour it was built with; set() returns false for
 * an unknown colour. A robot without lights still answers, nothing shows.
 * @param {Built} built
 */
export function createRobotLights(built) {
  const lamps = [];                                        // per glow material and part: { shared, material, home, strength, n, wired }
  const towards = new Color();                             // (the colour warm() blends towards)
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
     * How well each part works on its power now (a Map of part number → gain, src/sim/power.js; null: all fully): the
     * lights of a part that uses power glow as much (never more than fully), and are dark when it gets none.
     * @param {Map<number, number> | null} gains
     */
    power(gains) {
      for (const lamp of lamps) if (lamp.wired) lamp.material.emissiveIntensity = lamp.strength * Math.max(DARK, Math.min(1, gains ? gains.get(lamp.n) ?? 0 : 1));
    },
    /** The lights of the parts that need no wire (the brain's) shine with this share (0–1) of their own brightness. */
    dim(share) { for (const lamp of lamps) if (!lamp.wired) lamp.material.emissiveIntensity = lamp.strength * share; },
    /**
     * Its lights glow towards gem colour `color` and brighter by `k` (0: its own lights … 1: all that colour and 2.5 times as
     * bright) – the gold glow of a swig of oil in the ring's corner (src/scenes/swig.js).
     * @param {string} color
     * @param {number} k
     */
    warm(color, k) {
      for (const lamp of lamps) {
        lamp.material.emissive.setHex(lamp.home).lerp(towards.setHex(GEMS[color]), k);
        lamp.material.emissiveIntensity = lamp.strength * (1 + 1.5 * k);
      }
    },
    /** No power source on the robot (the workshop's pad, where no power model runs): every light almost dark. */
    out() { for (const lamp of lamps) lamp.material.emissiveIntensity = lamp.strength * (lamp.wired ? DARK : DIM.out); },
    /** The robot is gone: free its own copies of the glow materials. */
    dispose() { for (const lamp of lamps) lamp.material.dispose(); },
  };
}
