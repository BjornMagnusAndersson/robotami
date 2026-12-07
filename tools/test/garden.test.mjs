/* Unit tests for the garden in the test hall (Garðsláttur: src/sim/garden.js, its picture src/scenes/garden.js) and
   the mower (the part "Sláttuvél", src/parts/tool.js).
   - The blade cuts the grass under its circle and not beside it; held over the grass's top it cuts nothing.
   - A flower under the blade is hit (once), and stands up again exactly GARDEN.regrow steps later.
   - Stars: ★ for some grass, ★★ for (nearly) all of it, ★★★ only with no flower hurt; "Byrja aftur" starts over.
   - In physics: the starter robot with a lent mower, driven straight in from the garden's start, cuts a lane of grass
     between the flowers; turning on the spot in the bed swings the mower over one (the point: plan the turns). The same steps cut the same tufts. Without power the
     blade coasts to a stop and stops cutting; a blade on its side cuts nothing.
   - Lending: the mower goes on the robot's front with a wire from its battery; nothing facing forward free → none.
   - The save keeps the most stars (0–3) and reads an old save as none.
   - The garden's cost to draw: a handful of draws, one for all the grass. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Mesh, Sprite } from 'three/webgpu';
import '../../src/parts/index.js';
import { buildRobot } from '../../src/parts/build.js';
import { starterRobot } from '../../src/parts/starter.js';
import { createWorld } from '../../src/sim/world.js';
import { addRobot } from '../../src/sim/robot.js';
import { createGarden, mowersOf, bladeOf, GARDEN, STARS } from '../../src/sim/garden.js';
import { createGardenLooks } from '../../src/scenes/garden.js';
import { LAYOUT } from '../../src/scenes/hall.js';
import { lend } from '../../src/workshop/edit.js';
import { freshState, upgrade } from '../../src/core/save.js';
import { BUILDS } from '../builds.mjs';

const BED = LAYOUT.garden;
/** A level blade of radius r at (x, y, z), spinning. */
const blade = (x, y, z, r = 0.9) => ({ x, y, z, nx: 0, ny: 1, nz: 0, r });
/** The middle of tuft k of garden g. */
const middle = (g, k) => [g.x0 + (k % g.cols + 0.5) * GARDEN.cell, g.z0 + (Math.floor(k / g.cols) + 0.5) * GARDEN.cell];
/** How many tufts of garden g are cut. */
const cutCount = g => g.cut.reduce((a, b) => a + b, 0);

test('the blade cuts the grass under its circle and not beside it; over the grass it cuts nothing', () => {
  const g = createGarden(BED), [x, z] = [BED.centre[0] + 3, BED.centre[1] + 2.5];   // grass, no flower near
  g.step(1, [blade(x, 0.8, z)]);
  assert.equal(cutCount(g), 0, 'a blade higher than the grass cuts nothing');
  g.step(2, [blade(x, 0.3, z)]);
  assert.ok(cutCount(g) > 30, `it cut ${cutCount(g)} tufts`);
  for (let k = 0; k < g.grass.length; k++) {
    if (!g.grass[k]) continue;
    const [tx, tz] = middle(g, k), d = Math.hypot(tx - x, tz - z);
    if (d <= 0.85) assert.equal(g.cut[k], 1, `a tuft ${d.toFixed(2)} from the middle is cut`);
    if (d > 0.95) assert.equal(g.cut[k], 0, `a tuft ${d.toFixed(2)} from the middle stands`);
  }
  assert.deepEqual(g.events.filter(e => e.kind === 'hit'), [], 'no flower was near');
});

test('a flower under the blade is hit once, droops, and stands up again exactly GARDEN.regrow steps later', () => {
  const g = createGarden(BED), [fx, fz] = BED.flowers[0];
  g.step(10, [blade(fx + 1.4, 0.3, fz)]);
  assert.equal(g.flowers[0].hitAt, -1, 'a blade whose edge stays 0.15 off its leaves misses it');
  g.step(11, [blade(fx + 1.1, 0.3, fz)]);
  assert.deepEqual(g.events.filter(e => e.kind === 'hit'), [{ kind: 'hit', i: 0 }]);
  g.step(12, [blade(fx, 0.3, fz)]);
  assert.equal(g.hurt, 1, 'a drooping flower is not hit again');
  for (let t = 13; t < 11 + GARDEN.regrow; t++) { g.step(t, []); assert.equal(g.flowers[0].hitAt, 11, `still drooping at ${t}`); }
  g.step(11 + GARDEN.regrow, []);
  assert.deepEqual(g.events, [{ kind: 'regrow', i: 0 }]);
  assert.equal(g.flowers[0].hitAt, -1);
});

