/* Unit tests for the ghost runs (src/sim/ghost.js): the run before kept as the robot's poses and replayed beside the next –
   what is kept, when a run counts, what the ghost shows at any moment – and with real robots: the same robot driving the
   same way is its own ghost step for step, two robots that differ only in weight lie on the same path, and a robot on the
   snail falls behind its ghost on the hare – and the ghost is drawn clear of the robot beside it. Run: npm test */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../src/parts/index.js';
import { createGhosts } from '../../src/sim/ghost.js';
import { createGhostDraw, sideways } from '../../src/gfx/ghost.js';
import { createPoses, blend } from '../../src/sim/poses.js';
import { EXAMPLES } from '../../src/learn/stage.js';
import { SLOW } from '../../src/ui/drive.js';
import { STEP } from '../../src/sim/world.js';
import { starterRig } from './rig.mjs';
import { Object3D, Box3, Vector3 } from 'three/webgpu';

/** A frame of one body at x (the poses createPoses keeps: position, then rotation). */
const frame = x => Float32Array.from([x, 0, 0, 0, 0, 0, 1]);

test('a run is kept from the moment the robot is told to go, and is the ghost once it was seen to its end', () => {
  const ghosts = createGhosts();
  ghosts.for('lesson');
  const robot = /** @type {any} */ ({ id: 'a' });
  ghosts.next(robot);
  ghosts.note(() => frame(0), false, 0);
  assert.equal(ghosts.at(), null, 'nothing before a run has been seen');
  for (let i = 0; i < 100; i++) ghosts.note(() => frame(i), true, 4);
  ghosts.next(robot);
  assert.equal(ghosts.past, null, 'a run restarted while the robot was still moving is thrown away');
  for (let i = 0; i < 100; i++) ghosts.note(() => frame(i), true, i < 40 ? 4 : 0);
  ghosts.next(robot);
  assert.ok(ghosts.past && ghosts.past.frames.length >= 100 - 1 && ghosts.past.frames[0][0] === 0, 'a run that came to rest is the ghost');
  assert.equal(ghosts.at().before[0], 0, 'the new run has not begun: the ghost stands at its start');
  for (let i = 0; i < 10; i++) ghosts.note(() => frame(0), true, 4);
  assert.deepEqual([ghosts.at().before[0], ghosts.at().after[0]], [10, 11], 'ten steps into the new run the ghost is ten steps into its own');
  for (let i = 0; i < 400; i++) ghosts.note(() => frame(0), true, 4);
  const last = ghosts.past.frames.length - 1;
  assert.equal(ghosts.at().after, ghosts.past.frames[last], 'a ghost that has gone all the way stays where it ended');
  ghosts.for('another');
  assert.equal(ghosts.past, null, 'another lesson starts without a ghost');
});

test('a lesson that keeps its first run: it stays the ghost beside every later run', () => {
  const ghosts = createGhosts();
  ghosts.for('lesson', true);
  const robot = /** @type {any} */ ({ id: 'a' });
  /** A run of `n` steps that comes to rest, starting from where the poses say. */
  const run = (at, n) => { ghosts.next(robot); for (let i = 0; i < n; i++) ghosts.note(() => frame(at + i), true, i < n - 100 ? 4 : 0); };
  run(0, 300);
  run(1000, 300);
  assert.equal(ghosts.past.frames[0][0], 0, 'the first run is the ghost beside the second');
  run(2000, 300);
  assert.equal(ghosts.past.frames[0][0], 0, 'and beside the third: later runs never take its place');
  ghosts.for('lesson', true);
  assert.ok(ghosts.past, 'the same lesson coming back keeps it');
  ghosts.for('another', true);
  assert.equal(ghosts.past, null, 'another lesson starts without a ghost');
});

test('a ghost is drawn between two steps of its run, a little to the side', () => {
  const obj = new Object3D();
  blend(frame(2), frame(4), 0, obj, 0.5, 1, -3);
  assert.deepEqual([obj.position.x, obj.position.y, obj.position.z], [4, 0, -3], 'half way from 2 to 4, one unit over');
  const poses = createPoses(1);
  assert.equal(poses.snapshot().length, 7, 'a snapshot is the seven numbers of each body');
});

/**
 * Drive a robot straight on a flat floor for `seconds` the way the hall's arrow does (full speed or the snail), then let it
 * stand `rest` seconds, noting every step for the ghost: returns its x/z of the main body after every step.
 */
