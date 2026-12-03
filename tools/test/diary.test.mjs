/* Unit tests for the play diary (src/core/diary.js): notes and their rules, time per screen, the storage (version 2:
   detailed days, day lines, week lines; never the save's key), the upgrade of a version 1 diary (the same minutes and
   stuck moments, no episodes made up, its copy kept 60 days, a broken one emptied), the size of a year, the learning
   watcher fed through the diary, the file, and its part of the grown-up's backup file (each part loaded on its own).
   Run: node --test tools/test/diary.test.mjs */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../src/parts/index.js';
import { createDiary, KINDS, robotChange, diaryFile, diaryPart, upgradeDiary, countsOf, mondayOf } from '../../src/core/diary.js';
import { backupText, readBackup, freshState, upgrade } from '../../src/core/save.js';
import { robotFacts } from '../../src/workshop/facts.js';
import { buildRobot } from '../../src/parts/build.js';
import { starterRobot } from '../../src/parts/starter.js';
import { removeWire, addWire } from '../../src/workshop/edit.js';
import { T } from '../../src/text/is.js';

const KEY = 'test.diary';

/** A localStorage stand-in. `fail` makes every write throw, like a full or blocked storage. */
function fakeStorage(init = {}, fail = false) {
  const m = new Map(Object.entries(init));
  return {
    getItem: k => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { if (fail) throw new Error('QuotaExceededError'); m.set(k, String(v)); },
    removeItem: k => { m.delete(k); },
    map: m,
  };
}

/**
 * A diary on a fake storage with a clock the test moves: { diary, storage, clock: { at (a Date), pass(seconds) },
 * waiting (the delayed writes not run yet), run() → runs them, stored() → what is in the storage now }.
 */
function setup(init = {}, fail = false) {
  const storage = fakeStorage(init, fail), waiting = [];
  const clock = { at: new Date(2026, 11, 2, 14, 0, 0), pass(s) { this.at = new Date(this.at.getTime() + s * 1000); } };
  const diary = createDiary({ storage, key: KEY, now: () => clock.at, later: fn => waiting.push(fn) });
  return {
    diary, storage, clock, waiting,
    run() { for (const fn of waiting.splice(0)) fn(); },
    stored: () => JSON.parse(storage.map.get(KEY) ?? 'null'),
  };
}


test('a note is dated, and the same note again that day only raises its count', () => {
  const { diary, clock } = setup();
  diary.note('partOn', 'arm-short');
  clock.pass(300);
  diary.note('partOn', 'arm-short');
  diary.note('partOn', 'claw');
  assert.deepEqual(diary.book().detail, [{ day: '2026-12-02', notes: { 'partOn:arm-short': [2, '14:05'], 'partOn:claw': [1, '14:05'] } }]);
  clock.pass(24 * 3600);
  diary.note('paint');
  assert.deepEqual(diary.book().detail.map(d => d.day), ['2026-12-02', '2026-12-03']);
  assert.deepEqual(diary.book().detail[1].notes, { 'paint:': [1, '14:05'] });
});

test('an unknown kind and an amount under 1 are not noted; a sum adds up', () => {
  const { diary } = setup();
  diary.note('nonsense');
  diary.note('squares', '', 0);
  assert.deepEqual(diary.book().detail, []);
  diary.note('squares', '', 12);
  diary.note('squares', '', 7.6);
  assert.equal(diary.book().detail[0].notes['squares:'][0], 20);
});

test('a detail is cut down to an id: nothing typed can get in whole', () => {
  const { diary } = setup();
  diary.note('gift', 'Some Name <b>, a town and more and more and more');
  const [key] = Object.keys(diary.book().detail[0].notes);
  assert.match(key, /^gift:[A-Za-z0-9-]{0,24}$/);
});

test('writes are batched: many notes, one write a moment later; pause writes at once', () => {
  const { diary, storage, waiting, run, stored } = setup();
  let writes = 0;
  const set = storage.setItem;
  storage.setItem = (k, v) => { writes++; set(k, v); };
  for (let i = 0; i < 50; i++) diary.note('undo');
  assert.equal(waiting.length, 1);
  assert.equal(writes, 0);
  run();
  assert.equal(writes, 1);
  assert.equal(stored().detail[0].notes['undo:'][0], 50);
  diary.note('paint');
  diary.pause();
  assert.equal(writes, 2);
  assert.equal(stored().detail[0].notes['paint:'][0], 1);
});

