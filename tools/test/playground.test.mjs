/* Unit tests for the test hall's playground (LAYOUT.playground in src/scenes/hall.js; the plank is a toy on a hinge,
   src/sim/toys.js and src/sim/world.js), with real physics in Node, the way a child drives: the starter drives onto the
   seesaw from the garden side – straight, a bit crooked, slowly – and tips it, rolls off its high end, the plank comes
   back down by itself, and the robot can get away from the corner; Hannes's watch sees the tip and the ice. A robot
   lets go at full speed and slides further on ice than on the floor, and less on rubber; it still drives and steers on
   the rubber mat and gets off the ice. Weird robots driven at the seesaw and over the strips never go wild and never
   stay stuck – except one that lies still, leaning on a piece that is not a wheel (an arm under its back props it up on
   the ice strip's start: a traction trap, B-075; or it lies on its side): he presses "start again". A robot standing
   level on its wheels that does not move is still stuck. A robot dropped on its back, claw first, from a height or thrown
   down, never has a claw finger pushed through the floor (B-084). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LAYOUT } from '../../src/scenes/hall.js';
import { STEP } from '../../src/sim/world.js';
import { addToys, createPlayground } from '../../src/sim/toys.js';
import { starterRig } from './rig.mjs';
import { randomRobot } from '../fuzz.mjs';

const { seesaw, strips } = LAYOUT.playground;
const strip = kind => strips.find(s => s.kind === kind);
const middle = ({ x, z }) => [(x[0] + x[1]) / 2, (z[0] + z[1]) / 2];
// how a child tries to get a robot moving again: back, turn and go, turn the other way and go (seconds, forward, turn)
const TRIES = [[2, -1, 0], [1.5, 0, 1], [2, 1, 0], [1.5, 0, -1], [2, 1, 0]];

/** How far the plank has turned from its resting pose (radians, positive: towards its other end). */
const turned = plank => 2 * Math.asin(plank.body.rotation().z);

/**
 * True when the robot of `rig` lies still, leaning (its main body is more than ~18° off the ground's up), on something
 * that is not a wheel – propped on an arm or a tool, or on its side or back – so its wheels cannot pull it along. It is
 * not wild. A robot standing level on its wheels is never propped: if it does not move, it is stuck.
 * @param {{ bot: any, built: Built, w: any, pose(): { wild: boolean } }} rig
 */
function propped({ bot, built, w, pose }) {
  const v = bot.main.linvel(), lean = bot.tilt();
  if (pose().wild || Math.hypot(v.x, v.y, v.z) > 0.3 || lean === null || lean > 0.95) return false;
  return built.bodies.some(b => {
    const link = b.joint?.link.joint;
    if (link === 'motor' || link === 'free') return false;               // a wheel
    const body = bot.body(b.key);
    let touches = false;
    for (let k = 0; k < body.numColliders(); k++) w.world.contactPairsWith(body.collider(k), other => { if (other.parent()?.isFixed()) touches = true; });
    return touches;
  });
}

/**
 * The hall with its toys and a robot (data, default the starter) standing at pos ([x, z], or [x, z, height] on the ramp
 * hill), turned by yaw. Returns { rig, toys, plank,
 * seen, peak – the most the plank has turned so far, run(seconds, forward, turn) – drives as the buttons do, watching what
 * the playground sees }.
 */
async function hall(pos, yaw, data) {
  const rig = await starterRig({ statics: LAYOUT.statics, pos: [pos[0], (pos[2] ?? 0) + 0.05, pos[1]], yaw, ...(data ? { data } : {}) });
  const toys = addToys(rig.w, LAYOUT.toys, LAYOUT.goal, () => {});
  const plank = toys.list.find(e => e.toy.hinge), watch = createPlayground(LAYOUT.playground, plank), seen = [];
  let tick = 0, peak = 0;
  /** Hold the drive buttons (forward, turn: −1 … 1) for `seconds`. */
  function run(seconds, forward = 0, turn = 0) {
    for (let i = 0; i < seconds / STEP; i++) {
      rig.bot.drive(forward, turn);
      rig.w.step();
      toys.step(tick++);
      const e = watch.step(rig.bot);
      if (e) seen.push(e);
      peak = Math.max(peak, turned(plank));
    }
  }
  run(0.5);
  return { rig, toys, plank, seen, run, get peak() { return peak; } };
}

