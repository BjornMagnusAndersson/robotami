// @ts-check
/* ---------------------------------------------------------------
   The lesson walk: plays every lesson of the course, start to done, the way a child would (each lesson's own `solve`
   script, in the real session, workbench, hall and lab physics – tools/test/lessonrig.mjs) and writes down what he would
   live through, as a timeline on a virtual clock:
     - each line Hannes says (its words, what it points at, what is awake), each step, each place change (a wipe),
     - the waits the page adds (src/ui/course.js stepped: a line he reads first, with the ring on Hannes's chip – the
       numbers are src/learn/reading.js), the wipe, the done moment, the guess card, the Hvers vegna card,
     - the physics' own time (hall and lab ticks) and what he does in the workshop (a tap or a drag a couple of seconds).
   A DEAD PAUSE is time when he can do nothing useful and nothing tells him why: the physics going on with no finger on a
   button and nothing moving (the robot, a toy, a servo, a running program) until the step is done – the check was waiting
   for the world to be still. (A read wait has its ring, a wipe moves, the done moment has its sound and line: not dead.)
   Output: one timeline-<lesson>-b<band>.txt per lesson and band, and summary.txt with a row each.
   Run: node tools/lesson-walk.mjs [--out=private/lesson-audit] [--only=c0-tape,s3-lift] [--band=1]
   --------------------------------------------------------------- */
import { mkdirSync, writeFileSync } from 'node:fs';
import '../src/parts/index.js';
import { lineOf } from '../src/text/is.js';
import { LESSONS, CHAPTERS, atBand, station } from '../src/learn/course.js';
import { readMs } from '../src/learn/reading.js';
import { setUp, play } from './test/lessonrig.mjs';

