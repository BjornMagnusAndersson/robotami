/* Unit tests for the fixed-step loop (src/core/loop.js). Run: npm test (or node --test "tools/test/*.test.mjs"). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLoop } from '../../src/core/loop.js';

/** A loop that remembers every tick it was asked to step. */
function recordingLoop(opts = {}) {
  const ticks = [];
  const loop = createLoop({ step: t => ticks.push(t), ...opts });
  return { loop, ticks };
}

/** Feed the same frame length `count` times. */
function feed(loop, seconds, count) {
  for (let i = 0; i < count; i++) loop.advance(seconds);
}

test('one second fed as 60 frames of 1/60 gives 60 steps', () => {
  const { loop, ticks } = recordingLoop();
  feed(loop, 1 / 60, 60);
  assert.equal(ticks.length, 60);
});

test('one second fed as 120 frames of 1/120 gives 60 steps', () => {
  const { loop, ticks } = recordingLoop();
  feed(loop, 1 / 120, 120);
  assert.equal(ticks.length, 60);
});

test('one second fed as 30 frames of 1/30 gives 60 steps', () => {
  const { loop, ticks } = recordingLoop();
  feed(loop, 1 / 30, 30);
  assert.equal(ticks.length, 60);
});

test('one frame of exactly 1/60 gives exactly one step', () => {
  const { loop, ticks } = recordingLoop();
  loop.advance(1 / 60);
  assert.deepEqual(ticks, [0]);
  assert.equal(loop.tick, 1);
});

test('steps are numbered 0, 1, 2, ...', () => {
  const { loop, ticks } = recordingLoop();
  feed(loop, 1 / 30, 3);
  assert.deepEqual(ticks, [0, 1, 2, 3, 4, 5]);
});

test('a 2 second hitch runs only maxSteps steps and drops the rest', () => {
  const { loop, ticks } = recordingLoop({ maxSteps: 5 });
  loop.advance(2);
  assert.equal(ticks.length, 5);
  loop.advance(1 / 60);
  assert.equal(ticks.length, 6, 'the next normal frame gives one step, not a catch-up burst');
});

test('alpha is between 0 and 1, and about 0.5 after 1.5 steps of time', () => {
  const { loop } = recordingLoop();
  const alpha = loop.advance(1.5 / 60);
  assert.ok(alpha >= 0 && alpha < 1);
  assert.ok(Math.abs(alpha - 0.5) < 1e-6, `alpha was ${alpha}`);
});

test('alpha stays below 1 even after a hitch', () => {
  const { loop } = recordingLoop({ maxSteps: 5 });
  const alpha = loop.advance(2);
  assert.ok(alpha >= 0 && alpha < 1);
});

test('negative, NaN and missing time does nothing', () => {
  const { loop, ticks } = recordingLoop();
  assert.equal(loop.advance(-1), 0);
  assert.equal(loop.advance(NaN), 0);
  assert.equal(loop.advance(undefined), 0);
  assert.equal(ticks.length, 0);
  loop.advance(1 / 60);
  assert.equal(ticks.length, 1, 'bad input must not leave time behind');
});

test('dt is one step in seconds', () => {
  const { loop } = recordingLoop({ hz: 60 });
  assert.ok(Math.abs(loop.dt - 1 / 60) < 1e-12);
});

test('reset starts again from step 0 with no time waiting', () => {
  const { loop, ticks } = recordingLoop();
  loop.advance(1.5 / 60);
  loop.reset();
  assert.equal(loop.tick, 0);
  loop.advance(1 / 60);
  assert.deepEqual(ticks, [0, 0], 'after reset the first step is 0 again, with no leftover half step');
});
