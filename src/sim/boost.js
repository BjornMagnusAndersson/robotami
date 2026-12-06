// @ts-check
/* ---------------------------------------------------------------
   Air-jet boosters (the part "Loftþota"): a puff of squeezed air out
   of the nozzle pushes the robot the other way – Newton's third law,
   with air only.
   While the boost button is held, every booster with power pushes
   its own body at its nozzle, against the way the air leaves – as hard
   as its power lets it (src/sim/power.js: weaker while its source
   sags, not at all while the fuse rests), and it tells the robot that
   it is working (bot.busy), which is what the power model asks for: on the
   back of a car that is a burst of speed, under a light robot a hop,
   on its side a shove sideways (weird is allowed: physics decides).
   The push fades as the robot gets as fast as the air (BOOST.top), so
   no robot is shot out of the hall. While a jet blows, the wheels roll
   freely (the robot's coast, src/sim/robot.js).
   The tank: the air lasts BOOST.ticks physics steps; it fills up again
   only while the button is let go, so a boost is a short push, again
   and again – never an endless one. All boosters of a robot share the
   tank and the button.
   Everything counts physics steps: the same presses give the same
   drive. The puffs of air that show it are only a picture
   (src/gfx/gadgets.js).
   --------------------------------------------------------------- */
import { Quaternion, Vector3 } from 'three/webgpu';
import { nozzleOn } from '../parts/build.js';

/**
 * push: how hard one jet pushes (units of force: a mass of 6, the starter robot, speeds up by 70 units/s each second);
 * top: the speed of the air – the push fades to nothing as the robot nears it (units/s); ticks: how many physics steps
 * a full tank lasts; refill: how many steps of rest fill one step's worth of air.
 */
export const BOOST = { push: 420, top: 32, ticks: 40, refill: 2 };

/**
 * The boosters of a built robot as nozzles: { n, key, node, at, dir, firing } (see nozzleOn; firing = it blew in the last
 * step). The picture of the air (src/gfx/gadgets.js) reads the same list.
 * @param {Built} built
 */
export const jetsOf = built => built.parts.filter(p => p.def.jet).map(p => ({ ...nozzleOn(built, p, p.def.jet), firing: false }));

/**
 * The boosters of a robot in physics. bot = the robot (src/sim/robot.js), built = what buildRobot made, dt = seconds
 * per physics step, jets = its nozzles (jetsOf(built), the default; the test hall hands in the list its picture already
 * reads, so a new physics world keeps the same one). Returns { jets, level, step(held), reset() }.
 * @param {any} bot
 * @param {Built} built
 * @param {number} dt
 * @param {ReturnType<typeof jetsOf>} [jets]
 */
export function createBoosters(bot, built, dt, jets = jetsOf(built)) {
  for (const jet of jets) jet.firing = false;            // (a list handed in may still show the last world's blowing)
  const full = BOOST.ticks * BOOST.refill;
  let tank = full;                                       // the air left: a step of blowing takes BOOST.refill, a step of rest gives 1
  const turn = new Quaternion(), way = new Vector3(), arm = new Vector3();
  const impulse = { x: 0, y: 0, z: 0 }, where = { x: 0, y: 0, z: 0 };

  return {
    jets,

    /** How full the tank is, from 0 (empty) to 1. */
    get level() { return tank / full; },

    /**
     * One physics step (call it before the world steps): held = the boost button is held. Every booster with power
     * pushes while there is air in the tank, as hard as its power lets it (the robot's gain for it).
     * Returns true when at least one blew.
     * @param {boolean} held
     */
    step(held) {
      const air = held && tank >= BOOST.refill;
      let blew = false;
      for (const jet of jets) {
        const gain = air ? bot.gain(jet.n) : 0;
        jet.firing = gain > 0;
        bot.busy(jet.n, jet.firing ? 1 : 0);
        if (!jet.firing) continue;
        blew = true;
        const body = bot.body(jet.key), r = body.rotation(), p = body.translation(), v = body.linvel();
        turn.set(r.x, r.y, r.z, r.w);
        way.copy(jet.dir).applyQuaternion(turn).negate();            // the push: against the way the air leaves
        arm.copy(jet.at).applyQuaternion(turn);
        const push = BOOST.push * gain * dt * Math.max(0, 1 - (v.x * way.x + v.y * way.y + v.z * way.z) / BOOST.top);
        impulse.x = way.x * push; impulse.y = way.y * push; impulse.z = way.z * push;
        where.x = p.x + arm.x; where.y = p.y + arm.y; where.z = p.z + arm.z;
        body.applyImpulseAtPoint(impulse, where, true);
      }
      if (blew) tank -= BOOST.refill; else if (!held && tank < full) tank++;
      bot.coast(blew);
      return blew;
    },

    /** The robot was put back as built: a full tank, nothing blowing. */
    reset() {
      tank = full;
      for (const jet of jets) { jet.firing = false; bot.busy(jet.n, 0); }
    },
  };
}
