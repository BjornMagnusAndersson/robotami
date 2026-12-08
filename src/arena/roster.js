// @ts-check
/* ---------------------------------------------------------------
   The robots he can fight (FIGHTS.md §4, the roster), each built from
   the same parts he has (src/parts/), as plain saved-robot data like
   the starter robot (src/parts/starter.js), each with its own brain
   style (src/arena/brain.js STYLES) – and each fighting the way its
   build lets it (src/arena/tactics.js):
     Kubbur  a ruby three-wheeler (the same car as his starter robot,
             so the fight is fair) with red eyes, a gold horn on its
             nose, an antenna that wobbles and a light bar on its right
             shoulder with a cable of its own to the battery (a plug the
             other robot's claw can reach: cables out in the open come
             out): no tools, it pushes –
             slower to react and sloppier than his robot, riding
             close to the edge, so the starter robot is the favourite
     Krabbi  a coral three-wheeler with a big claw on its nose (the
             pincer of a crab): it comes in with the claw open, grabs
             what it meets and drags it to the edge
     Flippi  a low sapphire four-wheeler with a flipper plate on its
             front, standing up like a shield: careful, it guards the
             edge, lowers the plate when it comes and snaps it up
   Each is someone too (D-149, src/parts/personality.js): Kubbur is
   Montinn (the show-off), Krabbi Syfjaður (sleepy and slow), Flippi
   Feiminn (shy, it keeps its distance) – their faces, entrance
   poses, taunts, dances and bows in the ring.
   Each also has the paint of what it brings against his build (`accent`,
   src/arena/answers.js): a Lóð or a Brynja on Kubbur is ruby, on
   Krabbi coral, on Flippi sapphire – it is still the same bot.
   Ids are saved later (results per opponent): never rename one.
   Names live in src/text/is.js (T.fight.foes).
   --------------------------------------------------------------- */

const RUBY = { main: 'ruby', metal: 'gunmetal', stripe: { pattern: 'chevron', color: 'citrine' }, glow: 'red' };
const DARK = { main: 'onyx', metal: 'gunmetal', stripe: null, glow: 'red' };
const GOLD = { main: 'citrine', metal: 'brass', stripe: null };
const CORAL = { main: 'topaz', metal: 'copper', stripe: { pattern: 'zigzag', color: 'pearl' }, glow: 'pink' };
const PINCER = { main: 'garnet', metal: 'copper', stripe: null };
const SAPPHIRE = { main: 'sapphire', metal: 'chrome', stripe: { pattern: 'racing', color: 'ice' }, glow: 'cyan' };
const PLATE = { main: 'aquamarine', metal: 'chrome', stripe: { pattern: 'chevron', color: 'sapphire' } };

/**
 * The opponents: id → { style (its brain, src/arena/brain.js STYLES), robot() – a fresh copy of its saved-robot data,
 * accent – the paint of the parts it brings against his build }.
 * @type {Record<string, { style: string, robot: () => SavedRobot, accent: Paint }>}
 */
export const ROSTER = {
  kubbur: {
    style: 'pushy',
    accent: { main: 'ruby', metal: 'brass', stripe: null },
    robot: () => ({
      id: 'foe-kubbur', v: 1, name: '', personality: 'showoff',
      parts: [
        { n: 1, part: 'chassis-car3', paint: RUBY },
        { n: 2, part: 'brain', on: [1, 'top'], turn: 0, paint: RUBY },
        { n: 3, part: 'power-aa', on: [1, 'back'], turn: 0, paint: DARK },
        { n: 4, part: 'horn', on: [1, 'top-front-left'], turn: 0, paint: GOLD },
        { n: 5, part: 'antenna', on: [1, 'top-back-left'], turn: 0, paint: GOLD },
        { n: 6, part: 'light-bar', on: [1, 'top-front-right'], turn: 1, paint: GOLD },   // (the side his claw comes at; the Lóð and the Brynja take the side and front sockets)
      ],
      wires: [{ from: 3, to: 1 }, { from: 3, to: 6 }],
      lastN: 6,
    }),
  },
  krabbi: {
    style: 'grabby',
    accent: { main: 'topaz', metal: 'copper', stripe: null },
    robot: () => ({
      id: 'foe-krabbi', v: 1, name: '', personality: 'sleepy',
      parts: [
        { n: 1, part: 'chassis-car3', paint: CORAL },
        { n: 2, part: 'brain', on: [1, 'top'], turn: 0, paint: CORAL },
        { n: 3, part: 'power-aa', on: [1, 'back'], turn: 0, paint: DARK },
        { n: 4, part: 'claw', on: [1, 'front'], turn: 1, paint: PINCER },
      ],
      wires: [{ from: 3, to: 1 }, { from: 3, to: 4 }],
      lastN: 4,
    }),
  },
  flippi: {
    style: 'careful',
    accent: { main: 'sapphire', metal: 'chrome', stripe: null },
    robot: () => ({
      id: 'foe-flippi', v: 1, name: '', personality: 'shy',
      parts: [
        { n: 1, part: 'chassis-car4', paint: SAPPHIRE },
        { n: 2, part: 'brain', on: [1, 'top'], turn: 0, paint: SAPPHIRE },
        { n: 3, part: 'power-aa', on: [1, 'back'], turn: 0, paint: DARK },
        { n: 4, part: 'flipper', on: [1, 'front'], turn: 0, paint: PLATE },
      ],
      wires: [{ from: 3, to: 1 }, { from: 3, to: 4 }],
      lastN: 4,
    }),
  },
};

/** The opponent the ring starts with. */
export const FIRST_FOE = 'kubbur';
