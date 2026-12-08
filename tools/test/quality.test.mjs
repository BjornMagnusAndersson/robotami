/* Unit tests for adaptive quality (src/gfx/quality.js): the memory each tier needs and the ceiling it gives a device,
   the start in the middle (a small iPad at 'low', an old iPad on Safari 16 at 'floor') and the climb when frames are quick, the step down when slow (and taking back a step that
   didn't help: Low Power Mode's 30 fps cap), 'floor' judged at its own 30 fps, and stepping down for good when the graphics ran out of memory.
   Run: npm test. */
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createQuality, TIERS, tierMB, budgetMB, ceilingOf, smallDevice, oldIPad } from '../../src/gfx/quality.js';

const stored = new Map();
globalThis.localStorage = { getItem: k => stored.get(k) ?? null, setItem: (k, v) => stored.set(k, String(v)) };
globalThis.RA = /** @type {any} */ ({ home: 'robotami' });     // the live game's name (errors.js gives it in the page)
beforeEach(() => stored.clear());

const IPAD9 = { width: 810, height: 1080, dpr: 2 };          // 3 GB: the performance floor
const IPAD10 = { width: 820, height: 1180, dpr: 2 };         // 4 GB
const PHONE = { width: 390, height: 844, dpr: 3 };
const DESK = { width: 1180, height: 820, dpr: 1, memory: 8 };
const OLD_IPAD = { width: 1024, height: 1366, dpr: 2, old: true };   // the player's iPad: Safari 16 on a 12.9" screen (D-085)
const tier = name => TIERS.find(t => t.name === name);
const kept = () => JSON.parse(stored.get('robotami.quality'));

/** A controller for `device` and the list of tier names it applied, in order. */
function controller(device = DESK, pinned = null) {
  const applied = [];
  const q = createQuality(t => applied.push(t.name), { device, pinned });
  return { q, applied };
}

/** Feed frames of `ms` milliseconds for `seconds` seconds. */
function run(q, ms, seconds) {
  for (let t = 0; t < seconds * 1000; t += ms) q.frame(ms);
}

test('the memory of each tier: the iPad 9 fits "high" in its budget but not "ultra"; newer iPads fit "ultra"', () => {
  assert.deepEqual(TIERS.map(t => tierMB(t, IPAD9)), [353, 217, 160, 92, 59]);
  assert.deepEqual(TIERS.map(t => tierMB(t, IPAD10)), [386, 235, 172, 99, 64]);
  for (const device of [IPAD9, IPAD10, PHONE]) {
    const mb = TIERS.map(t => tierMB(t, device));
    assert.ok(mb.every((v, i) => i === 0 || v < mb[i - 1]), `cheaper and cheaper tiers: ${mb}`);
  }
  assert.equal(budgetMB(IPAD9), 240);
  assert.equal(budgetMB({ width: 768, height: 1024 }), 240);   // iPad 6, mini 5
  assert.equal(budgetMB(IPAD10), 400);
  assert.equal(budgetMB({ ...DESK, memory: 4 }), 240);          // Chrome tells the memory
  assert.equal(TIERS[ceilingOf(IPAD9)].name, 'high');
  assert.equal(TIERS[ceilingOf(IPAD10)].name, 'ultra');
  assert.equal(TIERS[ceilingOf(PHONE)].name, 'high');            // phones: 'high' at most (heat)
  assert.ok(tierMB(tier('low'), IPAD9) < 100, "'low' is genuinely light");
});

