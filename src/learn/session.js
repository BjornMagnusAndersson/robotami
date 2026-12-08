// @ts-check
/* ---------------------------------------------------------------
   A lesson in the running game, without its page (the page is
   src/ui/course.js; the Node tests drive this same object):
   - begin(id): the lesson's robot is lent to the workbench – always a
     copy (his own robot, the starter or one of Hannes's ready
     robots), so nothing a lesson does touches his saved robot – and
     the lesson starts (src/learn/engine.js). Every step it opens sets
     the lesson gate (src/learn/allow.js): only what the step needs is
     awake.
   - A step may bring another of Hannes's ready robots (its `robot`):
     it is lent to the workbench as the step opens (the same robot, its
     wheels set wide …), so the next try changes one thing. In the hall it is
     put on right there (src/main.js refit: a quick wipe, a pop of sparks).
     A step that sets the hall up itself (`fresh`, `runs`, or such a robot)
     hears the hall only once its line is said, and the hall then does
     Hannes's part (the lesson's `hand`).
   - Every change on the workbench and every look in the test hall go
     to the lesson; "start again" in the hall takes it back to the
     first step of that visit. A step may set out other toys (its
     `toys`): the hall sets them out as it opens.
   - A stage with `finish` (Skeiðklukka: [1, 2, 3]) asks the hall for
     a finish line his robot needs one of those many seconds for: each
     visit brings its own seeded pick (from the lesson, how often he
     has finished it and the visit – never the clock), so the answer
     isn't always the same; the hall lays the line (src/sim/measure.js
     paceLine) and tells the lesson where (course).
   - A lesson whose guess is a flag's distance (Málbandið: predict.flag)
     gets its flag as it begins: how many squares ahead, seeded the
     same way and never the same as the play before (src/learn/stage.js
     flagOut), with the card's three choices; the hall plants it there
     on every visit and tells the lesson where (planted).
   - In the lab (Tæknistofan) the lesson sets out its gold star, crates
     and number strip (and how many seconds a sent row takes to reach a
     robot far away: `delay`, Mars), its coloured squares (`spots`,
     drawn in their colours when `coloured`: Sendillinn), turns the
     robot round on the start square (`turned`: facing down the screen,
     so the screen's right is the robot's left – Beygjan), lays its own
     row of blocks (a step's `row`: Hannes's program, laid as the step
     opens), names the square the open step asks for (its check's `at`)
     and sees every physics step there. The lab saves nothing of a
     lesson's rows.
   - In the test hall a step's `row` is the program the lesson gives
     him there: the only card his program button shows (Keiluforritið).
   - Done: the only time a lesson writes the save – the lesson ticked
     on the course map, his guess on a notebook page, and for a lesson
     that keeps his program (`keep`) the row of his last run on a
     card of his shelf (Forritin mín; a full shelf: its bin) – and
     Námsferill is told.
   - stop(): the gate opens again (free play, exactly as before) and
     his own robot is back on the pad. A lesson stopped before it was
     done leaves the save as it was, to the byte.
   - The play diary (src/core/diary.js) notes each lesson begun, done,
     and left before its end (with the step it was on), and counts the
     minutes from its start until it is closed.
   --------------------------------------------------------------- */
import { LESSONS, bandFor, atBand } from './course.js';
import { createLesson } from './engine.js';
import { lessonRobot, flagOut, EXAMPLES } from './stage.js';
import { allow } from './allow.js';
import { finished, noted } from './progress.js';
import { diary } from '../core/diary.js';
import { saveCard, setAside } from '../logic/program.js';
import { buildRobot } from '../parts/build.js';
import { robotFacts } from '../workshop/facts.js';
import { createRng } from '../core/rng.js';
import { step } from '../core/trail.js';

/**
 * Make the lesson session. game: { state, persist() }; bench: the workbench; say(level, key, options): Hannes says a
 * lesson's line; onStep(lesson, read, back): a step opened (or its guess was made) – the page goes to its place and shows it
 * (read: Hannes has just said a line to read first; back: a try fell short and sent him back to this step);
 * onDone(result): the lesson is done (saved already); today(): the day ('YYYY-MM-DD') for its progress.
 * @param {{ game: Game, bench: Bench, say: (level: string, key: string, options?: object) => void,
 *   onStep?: (lesson: Lesson, read: boolean, back: boolean) => void, onDone?: (result: LessonResult) => void, today: () => string }} options
 */
