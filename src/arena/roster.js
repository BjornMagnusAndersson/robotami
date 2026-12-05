// @ts-check
/* ---------------------------------------------------------------
   The robots he can fight (FIGHTS.md §4, the roster). This slice has
   one: Kubbur, a ruby three-wheeler (the same car as his starter
   robot, so the fight is fair) with red eyes, a gold horn on its
   nose and an antenna that wobbles. Its brain is pushy: as keen as
   his robot's, but slower to react, sloppier in its aim, and it rides
   close to the edge – so the starter robot wins about two bouts in
   three, mostly by pushing it out (tools/test/fight.test.mjs checks
   it). Plain saved-robot data, built from the same parts he has
   (src/parts/), like the starter robot (src/parts/starter.js).
   Ids are saved later (results per opponent): never rename one.
   Names live in src/text/is.js (T.fight.foes).
   --------------------------------------------------------------- */

const RUBY = { main: 'ruby', metal: 'gunmetal', stripe: { pattern: 'chevron', color: 'citrine' }, glow: 'red' };
const DARK = { main: 'onyx', metal: 'gunmetal', stripe: null, glow: 'red' };
const GOLD = { main: 'citrine', metal: 'brass', stripe: null };

/**
 * The opponents: id → { style (its brain, src/arena/brain.js STYLES), robot() – a fresh copy of its saved-robot data }.
 * @type {Record<string, { style: string, robot: () => SavedRobot }>}
 */
export const ROSTER = {
  kubbur: {
    style: 'pushy',
    robot: () => ({
      id: 'foe-kubbur', v: 1, name: '',
      parts: [
        { n: 1, part: 'chassis-car3', paint: RUBY },
        { n: 2, part: 'brain', on: [1, 'top'], turn: 0, paint: RUBY },
        { n: 3, part: 'power-aa', on: [1, 'back'], turn: 0, paint: DARK },
        { n: 4, part: 'horn', on: [1, 'top-front-right'], turn: 0, paint: GOLD },
        { n: 5, part: 'antenna', on: [1, 'top-back-left'], turn: 0, paint: GOLD },
      ],
      wires: [{ from: 3, to: 1 }],
      lastN: 5,
    }),
  },
};

/** The opponent the ring starts with. */
export const FIRST_FOE = 'kubbur';