test("an old iPad (Safari 16) starts at 'floor', on a 240 MB budget, and climbs no higher than 'low'", () => {
  assert.deepEqual([OLD_IPAD, { ...PHONE, old: true }, { ...OLD_IPAD, old: false }].map(oldIPad), [true, false, false]);
  assert.equal(tierMB(tier('floor'), OLD_IPAD), 84, "'floor' at 2732 × 2048: 84 MB");
  assert.equal(budgetMB(OLD_IPAD), 240);
  assert.equal(TIERS[ceilingOf(OLD_IPAD)].name, 'low');
  const { q, applied } = controller(OLD_IPAD);
  assert.equal(q.tier.name, 'floor');
  assert.equal(q.tier.fps, 30, 'drawn at an even 30 fps');
  run(q, 1000 / 30, 60);
  assert.deepEqual(applied, ['floor', 'low', 'floor'], 'a steady 30: it tries low once, which must hold 50 fps, and goes back');
  run(q, 1000 / 30, 120);
  assert.deepEqual(applied, ['floor', 'low', 'floor'], 'and does not try again until the next start');
  const quick = controller(OLD_IPAD);
  run(quick.q, 1000 / 30, 3 + 21);
  run(quick.q, 1000 / 60, 60);
  assert.deepEqual(quick.applied, ['floor', 'low'], 'one that is quick at low stays there, and goes no higher');
});

test("'floor' at 30 fps is not slow, and a device can step down into it when that helps", () => {
  const { q, applied } = controller(OLD_IPAD);
  run(q, 1000 / 26, 60);                     // under its pace: nothing lower to go to, nothing changes
  assert.deepEqual(applied, ['floor']);
  stored.clear();
  const slow = controller(IPAD9);
  run(slow.q, 40, 3 + 3.1);                  // 'low' at 25 fps: step down …
  run(slow.q, 1000 / 30, 1.6);               // … and 'floor' holds its 30: clearly faster, kept
  assert.deepEqual(slow.applied, ['low', 'floor']);
  stored.clear();
  const capped = controller(IPAD9);
  run(capped.q, 1000 / 35, 3 + 3.1);         // 'low' at 35 fps: step down …
  run(capped.q, 1000 / 30, 1.6);             // … but 'floor' at 30 is no faster: back
  assert.deepEqual(capped.applied, ['low', 'floor', 'low']);
});

test('a new device starts in the middle and climbs a tier after 20 s of quick frames, up to its ceiling', () => {
  const { q, applied } = controller(PHONE);
  assert.equal(q.tier.name, 'medium');
  run(q, 1000 / 60, 3 + 18);
  assert.equal(q.tier.name, 'medium', 'not yet');
  run(q, 1000 / 60, 6);
  assert.equal(q.tier.name, 'high');
  run(q, 1000 / 60, 60);
  assert.deepEqual(applied, ['medium', 'high'], 'a phone stops at its ceiling');
  assert.deepEqual(kept(), { tier: 'high', ceiling: 'ultra' }, 'remembered (no memory ceiling learnt yet)');
  const next = controller(PHONE);
  assert.equal(next.q.tier.name, 'high', 'the next start begins where it settled');
});

test("a small iPad (2–3 GB) starts at 'low' and may climb from there, up to its ceiling", () => {
  assert.deepEqual([IPAD9, { width: 768, height: 1024 }, { width: 834, height: 1112 }, { ...DESK, memory: 4 }].map(smallDevice), [true, true, true, true]);
  assert.deepEqual([IPAD10, PHONE, DESK, { width: 1024, height: 1366 }].map(smallDevice), [false, false, false, false]);
  const { q, applied } = controller(IPAD9);
  assert.equal(q.tier.name, 'low');
  run(q, 1000 / 60, 3 + 21 + 3 + 21 + 60);
  assert.deepEqual(applied, ['low', 'medium', 'high'], 'quick frames: it climbs, and stops at its ceiling');
  assert.equal(controller(IPAD9).q.tier.name, 'high', 'the next start begins where it settled');
});

test('a climb that makes frames slow goes back, and is not tried again until the next start', () => {
  const { q, applied } = controller(IPAD10);
  run(q, 1000 / 60, 3 + 21);
  assert.equal(q.tier.name, 'high');
  run(q, 25, 1.6);                           // too slow at the better tier: back down
  assert.equal(q.tier.name, 'medium');
  run(q, 1000 / 60, 60);
  assert.deepEqual(applied, ['medium', 'high', 'medium']);
  assert.equal(kept().tier, 'medium');
});

