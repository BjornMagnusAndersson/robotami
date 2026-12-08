/* Unit tests for the step trail (src/errors.js) and "worth a look" (src/core/worth.js), and how both travel in the daily
   report (src/core/report-home.js): the trail is a ring of 30 that never grows and is copied into a log entry once; a tap
   is only an id (never a name he typed); the log stays small in the worst case; old log lines without a trail still read;
   a day's "worth a look" lines come from the diary's notes with plain labels; the package carries both.
   Run: node --test tools/test/trail.test.mjs */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import '../../src/parts/index.js';
import { packageOf } from '../../src/core/report-home.js';
import { worthALook } from '../../src/core/worth.js';
import { freshState } from '../../src/core/save.js';
import { starterRobot } from '../../src/parts/starter.js';
import { LESSONS } from '../../src/learn/course.js';
import { T } from '../../src/text/is.js';
import { sampleBook } from '../diary-sample.mjs';

const NAME = 'Leynivélmenni';                    // a name he typed in the garage: it must never be in a trail

/**
 * The real src/errors.js run on a fake page: { RA, fire(type, event) (an event to the page's listeners, capture ones first),
 * store (the log's storage), clock (performance.now in ms: set clock.ms to move it) }.
 */
function page() {
  const handlers = [], store = new Map(), clock = { ms: 0 };
  const win = {
    addEventListener: (type, fn, capture) => handlers.push({ type, fn, capture: !!capture }),
    performance: { now: () => clock.ms },
  };
  const code = readFileSync(new URL('../../src/errors.js', import.meta.url), 'utf8')
    .replace("const HOME = 'HOME';", "const HOME = 'robotami';").replace("version: 'VERSION'", "version: '0.0.0'").replace("build: 'BUILD_ID'", "build: 'b1'");
  const localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
  vm.runInNewContext(code, { window: win, localStorage, console: { warn() {} } });
  return {
    RA: win.RA, store, clock, trail: () => [...win.RA.trail()],   // (copied: the page has its own Array)
    fire: (type, event) => { for (const h of handlers.filter(h => h.type === type).sort((a, b) => b.capture - a.capture)) h.fn(event); },
  };
}

/**
 * A fake element for a press: its tag, id, data-… (dataset), classes and text, and which of the page's parts it is inside
 * (a list of '#gate' / '#menu'). closest(selectors) answers for a comma list of tags, [data-…], and those two ids.
 */
function element(tag, { id = '', data = {}, classes = [], text = '', inside = [] } = {}) {
  const el = {
    tagName: tag.toUpperCase(), id, dataset: data, classList: classes, textContent: text,
    closest: sel => (sel.split(',').map(t => t.trim()).some(t => (/^[a-z]+$/.test(t) && t === tag) || (t.startsWith('[data-') && t.slice(6, -1) in data) || inside.includes(t)) ? el : null),
  };
  return el;
}

/** An error log entry as it is in storage. */
const logOf = p => JSON.parse(p.store.get('robotami.errors') ?? '[]');

test('the trail is a ring of 30: the newest last, the oldest forgotten, a repeat only counts', () => {
  const p = page();
  for (let i = 0; i < 45; i++) { p.clock.ms = i * 1000; p.RA.step(`step${i}`); }
  const t = p.trail();
  assert.equal(t.length, 30);
  assert.equal(t[0], '15 step15');
  assert.equal(t.at(-1), '44 step44');
  const q = page();
  q.clock.ms = 7000;
  for (let i = 0; i < 5; i++) q.RA.step('canvas');
  q.clock.ms = 9000;
  q.RA.step('tray');
  assert.deepEqual(q.trail(), ['7 canvas ×5', '9 tray'], 'the same step again is one step with a count');
  for (let i = 0; i < 150; i++) q.RA.step('canvas');
  assert.ok(q.trail().every(s => !/×\d{3}/.test(s)), 'a count never passes 99');
  assert.ok(q.trail().length <= 30);
});

test('a step is only letters, digits and a few marks, and short: whatever is passed in stays small', () => {
  const p = page();
  p.RA.step('<b>hi</b> there; DROP "x"');
  p.RA.step('a'.repeat(500));
  p.RA.step('');
  p.RA.step('???');
  const t = p.trail();
  assert.equal(t.length, 2);
  assert.equal(t[0], '0 bhib there DROP x');
  assert.ok(t[1].length <= 2 + 24);
});

test('an entry gets the trail the first time only; a repeat just counts; a later problem gets the later trail', () => {
  const p = page();
  p.clock.ms = 5000;
  p.RA.step('shop');
  p.RA.step('build');
  p.RA.report('RA-D01', 'claw', new Error('boom'));
  p.RA.step('hall');
  p.RA.report('RA-D01', 'claw', new Error('boom'));
  p.RA.report('RA-D01', 'arm', new Error('boom'));
  const [arm, claw] = logOf(p);
  assert.deepEqual([arm.detail, arm.trail], ['arm', ['5 shop', '5 build', '5 hall']]);
  assert.deepEqual([claw.n, claw.trail, claw.t], [2, ['5 shop', '5 build'], 5], 'the repeat kept its first trail');
});