test('it stays small: 7 days in detail, 60 different notes a day (the rest counted as "more"); a year of play is small', () => {
  const { diary, clock, run, storage } = setup();
  for (let d = 0; d < 10; d++) {
    for (let i = 0; i < 100; i++) diary.note('partOn', `${i}-a-very-long-part-id-number`, 99999);
    clock.pass(24 * 3600);
  }
  run();
  const days = diary.book().detail;
  assert.equal(days.length, 7);
  assert.equal(days.at(-1).day, '2026-12-11');
  assert.equal(Object.keys(days[0].notes).length, 61);
  assert.equal(days[0].notes['more:'][0], 99999);

  // a year of busy play (45 minutes, parts, Hannes's lines in the hall, a drive, a fix) on 4 days a week: under 30 KB;
  // the same every single day of the year stays well under 50 KB
  for (const [days, most] of [[[0, 2, 5, 6], 30_000], [[0, 1, 2, 3, 4, 5, 6], 50_000]]) {
    const year = setup(), robot = starterRobot(), facts = robotFacts(buildRobot(robot, () => {}));
    const cutFacts = robotFacts(buildRobot(removeWire(robot, 3, 1), () => {}));
    for (let d = 0; d < 365; d++, year.clock.pass(24 * 3600)) {
      if (!days.includes(d % 7)) continue;
      const y = year.diary;
      y.note('session');
      y.opened('shop'); y.opened('build');
      for (const id of ['arm-short', 'claw', 'servo-disk', 'mover-caster']) y.note('partOn', id);
      y.note('paint', '', 4); y.note('undo', '', 3); y.note('missed', 'claw'); y.note('missed', 'claw'); y.note('missed', 'claw');
      y.closed('build'); y.opened('wires');
      y.robot('r1', facts, 'show');
      y.robot('r1', cutFacts, 'change');
      y.closed('wires'); y.closed('shop'); y.opened('hall');
      for (const key of ['noPowerWheels', 'tipped', 'tooHeavy', 'tooHeavyLong', 'powerSag']) { y.said(key); y.shown(key); }
      y.drive('r1', { seconds: 600, lift: 30 });
      y.closed('hall'); y.opened('shop'); y.opened('wires');
      y.robot('r1', facts, 'change');
      y.closed('wires'); y.closed('shop');
    }
    year.run();
    const size = year.storage.map.get(KEY).length, book = year.diary.book();
    console.log(`  a year of play on ${days.length} days a week: ${size} characters (${book.days.length} day lines, ${book.weeks.length} week lines)`);
    assert.ok(size < most, `${size} characters`);
    assert.ok(book.weeks.length >= 38 && book.weeks.every(w => /^\d{4}-\d\d-\d\d$/.test(w.w) && w.n <= days.length && w.s === w.n));
    assert.deepEqual(book.days.at(-1).ep.map(e => e.slice(0, 2)), [['wire', 'fixed'], ['balance', 'met'], ['armLoad', 'met'], ['powerShare', 'met']],
      'a day line keeps the episodes of its day');
  }
});

test('three misses in a row make one note; a part that lands starts the row again', () => {
  const { diary } = setup();
  diary.note('missed', 'arm-short');
  diary.note('missed', 'arm-short');
  diary.ok('missed');
  diary.note('missed', 'claw');
  diary.note('missed', 'claw');
  assert.deepEqual(diary.book().detail, []);
  diary.note('missed', 'claw');
  assert.deepEqual(Object.keys(diary.book().detail[0].notes), ['missed:claw']);
  diary.note('missed', 'claw');
  assert.equal(diary.book().detail[0].notes['missed:claw'][0], 1);
});

