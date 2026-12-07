// @ts-check
/* ---------------------------------------------------------------
   Ready robots that come whole, as a gift (src/rewards/gifts.js, slot
   'robot'): plain saved-robot data, like the starter robot
   (src/parts/starter.js). Opening the gift puts a copy into his garage
   with a new id and its name from is.js (T.readyRobots) – from then on
   it is his, to drive, change, copy or throw away like any other.
   The key is saved in the gift list only (never in a robot): never
   rename one.
   --------------------------------------------------------------- */

const GREEN = { main: 'emerald', metal: 'gunmetal', stripe: { pattern: 'twin', color: 'peridot' } };
const PLAIN_GREEN = { main: 'emerald', metal: 'gunmetal', stripe: null };
const BLACK = { main: 'onyx', metal: 'gunmetal', stripe: null };
const LIME = { main: 'peridot', metal: 'gunmetal', stripe: null };
const PLATED = { ...PLAIN_GREEN, metal: 'steel' };                  // plates: steel rivets that catch the light

export const READY = {
  /**
   * Dráttarvélin (the tractor, chapter 8's example robot): a green armoured car whose two built-in wheels at the back are
   * helped by two big ruby Stórhjól on its sides – four wheels that drive – with a brain on top and a battery box on its
   * back feeding all four. It pushes crates over the ramp hill: three of them (tools/test/hjolin.test.mjs).
   * @returns {SavedRobot}
   */
  tractor: () => ({
    id: 'tractor', v: 1, name: '',
    parts: [
      { n: 1, part: 'chassis-car3', paint: GREEN },
      { n: 2, part: 'brain', on: [1, 'top'], turn: 0, paint: GREEN },
      { n: 3, part: 'power-aa', on: [1, 'back'], turn: 0, paint: BLACK },
      { n: 4, part: 'mover-wheel-big', on: [1, 'left'], turn: 0, paint: { main: 'ruby', metal: 'steel', stripe: null } },
      { n: 5, part: 'mover-wheel-big', on: [1, 'right'], turn: 0, paint: { main: 'ruby', metal: 'steel', stripe: null } },
    ],
    wires: [1, 4, 5].map(to => ({ from: 3, to })),
    lastN: 5,
  }),
  /**
   * Kolkrabbinn (the octopus robot, the special gift of 24 December): a green armoured box on two Hjól with a pair of
   * Kassafætur under its nose (it stands on four points and drives like a car), a brain on top with a battery box on
   * its back, and on each of the brain's ears a servo – a shoulder – with lime Axlagaddar on its disk and a
   * Kolkrabbaarmur on its horn, raised like the starter's arm, its suckers to the front (the arm buttons swing them
   * forward and down to the floor; they wobble as it drives); Hnoðplötur on its front and on both sides. Emerald and
   * onyx with lime stripes. The battery feeds the wheels and both shoulders.
   * @returns {SavedRobot}
   */
  octopus: () => ({
    id: 'octopus', v: 1, name: '',
    parts: [
      { n: 1, part: 'chassis-box', paint: GREEN },
      { n: 2, part: 'mover-wheel', on: [1, 'left'], turn: 0, paint: BLACK },
      { n: 3, part: 'mover-wheel', on: [1, 'right'], turn: 0, paint: BLACK },
      { n: 4, part: 'mover-feet', on: [1, 'bottom-front'], turn: 0, paint: PLAIN_GREEN },
      { n: 5, part: 'brain', on: [1, 'top'], turn: 0, paint: GREEN },
      { n: 6, part: 'power-aa', on: [1, 'back'], turn: 0, paint: BLACK },
      { n: 7, part: 'servo-disk', on: [5, 'left'], turn: 3, paint: BLACK },
      { n: 8, part: 'servo-disk', on: [5, 'right'], turn: 1, paint: BLACK },
      { n: 9, part: 'arm-tentacle', on: [7, 'horn'], turn: 1, paint: PLAIN_GREEN },
      { n: 10, part: 'arm-tentacle', on: [8, 'horn'], turn: 3, paint: PLAIN_GREEN },
      { n: 11, part: 'shoulder-spikes', on: [7, 'disk'], turn: 0, paint: LIME },
      { n: 12, part: 'shoulder-spikes', on: [8, 'disk'], turn: 0, paint: LIME },
      { n: 13, part: 'plate-riveted', on: [1, 'front'], turn: 0, paint: { ...GREEN, metal: 'steel' } },
      { n: 14, part: 'plate-riveted', on: [1, 'left-front'], turn: 0, paint: PLATED },
      { n: 15, part: 'plate-riveted', on: [1, 'right-front'], turn: 0, paint: PLATED },
    ],
    wires: [2, 3, 7, 8].map(to => ({ from: 6, to })),
    lastN: 15,
  }),
};
