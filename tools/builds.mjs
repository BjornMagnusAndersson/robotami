/* Example robots built from the wheels and bodies, the arms and tools and the gift parts (saved-robot data, see src/parts/robot.js),
   the way the player might build them: used by the drive and tool tests (tools/test/wheels.test.mjs,
   tools/test/tools.test.mjs) and the contact sheet (`npm run parts -- builds`). A fresh copy every call. */
import { READY } from '../src/parts/ready.js';
import { starterRobot, cartRobot } from '../src/parts/starter.js';
import { lend } from '../src/workshop/edit.js';

/** A brain on `on` and a battery box on `power` of part 1, the battery wired to every part numbered in `wired`. */
function kit(parts, { brain, power, wired }) {
  const n = parts.length + 1;
  return {
    parts: [...parts, { n, part: 'brain', on: [1, brain], turn: 0 }, { n: n + 1, part: 'power-aa', on: [1, power], turn: 0 }],
    wires: wired.map(to => ({ from: n + 1, to })),
  };
}

export const BUILDS = {
  /** A build plate on two Hjól (the drive axle) with a Kúluhjól under its front: the classic home-made car. */
  plateCar: () => ({
    id: 'plate-car', v: 1, name: '',
    ...kit([
      { n: 1, part: 'chassis-plate', paint: { main: 'turquoise', metal: 'steel', stripe: { pattern: 'twin', color: 'pearl' } } },
      { n: 2, part: 'mover-wheel', on: [1, 'left'], turn: 0 },
      { n: 3, part: 'mover-wheel', on: [1, 'right'], turn: 0 },
      { n: 4, part: 'mover-caster', on: [1, 'bottom-front'], turn: 0 },
    ], { brain: 'top-front', power: 'top-back', wired: [2, 3] }),
  }),
  /**
   * A cart (lesson 63's): a build plate on four Frjáls hjól with a brain on top – no motor, no battery, no wire. Pushed,
   * towed or let go on a slope it rolls.
   */
  freeCart: () => ({ ...cartRobot(), id: 'free-cart' }),
  /** The ready 4-wheeler with a brain and a battery box: the battery on its back, wired to the car. */
  car4: () => ({
    id: 'car4', v: 1, name: '',
    ...kit([{ n: 1, part: 'chassis-car4' }], { brain: 'top', power: 'back', wired: [1] }),
  }),
  /** A box on four Hjól (skid steering, like the ready 4-wheeler, built by hand). */
  boxCar: () => ({
    id: 'box-car', v: 1, name: '',
    ...kit([
      { n: 1, part: 'chassis-box' },
      ...['left', 'right', 'left-front', 'right-front'].map((on, i) => ({ n: i + 2, part: 'mover-wheel', on: [1, on], turn: 0 })),
    ], { brain: 'top', power: 'back', wired: [2, 3, 4, 5] }),
  }),
  /** A build plate on two Stórhjól with a Kúluhjól: the fast one (it leans a little: big wheels reach lower). */
  bigWheelCar: () => ({
    id: 'big-wheel-car', v: 1, name: '',
    ...kit([
      { n: 1, part: 'chassis-plate', paint: { main: 'ruby', metal: 'gunmetal', stripe: { pattern: 'racing', color: 'amber' } } },
      { n: 2, part: 'mover-wheel-big', on: [1, 'left'], turn: 0 },
      { n: 3, part: 'mover-wheel-big', on: [1, 'right'], turn: 0 },
      { n: 4, part: 'mover-caster', on: [1, 'bottom-front'], turn: 0 },
    ], { brain: 'top-front', power: 'top-back', wired: [2, 3] }),
  }),
  /**
   * A crane on the ready 4-wheeler: a turntable on its top carries the brain (it looks round), a servo on the brain's
   * ear lifts a long arm with a gripper on its end, and the battery box on the back feeds the car, turntable, servo
   * and gripper.
   */
  crane: () => ({
    id: 'crane', v: 1, name: '',
    parts: [
      { n: 1, part: 'chassis-car4', paint: { main: 'pearl', metal: 'gunmetal', stripe: { pattern: 'chevron', color: 'topaz' } } },
      { n: 2, part: 'turntable', on: [1, 'top'], turn: 0 },
      { n: 3, part: 'brain', on: [2, 'top'], turn: 0, paint: { main: 'topaz', metal: 'steel', stripe: null } },
      { n: 4, part: 'power-aa', on: [1, 'back'], turn: 0 },
      { n: 5, part: 'servo-disk', on: [3, 'left'], turn: 3 },
      { n: 6, part: 'arm-long', on: [5, 'horn'], turn: 0, paint: { main: 'topaz', metal: 'steel', stripe: null } },
      { n: 7, part: 'gripper', on: [6, 'end'], turn: 0 },
    ],
    wires: [1, 2, 5, 7].map(to => ({ from: 4, to })),
  }),
  /**
   * An arm's first step: the 3-wheeler with a brain on top, the battery on its back and a bare servo on the brain's
   * ear, wired – both its rings free (the middle of the disk twists what goes on it, the edge swings it).
   */
  bareServo: () => ({
    id: 'bare-servo', v: 1, name: '',
    parts: [
      { n: 1, part: 'chassis-car3', paint: { main: 'sapphire', metal: 'gunmetal', stripe: { pattern: 'racing', color: 'amber' } } },
      { n: 2, part: 'brain', on: [1, 'top'], turn: 0, paint: { main: 'sapphire', metal: 'steel', stripe: { pattern: 'racing', color: 'amber' } } },
      { n: 3, part: 'power-aa', on: [1, 'back'], turn: 0 },
      { n: 4, part: 'servo-disk', on: [2, 'left'], turn: 3 },
    ],
    wires: [1, 4].map(to => ({ from: 3, to })),
  }),
  /**
   * A wrist arm (a player's robot, B-036): the 3-wheeler with a brain on top and the battery on its back; a servo on
   * the brain's ear lifts a short arm, a second servo on the arm's end turns a claw on its disk. The battery feeds the
   * car, both servos and the claw: three cables climb the arm together.
   */
  wristArm: () => ({
    id: 'wrist-arm', v: 1, name: '',
    parts: [
      { n: 1, part: 'chassis-car3', paint: { main: 'onyx', metal: 'gunmetal', stripe: { pattern: 'racing', color: 'amber' } } },
      { n: 2, part: 'brain', on: [1, 'top'], turn: 0, paint: { main: 'onyx', metal: 'steel', stripe: { pattern: 'racing', color: 'amber' } } },
      { n: 3, part: 'power-aa', on: [1, 'back'], turn: 0 },
      { n: 4, part: 'servo-disk', on: [2, 'left'], turn: 3 },
      { n: 5, part: 'arm-short', on: [4, 'horn'], turn: 0, paint: { main: 'onyx', metal: 'steel', stripe: { pattern: 'racing', color: 'amber' } } },
      { n: 6, part: 'servo-disk', on: [5, 'end'], turn: 0 },
      { n: 7, part: 'claw', on: [6, 'disk'], turn: 0, paint: { main: 'onyx', metal: 'steel', stripe: { pattern: 'racing', color: 'amber' } } },
    ],
    wires: [1, 4, 6, 7].map(to => ({ from: 3, to })),
  }),
  /**
   * The robot the owner couldn't build on a 6-port brain (play test, 3 Dec): a box on four Hjól with a two-joint arm –
   * servo, short arm, servo, claw – on the brain's ear: 7 parts that use power, on a power pack (8 bolts: everything
   * at once). On one battery box (5) it drives, but sags while it drives, lifts and closes at once (power.test.mjs).
   */
  armBoxCar: () => ({
    id: 'arm-box-car', v: 1, name: '',
    parts: [
      { n: 1, part: 'chassis-box' },
      ...['left', 'right', 'left-front', 'right-front'].map((on, i) => ({ n: i + 2, part: 'mover-wheel', on: [1, on], turn: 0 })),
      { n: 6, part: 'brain', on: [1, 'top'], turn: 0 },
      { n: 7, part: 'power-pack', on: [1, 'back'], turn: 0 },
      { n: 8, part: 'servo-disk', on: [6, 'left'], turn: 3 },
      { n: 9, part: 'arm-short', on: [8, 'horn'], turn: 0 },
      { n: 10, part: 'servo-disk', on: [9, 'end'], turn: 0 },
      { n: 11, part: 'claw', on: [10, 'disk'], turn: 0 },
    ],
    wires: [2, 3, 4, 5, 8, 10, 11].map(to => ({ from: 7, to })),
  }),
  /**
   * A full brain (8 of Heili's 8 ports, all its port lights lit): the owner's robot above with its arm mirrored onto the
   * brain's other ear – two Hjól sides, four servos, two claws – the new arm on a battery box of its own on the front.
   */
  fullBrain: () => {
    const car = BUILDS.armBoxCar();
    return {
      ...car, id: 'full-brain',
      parts: [...car.parts,
        { n: 12, part: 'servo-disk', on: [6, 'right'], turn: 1 },
        { n: 13, part: 'arm-short', on: [12, 'horn'], turn: 0 },
        { n: 14, part: 'servo-disk', on: [13, 'end'], turn: 0 },
        { n: 15, part: 'claw', on: [14, 'disk'], turn: 0 },
        { n: 16, part: 'power-aa', on: [1, 'front'], turn: 0 },
      ],
      wires: [...car.wires, ...[12, 14, 15].map(to => ({ from: 16, to }))],
    };
  },
  /**
   * A crate lifter (B-042, the obvious build for a crate): the starter robot with the claw swapped for a gripper, turned a
   * quarter turn on the short arm's end so its jaws close left–right round a crate's sides (unturned they close in the
   * arm's swing plane). The battery feeds the car, the servo and the gripper.
   */
  crateArm: () => ({
    id: 'crate-arm', v: 1, name: '',
    parts: [
      { n: 1, part: 'chassis-car3', paint: { main: 'topaz', metal: 'gunmetal', stripe: null } },
      { n: 2, part: 'brain', on: [1, 'top'], turn: 0 },
      { n: 3, part: 'power-aa', on: [1, 'back'], turn: 0 },
      { n: 4, part: 'servo-disk', on: [2, 'left'], turn: 3 },
      { n: 5, part: 'arm-short', on: [4, 'horn'], turn: 0, paint: { main: 'topaz', metal: 'steel', stripe: null } },
      { n: 6, part: 'gripper', on: [5, 'end'], turn: 1 },
    ],
    wires: [1, 4, 6].map(to => ({ from: 3, to })),
  }),
  /**
   * A face gripper (a player's robot): the 3-wheeler with a brain on top, the battery on the brain's back, a turntable
   * on the brain's ear and a gripper on the car's front, right under the face: its cable must go round the head's
   * side, not over the eyes.
   */
  faceGripper: () => ({
    id: 'face-gripper', v: 1, name: '',
    parts: [
      { n: 1, part: 'chassis-car3', paint: { main: 'emerald', metal: 'gunmetal', stripe: null } },
      { n: 2, part: 'brain', on: [1, 'top'], turn: 0, paint: { main: 'emerald', metal: 'gunmetal', stripe: null } },
      { n: 3, part: 'power-aa', on: [2, 'back'], turn: 0, paint: { main: 'sapphire', metal: 'steel', stripe: null } },
      { n: 4, part: 'turntable', on: [2, 'left'], turn: 3, paint: { main: 'emerald', metal: 'gunmetal', stripe: null } },
      { n: 5, part: 'gripper', on: [1, 'front'], turn: 0, paint: { main: 'emerald', metal: 'gunmetal', stripe: null } },
    ],
    wires: [1, 5, 4].map(to => ({ from: 3, to })),
  }),
  /** The home-made plate car with a flipper on its front, standing up like a shield until it flips. */
  flipperCar: () => ({
    id: 'flipper-car', v: 1, name: '',
    ...kit([
      { n: 1, part: 'chassis-plate', paint: { main: 'onyx', metal: 'steel', stripe: { pattern: 'racing', color: 'ruby' } } },
      { n: 2, part: 'mover-wheel', on: [1, 'left'], turn: 0 },
      { n: 3, part: 'mover-wheel', on: [1, 'right'], turn: 0 },
      { n: 4, part: 'mover-caster', on: [1, 'bottom-front'], turn: 0 },
      { n: 5, part: 'flipper', on: [1, 'front'], turn: 0 },
    ], { brain: 'top-back', power: 'top-front', wired: [2, 3, 5] }),
  }),
  /**
   * The owner's fight build (8 Dec): the ready 4-wheeler with a flipper on its front, the servo arm on Heili's ear and a
   * Lóð on its back corner (weight at the back).
   */
  flipArm: () => ({
    id: 'flip-arm', v: 1, name: '',
    parts: [
      { n: 1, part: 'chassis-car4', paint: { main: 'emerald', metal: 'gunmetal', stripe: { pattern: 'racing', color: 'citrine' } } },
      { n: 2, part: 'brain', on: [1, 'top'], turn: 0 },
      { n: 3, part: 'power-aa', on: [1, 'back'], turn: 0 },
      { n: 4, part: 'flipper', on: [1, 'front'], turn: 0 },
      { n: 5, part: 'servo-disk', on: [2, 'left'], turn: 3 },
      { n: 6, part: 'arm-short', on: [5, 'horn'], turn: 0 },
      { n: 7, part: 'ballast', on: [1, 'top-back-right'], turn: 0 },
    ],
    wires: [1, 4, 5].map(to => ({ from: 3, to })),
  }),
  /** The owner's fight build with the starter robot's claw on the end of its arm. */
  flipClaw: () => {
    const robot = BUILDS.flipArm();
    return { ...robot, id: 'flip-claw', parts: [...robot.parts, { n: 8, part: 'claw', on: [6, 'end'], turn: 1 }], wires: [...robot.wires, { from: 3, to: 8 }] };
  },
  /** The owner's fight build with a second arm on Heili's other ear (two arms and a flipper). */
  flipArms: () => {
    const robot = BUILDS.flipArm();
    return { ...robot, id: 'flip-arms', parts: [...robot.parts, { n: 8, part: 'servo-disk', on: [2, 'right'], turn: 1 }, { n: 9, part: 'arm-short', on: [8, 'horn'], turn: 0 }], wires: [...robot.wires, { from: 3, to: 8 }] };
  },
  /** The ready 4-wheeler with an arm on each of Heili's ears and no flipper: two hammers. */
  twoArms: () => {
    const robot = BUILDS.flipArms();
    return { ...robot, id: 'two-arms', parts: robot.parts.filter(p => p.part !== 'flipper'), wires: robot.wires.filter(w => w.to !== 4) };
  },
  /** A box on four Hjól with a spinner on its front: its bar spins up and down in front of the robot. */
  spinnerBot: () => ({
    id: 'spinner-bot', v: 1, name: '',
    ...kit([
      { n: 1, part: 'chassis-box', paint: { main: 'amethyst', metal: 'steel', stripe: { pattern: 'zigzag', color: 'citrine' } } },
      ...['left', 'right', 'left-front', 'right-front'].map((on, i) => ({ n: i + 2, part: 'mover-wheel', on: [1, on], turn: 0 })),
      { n: 6, part: 'spinner', on: [1, 'front'], turn: 0 },
    ], { brain: 'top', power: 'back', wired: [2, 3, 4, 5, 6] }),
  }),
  /**
   * The monster upgrade (a gift part): the ready 3-wheeler with a Tröllahjól on each side. They sit on spacers outside
   * its front corners and reach lower than its own wheels, so it stands on four driven wheels, its nose caster in the air.
   * (The right one is the left one mirrored, as "Spegla" gives it: its cable gland faces back, into the slot between it
   * and the car's own wheel, and its cable climbs out of that slot.)
   */
  monsterCar: () => ({
    id: 'monster-car', v: 1, name: '',
    ...kit([
      { n: 1, part: 'chassis-car3', paint: { main: 'peridot', metal: 'gunmetal', stripe: { pattern: 'racing', color: 'onyx' } } },
      { n: 2, part: 'mover-wheel-monster', on: [1, 'left'], turn: 0, paint: { main: 'peridot', metal: 'gunmetal', stripe: null } },
      { n: 3, part: 'mover-wheel-monster', on: [1, 'right'], turn: 0, paint: { main: 'peridot', metal: 'gunmetal', stripe: null } },
    ], { brain: 'top', power: 'back', wired: [1, 2, 3] }),
  }),
  /** The home-made plate car with a Loftþota (a gift part) on its back, its nozzle pointing backwards: it pushes forward. */
  boosterCar: () => ({
    id: 'booster-car', v: 1, name: '',
    ...kit([
      { n: 1, part: 'chassis-plate', paint: { main: 'aquamarine', metal: 'steel', stripe: { pattern: 'chevron', color: 'pearl' } } },
      { n: 2, part: 'mover-wheel', on: [1, 'left'], turn: 0 },
      { n: 3, part: 'mover-wheel', on: [1, 'right'], turn: 0 },
      { n: 4, part: 'mover-caster', on: [1, 'bottom-front'], turn: 0 },
      { n: 5, part: 'booster', on: [1, 'back'], turn: 0 },
    ], { brain: 'top-front', power: 'top-back', wired: [2, 3, 5] }),
  }),
  /**
   * The strong arm (a gift part): the starter robot with a Kraftservó in its Servó's place, on a Hleðslupakki in its
   * battery box's place – the Kraftservó wants ⚡2.
   */
  strongArm: () => ({
    id: 'strong-arm', v: 1, name: '',
    parts: [
      { n: 1, part: 'chassis-car3', paint: { main: 'garnet', metal: 'gunmetal', stripe: { pattern: 'checker', color: 'pearl' } } },
      { n: 2, part: 'brain', on: [1, 'top'], turn: 0, paint: { main: 'garnet', metal: 'steel', stripe: null } },
      { n: 3, part: 'power-pack', on: [1, 'back'], turn: 0 },
      { n: 4, part: 'servo-strong', on: [2, 'left'], turn: 3 },
      { n: 5, part: 'arm-short', on: [4, 'horn'], turn: 0, paint: { main: 'pearl', metal: 'steel', stripe: null } },
      { n: 6, part: 'claw', on: [5, 'end'], turn: 0, paint: { main: 'pearl', metal: 'steel', stripe: null } },
    ],
    wires: [1, 4, 6].map(to => ({ from: 3, to })),
  }),
  /** A party car (two gift parts): a box on four Hjól with a Ljósaborði across its front and a Sápukúlublásari on its back corner. */
  partyCar: () => ({
    id: 'party-car', v: 1, name: '',
    ...kit([
      { n: 1, part: 'chassis-box', paint: { main: 'rose-quartz', metal: 'steel', stripe: { pattern: 'twin', color: 'pearl' } } },
      ...['left', 'right', 'left-front', 'right-front'].map((on, i) => ({ n: i + 2, part: 'mover-wheel', on: [1, on], turn: 0 })),
      { n: 6, part: 'light-bar', on: [1, 'front'], turn: 0, paint: { main: 'rose-quartz', metal: 'steel', stripe: null } },
      { n: 7, part: 'bubbles', on: [1, 'top-back-left'], turn: 0 },
    ], { brain: 'top', power: 'back', wired: [2, 3, 4, 5, 6, 7] }),
  }),
  /**
   * A show car (the look parts): the starter robot dressed up – an Augnaskjár on the brain's top, a Ljós and a Flauta on
   * the car's front corners, a Loftnet and a Fáni on its back corners. The battery box feeds the car, the servo, the
   * claw, the lamp and the eye screen: with everything held at once that is all it can give, and nothing sags.
   */
  showCar: () => ({
    id: 'show-car', v: 1, name: '',
    parts: [
      { n: 1, part: 'chassis-car3', paint: { main: 'amethyst', metal: 'gunmetal', stripe: { pattern: 'racing', color: 'citrine' } } },
      { n: 2, part: 'brain', on: [1, 'top'], turn: 0, paint: { main: 'amethyst', metal: 'steel', stripe: { pattern: 'racing', color: 'citrine' } } },
      { n: 3, part: 'power-aa', on: [1, 'back'], turn: 0 },
      { n: 4, part: 'servo-disk', on: [2, 'left'], turn: 3 },
      { n: 5, part: 'arm-short', on: [4, 'horn'], turn: 0, paint: { main: 'amethyst', metal: 'steel', stripe: null } },
      { n: 6, part: 'claw', on: [5, 'end'], turn: 0, paint: { main: 'amethyst', metal: 'steel', stripe: null } },
      { n: 7, part: 'eye-screen', on: [2, 'top'], turn: 0, paint: { main: 'amethyst', metal: 'steel', stripe: null } },
      { n: 8, part: 'light', on: [1, 'top-front-left'], turn: 0 },
      { n: 9, part: 'horn', on: [1, 'top-front-right'], turn: 0 },
      { n: 10, part: 'antenna', on: [1, 'top-back-left'], turn: 0 },
      { n: 11, part: 'flag', on: [1, 'top-back-right'], turn: 0, paint: { main: 'amethyst', metal: 'steel', stripe: { pattern: 'racing', color: 'citrine' } } },
    ],
    wires: [1, 4, 6, 7, 8].map(to => ({ from: 3, to })),
  }),
  /**
   * A tentacle arm (a gift part): the starter robot with a Kolkrabbaarmur in its short arm's place, its claw on the
   * tentacle's tip – the segments sag under the claw and wobble as the servo swings them.
   */
  tentacleClaw: () => ({
    id: 'tentacle-claw', v: 1, name: '',
    parts: [
      { n: 1, part: 'chassis-car3', paint: { main: 'emerald', metal: 'gunmetal', stripe: null } },
      { n: 2, part: 'brain', on: [1, 'top'], turn: 0, paint: { main: 'emerald', metal: 'steel', stripe: null } },
      { n: 3, part: 'power-aa', on: [1, 'back'], turn: 0 },
      { n: 4, part: 'servo-disk', on: [2, 'left'], turn: 3 },
      { n: 5, part: 'arm-tentacle', on: [4, 'horn'], turn: 1 },
      { n: 6, part: 'claw', on: [5, 'end'], turn: 1, paint: { main: 'emerald', metal: 'steel', stripe: null } },
    ],
    wires: [1, 4, 6].map(to => ({ from: 3, to })),
  }),
  /** The starter robot with a mower on its front, wired to its battery box: the robot the garden lends him (lend()). */
  /** The gift day's robot (20 Dec): the starter robot with Ofurheili (a gift part) in Heili's place, in the crate's rose gold. */
  superBrain: () => {
    const robot = starterRobot();
    return { ...robot, id: 'super-brain', parts: robot.parts.map(p => (p.part === 'brain' ? { ...p, part: 'brain-super', paint: { main: 'amethyst', metal: 'rose-gold', stripe: null } } : p)) };
  },
  mowerCar: () => ({ ...lend(starterRobot(), 'mower'), id: 'mower-car' }),
  /** The starter robot with a wheel on its head (weird is allowed), wired: in the ring its swig of oil is poured onto the wheel. */
  wheelHead: () => {
    const robot = starterRobot();
    return { ...robot, id: 'wheel-head', parts: [...robot.parts, { n: 7, part: 'mover-wheel', on: [2, 'top'], turn: 0 }], wires: [...robot.wires, { from: 3, to: 7 }] };
  },
  /** The starter robot made steady: a Lóð low on each side of the car, below its centre of weight. */
  steadyCar: () => {
    const robot = starterRobot();
    return { ...robot, id: 'steady-car', parts: [...robot.parts, { n: 7, part: 'ballast', on: [1, 'left'], turn: 0 }, { n: 8, part: 'ballast', on: [1, 'right'], turn: 0 }] };
  },
  /** The starter robot with the armour wedge on its front: its lip skims the floor. */
  armourCar: () => {
    const robot = starterRobot();
    return { ...robot, id: 'armour-car', parts: [...robot.parts, { n: 7, part: 'armour-wedge', on: [1, 'front'], turn: 0 }] };
  },
  /** The starter robot as a show wrestler: a Skikkja on Heili's back (it drapes over the battery box) and a Glímugríma on its face. */
  wrestler: () => {
    const robot = starterRobot();
    return { ...robot, id: 'wrestler', parts: [...robot.parts, { n: 7, part: 'cape', on: [2, 'back'], turn: 0 }, { n: 8, part: 'mask-hood', on: [2, 'front'], turn: 0 }] };
  },
  /** The ready 4-wheeler in disguise: a Herðaslá on Heili's back and an Augngríma on its face, in the car's own colours. */
  maskedCar: () => {
    const car = BUILDS.car4(), paint = { main: 'onyx', metal: 'steel', stripe: { pattern: 'twin', color: 'ruby' } };
    return { ...car, id: 'masked-car', parts: [...car.parts, { n: 10, part: 'cape-short', on: [2, 'back'], turn: 0, paint }, { n: 11, part: 'mask-band', on: [2, 'front'], turn: 0, paint }] };
  },
  /** A racer: the plate car with a Skyggni on Heili's face and a Skikkja on the plate's back (it trails right behind). */
  racer: () => {
    const car = BUILDS.plateCar();
    return { ...car, id: 'racer', parts: [...car.parts, { n: 10, part: 'mask-visor', on: [5, 'front'], turn: 0 }, { n: 11, part: 'cape', on: [1, 'back'], turn: 0, paint: { main: 'sapphire', metal: 'steel', stripe: { pattern: 'racing', color: 'pearl' } } }] };
  },
  /** The starter robot with a Kastari on its head (chapter 6's throwing arm): it throws over its own nose. */
  throwerCar: () => withThrowers('thrower-car', [[2, 'top', 0]]),
  /** Two Kastarar, one on each side of the car (on spacers, clear of its wheels): one press, two balls. */
  twinThrower: () => withThrowers('twin-thrower', [[1, 'left', 0], [1, 'right', 0]]),
  /** A Kastari turned round on the head: it throws backwards, over the battery box (weird is allowed). */
  backThrower: () => withThrowers('back-thrower', [[2, 'top', 2]]),
  /** The special robot of 24 December (src/parts/ready.js): tentacles, shoulder spikes, square feet, riveted plates. */
  octopus: () => READY.octopus(),
  /** The ready 3-wheeler with a scoop on its front for pushing the ball about. */
  scoopCar: () => ({
    id: 'scoop-car', v: 1, name: '',
    ...kit([
      { n: 1, part: 'chassis-car3', paint: { main: 'citrine', metal: 'gunmetal', stripe: { pattern: 'checker', color: 'onyx' } } },
      { n: 2, part: 'scoop', on: [1, 'front'], turn: 0 },
    ], { brain: 'top', power: 'back', wired: [1] }),
  }),
  /**
   * The crane fork on the starter's arm (chapter 5's reward): the claw swapped for the Lyftigaffall, turned a quarter as
   * the claw is, so its hinge lies across the robot and it hangs level. It takes no power: the claw's wire goes.
   */
  forkArm: () => forkOn(starterRobot(), 'fork-arm', [5, 'end'], 1),
  /** The starter robot with a Pennaarmur (chapter 4's pen arm) on the car's front, wired to the battery box: it draws where it drives. */
  penCar: () => withPen('pen-car', [1, 'front'], 0),
  /** The starter robot with a Pennaarmur on the car's left side, turned a quarter so its pen hangs down. */
  sidePen: () => withPen('side-pen', [1, 'left'], 1),
  /** The drawing cart (chapter 4's) as he might build it: Heili on its front, the battery box on its back and a Pennaarmur in its pen well, both wired. */
  drawCart: () => ({
    id: 'draw-cart', v: 1, name: '',
    parts: [
      { n: 1, part: 'chassis-draw' }, { n: 2, part: 'brain', on: [1, 'top'], turn: 0 },
      { n: 3, part: 'power-aa', on: [1, 'back'], turn: 0 }, { n: 4, part: 'pen-arm', on: [1, 'pen'], turn: 0 },
    ],
    wires: [{ from: 3, to: 1 }, { from: 3, to: 4 }],
  }),
};

