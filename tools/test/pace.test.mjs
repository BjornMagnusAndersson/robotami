/* Unit tests for the calm drawing pace and the shadow rule (src/core/pace.js). Run: npm test. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { paceFor, shadowDue, SHADOW_GAP } from '../../src/core/pace.js';

/**
 * Play `seconds` of 60 Hz screen frames through the pace for a place still for `still` seconds (as main.js does):
 * returns how many frames were really drawn.
 */
function drawnIn(seconds, still, fps = 0) {
  let since = 0, drawn = 0;
  for (let i = 0; i < seconds * 60; i++) {
    since += 1 / 60;
    if (since < paceFor(still, fps).gap) continue;
    since = 0; drawn++;
  }
  return drawn;
}

test('a place he plays with is drawn on every screen frame', () => {
  assert.equal(paceFor(0).gap, 0);
  assert.equal(paceFor(1.9).fps, 0);
  assert.equal(drawnIn(1, 0), 60);
});

test("at a tier with its own pace ('floor': 30 fps) he plays at an even 30 frames a second, not calm", () => {
  assert.equal(paceFor(0, 30).fps, 30);
  assert.equal(paceFor(0, 30).calm, false);
  assert.equal(paceFor(0).calm, false);
  assert.equal(drawnIn(10, 0, 30), 300);
  assert.equal(paceFor(0, 30), paceFor(1, 30), 'nothing new per frame');
  assert.equal(paceFor(30, 30).rest, true, 'still for long: resting as on any tier');
});

test('still for 2 s: 30 frames a second on a 60 Hz screen', () => {
  assert.equal(paceFor(2).calm, true);
  assert.equal(paceFor(2).fps, 30);
  assert.equal(drawnIn(10, 5), 300);
  assert.equal(paceFor(5).rest, false);
});

test('still for 20 s: resting, 20 frames a second on a 60 Hz screen', () => {
  assert.equal(paceFor(20).fps, 20);
  assert.equal(paceFor(600).rest, true);
  assert.equal(drawnIn(10, 30), 200);
});

test('the pace makes nothing new per frame (same object back)', () => {
  assert.equal(paceFor(3), paceFor(4));
  assert.equal(paceFor(0), paceFor(1));
});

test('the shadow is drawn on every lively frame', () => {
  assert.equal(shadowDue(true, false, 0), true);
  assert.equal(shadowDue(true, true, 0), true);
});

test('calm and nothing moves: the shadow stays as it is, however long', () => {
  assert.equal(shadowDue(false, false, 0), false);
  assert.equal(shadowDue(false, false, 1e6), false);
});

test('calm while the turntable turns: the shadow at most 10 times a second', () => {
  assert.equal(SHADOW_GAP, 0.1);
  assert.equal(shadowDue(false, true, 1 / 30), false);
  assert.equal(shadowDue(false, true, 0.1), true);
  let age = 0, drawn = 0;
  for (let i = 0; i < 30; i++) {                 // one second of calm frames at 30 fps
    age += 1 / 30;
    if (shadowDue(false, true, age)) { drawn++; age = 0; }
  }
  assert.ok(drawn >= 7 && drawn <= 10, `${drawn} shadow pictures in a calm second`);
});
