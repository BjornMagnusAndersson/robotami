/* Unit tests for placing parts on the build screen (src/workshop/place.js): the tray's tabs, where the free
   sockets are and how a part sits on one (on a spacer where it would sink in), which ring a finger is near, the paint a new part gets, the info card's
   facts and how far the camera must back away, and that the socket rings share one GPU program (src/workshop/ghost.js).
   Uses the real part catalogue and the starter robot. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three/webgpu';
import '../../src/parts/index.js';
import { PARTS, TABS, tabOf } from '../../src/parts/registry.js';
import { buildRobot } from '../../src/parts/build.js';
import { cleanRobot, placeParts } from '../../src/parts/robot.js';
import { starterRobot } from '../../src/parts/starter.js';
import { addPart, freeSockets, removePart } from '../../src/workshop/edit.js';
import { trayOf, socketSpots, seatOn, nearest, paintFor, factsOf, fitDistance, SNAP_PX, HEFT } from '../../src/workshop/place.js';
import { createHolograms } from '../../src/workshop/ghost.js';

/** Fail on any problem the build reports. */
const strict = (code, detail) => assert.fail(`${code} ${detail}`);

test('the tray: every part once, under its tab, tabs in their order, none empty', () => {
  const tray = trayOf(PARTS.all());
  assert.deepEqual(tray.flatMap(g => g.parts.map(d => d.id)).sort(), PARTS.all().map(d => d.id).sort());
  assert.ok(tray.every(g => g.parts.length && g.parts.every(d => tabOf(d) === g.tab)));
  assert.deepEqual(tray.map(g => g.tab), TABS.filter(t => tray.some(g => g.tab === t)));
  assert.ok(tray.some(g => g.tab === 'brain'), 'the brain is in the tray too (one per robot is a limit, not a hidden part)');
});

test("the tray goes by job: the bases with the weight and the armour, wheels alone, the servo next to the turntable with the arms, the tools for an arm's end", () => {
  const ids = tab => trayOf(PARTS.all()).find(g => g.tab === tab).parts.map(d => d.id);
  assert.deepEqual(ids('chassis'), ['chassis-car3', 'chassis-car4', 'chassis-draw', 'chassis-plate', 'chassis-box', 'ballast', 'armour-wedge'], 'the Lóð and the armour go on the body: with the bases');
  assert.deepEqual(ids('mover'), ['mover-wheel', 'mover-wheel-big', 'mover-wheel-monster', 'mover-wheel-free', 'mover-caster', 'mover-feet', 'booster']);
  assert.deepEqual(ids('arm'), ['servo-disk', 'servo-strong', 'turntable', 'arm-short', 'arm-long', 'arm-tentacle'], 'a tentacle goes with the arms: its springy segments don\'t turn by themselves');
  assert.deepEqual(ids('tool').sort(), ['claw', 'flipper', 'gripper', 'lifter-fork', 'mower', 'pen-arm', 'scoop', 'spinner', 'thrower']);
  assert.deepEqual(ids('look'), ['light-bar', 'bubbles', 'light', 'horn', 'antenna', 'flag', 'eye-screen', 'shoulder-spikes', 'plate-riveted', 'cape', 'cape-short', 'mask-band', 'mask-hood', 'mask-visor'], 'the parts for show have their own tab');
  assert.equal(PARTS.get('servo-disk').family, 'mover', 'only the tray changes: the family stays');
});

test('socket spots: one for every free socket, exactly where a part added there sits', () => {
  const robot = starterRobot(), built = buildRobot(robot, strict), spots = socketSpots(robot, built);
  assert.deepEqual(spots.map(s => `${s.n}:${s.socket}`), freeSockets(robot).map(f => `${f.n}:${f.socket}`));
  for (const spot of spots) {
    const { robot: next, n } = addPart(robot, { part: 'arm-short', on: [spot.n, spot.socket] });
    const placed = placeParts(cleanRobot(next, strict)).parts.find(p => p.n === n);
    assert.ok(placed.matrix.equals(spot.matrix), `the ghost on ${spot.n}:${spot.socket} sits where the part will`);
    assert.ok(spot.pos.distanceTo(new Vector3().setFromMatrixPosition(placed.matrix)) < 1e-9);
    assert.ok(Math.abs(spot.normal.length() - 1) < 1e-9 && spot.radius > 0.2 && spot.radius < 1);
  }
  const top = spots.find(s => s.n === 2 && s.socket === 'top');
  assert.ok(top.normal.y > 0.99 && top.size === 'l' && top.radius > spots.find(s => s.size === 's').radius, "the brain's top faces up and has a big ring");
});