/**
 * The starter robot with a Pennaarmur on socket `on` ([part n, socket id]) turned `turn`, wired to the battery box, as robot `id`.
 * @param {string} id
 * @param {[number, string]} on
 * @param {number} turn
 */
export function withPen(id, on, turn) {
  const robot = starterRobot(), n = robot.parts.length + 1;
  return { ...robot, id, parts: [...robot.parts, { n, part: 'pen-arm', on, turn }], wires: [...robot.wires, { from: 3, to: n }] };
}

/**
 * Robot `robot` (saved data) with a Lyftigaffall on socket `on` ([part n, socket id]) turned `turn`, as robot `id`: one on
 * the arm's end takes the claw's place (and the claw's wire goes with it); anywhere else it is one part more.
 */
export function forkOn(robot, id, on, turn) {
  const claw = robot.parts.find(p => p.part === 'claw' && p.on[0] === on[0] && p.on[1] === on[1]);
  const n = claw?.n ?? Math.max(...robot.parts.map(p => p.n)) + 1, fork = { n, part: 'lifter-fork', on, turn };
  return {
    ...robot, id,
    parts: claw ? robot.parts.map(p => (p === claw ? fork : p)) : [...robot.parts, fork],
    wires: robot.wires.filter(w => w.to !== claw?.n),
  };
}