test('the catch-all errors carry the trail too, and the log text shows it on the line', () => {
  const p = page();
  p.RA.step('shop');
  p.RA.step('hall');
  p.RA.step('claw');
  p.fire('error', { message: 'x is not a function', error: new Error('x is not a function'), filename: 'https://h/assets/main-1.js', lineno: 4, colno: 9 });
  p.fire('unhandledrejection', { reason: new Error('later') });
  const [later, first] = logOf(p);
  assert.deepEqual([first.code, later.code], ['RA-A05', 'RA-A02'], 'before RA.started(): a start error');
  assert.deepEqual(first.trail.map(s => s.replace(/^\d+ /, '')), ['shop', 'hall', 'claw']);
  assert.deepEqual(later.trail, first.trail);
  const line = p.RA.asText().split('\n').find(l => l.includes('RA-A05'));
  assert.match(line, /– x is not a function.* – after: shop → hall → claw$/);
  p.RA.started();
  p.fire('error', { message: 'again', error: new Error('again'), filename: 'a/b.js', lineno: 1, colno: 2 });
  assert.match(p.RA.asText().split('\n')[0], /^RA-A01 .* b\.js:1:2 .*– after: shop → hall → claw$/);
});

test('taps are caught in one place: a button\'s id or its data id; a press in the scene is "canvas"; text boxes, the gate and the menu never', () => {
  const p = page();
  p.fire('pointerdown', { target: element('button', { id: 'test' }) });
  p.fire('pointerdown', { target: element('div', { data: { part: 'claw' } }) });
  p.fire('pointerdown', { target: element('button', { classes: ['gr-back'] }) });
  p.fire('pointerdown', { target: element('canvas') });
  p.fire('pointerdown', { target: element('canvas') });
  p.fire('pointerdown', { target: element('div', { id: 'hud' }) });                       // not a button: nothing
  p.fire('pointerdown', { target: element('input', { text: NAME }) });                    // the name box: nothing
  p.fire('pointerdown', { target: element('button', { id: 'gateOk', inside: ['#gate'] }) });
  p.fire('pointerdown', { target: null });
  assert.deepEqual(p.trail().map(s => s.replace(/^\d+ /, '')), ['test', 'claw', 'gr-back', 'canvas ×2']);
});

test('nothing he typed is ever in a trail: not in a tap on the name box, not in a button that shows a name', () => {
  const p = page();
  p.fire('pointerdown', { target: element('input', { id: 'garageName', text: NAME }) });
  p.fire('pointerdown', { target: element('button', { classes: ['gr-card'], text: NAME, data: { act: 'pick' } }) });
  p.RA.report('RA-A01', 'x.js:1:1', new Error('boom'));
  const all = JSON.stringify(logOf(p)) + p.RA.asText();
  assert.ok(!all.includes(NAME) && !all.includes('Leyni'), 'no name anywhere');
  assert.deepEqual(logOf(p)[0].trail.map(s => s.replace(/^\d+ /, '')), ['pick'], 'the card is its data id, never its text');
});

test('the log has its limit and a worst-case size: 40 entries of 30 full-length steps stay under 70 KB, and the save is not touched', () => {
  const p = page();
  p.clock.ms = 9_999_000 * 1000;                                  // a page open for a very long time: long seconds
  for (let i = 0; i < 200; i++) {
    for (let k = 0; k < 40; k++) p.RA.step(`${i}-${k}`.padStart(24, 's'));
    p.RA.report('RA-A01', `${i}`.padEnd(200, 'd'), new Error(`${i}`.padEnd(300, 'm')));
  }
  const log = logOf(p);
  assert.equal(log.length, 40, 'the log keeps the newest 40');
  assert.ok(log.every(e => e.trail.length === 30));
  const size = p.store.get('robotami.errors').length;
  assert.ok(size < 70_000, `worst case ${size} bytes`);
  assert.deepEqual([...p.store.keys()], ['robotami.errors'], 'the trail lives in the log\'s own key');
  console.log(`worst-case error log with trails: ${(size / 1024).toFixed(1)} KB`);
});

test('a log from before the trail still reads, shows, and takes new entries with one', () => {
  const p = page();
  p.store.set('robotami.errors', JSON.stringify([{ code: 'RA-G02', detail: '', msg: '', where: '', n: 2, first: '2027-01-24T10:00:00.000Z', last: '2027-01-24T10:05:00.000Z', build: 'old' }]));
  assert.match(p.RA.asText(), /^RA-G02 ×2 .*\[old\]/);
  assert.ok(!p.RA.asText().includes('after'), 'no trail, nothing made up');
  p.RA.step('shop');
  p.RA.report('RA-G02', '', null);
  assert.equal(logOf(p)[0].n, 3);
  assert.equal(logOf(p)[0].trail, undefined, 'the old entry stays as it was');
  p.RA.report('RA-D01', 'wheel', null);
  assert.deepEqual(logOf(p)[0].trail, ['0 shop']);
});

