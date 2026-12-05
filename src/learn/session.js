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
     wheels set wide …), so the next try changes one thing.
   - Every change on the workbench and every look in the test hall go
     to the lesson; "start again" in the hall takes it back to the
     first step of that visit.
   - A stage with `finish` (Skeiðklukka: [1, 2, 3]) asks the hall for
     a finish line his robot needs one of those many seconds for: each
     visit brings its own seeded pick (from the lesson, how often he
     has finished it and the visit – never the clock), so the answer
     isn't always the same; the hall lays the line (src/sim/measure.js
     paceLine) and tells the lesson where (course).
   - Done: the only time a lesson writes the save – the lesson ticked
     on the course map, his guess on a notebook page – and Námsferill
     is told.
   - stop(): the gate opens again (free play, exactly as before) and
     his own robot is back on the pad. A lesson stopped before it was
     done leaves the save as it was, to the byte.
   --------------------------------------------------------------- */
import { LESSONS, bandFor, atBand } from './course.js';
import { createLesson } from './engine.js';
import { lessonRobot, EXAMPLES } from './stage.js';
import { allow } from './allow.js';
import { finished, noted } from './progress.js';
import { diary } from '../core/diary.js';
import { buildRobot } from '../parts/build.js';
import { robotFacts } from '../workshop/facts.js';
import { createRng } from '../core/rng.js';

/**
 * Make the lesson session. game: { state, persist() }; bench: the workbench; say(level, key, options): Hannes says a
 * lesson's line; onStep(lesson, read): a step opened (or its guess was made) – the page goes to its place and shows it
 * (read: Hannes has just said a line to read first);
 * onDone(result): the lesson is done (saved already); today(): the day ('YYYY-MM-DD') for its progress.
 * @param {{ game: Game, bench: Bench, say: (level: string, key: string, options?: object) => void,
 *   onStep?: (lesson: Lesson, read: boolean) => void, onDone?: (result: LessonResult) => void, today: () => string }} options
 */
export function createSession({ game, bench, say, onStep = () => {}, onDone = () => {}, today }) {
  /** @type {Lesson | null} */
  let lesson = null;
  let before = bench.robot;                // the robot on the workbench before its last build (for the checks)
  let brought = -1;                        // the step whose own robot was lent last (a step's `robot` comes once as it opens)
  let visits = 0;                          // his visits to the test hall in this lesson (each its own pick of a paced line)

  /** The lesson record `id` as it runs at his band now. @param {string} id */
  const plan = id => { const l = LESSONS.get(id); return atBand(l, bandFor(l, game.state.learning.bands)); };

  /** The open step changed: its own robot comes (once, as it opens), the gate follows it, then the page. @param {boolean} read */
  function stepped(read) {
    const robot = lesson.step?.robot;
    if (robot && brought !== lesson.index) bench.lend(EXAMPLES[robot.slice(8)]());
    brought = robot ? lesson.index : -1;
    allow.set(lesson.allow);
    onStep(lesson, read);
  }

  /** The lesson is done: ticked and its notebook page saved, Námsferill told. @param {LessonResult} result */
  function done(result) {
    const { id, idea } = lesson.record, learning = game.state.learning;
    allow.set(lesson.allow);               // done: nothing is awake until he closes it (Flott)
    finished(learning, id, today());
    if (result.guess) noted(learning, { l: id, d: today(), g: result.guess, r: result.result });
    game.persist();
    diary.lesson(idea, id, result);
    onDone(result);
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
      bench.lend(lessonRobot(atBand(record, band).stage, bench.robot, r => buildRobot(r, () => {})));
      lesson = createLesson({ lesson: record, band, say, onStep: stepped, onDone: done });
      visits = 0;
      lesson.begin();
    },
    /**
     * He goes into the test hall: what watches it there (src/scenes/testdrive.js teach) – the lesson's toys, its
     * measuring tools, where the robot starts, the paced finish line it asks for (the seconds it may take and this
     * visit's pick; null: none), its look after every physics step, "start again", and where the hall laid the line
     * (course) – as a new visit; or null without a lesson.
     * @returns {LessonWatch | null}
     */
    hall() {
      if (!lesson) return null;
      lesson.visit();
      const { id } = lesson.record, { toys = [], tools = {}, start = '', finish = null } = lesson.record.stage;
      const pick = createRng(`${id}:${game.state.learning.lessons[id]?.t ?? 0}:${++visits}`).next();
      return {
        toys, tools, start, finish: finish && { seconds: finish, pick },
        see: look => lesson?.see(look), again: () => lesson?.again(), course: line => lesson?.course(line),
      };
    },
    /** End the lesson (stopped, or done and closed): free play again, his own robot back on the pad. */
    stop() {
      lesson = null;
      allow.set(null);
      bench.lend(null);
    },
  });
}