/**
 * The ready 3-wheeler with a brain, two Stórhjól on its sides and two Hjól on its top front corners too (2 + 1 + 1 +
 * 1 + 1 bolts), with `sources` (part ids) on its back and front, wired by `wires` ([source 0 or 1, part n]).
 */
const sixBolts = (id, sources, wires) => ({
  id, v: 1, name: '',
  parts: [
    { n: 1, part: 'chassis-car3' }, { n: 2, part: 'brain', on: [1, 'top'], turn: 0 },
    { n: 3, part: 'mover-wheel-big', on: [1, 'left'], turn: 0 }, { n: 4, part: 'mover-wheel-big', on: [1, 'right'], turn: 0 },
    ...sources.map((part, i) => ({ n: 5 + i, part, on: [1, ['back', 'front'][i]], turn: 0 })),
    { n: 7, part: 'mover-wheel', on: [1, 'top-front-left'], turn: 0 }, { n: 8, part: 'mover-wheel', on: [1, 'top-front-right'], turn: 0 },
  ],
  wires: wires.map(([source, to]) => ({ from: 5 + source, to })),
});

/**
 * The starter robot with Kastarar (throwing arms) on it: spots = [[part n it goes on, socket, turn]], each wired to the
 * battery box.
 * @param {string} id
 * @param {[number, string, number][]} spots
 */
