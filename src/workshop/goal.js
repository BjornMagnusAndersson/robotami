// @ts-check
/* ---------------------------------------------------------------
   One small next goal for the build screen (B-043): asked with nothing
   chosen, Hannes suggests the next thing to build from what the robot
   lacks – one idea at a time, in this order:
     it tips (the weight view says)  → get its balance right (goalBalance)
     no arm yet                      → put an arm on (goalArm)
     no tool on an arm's end         → put a claw on its end (goalTool)
     a part that uses power, no wire → wire it in Víra (goalWire)
     otherwise                       → go and drive it (goalDrive)
   An arm is a part in the Armar tab that doesn't move by itself (the
   short and long arm: a servo or turntable moves it); a tool is a part
   in the Verkfæri tab. Plain data in, a key of T.hannesSays out.
   --------------------------------------------------------------- */
import { PARTS, tabOf } from '../parts/registry.js';
import { needsPower, poweredParts } from '../sim/power.js';
import { branchOf } from './edit.js';

/** True for an arm: a part of the Armar tab without moving pieces of its own. @param {PartDef} def */
export const isArm = def => tabOf(def) === 'arm' && !Object.keys(def.links).length;

/**
 * The next small goal for a saved robot: a key of T.hannesSays (see the top of this file). tips = the weight view
 * says it tips over (balanceOf in balance.js). Parts this game doesn't know are left out.
 * @param {SavedRobot} robot
 * @param {boolean} [tips]
 * @returns {'goalBalance' | 'goalArm' | 'goalTool' | 'goalWire' | 'goalDrive'}
 */
export function nextGoal(robot, tips = false) {
  if (tips) return 'goalBalance';
  const parts = robot.parts.map(p => ({ n: p.n, def: PARTS.get(p.part) })).filter(p => p.def);
  const arms = parts.filter(p => isArm(p.def));
  if (!arms.length) return 'goalArm';
  const onArms = new Set(arms.flatMap(a => [...branchOf(robot, a.n)]));
  if (!parts.some(p => onArms.has(p.n) && tabOf(p.def) === 'tool')) return 'goalTool';
  const powered = poweredParts(robot);
  if (parts.some(p => needsPower(p.def) && !powered.has(p.n))) return 'goalWire';
  return 'goalDrive';
}
