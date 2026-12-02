/* Unit tests for the play diary (src/core/diary.js). Run: node --test tools/test/diary.test.mjs */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDiary, KINDS, robotChange, summary, sentences, rawText, diaryFile } from '../../src/core/diary.js';
import { T } from '../../src/text/is.js';

const KEY = 'test.diary';

/** A localStorage stand-in. `fail` makes every write throw, like a full or blocked storage. */
function fakeStorage(init = {}, fail = false) {
  const m = new Map(Object.entries(init));
  return {
    getItem: k => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { if (fail) throw new Error('QuotaExceededError'); m.set(k, String(v)); },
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

/** The word for a diary detail, as the grown-up menu finds it. */
const name = d => T.diary.what[d] ?? T.parts[d] ?? T.hannesSays[d] ?? T.gifts[d] ?? d;

test('a note is dated, and the same note again that day only raises its count', () => {
  const { diary, clock } = setup();
  diary.note('partOn', 'arm-short');
  clock.pass(300);
  diary.note('partOn', 'arm-short');
  diary.note('partOn', 'claw');
  assert.deepEqual(diary.days(), [{ day: '2026-12-02', notes: { 'partOn:arm-short': [2, '14:05'], 'partOn:claw': [1, '14:05'] } }]);
  clock.pass(24 * 3600);
  diary.note('paint');
  assert.deepEqual(diary.days().map(d => d.day), ['2026-12-02', '2026-12-03']);
  assert.deepEqual(diary.days()[1].notes, { 'paint:': [1, '14:05'] });
});

test('an unknown kind and an amount under 1 are not noted; a sum adds up', () => {
  const { diary } = setup();
  diary.note('nonsense');
  diary.note('squares', '', 0);
  assert.deepEqual(diary.days(), []);
  diary.note('squares', '', 12);
  diary.note('squares', '', 7.6);
  assert.equal(diary.days()[0].notes['squares:'][0], 20);
});

test('a detail is cut down to an id: nothing typed can get in whole', () => {
  const { diary } = setup();
  diary.note('gift', 'Some Name <b>, a town and more and more and more');
  const [key] = Object.keys(diary.days()[0].notes);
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
  assert.equal(stored().days[0].notes['undo:'][0], 50);
  diary.note('paint');
  diary.pause();
  assert.equal(writes, 2);
  assert.equal(stored().days[0].notes['paint:'][0], 1);
});

test('it stays small: 60 days, 60 different notes a day (the rest counted as "more")', () => {
  const { diary, clock, run, storage } = setup();
  for (let d = 0; d < 80; d++) {
    for (let i = 0; i < 100; i++) diary.note('partOn', `${i}-a-very-long-part-id-number`, 99999);
    clock.pass(24 * 3600);
  }
  run();
  const days = diary.days();
  assert.equal(days.length, 60);
  assert.equal(days.at(-1).day, '2027-02-19');
  assert.equal(Object.keys(days[0].notes).length, 61);
  assert.equal(days[0].notes['more:'][0], 99999);
  assert.ok(storage.map.get(KEY).length < 220_000, `${storage.map.get(KEY).length} characters`);
});

test('three misses in a row make one note; a part that lands starts the row again', () => {
  const { diary } = setup();
  diary.note('missed', 'arm-short');
  diary.note('missed', 'arm-short');
  diary.ok('missed');
  diary.note('missed', 'claw');
  diary.note('missed', 'claw');
  assert.deepEqual(diary.days(), []);
  diary.note('missed', 'claw');
  assert.deepEqual(Object.keys(diary.days()[0].notes), ['missed:claw']);
  diary.note('missed', 'claw');
  assert.equal(diary.days()[0].notes['missed:claw'][0], 1);
});

test('an undo storm is 4 undos within 20 seconds, not 4 spread out', () => {
  const { diary, clock } = setup();
  for (let i = 0; i < 6; i++) { diary.note('undoStorm'); clock.pass(8); }
  assert.deepEqual(diary.days(), []);
  clock.pass(60);
  for (let i = 0; i < 4; i++) { diary.note('undoStorm'); clock.pass(3); }
  assert.equal(diary.days()[0].notes['undoStorm:'][0], 1);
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
  const notes = diary.days()[0].notes;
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
  assert.deepEqual(diary.days()[0].notes, {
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
  assert.equal(diary.days()[0].notes['partOn:arm-short'][0], 2);
  assert.ok(!storage.map.get(KEY).includes('Leyninafn'));
});

test('a broken diary is just emptied; damaged days and notes are left out', () => {
  for (const raw of ['{oops', '[]', '"text"', '{"days":7}', 'null']) {
    const { diary } = setup({ [KEY]: raw });
    assert.deepEqual(diary.days(), []);
    diary.note('paint');
    assert.equal(diary.days().length, 1);
  }
  const notes = { 'paint:': [3, '10:00'], 'bad key!': [1, '10:00'], 'undo:': 'many', 'wire:': [0, '10:00'], 'goal:': [2, 'late'], 'future:x-1': [2.7, '11:30'] };
  const { diary } = setup({ [KEY]: JSON.stringify({ v: 1, days: [null, { day: 'yesterday', notes: {} }, { day: '2026-11-30' }, { day: '2026-12-01', notes }] }) });
  assert.deepEqual(diary.days(), [{ day: '2026-12-01', notes: { 'paint:': [3, '10:00'], 'future:x-1': [2, '11:30'] } }]);
});

test('a storage that refuses is no problem: the diary carries on until the page closes', () => {
  const { diary, run } = setup({}, true);
  diary.note('paint');
  run();
  diary.pause();
  assert.equal(diary.days()[0].notes['paint:'][0], 1);
  const loose = createDiary();           // no storage at all (the tests of other files)
  loose.note('paint');
  assert.equal(loose.days().length, 1);
});

test('the diary writes only its own key, and reads it again after a restart', () => {
  const { diary, run, storage } = setup({ 'robotami.v1': '{"version":1}' });
  diary.note('gift', 'gift-ice');
  run();
  assert.deepEqual([...storage.map.keys()].sort(), ['robotami.v1', KEY].sort());
  assert.equal(storage.map.get('robotami.v1'), '{"version":1}');
  const again = createDiary({ storage, key: KEY, later: () => {} });
  assert.deepEqual(again.days(), diary.days());
});

test('clear empties it, in the storage too', () => {
  const { diary, run, stored } = setup();
  diary.note('paint');
  run();
  diary.clear();
  assert.deepEqual(diary.days(), []);
  assert.deepEqual(stored().days, []);
});

test('the summary of a day: minutes per place, what he made, the top stuck moments first', () => {
  const day = { day: '2026-12-02', notes: {
    'session:': [2, '14:00'], 'time:shop': [1290, '14:40'], 'time:hall': [505, '14:50'], 'time:build': [600, '14:30'],
    'partOn:arm-short': [2, '14:10'], 'squares:': [143, '14:50'], 'robotNamed:': [1, '14:12'],
    'missed:claw': [1, '14:11'], 'noPower:wheels': [4, '14:45'], 'quickExit:wires': [2, '14:20'], 'told:ports': [1, '14:21'],
    'heavy:': [3, '14:46'], 'tipped:': [1, '14:47'], 'undoStorm:': [1, '14:22'],
  } };
  const s = summary(day);
  assert.equal(s.sessions, 2);
  assert.deepEqual(s.minutes, { shop: 22, hall: 8 });
  assert.deepEqual(s.made, [['partOn', 'arm-short', 2], ['squares', '', 143], ['robotNamed', '', 1]]);
  assert.equal(s.stuck.length, 5);
  assert.deepEqual(s.stuck.slice(0, 3), [['noPower', 'wheels', 4], ['heavy', '', 3], ['quickExit', 'wires', 2]]);
  const text = sentences(s, T.diary, name);
  assert.equal(text.played, 'Verkstæði 22 mín. · Prófunarsalur 8 mín.');
  assert.deepEqual(text.made, ['Setti á: Stuttur armur ×2', 'Ók 143 reiti', 'Gaf vélmenni nafn']);
  assert.equal(text.stuck[0], 'Vantaði rafmagn: hjólin ×4');
  assert.equal(text.stuck[2], 'Fór strax út aftur (innan 10 sekúndna): Víra ×2');
  for (const line of [...text.made, ...text.stuck]) assert.ok(!/[{}]/.test(line), line);
});

test('every kind has a meaning in English and a sentence in Icelandic (time and session are shown as numbers)', () => {
  for (const [kind, k] of Object.entries(KINDS)) {
    assert.ok(['stuck', 'made', 'time'].includes(k.group) && k.about.length > 10, kind);
    assert.match(kind, /^[A-Za-z]{1,12}$/);
    if (kind !== 'time' && kind !== 'session') assert.equal(typeof T.diary.kinds[kind], 'string', kind);
  }
  for (const kind of Object.keys(T.diary.kinds)) assert.ok(KINDS[kind], kind);
});

test('the raw list and the file: newest day first, the kinds explained, nothing but the diary in it', () => {
  const days = [{ day: '2026-12-01', notes: { 'paint:': [3, '10:00'] } }, { day: '2026-12-02', notes: { 'missed:claw': [1, '14:11'], 'undo:': [2, '14:12'] } }];
  assert.equal(rawText(days), '2026-12-02 14:11  missed:claw\n2026-12-02 14:12  undo ×2\n2026-12-01 10:00  paint ×3');
  const file = JSON.parse(diaryFile(days, '0.3.5', new Date('2026-12-02T15:00:00Z')));
  assert.deepEqual(Object.keys(file), ['game', 'savedAt', 'version', 'days', 'kinds']);
  assert.equal(file.game, 'robotami-diary');
  assert.deepEqual(file.days, days);
  assert.equal(file.kinds.missed, KINDS.missed.about);
});
