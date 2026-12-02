/* Unit tests for adaptive quality (src/gfx/quality.js): it steps down when slow, and takes back a step that didn't
   help (Low Power Mode's 30 fps cap). Run: npm test. */
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createQuality, TIERS } from '../../src/gfx/quality.js';

const stored = new Map();
globalThis.localStorage = { getItem: k => stored.get(k) ?? null, setItem: (k, v) => stored.set(k, String(v)) };
beforeEach(() => stored.clear());

/** A controller and the list of tier names it applied, in order. */
function controller() {
  const applied = [];
  const q = createQuality(tier => applied.push(tier.name));
  return { q, applied };
}

/** Feed frames of `ms` milliseconds for `seconds` seconds. */
function run(q, ms, seconds) {
  for (let t = 0; t < seconds * 1000; t += ms) q.frame(ms);
}

test('a quick device stays at the top tier', () => {
  const { q, applied } = controller();
  run(q, 1000 / 60, 30);
  assert.deepEqual(applied, ['ultra']);
});

test('a slow device steps down, and a step that helped is kept and remembered', () => {
  const { q, applied } = controller();
  run(q, 30, 3 + 3.1);                       // warm-up, then two slow windows: step down
  assert.equal(q.tier.name, 'high');
  run(q, 18, 1.6);                           // the next window is clearly faster: kept
  assert.equal(q.tier.name, 'high');
  assert.equal(stored.get('robotami.quality'), '1');
  assert.deepEqual(applied, ['ultra', 'high']);
});

test('capped at 30 fps (Low Power Mode): the step down did not help, so the better tier comes back for good', () => {
  const { q, applied } = controller();
  run(q, 1000 / 30, 60);                     // a minute at exactly 30 fps, whatever the tier
  assert.deepEqual(applied, ['ultra', 'high', 'ultra']);
  assert.equal(q.tier.name, 'ultra');
  assert.equal(stored.get('robotami.quality'), '0');
});

test('after a useless step it tries again only when frames get clearly slower', () => {
  const { q } = controller();
  run(q, 1000 / 30, 20);
  assert.equal(q.tier.name, 'ultra');
  run(q, 50, 4);                             // much slower now (hot): stepping down is tried again
  assert.equal(q.tier.name, 'high');
});

test('the next start tries one tier better than the remembered one', () => {
  stored.set('robotami.quality', String(TIERS.length - 1));
  const { q } = controller();
  assert.equal(q.tier.name, TIERS[TIERS.length - 2].name);
});

test('a phone starts at high until it has settled on a tier; an iPad starts at the top', () => {
  globalThis.screen = { width: 390, height: 844 };
  try {
    assert.deepEqual(controller().applied, ['high']);
    stored.set('robotami.quality', '0');
    assert.deepEqual(controller().applied, ['ultra']);
    globalThis.screen = { width: 1180, height: 820 };
    stored.clear();
    assert.deepEqual(controller().applied, ['ultra']);
  } finally { delete globalThis.screen; }
});
