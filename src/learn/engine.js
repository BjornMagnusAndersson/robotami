// @ts-check
/* ---------------------------------------------------------------
   One lesson being played: a guided path, one step at a time (D-101 –
   linear, not a sandbox). No page and no clock of its own – the game
   (src/learn/session.js, src/ui/course.js) feeds it what happens and
   shows what it says; the Node tests feed it the same.
     1. Hook: Hannes says the lesson's one idea as a job (≤ 7 words).
     2. The steps, in order. Each step (the record's `steps`) says
        where it happens (place), what it lets him touch (allow – the
        lesson gate, src/learn/allow.js), its one line (say) with what
        Hannes points at (point), and when it is done (done – a check,
        src/learn/checks.js). The check hears every change on the
        workbench (edit) and, in the test hall, every physics step
        (see); the moment it is done the next step opens by itself
        (after its `after` line, when it has one – or the line its check's result
        picks, when `after` is a table: { flip: 'line', wheels: 'line' }).
     3. Spá: the step marked `guess` first asks the lesson's guess
        (one tap on a card, never wrong – for a lesson with
        `predict.flag` Hannes has planted a flag on the floor, a
        number of squares ahead picked for this play (`flag`: its
        squares and the three choices, src/learn/stage.js flagOut),
        and the choices are its distance: 'f6' = 6 squares from the
        robot's front) – nothing else is awake until he has made it;
        the notebook keeps it beside what happened.
     4. Done: after the last step Hannes says the idea in words – or,
        when the lesson has a line for what happened (`results`: the
        two tries knocked as many), that line instead, so he never says
        what didn't happen; the game offers the Hvers vegna card.
   A step's `slow` line (the stopwatch's 3-second try, driven on the
   snail) is also said once before its guess, as the hall lays the
   line: the guess is made knowing the robot is on the snail.
   "Start again" in the hall goes back to the first step of the visit –
   or, after a step that asked for it (src/learn/checks.js
   startsAfresh: the toys set out again for the next try), to the step
   after that one; the step asking for it is done by it. A step marked
   `tally` keeps what its check measured (one try of several: the
   notebook compares them, RESULTS spread). A try that can't count any
   more (its check is `spoilt`: the robot pushed the pins itself, no pin fell, a pin
   lies knocked over, the robot tipped over) makes
   Hannes say the step's `spoilt` line once, pointing at "start again"
   (or at what the line's own `point` names: the flag he stopped short
   of) – once each time it happens.
   A step with a mark to reach sends the lesson back to the step named
   `back` (an earlier one, or itself: try again) when a try falls
   short – short of its `pass` (the least its check may measure: the
   Lokaverk's "held at the top"), or short by its check's own measure
   (a lab run that stopped off the star: src/learn/checks.js `short`):
   Hannes says its `missed` line (a table by what the check measured when the try can tell
   different things: { rival: 'line', same: 'line' }) – or, for a try that came close (its
   check's `near`: a square off), its `close` line ("Næstum!") – or, for
   a try that was right but for a missing Aftur (its check's `loopless`),
   its `loopless` line ("Flott! Nú með Aftur!") – and
   that step opens again (fix it, try again – as often as it takes). After HINT_AFTER such misses a
   step with a `hint` says it instead of its own line; a step with two hints says the first after one
   miss less (a nudge first, then the plain way). A step with a `poor` place ({ part, best, line }) says its
   line first after any miss while that part sits anywhere but its best sockets (the workbench's last robot). A
   step marked `sweep` also has the toys put back as the new try opens
   (the balls go home: `toys` then hands the hall a fresh list, which
   sets them all out again – the robot stays where it stands).
   What Hannes says goes through say(level, key, options) – the keys
   are T.lessons[id] lines (src/text/is.js), resolved by Hannes; a step
   line carries its `point`.
   --------------------------------------------------------------- */
import { atBand } from './course.js';
import { makeCheck, startsAfresh } from './checks.js';
import { lineOf } from '../text/is.js';

