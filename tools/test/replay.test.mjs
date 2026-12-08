/* Unit tests for the best moment again (src/gfx/replay.js), in Node: the clip holds the steps round the best moment
   (before and after it, from the ring of memory), a better moment later takes its place, a weaker one doesn't, a moment
   right at the end is cut with what there is, the moment that decided a round is taken out afterwards, and the clip draws the robots' nodes where they were (in between steps
   too). The bout itself stays the same with it: tools/test/fight-counters.test.mjs ("the show is only a picture"). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Object3D, Vector3 } from 'three/webgpu';
import { createReplay, REPLAY } from '../../src/gfx/replay.js';

/** Pose arrays for robots of `counts` bodies whose every body stands at x = tick (y = robot, z = body), unturned. */
function posesAt(tick, counts) {
  return counts.map((n, r) => {
    const a = new Float32Array(n * 7);
    for (let i = 0; i < n; i++) a.set([tick, r, i, 0, 0, 0, 1], i * 7);
    return a;
  });
}

test('the clip holds the steps round the best moment; a better one replaces it, a weaker one doesn\'t', () => {
  const counts = [3, 2], replay = createReplay(6);
  replay.start(counts);
  for (let t = 0; t <= 400; t++) {
    replay.note(t, posesAt(t, counts));
    if (t === 100) replay.mark(t, 1);
    if (t === 250) replay.mark(t, 3);
    if (t === 300) replay.mark(t, 2);
  }
  replay.cut();
  const { clip } = replay, at = new Vector3();
  assert.equal(clip.score, 3, 'the best moment (score 3) is the clip');
  assert.equal(clip.frames, REPLAY.before + REPLAY.after + 1);
  assert.equal(clip.at, REPLAY.before, 'the moment is `before` steps in');
  assert.equal(replay.focus(clip.at, 0, at).x, 250, 'his robot at the moment');
  assert.equal(replay.focus(0, 1, at).x, 250 - REPLAY.before, 'the other robot at the clip\'s start');
  assert.deepEqual([at.y, at.z], [1, 0]);
  const nodes = counts.map(n => Array.from({ length: n }, () => new Object3D()));
  replay.placeAt(clip.at + 0.5, nodes);
  assert.deepEqual(nodes.map(list => list.map(o => [o.position.x, o.position.y, o.position.z])),
    [[[250.5, 0, 0], [250.5, 0, 1], [250.5, 0, 2]], [[250.5, 1, 0], [250.5, 1, 1]]], 'every node drawn half way between two steps');
});

test('a moment at the very end is cut with what there is; a new bout forgets the last one', () => {
  const counts = [1, 1], replay = createReplay(2);
  replay.start(counts);
  for (let t = 0; t <= 60; t++) replay.note(t, posesAt(t, counts));
  replay.mark(55, 1);
  replay.cut();
  assert.equal(replay.clip.frames, 61 - (55 - REPLAY.before < 0 ? 0 : 55 - REPLAY.before), 'from the first step noted to the last');
  assert.equal(replay.clip.at, 55);
  replay.start(counts);
  assert.equal(replay.clip.frames, 0, 'nothing to replay in a fresh bout');
  replay.cut();
  assert.equal(replay.clip.frames, 0, 'no moment: no clip');
});

test('a next round of the same fight keeps the best moment so far: a weaker moment in it doesn\'t replace it, a better one does', () => {
  const counts = [1, 1], replay = createReplay(2);
  replay.start(counts);
  for (let t = 0; t <= 200; t++) replay.note(t, posesAt(t, counts));
  replay.mark(150, 2);
  replay.cut();
  assert.deepEqual([replay.clip.score, replay.clip.frames > 0], [2, true], 'round 1: a moment of score 2');
  replay.round();
  assert.equal(replay.clip.score, 2, 'a new round forgets the steps, not the best moment');
  for (let t = 0; t <= 200; t++) replay.note(t, posesAt(1000 + t, counts));    // (the world is new: its steps count from 0 again)
  replay.mark(100, 1);
  replay.cut();
  assert.equal(replay.focus(replay.clip.at, 0, new Vector3()).x, 150, 'round 2\'s weaker moment (score 1) leaves round 1\'s in the clip');
  replay.mark(120, 3);
  replay.cut();
  assert.deepEqual([replay.clip.score, replay.focus(replay.clip.at, 0, new Vector3()).x], [3, 1120], 'a better one in round 2 takes its place');
});

test('the moment that decided a round can be taken out afterwards – from anywhere in the round, whatever was marked better', () => {
  const counts = [2, 1], replay = createReplay(3);
  replay.start(counts);
  for (let t = 0; t <= 2000; t++) {
    replay.note(t, posesAt(t, counts));
    if (t === 1900) replay.mark(t, 4);                  // (a better-scored moment late in the round)
  }
  replay.take(300);                                     // (the round was decided by what happened at step 300)
  const { clip } = replay, at = new Vector3();
  assert.equal(clip.frames, REPLAY.before + REPLAY.after + 1, 'the steps round it are all still there');
  assert.equal(replay.focus(clip.at, 0, at).x, 300, 'the clip is that moment, not the marked one');
});
