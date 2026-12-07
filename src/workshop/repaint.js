// @ts-check
/* ---------------------------------------------------------------
   Repainting a robot's saved data (see src/parts/robot.js for the
   format). Plain data in, plain data out – no drawing here – so it
   can be unit-tested. The save keeps the robot exactly as it was,
   with only the paint of the chosen parts changed.
   --------------------------------------------------------------- */
import { otherSide } from './edit.js';
import { withId } from '../parts/personality.js';

/** True for a plain object. */
const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);

/**
 * The number of a part's twin on the robot's other side, or null: the same kind of part on the mirrored socket
 * of the same parent (a servo on 'left' and one on 'right'), or on the twin of its parent (the arms on two
 * shoulder servos). Paint goes on both.
 * @param {SavedRobot} robot
 * @param {number} n
 * @returns {number | null}
 */
export function twinOf(robot, n) {
  const parts = robot.parts.filter(p => isObj(p) && Array.isArray(p.on));
  /** The twin part of p, looking at most `depth` parents up (a damaged save could have a loop of parents). */
  const twin = (p, depth) => {
    if (!p || depth > parts.length) return null;
    const across = otherSide(p.on[1]);
    const parentTwin = twin(parts.find(q => q.n === p.on[0]), depth + 1);
    return parts.find(q => q !== p && q.part === p.part && (
      (across !== p.on[1] && q.on[0] === p.on[0] && q.on[1] === across)
      || (parentTwin && q.on[0] === parentTwin.n && (q.on[1] === p.on[1] || q.on[1] === across)))) ?? null;
  };
  return twin(parts.find(p => p.n === n), 0)?.n ?? null;
}

/**
 * The numbers of the parts a paint goes on: every part (n = null), or part n and its twin.
 * @param {SavedRobot} robot
 * @param {number | null} n
 * @returns {number[]}
 */
export function paintTargets(robot, n) {
  if (n === null) return robot.parts.filter(isObj).map(p => p.n);
  const twin = twinOf(robot, n);
  return twin === null ? [n] : [n, twin];
}

/**
 * A copy of the robot with a change of paint on the parts numbered in `ns`. change holds the slots to set:
 * { main }, { metal } or { stripe: { pattern, color } | null }. Everything else stays exactly as it was saved.
 * @param {SavedRobot} robot
 * @param {number[]} ns
 * @param {Paint} change
 * @returns {SavedRobot}
 */
export function withPaint(robot, ns, change) {
  /** The change as a fresh object for one part (so two parts never share one stripe object). */
  const fresh = () => ('stripe' in change ? { ...change, stripe: change.stripe && { ...change.stripe } } : change);
  return {
    ...robot,
    parts: robot.parts.map(p => (isObj(p) && ns.includes(p.n) ? { ...p, paint: { ...(isObj(p.paint) ? p.paint : {}), ...fresh() } } : p)),
  };
}

/**
 * Put a painted robot in the list of saved robots, as the one on the turntable (the first). The first time, the
 * list is empty and the robot is a copy of the ready starter robot: it gets its own id (made by freshId()) and keeps
 * the personality it had (withId).
 * @param {SavedRobot[]} robots
 * @param {SavedRobot} robot
 * @param {() => string} freshId
 */
export function keepRobot(robots, robot, freshId) {
  robots[0] = robots.length ? robot : withId(robot, freshId());
}