export function createSession({ game, bench, say, onStep = () => {}, onDone = () => {}, today }) {
  /** @type {Lesson | null} */
  let lesson = null;
  let before = bench.robot;                // the robot on the workbench before its last build (for the checks)
  let brought = -1;                        // the step whose own robot was lent last (a step's `robot` comes once as it opens)
  const lentOnce = new Set();              // the steps whose own robot has been lent (a step that `stays` lends it only the first time)
  let visits = 0;                          // his visits to the test hall in this lesson (each its own pick of a paced line)
  let plays = 0;                           // the lessons begun since the game opened (each flag its own pick)
  let lastFlag = 0;                        // the squares of the flag planted last (the next play's is another)
  let laid = -1;                           // the step whose own row was laid last in the lab (a step's `row` comes once as it opens)
  /** @type {((row: Block[] | null) => void) | null} */
  let toLab = null;                        // tells the lab a step opened, with the row to lay (while the lab watches the lesson)
  /** @type {Block[]} */
  let ran = [];                            // the blocks of the last run in the lab that ended by itself

  /** The lesson record `id` as it runs at his band now. @param {string} id */
  const plan = id => { const l = LESSONS.get(id); return atBand(l, bandFor(l, game.state.learning.bands)); };

  /** The open step changed: its own robot comes (once, as it opens), the gate follows it, then the page. @param {boolean} read @param {boolean} back */
  function stepped(read, back) {
    step(`lesson ${lesson.record.id} ${lesson.index + 1}`);
    const robot = lesson.step?.robot;
    if (robot && brought !== lesson.index && !(lesson.step.stays && lentOnce.has(lesson.index))) {
      bench.lend(EXAMPLES[robot.slice(8)]());
      lentOnce.add(lesson.index);
    }
    brought = robot ? lesson.index : -1;
    const row = lesson.step?.place === 'lab' ? lesson.step.row ?? null : null;
    if (lesson.step?.place === 'lab') toLab?.(row && laid !== lesson.index ? row : null);
    laid = row ? lesson.index : laid;
    allow.set(lesson.allow);
    onStep(lesson, read, back);
  }

  /** The lesson is done: ticked and its notebook page saved, Námsferill told. @param {LessonResult} result */
  function done(result) {
    const { id, idea } = lesson.record, learning = game.state.learning;
    allow.set(lesson.allow);               // done: nothing is awake until he closes it (Flott)
    finished(learning, id, today());
    if (result.guess) noted(learning, { l: id, d: today(), g: result.guess, r: result.result });
    if (lesson.record.keep && ran.length) keep(game.state.lab, ran);
    game.persist();
    diary.lesson(idea, id, result);
    diary.note('lessonDone', id);
    onDone(result);
  }

  /** Put program `blocks` on a new card of his shelf – or, the shelf full, in its bin (nothing he made is lost). */
  function keep(lab, blocks) {
    const saved = saveCard(lab.shelf, blocks);
    if (saved.shelf) lab.shelf = saved.shelf;
    else lab.bin = setAside(lab.shelf, lab.bin, blocks);
  }

  /**
   * The play diary hears that the lesson ends (closed, or another begun): its time stops, and a lesson closed before
   * its end is noted with the step it was on (1 = the first).
   */
  function ended() {
    if (lesson && lesson.phase !== 'done') diary.note('lessonLeft', `${lesson.record.id}-${lesson.index + 1}`);
    diary.closed('lesson');
  }

  // every build of the robot on the workbench is a change the lesson's check hears (with the robot's facts)
  bench.onChange((built, why) => {
    lesson?.edit({ why, before, after: built.robot, facts: robotFacts(built) });
    before = built.robot;
  });

  return /** @satisfies {Sealed} */ ({
    /** The lesson being played, or null. */
    get lesson() { return lesson; },
    /** True while a lesson is played. */
    get active() { return lesson !== null; },
    plan,
    /**
     * Begin lesson `id` – at `band` (his own band for it unless given: the tests play every band): its robot lent to
     * the workbench, the hook said, the first step open (the gate set).
     * @param {string} id
     * @param {number} [band]
     */
    begin(id, band = bandFor(LESSONS.get(id), game.state.learning.bands)) {
      const record = LESSONS.get(id);
      ended();
      diary.note('lessonStart', id);
      diary.opened('lesson');
      laid = -1;
      ran = [];
      lentOnce.clear();
      const { stage, predict } = atBand(record, band);
      bench.lend(lessonRobot(stage, bench.robot, r => buildRobot(r, () => {})));
      const flag = predict?.flag ? flagOut(predict.flag, createRng(`${id}:flag:${game.state.learning.lessons[id]?.t ?? 0}:${++plays}`), lastFlag) : null;
      lastFlag = flag?.squares ?? lastFlag;
      lesson = createLesson({ lesson: record, band, flag, say, onStep: stepped, onDone: done });
      visits = 0;
      lesson.begin();
    },
    /**
     * He goes into the test hall: what watches it there (src/scenes/testdrive.js teach) – the lesson (its id), its toys (the open
     * step's: they may change as the steps go on), its measuring tools, where the robot starts, the bins it has him fill (share), the seesaw it sets out, the paced finish line it
     * asks for (the seconds it may take and this visit's pick; null: none), its look after every physics step, "start
     * again", where the hall laid the line (course), the flag it plants (flag: its squares ahead; 0: none) and where
     * (planted), and the program the lesson gives him there (program: the open step's row, or the last one laid before
     * it; null: none) – as a new visit; or null without a lesson.
     * @returns {LessonWatch | null}
     */
    hall() {
      if (!lesson) return null;
      lesson.visit();
      const { id } = lesson.record, played = lesson;
      const { tools = {}, start = '', finish = null, line = 0, share = [], seesaw = null, rival = '' } = { ...lesson.record.stage, ...lesson.step?.stage };   // (a step may bring its own start, line, rival …)
      const pick = createRng(`${id}:${game.state.learning.lessons[id]?.t ?? 0}:${++visits}`).next();
      return {
        id, get toys() { return played.toys; }, tools, start, share, seesaw, finish: finish && { seconds: finish, pick }, line, rival, flag: played.flag,
        ghost: !!played.record.stage.ghost,   // the hall keeps each run as a faint ghost beside the next (the stage's `ghost`) – or, 'first', the first run beside every later one
        ghostFirst: played.record.stage.ghost === 'first',
        /** What Hannes does with the hall for the open step (the lesson's hand: it sets the hall up, lets the robot drive), or null. */
        get hand() { return played.hand; },
        /** Where Hannes lets the robot go by himself (the open step's `x` or `z` line, when it asks for him to): the arrows count no more past it. */
        get letGo() { const d = played.step?.done; return d?.auto ? { axis: /** @type {'fx' | 'fz'} */ (d.z === undefined ? 'fx' : 'fz'), at: d.z ?? d.x } : null; },
        get program() { return played.record.steps.slice(0, played.index + 1).findLast(s => s.row)?.row ?? null; },
        see: look => lesson?.see(look), programOver: () => lesson?.programOver(), again: () => lesson?.again(), course: line => lesson?.course(line), planted: at => lesson?.planted(at),
      };
    },
    /**
     * He goes into the lab: what the lesson sets out there (src/scenes/labrun.js teach) – its gold star, crates and
     * number strip, its coloured squares, whether the robot starts turned round (facing the camera), the row it lays now (the open step's, or the last one laid), the square the open
     * step asks for (asked: [column, row], or null), its look after every physics step, and who hears that a later step
     * opened (onStep: with the row it lays, the first time) – as a new visit; or null without a lesson.
     * @returns {LabWatch | null}
     */
    lab() {
      if (!lesson) return null;
      lesson.visit();
      const { goal = null, crates = [], strip = false, delay = 0, spots = [], coloured = false, turned = false } = lesson.record.stage.lab ?? {}, played = lesson;
      const steps = lesson.record.steps.slice(0, lesson.index + 1);
      return {
        goal, crates, strip, delay, spots, coloured, turned,
        row: steps.findLast(s => s.row)?.row ?? [],
        /** The square the open step asks for (its check's `at`), or null. */
        get asked() { return played.step?.done.at ?? null; },
        /** A physics step in the lab: the lesson sees it (a run that ended by itself is kept: `keep`). */
        see(look) {
          if (look.ended) ran = look.ran;
          lesson?.see(look);
        },
        /** Who hears that a later step opened (with its row to lay, the first time). */
        onStep(fn) { toLab = fn; },
      };
    },
    /** End the lesson (stopped, or done and closed): free play again, his own robot back on the pad. */
    stop() {
      ended();
      lesson = null;
      toLab = null;
      ran = [];
      laid = -1;
      allow.set(null);
      bench.lend(null);
    },
  });
}