/** A save with a robot called NAME (he typed it) and two lessons finished. */
function sampleState() {
  const s = freshState();
  s.robots = [{ ...starterRobot(), id: 'r1', name: NAME }];
  return s;
}

const FAIR = [...LESSONS.keys()].find(id => T.lessons[id]?.title === 'Sanngjörn prófun');

test('worth a look: a lesson started 3+ times and not finished, a lesson closed early twice, the same stuck moment, a screen left at once', () => {
  assert.ok(FAIR, 'the lesson "Sanngjörn prófun" exists');
  const name = id => `${T.lessons[id]?.title ?? id} (${id})`;
  const notes = {
    [`lessonStart:${FAIR}`]: [4, '14:00'], [`lessonLeft:${FAIR}-3`]: [2, '14:20'], [`lessonLeft:${FAIR}-5`]: [1, '14:40'],
    'lessonStart:s2-servo': [3, '15:00'], 'lessonDone:s2-servo': [1, '15:20'],          // started 3×, but finished: fine
    'lessonStart:s1-wheels': [2, '15:30'],                                                // only twice: fine
    'heavy:': [3, '16:00'], 'fuse:': [2, '16:10'], 'missed:claw': [2, '16:20'], 'noPower:wheels': [4, '16:30'],
    'quickExit:paint': [3, '17:00'], 'quickExit:garage': [1, '17:10'], 'time:build': [900, '17:20'], 'partOn:claw': [9, '17:30'],
  };
  const lines = worthALook(notes, [], name);
  assert.deepEqual(lines, [
    `${name(FAIR)}: started 4×, not finished that day; closed early 3× (at steps 3, 5)`,
    'used a part with no power (wheels): 4×',
    'Hannes said "too heavy": 3×',
    'let go of parts away from the rings (3 in a row) (claw): 2×',
    'left the paint screen within 10 seconds, 3×',
  ]);
  assert.deepEqual(worthALook({}, [], name), [], 'a quiet day: nothing');
  assert.deepEqual(worthALook({ 'partOn:claw': [5, '10:00'], 'fuse:': [2, '10:00'], 'quickExit:hall': [2, '10:00'] }, [], name), [], 'just below every limit');
});

test('worth a look: a day whose notes are gone is read from its line\'s stuck moments; at most 6 lines', () => {
  const lines = worthALook({}, [['fuse', 3], ['tipped', 2], ['quickExit', 5], ['lessonLeft', 4]], id => id);
  assert.deepEqual(lines, ['the fuse rested (far too much asked): 3×'], 'only what repeats; the screens and lessons need their notes');
  const many = Object.fromEntries(['heavy', 'sag', 'fuse', 'empty', 'hot', 'tipped', 'lean', 'noPower'].map(k => [`${k}:`, [4, '10:00']]));
  assert.equal(worthALook(many, [], id => id).length, 6);
});

test('the report package: each day has its "worth a look" lines, and the errors since the last send carry their trail – no name in either', () => {
  const book = sampleBook();
  Object.assign(book.detail[0].notes, { [`lessonStart:${FAIR}`]: [4, '14:00'], 'heavy:': [3, '14:30'], 'quickExit:paint': [3, '14:40'] });
  const errors = [{ code: 'RA-A01', detail: 'main.js:1:2', msg: 'boom', where: '', n: 1, first: '2027-01-24T10:00:00.000Z', last: '2027-01-24T10:05:00.000Z', build: 'b',
    t: 311, trail: ['41 shop', '44 build', '47 tray', '51 claw', '58 canvas ×3', '60 test'] }];
  const pkg = packageOf({ state: sampleState(), book, diaryPart: null, errors, game: { version: '0.9.9', build: 'b', home: 'robotami' }, now: new Date(2027, 0, 24, 15) });
  const thu = pkg.days.find(d => d.day === '2027-01-21');
  assert.deepEqual(thu.look, [`${T.lessons[FAIR].title} (${FAIR}): started 4×, not finished that day`, 'Hannes said "too heavy": 3×', 'left the paint screen within 10 seconds, 3×']);
  assert.ok(pkg.days.filter(d => d.day !== '2027-01-21').every(d => Array.isArray(d.look)), 'every day has the list');
  assert.deepEqual(pkg.days.find(d => d.day === '2027-01-18').look, [], 'a day with only two "too heavy": nothing');
  assert.deepEqual(pkg.errors[0].trail, errors[0].trail, 'the trail travels with its error line');
  assert.ok(!JSON.stringify(pkg).includes(NAME), 'no name he typed');
  const size = JSON.stringify({ look: pkg.days.map(d => d.look), errors: pkg.errors }).length;
  assert.ok(size < 2000, `trail and look add ${size} bytes to the package`);
});
