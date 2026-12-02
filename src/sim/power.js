// @ts-check
/* ---------------------------------------------------------------
   The power rule (M1, the smallest honest version of DESIGN.md
   "Power and wires"): a part that uses power (a motor, servo, claw …)
   works only when a wire from a power source reaches it. Parts that
   use no power (an arm, the brain – it talks to the parts without
   wires) always work. Strength (⚡), capacity (Afl) and energy (Orka)
   come in M2.
   --------------------------------------------------------------- */
import { PARTS } from '../parts/registry.js';

/** True when this part definition needs a power wire to work. */
export const needsPower = def => def.power !== 'none' && def.power !== 'source';

/**
 * The numbers (n) of the parts of a robot that need power and get it: a wire runs to them from a power source.
 * `wires` are the wires that are plugged in (the robot's own list unless some are unplugged).
 */
export function poweredParts(robot, wires = robot.wires) {
  const kind = new Map(robot.parts.map(p => [p.n, PARTS.get(p.part)]));
  return new Set(wires
    .filter(w => kind.get(w.from)?.power === 'source' && kind.get(w.to) && needsPower(kind.get(w.to)))
    .map(w => w.to));
}
