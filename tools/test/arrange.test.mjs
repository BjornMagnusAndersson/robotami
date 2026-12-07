/* Brautasmiðja, part 1 (D-155, src/sim/arrange.js): the test hall's props as data he can move, turn and take away.
   Real physics in Node:
   - the hall as built is unchanged, to the bit: its layout's numbers are today's (a fingerprint), the props' home list
     gives the very same fixed shapes and toys, and a world made from it has every body where the hall's own world has it
     (the lessons' knife-edge tests depend on it);
   - his changes, the way a child makes them: a crate tower dragged across the hall, the jump ramp turned to face the
     pins (out in the open – at home it doesn't fit turned, so it stays and shakes), the pins taken away, one undo; each
     can't go wrong: off the hall, onto the start pad, onto the goal or another prop is refused and changes nothing, and
     a drop a square off lands on the nearest square that fits;
   - his hall in a world: the tower's crates stand on its new square, the ramp's shapes are turned with it, the pins he
     took away are out of the physics; "start again" makes the same world from his hall;
   - the save: a fresh game and an old save have the hall as built (null), his list comes back the same after a reload,
     a damaged one is cleaned;
   - a lesson never uses his hall: the world it is made with is the hall as built, whatever he arranged (and the jump
     tape puts the ramp back home for its measuring). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import '../../src/parts/index.js';
import * as physics from '../../src/sim/world.js';
import { buildRobot } from '../../src/parts/build.js';
import { starterRobot } from '../../src/parts/starter.js';
import { jetsOf } from '../../src/sim/boost.js';
import { buildHall } from '../../src/sim/hallworld.js';
import { LAYOUT } from '../../src/scenes/hall.js';
import { freshState, upgrade } from '../../src/core/save.js';
import {
  propTable, homeProps, hallFor, whyNot, worldProps, sameHall, cleanProps, createArrangement, placeOf, rectAt, SQUARE,
} from '../../src/sim/arrange.js';

const TABLE = propTable(LAYOUT), BLOCKED = LAYOUT.arrange.blocked, HOME = homeProps(TABLE);
// the hall's fixed shapes and toys as they were before Brautasmiðja (a fingerprint of their numbers): the hall as
// built must stay exactly this
const BEFORE = 'f05480d2405f2ead990795809634b3ab6fc6744b38812bde422c2e2aeecde0dc';

/** His hall after the changes, made through the editor as the mode makes them. */
function arranged(changes) {
  const a = createArrangement(TABLE, BLOCKED, null);
  for (const [what, id, square] of changes) assert.equal(a[what](id, square), '', `${what} ${id} ${square ?? ''}`);
  return a.props;
}

/** A new hall world for the starter robot on the pad with his props (null: the hall as built). */
async function world(props) {
  await physics.startPhysics();
  const built = buildRobot(starterRobot(), () => {});
  return buildHall({ physics, hall: LAYOUT, built, at: { pos: [0, 0.4, 10], yaw: Math.PI }, jets: jetsOf(built), report: () => {}, props });
}

/** Every loose body's place and whether it is in the world, and the fixed shapes' colliders (where, what size). */
function bodies(h) {
  const toys = h.toys.list.map(e => ({ at: { ...e.body.translation() }, turn: { ...e.body.rotation() }, on: e.body.isEnabled() }));
  const fixed = [];
  h.w.world.forEachCollider(c => { if (c.parent()?.isFixed()) fixed.push({ at: { ...c.translation() }, kind: c.shape.type }); });
  return { toys, fixed };
}

test('the hall as built is unchanged: the same numbers, and his home list gives the very same shapes, toys and world', async () => {
  const print = createHash('sha256').update(JSON.stringify({ statics: LAYOUT.statics, toys: LAYOUT.toys })).digest('hex');
  assert.equal(print, BEFORE, 'the hall\'s layout is today\'s, to the bit');
  const home = hallFor(LAYOUT, HOME);
  assert.equal(home.statics.length, LAYOUT.statics.length);
  home.statics.forEach((s, i) => assert.equal(s, LAYOUT.statics[i], `fixed shape ${i} is the hall's own`));
  home.toys.forEach((t, i) => assert.equal(t, LAYOUT.toys[i], `toy ${i} is the hall's own`));
  for (const prop of HOME) assert.equal(whyNot(TABLE, BLOCKED, HOME, prop), '', `${prop.id} stands where it may at home`);
  const [a, b] = [await world(null), await world(HOME)];
  assert.deepEqual(bodies(b), bodies(a), 'a world from the home list has every body where the hall\'s own world has it');
  a.w.dispose(); b.w.dispose();
});

