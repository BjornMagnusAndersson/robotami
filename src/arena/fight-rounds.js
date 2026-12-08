// @ts-check
/* ---------------------------------------------------------------
   A fight: up to three rounds, the first robot to win two wins it
   (FIGHTS.md format 1: one unlucky shove never ends a fight). A round
   is one bout exactly as src/arena/bout.js plays it – a fresh world,
   both robots whole in their corners – with its own seed made from
   the fight's seed and the round's number, so a whole fight replays
   bit for bit from its one seed.
   The fight holds the rounds: who won each and how, whose round is
   next, whether it is over. What happens once per fight, not once per
   round, is in `fightOver`: the win count, what the opponent learns
   from him (src/arena/answers.js) and the belt (src/arena/belts.js).
   The picture (src/scenes/fight.js) drives `step()` like a bout's and
   asks `next()` for the next round after the corner break.
   --------------------------------------------------------------- */
import { createBout } from './bout.js';
import { boutOver } from './answers.js';
import { winBelt } from './belts.js';

/** The best of: the most rounds a fight has, and how many a robot must win to take it. */
export const ROUNDS = { most: 3, need: 2 };

/** The seed of round `round` (1, 2, 3) of the fight with seed `seed`. */
export const roundSeed = (seed, round) => `${seed}:round${round}`;

/**
 * Make a fight: its first round is made ready (the countdown not yet run). Same options as createBout (src/arena/bout.js;
 * `seed` is the fight's). Returns { step(), next(), dispose(), bout (the round in the ring), round (its number, 1 … 3),
 * wins ([his, the other's] rounds won so far), rounds ([{ winner, how }] of the rounds that are over, in order), over
 * (someone has won the fight), result (null until it is over, then { winner, how (how the last round ended), wins,
 * rounds, tick (the last round's end) }) }.
 * @param {{ physics: any, builts: Built[], styles?: string[], seed: number | string, report?: LogProblem }} options
 */
export async function createFight({ physics, builts, styles, seed, report }) {
  /** @type {{ winner: number, how: string }[]} */
  const rounds = [];
  const wins = [0, 0];
  /** @type {{ winner: number, how: string, wins: number[], rounds: { winner: number, how: string }[], tick: number } | null} */
  let result = null;
  let round = 1;

  /**
   * Make the round `round` ready: a winner who already has all the rounds but one would end the fight (so it dances);
   * the loser of the round before bows as its countdown starts.
   */
  const open = () => createBout({
    physics, builts, styles, report, seed: roundSeed(seed, round),
    ends: winner => wins[winner] + 1 >= ROUNDS.need,
    bows: rounds.length ? 1 - rounds[rounds.length - 1].winner : -1,
  });
  let bout = await open();

  /** The round in the ring is decided (the first step it is): count it, and the fight when someone has enough. */
  function settle() {
    const { winner, how, tick } = bout.result;
    rounds.push({ winner, how });
    wins[winner]++;
    if (wins[winner] >= ROUNDS.need) result = { winner, how, wins: [...wins], rounds: rounds.map(r => ({ ...r })), tick };
  }

  return {
    /** The round in the ring now (a bout: src/arena/bout.js). */
    get bout() { return bout; },
    /** Its number: 1, 2 or 3. */
    get round() { return round; },
    /** How many rounds each has won. */
    get wins() { return [...wins]; },
    /** The rounds that are over: who won each, and how. */
    get rounds() { return rounds.map(r => ({ ...r })); },
    /** Someone has won the fight. */
    get over() { return !!result; },
    /** null until the fight is over. */
    get result() { return result; },
    /** One physics step of the round in the ring (the bout's); the round is counted in the step it is decided. */
    step() {
      const hits = bout.step();
      if (bout.result && rounds.length < round) settle();
      return hits;
    },
    /** After a round that did not end the fight: that round goes, a fresh one is made ready (a new world, both robots whole). */
    async next() {
      if (!bout.result || result) throw new Error('next() needs a finished round of a fight that is not over');
      bout.dispose();
      round++;
      bout = await open();
      return bout;
    },
    /** The fight is done with: the round in the ring goes (the built robots stay). */
    dispose() {
      bout.dispose();
    },
  };
}

/**
 * The fight is over: the things that happen once per fight and never per round. When he won, the save counts a win and
 * the belt is his if it is new; the opponent learns from the fight (src/arena/answers.js boutOver). Returns true when
 * he won a new belt (the caller saves).
 * @param {{ won: number, belts: Record<string, string[]>, adapt: Adapt }} record the save's fights
 * @param {string} foe the opponent's id
 * @param {SavedRobot} data his robot
 * @param {boolean} won he won the fight
 * @param {boolean} answered the opponent came with something it had learnt
 */
export function fightOver(record, foe, data, won, answered) {
  boutOver(record.adapt, foe, data, won, answered);
  if (!won) return false;
  record.won++;
  return winBelt(record, data.id, foe);
}
