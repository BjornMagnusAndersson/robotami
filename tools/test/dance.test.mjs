/* Unit tests for the ready-made dances (src/logic/dances.js): the starter robot dances each one in real headless
   physics, in the test hall from its start pad, as the dance button plays it. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { starterRig, turnBetween, apart } from './rig.mjs';
import { DANCES } from '../../src/logic/dances.js';
import { LAYOUT } from '../../src/scenes/hall.js';

const STEPS_PER_SECOND = 60;

/** The starter robot on the hall's start pad. */
const onThePad = () => starterRig({ statics: LAYOUT.statics, pos: [LAYOUT.spawn.pos[0], 0.05, LAYOUT.spawn.pos[2]], yaw: LAYOUT.spawn.yaw });

test('dance ids are unique', () => {
  assert.equal(new Set(DANCES.map(d => d.id)).size, DANCES.length);
});

for (const dance of DANCES) {
  test(`${dance.id}: three times in a row it ends where it started, facing the same way, and nothing goes wild`, async () => {
    const s = await onThePad(), start = s.pose();
    for (let round = 1; round <= 3; round++) {
      let far = 0, lean = 1, wild = false;
      const steps = s.run(dance.blocks, dance.beat, p => { far = Math.max(far, apart(start, p)); lean = Math.min(lean, p.up); wild ||= p.wild; });
      const end = s.pose(), off = apart(start, end), turned = turnBetween(start.heading, end.heading);
      console.log(`  ${dance.id} round ${round}: ${(steps / STEPS_PER_SECOND).toFixed(1)} s, ends ${off.toFixed(3)} units and ${turned.toFixed(2)}° from the start; furthest ${far.toFixed(2)} units`);
      assert.ok(steps > 15 * STEPS_PER_SECOND && steps < 25 * STEPS_PER_SECOND, `it lasts 15 to 25 s (${(steps / STEPS_PER_SECOND).toFixed(1)} s)`);
      assert.ok(off < 0.3, `round ${round} ends within 0.3 units of the start (${off.toFixed(3)})`);
      assert.ok(Math.abs(turned) < 5, `round ${round} ends within 5° of the start heading (${turned.toFixed(2)}°)`);
      assert.ok(!wild && lean > 0.9, `it stays on its wheels (most tilted: up ${lean.toFixed(3)})`);
      assert.ok(far < 6, `it stays near its pad (furthest ${far.toFixed(2)} units)`);
    }
    assert.deepEqual(s.reports, [], 'every block is one the runner knows');
    assert.ok(s.beeps.length >= 3 * 12 && s.lights.length >= 3 * 3, 'with a tune and lights');
    for (const b of s.beeps) assert.equal(b.tick % (dance.beat / 2), 0, `note ${b.note} on a half beat`);
    s.w.dispose();
  });

  test(`${dance.id}: the same dance twice plays out exactly the same`, async () => {
    const ends = [];
    for (let i = 0; i < 2; i++) {
      const s = await onThePad();
      ends.push({ steps: s.run(dance.blocks, dance.beat), ...s.pose(), tune: s.beeps.map(b => `${b.note}@${b.tick}`).join(' ') });
      s.w.dispose();
    }
    assert.deepEqual(ends[0], ends[1]);
  });
}
