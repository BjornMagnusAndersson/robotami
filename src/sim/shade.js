// @ts-check
/* ---------------------------------------------------------------
   The shade (Skugginn, lesson 66 – the solar cell): a patch of the
   hall's floor under a dark sail where no light falls (LAYOUT.shade
   in src/scenes/hall.js). Everywhere else the hall is lit.
   - lightAt: how much light falls on a robot standing at (x, z):
     1 in the open, 0 under the sail. The test drive gives it to the
     power model every physics step (src/sim/power.js step: a solar
     cell fills only in the light, and – storing almost nothing – its
     parts crawl as soon as it is in the shade).
   - createCrossing: watches a robot drive through the shade from one
     side to the other, and whether its parts kept going in there (no
     part ran tired, src/sim/power.js) or crawled.
   Pure: numbers in, numbers out – no clock, nothing drawn.
   --------------------------------------------------------------- */

/**
 * How much light falls on a robot at (x, z) in the hall with the shade `shade` out ({ x: [from, to], z: [from, to] }):
 * 0 under the sail, 1 anywhere else.
 * @param {{ x: number[], z: number[] }} shade
 * @param {number} x
 * @param {number} z
 */
export const lightAt = (shade, x, z) => (x > shade.x[0] && x < shade.x[1] && z > shade.z[0] && z < shade.z[1] ? 0 : 1);

/**
 * A watch for a drive through the shade `shade`: see(x, z, tired) once a physics step (where the robot's middle is,
 * and whether a part of it that works now runs tired) – returns 'in' on the step it goes under the sail, 'through' on
 * the step it comes out on the far side (the side away from where it went in), else ''. `crawled`: a part ran tired
 * while it was in there (a solar cell alone); reset(): nothing seen yet.
 * @param {{ x: number[], z: number[] }} shade
 */
export function createCrossing(shade) {
  let from = 0, inside = false, crawled = false;   // from: the side it went in from (−1: the low x side, 1: the high one; 0: not yet in)
  return {
    /** True when a part ran tired under the sail on this drive through. */
    get crawled() { return crawled; },
    /** Nothing seen yet. */
    reset() { from = 0; inside = false; crawled = false; },
    /**
     * One physics step: where the robot's middle is and whether a working part of it runs tired now.
     * @param {number} x
     * @param {number} z
     * @param {boolean} tired
     */
    see(x, z, tired) {
      const under = !lightAt(shade, x, z), side = x <= shade.x[0] ? -1 : x >= shade.x[1] ? 1 : 0;
      if (under) {
        const went = !inside;
        if (went) { inside = true; crawled = false; }
        crawled ||= tired;
        return went ? 'in' : '';
      }
      if (!inside) { from = side || from; return ''; }
      inside = false;
      return side && side === -from ? 'through' : '';   // (out the way it came in, or out of a side: no crossing)
    },
  };
}
