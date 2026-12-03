/* Unit tests for the start (src/core/start.js): its steps and the loading bar, the start note that outlives a killed
   page (RA-A08 at the next start), a restart on purpose (says why, logs nothing), storage that refuses; and the
   watch on a WebGPU start (src/gfx/renderer.js): a slow start that keeps moving is not stuck, one that stops is.
   Run: npm test. */
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { createStart, barOf, textOf, detailOf, STEPS } from '../../src/core/start.js';

/** A localStorage stand-in; `fail` makes every read and write throw (storage blocked). */
function fakeStorage(fail = false) {
  const m = new Map();
  const check = () => { if (fail) throw new Error('SecurityError'); };
  return {
    getItem: k => { check(); return m.has(k) ? m.get(k) : null; },
    setItem: (k, v) => { check(); m.set(k, String(v)); },
    removeItem: k => { check(); m.delete(k); },
    map: m,
  };
}

/** A reporter that remembers what it was given, as "code detail". */
function recorder() { const got = []; const r = (code, detail) => got.push(`${code} ${detail}`); r.got = got; return r; }

const KEY = 'robotami.start';

test('the loading bar: each step fills its own part, in order, from empty to full', () => {
  assert.equal(barOf('files', 0), 0);
  assert.equal(barOf('files', 1), STEPS.files.to);
  assert.equal(barOf('workshop', 0), STEPS.files.to, 'a step starts where the one before it ended');
  assert.equal(barOf('graphics', 1), 1);
  assert.equal(barOf('graphics', 7), 1, 'k is kept within 0–1');
  const along = ['files', 'workshop', 'graphics'].flatMap(s => [0, 0.5, 1].map(k => barOf(s, k)));
  assert.ok(along.every((v, i) => i === 0 || v >= along[i - 1]), `the bar only moves forward: ${along}`);
});

test('the words: each step has its own, and the graphics step says why after a restart on purpose', () => {
  assert.deepEqual(['files', 'workshop', 'graphics'].map(s => textOf(s, null)), ['startFiles', 'startWorkshop', 'startGraphics']);
  assert.equal(textOf('graphics', 'lighter'), 'startLighter');
  assert.equal(textOf('graphics', 'again'), 'restarting');
  assert.equal(textOf('workshop', 'lighter'), 'startWorkshop', 'only the graphics step changes');
});

test('a start that finishes leaves nothing behind, and the next start logs nothing', () => {
  const storage = fakeStorage(), report = recorder();
  const start = createStart(storage, KEY, report);
  assert.equal(storage.map.size, 0, 'nothing is written before the first step');
  start.step('workshop');
  assert.equal(JSON.parse(storage.map.get(KEY)).step, 'workshop', 'the note is written as the start begins');
  start.step('graphics', 0.5);
  start.done();
  assert.equal(storage.map.has(KEY), false);
  assert.equal(typeof start.seconds, 'number', 'how long it took is kept (the grown-up menu shows it)');
  start.step('graphics', 0.9);
  assert.equal(storage.map.has(KEY), false, 'a late step writes nothing after the start is done');
  createStart(storage, KEY, report);
  assert.deepEqual(report.got, []);
});

test('how long a start took: from its beginning to done(), in seconds', () => {
  let now = 5000;
  const start = createStart(fakeStorage(), KEY, recorder(), () => now);
  start.step('workshop');
  now += 12345;
  start.done();
  now += 60000;
  start.done();
  assert.equal(start.seconds, 12.3);
});

test('a start that was cut off: the next start logs RA-A08 with the step, how far, the graphics and the time', () => {
  const storage = fakeStorage(), report = recorder();
  let now = 1000;
  const start = createStart(storage, KEY, report, () => now);
  start.step('workshop');
  start.about('WebGPU medium');
  now += 30000;
  start.step('graphics', 0.42);
  // … the page is killed here: no done()
  const next = createStart(storage, KEY, report, () => now);
  assert.equal(start.seconds, null, 'a start not done has no time');
  assert.deepEqual(report.got, ['RA-A08 graphics 42 % · WebGPU medium · 30 s']);
  assert.equal(next.why, null);
  assert.equal(storage.map.has(KEY), true, 'the old note stays until this start writes its own');
  next.step('workshop');
  assert.equal(JSON.parse(storage.map.get(KEY)).began, now, "this start's own note replaces it");
});

