// @ts-check
/* ---------------------------------------------------------------
   The course (Námsleið, LEARNING.md): chapters of lessons, in the
   order of the course map (Námskortið). Chapter and lesson records are
   data (src/learn/lessons/); this file finds them, picks the band a
   lesson runs at for him, and says what is wrong with a record (the
   tests run lessonProblems on every lesson).
   Bands (LEARNING §2 "Level bands", §5, D-026): a lesson runs at the
   lowest of his bands in its math `areas`, never below its own `band`
   and never above the cap; a lesson with no math areas runs at its own
   band. `levels[band]` overrides fields of the record, a missing band
   inherits from the band below.
   --------------------------------------------------------------- */
import { SMIDJAN } from './lessons/smidjan.js';
import { STOFAN } from './lessons/stofan.js';
import { CHECKS } from './checks.js';
import { EXAMPLES, BORROW } from './stage.js';
import { RESULTS } from './engine.js';

/** The chapters on the course map, in order: id (saved), icon, tracks, the letter before its stations' numbers, the lessons. */
export const CHAPTERS = [
  { id: 'smidjan', icon: 'build', tracks: ['E', 'P'], letter: 'S', lessons: SMIDJAN },
  { id: 'stofan', icon: 'book', tracks: ['M', 'P'], letter: '', lessons: STOFAN },
];

export const CAP = 4;                    // the highest band a lesson climbs to until a grown-up opens band 5 (D-047)
const PLACES = ['build', 'wires', 'hall', 'shop'];
const KINDS = ['experiment', 'build', 'program', 'measure', 'play', 'teach', 'warmup'];
const ANIMS = ['snap', 'hinge', 'grip', 'pulse', 'seesaw', 'combine', 'tape', 'clock', 'page'];   // the Hvers vegna card's drawings (src/ui/course.js)

/** Every lesson of the course, by id. */
export const LESSONS = new Map(CHAPTERS.flatMap(c => c.lessons.map(l => [l.id, l])));

/**
 * The band lesson `l` runs at for him: the lowest of his bands in its areas (an area he has no band in yet: band 1),
 * at least its own band, at most the cap. A lesson without math areas runs at its own band.
 * @param {LessonRecord} l
 * @param {Record<string, number>} bands
 * @param {number} [cap]
 */
export function bandFor(l, bands, cap = CAP) {
  const his = l.areas.length ? Math.min(...l.areas.map(a => bands[a] ?? 1)) : l.band;
  return Math.max(l.band, Math.min(his, cap));
}

/**
 * Lesson `l` as it runs at `band`: the record with the fields of every level up to that band laid over it.
 * @param {LessonRecord} l
 * @param {number} band
 * @returns {LessonRecord}
 */
export function atBand(l, band) {
  let out = l;
  for (let b = 1; b <= band; b++) if (l.levels?.[b]) out = { ...out, ...l.levels[b] };
  return out;
}

/** Every named check in a `done` (any / all opened up). */
const checksIn = spec => (spec.any || spec.all ? (spec.any ?? spec.all).flatMap(checksIn) : [spec.check]);

/**
 * What is wrong with lesson record `l` (plain English, empty when nothing): its id, place, kind, robot, checks, hints,
 * animation and the words it needs in `text` (T.lessons, src/text/is.js).
 * @param {LessonRecord} l
 * @param {Record<string, any>} text
 */
export function lessonProblems(l, text) {
  const out = [], words = text[l.id];
  if (!/^[a-z0-9-]{1,40}$/.test(l.id)) out.push('id must be short, lower case');
  if (!PLACES.includes(l.stage.place)) out.push(`unknown place ${l.stage.place}`);
  if (!KINDS.includes(l.kind)) out.push(`unknown kind ${l.kind}`);
  for (const band of [l.band, ...Object.keys(l.levels ?? {}).map(Number)]) {
    const r = atBand(l, band), own = r.words ? text[l.id]?.[r.words] ?? {} : {};
    /** A line of this band: its own words first, else the lesson's. */
    const line = path => path.split('.').reduce((at, k) => at?.[k], own) ?? path.split('.').reduce((at, k) => at?.[k], text[l.id]);
    for (const name of checksIn(r.done)) if (!Object.hasOwn(CHECKS, name)) out.push(`no check ${name}`);
    if (r.words && !text[l.id]?.[r.words]) out.push(`band ${band}: no words ${r.words}`);
    if (r.stage.robot.startsWith('example:') && !EXAMPLES[r.stage.robot.slice(8)]) out.push(`no example robot ${r.stage.robot}`);
    if (!r.predict) continue;
    if (typeof line('ask') !== 'string' || r.predict.choose.some(c => typeof line(`choices.${c}`) !== 'string')) out.push(`band ${band}: the guess needs its question and choices`);
    if (r.predict.answer && !r.predict.choose.includes(r.predict.answer)) out.push('the answer must be one of the choices');
    if (r.predict.ranges && r.predict.choose.some(c => !r.predict.ranges[c])) out.push(`band ${band}: a range for every choice`);
    if (!Object.hasOwn(RESULTS, r.predict.result)) out.push(`band ${band}: no result ${r.predict.result}`);
  }
  if (!ANIMS.includes(l.why.anim)) out.push(`no animation ${l.why.anim}`);
  if (l.hints.length < 1 || l.hints.length > 3) out.push('1 to 3 hints');
  for (const h of l.hints) if (typeof h !== 'string' && !BORROW[h.borrow]) out.push(`no borrow kit ${h.borrow}`);
  if (!words) return [...out, 'no words in T.lessons'];
  for (const key of ['title', 'hook', 'done', 'word']) if (typeof words[key] !== 'string') out.push(`no ${key} words`);
  if (words.why?.length !== 2) out.push('the why card needs 2 lines');
  if (words.hints?.length !== l.hints.length) out.push('a line for every hint');
  if ((words.steps?.length ?? 0) !== (l.steps ?? 0)) out.push('a line for every step');
  if (l.tipped && !words.tipped) out.push('no tipped words');
  return out;
}

/** The lesson after `id` in its chapter (null after the last). @param {string} id */
export function nextLesson(id) {
  const chapter = CHAPTERS.find(c => c.lessons.some(l => l.id === id));
  const list = chapter?.lessons ?? [];
  return list[list.findIndex(l => l.id === id) + 1] ?? null;
}