test('an undo storm is 4 undos within 20 seconds, not 4 spread out', () => {
  const { diary, clock } = setup();
  for (let i = 0; i < 6; i++) { diary.note('undoStorm'); clock.pass(8); }
  assert.deepEqual(diary.book().detail, []);
  clock.pass(60);
  for (let i = 0; i < 4; i++) { diary.note('undoStorm'); clock.pass(3); }
  assert.equal(diary.book().detail[0].notes['undoStorm:'][0], 1);
});

test('screens: time is counted while playing, and a screen left within 10 s is noted (never the shop)', () => {
  const { diary, clock } = setup();
  diary.opened('shop');
  assert.equal(diary.screen, 'shop');
  clock.pass(4);
  diary.opened('build');
  assert.equal(diary.screen, 'build');
  clock.pass(6);
  diary.closed('build');
  diary.opened('paint');
  clock.pass(60);
  diary.pause();                       // the iPad is put down …
  clock.pass(3600);
  diary.resume();                      // … and picked up an hour later
  clock.pass(30);
  diary.closed('paint');
  diary.closed('shop');
  diary.opened('hall');
  clock.pass(120);
  diary.closed('hall');
  diary.closed('hall');                // (closing what isn't open does nothing)
  const notes = diary.book().detail[0].notes;
  assert.equal(notes['time:build'][0], 6);
  assert.equal(notes['time:paint'][0], 90);
  assert.equal(notes['time:shop'][0], 100);
  assert.equal(notes['time:hall'][0], 120);
  assert.deepEqual(Object.keys(notes).filter(k => k.startsWith('quickExit')), ['quickExit:build']);
  assert.equal(diary.screen, '');
});

test('what Hannes says: the lines that are signs are noted, the others are not', () => {
  const { diary } = setup();
  const lines = ['hello', 'tooHeavy', 'noPowerWheels', 'noPowerWheels', 'tipped', 'goal', 'dance', 'nameNew', 'ports', 'powerBack'];
  for (const key of lines) diary.said(key);
  assert.deepEqual(diary.book().detail[0].notes, {
    'heavy:': [1, '14:00'], 'noPower:wheels': [2, '14:00'], 'tipped:': [1, '14:00'], 'goal:': [1, '14:00'],
    'dance:': [1, '14:00'], 'robotNamed:': [1, '14:00'], 'told:ports': [1, '14:00'],
  });
});

test('a robot change is noted as parts, wires or paint – and never its name', () => {
  const car = { id: 'r1', name: 'Leyninafn', parts: [{ n: 1, part: 'chassis-car3' }, { n: 2, part: 'servo-disk', on: [1, 'top'] }], wires: [] };
  const arms = { ...car, parts: [...car.parts, { n: 3, part: 'arm-short', on: [2, 'disk'] }, { n: 4, part: 'arm-short', on: [1, 'left'] }] };
  assert.deepEqual(robotChange(car, arms), [['partOn', 'arm-short', 2]]);
  assert.deepEqual(robotChange(arms, car), [['partOff', 'arm-short', 2]]);
  assert.deepEqual(robotChange(car, { ...car, wires: [{ from: 1, to: 2 }] }), [['wire', '', 1]]);
  assert.deepEqual(robotChange({ ...car, wires: [{ from: 1, to: 2 }] }, car), [['wireOff', '', 1]]);
  assert.deepEqual(robotChange(car, { ...car, parts: car.parts.map(p => ({ ...p, paint: { main: 'ruby' } })) }), [['paint', '', 1]]);
  assert.deepEqual(robotChange(car, { ...car, name: 'Annað', parts: car.parts.map(p => ({ ...p, turn: 1 })) }), []);
  const { diary, run, storage } = setup();
  diary.change(car, arms);
  run();
  assert.equal(diary.book().detail[0].notes['partOn:arm-short'][0], 2);
  assert.ok(!storage.map.get(KEY).includes('Leyninafn'));
});

