// @ts-check
/* ---------------------------------------------------------------
   Robot personalities (D-149): every robot is *someone* – Kátur
   (cheerful), Feiminn (shy), Montinn (the show-off) or Syfjaður
   (sleepy). He picks one with a face when he names a robot (the
   garage, src/ui/garage.js); a robot he never gave one gets one from
   its id, the same one every time, so every robot has a character
   from the start.

   Saved as an optional key on the robot: `personality: 'showoff'`.
   Missing → the one its id gives (characterOf); a key this game
   doesn't know (a newer game's) → the same. The keys are saved and
   sent in share codes: NEVER rename one.

   PERSONALITIES is data, read by the game's pictures and sounds and
   by the fights (FIGHTS.md §3.6; src/arena/bout.js, src/scenes/fight.js):
     voice     its beep: a SOUNDS recipe (src/core/sound.js) and the
               pitch it says things at
     eyes      its resting face (src/gfx/character.js): lid = how open
               (1 wide open), smile = how much the eyes curve into
               happy arcs, tilt = how the brain's eye pills slope
               (+ outer ends down: sad or sleepy; − inner ends down:
               cocky), look = where it looks [x, y] (−1 to 1)
     idle      its small moves when nobody touches anything: a move
               of MOVES (src/gfx/character.js), first after `wait`
               seconds, then every `every` seconds (Syfjaður's doze
               lasts until he touches something: it wakes with a start)
     answer    what it does the moment he picks it (a move)
     bow       its bow: a drawn move, and `nod` – how hard it tips its
               nose down where the physics bows (1 = the theatre's
               usual bow)
     entrance  its pose as it comes into the ring, taunt its show-off
               and victory its little dance (a block program,
               src/logic/run.js) – for the fights' show
     swig      how it drinks its oil in the ring's corner (a move of
               MOVES with the can's times: src/scenes/swig.js)
     title     the flavour of its name in the ring (a key of
               T.personalities.titles: "Kubbur hinn Stórkostlegi")
     lean      the fight brain's small lean: tactic id → a factor near
               1 (never a stat to optimise: flavour – FIGHTS §3.6), and
               how often it shows off (showy, 0–1)
   Pure: no pictures, no page, so it is unit-tested in Node.
   --------------------------------------------------------------- */

/** The personalities' keys, in the order the picker shows them. Saved: never rename one. */
export const PERSONALITY_KEYS = /** @type {const} */ (['cheerful', 'shy', 'showoff', 'sleepy']);

// short ways to write a victory dance's blocks (the block list is in src/logic/run.js)
const note = name => ({ b: 'beep', note: name });               // play a note
const turn = (dir, amount) => ({ b: 'turn', dir, amount });     // turn on the spot
const arm = to => ({ b: 'arm', to });                           // arm up, middle or down
const wait = beats => ({ b: 'wait', beats });                   // stand still

/**
 * @typedef {{ voice: { sound: string, pitch: number }, eyes: { lid: number, smile: number, tilt: number, look: [number, number] },
 *   idle: { move: string, wait: number, every: number }, answer: string, bow: { move: string, nod: number },
 *   entrance: string, taunt: string, swig: string, victory: Block[], title: string, lean: { like: Record<string, number>, showy: number } }} Personality
 */

/** @type {Record<string, Personality>} */
export const PERSONALITIES = {
  // Kátur: bright and bouncy – happy arc eyes, hops for joy, a quick rising chirp
  cheerful: {
    voice: { sound: 'chirp', pitch: 880 },
    eyes: { lid: 0.85, smile: 1, tilt: 0, look: [0, 0.15] },
    idle: { move: 'bounce', wait: 4, every: 7 },
    answer: 'hop',
    bow: { move: 'bob', nod: 1 },
    entrance: 'hop', taunt: 'bounce', swig: 'gulp',
    victory: [note('C5'), note('E5'), note('G5'), turn('left', 'half'), note('C6'), turn('right', 'half')],
    title: 'cheerful',
    lean: { like: { push: 1.1, flank: 1.1 }, showy: 0.7 },
  },
  // Feiminn: shy – peeks at you and looks away, makes itself small, a tiny soft peep
  shy: {
    voice: { sound: 'peep', pitch: 1320 },
    eyes: { lid: 0.8, smile: 0, tilt: 0.12, look: [0.55, -0.45] },
    idle: { move: 'peek', wait: 4, every: 8 },
    answer: 'hide',
    bow: { move: 'dip', nod: 0.6 },
    entrance: 'peek', taunt: 'hide', swig: 'sneak',
    victory: [note('E5'), turn('left', 'quarter'), wait(1), note('G5'), turn('right', 'quarter')],
    title: 'shy',
    lean: { like: { guard: 1.2, centre: 1.1, push: 0.9 }, showy: 0.2 },
  },
  // Montinn: the show-off – a cocky look, spins on the spot and puffs up with a wink, a fanfare honk
  showoff: {
    voice: { sound: 'fanfare', pitch: 392 },
    eyes: { lid: 0.72, smile: 0.35, tilt: -0.22, look: [0, 0.2] },
    idle: { move: 'flex', wait: 4, every: 8 },
    answer: 'spin',
    bow: { move: 'sweep', nod: 1.3 },
    entrance: 'spin', taunt: 'flex', swig: 'chug',
    victory: [note('G5'), turn('left', 'full'), note('C6'), arm('down'), note('G5'), arm('up'), note('C6')],
    title: 'showoff',
    lean: { like: { spin: 1.15, dash: 1.15, guard: 0.9 }, showy: 1 },
  },
  // Syfjaður: sleepy – heavy lids, yawns, nods off when left alone and wakes with a start, a slow sliding yawn
  sleepy: {
    voice: { sound: 'yawn', pitch: 520 },
    eyes: { lid: 0.42, smile: 0, tilt: 0.2, look: [0, -0.25] },
    idle: { move: 'doze', wait: 6, every: 0 },
    answer: 'yawn',
    bow: { move: 'droop', nod: 0.8 },
    entrance: 'yawn', taunt: 'doze', swig: 'sip',
    victory: [note('G4'), wait(1), note('C5'), arm('down'), wait(2), arm('up')],
    title: 'sleepy',
    lean: { like: { centre: 1.15, bait: 1.1, dash: 0.9 }, showy: 0.3 },
  },
};

/**
 * A number from a robot's id (FNV-1a over its letters): the same id always gives the same number.
 * @param {string} id
 */
function hashOf(id) {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

/** True when `key` is a personality this game knows. @param {unknown} key */
export const isPersonality = key => typeof key === 'string' && Object.hasOwn(PERSONALITIES, key);

/**
 * The personality a robot gets from its id when he never picked one: the same for the same id, spread over the four.
 * @param {string} id
 */
export const derived = id => PERSONALITY_KEYS[hashOf(String(id ?? '')) % PERSONALITY_KEYS.length];

/**
 * A robot's personality key: the one he picked (when this game knows it), else the one its id gives.
 * @param {SavedRobot} robot
 * @returns {string}
 */
export const characterOf = robot => (isPersonality(robot?.personality) ? robot.personality : derived(robot?.id));

/**
 * A robot that is about to get a new id (its first save, a copy) keeps the character it has shown so far: its
 * personality is written down, so the new id doesn't give it another one.
 * @param {SavedRobot} robot
 * @param {string} id
 * @returns {SavedRobot}
 */
export const withId = (robot, id) => ({ ...robot, id, personality: characterOf(robot) });
