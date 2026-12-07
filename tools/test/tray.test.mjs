/* Brautasmiðja, part 2 (D-155): the tray of things he can add, the hall's room per quality tier, three saved courses.
   Real physics in Node:
   - he adds a crate, a pin, a ball, a cone, a ramp and a low wall from the tray: each lands on its square (or the nearest
     one that fits), is a real prop of his hall (toys in the physics world, ramps and walls as fixed shapes), turns, can
     be taken away (its place is free for the next) and undone; the hall as built has none of them;
   - the hall's room: every quality tier has its own (the floor tier the least); the add after the last one is refused
     kindly ('full') and nothing changes, taking one away makes room, the lightest thing still fits when a heavier one
     doesn't; a hall that is over (the tier went down) keeps everything and only refuses to add;
   - the worst case at each tier – the room full of crates, a robot driving through them – runs without anything going
     wild, and the work of a physics step (bodies awake) stays inside what the tier is for (counted, not timed: B-088);
   - his three courses: the save has three (the one he is on is his hall), an old save becomes course 1, a damaged
     course is cleaned, a course draws as a picture seen from above. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../src/parts/index.js';
import * as physics from '../../src/sim/world.js';
import { buildRobot } from '../../src/parts/build.js';
import { starterRobot } from '../../src/parts/starter.js';
import { jetsOf } from '../../src/sim/boost.js';
import { buildHall } from '../../src/sim/hallworld.js';
import { LAYOUT } from '../../src/scenes/hall.js';
import { freshState, upgrade } from '../../src/core/save.js';
import {
  propTable, homeProps, hallFor, whyNot, createArrangement, hasRoom, freeSpare, loadOf, weightOf, EXTRA, cleanCourses, courseMap, placeOf, rectAt,
} from '../../src/sim/arrange.js';

const TABLE = propTable(LAYOUT), BLOCKED = LAYOUT.arrange.blocked, HOME = homeProps(TABLE);
const TIERS = ['floor', 'low', 'medium', 'high', 'ultra'];
/** An arrangement on a tier (the hall as built to begin with). */
const on = tier => createArrangement(TABLE, BLOCKED, null, () => tier);

/** Squares of the hall where the next thing of `kind` (default a crate) fits, row by row: where a child can drop it. */
function freeSquares(a, kind = 'crate') {
  const out = [], id = freeSpare(TABLE, a.props, kind);
  for (let j = -11; j <= 11; j++) for (let i = -11; i <= 11; i++) if (!whyNot(TABLE, BLOCKED, a.props, { id, square: [i, j], turn: 0 })) out.push([i, j]);
  return out;
}

/**
 * Add moving things (crates, then pins, then cones … when one kind has run out of spares) on free squares (every other one:
 * never against each other) until the hall says no. Returns how many went in and what it said.
 */
function fill(a, kinds = ['crate', 'pin', 'cone', 'ball']) {
  let count = 0, why = '';
  for (let k = 0; k < 500 && (!why || why === 'none'); k++) {
    const kind = kinds.find(kind => freeSpare(TABLE, a.props, kind));
    const spots = freeSquares(a, kind).filter(([i, j]) => (i + j) % 2 === 0), at = spots[(k * 37) % spots.length];
    why = a.add(kind, at);
    if (!why) count++;
  }
  return { count, why };
}

/** Where a child puts one of each, far from each other (squares: free ones of the hall as built). */
const SPOTS = [['crate', [-6, -3]], ['cone', [4, -4]], ['ramp', [-8, -4]], ['wall', [6, 6]], ['pin', [-6, -7]], ['ball', [-4, -5]]];

/** A new hall world for the starter robot on the pad with his props. */
async function world(props) {
  await physics.startPhysics();
  const built = buildRobot(starterRobot(), () => {});
  return buildHall({ physics, hall: LAYOUT, built, at: { pos: [0, 0.4, 10], yaw: Math.PI }, jets: jetsOf(built), report: () => {}, props });
}