test('a broken diary is just emptied; damaged days and notes are left out', () => {
  for (const raw of ['{oops', '[]', '"text"', '{"days":7}', 'null']) {
    const { diary } = setup({ [KEY]: raw });
    assert.deepEqual(diary.book().detail, []);
    diary.note('paint');
    assert.equal(diary.book().detail.length, 1);
  }
  const notes = { 'paint:': [3, '10:00'], 'bad key!': [1, '10:00'], 'undo:': 'many', 'wire:': [0, '10:00'], 'goal:': [2, 'late'], 'future:x-1': [2.7, '11:30'] };
  const { diary } = setup({ [KEY]: JSON.stringify({ v: 1, days: [null, { day: 'yesterday', notes: {} }, { day: '2026-11-30' }, { day: '2026-12-01', notes }] }) });
  assert.deepEqual(diary.book().detail, [{ day: '2026-12-01', notes: { 'paint:': [3, '10:00'], 'future:x-1': [2, '11:30'] } }]);
});

test('a storage that refuses is no problem: the diary carries on until the page closes', () => {
  const { diary, run } = setup({}, true);
  diary.note('paint');
  run();
  diary.pause();
  assert.equal(diary.book().detail[0].notes['paint:'][0], 1);
  const loose = createDiary();           // no storage at all (the tests of other files)
  loose.note('paint');
  assert.equal(loose.book().detail.length, 1);
});

test('the diary writes only its own key, and reads it again after a restart', () => {
  const { diary, run, storage } = setup({ 'robotami.v1': '{"version":1}' });
  diary.note('gift', 'gift-ice');
  run();
  assert.deepEqual([...storage.map.keys()].sort(), ['robotami.v1', KEY].sort());
  assert.equal(storage.map.get('robotami.v1'), '{"version":1}');
  const again = createDiary({ storage, key: KEY, later: () => {} });
  assert.deepEqual(again.book().detail, diary.book().detail);
});

test('clear empties it, in the storage too, and the copy of an old diary with it', () => {
  const { diary, run, stored, storage } = setup({ [KEY]: JSON.stringify(V1) });
  diary.note('paint');
  run();
  assert.ok(storage.map.has(KEY + '.v1'));
  diary.clear();
  assert.deepEqual([diary.book().detail, diary.book().ideas], [[], {}]);
  assert.deepEqual([stored().detail, stored().days], [[], []]);
  assert.ok(!storage.map.has(KEY + '.v1'));
});

test('a day\'s counts for its line: minutes per room (the workshop without its modes), sessions, robots made, the stuck moments most first', () => {
  const c = countsOf({
    'session:': [2, '14:00'], 'time:shop': [1290, '14:40'], 'time:hall': [505, '14:50'], 'time:build': [600, '14:30'], 'time:wires': [100, '14:31'],
    'partOn:arm-short': [2, '14:10'], 'robotNew:': [1, '14:12'], 'robotCopy:': [1, '14:13'],
    'missed:claw': [1, '14:11'], 'noPower:wheels': [4, '14:45'], 'noPower:servo': [1, '14:45'], 'quickExit:wires': [2, '14:20'], 'heavy:': [3, '14:46'],
  });
  assert.deepEqual(c, { min: { build: 10, hall: 8, wires: 2, shop: 10 }, s: 2, robots: 2, hard: [['noPower', 5], ['heavy', 3], ['quickExit', 2], ['missed', 1]] });
});

test('every kind has a meaning in English and a sentence in Icelandic (time and session are shown as numbers)', () => {
  for (const [kind, k] of Object.entries(KINDS)) {
    assert.ok(['stuck', 'made', 'time'].includes(k.group) && k.about.length > 10, kind);
    assert.match(kind, /^[A-Za-z]{1,12}$/);
    // a sentence, or a [one, many] pair for a kind that counts (src/text/count.js)
    if (kind !== 'time' && kind !== 'session') assert.ok([T.diary.kinds[kind]].flat().every(t => typeof t === 'string' && t.length), kind);
  }
  for (const kind of Object.keys(T.diary.kinds)) assert.ok(KINDS[kind], kind);
});