function withThrowers(id, spots) {
  const robot = starterRobot(), n = robot.parts.length;
  return {
    ...robot, id,
    parts: [...robot.parts, ...spots.map(([on, socket, turn], i) => ({ n: n + 1 + i, part: 'thrower', on: [on, socket], turn }))],
    wires: [...robot.wires, ...spots.map((_, i) => ({ from: 3, to: n + 1 + i }))],
  };
}

/** The starter robot's shape with another power source in the battery box's place. */
const starterOn = (id, source) => ({
  id, v: 1, name: '',
  parts: [
    { n: 1, part: 'chassis-car3' }, { n: 2, part: 'brain', on: [1, 'top'], turn: 0 }, { n: 3, part: source, on: [1, 'back'], turn: 0 },
    { n: 4, part: 'servo-disk', on: [2, 'left'], turn: 3 }, { n: 5, part: 'arm-short', on: [4, 'horn'], turn: 0 }, { n: 6, part: 'claw', on: [5, 'end'], turn: 0 },
  ],
  wires: [1, 4, 6].map(to => ({ from: 3, to })),
});

/**
 * Robots that show what power does (src/sim/power.js), for tools/test/power.test.mjs, the smoke test and pictures
 * (`npm run shot -- --hall --robot=hungryCar`). They are not in BUILDS: those all work comfortably on their own source (a battery box, or the strong arm's pack).
 */
