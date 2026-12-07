// @ts-check
/* ---------------------------------------------------------------
   The ready robot the player starts with: the shiny 3-wheeler with a
   brain on top, a battery box on the back and one arm – a servo on
   the brain's left ear, a short arm on the servo's horn and a claw on
   the end, turned a quarter so its fingers close left–right across a
   standing pin (his first grab works). Three wires carry power from
   the battery: to the wheels, to the servo, and to the claw (every part
   that uses power needs its own wire; the brain is wireless).
   It is plain saved-robot data (see src/parts/robot.js).
   --------------------------------------------------------------- */

const AMBER_STRIPE = { pattern: 'racing', color: 'amber' };

/**
 * The saved-robot data of the starter robot (a fresh copy every time).
 * @returns {SavedRobot}
 */
export const starterRobot = () => ({
  id: 'starter', v: 1, name: '', personality: 'cheerful',      // (Kátur: the first robot he meets is a happy one)
  parts: [
    { n: 1, part: 'chassis-car3', paint: { main: 'emerald', metal: 'gunmetal', stripe: AMBER_STRIPE } },
    { n: 2, part: 'brain', on: [1, 'top'], turn: 0, paint: { main: 'emerald', metal: 'steel', stripe: AMBER_STRIPE } },
    { n: 3, part: 'power-aa', on: [1, 'back'], turn: 0, paint: { main: 'sapphire', metal: 'steel', stripe: null } },
    { n: 4, part: 'servo-disk', on: [2, 'left'], turn: 3, paint: { main: 'onyx', metal: 'steel', stripe: null } },
    { n: 5, part: 'arm-short', on: [4, 'horn'], turn: 0, paint: { main: 'emerald', metal: 'steel', stripe: AMBER_STRIPE } },
    { n: 6, part: 'claw', on: [5, 'end'], turn: 1, paint: { main: 'emerald', metal: 'steel', stripe: null } },
  ],
  wires: [{ from: 3, to: 1 }, { from: 3, to: 4 }, { from: 3, to: 6 }],
});

/**
 * A cart (lesson 63's, the hill's marks): a build plate on four Frjáls hjól with a brain on top – no motor, no battery, no
 * wire. Pushed, towed or let go on a slope it rolls (a fresh copy every time).
 * @returns {SavedRobot}
 */
export const cartRobot = () => ({
  id: 'cart', v: 1, name: '', wires: [],
  parts: [
    { n: 1, part: 'chassis-plate', paint: { main: 'peridot', metal: 'steel', stripe: { pattern: 'chevron', color: 'pearl' } } },
    ...['left', 'right', 'left-front', 'right-front'].map((on, i) => /** @type {SavedPart} */ ({ n: i + 2, part: 'mover-wheel-free', on: [1, on], turn: 0 })),
    { n: 6, part: 'brain', on: [1, 'top'], turn: 0 },
  ],
});
