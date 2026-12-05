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
import { KEILUHOLLIN } from './lessons/keiluhollin.js';
import { GRUNNUR } from './lessons/grunnur.js';
import { TUNGLID } from './lessons/tunglid.js';
import { CHECKS } from './checks.js';
import { EXAMPLES } from './stage.js';
import { RESULTS, FLAG } from './engine.js';
import { BUTTONS, NONE } from './allow.js';
import { PARTS } from '../parts/registry.js';
import { LAYOUT } from '../scenes/hall.js';

/**
 * The chapters on the course map, in order: id (saved), icon, tracks, the letter before its stations' numbers and the
 * number of its first station (the lab's are 1–3, the bowling alley's go on from 4), the lessons – and `card`: its last
 * lesson (the Lokaverk) ends with the chapter's own card (rewardAfter).
 */
export const CHAPTERS = [
  { id: 'smidjan', icon: 'build', tracks: ['E', 'P'], letter: 'S', first: 1, lessons: SMIDJAN },
  { id: 'stofan', icon: 'book', tracks: ['M', 'P'], letter: '', first: 1, lessons: STOFAN },
  { id: 'keiluhollin', icon: 'pin', tracks: ['P', 'M', 'E'], letter: '', first: 4, lessons: KEILUHOLLIN },
  { id: 'grunnur', icon: 'tilt', tracks: ['E', 'P', 'M'], letter: '', first: 8, lessons: GRUNNUR, card: true },
  { id: 'tunglid', icon: 'moon', tracks: ['P', 'M', 'E'], letter: '', first: 14, lessons: TUNGLID, card: true },
];

export const CAP = 4;                    // the highest band a lesson climbs to until a grown-up opens band 5 (D-047)
const PLACES = ['build', 'wires', 'hall'];
const KINDS = ['experiment', 'build', 'program', 'measure', 'play', 'teach', 'warmup'];
const ANIMS = ['snap', 'hinge', 'grip', 'pulse', 'seesaw', 'combine', 'tape', 'clock', 'page', 'hop', 'tries', 'domino', 'tilt', 'legs', 'low', 'wide', 'weird', 'final', 'galileo', 'worlds', 'scale', 'arcs', 'brake', 'steady'];   // the Hvers vegna card's drawings (src/ui/course.js)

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

/**
 * What is wrong with step `step` of `steps` (plain English, empty when nothing): its place, its check, its gate (known
 * parts, sockets as 'n:socket', wires as 'from:to', known buttons), its lines – `line(path)` finds a line of its band –
 * and a mark to reach (`pass`: the step it goes back to, and the line it says then).
 * @param {LessonStep} step
 * @param {(path: string) => any} line
 * @param {LessonStep[]} steps
 */
function stepProblems(step, line, steps) {
  const out = [], a = step.allow ?? {}, name = `step ${step.say}`;
  if (!PLACES.includes(step.place)) out.push(`${name}: unknown place ${step.place}`);
  if (!Object.hasOwn(CHECKS, step.done?.check)) out.push(`${name}: no check ${step.done?.check}`);
  for (const key of Object.keys(a)) if (!Object.hasOwn(NONE, key)) out.push(`${name}: unknown gate ${key}`);
  for (const id of a.parts ?? []) if (!PARTS.get(id)) out.push(`${name}: no part ${id}`);
  if ((a.sockets ?? []).some(k => !/^\d+:[a-z-]+$/.test(k)) || (a.wires ?? []).some(k => !/^\d+:\d+$/.test(k))) out.push(`${name}: a socket is 'n:socket', a wire 'from:to'`);
  for (const b of a.buttons ?? []) if (!BUTTONS.includes(b)) out.push(`${name}: no button ${b}`);
  for (const key of [step.say, step.after, step.spoilt, step.missed, step.hint?.say].filter(Boolean)) if (typeof line(`steps.${key}`) !== 'string') out.push(`${name}: no line steps.${key}`);
  const back = steps.findIndex(s => s.say === step.back);
  if (step.pass !== undefined && !(back >= 0 && back < steps.indexOf(step) && step.missed)) out.push(`${name}: a mark to reach needs an earlier step to go back to and a line for it`);
  if (step.robot && !(step.robot.startsWith('example:') && EXAMPLES[step.robot.slice(8)])) out.push(`${name}: no ready robot ${step.robot}`);
  return out;
}

