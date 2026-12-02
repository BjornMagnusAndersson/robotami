/* The weird-robot fuzz in `npm test` (the tool is tools/fuzz.mjs – read its top comment first).

     npm test                                          → 300 random robots from seed 1 (about 20 s)
     FUZZ=500 FUZZ_SEED=7 node --test tools/test/fuzz.test.mjs      → a longer run from another seed
     npm run fuzz -- --case=7:123                      → replay one case from the table: its data and all it found

   Every finding is a bug: fix its cause. Only when a bug is real, written down in BUGS.md and too big to fix now, its
   case goes into KNOWN_CASES with the bug's number, so the run stays green and the bug stays visible. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PARTS } from '../../src/parts/index.js';
import { starterRobot } from '../../src/parts/starter.js';
import { runFuzz, checkRobot, fitOnSocket, cleanFindings, OVERLAP, randomRobot } from '../fuzz.mjs';
import { cleanRobot } from '../../src/parts/robot.js';
import { buildRobot } from '../../src/parts/build.js';
import { clearSpot } from '../../src/sim/robot.js';
import { LAYOUT } from '../../src/scenes/hall.js';
import { TOL } from '../validate.mjs';

const SEED = process.env.FUZZ_SEED ?? '1', COUNT = Number(process.env.FUZZ) || 300;

// Cases with a known, written-down bug: seed → the kinds of findings it gives (see BUGS.md).
// (6:86, a 30-part chain about 29 units long that started inside the ramp hill, is fine since a robot starts on the
// nearest clear spot: B-018.)
// 2:212 – a 30-part robot hangs about 25 mass units (three 4-wheelers, two boxes, two big wheels …) from one servo's
//        disk, carried by a turntable; landing at the start it stretches that joint 1.57 units for 10 steps. B-002:
//        joint stretch on hard landings comes from the solver's 4 iterations (left as is).
const KNOWN_CASES = { '2:212': ['joint'] };

// Cables that pass through the robot on their way (not just into a part that covers their port), per random robot at
// most. Measured 0.21–0.34 over seeds 1–3 since cables lie along the skin (0.45–0.55 with arches round the parts,
// 2.1–2.3 before that; B-012).
const CABLES_PER_ROBOT = 0.4;

// Parts that reach more than OVERLAP into their parent on a socket (at some turn): parent.socket → children.
// "Weird is allowed", so these build and drive – they only look pushed into each other. The workshop has to decide
// what to do with them (move the sockets out, or lift a part that doesn't fit). A NEW pair here means a new part or
// socket overlaps: look at it (npm run parts) before adding it to the list.
// The wheels-and-bodies parts (0.3.0) added only pairs of the same kind: big flat parts (the other chassis, the big
// wheel lying flat) on a car's top, and anything wide on the 3-wheeler's sides, reach into the cars' fenders and
// armour guards. The plate's and the box's sockets, and the 4-wheeler's sides (on its guards), are clean.
// The arms and tools (0.3.0) add only the same kind again: the wide tools (turntable, gripper, scoop, flipper and
// spinner, 2–4 units across) on the cars' corner sockets and the 3-wheeler's sides, 0.20–0.43 into the armour next to
// them; the flipper's long plate lying across the 4-wheeler's top (turned a quarter) touches its guards (0.22).
// Every tool on the plate's and the box's sockets is clean.
const BODIES = ['chassis-car3', 'chassis-car4', 'chassis-plate', 'chassis-box'];
const TOOLS = ['turntable', 'gripper', 'scoop', 'flipper', 'spinner'];
const KNOWN_TIGHT = {
  'chassis-car3.top': BODIES,
  'chassis-car3.left': [...BODIES, 'brain', 'power-aa', 'mover-wheel', 'mover-wheel-big', 'claw', ...TOOLS],
  'chassis-car3.right': [...BODIES, 'brain', 'power-aa', 'mover-wheel', 'mover-wheel-big', 'claw', ...TOOLS],
  'chassis-car3.top-front-left': [...BODIES, 'brain', 'mover-wheel-big', 'scoop'],
  'chassis-car3.top-front-right': [...BODIES, 'brain', 'mover-wheel-big', 'scoop'],
  'chassis-car3.top-back-left': [...BODIES, 'brain', 'power-aa', 'mover-wheel', 'mover-wheel-big', ...TOOLS],
  'chassis-car3.top-back-right': [...BODIES, 'brain', 'power-aa', 'mover-wheel', 'mover-wheel-big', ...TOOLS],
  'chassis-car4.top': [...BODIES, 'flipper'],
  'chassis-car4.back': BODIES,
  'chassis-car4.top-front-left': [...BODIES, 'brain', 'power-aa', 'mover-wheel-big', ...TOOLS],
  'chassis-car4.top-front-right': [...BODIES, 'brain', 'power-aa', 'mover-wheel-big', ...TOOLS],
  'chassis-car4.top-back-left': [...BODIES, 'brain', 'power-aa', 'mover-wheel-big', ...TOOLS],
  'chassis-car4.top-back-right': [...BODIES, 'brain', 'power-aa', 'mover-wheel-big', ...TOOLS],
  'brain.top': ['chassis-car3', 'chassis-car4', 'chassis-box', 'brain', 'mover-wheel-big'],
};

test(`${COUNT} random weird robots (seed ${SEED}) build, drive and reset sanely`, async () => {
  const { cases, text } = await runFuzz(SEED, COUNT);
  console.log(text);
  const bad = cases.filter(c => !c.findings.every(f => KNOWN_CASES[c.seed]?.includes(f.split(':')[0])));
  assert.deepEqual(bad.map(c => c.seed), [], 'cases with findings (replay one with: npm run fuzz -- --case=<seed>)');
  const gone = Object.keys(KNOWN_CASES).filter(seed => cases.some(c => c.seed === seed && !c.findings.length));
  assert.deepEqual(gone, [], 'known cases that are fine now: take them out of KNOWN_CASES');
  const cables = cases.reduce((n, c) => n + c.notes.filter(x => x.startsWith('cable')).length, 0);
  assert.ok(cables <= CABLES_PER_ROBOT * COUNT, `${cables} cables pass through the robot on their way (at most ${CABLES_PER_ROBOT * COUNT})`);
});

test('every part on every socket at every turn touches it; only the known pairs overlap', () => {
  const tight = {}, loose = [];
  for (const parent of PARTS.all()) {
    for (const socket of parent.sockets) {
      for (const child of PARTS.all()) {
        const fits = [0, 1, 2, 3].map(turn => fitOnSocket(parent, socket.id, child, turn));
        if (fits.some(f => Math.abs(f.lift) > TOL)) loose.push(`${child.id} on ${parent.id}.${socket.id}`);
        if (fits.some(f => f.depth > OVERLAP)) (tight[`${parent.id}.${socket.id}`] ??= []).push(child.id);
      }
    }
  }
  assert.deepEqual(loose, [], 'parts that float above their socket or are sunk into it');
  assert.deepEqual(tight, KNOWN_TIGHT, 'the pairs that overlap changed: look at the new ones, or take fixed ones out of KNOWN_TIGHT');
});

test('the fit measure sees a clean fit and an overlap', () => {
  const car = PARTS.get('chassis-car3'), brain = PARTS.get('brain');
  const good = fitOnSocket(car, 'top', brain, 0), bad = fitOnSocket(car, 'left', brain, 0);
  assert.ok(good.depth < 0.1 && Math.abs(good.lift) < TOL, `the brain sits cleanly on the car's top (depth ${good.depth.toFixed(2)})`);
  assert.ok(bad.depth > 0.4, `the brain on the car's side reaches into the wheel (depth ${bad.depth.toFixed(2)})`);
});

test('the starter robot passes every fuzz check', async () => {
  const result = await checkRobot({ data: starterRobot(), allowed: [] }, 'starter', true);
  assert.deepEqual(result.findings, []);
  assert.deepEqual(result.notes, [], 'no overlaps, no cables through it');
});

test('data that is no robot at all builds an empty robot that stays put', async () => {
  for (const data of [null, undefined, 7, 'robot', [], {}, { parts: 'none' }, { parts: {} }, { parts: [null] }, { parts: [{ n: 1, part: 'part-from-the-future' }, { n: 2, part: 'brain', on: [1, 'top'] }] }]) {
    const allowed = ['part:part-from-the-future'];
    const result = await checkRobot({ data, allowed }, 'none', true);
    assert.deepEqual(result.findings, [], JSON.stringify(data));
    assert.equal(result.parts, 0);
  }
});

test('the checks catch a robot that breaks the rules', () => {
  const broken = cleanRobot(starterRobot(), () => {});
  broken.parts[1].on = [1, 'nowhere'];
  broken.parts[2].paint.main = 'plaid';
  broken.wires.push({ from: 2, to: 1 });
  const found = cleanFindings(broken).join('\n');
  assert.match(found, /part 2 sits on 1,nowhere, which is not a socket/);
  assert.match(found, /part 3 has the paint/);
  assert.match(found, /wire 2→1 does not run from a source/);
});

test('a robot starts on the start pad, or on the nearest clear spot when it is too big for it (B-018)', () => {
  const spawn = { ...LAYOUT.spawn, pos: [LAYOUT.spawn.pos[0], 0.05, LAYOUT.spawn.pos[2]] };
  assert.deepEqual(clearSpot(buildRobot(starterRobot(), () => {}), spawn, LAYOUT.statics), spawn.pos, 'the starter robot: on the pad');
  // case 1:10 reaches 11 units to one side: on the pad it would reach into the ramp hill
  const wide = buildRobot(randomRobot('1:10').data, () => {}), spot = clearSpot(wide, spawn, LAYOUT.statics);
  assert.notDeepEqual(spot, spawn.pos, "case 1:10 doesn't fit on the pad");
  assert.ok(Math.abs(spot[0]) <= LAYOUT.spawn.area && Math.abs(spot[2]) <= LAYOUT.spawn.area && spot[1] === spawn.pos[1], `inside the driving area (${spot})`);
  assert.ok(Math.hypot(spot[0] - spawn.pos[0], spot[2] - spawn.pos[2]) < 5, `and near the pad (${spot})`);
  assert.deepEqual(clearSpot(wide, { ...spawn, pos: spot }, LAYOUT.statics), spot, 'where it was put, it fits');
});
