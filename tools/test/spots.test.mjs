/* Unit tests for where Hannes points in the hall at what a lesson sends him to (src/scenes/spots.js): the taped line's
   nearest spot, the middle of the pins, the crate to drive to, and the ring the lessons aim at. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LAYOUT } from '../../src/scenes/hall.js';
import { LESSON_RING, nearestOnTape, middleOf, nearestCrate } from '../../src/scenes/spots.js';
import { LESSONS } from '../../src/learn/course.js';

const near = (a, b, why) => assert.ok(Math.abs(a - b) < 1e-6, `${why}: ${a} ≠ ${b}`);

test('the nearest spot on the taped line: on the straight sides, round a corner, and out through the nearest side from inside', () => {
  const tape = LAYOUT.tape, at = { x: 0, z: 0 };
  const [cx, cz] = tape.centre, [hx, hz] = tape.half;
  nearestOnTape(tape, cx + hx + 5, cz, at);           // right of the loop: the middle of its right side
  near(at.x, cx + hx, 'right side x'); near(at.z, cz, 'right side z');
  nearestOnTape(tape, cx + 2, cz + hz + 9, at);       // in front of it (the robot's side): the front side, level with it
  near(at.x, cx + 2, 'front side x'); near(at.z, cz + hz, 'front side z');
  nearestOnTape(tape, cx + hx + 4, cz + hz + 4, at);  // off a corner: on the corner's round, one radius from its centre, on the way to the point
  const corner = [cx + hx - tape.round, cz + hz - tape.round];
  near(Math.hypot(at.x - corner[0], at.z - corner[1]), tape.round, 'a round corner');
  assert.ok(at.x > corner[0] && at.z > corner[1], 'the corner facing the point');
  nearestOnTape(tape, cx + hx - 1, cz, at);           // inside, one unit from the right side: out through it
  near(at.x, cx + hx, 'inside: the nearest side x'); near(at.z, cz, 'inside: z');
});

test('the middle of the pins, and none when there are none', () => {
  const at = { x: 0, y: 0, z: 0 };
  assert.equal(middleOf([], at), null);
  const m = middleOf([{ x: 1, y: 1, z: 0 }, { x: 3, y: 1, z: 4 }], at);
  assert.deepEqual({ ...m }, { x: 2, y: 1, z: 2 });
});

test('the crate to drive to: the nearest one on the floor, before one that is lifted or piled up; none without crates', () => {
  const floor = { x: 4, y: 1, z: 0 }, far = { x: 12, y: 1, z: 0 }, lifted = { x: 1, y: 2.5, z: 0 };
  assert.equal(nearestCrate([], 0, 0), null);
  assert.equal(nearestCrate([far, floor], 0, 0), floor, 'the nearer on the floor');
  assert.equal(nearestCrate([lifted, far], 0, 0), far, 'a lifted crate nearer, a floor crate farther: the floor one (it is the one to stack on)');
  assert.equal(nearestCrate([lifted], 0, 0), lifted, 'only a lifted one: that one');
});

test("the ring the lessons aim at is the one in the taped loop, and the lessons that point at the hall's things name spots Hannes knows", () => {
  const [x, z] = LAYOUT.throwing.rings[LESSON_RING].at, [cx, cz] = LAYOUT.tape.centre, [hx, hz] = LAYOUT.tape.half;
  assert.ok(Math.abs(x - cx) < hx && Math.abs(z - cz) < hz, `ring ${LESSON_RING} lies inside the taped loop`);
  const known = new Set(['finish', 'flag', 'table', 'tower', 'scale', 'shade', 'ring', 'tape', 'pins', 'crate']);
  const named = new Set();
  for (const lesson of LESSONS.values()) {
    for (const step of [...(lesson.steps ?? []), ...Object.values(lesson.levels ?? {}).flatMap(l => l.steps ?? [])]) {
      for (const point of [step.point, step.spoilt?.point, step.hint?.point].filter(p => typeof p === 'string' && p.startsWith('hall:'))) {
        named.add(point.slice(5));
        assert.ok(known.has(point.slice(5)), `${lesson.id}: ${point} is a spot the hall knows`);
      }
    }
  }
  for (const name of ['ring', 'tape', 'pins', 'crate']) assert.ok(named.has(name), `a lesson points at hall:${name}`);
});
