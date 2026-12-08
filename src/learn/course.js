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
import { FORRITIN } from './lessons/forritin.js';
import { GRUNNUR } from './lessons/grunnur.js';
import { ENDURTEKNING } from './lessons/endurtekning.js';
import { KRANINN } from './lessons/kraninn.js';
import { KASTVELIN } from './lessons/kastvelin.js';
import { TUNGLID } from './lessons/tunglid.js';
import { HJOLIN } from './lessons/hjolin.js';
import { ORKA } from './lessons/orka.js';
import { VINNUR } from './lessons/vinnur.js';
import { CHECKS } from './checks.js';
import { EXAMPLES } from './stage.js';
import { RESULTS } from './engine.js';
import { BUTTONS, NONE } from './allow.js';
import { isDone } from './progress.js';
import { PARTS } from '../parts/registry.js';
import { LAYOUT } from '../scenes/hall.js';
import { SEESAW } from '../sim/seesaw.js';
import { onGrid, MOST_SPOTS } from '../scenes/lab.js';
import { PALETTE, cleanProgram } from '../logic/program.js';

/**
 * The chapters on the course map, in order: id (saved), icon, tracks, the letter before its stations' numbers, the
 * lessons – and `card`: its last lesson (the Lokaverk) ends with the chapter's own card (rewardAfter); `prize`: what
 * finishing it gives him (won – the icon of the same name shows on the card: 'step' = the lab's step button, 'brush' = a
 * paint of its own in Mála: CHAPTER_PAINT, 'gear' = Gírval, a gear for any wheel: canGear). Each gets the
 * number of its first station (`first`): the stations of the chapters with the same letter are counted on one after
 * another (the lab's are 1–3, the bowling alley's go on from 4 …), so a chapter put in between moves the numbers after
 * it – never an id. A resting lesson (RESTING) is left off its chapter: not on the map, no station number.
 */
const BOOK = [
  { id: 'smidjan', icon: 'build', tracks: ['E', 'P'], letter: 'S', lessons: SMIDJAN },
  { id: 'stofan', icon: 'book', tracks: ['M', 'P'], letter: '', lessons: STOFAN },
  { id: 'keiluhollin', icon: 'pin', tracks: ['P', 'M', 'E'], letter: '', lessons: KEILUHOLLIN },
  { id: 'forritin', icon: 'blocks', tracks: ['C', 'M'], letter: '', lessons: FORRITIN, card: true, prize: 'step' },
  { id: 'grunnur', icon: 'tilt', tracks: ['E', 'P', 'M'], letter: '', lessons: GRUNNUR, card: true },
  { id: 'endurtekning', icon: 'repeat', tracks: ['C', 'M'], letter: '', lessons: ENDURTEKNING, card: true },
  { id: 'kraninn', icon: 'arm', tracks: ['E', 'P', 'M'], letter: '', lessons: KRANINN, card: true },
  { id: 'kastvelin', icon: 'throw', tracks: ['P', 'M', 'E'], letter: '', lessons: KASTVELIN, card: true, prize: 'throw' },
  { id: 'tunglid', icon: 'moon', tracks: ['P', 'M', 'E'], letter: '', lessons: TUNGLID, card: true },
  { id: 'hjolin', icon: 'wheel', tracks: ['E', 'P', 'M'], letter: '', lessons: HJOLIN, card: true, prize: 'gear' },
  { id: 'orka', icon: 'bolt', tracks: ['E', 'P', 'M'], letter: '', lessons: ORKA, card: true },
  { id: 'vinnur', icon: 'crate', tracks: ['C', 'E', 'M'], letter: '', lessons: VINNUR, card: true, prize: 'brush' },
];

/**
 * Lessons resting off the course map until they are remade: their records stay (the tests still run them, a notebook
 * page he already has still opens), he just never meets them. c1-fair: to be remade after the visit (owner, 8 Dec).
 */
const RESTING = new Set(['c1-fair']);

export const CHAPTERS = BOOK.map(c => ({ ...c, lessons: c.lessons.filter(l => !RESTING.has(l.id)) })).map((c, i, list) => ({
  ...c, first: 1 + list.slice(0, i).filter(b => b.letter === c.letter).reduce((n, b) => n + b.lessons.length, 0),
}));