export const POWER_BUILDS = {
  /** Too many motors on one battery box (6 bolts of its 5): everything sags. */
  hungryCar: () => sixBolts('hungry-car', ['power-aa'], [[0, 1], [0, 3], [0, 4], [0, 7], [0, 8]]),
  /** The same with two more Hjól on its top back corners (8 bolts: far too many): the battery box's fuse rests, again and again. */
  fuseCar: () => {
    const car = sixBolts('fuse-car', ['power-aa'], [[0, 1], [0, 3], [0, 4], [0, 7], [0, 8], [0, 9], [0, 10]]);
    return { ...car, parts: [...car.parts, { n: 9, part: 'mover-wheel', on: [1, 'top-back-left'], turn: 0 }, { n: 10, part: 'mover-wheel', on: [1, 'top-back-right'], turn: 0 }] };
  },
  /** The same on a power pack (8): fine. */
  packCar: () => sixBolts('pack-car', ['power-pack'], [[0, 1], [0, 3], [0, 4], [0, 7], [0, 8]]),
  /** The same with the wheels on a battery box of their own: fine. */
  twoBoxCar: () => sixBolts('two-box-car', ['power-aa', 'power-aa'], [[0, 1], [1, 3], [1, 4], [1, 7], [1, 8]]),
  /** The starter robot on a lightning pack: far too strong for its parts – turbo, then sparks. */
  lightningCar: () => starterOn('lightning-car', 'power-lightning'),
  /** The starter robot on a solar cell: a slow crawler that never runs out in the light. */
  solarCar: () => starterOn('solar-car', 'power-solar'),
  /** The flipper car (BUILDS) on a burst block. */
  burstFlipper: () => {
    const car = BUILDS.flipperCar();
    return { ...car, id: 'burst-flipper', parts: car.parts.map(p => (p.part === 'power-aa' ? { ...p, part: 'power-burst' } : p)) };
  },
};