// a version 1 diary as the 0.3.6–0.3.9 game kept it (the sample of tools/shot.mjs, and two older days)
const V1 = { v: 1, days: [
  { day: '2026-08-03', notes: { 'session:': [1, '10:00'], 'time:shop': [300, '10:05'], 'partOn:claw': [1, '10:02'], 'fuse:': [2, '10:04'] } },
  { day: '2026-11-20', notes: { 'session:': [1, '16:00'], 'time:shop': [120, '16:02'], 'paint:': [1, '16:01'] } },
  { day: '2026-11-30', notes: { 'session:': [1, '16:02'], 'time:shop': [540, '16:12'], 'time:hall': [260, '16:16'], 'partOn:arm-short': [1, '16:05'], 'squares:': [84, '16:16'], 'dance:': [2, '16:15'], 'tipped:': [1, '16:14'] } },
  { day: '2026-12-01', notes: {
    'session:': [2, '17:40'], 'time:shop': [1310, '18:05'], 'time:hall': [505, '18:10'], 'time:build': [640, '17:58'], 'time:wires': [14, '18:00'],
    'partOn:servo-disk': [1, '17:44'], 'partOn:arm-long': [2, '17:47'], 'partOn:claw': [1, '17:50'], 'partOff:arm-long': [1, '17:52'], 'wire:': [2, '18:01'],
    'paint:': [6, '17:56'], 'undo:': [7, '17:53'], 'robotNew:': [1, '17:41'], 'robotNamed:': [1, '17:42'], 'squares:': [143, '18:10'], 'goal:': [1, '18:08'],
    'missed:claw': [2, '17:49'], 'undoStorm:': [1, '17:53'], 'quickExit:wires': [2, '18:00'], 'noPower:servo': [3, '18:06'], 'heavy:': [2, '18:07'],
    'armLimit:up': [1, '18:07'], 'told:ports': [1, '17:51'], 'helpAgain:build': [1, '17:48'],
  } },
] };

/** Minutes (whole, as the lines keep them) and stuck moments summed over day and week lines. */
function totals(book) {
  const t = { min: 0, hard: 0 };
  for (const l of [...book.days, ...book.weeks]) { t.min += Object.values(l.min).reduce((a, b) => a + b, 0); t.hard += l.hard.reduce((a, [, n]) => a + n, 0); }
  return t;
}

test('a version 1 diary is upgraded: copied first, the same minutes and stuck moments, no episodes made up, the ideas met', () => {
  const { diary, storage, run, stored } = setup({ [KEY]: JSON.stringify(V1) });
  const book = diary.book();
  run();
  assert.equal(storage.map.get(KEY + '.v1'), JSON.stringify(V1), 'the old diary is copied, as it was');
  assert.equal(stored().v, 2);
  assert.deepEqual(book.detail.map(d => d.day), ['2026-08-03', '2026-11-20', '2026-11-30', '2026-12-01'], 'the newest days stay in detail');
  assert.deepEqual(book.days.map(l => l.d), ['2026-11-20', '2026-11-30', '2026-12-01'], 'a line for each day of the last 13 weeks …');
  assert.deepEqual(book.weeks.map(w => [w.w, w.n, w.hard]), [['2026-08-03', 1, [['fuse', 2]]]], '… and the older one in its week');
  const want = { min: 0, hard: 0 };
  for (const day of V1.days) {
    const c = countsOf(day.notes);
    want.min += Object.values(c.min).reduce((a, b) => a + b, 0);
    want.hard += c.hard.reduce((a, [, n]) => a + n, 0);
  }
  assert.deepEqual(totals(book), want, 'the same minutes and stuck moments');
  assert.deepEqual(book.days.at(-1).min, { build: 11, hall: 8, shop: 11 });
  assert.ok(book.days.every(l => l.old === 1 && l.ep.length === 0), 'old days: counts only, no episodes');
  assert.deepEqual(book.days.map(l => l.new), [[], ['arm-short'], ['servo-disk', 'arm-long']], 'part ids used for the first time, in day order (the claw was first used in August)');
  assert.deepEqual(book.ideas, { powerShare: ['2026-08-03', '', ''], balance: ['2026-11-30', '', ''], wire: ['2026-12-01', '', ''], armLoad: ['2026-12-01', '', ''] },
    'the ideas he met, on the day he met them – none solved');
  assert.equal(diary.old(), JSON.stringify(V1), 'the file can carry the old diary while its copy is kept');
});

