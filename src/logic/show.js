// @ts-check
/* ---------------------------------------------------------------
   A show in the robot theatre (Leikhús, D-053), as plain data and
   numbers – no pictures, no physics (src/sim/show.js plays it, the
   theatre draws it: src/scenes/theatre.js, showrun.js).

   The cast: two robots, each with a program. His robot on the pad
   comes first, with the row he built for it in the lab; the second is
   another robot of his (one with a row of its own if he has one), or
   Hannes's little robot when he has only one. The very first show he
   sees is Hannes's duet (src/logic/duet.js) whatever his rows are, and
   a robot without a row of its own plays its part of the duet.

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
import { cleanProgram, fit, memoryOf } from './program.js';
import { duetActs } from './duet.js';
import { plan } from './highfive.js';

/** How long each part of a show lasts, in physics steps (60 a second); playing ends when the programs do. */
export const PARTS = { dark: 36, opening: 150, finding: 96, bowing: 150, closing: 150 };
/** Playing: at least this many steps (a program that ends at once still shows), at most `most` (40 s). */
export const PLAY = { least: 30, most: 2400 };
/** The parts of a show in order. */
export const ORDER = /** @type {const} */ (['dark', 'opening', 'finding', 'playing', 'bowing', 'closing', 'over']);

/** The bow (a program for the block runner): lights amber, the arm down and up again. The nod itself is physics (src/sim/show.js). */
export const BOW = [{ b: 'lights', color: 'amber' }, { b: 'arm', to: 'down' }, { b: 'wait', beats: 1 }, { b: 'arm', to: 'up' }];

/**
 * Who plays in the show, and what. pad = his robot on the pad (it plays first), robots = his garage (the pad's robot may
 * be among them; a fresh game has none), rows = his rows by robot id (state.lab.programs), spare = Hannes's robot (saved-robot data) for when he has only one, canPlay(robot) = true for a
 * robot the game can build, first = the first show he ever sees: Hannes's duet (src/logic/duet.js), whatever his rows are.
 * Returns two players: { robot, blocks, then } – blocks his row as far as the robot's brain remembers it, or – a robot with no row
 * of its own, or the first show – its part of the duet (the left mark's, then the right mark's), whose first act is `blocks` and the
 * acts after it `then` (src/sim/show.js). When both play the duet, a pair whose hands meet (src/logic/highfive.js) gives each
 * other a high five and any other pair greets.
 * @param {{ pad: SavedRobot, robots: SavedRobot[], rows: Record<string, any>, spare: SavedRobot, canPlay: (robot: SavedRobot) => boolean, first: boolean }} what
 * @returns {{ robot: SavedRobot, blocks: Block[], then: Block[][] }[]}
 */
export function castOf({ pad, robots, rows, spare, canPlay, first }) {
  const playable = [pad, ...robots.filter(r => r.id !== pad.id)].filter(canPlay);
  /** The row he built for this robot, as far as its brain remembers it (empty: none). */
  const rowOf = robot => fit(cleanProgram(rows[robot.id]), memoryOf(robot));
  const lead = playable[0] ?? spare;
  const others = playable.filter(r => r !== lead);
  const second = others.find(r => rowOf(r).length) ?? others[0] ?? spare;
  const both = first || !(rowOf(lead).length || rowOf(second).length);     // both play the duet: a high five is on if their hands meet
  const duet = duetActs(both ? plan(lead, second) : null);
  return [lead, second].map((robot, i) => {
    const own = !first && rowOf(robot).length ? rowOf(robot) : null;
    return { robot, blocks: own ?? duet[i][0], then: own ? [] : duet[i].slice(1) };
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