/**
 * What is wrong with lesson record `l` (plain English, empty when nothing): its id, kind, robot, start, steps (each band's),
 * guess, animation and the words it needs in `text` (T.lessons, src/text/is.js; a step line may be a shared one:
 * T.lessons.steps).
 * @param {LessonRecord} l
 * @param {Record<string, any>} text
 */
export function lessonProblems(l, text) {
  const out = [], words = text[l.id];
  if (!/^[a-z0-9-]{1,40}$/.test(l.id)) out.push('id must be short, lower case');
  if (!KINDS.includes(l.kind)) out.push(`unknown kind ${l.kind}`);
  for (const band of [l.band, ...Object.keys(l.levels ?? {}).map(Number)]) {
    const r = atBand(l, band), own = r.words ? text[l.id]?.[r.words] ?? {} : {};
    /** A line of this band: its own words first, else the lesson's, else (a step's) the shared one. */
    const line = path => [own, text[l.id], text].map(at => path.split('.').reduce((v, k) => v?.[k], at)).find(v => v !== undefined);
    if (r.words && !text[l.id]?.[r.words]) out.push(`band ${band}: no words ${r.words}`);
    if (r.stage.robot.startsWith('example:') && !EXAMPLES[r.stage.robot.slice(8)]) out.push(`no example robot ${r.stage.robot}`);
    if (r.stage.start && !LAYOUT[r.stage.start]?.start) out.push(`no start in the hall called ${r.stage.start}`);
    if (r.stage.finish && (!r.stage.tools?.clock || !r.stage.finish.every(n => n > 0))) out.push(`band ${band}: a paced line needs the stopwatch and seconds`);
    if (!r.steps?.length) out.push(`band ${band}: no steps`);
    for (const step of r.steps ?? []) out.push(...stepProblems(step, line, r.steps).map(p => `band ${band}: ${p}`));
    const guesses = (r.steps ?? []).filter(s => s.guess).length;
    if (guesses !== (r.predict ? 1 : 0)) out.push(`band ${band}: a guess needs exactly one step marked guess`);
    if (!r.predict) continue;
    const choose = r.predict.choose ?? [];
    if (!choose.length) out.push(`band ${band}: a guess needs its choices`);
    if (r.predict.flag && (!r.stage.tools?.tape || !choose.every(c => FLAG.test(c)))) out.push(`band ${band}: a flag guess needs the tape and flags ('f6')`);
    if (typeof line('ask') !== 'string' || choose.some(c => typeof line(`choices.${c}`) !== 'string')) out.push(`band ${band}: the guess needs its question and choices`);
    if (r.predict.answer && !choose.includes(r.predict.answer)) out.push('the answer must be one of the choices');
    if (r.predict.ranges && choose.some(c => !r.predict.ranges[c])) out.push(`band ${band}: a range for every choice`);
    if (!Object.hasOwn(RESULTS, r.predict.result)) out.push(`band ${band}: no result ${r.predict.result}`);
  }
  if (!ANIMS.includes(l.why.anim)) out.push(`no animation ${l.why.anim}`);
  if (!words) return [...out, 'no words in T.lessons'];
  for (const key of ['title', 'hook', 'done', 'word']) if (typeof words[key] !== 'string') out.push(`no ${key} words`);
  if (words.why?.length !== 2) out.push('the why card needs 2 lines');
  return out;
}

/** The lesson after `id` in its chapter (null after the last). @param {string} id */
export function nextLesson(id) {
  const chapter = CHAPTERS.find(c => c.lessons.some(l => l.id === id));
  const list = chapter?.lessons ?? [];
  return list[list.findIndex(l => l.id === id) + 1] ?? null;
}

/**
 * The chapter whose own card follows lesson `id` when he finishes it: one with a card (`card`), of which `id` is the
 * last lesson (its Lokaverk) – else null.
 * @param {string} id
 */
export function rewardAfter(id) {
  const chapter = CHAPTERS.find(c => c.lessons.at(-1)?.id === id);
  return chapter?.card ? chapter : null;
}

/**
 * The chapters he has begun: those he has finished at least one lesson of (a lesson this version doesn't know counts
 * for none). What keptBack (src/rewards/gifts.js) asks about parts that wait for a chapter.
 * @param {Learning} learning
 * @returns {Set<string>}
 */
export const begun = learning => new Set(Object.keys(learning.lessons).map(id => LESSONS.get(id)?.chapter).filter(Boolean));
