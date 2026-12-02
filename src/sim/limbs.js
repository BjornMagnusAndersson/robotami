// @ts-check
/* ---------------------------------------------------------------
   A robot's arms and claws: where their joints are told to be.
   A servo jumps to the angle it is given, so to move smoothly the
   target angle walks there a little every physics step (reach).
   The drive buttons (src/scenes/testdrive.js) and the program blocks
   (src/logic/run.js) both move the arm and claw through here, so they
   move the same way and never disagree about where the arm is.
   One rule for every part: the arm buttons move every servo-type
   joint (servo, turntable, flipper) and the claw buttons every finger
   (claw, gripper). Each joint walks at its own speed (its link's
   `speed`: a flipper snaps, a turntable turns slowly) and stops at its
   own limits. Spinners need no button: they spin while they have
   power (src/sim/robot.js).
   --------------------------------------------------------------- */

/** The ranges in radians and the speeds in radians per second (of a joint of speed 1). */
export const ARM = { min: 0, max: 1.5, rate: 1.6 };       // the arm: straight up (0) to pointing forward (1.5)
export const CLAW = { min: -0.1, max: 0.6, rate: 2.2 };   // claw fingers: closed to open

/**
 * The arms and claws of a robot in physics. bot = the robot (src/sim/robot.js), built = what buildRobot made,
 * dt = seconds per physics step. Returns { joints, reach(limb, target), reset() }: joints.wheel, joints.arm and
 * joints.claw list the moving pieces as { key, n } (n = the part they belong to, for the power rule).
 */
export function createLimbs(bot, built, dt) {
  /**
   * The moving pieces of one kind of joint ('motor', 'servo', 'finger'): key, part n, how far one step moves it (its
   * link's speed times the limb's rate), the range it may go (the limb's range inside its own limits) and the angle it
   * is told to hold now (at).
   */
  const pieces = (kind, range = { min: -Infinity, max: Infinity, rate: 0 }) => built.bodies
    .filter(b => b.joint?.link.joint === kind)
    .map(({ key, joint: { n, link } }) => ({
      key, n, step: range.rate * (link.speed ?? 1) * dt, at: 0,
      lo: Math.max(range.min, link.limits?.[0] ?? -Infinity), hi: Math.min(range.max, link.limits?.[1] ?? Infinity),
    }));
  const joints = { wheel: pieces('motor'), arm: pieces('servo', ARM), claw: pieces('finger', CLAW) };

  return {
    joints,

    /**
     * Move every joint of a limb ('arm' or 'claw') one step towards a target angle (kept inside its range). Returns
     * true when they are all there already (nothing moved).
     */
    reach(limb, target) {
      let there = true;
      for (const j of joints[limb]) {
        const gap = Math.min(j.hi, Math.max(j.lo, target)) - j.at;
        if (gap === 0) continue;
        there = false;
        j.at += Math.abs(gap) <= j.step ? gap : Math.sign(gap) * j.step;
        bot.aim(j.key, j.at);
      }
      return there;
    },

    /** The robot was put back as built: arms up, claws as built. */
    reset() { for (const j of [...joints.arm, ...joints.claw]) j.at = 0; },
  };
}