test('the props he may move: the crate tower, two crates, the pins, the dominoes, the ball and the jump ramp', () => {
  assert.deepEqual(TABLE.filter(e => !e.spare).map(e => e.id), ['tower', 'crate-corner', 'crate-back', 'pins', 'dominoes', 'ball', 'jump']);
  const pins = TABLE.find(e => e.id === 'pins'), jump = TABLE.find(e => e.id === 'jump');
  assert.equal(pins.toys.length, 10);
  assert.ok(pins.toys.every(i => LAYOUT.toys[i].kind === 'pin'));
  assert.ok(jump.statics.length >= 1 && jump.statics.every(i => LAYOUT.statics[i].type === 'hull'), 'the jump ramp is the hall\'s ramp shapes');
  assert.deepEqual(jump.half, [3.5, 4.75], 'the ramp takes 7 × 9.5 units of floor (its feet, not what reaches under the floor)');
});

test('a child arranges: the tower across the hall, the ramp out in the open and turned to the pins, the pins away, one undo', () => {
  const a = createArrangement(TABLE, BLOCKED, null);
  assert.ok(a.isHome && !a.canUndo);
  assert.equal(a.move('tower', [6, 6]), '', 'the crate tower goes to the other side of the pad');
  assert.equal(a.turn('jump'), 'out', 'turned at home the ramp would reach past the low wall (or onto the ramp hill): it stays, and shakes');
  assert.equal(a.props.find(p => p.id === 'jump').turn, 0);
  assert.equal(a.move('jump', [-4, -2]), '', 'the ramp out in the open, by the taped loop');
  assert.equal(a.turn('jump'), '', 'turned there, it lies across the hall');
  assert.equal(a.remove('pins'), '');
  assert.ok(!a.props.some(p => p.id === 'pins'));
  assert.ok(a.undo(), 'one undo');
  assert.ok(a.props.some(p => p.id === 'pins'), 'undo brings the pins back');
  assert.deepEqual(a.props.find(p => p.id === 'tower'), { id: 'tower', square: [6, 6], turn: 0 });
  assert.deepEqual(a.props.find(p => p.id === 'jump'), { id: 'jump', square: [-4, -2], turn: 1 });
  assert.ok(!a.isHome && a.canUndo);
  assert.equal(a.home(), '', 'Raða aftur');
  assert.ok(a.isHome && sameHall(a.props, HOME));
  assert.ok(a.undo() && !a.isHome, 'undo takes Raða aftur back too');
});

test('nothing can go wrong: off the hall, onto the pad, the goal or another prop is refused and changes nothing', () => {
  const a = createArrangement(TABLE, BLOCKED, null), before = a.props;
  assert.equal(a.move('jump', [12, -12]), 'out', 'the ramp in the corner would reach past the low walls');
  assert.equal(a.move('dominoes', [0, 9]), 'blocked', 'the dominoes onto the start pad and the garden');
  assert.equal(a.move('ball', [-5, -11]), 'blocked', 'the ball into the goal');
  assert.equal(a.move('jump', [2, -3]), 'taken', 'the ramp onto the pins');
  assert.equal(a.props, before, 'nothing changed');
  assert.ok(!a.canUndo);
  for (const [id, square] of [['tower', [0, 4]], ['crate-back', [-1, 4]]]) {
    assert.equal(a.move(id, square), '', `${id} dropped on the pad's edge lands on the nearest square that fits`);
    const prop = a.props.find(p => p.id === id);
    assert.equal(whyNot(TABLE, BLOCKED, a.props, prop), '');
    assert.ok(Math.abs(prop.square[0] - square[0]) <= 1 && Math.abs(prop.square[1] - square[1]) <= 1, `next to where he dropped it (${prop.square})`);
  }
});