const LOOP = [{ b: 'forward', squares: 1 }, { b: 'turn', dir: 'right', amount: 'quarter' }, { b: 'forward', squares: 1 },
  { b: 'turn', dir: 'right', amount: 'quarter' }, { b: 'say', line: 'yay' }];
/**
 * A lab row of n blocks as a child might lay it out (src/logic/program.js): forward, a right turn, forward, a right turn,
 * a cheer, again and again – the robot goes round a square near its start and stays on the grid however long it is.
 */
/** The square with a loop (chapter 4's first program): Aftur 4 × [⬆ 2, ↻] – 2 squares a side. */
export const squareRow = () => [{ b: 'repeat', times: 4, body: [{ b: 'forward', squares: 2 }, { b: 'turn', dir: 'right', amount: 'quarter' }] }];

/** A row that drives off the front of the theatre's stage: ⬆ 5, ⬆ 5 (the theatre's guard brings the robot back to its mark, D-151). */
export const dashRow = () => [{ b: 'forward', squares: 5 }, { b: 'forward', squares: 5 }];

export const sampleRow = n => Array.from({ length: n }, (_, i) => ({ ...LOOP[i % LOOP.length] }));

const F = squares => ({ b: 'forward', squares }), L = { b: 'turn', dir: 'left', amount: 'quarter' };
const R = { b: 'turn', dir: 'right', amount: 'quarter' }, SAY = line => ({ b: 'say', line }), WAIT = s => ({ b: 'wait', beats: 2 * s });
/**
 * Programs as a child might put them on his shelf (Forritin mín, src/ui/shelf.js), each a different path: a square, a
 * zigzag, a dash with a wait, a spiral, a spin on the spot, an L with waits, one that runs into the rim, a snake – and a
 * dance with waits between the moves.
 */
export const SAMPLE_PROGRAMS = [
  [F(2), R, F(2), R, F(2), R, F(2), R, SAY('yay')],
  [F(1), L, F(1), R, F(1), L, F(1), R, F(1)],
  [F(5), WAIT(2), SAY('wow')],
  [F(1), R, F(2), R, F(3), R, F(4)],
  [R, R, R, R, SAY('haha')],
  [F(3), WAIT(1), L, F(3), WAIT(2), SAY('hi')],
  [F(5), F(5)],
  [F(2), L, F(1), L, F(2), R, F(1), R, F(2)],
  [SAY('hi'), F(1), WAIT(1), R, R, WAIT(1), F(1), SAY('yay'), L, L, WAIT(2), SAY('beep')],
];

/** A shelf of n programs (SAMPLE_PROGRAMS in turn), as the save keeps it (src/logic/program.js). */
export const sampleShelf = n => Array.from({ length: n }, (_, i) => ({ blocks: SAMPLE_PROGRAMS[i % SAMPLE_PROGRAMS.length].map(b => ({ ...b })) }));