test('upgrading is idempotent and safe: v2 read twice is the same, garbage is an empty diary, the copy is never overwritten', () => {
  const once = upgradeDiary(V1, '2026-12-02'), twice = upgradeDiary(JSON.parse(JSON.stringify(once)), '2026-12-02');
  assert.deepEqual(twice, once);
  assert.deepEqual(upgradeDiary(JSON.parse(JSON.stringify(twice)), '2026-12-02'), once);
  for (const junk of [null, 7, 'text', [], { v: 2, days: 'x', detail: {}, ideas: [], open: [{ k: 1 }], weeks: [null] }, { days: [{ day: 3 }] }]) {
    const book = upgradeDiary(junk, '2026-12-02');
    assert.deepEqual([book.detail, book.days, book.weeks, book.open, book.seen, book.ideas], [[], [], [], [], [], {}], JSON.stringify(junk));
  }
  const { diary, storage, run } = setup({ [KEY]: '{oops', [KEY + '.v1']: 'the first copy' });
  diary.note('paint');
  run();
  assert.equal(storage.map.get(KEY + '.v1'), 'the first copy', 'an earlier copy is left as it is');
  assert.equal(JSON.parse(storage.map.get(KEY)).v, 2);
});

test('the copy of the old diary goes after 60 days', () => {
  const { diary, clock, storage, run } = setup({ [KEY]: JSON.stringify(V1) });
  diary.note('paint');
  run();
  clock.pass(61 * 24 * 3600);
  const later = createDiary({ storage, key: KEY, now: () => clock.at, later: fn => fn() });
  later.note('paint');
  assert.ok(!storage.map.has(KEY + '.v1'));
  assert.equal(later.old(), null);
  assert.equal(mondayOf('2026-12-06'), '2026-11-30');
  assert.equal(mondayOf('2026-11-30'), '2026-11-30');
});

test('the learning watcher through the diary: a robot, a line in the hall, a fix – in today\'s line, kept after a restart', () => {
  const { diary, run, storage } = setup();
  const cut = removeWire(starterRobot(), 3, 1);
  diary.robot('starter', robotFacts(buildRobot(cut, () => {})), 'show');
  diary.opened('hall');
  diary.said('noPowerWheels');
  diary.closed('hall');
  diary.drive('starter', { seconds: 5, lift: 0 });
  diary.robot('r1', robotFacts(buildRobot(addWire(cut, 3, 1), () => {})), 'change');
  run();
  const again = createDiary({ storage, key: KEY, later: () => {} }).book();
  assert.deepEqual(again.days.at(-1).ep, [['wire', 'fixed', 'wired', 0, '', '', 'noPowerWheels']], 'fixed – no hint: the line was said but not shown');
  assert.deepEqual(again.ideas.wire, ['2026-12-02', '2026-12-02', '']);
  assert.ok(again.days.at(-1).hard.some(([k]) => k === 'noPower'));
});

test('the file: everything kept, the old diary while it is kept, the kinds explained', () => {
  const { diary } = setup({ [KEY]: JSON.stringify(V1) });
  diary.note('paint');
  const file = JSON.parse(diaryFile(diary.book(), diary.old(), '0.3.9', new Date('2026-12-02T15:00:00Z')));
  assert.deepEqual(Object.keys(file), ['game', 'savedAt', 'version', 'v', 'detail', 'days', 'weeks', 'ideas', 'open', 'seen', 'v1', 'before', 'kinds']);
  assert.equal(file.game, 'robotami-diary');
  assert.deepEqual(file.before, V1);
  assert.equal(file.kinds.missed, KINDS.missed.about);
  assert.ok('paint:' in file.detail.at(-1).notes);
});

test('open for the lessons: a skill with a range, a new outcome and a flag for how he worked are kept as they are', () => {
  const stored = { v: 2, days: [{ d: '2027-03-01', ep: [['plus.20', 'lesson', '', 1, 'hy', '', ''], ['loop', 'known', '', 0, 't', '', '']] }],
    ideas: { 'plus.20': ['2027-02-01', '2027-03-01', ''] }, open: [{ k: 'minus.cross10', r: '', d: '2027-03-01', b: { n: 3 } }] };
  const book = upgradeDiary(stored, '2027-03-02');
  assert.deepEqual(book.days[0].ep, stored.days[0].ep);
  assert.deepEqual(book.ideas, stored.ideas);
  assert.equal(book.open[0].k, 'minus.cross10');
  assert.deepEqual(upgradeDiary(JSON.parse(JSON.stringify(book)), '2027-03-02'), book);
});