test('the seesaw rests on its low end by the garden, still and asleep, and only turns on its stand', async () => {
  const { plank, run } = await hall([0, -10], 0);
  run(1);
  assert.ok(Math.abs(turned(plank)) < 0.01 && plank.body.isSleeping(), 'resting, asleep');
  const p = plank.body.translation();
  assert.deepEqual([p.x, p.y, p.z].map(v => +v.toFixed(3)), [seesaw.at[0], seesaw.high, seesaw.at[1]], 'its middle stays on the stand');
  assert.ok(plank.toy.plank.tilt < -0.1, `its low end towards the garden (+x): tipped ${(plank.toy.plank.tilt * 180 / Math.PI).toFixed(1)}°`);
});

test('the starter drives onto the seesaw from the garden – straight, crooked or slowly – tips it, rolls off the high end, and the plank comes back down', async () => {
  const { start } = seesaw;
  for (const [name, dz, dyaw, speed] of [['straight', 0, 0, 1], ['crooked one way', 0, 0.12, 1], ['crooked the other way, off to the side', -1, -0.12, 1], ['slowly', 0, 0, 0.5]]) {
    const h = await hall([start.pos[0], start.pos[2] + dz], start.yaw + dyaw);
    h.run(8 / speed, speed);
    const over = h.peak / Math.abs(h.plank.toy.plank.tilt);
    assert.ok(over > 1.6, `${name}: it tipped (${over.toFixed(2)} × its rest)`);
    assert.ok(h.seen.includes('seesaw'), `${name}: Hannes's watch saw the tip`);
    const p = h.rig.pose();
    assert.ok(p.x < seesaw.at[0] - seesaw.length / 2 + 1 && !p.wild && p.up > 0.8, `${name}: rolled off the high end, on its wheels (x ${p.x.toFixed(1)})`);
    h.run(2);
    assert.ok(Math.abs(turned(h.plank)) < 0.02, `${name}: with nobody on it the low end comes back down`);
  }
});

test('over the seesaw the robot can turn round in the corner and drive away', async () => {
  const { start } = seesaw;
  const h = await hall([start.pos[0], start.pos[2]], start.yaw);
  h.run(5, 1);
  h.run(1, -1);
  h.run(1.3, 0, -1);
  h.run(3, 1);
  const p = h.rig.pose();
  assert.ok(p.z < seesaw.at[1] - seesaw.width / 2 - 2 && !p.wild, `it got away from the corner (at ${p.x.toFixed(1)}, ${p.z.toFixed(1)})`);
});

/** How far the starter slides after letting go at full speed on a long floor whose grip is `grip` (none: the hall's floor). */
async function slide(grip) {
  const floor = { type: 'box', size: [400, 1, 400], pos: [0, -0.5, 0] };
  const rig = await starterRig({ statics: [floor, ...(grip ? [{ type: 'box', size: [12, 0.12, 80], pos: [0, 0, -30], grip }] : [])], pos: [0, 0.05, 10], yaw: Math.PI });
  let from = null;
  for (let i = 0; i < 6 / STEP; i++) {
    const z = rig.bot.main.translation().z;
    if (z < -6 && from === null) from = z;                // full speed on the strip by now: let go
    rig.bot.drive(from === null ? 1 : 0, 0);
    rig.w.step();
  }
  return from - rig.bot.main.translation().z;
}

