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
import { runFuzz, checkRobot, fitOnSocket, cleanFindings, OVERLAP } from '../fuzz.mjs';
import { cleanRobot } from '../../src/parts/robot.js';
import { TOL } from '../validate.mjs';

const SEED = process.env.FUZZ_SEED ?? '1', COUNT = Number(process.env.FUZZ) || 300;

// Cases with a known, written-down bug: seed → the kinds of findings it gives (see BUGS.md).
// 6:86 – a 30-part chain about 29 units long is put down on the start pad reaching into the ramp hill; the hill
//        throws it out (a servo disk 2.4 units off its pivot, pieces up to 1150 units/s after "start again").
//        On an open floor it is calm. B-016: the hall doesn't check that a big robot fits where it is put down.
const KNOWN_CASES = { '6:86': ['joint', 'reset'] };

// Parts that reach more than OVERLAP into their parent on a socket (at some turn): parent.socket → children.
// "Weird is allowed", so these build and drive – they only look pushed into each other. The workshop has to decide
// what to do with them (move the sockets out, or lift a part that doesn't fit). A NEW pair here means a new part or
// socket overlaps: look at it (npm run parts) before adding it to the list.
// The wheels-and-bodies parts (0.3.0) added only pairs of the same kind: big flat parts (the other chassis, the big
// wheel lying flat) on a car's top, and anything wide on the 3-wheeler's sides, reach into the cars' fenders and
// armour guards. The plate's and the box's sockets, and the 4-wheeler's sides (on its guards), are clean.
const BODIES = ['chassis-car3', 'chassis-car4', 'chassis-plate', 'chassis-box'];
const KNOWN_TIGHT = {
  'chassis-car3.top': BODIES,
  'chassis-car3.left': [...BODIES, 'brain', 'power-aa', 'mover-wheel', 'mover-wheel-big', 'claw'],
  'chassis-car3.right': [...BODIES, 'brain', 'power-aa', 'mover-wheel', 'mover-wheel-big', 'claw'],
  'chassis-car3.top-front-left': [...BODIES, 'brain', 'mover-wheel-big'],
  'chassis-car3.top-front-right': [...BODIES, 'brain', 'mover-wheel-big'],
  'chassis-car3.top-back-left': [...BODIES, 'brain', 'power-aa', 'mover-wheel', 'mover-wheel-big'],
  'chassis-car3.top-back-right': [...BODIES, 'brain', 'power-aa', 'mover-wheel', 'mover-wheel-big'],
  'chassis-car4.top': BODIES,
  'chassis-car4.back': BODIES,
  'chassis-car4.top-front-left': [...BODIES, 'brain', 'power-aa', 'mover-wheel-big'],
  'chassis-car4.top-front-right': [...BODIES, 'brain', 'power-aa', 'mover-wheel-big'],
  'chassis-car4.top-back-left': [...BODIES, 'brain', 'power-aa', 'mover-wheel-big'],
  'chassis-car4.top-back-right': [...BODIES, 'brain', 'power-aa', 'mover-wheel-big'],
  'brain.top': ['chassis-car3', 'chassis-car4', 'chassis-box', 'brain', 'mover-wheel-big'],
};

test(`${COUNT} random weird robots (seed ${SEED}) build, drive and reset sanely`, async () => {
  const { cases, text } = await runFuzz(SEED, COUNT);
  console.log(text);
  const bad = cases.filter(c => !c.findings.every(f => KNOWN_CASES[c.seed]?.includes(f.split(':')[0])));
  assert.deepEqual(bad.map(c => c.seed), [], 'cases with findings (replay one with: npm run fuzz -- --case=<seed>)');
  const gone = Object.keys(KNOWN_CASES).filter(seed => cases.some(c => c.seed === seed && !c.findings.length));
  assert.deepEqual(gone, [], 'known cases that are fine now: take them out of KNOWN_CASES');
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
