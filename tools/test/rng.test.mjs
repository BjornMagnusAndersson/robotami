/* Unit tests for the seeded random number generator (src/core/rng.js). Run: npm test (or node --test tools/test/). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../../src/core/rng.js';

/** The first n numbers from a generator. */
function draws(rng, n) { return Array.from({ length: n }, () => rng.next()); }

test('the same seed gives the same sequence', () => {
  assert.deepEqual(draws(createRng(42), 50), draws(createRng(42), 50));
  assert.deepEqual(draws(createRng('robot'), 50), draws(createRng('robot'), 50));
});

test('different seeds give different sequences', () => {
  assert.notDeepEqual(draws(createRng(1), 20), draws(createRng(2), 20));
  assert.notDeepEqual(draws(createRng('a'), 20), draws(createRng('b'), 20));
});

test('text seeds work and are not the same as a number seed', () => {
  assert.equal(typeof createRng('fight-1').next(), 'number');
  assert.notDeepEqual(draws(createRng('42'), 5), draws(createRng(42), 5));
});

test('next() stays in [0, 1) and averages about one half', () => {
  const values = draws(createRng(7), 10000);
  assert.ok(values.every(v => v >= 0 && v < 1));
  const mean = values.reduce((s, v) => s + v, 0) / values.length;
  assert.ok(mean >= 0.49 && mean <= 0.51, `mean was ${mean}`);
});

test('int(1, 6) gives only 1..6 and every value appears', () => {
  const rng = createRng('dice');
  const seen = new Set();
  for (let i = 0; i < 1000; i++) seen.add(rng.int(1, 6));
  assert.deepEqual([...seen].sort(), [1, 2, 3, 4, 5, 6]);
});

test('range() stays between min and max', () => {
  const rng = createRng(3);
  for (let i = 0; i < 1000; i++) {
    const v = rng.range(-2, 5);
    assert.ok(v >= -2 && v < 5);
  }
});

test('state() then createRng(state) continues the identical sequence', () => {
  const rng = createRng('save-me');
  draws(rng, 30);
  const saved = rng.state();
  const expected = draws(rng, 20);
  assert.deepEqual(draws(createRng(saved), 20), expected);
});

test('pick() returns only elements of the array', () => {
  const rng = createRng(9);
  const items = ['arm', 'leg', 'wheel'];
  const seen = new Set();
  for (let i = 0; i < 300; i++) seen.add(rng.pick(items));
  assert.deepEqual([...seen].sort(), ['arm', 'leg', 'wheel']);
});

test('chance() is always false at 0, always true at 1, and about right in between', () => {
  const rng = createRng(11);
  assert.equal(rng.chance(0), false);
  assert.equal(rng.chance(1), true);
  let hits = 0;
  for (let i = 0; i < 10000; i++) if (rng.chance(0.3)) hits++;
  assert.ok(hits > 2800 && hits < 3200, `hits were ${hits}`);
});

test('fractional seeds give their own sequences, and a missing seed is refused', () => {
  assert.notEqual(createRng(0.5).next(), createRng(0).next());
  assert.notEqual(createRng(0.25).next(), createRng(0.5).next());
  assert.throws(() => createRng(undefined), /bad seed/);
  assert.throws(() => createRng(NaN), /bad seed/);
});