test('his hall in a world: the tower on its new square, the ramp turned, the pins out of the physics; start again makes it the same', async () => {
  const props = arranged([['move', 'tower', [6, 6]], ['move', 'jump', [-4, -2]], ['turn', 'jump'], ['remove', 'pins']]);
  const h = await world(props), tower = TABLE.find(e => e.id === 'tower'), pins = TABLE.find(e => e.id === 'pins');
  for (const i of tower.toys) {
    const p = h.toys.list[i].body.translation();
    assert.ok(Math.abs(p.x - 6 * SQUARE) < 1e-6 && Math.abs(p.z - 6 * SQUARE) < 1e-6, `a tower crate stands on square 6, 6 (${p.x}, ${p.z})`);
  }
  for (const i of pins.toys) assert.ok(h.toys.list[i].away && !h.toys.list[i].body.isEnabled(), `pin ${i} is out of the hall`);
  const course = hallFor(LAYOUT, props), jump = TABLE.find(e => e.id === 'jump');
  const r = rectAt(jump, placeOf(jump, props.find(p => p.id === 'jump')).centre, 1);
  assert.deepEqual(r, { x: [-8 - 4.75, -8 + 4.75], z: [-4 - 3.5, -4 + 3.5] }, 'turned, the ramp lies across the hall');
  for (const i of jump.statics) {
    const above = course.statics[i].points.filter(p => p[1] >= 0);
    assert.ok(above.every(([x, , z]) => x >= r.x[0] - 1e-9 && x <= r.x[1] + 1e-9 && z >= r.z[0] - 1e-9 && z <= r.z[1] + 1e-9), 'its shapes stand where it does');
  }
  for (let k = 0; k < 120; k++) h.w.step();
  const run = h => h.toys.list.map(e => ({ ...e.body.translation() }));
  const again = await world(props);
  for (let k = 0; k < 120; k++) again.w.step();
  assert.deepEqual(run(again), run(h), 'a new world from his hall plays out the same');
  h.w.dispose(); again.w.dispose();
});

test('the save: a fresh game and an old save have the hall as built; his hall comes back the same; a damaged one is cleaned', () => {
  assert.equal(freshState().hall.props, null);
  const old = freshState();
  delete old.hall;
  assert.equal(upgrade(JSON.parse(JSON.stringify(old))).hall.props, null, 'a save from before Brautasmiðja: the hall as built');
  const props = arranged([['move', 'tower', [6, 6]], ['remove', 'pins']]);
  const s = freshState();
  s.hall.props = props;
  assert.deepEqual(upgrade(JSON.parse(JSON.stringify(s))).hall.props, props, 'his hall after a reload');
  assert.deepEqual(cleanProps([{ id: 'tower', square: [99, 2], turn: 1 }, { id: 'ball', square: [1.5, 0] }, { id: 'jump', square: [2, 3], turn: 6 }, 'x', { id: 'jump', square: [0, 0] }]),
    [{ id: 'jump', square: [2, 3], turn: 2 }], 'off the hall, half squares, junk and a second copy are dropped; a turn is 0–3');
  assert.equal(cleanProps('everything'), null);
  assert.deepEqual(hallFor(LAYOUT, [{ id: 'flying-saucer', square: [0, 0], turn: 0 }, ...HOME]).toys, LAYOUT.toys, 'a prop from a newer version is left out');
});

test('a lesson never uses his hall: its world is the hall as built; the jump tape puts the ramp back home for its tape', () => {
  const props = arranged([['move', 'tower', [6, 6]], ['move', 'jump', [-4, -2]], ['remove', 'pins']]);
  assert.equal(worldProps(TABLE, props, { lesson: true, jumpTape: false }), null, 'a lesson: the hall as built');
  assert.equal(worldProps(TABLE, props, { lesson: true, jumpTape: true }), null);
  assert.equal(worldProps(TABLE, props, { lesson: false, jumpTape: false }), props, 'free play: his hall');
  assert.equal(worldProps(TABLE, null, { lesson: false, jumpTape: true }), null);
  const taped = worldProps(TABLE, props, { lesson: false, jumpTape: true });
  assert.deepEqual(taped.find(p => p.id === 'jump'), HOME.find(p => p.id === 'jump'), 'the jump tape: the ramp at home');
  assert.deepEqual(taped.find(p => p.id === 'tower'), props.find(p => p.id === 'tower'), '…and the rest of his hall as he left it');
});