test("a ring on a moving piece knows its body, and whether what goes on it swings (off the joint's axis) or twists", () => {
  let { robot } = addPart(starterRobot(), { part: 'servo-disk', on: [1, 'front'] });
  const servo = robot.lastN;
  const spot = (r, name) => socketSpots(r, buildRobot(r, strict)).find(s => `${s.n}:${s.socket}` === name);
  assert.deepEqual([spot(robot, `${servo}:disk`).body, spot(robot, `${servo}:disk`).swing], [`${servo}:disk`, false], 'the middle of the disk: twists');
  assert.deepEqual([spot(robot, `${servo}:horn`).body, spot(robot, `${servo}:horn`).swing], [`${servo}:disk`, true], 'the horn: swings');
  assert.deepEqual([spot(robot, '1:left').body, spot(robot, '1:left').swing], [null, false], "the base's side: does not move");
  ({ robot } = addPart(robot, { part: 'arm-short', on: [servo, 'horn'] }));
  const end = spot(robot, `${robot.lastN}:end`);
  assert.deepEqual([end.body, end.swing], [`${servo}:disk`, true], "the end of an arm on the horn rides on the servo's disk and swings");
  ({ robot } = addPart(robot, { part: 'turntable', on: [1, 'left'] }));
  assert.deepEqual([spot(robot, `${robot.lastN}:top`).body, spot(robot, `${robot.lastN}:top`).swing], [`${robot.lastN}:table`, false], 'the turntable: turns on the spot');
});

test('the ghost sits where the part will: on the spacer it will get where it would sink in, else right on the socket', () => {
  const robot = starterRobot(), built = buildRobot(robot, strict);
  let spaced = 0;
  for (const spot of socketSpots(robot, built)) {
    for (const def of PARTS.all()) {
      const { robot: next, n } = addPart(robot, { part: def.id, on: [spot.n, spot.socket] });
      if (n === null) continue;                          // a second brain, or no room on the brain for more parts
      const placed = placeParts(cleanRobot(next, strict)).parts.find(p => p.n === n), seat = seatOn(spot, def);
      assert.deepEqual(seat.spacer, placed.spacer, `${def.id} on ${spot.n}:${spot.socket}: the same spacer`);
      assert.ok(seat.matrix.elements.every((v, i) => Math.abs(v - placed.matrix.elements[i]) < 1e-9), `${def.id} on ${spot.n}:${spot.socket}: the ghost sits where the part will`);
      if (seat.spacer) spaced++;
    }
  }
  assert.ok(spaced > 10, `some parts would sink into the starter robot and get spacers (${spaced})`);
});

test('socket spots: parts the save has but this version does not know have no rings', () => {
  const robot = { ...starterRobot(), parts: [...starterRobot().parts, { n: 7, part: 'future-thing', on: [1, 'left'], turn: 0, paint: {} }] };
  const built = buildRobot(robot, () => {});
  const spots = socketSpots(robot, built);
  assert.ok(!spots.some(s => s.n === 7) && !spots.some(s => s.n === 1 && s.socket === 'left'), 'its socket is taken, and it has none of its own');
});

test('nearest ring: within reach, the closest wins, rings turned away never, edge-on ones lose', () => {
  const seen = [{ x: 100, y: 100, facing: 1 }, { x: 150, y: 100, facing: 1 }, { x: 300, y: 300, facing: -0.6 }, { x: 500, y: 500, facing: 0.1 }, { x: 540, y: 500, facing: 0.9 }];
  assert.equal(nearest(seen, 110, 100), 0);
  assert.equal(nearest(seen, 140, 104), 1);
  assert.equal(nearest(seen, 100 + SNAP_PX + 1, 100 + SNAP_PX), -1, 'too far from every ring');
  assert.equal(nearest(seen, 300, 300), -1, 'a ring on the far side of the robot');
  assert.equal(nearest(seen, 515, 500), 4, 'a ring facing the camera beats an edge-on ring a little nearer');
  assert.equal(nearest(seen, 470, 500), 3, 'an edge-on ring can still be chosen on its own');
  assert.equal(nearest([], 0, 0), -1);
});

