/* ---------------------------------------------------------------
   A robot's arm and claw: where their joints are told to be.
   A servo jumps to the angle it is given, so to move smoothly the
   target angle walks there a little every physics step (reach).
   The drive buttons (src/scenes/testdrive.js) and the program blocks
   (src/logic/run.js) both move the arm and claw through here, so they
   move the same way and never disagree about where the arm is.
   --------------------------------------------------------------- */

/** The ranges in radians and the speeds in radians per second. */
export const ARM = { min: 0, max: 1.5, rate: 1.6 };       // the arm: straight up (0) to pointing forward (1.5)
export const CLAW = { min: -0.1, max: 0.6, rate: 2.2 };   // claw fingers: closed to open
const RANGE = { arm: ARM, claw: CLAW };

/**
 * The arm and claw of a robot in physics. bot = the robot (src/sim/robot.js), built = what buildRobot made,
 * dt = seconds per physics step. Returns { joints, reach(limb, target), reset() }: joints.wheel, joints.arm and
 * joints.claw list the moving pieces as { key, n } (n = the part they belong to, for the power rule).
 */
export function createLimbs(bot, built, dt) {
  /** The moving pieces of one kind of joint ('motor', 'servo', 'finger'). */
  const pieces = kind => built.bodies.filter(b => b.joint?.link.joint === kind).map(b => ({ key: b.key, n: b.joint.n }));
  const joints = { wheel: pieces('motor'), arm: pieces('servo'), claw: pieces('finger') };
  const at = { arm: 0, claw: 0 };                           // the angle each limb is told to hold now

  return {
    joints,

    /**
     * Move a limb ('arm' or 'claw') one step towards a target angle (kept inside the limb's range).
     * Returns true when it is already there (nothing moved).
     */
    reach(limb, target) {
      const range = RANGE[limb], step = range.rate * dt;
      const gap = Math.min(range.max, Math.max(range.min, target)) - at[limb];
      if (gap === 0) return true;
      at[limb] += Math.abs(gap) <= step ? gap : Math.sign(gap) * step;
      for (const j of joints[limb]) bot.aim(j.key, at[limb]);
      return false;
    },

    /** The robot was put back as built: arm up, claw as built. */
    reset() { at.arm = 0; at.claw = 0; },
  };
}
