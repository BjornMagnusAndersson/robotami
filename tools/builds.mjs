/* Example robots built from the wheels and bodies (saved-robot data, see src/parts/robot.js), the way the player
   might build them: used by the drive tests (tools/test/wheels.test.mjs) and the contact sheet
   (`npm run parts -- builds`). A fresh copy every call. */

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
};