/** Mow the whole bed in rows with a level blade, keeping its edge away from every flower; returns the steps' events. */
function mowAll(g, tick = 1) {
  const events = [];
  for (let z = g.z0; z <= g.z0 + g.rows * GARDEN.cell; z += 0.5) {
    for (let x = g.x0; x <= g.x0 + g.cols * GARDEN.cell; x += 0.5) {
      // round a flower, cut with a small blade (the soil ring keeps every tuft out of the flower's reach)
      const near = g.flowers.some(f => Math.hypot(f.x - x, f.z - z) < 0.9 + GARDEN.flower.r);
      g.step(tick++, [blade(x, 0.3, z, near ? 0.3 : 0.9)].filter(b => g.flowers.every(f => Math.hypot(f.x - b.x, f.z - b.z) >= b.r + GARDEN.flower.r)));
      events.push(...g.events);
    }
  }
  return events;
}

test('stars: ★ for some grass, ★★ for all of it, ★★★ only when no flower was hurt; "Byrja aftur" starts over', () => {
  const g = createGarden(BED);
  const events = mowAll(g);
  assert.ok(g.share >= STARS.all, `mowed ${(g.share * 100).toFixed(1)} %`);
  assert.deepEqual(events.filter(e => e.kind === 'star').map(e => e.stars), [1, 3], 'one star, then all three at once');
  assert.equal(g.hurt, 0);
  g.reset();
  assert.equal(cutCount(g), 0);
  assert.equal(g.stars, 0);
  const [fx, fz] = BED.flowers[2];
  g.step(1, [blade(fx, 0.3, fz)]);
  assert.equal(g.hurt, 1);
  const again = mowAll(g, 2);
  assert.deepEqual(again.filter(e => e.kind === 'star').map(e => e.stars), [1, 2], 'a flower was hurt: two stars');
  assert.ok(STARS.some < STARS.all && STARS.all < 1);
});

/**
 * Mow the bed the way a child drives: rows up and down the bed `gap` apart, the line wavering sideways by up to about
 * `wobble` units (it never runs straight), the blade steered clear of the flowers (a step that would touch one is
 * skipped: he drives round it). Returns the garden, mowed.
 */
function mowSloppily(gap, wobble) {
  const g = createGarden(BED), r = 0.9, [hx, hz] = BED.half, [cx, cz] = BED.centre;
  let tick = 1, row = 0;
  for (let x = cx - hx + 0.6; x < cx + hx; x += gap, row++) {
    for (let t = 0; t <= 2 * hz; t += 0.2) {
      const z = cz + (row % 2 ? hz - t : t - hz);                               // up one row, back down the next
      const bx = x + wobble * (0.6 * Math.sin(0.9 * t + row) + 0.4 * Math.sin(2.7 * t + 2 * row)), blade = { x: bx, y: 0.3, z, nx: 0, ny: 1, nz: 0, r };
      if (g.flowers.every(f => Math.hypot(f.x - bx, f.z - z) >= r + GARDEN.flower.r)) g.step(tick++, [blade]);
    }
  }
  return g;
}

test('a sloppy mow – wobbly rows, a gap here and there – still earns three stars; a clearly poor one earns one', () => {
  const sloppy = mowSloppily(1.7, 0.6), poor = mowSloppily(2.8, 0.6);   // (the blade is 1.8 wide: rows 1.7 apart that waver by half a unit miss strips here and there)
  console.log(`garden: a wobbly mow cut ${(sloppy.share * 100).toFixed(1)} % (${sloppy.stars} stars, ${sloppy.hurt} flowers hurt), a poor one ${(poor.share * 100).toFixed(1)} % (${poor.stars} stars)`);
  assert.equal(sloppy.hurt, 0);
  assert.ok(sloppy.share > STARS.all && sloppy.share < 0.95, `it really was sloppy: it missed ${((1 - sloppy.share) * 100).toFixed(1)} % of the grass`);
  assert.equal(sloppy.stars, 3, 'wobbly rows with small gaps: all three stars');
  assert.equal(poor.stars, 1, 'rows far apart leave strips of grass: one star, not three');
});

/** The robot (saved data) at the garden's start in the hall, and the garden; drive(forward, turn) for n steps cuts as it goes. */
async function inGarden(data) {
  const w = await createWorld();
  w.addStatics(LAYOUT.statics);
  const built = buildRobot(data, () => {}), bot = addRobot(w, built, BED.start), g = createGarden(BED), mowers = mowersOf(built);
  const blades = mowers.map(() => blade(0, 0, 0));
  let tick = 0;
  return {
    w, bot, g, mowers, blades,
    /** Drive for n steps, the garden stepping along; returns every event. */
    drive(forward, turn, n) {
      const events = [];
      bot.drive(forward, turn);
      for (let i = 0; i < n; i++) {
        w.step();
        g.step(++tick, blades.filter((b, k) => bladeOf(bot, mowers[k], b)));
        events.push(...g.events);
      }
      return events;
    },
  };
}