/**
 * What happened, for the notebook (src/ui/notebook.js), by the lesson's `predict.result`: 'answer' – the check of the
 * guess's step saw the answer happen; 'sources' – how many power sources the robot had when it was done; 'check' –
 * the measure of the guess's step (squares, seconds, pins down); 'spread' – whether the tries (the steps marked
 * `tally`) all measured the same ('same') or not ('differ'); 'most' – the choice of the try that measured the most
 * (the choices are in the order of the tries: the high Lóð, then the low – the notch each tipped at), or 'same'.
 */
export const RESULTS = {
  answer: (record) => record.predict.answer,
  sources: (_, seen) => seen.facts?.sources.length ?? 0,
  check: (_, seen) => seen.measured,
  spread: (_, seen) => (new Set(seen.tally).size > 1 ? 'differ' : 'same'),
  most: (record, seen) => {
    const most = Math.max(...seen.tally), first = seen.tally.indexOf(most);
    return seen.tally.lastIndexOf(most) !== first ? 'same' : record.predict.choose[first];
  },
};

/** @type {LessonToy[]} */
const NO_TOYS = [];                      // a lesson that sets out no toys (always this one list: the hall sees nothing change)
export const FLAG = /^f\d{1,2}$/;        // a flag's guess: 'f' and the squares from the robot's front to the flag
const HINT_AFTER = 2;                    // misses (tries short of a step's pass) before a step gives its (last) hint
const NEAR = 1;                          // a flag this many squares from where the robot stopped (or nearer) was a good guess

/**
 * True when robot `robot` carries a `poor.part` on a socket that is not one of `poor.best` ('n:socket'): the weight he
 * put on the hill's car sits in a poor place (a step's `poor`).
 * @param {LessonStep['poor']} poor
 * @param {SavedRobot | null} robot
 */
const placedPoorly = (poor, robot) => !!poor && !!robot && robot.parts.some(p => p?.part === poor.part && Array.isArray(p.on) && !poor.best.includes(`${p.on[0]}:${p.on[1]}`));

/**
 * True when `guess` is one he can make in a lesson's guess (`predict` of its record): one of its choices – for a flag's
 * guess, any distance in squares ('f6': its choices are picked for each play).
 * @param {NonNullable<LessonRecord['predict']>} predict
 * @param {string} guess
 */
export const canGuess = (predict, guess) => (predict.flag ? FLAG.test(guess) : predict.choose.includes(guess));

/**
 * True when guess `guess` of lesson record `record` matched what happened (`result`): the same choice, a measured
 * result inside the guessed choice's range (predict.ranges), or a flag within NEAR squares of where the robot
 * stopped. Also used by the notebook for its pages.
 * @param {LessonRecord} record
 * @param {string} guess
 * @param {string | number} result
 */
export function guessedRight(record, guess, result) {
  if (!guess) return false;
  if (record.predict?.flag) return Math.abs(+guess.slice(1) - +result) <= NEAR;
  const range = record.predict?.ranges?.[guess];
  return range ? +result >= range[0] && +result <= range[1] : guess === result;
}

/**
 * Start playing `lesson` at `band`. flag: for a lesson whose guess is a flag's distance, the flag set out for this play
 * (src/learn/stage.js flagOut: its squares and the three choices on the card), else null.
 * say(level, key, options): Hannes says a line (options.point: what he points at);
 * onStep(read, back): a step has opened (or its guess was made) – the game sets the gate and the place and asks tellStep();
 * read = Hannes has just said a line to read first (the hook, or the step before's `after`); onDone({ visits, guess,
 * result }): the last step is done. Returns the lesson being played (see the top of this file).
 * @param {{ lesson: LessonRecord, band: number, flag?: { squares: number, choose: string[] } | null,
 *   say: (level: string, key: string, options?: object) => void, onStep?: (read: boolean, back: boolean) => void, onDone?: (result: LessonResult) => void }} options
 */
