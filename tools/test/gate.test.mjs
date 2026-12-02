/* Unit tests for the grown-up gate's sums (src/ui/gate.js, D-057): a × b + c with both factors 4–9 and c 11–29, so a
   grown-up does it at a glance and the answer fits the pad (the browser smoke test checks the gate itself). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeSum } from '../../src/ui/gate.js';
import { createRng } from '../../src/core/rng.js';

test('every sum is a × b + c in its ranges, shown as written, with the right answer', () => {
  const rng = createRng(7), seen = new Set();
  for (let i = 0; i < 2000; i++) {
    const { text, answer } = makeSum(() => rng.next());
    const [, a, b, c] = text.match(/^(\d) × (\d) \+ (\d\d)$/).map(Number);
    assert.ok(a >= 4 && a <= 9 && b >= 4 && b <= 9 && c >= 11 && c <= 29, text);
    assert.equal(answer, a * b + c);
    assert.ok(String(answer).length <= 3);
    seen.add(text);
  }
  assert.ok(seen.size > 500, `a new sum nearly every time (${seen.size} different in 2000)`);
});

test('the lowest and the highest sums', () => {
  assert.deepEqual(makeSum(() => 0), { text: '4 × 4 + 11', answer: 27 });
  assert.deepEqual(makeSum(() => 0.999999), { text: '9 × 9 + 29', answer: 110 });
});