test('in physics: the lent mower cuts a lane of grass driving straight in from the start, between the flowers; turning in it hits one; the same steps cut the same tufts', async () => {
  const runs = [];
  for (let k = 0; k < 2; k++) {
    const r = await inGarden(BUILDS.mowerCar());
    assert.equal(r.mowers.length, 1);
    r.drive(0, 0, 30);                                       // the blade spins up
    const straight = r.drive(0.35, 0, 150).filter(e => e.kind === 'hit').map(e => e.i);
    const turned = r.drive(0, 0.6, 90).filter(e => e.kind === 'hit').map(e => e.i);
    r.w.dispose();
    runs.push({ cut: [...r.g.cut], straight, turned, share: r.g.share });
  }
  assert.ok(runs[0].share > 0.05, `it cut ${(runs[0].share * 100).toFixed(1)} % of the grass`);
  assert.deepEqual(runs[0].straight, [], 'straight in: no flower hit (the first try goes well)');
  assert.ok(runs[0].turned.length > 0, 'turning on the spot in the bed swings the mower over a flower: he has to plan');
  assert.deepEqual(runs[1], runs[0], 'the same steps: the same tufts and flowers');
});

test('without power the blade coasts to a stop and stops cutting; a blade on its side cuts nothing', async () => {
  const r = await inGarden(BUILDS.mowerCar());
  r.bot.power(new Map());
  r.drive(0, 0, 150);                                         // nothing spins up
  r.drive(0.35, 0, 120);
  assert.equal(r.g.share, 0, 'no power, no cutting');
  r.w.dispose();
  // the mower on the robot's left side (its blade stands upright): it spins but cuts nothing
  const side = { ...starterRobot(), id: 'side' };
  side.parts = [...side.parts, { n: 7, part: 'mower', on: [1, 'left'], turn: 0 }];
  side.wires = [...side.wires, { from: 3, to: 7 }];
  const s = await inGarden(side);
  s.drive(0, 0, 30);
  assert.equal(bladeOf(s.bot, s.mowers[0], s.blades[0]), false);
  s.w.dispose();
});

test('lending: the mower goes on the robot\'s front with a wire from its battery; nothing free facing forward → none', () => {
  const robot = starterRobot(), lent = lend(robot, 'mower');
  const mower = lent.parts.find(p => p.part === 'mower');
  assert.deepEqual(mower.on, [1, 'front']);
  assert.ok(lent.wires.some(w => w.from === 3 && w.to === mower.n), 'wired to the battery box');
  assert.equal(robot.parts.length, 6, 'his own robot is untouched');
  const scoop = BUILDS.scoopCar();                            // its front is taken: the mower goes on another front (the brain's)
  assert.equal(lend(scoop, 'mower').parts.at(-1).on[1], 'front');
  const full = { id: 'f', v: 1, name: '', parts: [{ n: 1, part: 'chassis-car3' }, { n: 2, part: 'scoop', on: [1, 'front'], turn: 0 }], wires: [] };
  assert.equal(lend(full, 'mower'), null, 'the 3-wheeler with its one front taken has nothing facing forward');
});

test('the save keeps the most stars in the garden, 0–3; an old save has none', () => {
  assert.deepEqual(freshState().garden, { stars: 0 });
  const old = { ...freshState() };
  delete old.garden;
  assert.equal(upgrade(old).garden.stars, 0);
  assert.equal(upgrade({ ...freshState(), garden: { stars: 2 } }).garden.stars, 2);
  assert.equal(upgrade({ ...freshState(), garden: { stars: 9 } }).garden.stars, 3);
  assert.equal(upgrade({ ...freshState(), garden: 'x' }).garden.stars, 0);
});

test('the garden\'s cost to draw: one instanced mesh for all the grass, a handful of draws in all', () => {
  const g = createGarden(BED), looks = createGardenLooks(g, BED);
  let draws = 0, triangles = 0;
  looks.group.traverse(o => {
    if (!(o instanceof Mesh || o instanceof Sprite)) return;
    draws++;
    const geo = o.geometry, tris = (geo.index ? geo.index.count : geo.attributes.position.count) / 3;
    triangles += tris * (o.isInstancedMesh ? o.count : 1);
  });
  const grass = looks.meshes[0];
  assert.equal(grass.count, g.grass.reduce((a, b) => a + b, 0), 'a tuft per growing square, all in one draw');
  assert.ok(draws <= 10, `${draws} draws`);
  assert.ok(triangles < 40000, `${triangles} triangles`);
  console.log(`garden: ${draws} draws, ${grass.count} tufts, ${Math.round(triangles)} triangles`);
});