test('let go at full speed, the starter slides much further on ice than on the floor, and no further on rubber', async () => {
  const floor = await slide(), ice = await slide(strip('ice').grip), rubber = await slide(strip('rubber').grip);
  console.log(`  slides: floor ${floor.toFixed(1)}, ice ${ice.toFixed(1)}, rubber ${rubber.toFixed(1)} units`);
  assert.ok(ice > 2.5 * floor, 'ice: much further');
  assert.ok(rubber <= floor + 0.05, 'rubber: no further (the motors brake most of it; the tyres grip the rest)');
});

test('on the hall\'s ice the robot slides and spins (Hannes\'s watch sees it) but drives off again; on the rubber mat it still drives and steers', async () => {
  const [ix, iz] = middle(strip('ice'));
  const h = await hall([ix, iz + 10.6], Math.PI);         // from the open floor (past the Geysir), straight at the ice in the corner
  h.run(2.5, 1);
  assert.ok(h.seen.includes('ice'), 'the watch saw it go fast on the ice');
  // off again the way a child tries: back, turn, go, turn the other way, go – again if need be
  const ice = strip('ice'), on = q => q.x > ice.x[0] && q.x < ice.x[1] && q.z > ice.z[0] && q.z < ice.z[1];
  let off = false;
  for (let round = 0; round < 3 && !off; round++) {
    for (const [s, f, t] of TRIES) {
      for (let i = 0; i < s * 4; i++) { h.run(0.25, f, t); off ||= !on(h.rig.pose()); }
    }
  }
  let p = h.rig.pose();
  assert.ok(!p.wild && off, `it got off the ice (now at ${p.x.toFixed(1)}, ${p.z.toFixed(1)})`);
  const [rx, rz] = middle(strip('rubber'));
  const r = await hall([rx, rz], Math.PI);                 // on the mat by the seesaw, looking out into the hall
  const before = r.rig.pose().heading;
  r.run(1.5, 0, 1);
  p = r.rig.pose();
  assert.ok(Math.abs(((p.heading - before + 540) % 360) - 180) > 60, `it turns on the rubber (${before.toFixed(0)}° → ${p.heading.toFixed(0)}°)`);
  r.run(1.5, 0, -1);
  r.run(1.5, 1);
  assert.ok(Math.hypot(r.rig.pose().x - rx, r.rig.pose().z - rz) > 4, 'and drives off it');
});

test('weird robots driven at the seesaw and over the strips never go wild and never stay stuck', async () => {
  const starts = [[seesaw.start.pos[0], seesaw.start.pos[2], 0, seesaw.start.yaw], [middle(strip('ice'))[0], -11, 0, Math.PI], [middle(strip('rubber'))[0], 8, 0, 0]];
  let tried = 0;
  for (let seed = 1; tried < 8 && seed < 60; seed++) {
    const { data } = randomRobot(`play:${seed}`);
    for (const [x, z, y, yaw] of starts) {
      const h = await hall([x, z, y], yaw, data);
      const at = h.rig.pose();
      h.run(4, 1);
      if (Math.hypot(h.rig.pose().x - at.x, h.rig.pose().z - at.z) < 6) continue;   // a robot that hardly drives anyway: not to the props
      tried++;
      assert.ok(!h.rig.pose().wild && h.toys.list.every(e => !h.rig.w.isWild(e.body)), `play:${seed}: nothing went wild`);
      // stuck? one of the ways a child would try (back, turn and go, forward) gets it moving
      const stop = h.rig.pose();
      let moved = 0;
      for (const [s, f, t] of TRIES) {
        h.run(s, f, t);
        moved = Math.max(moved, Math.hypot(h.rig.pose().x - stop.x, h.rig.pose().z - stop.z));
      }
      if (moved <= 1 && propped(h.rig)) continue;       // lying propped on its own piece (or on its side): not a trap of the props, and "start again" is the way out (B-075)
      assert.ok(moved > 1, `play:${seed} from (${x}, ${z}) gets away (moved ${moved.toFixed(1)})`);
    }
  }
  assert.ok(tried >= 8, `${tried} weird drives`);
});

