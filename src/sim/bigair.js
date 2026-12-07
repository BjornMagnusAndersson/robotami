// @ts-check
/* ---------------------------------------------------------------
   Big air: when the hall cheers "Vá! Vélmennið flýgur!" and slows time.
   It is a real flight, not a drop: every piece of the robot well over
   the ground for a moment AND carried a good way across since it left
   the ground. Rolling off the jump ramp's lip at a crawl drops it 1.5
   units by gravity alone – every piece is over the ground for a few
   steps, but it never went anywhere (B-081). Only a robot that really
   flew across some distance earns the cheer, on every world's gravity
   (on Earth the starter's motors can't throw it far off the ramp; on
   the Moon and Mars it flies).
   Pure and step-counted (no clock): the same flight counts the same.
   --------------------------------------------------------------- */
import { JUMP } from './jump.js';

export const AIR = {
  height: 0.5,        // every piece this high over the ground (units)…
  ticks: 8,           // …for this many steps in a row (an instant of air is not a flight)…
  reach: 1.2,         // …and it has come this far across from where it left the ground (units: over half a square)
};

/**
 * One robot's flights: see(clearance, x, z) after every physics step (clearance = how high the robot's lowest piece is
 * over the ground under it, bot.clearance(); x, z = where the robot is). It returns true on the step a flight becomes
 * big air – once per flight. high = how many steps in a row every piece has been over AIR.height (0 once one is
 * lower); reset() = on the ground, nothing counted.
 */
export function createAir() {
  const air = { high: 0, off: false, x: 0, z: 0, told: false };
  return {
    /** How many steps in a row every piece has been well over the ground. */
    get high() { return air.high; },
    /** Back on the ground, nothing counted. */
    reset() { Object.assign(air, { high: 0, off: false, told: false }); },
    /**
     * One physics step. Returns true on the step this flight counts as big air.
     * @param {number} clearance
     * @param {number} x
     * @param {number} z
     */
    see(clearance, x, z) {
      air.high = clearance > AIR.height ? air.high + 1 : 0;
      if (clearance <= JUMP.air) { air.off = false; air.told = false; return false; }   // on the ground (something of it touches it)
      if (!air.off) Object.assign(air, { off: true, x, z });                            // …and now it has just left it: from here it is measured
      if (air.told || air.high < AIR.ticks || Math.hypot(x - air.x, z - air.z) < AIR.reach) return false;
      air.told = true;
      return true;
    },
  };
}