test('paint of a new part: the colours of the part it goes on; a power source and the Lóð keep their own and pass none on', () => {
  const robot = starterRobot();
  const onBrain = paintFor(robot, 2, PARTS.get('servo-disk'));
  assert.deepEqual(onBrain, { main: 'emerald', metal: 'steel', stripe: { pattern: 'racing', color: 'amber' } });
  assert.notEqual(onBrain.stripe, robot.parts[1].paint.stripe, 'its own stripe object, not shared with the parent');
  assert.deepEqual(paintFor(robot, 1, PARTS.get('power-aa')), PARTS.get('power-aa').paint, 'a battery stays blue');
  assert.deepEqual(paintFor(robot, 3, PARTS.get('arm-short')).main, 'emerald', 'on the battery box: the colours under the box');
  assert.deepEqual(paintFor(robot, 1, PARTS.get('ballast')), PARTS.get('ballast').paint, 'a Lóð stays an onyx and brass weight');
  const weighed = addPart(robot, { part: 'ballast', on: [1, 'left'], paint: PARTS.get('ballast').paint });
  assert.equal(paintFor(weighed.robot, weighed.n, PARTS.get('ballast')).main, 'onyx', 'a Lóð on a Lóð: still a weight');
  assert.equal(paintFor(weighed.robot, weighed.n, PARTS.get('light')).main, 'emerald', 'on a Lóð: the colours under it');
  const glowing = { ...robot, parts: robot.parts.map(p => (p.n === 2 ? { ...p, paint: { ...p.paint, main: 'gold', glow: 'pink' } } : p)) };
  assert.deepEqual(paintFor(glowing, 2, PARTS.get('claw')), { main: 'gold', metal: 'steel', stripe: { pattern: 'racing', color: 'amber' }, glow: 'pink' });
  const plain = { ...robot, parts: robot.parts.map(p => (p.n === 5 ? { n: 5, part: 'arm-short', on: [4, 'horn'] } : p)) };
  assert.deepEqual(paintFor(plain, 5, PARTS.get('claw')), { ...PARTS.get('arm-short').paint, stripe: PARTS.get('arm-short').paint.stripe ?? null }, 'a part saved without paint lends its own colours');
  assert.deepEqual(paintFor(robot, 99, PARTS.get('claw')), PARTS.get('claw').paint, 'no such parent: its own colours');
  const added = addPart(robot, { part: 'servo-disk', on: [2, 'right'], paint: onBrain });
  assert.equal(cleanRobot(added.robot, strict).parts.at(-1).paint.main, 'emerald', 'the paint is one the game knows');
});

test('info card facts: how heavy as 1–3 weights (with the moving pieces), its ⚡, whether it uses or gives power – no Afl or Orka numbers', () => {
  assert.deepEqual(factsOf(PARTS.get('power-aa')), { heft: 2, level: 1, power: 'gives' });
  assert.deepEqual(factsOf(PARTS.get('brain')), { heft: 2, level: 1, power: 'none' });
  assert.deepEqual(factsOf(PARTS.get('power-pack')), { heft: 3, level: 2, power: 'gives' }, 'the power pack is heavy');
  assert.deepEqual(factsOf(PARTS.get('claw')), { heft: 1, level: 1, power: 'needs' }, 'a claw is light');
  const monster = PARTS.get('mover-wheel-monster');
  assert.ok(monster.mass < HEFT[0] && factsOf(monster).heft === 3, 'the monster wheel with its tyre is heavy, though its hub alone is light');
  assert.equal(factsOf(PARTS.get('servo-disk')).power, 'needs');
  for (const def of PARTS.all()) assert.ok([1, 2, 3].includes(factsOf(def).heft), `${def.id}: one to three weights`);
  const hefts = PARTS.all().map(def => factsOf(def).heft);
  for (const h of [1, 2, 3]) assert.ok(hefts.filter(x => x === h).length >= 5, `at least five parts show ${h} weight(s): the three say something`);
});

test('the camera backs away far enough for a bigger robot, and further when the screen is narrow', () => {
  const near = fitDistance(3, 38, 1.4), far = fitDistance(6, 38, 1.4);
  assert.ok(Math.abs(far / near - 2) < 1e-9, 'twice the size, twice as far');
  assert.ok(fitDistance(3, 38, 0.7) > near, 'a tall narrow screen needs more room');
  assert.ok(near * Math.sin((19 * Math.PI) / 180) > 3, 'the whole ball fits in the view');
});

test('taking off and adding again: the ring of a part taken off comes back', () => {
  const robot = starterRobot(), off = removePart(robot, 4).robot;
  const spots = socketSpots(off, buildRobot(off, strict)).map(s => `${s.n}:${s.socket}`);
  assert.ok(spots.includes('2:left') && !spots.some(s => s.startsWith('4:') || s.startsWith('5:')));
});

test('every socket glow – cyan or gold, ring, pad or ping – is one GPU program: colour and strength are uniforms (B-057)', () => {
  // what a node material's program is made of: its nodes and the numbers written into it (a uniform's value is not)
  const shape = node => { const out = []; node.traverse(n => out.push(n.type + (n.isConstNode ? `=${JSON.stringify(n.value)}` : ''))); return out.join(' '); };
  const glows = createHolograms().samples.children.slice(0, -1).map(m => m.material);   // (the last one is the ghost's)
  assert.equal(glows.length, 6);
  assert.equal(new Set(glows.map(m => shape(m.emissiveNode))).size, 1, 'one shader for all of them');
});
