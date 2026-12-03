// @ts-check
/* ---------------------------------------------------------------
   One small next goal for the build screen (B-043): asked with nothing
   chosen, Hannes suggests the next thing to build from what the robot
   lacks – one idea at a time, in this order:
     it tips (the weight view says)  → get its balance right (goalBalance)
     a part uses power, no source    → put a battery on (goalBattery)
     no arm yet                      → put an arm on (goalArm)
     no tool on an arm's end         → put a claw on its end (goalTool)
     a part that uses power, no wire → wire it in Víra (goalWire)
     otherwise                       → go and drive it (goalDrive)
   An arm is a part in the Armar tab that doesn't move by itself (the
   short and long arm: a servo or turntable moves it); a tool is a part
   in the Verkfæri tab. Plain data in, a key of T.hannesSays out.
   Also here: when Hannes says that a robot would tip (createTipWatch,
   D-076) – never while he is still adding parts (one wheel on a bare
   plate is a fine start), only after TIP_WAIT seconds in the build
   screen without a change, or when he presses Prófa; once while it
   keeps tipping. Seconds come in from the screen; no clock here.
   --------------------------------------------------------------- */
import { PARTS, tabOf } from '../parts/registry.js';
import { needsBattery, needsPower, poweredParts } from '../sim/power.js';
import { branchOf } from './edit.js';

export const TIP_WAIT = 20;              // seconds without a change before Hannes says the robot would tip

/** True for an arm: a part of the Armar tab with no motor of its own (a servo moves it). @param {PartDef} def */
export const isArm = def => tabOf(def) === 'arm' && def.power === 'none';

/**
 * The next small goal for a saved robot: a key of T.hannesSays (see the top of this file). tips = the weight view
 * says it tips over (balanceOf in balance.js). Parts this game doesn't know are left out.
 * @param {SavedRobot} robot
 * @param {boolean} [tips]
 * @returns {'goalBalance' | 'goalBattery' | 'goalArm' | 'goalTool' | 'goalWire' | 'goalDrive'}
 */
export function nextGoal(robot, tips = false) {
  if (tips) return 'goalBalance';
  const parts = robot.parts.map(p => ({ n: p.n, def: PARTS.get(p.part) })).filter(p => p.def);
  if (needsBattery(robot)) return 'goalBattery';
  const arms = parts.filter(p => isArm(p.def));
  if (!arms.length) return 'goalArm';
  const onArms = new Set(arms.flatMap(a => [...branchOf(robot, a.n)]));
  if (!parts.some(p => onArms.has(p.n) && tabOf(p.def) === 'tool')) return 'goalTool';
  const powered = poweredParts(robot);
  if (parts.some(p => needsPower(p.def) && !powered.has(p.n))) return 'goalWire';
  return 'goalDrive';
}

/**
 * When to say that the robot would tip (see the top of this file). Returns { weighed(tips), wait(dt, holding), test() }:
 * weighed: the robot was weighed again (a change, the build screen opened) – tips = it would tip now; the wait starts
 * again. wait: dt more seconds in the build screen (holding = a part is being dragged: not a pause, the wait starts
 * again). test: he pressed Prófa. wait and test return true when Hannes should say it now.
 */
export function createTipWatch() {
  let still = 0, tips = false, told = false;
  /** True (once while it keeps tipping) when the robot would tip. */
  const tell = () => {
    if (!tips || told) return false;
    return (told = true);
  };
  return {
    /** The robot was weighed again: whether it would tip now. @param {boolean} now */
    weighed(now) { still = 0; tips = now; if (!now) told = false; },
    /** dt more seconds in the build screen (holding: a part is being dragged). @param {number} dt @param {boolean} holding */
    wait(dt, holding) { still = holding ? 0 : still + dt; return still >= TIP_WAIT && tell(); },
    test: tell,
  };
}