test('arriving in another place starts the measuring over: its hitchy first seconds do not step the tier down', () => {
  const { q, applied } = controller();
  run(q, 1000 / 60, 4);                                          // the start-up is over and frames are quick
  q.arrived();
  run(q, 40, 2.9);                                               // the new place's first seconds are slow (shaders, first drawings) …
  assert.deepEqual(applied, ['medium'], '… and count for nothing');
  const other = controller();
  run(other.q, 1000 / 60, 4);
  run(other.q, 40, 3.1);                                         // the same seconds without arrived(): two slow windows
  assert.deepEqual(other.applied, ['medium', 'low']);
});

test('a slow device steps down, and a step that helped is kept and remembered', () => {
  const { q, applied } = controller();
  run(q, 30, 3 + 3.1);                       // warm-up, then two slow windows: step down
  assert.equal(q.tier.name, 'low');
  run(q, 18, 1.6);                           // the next window is clearly faster: kept
  assert.equal(q.tier.name, 'low');
  assert.equal(kept().tier, 'low');
  assert.deepEqual(applied, ['medium', 'low']);
});

test('capped at 30 fps (Low Power Mode): the step down did not help, so the better tier comes back for good', () => {
  const { q, applied } = controller();
  run(q, 1000 / 30, 60);                     // a minute at exactly 30 fps, whatever the tier
  assert.deepEqual(applied, ['medium', 'low', 'medium']);
  assert.equal(kept().tier, 'medium');
});

test('after a useless step it tries again only when frames get clearly slower', () => {
  const { q } = controller();
  run(q, 1000 / 30, 20);
  assert.equal(q.tier.name, 'medium');
  run(q, 50, 4);                             // much slower now (hot): stepping down is tried again
  assert.equal(q.tier.name, 'low');
});

test('the remembered tier is where a start begins (also as 0.3.2 stored it), never above the ceiling', () => {
  stored.set('robotami.quality', '3');                         // 0.3.2 stored only the tier's number
  assert.equal(controller(IPAD9).q.tier.name, 'low');
  stored.set('robotami.quality', JSON.stringify({ tier: 'ultra', ceiling: 'ultra' }));
  assert.equal(controller(IPAD9).q.tier.name, 'high', 'the iPad 9 never starts above its memory budget');
  assert.equal(controller(IPAD10).q.tier.name, 'ultra');
});

test('graphics lost (or WebGPU failed): one tier lower for good – the next start stays at or under it', () => {
  const { q } = controller(IPAD10);
  run(q, 1000 / 60, 3 + 21 + 3 + 21);        // climbed to ultra
  assert.equal(q.tier.name, 'ultra');
  q.lost();
  assert.deepEqual(kept(), { tier: 'high', ceiling: 'high' });
  const next = controller(IPAD10);
  assert.equal(next.q.tier.name, 'high');
  assert.equal(next.q.ceiling.name, 'high');
  run(next.q, 1000 / 60, 120);
  assert.equal(next.q.tier.name, 'high', 'it never climbs past the tier that ran out of memory');
  next.q.lost();
  assert.deepEqual(kept(), { tier: 'medium', ceiling: 'medium' });
  for (let i = 0; i < 3; i++) controller(IPAD10).q.lost();
  assert.deepEqual(kept(), { tier: 'floor', ceiling: 'floor' }, 'the cheapest tier is as low as it goes');
});

test('?tier= starts at that tier and holds it (for testing), even above the ceiling', () => {
  const { q, applied } = controller(IPAD9, 'ultra');
  assert.ok(q.pinned);
  run(q, 40, 30);
  assert.deepEqual(applied, ['ultra']);
  assert.ok(q.fps > 0, 'it still measures');
  assert.equal(controller(IPAD9, 'nonsense').q.tier.name, 'low', 'an unknown name is ignored (a small iPad starts at low)');
});

test('graphics lost while it plays: the controller is at the lower tier at once (they are built again in place)', () => {
  const { q } = controller(IPAD10);
  assert.equal(q.tier.name, 'medium');
  q.lost();
  assert.equal(q.tier.name, 'low');
  assert.equal(q.ceiling.name, 'low');
  run(q, 1000 / 60, 120);
  assert.equal(q.tier.name, 'low', 'and it never climbs past it');
  assert.deepEqual(kept(), { tier: 'low', ceiling: 'low' });
});
