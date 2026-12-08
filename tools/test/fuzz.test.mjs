/* The weird-robot fuzz in `npm test` (the tool is tools/fuzz.mjs – read its top comment first).

     npm test                                          → 300 random robots from seed 1 (about 20 s)
     FUZZ=500 FUZZ_SEED=7 node --test tools/test/fuzz.test.mjs      → a longer run from another seed
     npm run fuzz -- --case=7:123                      → replay one case from the table: its data and all it found

   Every finding is a bug: fix its cause. Only when a bug is real, written down in BUGS.md and too big to fix now, its
   case goes into KNOWN_CASES with the bug's number, so the run stays green and the bug stays visible. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Matrix4, Vector3 } from 'three/webgpu';
import { PARTS } from '../../src/parts/index.js';
import { starterRobot } from '../../src/parts/starter.js';
import { runFuzz, checkRobot, cleanFindings, randomRobot } from '../fuzz.mjs';
import { fitOnSocket, measure, onSocket, OVERLAP } from '../../src/parts/seat.js';
import { cleanRobot } from '../../src/parts/robot.js';
import { BUILDS } from '../builds.mjs';
import { buildRobot } from '../../src/parts/build.js';
import { clearSpot } from '../../src/sim/robot.js';
import { LAYOUT } from '../../src/scenes/hall.js';
import { TOL } from '../validate.mjs';

const SEED = process.env.FUZZ_SEED ?? '1', COUNT = Number(process.env.FUZZ) || 300;

// Cases with a known, written-down bug: seed → the kinds of findings it gives (see BUGS.md).
// (6:86, a 30-part chain about 29 units long that started inside the ramp hill, is fine since a robot starts on the
// nearest clear spot: B-018.)
// 2:212 – a 30-part robot hangs a long, heavy chain (4-wheelers, boxes, long arms, monster wheels …) from one servo's
//        disk; landing at the start it stretches that joint about 1.5 units for a few steps. B-002: joint stretch on
//        hard landings comes from the solver's 4 iterations (left as is).
const KNOWN_CASES = { '2:212': ['joint'] };

// Cables that pass through the robot on their way (not just into a part that covers their port), per random robot at
// most. Measured 0.21–0.34 over seeds 1–3 since cables lie along the skin (0.45–0.55 with arches round the parts,
// 2.1–2.3 before that; B-012).
const CABLES_PER_ROBOT = 0.4;

// The parts that sit on a spacer on a socket (at some turn): parent.socket → children. These are the pairs that sank
// into their parent before spacers came (B-011): big flat parts on the cars' tops and corners reached into their
// fenders and armour guards, anything wide on the 3-wheeler's sides into its own wheel, and big parts on the brain's top
// into its antenna (src/parts/seat.js). (The scoop on the cars' sides and corners, and the 3-wheeler on the
// 4-wheeler's back, were on that list by a hair: they reach in 0.20 at most, which is allowed.) A new pair here means a
// new part or socket sinks in: look at it on its spacer (npm run parts -- spacers) before adding it. (The gift parts:
// the monster wheel wherever the big wheel is, the wide light bar on the cars' sides and corners, and the Kraftservó's
// wide flange on the 3-wheeler's sides and back corners. The horn's bell hangs out over its foot, so it is lifted there
// too. The free wheel is a Hjól's tyre on an axle: where the Hjól is. The mower's wide dome, standing up off a top corner
// or a side, reaches into the car's own wheel or the brain's antenna like the other tools; on a front it hangs clear.
// Ofurheili is lifted wherever Heili is; nothing new sinks into its own sockets. The armour wedge is wide and long, made
// for a front: off a side, a top corner or the brain's top it reaches into a wheel, a mudguard or the antenna, like the
// mower; the Lóð only when its carry handles are turned along the 3-wheeler's side, into its wheel. The Lyftigaffall is
// measured as built – its tall hanger standing out of its swan neck – so like the other tools it reaches into the
// cars' wheels and guards on their sides, corners and tops; in play it hangs from its hinge. The drawing cart is lifted
// where the 3-wheeler is; on its own sides wide parts reach into its mudguards, as on the 3-wheeler's – but not the
// claw: its sides sit in front of the wheels – and in its pen well anything wider than the well reaches into the pods
// on both sides of it. The Pennaarmur is made for the well: as built it fits, turned it reaches into a pod. The capes'
// collars and the masks are wide, like the light bar: on the cars' sides and corners and in the pen well they reach into
// a wheel, a mudguard or a pod – the eye mask only where its side knot does. A cape's cloth never counts: it drapes.)
const BODIES = ['chassis-car3', 'chassis-car4', 'chassis-draw', 'chassis-plate', 'chassis-box'];
const TOOLS = ['turntable', 'gripper', 'flipper', 'spinner', 'mower', 'lifter-fork'];
const BIG = ['mover-wheel-big', 'mover-wheel-monster'];
const BRAINS = ['brain', 'brain-super'];      // Ofurheili sits wherever Heili does, a size bigger
const SIDE = [...BODIES, ...BRAINS, 'power-aa', 'power-pack', 'power-lightning', 'power-burst', 'power-solar', 'servo-strong', 'mover-wheel', ...BIG, 'mover-wheel-free', 'claw', ...TOOLS, 'ballast', 'armour-wedge', 'thrower', 'light-bar', 'horn'];
const CORNER3 = [...BODIES, ...BRAINS, ...BIG, 'mower', 'armour-wedge'], BACK3 = [...BODIES, ...BRAINS, 'power-aa', 'power-pack', 'power-lightning', 'servo-strong', 'mover-wheel', ...BIG, 'mover-wheel-free', ...TOOLS, 'armour-wedge', 'thrower', 'light-bar', 'horn'];
const DRAW_SIDE = SIDE.filter(id => id !== 'claw');
const WELL = [...BODIES, ...BRAINS, 'power-aa', 'power-pack', 'power-solar', 'servo-disk', 'servo-strong', ...BIG, 'arm-long', 'arm-tentacle', ...TOOLS, 'armour-wedge', 'thrower', 'pen-arm', 'light-bar', 'horn'];
const COSTUMES = ['cape', 'cape-short', 'mask-band', 'mask-hood', 'mask-visor'];
/** The capes and masks but these. */
const costumes = (...but) => COSTUMES.filter(id => !but.includes(id));
const CORNER4 = [...BODIES, ...BRAINS, 'power-aa', 'power-pack', 'power-lightning', 'power-solar', ...BIG, ...TOOLS, 'armour-wedge', 'thrower', 'light-bar', 'horn'];
const SPACED = {
  'chassis-car3.top': [...BODIES, 'lifter-fork'],
  'chassis-car3.left': [...SIDE, ...costumes('mask-band')],
  'chassis-car3.right': [...SIDE, ...COSTUMES],
  'chassis-car3.top-front-left': [...CORNER3, ...costumes('cape', 'cape-short', 'mask-band')],
  'chassis-car3.top-front-right': [...CORNER3, ...costumes('cape', 'cape-short')],
  'chassis-car3.top-back-left': [...BACK3, ...COSTUMES],
  'chassis-car3.top-back-right': [...BACK3, ...COSTUMES],
  'chassis-car4.top': [...BODIES, 'flipper', 'lifter-fork', 'thrower'],
  'chassis-car4.back': ['chassis-car4', 'chassis-draw', 'chassis-plate', 'chassis-box'],
  'chassis-car4.top-front-left': [...CORNER4, ...COSTUMES],
  'chassis-car4.top-front-right': [...CORNER4, ...COSTUMES],
  'chassis-car4.top-back-left': [...CORNER4, ...COSTUMES],
  'chassis-car4.top-back-right': [...CORNER4, ...COSTUMES],
  'chassis-draw.top': BODIES,
  'chassis-draw.left': [...DRAW_SIDE, ...costumes('mask-band')],
  'chassis-draw.right': [...DRAW_SIDE, ...COSTUMES],
  'chassis-draw.pen': [...WELL, ...costumes('mask-band')],
  'brain.top': ['chassis-car3', 'chassis-car4', 'chassis-draw', 'chassis-box', ...BRAINS, 'power-pack', 'power-solar', ...BIG, 'mower', 'armour-wedge', 'thrower'],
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

test('every part on every socket at every turn touches it, or its spacer; none overlaps; the parts that sank in (B-011) get spacers', () => {
  const spaced = {}, loose = [], tight = [], edgy = [];
  for (const parent of PARTS.all()) {
    for (const socket of parent.sockets) {
      for (const child of PARTS.all()) {
        const fits = [0, 1, 2, 3].map(turn => fitOnSocket(parent, socket.id, child, turn));
        if (fits.some(f => Math.abs(f.lift) > TOL)) loose.push(`${child.id} on ${parent.id}.${socket.id}`);
        if (fits.some(f => f.depth > OVERLAP)) tight.push(`${child.id} on ${parent.id}.${socket.id}`);
        if (fits.some(f => f.spacer)) (spaced[`${parent.id}.${socket.id}`] ??= []).push(child.id);
        // every browser must pick the same spacer: no part pair is a hair from getting one, or from the next step
        for (const turn of [0, 1, 2, 3]) {
          const { depth, need } = measure(parent, socket.id, child, turn), steps = need * 20 - 0.1;
          if (Math.abs(depth - OVERLAP) < 1e-6 || (depth > OVERLAP && Math.abs(steps - Math.round(steps)) < 1e-6)) edgy.push(`${child.id} on ${parent.id}.${socket.id} @${turn}`);
        }
      }
    }
  }
  assert.deepEqual(loose, [], 'parts that float above their socket (or spacer) or are sunk into it');
  assert.deepEqual(tight, [], 'parts that still reach into their parent');
  assert.deepEqual(spaced, SPACED, 'the parts on spacers changed: look at the new ones (npm run parts -- spacers)');
  assert.deepEqual(edgy, [], 'part pairs a hair from a spacer step: browsers might round them differently');
});

test('the fit measure sees a clean fit, and an overlap lifted onto a spacer', () => {
  const car = PARTS.get('chassis-car3'), brain = PARTS.get('brain');
  const good = fitOnSocket(car, 'top', brain, 0), bad = measure(car, 'left', brain, 0), lifted = fitOnSocket(car, 'left', brain, 0);
  assert.ok(good.depth < 0.1 && Math.abs(good.lift) < TOL && good.spacer === 0, `the brain sits cleanly on the car's top (depth ${good.depth.toFixed(2)})`);
  assert.ok(bad.depth > 0.4, `without a spacer the brain on the car's side reaches into the wheel (depth ${bad.depth.toFixed(2)})`);
  assert.ok(lifted.spacer > 0.8 && lifted.spacer < 1 && lifted.depth < 0.1, `on a ${lifted.spacer} spacer it is clear (depth ${lifted.depth.toFixed(2)})`);
});

test('a robot saved before loads the same: its saved data never changes, only a part that sank in sits on a spacer', () => {
  /** Where every part of a robot would sit with no spacers at all: the plain chain of socket matrices. */
  const plain = data => {
    const at = new Map();
    for (const p of cleanRobot(data, () => {}).parts) {
      const parent = p.on && cleanRobot(data, () => {}).parts.find(q => q.n === p.on[0]);
      at.set(p.n, p.on ? at.get(p.on[0]).clone().multiply(onSocket(PARTS.get(parent.part).sockets.find(s => s.id === p.on[1]), p.turn)) : new Matrix4());
    }
    return at;
  };
  // the starter and every example build from before spacers (the player's own robots among them): nothing sank in, so
  // nothing moved at all (the monster car and the twin Kastarar are newer: they sit on spacers on the car's sides)
  for (const [name, make] of [['starter', starterRobot], ...Object.entries(BUILDS).filter(([key]) => !['monsterCar', 'twinThrower'].includes(key))]) {
    const data = make(), saved = JSON.stringify(data), built = buildRobot(data, () => {}), before = plain(data);
    assert.equal(JSON.stringify(data), saved, `${name}: building leaves its saved data alone`);
    assert.ok(built.parts.every(p => p.spacer === null && p.matrix.equals(before.get(p.n))), `${name}: every part where it always was`);
  }
  // a car with a box on its side (it reached into the car's own wheel) and an arm on the box: both move out by the spacer
  const data = { id: 's', v: 1, name: '', parts: [{ n: 1, part: 'chassis-car3' }, { n: 2, part: 'brain', on: [1, 'top'], turn: 0 },
    { n: 3, part: 'chassis-box', on: [1, 'left'], turn: 0 }, { n: 4, part: 'arm-short', on: [3, 'top'], turn: 0 }], wires: [] };
  const saved = JSON.stringify(data), built = buildRobot(data, () => {}), before = plain(data), byN = new Map(built.parts.map(p => [p.n, p]));
  assert.equal(JSON.stringify(data), saved, 'nothing about the spacer is saved');
  const spacer = byN.get(3).spacer, out = new Vector3(1, 0, 0).multiplyScalar(spacer?.height ?? 0);
  assert.ok(spacer && spacer.height > 0.5, `the box on the car's side sits on a spacer (${spacer?.height})`);
  for (const n of [1, 2]) assert.ok(byN.get(n).matrix.equals(before.get(n)) && !byN.get(n).spacer, `part ${n} did not move`);
  for (const n of [3, 4]) {
    const moved = new Vector3().setFromMatrixPosition(byN.get(n).matrix).sub(new Vector3().setFromMatrixPosition(before.get(n)));
    assert.ok(moved.distanceTo(out) < 1e-9, `part ${n} moved out by the spacer's height, along the socket's normal (${moved.toArray()})`);
  }
  assert.ok(built.bodies.find(b => b.key === 'main').colliders.some(c => c.type === 'cylinder' && Math.abs(c.h - spacer.height) < 1e-9), 'the spacer is solid, in the body of the car');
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
  // case 2:58 is too big for the pad: there it would reach into something fixed (the fuzz draws from the whole catalogue:
  // a new part draws other robots, so pick a new case then)
  const wide = buildRobot(randomRobot('2:58').data, () => {}), spot = clearSpot(wide, spawn, LAYOUT.statics);
  assert.notDeepEqual(spot, spawn.pos, "case 2:58 doesn't fit on the pad");
  assert.ok(Math.abs(spot[0]) <= LAYOUT.spawn.area && Math.abs(spot[2]) <= LAYOUT.spawn.area && spot[1] === spawn.pos[1], `inside the driving area (${spot})`);
  assert.ok(Math.hypot(spot[0] - spawn.pos[0], spot[2] - spawn.pos[2]) < 5, `and near the pad (${spot})`);
  assert.deepEqual(clearSpot(wide, { ...spawn, pos: spot }, LAYOUT.statics), spot, 'where it was put, it fits');
});