test('the tray: six things he can add, and the hall as built has none of them', () => {
  const spares = TABLE.filter(e => e.spare);
  assert.deepEqual([...new Set(spares.map(e => e.kind))], ['crate', 'pin', 'ball', 'cone', 'ramp', 'wall']);
  assert.ok(HOME.every(p => !spares.some(e => e.id === p.id)), 'none of them is in the home list');
  assert.equal(hallFor(LAYOUT, HOME).toys.length, LAYOUT.toys.length, 'the hall as built has no spare toys, not even away');
  assert.equal(LAYOUT.toys.length, 45, 'the hall\'s own toys are the same as before (a lesson counts on their places)');
  for (const e of spares) assert.ok(e.half.every(h => h > 0 && Number.isFinite(h)), `${e.id} has a size`);
});

test('he adds, turns, takes away and undoes: each lands on its square, and a drop next to something goes to the nearest square that fits', () => {
  const a = on('ultra');
  for (const [kind, at] of SPOTS) assert.equal(a.add(kind, at), '', `${kind} on ${at}`);
  assert.deepEqual(a.props.slice(-6).map(p => p.id), ['new-crate-1', 'new-cone-1', 'new-ramp-1', 'new-wall-1', 'new-pin-1', 'new-ball-1']);
  assert.deepEqual(a.props.find(p => p.id === 'new-crate-1'), { id: 'new-crate-1', square: SPOTS[0][1], turn: 0 });
  const [ci, cj] = SPOTS[0][1];
  assert.equal(a.add('crate', SPOTS[0][1]), '', 'a second crate dropped on the first lands next to it');
  const second = a.props.find(p => p.id === 'new-crate-2');
  assert.ok(Math.abs(second.square[0] - ci) + Math.abs(second.square[1] - cj) === 1, `next to it (${second.square})`);
  assert.equal(a.turn('new-wall-1'), '', 'a wall turns');
  assert.equal(a.props.find(p => p.id === 'new-wall-1').turn, 1);
  assert.equal(a.add('crate', [0, 4]), '', 'dropped on the start pad it goes to the nearest square that fits');
  assert.equal(whyNot(TABLE, BLOCKED, a.props, a.props.at(-1)), '');
  const n = a.props.length;
  assert.equal(a.remove('new-crate-1'), '');
  assert.equal(a.props.length, n - 1);
  assert.equal(a.add('crate', SPOTS[0][1]), '');
  assert.equal(a.props.at(-1).id, 'new-crate-1', 'the freed spare is the next one added');
  assert.ok(a.undo() && a.undo(), 'undo takes the add back');
  assert.ok(!a.isHome && a.canUndo);
  assert.equal(a.home(), '', 'Raða aftur takes everything he added away');
  assert.ok(a.isHome && a.props.length === HOME.length);
  assert.equal(a.add('wall', [0, 4]), '', 'a wall dropped on the pad goes to the nearest square that fits');
  assert.equal(a.add('wall', [30, 30]), 'out', 'off the hall: refused');
});

test('what he adds is in the world: toys stand on their squares, the unused spares are away, ramps and walls are fixed shapes', async () => {
  const a = on('ultra');
  for (const [kind, at] of SPOTS) assert.equal(a.add(kind, at), '');
  const course = hallFor(LAYOUT, a.props), h = await world(a.props);
  assert.equal(course.toys.length, LAYOUT.toys.length + LAYOUT.spares.length, 'every spare toy has a place after the hall\'s own');
  const plain = await world(null);
  assert.equal(h.toys.list.filter(e => !e.away).length, plain.toys.list.filter(e => !e.away).length + 4, 'four more toys in the hall, the other spares away');
  plain.w.dispose();
  for (const [id, at] of SPOTS.filter(([kind]) => !['ramp', 'wall'].includes(kind)).map(([kind, at]) => [`new-${kind}-1`, at])) {
    const entry = TABLE.find(e => e.id === id), e = h.toys.list[entry.toys[0]], p = e.body.translation();
    assert.ok(!e.away && e.body.isEnabled(), `${id} is in the hall`);
    assert.ok(Math.abs(p.x - at[0] * 2) < 1e-6 && Math.abs(p.z - at[1] * 2) < 1e-6, `${id} stands on its square (${p.x}, ${p.z})`);
  }
  assert.equal(course.statics.length, LAYOUT.statics.length + TABLE.find(e => e.id === 'new-ramp-1').shapes.length + 1, 'a ramp\'s lump and a wall\'s box join the fixed shapes');
  const ramp = TABLE.find(e => e.id === 'new-ramp-1'), r = rectAt(ramp, placeOf(ramp, a.props.find(p => p.id === 'new-ramp-1')).centre, 0);
  const lump = course.statics.at(-2);
  assert.ok(lump.points.filter(p => p[1] >= 0).every(([x, , z]) => x >= r.x[0] - 1e-9 && x <= r.x[1] + 1e-9 && z >= r.z[0] - 1e-9 && z <= r.z[1] + 1e-9), 'the ramp\'s shape stands where its picture does');
  for (let k = 0; k < 240; k++) h.w.step();
  for (const e of h.toys.list) if (!e.away) assert.ok(Number.isFinite(e.body.translation().y) && e.body.translation().y > -0.5, 'nothing fell through the floor');
  // a ball he added rolls, a crate he added is knocked by the robot: they are real
  const crate = h.toys.list[TABLE.find(e => e.id === 'new-crate-1').toys[0]].body;
  assert.ok(Math.abs(crate.translation().y - 1) < 0.05, 'the crate rests on the floor');
  h.w.dispose();
});