test('the note is only written when the step changes or another tenth is reached (a few writes per start)', () => {
  const storage = fakeStorage();
  let writes = 0;
  const set = storage.setItem;
  storage.setItem = (k, v) => { writes++; set(k, v); };
  const start = createStart(storage, KEY, recorder());
  start.step('workshop');
  for (let k = 0; k <= 1; k += 0.01) start.step('workshop', k);
  for (let k = 0; k <= 1; k += 0.001) start.step('graphics', k);
  assert.ok(writes <= 2 + 2 * 10 + 1, `${writes} writes`);
});

test('a restart on purpose: the next start shows why and logs nothing; without a reason the note just goes', () => {
  const storage = fakeStorage(), report = recorder();
  const start = createStart(storage, KEY, report);
  start.step('graphics', 0.3);
  start.leave('lighter');
  start.step('graphics', 0.4);
  assert.deepEqual(JSON.parse(storage.map.get(KEY)), { why: 'lighter' }, 'a step after leaving changes nothing');
  const next = createStart(storage, KEY, report);
  assert.equal(next.why, 'lighter');
  assert.deepEqual(report.got, []);
  next.step('workshop');
  next.leave();
  assert.equal(storage.map.has(KEY), false, 'a reload without a reason (a restored backup) leaves no note');
  assert.equal(createStart(storage, KEY, report).why, null);
  assert.deepEqual(report.got, []);
});

test('a damaged note still logs RA-A08 (with what it can tell), and a strange reason counts as a cut-off start', () => {
  const storage = fakeStorage(), report = recorder();
  storage.map.set(KEY, '{not json');
  createStart(storage, KEY, report);
  storage.map.set(KEY, JSON.stringify({ why: 'nonsense', step: 'workshop' }));
  createStart(storage, KEY, report);
  assert.deepEqual(report.got, ['RA-A08 ?', 'RA-A08 workshop']);
  assert.equal(detailOf({ step: 'x'.repeat(50), k: 1, gfx: 'WebGL 2 low', began: 0, at: 2400 }), `${'x'.repeat(20)} 100 % · WebGL 2 low · 2 s`);
});

test('storage that refuses never stops a start', () => {
  const report = recorder();
  const start = createStart(fakeStorage(true), KEY, report);
  assert.equal(start.why, null);
  assert.equal(start.step('graphics', 0.5), barOf('graphics', 0.5), 'the bar still moves');
  start.about('WebGL 2 low');
  start.leave('lighter');
  start.done();
  assert.deepEqual(report.got, []);
});

test('the WebGPU watch: a slow start that keeps moving on is not stuck; one that stops for 45 s starts again', async () => {
  const stored = new Map(), reports = [];
  globalThis.localStorage = { getItem: k => stored.get(k) ?? null, setItem: (k, v) => stored.set(k, String(v)), removeItem: k => stored.delete(k) };
  globalThis.RA = /** @type {any} */ ({ home: 'robotami', report: code => reports.push(code) });
  globalThis.document = /** @type {any} */ ({ hidden: false });
  globalThis.addEventListener = () => {};
  globalThis.removeEventListener = () => {};
  const { watchStart } = await import('../../src/gfx/renderer.js');
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const renderer = { backend: { isWebGPUBackend: true } };
    let lowered = 0, restarts = 0;
    const watch = watchStart(renderer, { lower: () => lowered++, restart: () => restarts++ });
    for (let s = 0; s < 120; s += 30) { mock.timers.tick(30000); watch.alive(); }   // two minutes, moving on every 30 s
    assert.equal(restarts, 0, 'slow but moving: not stuck');
    mock.timers.tick(45000);
    assert.deepEqual([reports, lowered, restarts, stored.get('robotami.webgl')], [['RA-G05'], 1, 1, 'retry'], 'stopped for 45 s: a tier lower, start again');
    watch.alive();
    mock.timers.tick(60000);
    assert.equal(restarts, 1, 'after failing it watches no more');
    watchStart(renderer, { lower: () => lowered++, restart: () => restarts++ });
    mock.timers.tick(45000);
    assert.deepEqual([lowered, restarts, stored.get('robotami.webgl')], [1, 2, '1'], 'the second time: WebGL 2 from now on');
    watchStart(renderer, { lower: () => lowered++, restart: () => restarts++ }).done();
    watchStart({ backend: {} }, { lower: () => lowered++, restart: () => restarts++ });
    mock.timers.tick(60000);
    assert.equal(restarts, 2, 'a start that finished, or one on WebGL 2, is not watched');
  } finally { mock.timers.reset(); }
});