export function createLesson({ lesson, band, flag = null, say, onStep = () => {}, onDone = () => {} }) {
  const record = atBand(lesson, band), steps = record.steps;
  const choices = flag?.choose ?? record.predict?.choose ?? [];   // what his guess card offers (a flag's: picked for this play)
  let phase = /** @type {'hook' | 'guess' | 'step' | 'done'} */ ('hook');
  let index = -1, guess = '', visits = 0, spoiltTold = false, misses = 0, sweeps = 0;
  let opened = 0, spoken = -1;                           // steps opened so far (each opening its own number) and the opening whose line has been said
  const handed = { list: /** @type {LessonToy[]} */ (NO_TOYS), sweeps: 0, out: /** @type {LessonToy[]} */ (NO_TOYS) };   // the toys last handed to the hall (a sweep hands it a copy)
  const here = { finish: null, flag: null };             // what the hall laid out for this visit (a paced finish line, the flag's spot), read by the checks
  /** @type {Check} */
  let check = null;
  /** @type {string | number} */
  let result = '';                                       // what happened, once done (RESULTS)
  // what the notebook's result is made from (RESULTS): the facts, what the guess's step measured (its first try) and every try
  const seen = { facts: null, robot: /** @type {SavedRobot | null} */ (null), measured: /** @type {string | number} */ (0), tried: false, tally: /** @type {number[]} */ ([]), runs: /** @type {{ pins: number, slow: boolean, robot: string, tally: boolean }[]} */ ([]) };
  let robotKey = record.stage.robot;                     // the ready robot on the pad now (a step may bring another)

  /**
   * The text key of one of this lesson's lines: the band's own words when the record has some (`words`, e.g. 'b2':
   * T.lessons[id].b2.hook) and that line is there, else the lesson's – or, for a line every lesson says alike (a
   * step's 'steps.test'), the shared one (T.lessons.steps).
   */
  function key(name) {
    const keys = [record.words && `lessons.${lesson.id}.${record.words}.${name}`, `lessons.${lesson.id}.${name}`, `lessons.${name}`];
    return keys.find(k => k && lineOf(k) !== k) ?? keys[1];
  }

  /** True when the open step is one Hannes does a part of in the hall himself (`fresh`, `runs`). */
  const hands = () => !!(steps[index].fresh || steps[index].runs);

  /** True when the open step sets the hall up itself: Hannes's part in it (hands), or his ready robot put on (`robot`) – the hall is not the step's until its line is said. */
  const settingUp = () => hands() || !!steps[index].robot;

  /** True when this lesson has line `name` (its band's own, or its own). @param {string} name */
  const has = name => lineOf(key(name)) !== key(name);

  /** Say a line of this lesson. */
  const tell = (level, name, options = {}) => say(level, key(name), { icon: lesson.icon, ...options });

  /** Open step i: its check starts fresh; a step with the guess waits for it first. read: a line was just said; back: a try fell short and sent him here. */
  function enter(i, read = false, back = false) {
    index = i;
    opened++;
    robotKey = steps[i].robot ?? robotKey;
    check = makeCheck(steps[i].done, here);
    spoiltTold = false;
    phase = steps[i].guess && !guess ? 'guess' : 'step';
    onStep(read, back);
  }

  /**
   * The open step's line as said now: its own – or, once he has missed HINT_AFTER times, its hint when it has one (with
   * two hints, the first a miss sooner); on a visit whose paced finish line is driven on the snail (src/sim/measure.js
   * paceLine), its snail line when it has one. After a miss, a step with a `poor` place says its line first while the
   * part it names sits somewhere else than its best places ("weight over the wheels", pointing at a glowing socket).
   * @returns {{ say: string, point?: string, icon?: string }}
   */
  function lineNow() {
    const step = steps[index], hints = step.hint ? [step.hint].flat() : [];
    if (misses && placedPoorly(step.poor, seen.robot)) return step.poor.line;
    const hint = hints[Math.min(misses - HINT_AFTER - 1 + hints.length, hints.length - 1)];   // (a negative place: none yet)
    return hint ?? (here.finish?.slow && step.slow ? step.slow : step);
  }

  /**
   * After each thing heard: once the step's check is done – a short try (under the step's `pass`, or short by the
   * check's own measure) goes back to its `back` step – its after-line and the next step, or the lesson done.
   */
  function after() {
    if (phase !== 'step' || !check.done) return;
    const step = steps[index];
    if (step.guess && !seen.tried) { seen.measured = check.result; seen.tried = true; }
    if (step.tally) seen.tally.push(+check.result);
    if (step.mark) seen.runs.push({ pins: +check.result, slow: step.mark.slow, robot: robotKey, tally: !!step.tally });
    if (step.back && (check.short || (step.pass !== undefined && +check.result < step.pass))) {
      misses++;
      if (step.sweep) sweeps++;
      const missed = check.loopless && step.loopless ? step.loopless : check.near && step.close ? step.close : typeof step.missed === 'object' ? step.missed[check.result] : step.missed;
      tell('warning', `steps.${missed}`, { icon: step.icon ?? lesson.icon });
      enter(steps.findIndex(s => s.say === step.back), true, true);
      return;
    }
    const told = typeof step.after === 'object' ? step.after[check.result] : step.after;   // (one line for every try, or one by what it measured)
    if (told) tell('warning', `steps.${told}`, { icon: step.icon ?? lesson.icon });
    if (index < steps.length - 1) { enter(index + 1, !!told); return; }
    phase = 'done';
    result = record.predict ? RESULTS[record.predict.result](record, seen) : '';
    tell('success', has(`results.${result}`) ? `results.${result}` : 'done', { icon: 'star' });
    onDone({ visits, guess, result });
  }

  return /** @satisfies {Sealed} */ ({
    /** The record as it runs at his band. */
    record,
    /** Where the lesson is: 'hook' (not begun), 'guess' (the step waits for his guess), 'step', 'done'. */
    get phase() { return phase; },
    /** The step open now (null before the first). @returns {LessonStep | null} */
    get step() { return steps[index] ?? null; },
    /** Its number (0 = the first; -1 before it). */
    get index() { return index; },
    /**
     * The toys set out in the test hall now: those of the last step so far that brings its own (`toys`: the beach ball
     * for one try, the heavy ball for the next), else the stage's.
     * @returns {LessonToy[]}
     */
    get toys() {
      const list = steps.slice(0, index + 1).findLast(s => s.toys)?.toys ?? record.stage.toys ?? NO_TOYS;
      if (list !== handed.list || sweeps !== handed.sweeps) Object.assign(handed, { list, sweeps, out: sweeps ? [...list] : list });
      return handed.out;
    },
    /** What the gate lets him do now: the open step's allow – nothing while a guess waits or once done. */
    get allow() { return phase === 'step' ? steps[index].allow : {}; },
    /** His guess ('' = none yet). */
    get guess() { return guess; },
    /** The choices his guess card offers (a flag's: picked for this play). */
    get choices() { return choices; },
    /** The squares from the robot's front to the flag Hannes plants for this play (0: no flag). */
    get flag() { return flag?.squares ?? 0; },
    /** What happened, once done (for the notebook: RESULTS). */
    get result() { return result; },
    /** What each try measured (the steps marked `tally`, in order). @returns {number[]} */
    get tally() { return seen.tally; },
    /**
     * The runs of the steps marked `mark`, in order: the pins each knocked, whether it was on the snail, the ready robot it was (its key)
     * and whether it is one of the tally's bars – what the guess card draws under the two set-ups and the Hvers vegna card's bars carry.
     */
    get runs() { return seen.runs; },
    /**
     * True when his guess matched what happened: the same choice, or – for a measured result – the result inside the
     * guessed choice's range (false also when there was no guess).
     */
    get guessed() { return guessedRight(record, guess, result); },
    /** The text key of one of its lines (its band's own words first). @param {string} name */
    key,

    /** Begin: Hannes says the hook; the first step opens. */
    begin() {
      tell('info', 'hook');
      enter(0, true);
    },

    /** The open step's line as said now (its hint after HINT_AFTER misses), or null before the first step. */
    get line() { return index < 0 ? null : lineNow(); },

    /** Hannes says the open step's line, pointing at the one thing to touch (the game calls it once the step's place shows). */
    tellStep() {
      if (phase !== 'step') return;
      spoken = opened;
      const line = lineNow();
      tell('tip', `steps.${line.say}`, { icon: line.icon ?? steps[index].icon ?? lesson.icon, point: line.point ?? null });
    },

    /**
     * What Hannes does with the hall for the open step once he has said its line (a step's `fresh`: the robot back on the pad and
     * the pins up; its `runs`: he lets the robot drive himself, on the snail or the hare) – or null. `n` is this opening's number:
     * the hall does each opening's work once.
     * @returns {{ n: number, fresh: boolean, runs: { slow: boolean } | null } | null}
     */
    get hand() {
      const step = steps[index];
      if (phase !== 'step' || spoken !== opened || !hands()) return null;
      return { n: opened, fresh: !!step.fresh, runs: step.runs ?? null };
    },

    /** He made his guess (one of the card's choices – a flag's: 'f6'): the step it waited for opens. @param {string} choice */
    choose(choice) {
      if (phase !== 'guess' || !choices.includes(choice)) return;
      guess = choice;
      phase = 'step';
      onStep(false, false);
    },

    /**
     * The robot on the workbench was built again: why ('change' | 'undo' | 'show'), the robot before and after, and its
     * facts after (src/workshop/facts.js).
     * @param {{ why: Rebuilt, before: SavedRobot, after: SavedRobot, facts: RobotFacts }} e
     */
    edit(e) {
      seen.facts = e.facts;
      seen.robot = e.after;
      if (phase !== 'step') return;
      check.edit(e);
      after();
    },

    /**
     * The hall laid this visit's finish line (a paced one: src/sim/measure.js paceLine), or null (its own): the
     * stopwatch's checks time to it. A line laid for the snail while the step's guess waits: Hannes says the step's slow
     * line first (the guess is made knowing it).
     * @param {any} finish
     */
    course(finish) {
      here.finish = finish;
      const slow = steps[index]?.slow;
      if (finish?.slow && phase === 'guess' && slow) tell('info', `steps.${slow.say}`, { icon: slow.icon ?? lesson.icon, point: slow.point ?? null });
    },

    /** The hall planted this play's flag for this visit at floor spot `at` ({ x, z }; null: none): the tape's checks measure to it. */
    planted(at) { here.flag = at; },

    /** He went into the test hall: a new visit (the open step's check forgets what the last visit's arm did). */
    visit() {
      visits++;
      here.finish = null;
      if (phase !== 'step') return;
      check.visit();
      spoiltTold = false;
      after();
    },

    /**
     * "Start again" in the hall: the robot and the lesson's toys are back where they began. A step that asked for it is
     * done by it; otherwise the lesson goes back to the first step of this visit – the hall steps in a row before the
     * open one, back to (not past) one that asked for it – and the guess stays made.
     */
    again() {
      if (phase !== 'step' || steps[index].place !== 'hall' || (settingUp() && spoken !== opened)) return;   // (a step that sets the hall up itself: the hall getting ready for it is no start again)
      if (check.again) { check.again(); after(); return; }
      if (steps[index].fresh) { check = makeCheck(steps[index].done, here); spoiltTold = false; return; }   // (a step that sets the hall up itself: the same step, its try anew)
      let first = index;
      while (first > 0 && steps[first - 1].place === 'hall' && !startsAfresh(steps[first - 1].done)) first--;
      enter(first);
    },

    /**
     * His program in the hall has stopped (it ran to its end, or he stopped it): a run is one try, and ▶ sleeps until "start again"
     * (src/scenes/testdrive.js runProgram) – so a try the step isn't done by yet needs Hannes to point at the way on, unless he has
     * just said so (a spoilt try).
     */
    programOver() {
      if (phase !== 'step' || check.done || spoiltTold || !steps[index].allow?.buttons?.includes('programs')) return;
      tell('warning', 'steps.again', { icon: 'reset', point: '#reset' });
    },

    /** One physics step in the hall or the lab: its look (src/learn/look.js); a spoilt try is told once. @param {HallLook | LabLook} look */
    see(look) {
      if (phase !== 'step' || (settingUp() && spoken !== opened)) return;   // (a step that sets the hall up itself hears it only once its line is said: the hall is as the last step left it until then)
      check.see(look);
      const step = steps[index], spoilt = typeof step.spoilt === 'string' ? { say: step.spoilt } : step.spoilt;
      if (check.spoilt && spoilt && !spoiltTold) {
        spoiltTold = true;
        tell('warning', `steps.${spoilt.say}`, { icon: spoilt.icon ?? 'reset', point: spoilt.point ?? '#reset' });
      }
      spoiltTold &&= !!check.spoilt;                     // (it can be spoilt again later: told again then)
      after();
    },
  });
}