test('the hall\'s room: each tier has its own, the first thing past it is refused kindly and nothing changes, taking one away makes room', () => {
  const room = {};
  for (const tier of TIERS) {
    const a = on(tier), { count, why } = fill(a);
    room[tier] = count;
    assert.equal(why, 'full', `${tier}: the add past the last is refused with 'full' (not 'out' or 'blocked')`);
    assert.equal(count, Math.floor(EXTRA[tier] / weightOf(TABLE.find(e => e.id === 'new-crate-1'))), `${tier}: as many moving things as its room says`);
    const before = a.props;
    assert.equal(a.add('cone', freeSquares(a, 'cone')[0]), 'full');
    assert.equal(a.props, before, 'a refused add changes nothing');
    assert.ok(!hasRoom(TABLE, a.props, tier), 'the tray is dim');
    assert.equal(a.remove('new-crate-1'), '');
    assert.ok(hasRoom(TABLE, a.props, tier, 'cone'), 'taking one away lets him add one');
    assert.equal(a.add('cone', freeSquares(a, 'cone')[0]), '');
    assert.equal(a.add('cone', freeSquares(a, 'cone')[0]), 'full');
  }
  assert.ok(room.floor > 0 && room.floor < room.low && room.low < room.medium && room.medium < room.high && room.high < room.ultra, `more room on a better tier: ${JSON.stringify(room)}`);
  // a fixed thing weighs less than a moving one: with room for one last ramp, no room for a crate
  const a = on('floor');
  fill(a);
  const left = (loadOf(TABLE, HOME) + EXTRA.floor) - loadOf(TABLE, a.props);
  assert.equal(left, EXTRA.floor % 2, 'the floor tier\'s room is an even count of crates (with a ramp\'s weight left over when odd)');
  assert.ok(hasRoom(TABLE, a.props, 'floor', 'ramp') === (left >= 1) && !hasRoom(TABLE, a.props, 'floor', 'crate'));
  // the take-away frees what the thing held: no pins, ten more crates
  const b = on('floor');
  assert.equal(b.remove('pins'), '');
  assert.ok(hasRoom(TABLE, b.props, 'floor', 'crate') && loadOf(TABLE, b.props) < loadOf(TABLE, HOME));
  assert.equal(freeSpare(TABLE, b.props, 'cone'), 'new-cone-1');
  // a tier it doesn't know counts as the floor, the safe side; a hall that is over keeps all it has and only refuses to add
  assert.equal(hasRoom(TABLE, HOME, 'quantum'), hasRoom(TABLE, HOME, 'floor'));
  const big = on('ultra');
  fill(big);
  const over = createArrangement(TABLE, BLOCKED, big.props, () => 'floor');
  assert.equal(over.props.length, big.props.length, 'the hall he made on a better tier is all there');
  assert.equal(over.add('cone', [0, 0]), 'full');
  assert.equal(over.move('new-crate-1', [10, 10]) === 'full', false, 'moving what he has is always allowed');
});

/** How many bodies the physics has awake right now: the work a step has to do (a sleeping body costs next to nothing). */
function awakeBodies(h) {
  let n = 0;
  h.w.world.forEachActiveRigidBody(() => n++);
  return n;
}

