// @ts-check
/* ---------------------------------------------------------------
   "Worth a look": what a day of play says about where the player got
   stuck, as a few short plain-English lines for the owner (the daily
   report home, src/core/report-home.js; they show in the sheet's
   "Dagar" tab). Made only from what the play diary noted that day
   (src/core/diary.js KINDS) – nothing new is watched for it:
   - a lesson started 3 or more times and not finished that day;
   - a lesson closed early (Hætta) twice or more, with the steps it was on;
   - the same stuck moment again and again (Hannes said "too heavy" 3
     times; a kind that is only noted after 3 in a row, such as parts that
     missed the rings, counts from 2 notes);
   - a screen left within seconds again and again (3 times).
   A day with nothing to report gets an empty list. Pure: ids and counts
   in, English lines out.
   --------------------------------------------------------------- */
import { KINDS } from './diary.js';

const LESSON_TRIES = 3;       // starts of one lesson, not finished the same day, that are worth a look
const LEFT_TWICE = 2;         // times one lesson was closed early
const AGAIN = 3;              // times a stuck moment (or a screen left at once) repeats before it is worth a look
const MOST = 6;               // lines a day gets at most

/** What each kind of stuck moment means for the owner, in plain English (the diary's own `about` lines are for the code). */
const STUCK = {
  missed: 'let go of parts away from the rings (3 in a row)',
  undoStorm: 'pressed undo again and again (4 in a few seconds)',
  armLimit: 'held an arm button with the arm already at its end',
  heavy: 'Hannes said "too heavy"',
  noPower: 'used a part with no power',
  sag: 'the power sagged (too much asked at once)',
  fuse: 'the fuse rested (far too much asked)',
  empty: 'a power source ran empty',
  hot: 'a part got hot',
  tipped: 'the robot lay on its side',
  lean: 'the robot leaned far over',
  grabMiss: 'the claw missed the toy (3 in a row)',
  helpWake: 'woke Hannes for help',
  helpAgain: 'tapped Hannes to hear a tip again',
  told: 'Hannes had to say "that can\'t be done"',
};

/**
 * The lines worth a look for one day. notes: the day's notes as the diary keeps them ('kind:detail' → [count, time]; an
 * empty object when the day's detail is gone); hard: the day line's most frequent stuck kinds ([kind, count]), used for
 * a day whose notes are gone; lessonName(id): how the owner knows a lesson (its title and id).
 * @param {Record<string, [number, string]>} notes
 * @param {[string, number][]} hard
 * @param {(id: string) => string} lessonName
 * @returns {string[]}
 */
export function worthALook(notes, hard, lessonName) {
  /** @type {Map<string, { started: number, done: number, left: Map<string, number> }>} */
  const lessons = new Map();
  /** One lesson's tally, made when first met. @param {string} id */
  const lesson = id => lessons.get(id) ?? lessons.set(id, { started: 0, done: 0, left: new Map() }).get(id);
  /** @type {[string, string, number][]} */
  const stuck = [], quick = [];                               // [kind, detail, count]
  for (const [key, [n]] of Object.entries(notes)) {
    const [kind, detail = ''] = key.split(':');
    if (kind === 'lessonStart') lesson(detail).started += n;
    else if (kind === 'lessonDone') lesson(detail).done += n;
    else if (kind === 'lessonLeft') {
      const [, id, step] = /^(.+)-(\d+)$/.exec(detail) ?? [];     // "c2-bugs-3": the lesson and the step it was on
      if (id) lesson(id).left.set(step, (lesson(id).left.get(step) ?? 0) + n);
    } else if (kind === 'quickExit') quick.push([kind, detail, n]);
    else if (KINDS[kind]?.group === 'stuck') stuck.push([kind, detail, n]);
  }
  if (!Object.keys(notes).length) for (const [kind, n] of hard) if (kind !== 'quickExit' && kind !== 'lessonLeft') stuck.push([kind, '', n]);

  const lines = [];
  for (const [id, l] of lessons) {
    const left = [...l.left.values()].reduce((a, b) => a + b, 0), parts = [];
    if (l.started >= LESSON_TRIES && !l.done) parts.push(`started ${l.started}×, not finished that day`);
    if (left >= LEFT_TWICE) parts.push(`closed early ${left}× (at step${l.left.size > 1 ? 's' : ''} ${[...l.left.keys()].sort((a, b) => Number(a) - Number(b)).join(', ')})`);
    if (parts.length) lines.push(`${lessonName(id)}: ${parts.join('; ')}`);
  }
  for (const [kind, detail, n] of stuck.sort((a, b) => b[2] - a[2])) {
    if (n >= (KINDS[kind]?.after ? AGAIN - 1 : AGAIN) && STUCK[kind]) lines.push(`${STUCK[kind]}${detail ? ` (${detail})` : ''}: ${n}×`);
  }
  for (const [, screen, n] of quick.sort((a, b) => b[2] - a[2])) {
    if (n >= AGAIN) lines.push(`left the ${screen} screen within 10 seconds, ${n}×`);
  }
  return lines.slice(0, MOST);
}