test('a robot lying still on a piece that is no wheel counts as propped; one on its wheels, or still driving, does not', async () => {
  const h = await hall([0, 8], 0);
  h.run(1);
  assert.equal(propped(h.rig), false, 'level on its wheels: not propped');
  h.run(0.2, 1);
  assert.equal(propped(h.rig), false, 'driving: not propped');
  const { bot, w } = h.rig, at = bot.main.translation();
  bot.reset([at.x, 1.5, at.z], 0, Math.PI);                              // laid on its back from low: this tests propped(), not a hard landing (B-084)
  h.run(4);
  assert.equal(propped(h.rig), true, `upside down on its roof: propped (leaning ${bot.tilt()?.toFixed(2)})`);
  w.dispose();
});

/**
 * Drop the starter on its back, claw first, so that its lowest piece's middle starts `height` units over the floor (and
 * with `fall` extra units per second downwards), turned a little differently each time (seeded). Returns the deepest a
 * piece ever pressed into the floor, how deep it still pressed at the end, and the lowest height any piece's middle reached.
 * (A robot put on its back with `reset(pos, yaw, Math.PI)` straight at the height of its origin starts with the claw
 * *under* the floor – the arm is 5 units long – which is no drop at all: B-084.)
 */
async function dropOnBack(height, fall, tries) {
  const { bot, w, built } = await starterRig({ statics: LAYOUT.statics, pos: [0, 0.05, 8] });
  let seed = 99, deepest = 0, left = 0, lowest = Infinity;
  const random = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  for (let n = 0; n < tries; n++) {
    const x = -2 + random() * 4, z = 12 + random() * 8, yaw = random() * 2 * Math.PI, roll = Math.PI * (0.8 + random() * 0.4);   // open floor, nearly upside down
    bot.reset([x, 20, z], yaw, roll);
    const low = Math.min(...built.bodies.map(b => bot.body(b.key).translation().y));
    bot.reset([x, 20 - low + height, z], yaw, roll);
    if (fall) bot.lift(-fall);
    for (let i = 0; i < 4 / STEP; i++) {
      w.step();
      left = 0;
      for (const b of built.bodies) {
        const body = bot.body(b.key);
        lowest = Math.min(lowest, body.translation().y);
        for (let k = 0; k < body.numColliders(); k++) {
          w.world.contactPairsWith(body.collider(k), other => {
            if (other.parent()?.isFixed()) w.world.contactPair(body.collider(k), other, m => { for (let j = 0; j < m.numContacts(); j++) left = Math.max(left, -m.contactDist(j)); });
          });
        }
      }
      deepest = Math.max(deepest, left);
    }
  }
  w.dispose();
  return { deepest, left, lowest };
}

test('a hard landing on its back never pushes a claw finger through the hall floor (B-084): dropped from 3 to 9 units, or thrown down at 60 units a second', async () => {
  for (const [height, fall] of [[3, 0], [6, 0], [9, 0], [1.5, 60]]) {
    const { deepest, left, lowest } = await dropOnBack(height, fall, 25);
    console.log(`  from ${height} units${fall ? ` at ${fall} u/s` : ''}: pressed in at most ${deepest.toFixed(2)}, ${left.toFixed(2)} at the end, lowest piece middle ${lowest.toFixed(2)}`);
    assert.ok(deepest < 0.7, `from ${height}: never deeper than ${deepest.toFixed(2)} (the floor is 1 thick; past 0.5 the way out is down)`);
    assert.ok(left < 0.15, `from ${height}: nothing is left pressed into the floor (${left.toFixed(2)})`);
    assert.ok(lowest > -0.5, `from ${height}: no piece goes under the floor's top (lowest ${lowest.toFixed(2)})`);
  }
});