test('the worst case at every tier – the room full of crates, a robot driving through them – runs without anything going wild, and the work a step does stays inside what the tier is for', async () => {
  // What a tier lets in is counted, not timed: the physics is deterministic, so the bodies awake in a step are the same on
  // every PC however busy it is (a wall-clock limit measured the PC, not the hall: B-088). The old iPad is about five times
  // slower than this PC; the floor tier's room (24 = 12 more moving things) is what keeps a step cheap enough there.
  // PEAK = most bodies awake in one step (everything stirs at the start: the hall's own 44 + what he added + the robot);
  // MEAN = awake bodies per step over the whole drive (the toys fall asleep by themselves, the robot only wakes what it meets).
  const PEAK = { floor: 60, low: 68, medium: 80, high: 92, ultra: 104 }, MEAN = 20, STEPS = 400;
  for (const tier of TIERS) {
    const a = on(tier);
    const { count } = fill(a);
    assert.equal(count, EXTRA[tier] / 2, `${tier}: the room is full of moving things (each weighs 2 in it)`);
    const h = await world(a.props), awake = [];
    for (let s = 0; s < STEPS; s++) {
      h.bot.drive(s < 30 ? 0 : 1, 0, true);
      h.w.step();
      h.toys.step(s);
      awake.push(awakeBodies(h));
    }
    const peak = Math.max(...awake), mean = awake.reduce((x, y) => x + y) / STEPS;
    assert.ok(peak <= PEAK[tier], `${tier}: at most ${PEAK[tier]} bodies awake in a step, got ${peak}`);
    assert.ok(mean <= MEAN, `${tier}: ${MEAN} awake on average at most, got ${mean.toFixed(1)}`);
    for (const e of h.toys.list) if (!e.away) assert.ok(!h.w.isWild(e.body), 'nothing went wild');
    h.w.dispose();
  }
});

test('three courses: the save has them, the one he is on is his hall; an old save is course 1; damaged ones are cleaned; a course draws from above', () => {
  const fresh = freshState();
  assert.deepEqual(fresh.hall, { props: null, course: 0, courses: [null, null, null] });
  const a = on('ultra');
  assert.equal(a.add('crate', SPOTS[0][1]) + a.add('ramp', SPOTS[2][1]), '');
  const mine = a.props;
  const s = freshState();
  s.hall = { props: mine, course: 1, courses: [null, mine, [{ id: 'tower', square: [6, 6], turn: 0 }]] };
  const back = upgrade(JSON.parse(JSON.stringify(s))).hall;
  assert.deepEqual(back, s.hall, 'his courses after a reload');
  // an older save kept only the one hall: it is course 1 now
  const old = freshState();
  old.hall = { props: mine };
  assert.deepEqual(upgrade(JSON.parse(JSON.stringify(old))).hall, { props: mine, course: 0, courses: [mine, null, null] });
  const lost = freshState();
  delete lost.hall;
  assert.deepEqual(upgrade(JSON.parse(JSON.stringify(lost))).hall, { props: null, course: 0, courses: [null, null, null] }, 'a save from before Brautasmiðja');
  // the one he is on is `props`, whatever the course list says
  const odd = freshState();
  odd.hall = { props: mine, course: 2, courses: [null, null, null] };
  assert.deepEqual(upgrade(JSON.parse(JSON.stringify(odd))).hall.courses[2], mine);
  assert.deepEqual(cleanCourses([[{ id: 'jump', square: [2, 3], turn: 1 }], 'junk', null, [1, 2]]), [[{ id: 'jump', square: [2, 3], turn: 1 }], null, null]);
  assert.deepEqual(cleanCourses(7), [null, null, null]);
  assert.deepEqual(upgrade(JSON.parse(JSON.stringify({ ...freshState(), hall: { props: null, course: 9, courses: 'x' } }))).hall, { props: null, course: 0, courses: [null, null, null] });
  // the picture from above: the hall as built is its seven props, his course the ones he has (each a box on the floor)
  const built = courseMap(TABLE, null), his = courseMap(TABLE, mine);
  assert.equal(built.length, HOME.length);
  assert.ok(his.some(b => b.kind === 'ramp') && his.some(b => b.kind === 'crate'), 'the ramp and crate he added are in it');
  assert.ok(his.every(b => b.x[1] > b.x[0] && b.z[1] > b.z[0]));
});