const arg = name => process.argv.find(a => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const OUT = arg('out') ?? 'private/lesson-audit';
const ONLY = arg('only')?.split(',');
const BAND = arg('band') ? Number(arg('band')) : 0;
const RESTING = ['c1-fair'];                    // remade by another job: not walked here

const TICK_MS = 1000 / 60;                      // one physics step (src/sim/world.js STEP)
const WIPE_MS = 740;                            // a place change under the wipe: 320 in + 420 out (src/main.js veil), the build between not counted
const DONE_MS = 1400;                           // the done moment before the Hvers vegna card (src/ui/course.js DONE_MS)
const GUESS_MS = 4000;                          // a child looks at the guess card and taps
const WHY_MS = 10000;                           // a child reads the Hvers vegna card (about 14 words) and taps Flott
const TAP_MS = 2000;                            // one thing he does in the workshop (a drag, a tap)
const DEAD_MS = 1500;                           // a still wait longer than this is a dead pause
const STILL = 0.004;                            // moved less than this (units) in a step = still

/** A step's gate in a few words (what is awake). @param {any} a */
const awake = a => Object.entries(a ?? {}).filter(([, v]) => (Array.isArray(v) ? v.length : v && (typeof v !== 'object' || Object.keys(v).length))).map(([k, v]) => `${k}=${Array.isArray(v) ? v.join('|') : typeof v === 'object' ? JSON.stringify(v) : v}`).join(' ') || '(nothing)';

/** A step's place, in the page's terms: a screen of the workshop or the hall or the lab. @param {string} place */
const away = place => place === 'hall' || place === 'lab';

/**
 * Make the watcher the rig tells everything to: it keeps the virtual clock, applies the page's waits (the same rules as
 * src/ui/course.js stepped) and writes the timeline.
 * @param {string} title
 */
function makeProbe(title) {
  const out = { t: 0, rows: /** @type {string[]} */ ([]), read: 0, wipes: 0, child: 0, sim: 0, dead: /** @type {{ at: number, ms: number, step: string, why: string }[]} */ ([]), unpointed: /** @type {string[]} */ ([]), steps: 0 };
  let told = '', cur = '', idle = 0, lastIndex = -1, lastPhase = '', prev = null, step = '';
  /** @type {any} */ let lesson = null;
  const stamp = () => `${(out.t / 1000).toFixed(1).padStart(6)}s`;
  const row = (/** @type {string} */ what) => out.rows.push(`${stamp()}  ${what}`);
  /** Time passes with a reason (kind: read | wipe | child | sim). */
  const pass = (/** @type {number} */ ms, /** @type {'read' | 'wipe' | 'child' | 'sim'} */ kind) => { out.t += ms; if (kind === 'read') out.read += ms; else if (kind === 'wipe') { out.wipes++; out.sim += 0; } else if (kind === 'child') out.child += ms; else out.sim += ms; };
  /** Move to place `to`: a wipe when the hall or the lab is involved. */
  const go = (/** @type {string} */ to) => { if (cur && to !== cur) { if (away(cur) || away(to)) { row(`wipe -> ${to}`); pass(WIPE_MS, 'wipe'); } else row(`screen -> ${to}`); } cur = to; };
  return {
    out,
    /** The rig made the lesson: nothing on the clock yet; the first wipe is the lesson's own start. */
    start() { row(`wipe -> ${title} (lesson starts)`); pass(WIPE_MS, 'wipe'); },
    /** Hannes says a line (level, key, options: the point). */
    said(/** @type {string} */ level, /** @type {string} */ key, /** @type {any} */ options) {
      const point = options?.point;
      const text = lineOf(key);
      if (point === undefined && level !== 'success') told = text;
      row(`Hannes ${level.padEnd(7)} "${text}"${point ? `  -> ${point}` : point === null ? '  -> (no pointer)' : ''}`);
      if (point === null && lesson?.phase === 'step') out.unpointed.push(`${step}: "${text}"`);
    },
    /** A step opened (or the guess was made): what the page waits for before the step's line. */
    stepped(/** @type {any} */ l, /** @type {boolean} */ read, /** @type {boolean} */ back) {
      lesson = l;
      const place = l.step?.place;
      if (l.index !== lastIndex || l.phase !== lastPhase) {
        if (lastIndex >= 0 && l.index !== lastIndex && lastPhase === 'step' && idle > DEAD_MS) {
          out.dead.push({ at: out.t / 1000, ms: idle, step: step, why: 'the step needed the world still: no finger, nothing moving' });
          row(`!! DEAD PAUSE ${(idle / 1000).toFixed(1)}s before this step (nothing moving, no input) -- step "${step}" waited for stillness`);
        }
        lastIndex = l.index; lastPhase = l.phase; idle = 0;
      }
      step = l.step?.say ?? '';
      if (!cur) cur = place;                                  // (the lesson's first place is open under its start wipe)
      const toRead = read && l.phase !== 'guess' ? told : '';    // (a guess card needs no wait: the line stays beside it)
      if (!read) told = '';
      const leaving = place !== cur;
      row(`step ${l.index + 1}/${l.record.steps.length} [${place}] ${l.phase}${read ? ' (read first)' : ''}${back ? ' (try again)' : ''} -- awake: ${awake(l.allow)}`);
      if (toRead && !leaving) { row(`ring: reading "${toRead}"`); pass(readMs(toRead, false), 'read'); }
      go(place);
      if (toRead && leaving) { row(`ring: reading "${toRead}"`); pass(readMs(toRead, back), 'read'); }
      if (l.phase === 'guess') { row('guess card'); pass(GUESS_MS, 'child'); }
    },
    /** One physics step in the hall or the lab. */
    tick(/** @type {any} */ e) {
      pass(TICK_MS, 'sim');
      const p = e.bot.main.translation(), r = e.bot.main.rotation();
      const now = { p: [p.x, p.y, p.z], r: [r.x, r.y, r.z, r.w], toys: (e.look.toys ?? []).flatMap(t => [t.x, t.y, t.z]), servos: (e.look.servos ?? []).map(s => s.height), table: e.look.table ?? 0, crates: e.look.stack ?? 0 };
      let moved = e.running || Object.values(e.held).some(Boolean);
      if (prev && !moved) {
        const far = (/** @type {number[]} */ a, /** @type {number[]} */ b) => a.some((v, i) => Math.abs(v - b[i]) > STILL);
        moved = far(now.p, prev.p) || far(now.r, prev.r) || far(now.toys, prev.toys) || far(now.servos, prev.servos) || Math.abs(now.table - prev.table) > 0.01;
      }
      prev = now;
      idle = moved ? 0 : idle + TICK_MS;
    },
    /** The script does something. */
    action(/** @type {string} */ what, /** @type {any[]} */ args) {
      if (['add', 'remove', 'mirror', 'swap', 'gear', 'undo', 'wire', 'plug', 'spot', 'tap', 'put', 'number', 'times', 'arm', 'bin', 'move', 'clear', 'unsweep', 'seat', 'unseat', 'supports', 'program', 'planet', 'mark', 'letgo', 'pace', 'reset', 'home', 'throw'].includes(what)) { row(`he: ${what} ${JSON.stringify(args)}`); pass(TAP_MS, 'child'); idle = 0; }
      else if (what === 'hall') { row('he: Prófa'); go('hall'); idle = 0; }
      else row(`he: ${what} ${JSON.stringify(args)}`);
    },
    place(/** @type {string} */ to) { go(to); },
    /** The lesson is done: the done moment, the Hvers vegna card. */
    done(/** @type {any} */ result) {
      if (idle > DEAD_MS) { out.dead.push({ at: out.t / 1000, ms: idle, step, why: 'the last step needed the world still' }); row(`!! DEAD PAUSE ${(idle / 1000).toFixed(1)}s before done (nothing moving, no input)`); }
      row(`DONE guess=${result.guess || '-'} result=${result.result || '-'}`);
      pass(DONE_MS, 'child');
      row('Hvers vegna card');
      pass(WHY_MS, 'child');
    },
  };
}

/** One lesson at one band as text: its steps as data (the words resolved), for reading it as a teacher. @param {LessonRecord} l @param {number} band */
function sheet(l, band) {
  const r = atBand(l, band), key = (/** @type {string} */ n) => lineOf(r.words && lineOf(`lessons.${l.id}.${r.words}.${n}`) !== `lessons.${l.id}.${r.words}.${n}` ? `lessons.${l.id}.${r.words}.${n}` : lineOf(`lessons.${l.id}.${n}`) !== `lessons.${l.id}.${n}` ? `lessons.${l.id}.${n}` : `lessons.${n}`);
  const out = [`${l.id} band ${band}  "${key('title')}"  kind=${l.kind} icon=${l.icon} idea=${l.idea ?? ''}`, `hook: "${key('hook')}"`, `done: "${key('done')}"`, `word: ${key('word')}`, `why: ${[0, 1].map(i => `"${key(`why.${i}`)}"`).join(' / ')}  anim=${l.why.anim}`];
  if (r.predict) out.push(`guess: "${key('ask')}"  choose=${(r.predict.choose ?? []).map(c => `${c}="${key(`choices.${c}`)}"`).join(' ')}${r.predict.answer ? `  answer=${r.predict.answer}` : ''}`);
  r.steps.forEach((s, i) => {
    const lines = (/** @type {any} */ v) => [v].flat().filter(Boolean).map(x => (typeof x === 'string' ? x : x.say)).map(x => `"${key(`steps.${x}`)}"`).join(' / ');
    out.push(` ${i + 1}. [${s.place}] "${key(`steps.${s.say}`)}"  point=${s.point ?? '-'}  check=${s.done.check}${s.guess ? ' GUESS' : ''}${s.back ? ` back=${s.back}` : ''}`);
    out.push(`      awake: ${awake(s.allow)}`);
    if (s.after) out.push(`      after: ${typeof s.after === 'object' ? Object.entries(s.after).map(([k, v]) => `${k}: ${lines(v)}`).join(' | ') : lines(s.after)}`);
    if (s.missed) out.push(`      missed: ${typeof s.missed === 'object' ? Object.entries(s.missed).map(([k, v]) => `${k}: ${lines(v)}`).join(' | ') : lines(s.missed)}`);
    for (const f of ['close', 'loopless', 'hint', 'spoilt', 'slow']) if (s[f]) out.push(`      ${f}: ${lines(s[f])}`);
  });
  return out;
}

mkdirSync(OUT, { recursive: true });
const table = [];
for (const chapter of CHAPTERS) {
  for (const l of chapter.lessons) {
    if (RESTING.includes(l.id) || (ONLY && !ONLY.includes(l.id))) continue;
    for (const band of [l.band, ...Object.keys(l.levels ?? {}).map(Number)].filter((b, i, all) => all.indexOf(b) === i && (!BAND || b === BAND))) {
      const probe = makeProbe(lineOf(`lessons.${l.id}.title`));
      probe.start();
      const setup = setUp(l, { band, probe });
      let failed = '';
      try { await play(setup); } catch (e) { failed = String(e?.message ?? e); }
      setup.hall?.leave();
      setup.lab?.leave();
      const o = probe.out, total = o.t / 1000;
      const text = [...sheet(l, band), '', `-- walk (virtual clock; read = ring on Hannes's chip, wipe = a place change, child = what he does + the cards, sim = the physics) --`, ...o.rows,
        '', `total ${total.toFixed(0)}s  read ${(o.read / 1000).toFixed(0)}s  wipes ${o.wipes}  child ${(o.child / 1000).toFixed(0)}s  sim ${(o.sim / 1000).toFixed(0)}s  dead pauses ${o.dead.length}  done ${!!setup.done}${failed ? `  FAILED: ${failed}` : ''}${setup.refused.length ? `  refused: ${setup.refused.join(',')}` : ''}`,
        ...o.unpointed.map(u => `no pointer: ${u}`)].join('\n');
      writeFileSync(`${OUT}/timeline-${l.id}-b${band}.txt`, `${text}\n`);
      table.push(`${station(l.id).padEnd(4)} ${l.id.padEnd(12)} b${band}  total ${String(total.toFixed(0)).padStart(4)}s  read ${String((o.read / 1000).toFixed(0)).padStart(3)}s  wipes ${o.wipes}  sim ${String((o.sim / 1000).toFixed(0)).padStart(3)}s  dead ${o.dead.map(d => `${d.ms / 1000 | 0}.${(d.ms / 100 | 0) % 10}s@${d.step}`).join(',') || '-'}  unpointed ${o.unpointed.length}  ${setup.done ? 'done' : 'NOT DONE'}${failed ? ` FAILED ${failed}` : ''}`);
      console.log(table.at(-1));
    }
  }
}
writeFileSync(`${OUT}/summary.txt`, `${table.join('\n')}\n`);
process.exit(0);