export const CAP = 4;                    // the highest band a lesson climbs to until a grown-up opens band 5 (D-047)
const PLACES = ['build', 'wires', 'hall', 'lab'];
const MOST_LINE = 14;                    // the furthest a lesson's finish line may lie from the robot's front, in squares (the hall's floor ends there)
const KINDS = ['experiment', 'build', 'program', 'measure', 'play', 'teach', 'warmup'];
const ANIMS = ['snap', 'hinge', 'grip', 'pulse', 'seesaw', 'combine', 'tape', 'clock', 'page', 'hop', 'tries', 'domino', 'speed', 'heavy', 'tilt', 'legs', 'low', 'wide', 'weird', 'final', 'galileo', 'worlds', 'scale', 'arcs', 'brake', 'steady',
  'literal', 'steps', 'line', 'quarters', 'pattern', 'bug', 'same', 'path', 'hot', 'share', 'sun', 'hill', 'stacker', 'signal', 'job',
  'fling', 'farther', 'aim', 'over', 'lever', 'counter', 'tools', 'stack', 'crane', 'loop', 'ears', 'times', 'perimeter', 'cross', 'deal', 'equal', 'equal2', 'equal3', 'wheels', 'mirror', 'cogs', 'fair'];   // the Hvers vegna card's drawings (src/ui/course.js)

/** The number on lesson `id`'s station on the course map: its chapter's letter and its number ('S2', '9'). @param {string} id */
export function station(id) {
  const chapter = CHAPTERS.find(c => c.lessons.some(l => l.id === id));
  return `${chapter.letter}${chapter.first + chapter.lessons.findIndex(l => l.id === id)}`;
}

/** Every lesson of the course, by id – the resting ones too. */
export const LESSONS = new Map(BOOK.flatMap(c => c.lessons.map(l => [l.id, l])));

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
 * parts, sockets as 'n:socket', wires as 'from:to', known buttons and lab blocks), the row it lays in the lab, its lines
 * – `line(path)` finds a line of its band – the square it asks for (on the grid), and a mark to reach (`pass` or `back`: the step it goes back to, and the
 * line it says then).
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
  for (const k of a.blocks ?? []) if (!PALETTE.some(p => p.key === k)) out.push(`${name}: no block ${k}`);
  if (step.row && !(['lab', 'hall'].includes(step.place) && cleanProgram(step.row).length === step.row.length)) out.push(`${name}: a row is the lab's or the hall's, of blocks it knows`);
  for (const key of [step.say, ...(typeof step.after === 'object' ? Object.values(step.after) : [step.after]), ...(typeof step.missed === 'object' ? Object.values(step.missed) : [step.missed]), step.close, step.loopless, step.slow?.say, ...[step.spoilt, step.hint ?? []].flat().map(l => (typeof l === 'string' ? l : l?.say))].filter(Boolean)) if (typeof line(`steps.${key}`) !== 'string') out.push(`${name}: no line steps.${key}`);
  const back = steps.findIndex(s => s.say === step.back);
  if ((step.pass !== undefined || step.back) && !(back >= 0 && back <= steps.indexOf(step) && step.missed)) out.push(`${name}: a mark to reach needs a step to go back to (this or an earlier one) and a line for it`);
  if (step.done?.at && !onGrid({ c: step.done.at[0], r: step.done.at[1] })) out.push(`${name}: the square it asks for is on the lab's grid`);
  if (step.robot && !(step.robot.startsWith('example:') && EXAMPLES[step.robot.slice(8)])) out.push(`${name}: no ready robot ${step.robot}`);
  if (step.card && !(step.card === 'spot' && step.place === 'hall' && step.done?.check === 'spotted')) out.push(`${name}: the set-ups card belongs to a step in the hall that waits for his taps`);
  return out;
}

/**
 * What is wrong with a stage (a lesson's, or the one a step brings: the record's stage with the step's laid over it): its
 * start in the hall, a paced line, a line some squares ahead and the rival car that races it.
 * @param {LessonRecord['stage']} stage
 * @param {number} band  the band it is checked at (named in the problems, but the start's)
 */
