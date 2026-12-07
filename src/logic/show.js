// @ts-check
/* ---------------------------------------------------------------
   A show in the robot theatre (Leikhús, D-053), as plain data and
   numbers – no pictures, no physics (src/sim/show.js plays it, the
   theatre draws it: src/scenes/theatre.js, showrun.js).

   The cast: two robots, each with a program. His robot on the pad
   comes first, with the row he built for it in the lab; the second is
   another robot of his (one with a row of its own if he has one), or
   Hannes's little robot when he has only one. A robot without a row
   dances the ready-made dance (src/logic/dances.js); two dancers dance
   it as mirror images of each other (every turn the other way), side
   by side like a real dance pair.

   The show, on physics steps (60 a second), one part after another:
     dark      the house lights go down; the curtains are closed
     opening   the red curtains slide open
     finding   the two follow spots swing in from the wings and find
               the robots
     playing   both programs run, from the same step; the part ends
               when both are done (or after PLAY.most steps: a very
               long program is stopped – the curtain must come down)
     bowing    the robots bow, the audience claps
     closing   the curtains slide shut, the spots go out
     over      the end: the play-again button
   Nothing here reads the clock: a show only moves when step() is
   called, once per physics step.
   --------------------------------------------------------------- */
import { DANCES } from './dances.js';
import { cleanProgram, fit, memoryOf } from './program.js';

/** How long each part of a show lasts, in physics steps (60 a second); playing ends when the programs do. */
export const PARTS = { dark: 36, opening: 150, finding: 96, bowing: 150, closing: 150 };
/** Playing: at least this many steps (a program that ends at once still shows), at most `most` (40 s). */
export const PLAY = { least: 30, most: 2400 };
/** The parts of a show in order. */
export const ORDER = /** @type {const} */ (['dark', 'opening', 'finding', 'playing', 'bowing', 'closing', 'over']);

/** The bow (a program for the block runner): lights amber, the arm down and up again. The nod itself is physics (src/sim/show.js). */
export const BOW = [{ b: 'lights', color: 'amber' }, { b: 'arm', to: 'down' }, { b: 'wait', beats: 1 }, { b: 'arm', to: 'up' }];

const DANCE = DANCES[0];                    // the dance a robot without a program dances

/**
 * A program with every turn going the other way (inside repeats too): the mirror image of the dance, for the second
 * dancer of a pair.
 * @param {Block[]} blocks
 * @returns {Block[]}
 */
export function mirrored(blocks) {
  return blocks.map(b => b.b === 'turn' ? { ...b, dir: b.dir === 'left' ? 'right' : 'left' }
    : b.b === 'repeat' ? { ...b, body: mirrored(b.body) } : b);
}

/**
 * Who plays in the show, and what. pad = his robot on the pad (it plays first), robots = his garage (the pad's robot may
 * be among them; a fresh game has none), rows = his rows by robot id (state.lab.programs), spare = Hannes's robot (saved-robot data) for when he has only one, canPlay(robot) = true for a
 * robot the game can build. Returns two players: { robot, blocks, beat, dance } – blocks his row as far as the
 * robot's brain remembers it (beat 0), or the dance (beat: the dance's), the second dancer's mirrored.
 * @param {{ pad: SavedRobot, robots: SavedRobot[], rows: Record<string, any>, spare: SavedRobot, canPlay: (robot: SavedRobot) => boolean }} what
 */
export function castOf({ pad, robots, rows, spare, canPlay }) {
  const playable = [pad, ...robots.filter(r => r.id !== pad.id)].filter(canPlay);
  /** The row he built for this robot, as far as its brain remembers it (empty: none). */
  const rowOf = robot => fit(cleanProgram(rows[robot.id]), memoryOf(robot));
  const first = playable[0] ?? spare;
  const others = playable.filter(r => r !== first);
  const second = others.find(r => rowOf(r).length) ?? others[0] ?? spare;
  let dancers = 0;
  return [first, second].map(robot => {
    const row = rowOf(robot);
    if (row.length) return { robot, blocks: row, beat: 0, dance: false };
    const blocks = dancers++ ? mirrored(DANCE.blocks) : DANCE.blocks;
    return { robot, blocks, beat: DANCE.beat, dance: true };
  });
}

/**
 * The show's clock: which part it is in and how far through it. step(done) moves it on one physics step; done = true
 * when every program has ended (only read while playing). Returns { step(done), restart(), part, steps, k, tick, began }:
 * part = the part it is in (ORDER), steps = steps into it, k = how far through it (0–1; while playing: steps ÷ PLAY.most),
 * tick = steps since the show began, began = true on the one step a part begins (the first step of 'dark' too).
 */
export function createShowClock() {
  let at = 0, steps = 0, tick = 0, began = true;
  /** The part it is in now. */
  const part = () => ORDER[at];
  /** How many steps the part it is in lasts (playing and over: no set length). */
  const length = () => (part() === 'playing' ? PLAY.most : PARTS[part()] ?? Infinity);
  return /** @satisfies {Sealed} */ ({
    /** One physics step: the part goes on, and the next begins when it is over (playing: when every program is done). */
    step(done) {
      began = false;
      if (part() === 'over') return;
      tick++;
      steps++;
      const over = part() === 'playing' ? (done && steps >= PLAY.least) || steps >= PLAY.most : steps >= length();
      if (over) { at++; steps = 0; began = true; }
    },
    /** From the start again: the curtains closed, the house lights going down. */
    restart() { at = 0; steps = 0; tick = 0; began = true; },
    get part() { return part(); },
    get steps() { return steps; },
    get k() { return part() === 'over' ? 1 : Math.min(1, steps / length()); },
    get tick() { return tick; },
    get began() { return began; },
  });
}
