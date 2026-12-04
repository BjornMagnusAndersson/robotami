// @ts-check
/* ---------------------------------------------------------------
   One lesson being played: the rhythm (LEARNING §2), with no page and
   no clock of its own – the game (src/ui/course.js) feeds it what
   happens and shows what it says; the Node tests feed it the same.
     1. Hook: Hannes says the lesson's one idea as a job (≤ 7 words).
     2. Spá: when the lesson has a guess, the game asks it (one tap,
        never wrong); the lesson waits for guess().
     3. Prófa: he builds, wires, drives. The check (src/learn/checks.js)
        hears every change on the workbench (edit) and, in the test
        hall, every physics step (see). Each step the check sees on
        the way gets its line (`steps`); a robot that falls over in a
        lesson about tipping gets its line (`tipped`).
     4. Done: the moment the check is done, Hannes says the idea in
        words; the game offers the Hvers vegna card.
   Help that steps back: a hint only when he asks (the 💡), or by
   itself after a visit to the hall that didn't do it – and then only
   when the grown-up's help level allows (`unasked`). Hints go from a
   nudge to the plainest words; the last may lend ready parts
   (`borrow`, src/learn/stage.js BORROW – the game puts them on).
   What Hannes says goes through say(level, key, options) – the keys
   are T.lessons[id] lines (src/text/is.js), resolved by Hannes.
   --------------------------------------------------------------- */
import { atBand } from './course.js';
import { makeCheck } from './checks.js';
import { lineOf } from '../text/is.js';

// on its side (how upright, src/scenes/testdrive.js) for this many steps (3 s): it fell over – said after the hall's
// own "Valt!" line, so the two don't cover each other
const TIPPED = { up: 0.35, ticks: 180 };

/**
 * What happened, for the notebook (src/learn/notebook.js), by the lesson's `predict.result`: 'answer' – the check saw
 * the answer happen; 'tipped' – 'tips' when the robot fell over in the lesson, else 'stays'; 'sources' – how many power
 * sources the robot had when it was done; 'check' – the check's own measure (squares, seconds, pins down).
 */
export const RESULTS = {
  answer: (record) => record.predict.answer,
  tipped: (_, seen) => (seen.tipped ? 'tips' : 'stays'),
  sources: (_, seen) => seen.facts?.sources.length ?? 0,
  check: (_, __, check) => check.result,
};

/**
 * True when guess `guess` of lesson record `record` matched what happened (`result`): the same choice, or a measured
 * result inside the guessed choice's range (predict.ranges). Also used by the notebook for its pages.
 * @param {LessonRecord} record
 * @param {string} guess
 * @param {string | number} result
 */
export function guessedRight(record, guess, result) {
  const range = record.predict?.ranges?.[guess];
  return !!guess && (range ? +result >= range[0] && +result <= range[1] : guess === result);
}

/**
 * Start playing `lesson` at `band`. say(level, key, options): Hannes says a line; act({ borrow }): the game puts a
 * borrowed kit on the lesson robot; unasked(): true when an unasked hint may come now (his help level); onDone({
 * hints, visits, guess }): the check saw it done. Returns the lesson being played (see the top of this file).
 * @param {{ lesson: LessonRecord, band: number, say: (level: string, key: string, options?: object) => void,
 *   act?: (what: { borrow: string }) => void, unasked?: () => boolean, onDone?: (result: LessonResult) => void }} options
 */
export function createLesson({ lesson, band, say, act = () => {}, unasked = () => true, onDone = () => {} }) {
  const record = atBand(lesson, band), check = makeCheck(record.done);
  let phase = /** @type {'hook' | 'guess' | 'try' | 'done'} */ ('hook');
  let guess = '', hints = 0, visits = 0, told = 0, lying = 0;
  /** @type {string | number} */
  let result = '';                                // what happened, once done (RESULTS)
  const seen = { tipped: false, facts: null };   // what the notebook's result is made from (RESULTS)

  /**
   * The text key of one of this lesson's lines: the band's own words when the record has some (`words`, e.g. 'b2':
   * T.lessons[id].b2.hook) and that line is there, else the lesson's.
   */
  function key(name) {
    const own = `lessons.${lesson.id}.${record.words}.${name}`;
    return record.words && lineOf(own) !== own ? own : `lessons.${lesson.id}.${name}`;
  }

  /** Say a line of this lesson. */
  const tell = (level, name, icon = lesson.icon) => say(level, key(name), { icon });

  /** After each thing heard: a step line for every new step of the check, and done once it is. */
  function after() {
    if (phase === 'done') return;
    if (check.progress > told) { told = check.progress; tell('tip', `steps.${told - 1}`, 'bulb'); }
    if (!check.done) return;
    phase = 'done';
    tell('success', 'done', 'star');
    result = record.predict ? RESULTS[record.predict.result](record, seen, check) : '';
    onDone({ hints, visits, guess, result });
  }

  return /** @satisfies {Sealed} */ ({
    /** The record as it runs at his band. */
    record,
    /** Where the lesson is: 'hook' (not begun), 'guess' (waiting for his guess), 'try', 'done'. */
    get phase() { return phase; },
    /** How many hints he has had. */
    get hints() { return hints; },
    /** His guess ('' = none yet). */
    get guess() { return guess; },
    /** What happened, once done (for the notebook: RESULTS). */
    get result() { return result; },
    /**
     * True when his guess matched what happened: the same choice, or – for a measured result – the result inside the
     * guessed choice's range (false also when there was no guess).
     */
    get guessed() { return guessedRight(record, guess, result); },
    /** The text key of one of its lines (its band's own words first). @param {string} name */
    key,

    /** Begin: Hannes says the hook; with a guess to make, the lesson waits for it. */
    begin() {
      tell('info', 'hook');
      phase = record.predict ? 'guess' : 'try';
    },

    /** He made his guess (one of record.predict.choose). @param {string} choice */
    choose(choice) {
      if (phase !== 'guess' || !record.predict.choose.includes(choice)) return;
      guess = choice;
      phase = 'try';
    },

    /**
     * The robot on the workbench was built again: why ('change' | 'undo' | 'show'), the robot before and after, and its
     * facts after (src/workshop/facts.js).
     * @param {{ why: Rebuilt, before: SavedRobot, after: SavedRobot, facts: RobotFacts }} e
     */
    edit(e) {
      if (phase !== 'try') return;
      seen.facts = e.facts;
      check.edit(e);
      after();
    },

    /** He went into the test hall: a new visit (the check forgets what the last visit's arm did). */
    visit() {
      visits++;
      lying = 0;
      check.visit();
    },

    /** One physics step in the hall: the look (src/learn/look.js). @param {HallLook} look */
    see(look) {
      if (phase !== 'try') return;
      check.see(look);
      lying = look.up < TIPPED.up ? lying + 1 : 0;
      if (lying === TIPPED.ticks) seen.tipped = true;
      if (record.tipped && lying === TIPPED.ticks) tell('warning', 'tipped', 'lean');
      after();
    },

    /** He left the hall without doing it: the next hint comes by itself, if his help allows. */
    left() {
      if (phase === 'try' && unasked()) this.hint();
    },

    /** The next hint (the 💡, or by itself): its line, and a borrowed kit when the hint has one. Repeats the last. */
    hint() {
      if (phase === 'done') return;
      const i = Math.min(hints, record.hints.length - 1), h = record.hints[i];
      hints++;
      if (typeof h !== 'string') act({ borrow: h.borrow });
      tell('tip', `hints.${i}`, 'bulb');
    },
  });
}
