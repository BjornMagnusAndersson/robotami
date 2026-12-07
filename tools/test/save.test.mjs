/* Unit tests for saving (src/core/save.js). Run: npm test (or node --test tools/test/). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KEY, freshState, upgrade, createStore, backupText, readBackup } from '../../src/core/save.js';

/** A localStorage stand-in. `fail` makes every write throw, like a full or blocked storage. */
function fakeStorage(init = {}, fail = false) {
  const m = new Map(Object.entries(init));
  return {
    getItem: k => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { if (fail) throw new Error('QuotaExceededError'); m.set(k, String(v)); },
    map: m,
  };
}

/** A reporter that remembers the codes it was given. */
function recorder() { const codes = []; const r = (code) => codes.push(code); r.codes = codes; return r; }

test('a fresh game starts with defaults', () => {
  const store = createStore(fakeStorage(), recorder());
  assert.deepEqual(store.load(), freshState());
});

test('save then load gives the same state, and loading writes the backup copy', () => {
  const st = fakeStorage(), store = createStore(st, recorder());
  const s = freshState(); s.settings.volume = 0.5; s.robots = [{ id: 'r1', name: 'Bolti' }];
  assert.equal(store.save(s), true);
  assert.deepEqual(store.load(), s);
  assert.equal(st.map.get(KEY + '.backup'), st.map.get(KEY));
});

test('a damaged save is parked in .broken and the backup is used (RA-S02)', () => {
  const good = JSON.stringify({ ...freshState(), lastBackup: '2026-12-01' });
  const st = fakeStorage({ [KEY]: '{oops', [KEY + '.backup']: good }), rep = recorder();
  const s = createStore(st, rep).load();
  assert.equal(s.lastBackup, '2026-12-01');
  assert.equal(st.map.get(KEY + '.broken'), '{oops');
  assert.deepEqual(rep.codes, ['RA-S02']);
});

test('a full storage logs RA-S01 and reports not ok', () => {
  const rep = recorder(), store = createStore(fakeStorage({}, true), rep);
  assert.equal(store.save(freshState()), false);
  assert.equal(store.ok, false);
  assert.deepEqual(rep.codes, ['RA-S01']);
});

test('upgrade repairs strange values field by field', () => {
  const s = upgrade({ settings: { volume: 7, mathLevel: 'x', sound: 0, reducedMotion: 'yes' }, robots: [null, { id: 5 }, { id: 'ok' }], lastBackup: 3 });
  assert.equal(s.settings.volume, 1);
  assert.equal(s.settings.mathLevel, 1);
  assert.equal(s.settings.sound, true);           // only an explicit false turns sound off
  assert.equal(s.settings.reducedMotion, false);
  assert.deepEqual(s.robots, [{ id: 'ok' }]);
  assert.equal(s.lastBackup, '');
  assert.deepEqual(upgrade(null), freshState());
  assert.deepEqual(upgrade([1, 2]), freshState());
});

test('a backup file round-trips, and other files are refused', () => {
  const s = freshState(); s.settings.mathLevel = 3;
  assert.deepEqual(readBackup(backupText(s)), { state: s, diary: null });
  assert.equal(readBackup('{"game":"other","state":{}}'), null);
  assert.equal(readBackup('not json'), null);
});

test('vibration: off by default, kept when valid, clamped to a whole number 0–3 otherwise', () => {
  assert.equal(freshState().settings.vibration, 0);
  assert.equal(upgrade({ settings: { vibration: 2 } }).settings.vibration, 2);
  assert.equal(upgrade({ settings: { vibration: 9 } }).settings.vibration, 3);
  assert.equal(upgrade({ settings: { vibration: -1 } }).settings.vibration, 0);
  assert.equal(upgrade({ settings: { vibration: 1.6 } }).settings.vibration, 2);
  assert.equal(upgrade({ settings: { vibration: 'lots' } }).settings.vibration, 0);
  assert.equal(upgrade({ settings: { sound: true } }).settings.vibration, 0);   // an older save without it
});

test('the reading font is kept when known, and falls back to the default otherwise', () => {
  assert.equal(upgrade({ settings: { font: 'lexend' } }).settings.font, 'lexend');
  assert.equal(upgrade({ settings: { font: 'comic-sans' } }).settings.font, 'nunito');
  assert.equal(upgrade({ settings: { font: 'constructor' } }).settings.font, 'nunito');
  assert.equal(freshState().settings.font, 'nunito');
});

test('the theatre: the first show (Hannes\'s duet) is still to come in a new save and one from before it; seen is kept only when it says true', () => {
  assert.equal(freshState().theatre.seen, false);
  assert.equal(upgrade({ robots: [] }).theatre.seen, false);              // a save from before the duet
  assert.equal(upgrade({ theatre: { seen: true } }).theatre.seen, true);
  for (const strange of ['yes', 1, null, {}, [true]]) assert.equal(upgrade({ theatre: { seen: strange } }).theatre.seen, false);
  assert.equal(upgrade({ theatre: 'seen' }).theatre.seen, false);
  const s = freshState(); s.theatre.seen = true;
  assert.deepEqual(upgrade(JSON.parse(JSON.stringify(s))).theatre, { seen: true }, 'it survives a save and a load');
});