/** A save with something in it: a robot, a setting and an opened gift. */
function someState() {
  const state = freshState();
  Object.assign(state, { robots: [starterRobot()], gifts: { opened: ['dec-12'] } });
  state.settings.volume = 0.4;
  return state;
}

/** The diary as a backup file carries it (the grown-up menu's backup). */
const partOf = (diary, now = new Date('2026-12-02T15:00:00Z')) => diaryPart(diary.book(), diary.old(), '0.3.9', now);

/** What a device's diary keeps, as text (to see that nothing changed). */
const kept = (diary, storage) => JSON.stringify([diary.book(), [...storage.map.entries()]]);

test('the backup carries the save and Námsferill: loaded on another device, both are as they were', () => {
  const a = setup();
  a.diary.note('partOn', 'claw');
  a.diary.note('squares', '', 40);
  const state = someState(), text = backupText(state, partOf(a.diary));
  const b = setup();
  b.diary.note('paint');                                           // the other device's own diary, replaced by the file's
  const backup = readBackup(text);
  assert.deepEqual(backup.state, upgrade(state), 'the save, as it was');
  assert.equal(b.diary.restore(backup.diary), true);
  assert.deepEqual(b.diary.book(), a.diary.book(), 'Námsferill, as it was');
  assert.deepEqual(b.stored().detail, a.diary.book().detail, 'and written down on the new device at once');
});

test('an old backup (no Námsferill part) loads its save exactly as before, and has no diary part to load', () => {
  const state = someState();
  const old = JSON.stringify({ game: 'robotami-backup', savedAt: '2026-11-30T10:00:00.000Z', state }, null, 1);   // as 0.3.9 wrote it
  assert.deepEqual(readBackup(old), { state: upgrade(state), diary: null });
  assert.equal(backupText(state, null, new Date('2026-11-30T10:00:00Z')), old, 'without a diary the file is the same as before');
});

test('a damaged Námsferill part never touches the save, and leaves the diary as it was', () => {
  const from = setup(), state = someState();
  from.diary.note('partOn', 'claw');
  const good = partOf(from.diary);
  for (const part of ['text', 7, [], { ...good, game: 'other' }, { ...good, v: 3 }, { ...good, v: '2' }, (({ v, ...rest }) => rest)(good)]) {
    const backup = readBackup(backupText(state, part));
    assert.deepEqual(backup.state, upgrade(state), `the save loads: ${JSON.stringify(part).slice(0, 40)}`);
    const { diary, storage } = setup();
    diary.note('paint');
    const before = kept(diary, storage);
    assert.equal(diary.restore(backup.diary), false, 'the part is refused');
    assert.equal(kept(diary, storage), before, 'and the diary is just as it was');
  }
  const backup = readBackup(backupText(state, { game: 'robotami-diary', v: 2, days: 'cut', detail: good.detail }));
  assert.deepEqual(backup.state, upgrade(state), 'a part damaged inside still leaves the save whole');
  const { diary } = setup();
  assert.equal(diary.restore(backup.diary), true, 'and what can be read of it is loaded, field by field');
  assert.ok(good.detail.length === 1 && good.days.length === 1);
  assert.deepEqual([diary.book().days, diary.book().detail], [[], good.detail], 'the cut day lines are left out, the notes kept');
});

test('a Námsferill part from an older storage version goes through upgradeDiary', () => {
  const { diary } = setup();
  assert.equal(diary.restore({ game: 'robotami-diary', savedAt: '2026-12-01T18:00:00.000Z', version: '0.3.6', ...V1 }), true);
  const book = diary.book();
  assert.deepEqual(book, { ...upgradeDiary(V1, '2026-12-02'), v1: '' }, 'the same as a version 1 diary upgraded on this device');
  assert.ok(book.days.every(l => l.old === 1 && l.ep.length === 0), 'old days: counts only');
  assert.equal(diary.old(), null, 'no copy of the old diary is claimed on this device');
});
