/* Unit tests for the lesson seesaw (src/sim/seesaw.js, Vegasaltið): in real physics the beam hangs level when (crates ×
   seat) is the same on both sides and turns towards the larger product when it is not; the supports hold it level until
   they go out; a beam that tipped is lifted back level by the supports by themselves, its crates still on; equal
   products hold for two seconds; every band's numbers. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, STEP } from '../../src/sim/world.js';
import { addSeesaw, moment, SEESAW } from '../../src/sim/seesaw.js';
import { LAYOUT } from '../../src/scenes/hall.js';

/** A seesaw with `seats` seats a side and the crates given ([[seat, count], …] each side), in a world with the hall's floor. */
async function rig(seats, left, right) {
  const w = await createWorld();
  w.addStatics(LAYOUT.statics);
  const seesaw = addSeesaw(w, LAYOUT.balance, { seats, left, right });
  /** Run `seconds` of physics (the way the hall steps: the world, then the seesaw). */
  const run = seconds => { for (let i = 0; i < seconds / STEP; i++) { w.step(); seesaw.step(); } };
  return { w, seesaw, run };
}

test('the supports hold the beam level with any crates on it, and it stays still', async () => {
  const { w, seesaw, run } = await rig(4, [[4, 3]], [[1, 1]]);
  run(2);
  assert.equal(seesaw.phase, 'held');
  assert.ok(Math.abs(seesaw.down) < 0.5, `held level: ${seesaw.down}`);
  w.dispose();
});

test('equal (crates × seat) holds level for 2 s with the supports out – every band\'s way to level', async () => {
  // band 1: the same seat, the same count; and 2 × 3 = 3 × 2; band 2: 1 crate on seat 4 = 2 on seat 2; band 3: 3 on seat 4 = 2 on seat 6
  const cases = [[4, [[3, 2]], [[3, 2]]], [4, [[3, 2]], [[2, 3]]], [4, [[4, 1]], [[2, 2]]], [4, [[4, 1]], [[1, 4]]], [6, [[4, 3]], [[6, 2]]], [6, [[4, 3]], [[3, 4]]], [4, [[1, 1], [2, 1]], [[3, 1]]]];
  for (const [seats, left, right] of cases) {
    const { w, seesaw, run } = await rig(seats, left, right);
    run(0.5);
    seesaw.out();
    run(4);
    assert.equal(seesaw.phase, 'free', JSON.stringify([left, right]));
    assert.ok(Math.abs(seesaw.down) < SEESAW.level, `level: ${seesaw.down} for ${JSON.stringify([left, right])}`);
    assert.ok(seesaw.level >= SEESAW.seconds, `held level ${seesaw.level} steps`);
    w.dispose();
  }
});

test('the larger (crates × seat) goes down: every small case on four seats, even one crate of difference', async () => {
  for (let ls = 1; ls <= 4; ls++) for (let ln = 0; ln <= 3; ln++) for (let rs = 1; rs <= 4; rs++) for (let rn = 0; rn <= 3; rn++) {
    const left = ln * ls, right = rn * rs;
    if (left === right || !ln && !rn) continue;
    const { w, seesaw, run } = await rig(4, ln ? [[ls, ln]] : [], rn ? [[rs, rn]] : []);
    run(0.3);
    seesaw.out();
    let lowest = 0;                                            // how far down the heavier side went (the supports lift it back after a moment)
    for (let i = 0; i < 2.4 / STEP; i++) { w.step(); seesaw.step(); if (Math.abs(seesaw.down) > Math.abs(lowest)) lowest = seesaw.down; }
    const want = left > right ? -1 : 1;                        // the left side down: down < 0
    assert.equal(Math.sign(lowest), want, `${ln}×${ls} vs ${rn}×${rs}: down ${lowest}`);
    assert.ok(Math.abs(lowest) > SEESAW.slant - 1, `it reached its stop: ${lowest} for ${ln}×${ls} vs ${rn}×${rs}`);
    w.dispose();
  }
});

test('band 1 and 3 starts: 2 on seat 3 beats 1 on seat 3 (left down); 3 on seat 4 against 1 on seat 6 goes left; a tip comes to rest', async () => {
  for (const [seats, left, right, side] of [[4, [[3, 2]], [[3, 1]], -1], [6, [[4, 3]], [[6, 1]], -1]]) {
    const { w, seesaw, run } = await rig(seats, left, right);
    run(0.3);
    seesaw.out();
    run(1.5);
    assert.equal(Math.sign(seesaw.down), side);
    assert.ok(seesaw.rest > 0, 'lying still at its stop');
    assert.ok(moment(seesaw.crates.left) > moment(seesaw.crates.right));
    w.dispose();
  }
});

test('a tipped beam is lifted back level by the supports after a moment; its crates stay and another try can be made', async () => {
  const { w, seesaw, run } = await rig(4, [[3, 2]], [[3, 1]]);
  run(0.3);
  seesaw.out();
  run(1.2);
  assert.ok(Math.abs(seesaw.down) > 10);
  assert.equal(seesaw.add('right', 3), false, 'no crates while the supports are out');
  run(3);
  assert.equal(seesaw.phase, 'held', 'the supports are back');
  assert.ok(Math.abs(seesaw.down) < 0.5, `level again: ${seesaw.down}`);
  assert.deepEqual([seesaw.crates.left[3], seesaw.crates.right[3]], [2, 1]);
  assert.equal(seesaw.add('right', 3), true);
  run(0.3);
  assert.equal(seesaw.out(), true);
  run(3);
  assert.ok(Math.abs(seesaw.down) < SEESAW.level && seesaw.level >= SEESAW.seconds, 'now it holds');
  assert.equal(seesaw.tries, 2);
  w.dispose();
});

test('a seat takes at most SEESAW.most crates, a crate can be taken off again, an empty seat has none to take', async () => {
  const { w, seesaw } = await rig(4, [], []);
  for (let i = 0; i < SEESAW.most; i++) assert.equal(seesaw.add('left', 2), true);
  assert.equal(seesaw.add('left', 2), false);
  assert.equal(seesaw.take('left', 2), true);
  assert.equal(seesaw.crates.left[2], SEESAW.most - 1);
  assert.equal(seesaw.take('right', 1), false);
  assert.equal(seesaw.add('right', 9), false);
  w.dispose();
});
