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

const TIPPED = { up: 0.35, ticks: 60 };        // on its side (how upright, src/scenes/testdrive.js) for this many steps: it fell over

/**
 * Start playing `lesson` at `band`. say(level, key, options): Hannes says a line; act({ borrow }): the game puts a
 * borrowed kit on the lesson robot; unasked(): true when an unasked hint may come now (his help level); onDone({
 * hints, visits, guess }): the check saw it done. Returns the lesson being played (see the top of this file).
 * @param {{ lesson: LessonRecord, band: number, say: (level: string, key: string, options?: object) => void,
 *   act?: (what: { borrow: string }) => void, unasked?: () => boolean, onDone?: (result: LessonResult) => void }} options
 */
export function createLesson({ lesson, band, say, act = () => {}, unasked = () => true, onDone = () => {} }) {
  const record = atBand(lesson, band), check = makeCheck(record.done), key = name => `lessons.${lesson.id}.${name}`;
  let phase = /** @type {'hook' | 'guess' | 'try' | 'done'} */ ('hook');
  let guess = '', hints = 0, visits = 0, told = 0, lying = 0;

  /** Say a line of this lesson. */
  const tell = (level, name, icon = lesson.icon) => say(level, key(name), { icon });

  /** After each thing heard: a step line for every new step of the check, and done once it is. */
  function after() {
    if (phase === 'done') return;
    if (check.progress > told) { told = check.progress; tell('tip', `steps.${told - 1}`, 'bulb'); }
    if (!check.done) return;
    phase = 'done';
    tell('success', 'done', 'star');
    onDone({ hints, visits, guess });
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
    /** True when his guess was the answer (false also when there was no guess). */
    get guessed() { return !!record.predict && guess === record.predict.answer; },

    /** Begin: Hannes says the hook; with a guess to make, the lesson waits for it. */
    begin() {
      tell('info', record.hook ?? 'hook');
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
      check.edit(e);
      after();
    },

    /** He went into the test hall: a new visit (the check forgets what the last visit's arm did). */
    visit() {
      visits++;
      lying = 0;
      check.visit();
    },

    /** One physics step in the hall: the look (src/learn/look.js). @param {Look} look */
    see(look) {
      if (phase !== 'try') return;
      check.see(look);
      lying = look.up < TIPPED.up ? lying + 1 : 0;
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
