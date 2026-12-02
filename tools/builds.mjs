/* Example robots built from the wheels and bodies and the arms and tools (saved-robot data, see src/parts/robot.js),
   the way the player might build them: used by the drive and tool tests (tools/test/wheels.test.mjs,
   tools/test/tools.test.mjs) and the contact sheet (`npm run parts -- builds`). A fresh copy every call. */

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
  /** A box on four Hjól with a spinner on its front: its bar spins up and down in front of the robot. */
  spinnerBot: () => ({
    id: 'spinner-bot', v: 1, name: '',
    ...kit([
      { n: 1, part: 'chassis-box', paint: { main: 'amethyst', metal: 'steel', stripe: { pattern: 'zigzag', color: 'citrine' } } },
      ...['left', 'right', 'left-front', 'right-front'].map((on, i) => ({ n: i + 2, part: 'mover-wheel', on: [1, on], turn: 0 })),
      { n: 6, part: 'spinner', on: [1, 'front'], turn: 0 },
    ], { brain: 'top', power: 'back', wired: [2, 3, 4, 5, 6] }),
  }),
  /** The ready 3-wheeler with a scoop on its front for pushing the ball about. */
  scoopCar: () => ({
    id: 'scoop-car', v: 1, name: '',
    ...kit([
      { n: 1, part: 'chassis-car3', paint: { main: 'citrine', metal: 'gunmetal', stripe: { pattern: 'checker', color: 'onyx' } } },
      { n: 2, part: 'scoop', on: [1, 'front'], turn: 0 },
    ], { brain: 'top', power: 'back', wired: [1] }),
  }),
};