function stageProblems(stage, band) {
  const out = [];
  if (stage.start && !LAYOUT[stage.start]?.start) out.push(`no start in the hall called ${stage.start}`);
  if (stage.finish && (!stage.tools?.clock || !stage.finish.every(n => n > 0))) out.push(`band ${band}: a paced line needs the stopwatch and seconds`);
  if (stage.line && (!stage.tools?.clock || !(stage.line > 0 && stage.line <= MOST_LINE))) out.push(`band ${band}: a line some squares ahead needs the stopwatch and at most ${MOST_LINE} squares`);
  if (stage.rival && !(stage.rival.startsWith('example:') && EXAMPLES[stage.rival.slice(8)] && stage.tools?.clock)) out.push(`band ${band}: a rival is one of Hannes's cars and needs the stopwatch's line`);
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
    for (const stage of [r.stage, ...(r.steps ?? []).filter(s => s.stage).map(s => ({ ...r.stage, ...s.stage }))]) out.push(...stageProblems(stage, band));
    const { goal, crates = [], spots = [] } = r.stage.lab ?? {};
    if ([goal, ...crates, ...spots].some(sq => sq && !onGrid({ c: sq[0], r: sq[1] }))) out.push(`band ${band}: the lab's star, crates and coloured squares are on the grid`);
    const beam = r.stage.seesaw;
    if (beam && !(beam.seats >= 1 && beam.seats <= 6 && [...beam.left, ...beam.right].every(([seat, n]) => seat >= 1 && seat <= beam.seats && n >= 1 && n <= SEESAW.most)
      && beam.free.every(k => /^[lr][1-6]$/.test(k) && +k[1] >= 1 && +k[1] <= beam.seats))) out.push(`band ${band}: the seesaw has 1 … 6 seats a side, crates on its seats (at most ${SEESAW.most} each) and open seats it has`);
    if (spots.length > MOST_SPOTS) out.push(`band ${band}: at most ${MOST_SPOTS} coloured squares`);
    if (r.stage.lab && !r.steps?.every(s => s.place === 'lab')) out.push(`band ${band}: a lab lesson happens in the lab`);
    if (!r.steps?.length) out.push(`band ${band}: no steps`);
    for (const step of r.steps ?? []) out.push(...stepProblems(step, line, r.steps).map(p => `band ${band}: ${p}`));
    const guesses = (r.steps ?? []).filter(s => s.guess).length;
    if (guesses !== (r.predict ? 1 : 0)) out.push(`band ${band}: a guess needs exactly one step marked guess`);
    if (!r.predict) continue;
    const choose = r.predict.choose ?? [], flag = r.predict.flag;
    if (!choose.length && !flag) out.push(`band ${band}: a guess needs its choices`);
    if (flag && !(r.stage.tools?.tape && flag[0] >= 1 && flag[1] >= flag[0] && flag[1] <= 9 && line('squares')?.length === 2)) out.push(`band ${band}: a flag's guess needs the tape, 1 … 9 squares and its words for squares`);
    if (typeof line('ask') !== 'string' || choose.some(c => typeof line(`choices.${c}`) !== 'string')) out.push(`band ${band}: the guess needs its question and choices`);
    if (r.predict.test && r.predict.test.length !== 2) out.push(`band ${band}: Hannes's test is the pins of two set-ups`);
    if (r.predict.answer && !choose.includes(r.predict.answer)) out.push('the answer must be one of the choices');
    if (r.predict.ranges && choose.some(c => !r.predict.ranges[c])) out.push(`band ${band}: a range for every choice`);
    if (r.predict.squares && !choose.every(c => r.predict.squares[c] && onGrid({ c: r.predict.squares[c][0], r: r.predict.squares[c][1] }))) out.push(`band ${band}: a square on the grid for every choice`);
    if (!Object.hasOwn(RESULTS, r.predict.result)) out.push(`band ${band}: no result ${r.predict.result}`);
  }
  if (!ANIMS.includes(l.why.anim)) out.push(`no animation ${l.why.anim}`);
  if (l.prize && !LAYOUT.toys.some(t => t.kind === l.prize && t.prize)) out.push(`no prize toy ${l.prize} in the hall`);
  for (const s of l.steps) for (const t of s.toys ?? []) if (!LAYOUT.toys.some(toy => toy.kind === t.kind)) out.push(`step ${s.say}: no toy ${t.kind} in the hall`);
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

/**
 * True once he has won `prize` (a chapter's `prize`): he has finished that chapter's Lokaverk. Read from his progress
 * each time (nothing of its own in the save), so an older save that finished it has it too.
 * @param {Learning} learning
 * @param {string} prize
 */
export const won = (learning, prize) => CHAPTERS.some(c => c.prize === prize && isDone(learning, c.lessons.at(-1).id));

/**
 * True once he may pick a gear for a wheel (Gírval, src/parts/gear.js): chapter 8's prize, won by finishing the hill
 * (c8-hill, its Lokaverk). The build screen asks it before it offers the choice; a robot that already carries a gear
 * (a friend's share code) still drives with it – nothing is taken away.
 * @param {{ learning: Learning }} state  the save
 */
export const canGear = state => won(state.learning, 'gear');