async function drive(data, speed, seconds, ghosts, rest = 0) {
  const rig = await starterRig({ data, pos: [0, 0.05, 0], yaw: Math.PI });
  const path = [];
  ghosts?.next(data);
  for (let i = 0; i < (seconds + rest) / STEP; i++) {
    rig.bot.drive(i < seconds / STEP ? speed : 0, 0, false);
    rig.w.step();
    rig.bot.remember();
    const at = rig.bot.main.translation(), v = rig.bot.main.linvel();
    ghosts?.note(() => rig.bot.snapshot(), true, Math.hypot(v.x, v.z));
    path.push({ x: at.x, z: at.z });
  }
  return path;
}

test('a ghost replays its run exactly; the same drive heavier lies on the same path; the snail falls behind it', async () => {
  const ghosts = createGhosts();
  ghosts.for('lesson');
  const light = EXAMPLES.hannes(), heavy = EXAMPLES.hannesHeavy();
  const first = await drive(light, 1, 3, ghosts, 2);
  ghosts.next(light);                                          // (it stood still at the end: its run is over)
  assert.ok(ghosts.past, 'the first run is the ghost');
  const same = await drive(light, 1, 3, null), on = [0, 60, 120].map(t => ({ t, ghost: ghosts.past.frames[t] }));
  for (const { t, ghost } of on) assert.ok(Math.hypot(ghost[0] - same[t].x, ghost[2] - same[t].z) < 1e-3, `step ${t}: the same drive is its own ghost`);
  const batteries = await drive(heavy, 1, 3, null);
  for (const t of [60, 120, 170]) assert.ok(Math.hypot(batteries[t].x - first[t].x, batteries[t].z - first[t].z) < 1.5, `step ${t}: two more batteries, the same path (${Math.hypot(batteries[t].x - first[t].x, batteries[t].z - first[t].z).toFixed(2)} apart)`);
  const snail = await drive(light, SLOW, 3, null);
  const behind = Math.hypot(first[150].x - snail[150].x, first[150].z - snail[150].z);
  assert.ok(behind > 4, `after 2.5 s the snail is ${behind.toFixed(1)} units behind its ghost on the hare: it shows by eye`);
});

/** Where a robot's parts are in the room now: the box round its own (unbatched) shapes. @param {Object3D} group */
function roomBox(group) {
  const box = new Box3(), shape = new Box3();
  group.updateMatrixWorld(true);
  group.traverse(o => {
    const mesh = /** @type {any} */ (o);
    if (!mesh.isMesh || mesh.isSkinnedMesh) return;
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    box.union(shape.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld));
  });
  return box;
}

test('the ghost stands beside the robot of the new run with floor between them, whatever the two robots\' sizes', async () => {
  const light = EXAMPLES.hannes(), heavy = EXAMPLES.hannesHeavy();
  /** A robot standing at the start (facing -z, as the hall's runs start), its pieces drawn where its bodies are. */
  const standing = async data => {
    const rig = await starterRig({ data, pos: [0, 0.05, 0], yaw: Math.PI });
    for (let i = 0; i < 30; i++) { rig.w.step(); rig.bot.remember(); }
    const poses = rig.bot.snapshot();
    rig.built.bodies.forEach((b, i) => blend(poses, poses, i, b.node, 0));
    return { built: rig.built, poses };
  };
  const wide = sideways((await standing(heavy)).built), narrow = sideways((await standing(light)).built);
  assert.ok(wide.left - wide.right > narrow.left - narrow.right + 1, `two battery boxes on its sides make it wider (${(wide.left - wide.right).toFixed(1)} against ${(narrow.left - narrow.right).toFixed(1)} units)`);
  for (const [robot, past] of [[heavy, light], [heavy, heavy], [light, heavy]]) {
    const now = await standing(robot), was = await standing(past), scene = new Object3D();
    const draw = createGhostDraw(scene, () => {}, now.built);
    draw.set({ robot: past });
    draw.place({ before: was.poses, after: was.poses }, 0, Math.PI);
    const ghost = roomBox(scene), real = roomBox(now.built.group);
    const gap = real.min.x - ghost.max.x;                     // (facing -z, the robot's left is -x)
    assert.ok(gap > 1.2 && gap < 2.5, `${past.id} beside ${robot.id}: ${gap.toFixed(2)} units of floor between the robot and its ghost`);
    const tag = draw.over(new Vector3());
    assert.ok(tag && tag.y > ghost.max.y - 1 && tag.x > ghost.min.x && tag.x < ghost.max.x, 'its tag hangs over the ghost');
    let shells = 0;
    scene.traverse(o => { if (/** @type {any} */ (o).isMesh && o.visible && /** @type {any} */ (o).material.colorWrite === false) shells++; });
    assert.ok(shells > 0, 'the ghost draws its depth first, so only its outer shell glows');
    draw.dispose();
    assert.equal(draw.over(new Vector3()), null, 'no tag without a ghost');
    assert.equal(scene.children.length, 0, 'and it is gone when taken away');
  }
});
