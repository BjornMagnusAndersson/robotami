// @ts-check
/* ---------------------------------------------------------------
   A robot's facts: what the learning report (src/core/learn.js) needs
   to know about a robot to tell whether a change fixed a problem – all
   pure sums on the built robot, no physics run:
     - its balance (src/workshop/balance.js): the worst verdict as its
       servos turn, how high its weight sits and how big the shape it
       stands on is
     - its power at full use (demandOf in src/sim/power.js): per source
       what all its parts ask and what it can give; which parts have
       no wire; which get a source two ⚡ too strong
     - its arms: per servo, where it sits, whether it lifts anything,
       how hard its load is to hold (mass × reach from the axis,
       src/sim/limbs.js) and how strong it is (its link's strength)
     - its parts (ids), plugs (a side of wheels on one plug counts
       once: src/parts/drive.js), and Hannes's next goal (goal.js)
   Facts are plain data (numbers, ids and lists), so they can be
   compared, kept in an episode and tested in Node.
   --------------------------------------------------------------- */
import { balanceOf } from './balance.js';
import { nextGoal } from './goal.js';
import { demandOf } from '../sim/power.js';
import { upAndDown } from '../sim/limbs.js';
import { plugsOf } from '../parts/drive.js';

/** The area of a support shape (its corners [x, z] in order round it): 0 for a spot or a line. @param {number[][]} hull */
export function areaOf(hull) {
  let twice = 0;
  hull.forEach(([x, z], i) => { const [x2, z2] = hull[(i + 1) % hull.length]; twice += x * z2 - x2 * z; });
  return hull.length > 2 ? Math.abs(twice) / 2 : 0;
}

/**
 * The facts of a built robot (see the top of this file): { verdict (the worst as its servos turn: green, amber, red),
 * height (of its weight over the floor, as built), area (of the shape it stands on), mass, sources: [{ n, part, level,
 * cap, energy, need }], users: [n] (parts that use power), unpowered: [n] (of those, the ones with no wire), hot: [n]
 * (on a source two ⚡ too strong), arms: [{ n (the servo), at (where it sits: 'parent n:socket', '' for the base), lifts,
 * load, strength }], ids (its part ids, sorted), wires (how many plugs: a side's wheels share one), gears (how many parts have a gear), shape (its parts, where they sit and its wires as one
 * text, paint left out: the same text = the same robot), goal (Hannes's next goal) }.
 * balance: the built robot's balanceOf, when it has been worked out already.
 * @param {Built} built
 * @param {ReturnType<typeof balanceOf>} [balance]
 */
export function robotFacts(built, balance = balanceOf(built)) {
  const robot = built.robot, power = demandOf(robot), verdict = balance.worst.verdict;
  return {
    verdict,
    height: balance.com.y - balance.floor,
    area: areaOf(balance.support),
    mass: balance.mass,
    sources: power.sources,
    users: power.users.map(u => u.n),
    unpowered: power.users.filter(u => u.state === 'off').map(u => u.n),
    hot: power.users.filter(u => u.state === 'hot').map(u => u.n),
    arms: built.bodies.filter(b => b.joint?.link.joint === 'servo').map(b => {
      const { lifts, load } = upAndDown(built, b), on = robot.parts.find(p => p.n === b.joint.n)?.on;
      return { n: b.joint.n, at: on ? on.join(':') : '', lifts, load, strength: b.joint.link.strength ?? 1 };
    }),
    ids: robot.parts.map(p => p.part).sort(),
    wires: plugsOf(robot).length,
    gears: robot.parts.filter(p => p.gear).length,
    shape: JSON.stringify([robot.parts.map(p => [p.n, p.part, p.on, p.turn]), robot.wires]),
    goal: nextGoal(robot, verdict === 'red'),
  };
}
