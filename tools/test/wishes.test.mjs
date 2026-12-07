/* Hannes's wish of the day (src/rewards/wishes.js, what the hall sees: src/sim/feats.js):
   - every wish has a line of at most 7 words, a fact for Námsferill and a check the game can really see;
   - each check fires on a scripted success with real physics in the hall (the starter robot drives up the hill, bowls
     the pins, pushes the crate tower onto the start pad, lifts and carries a pin in its claw …) and not on a near miss
     (stopped on the slope, four pins, a wish of the Moon done on Earth …);
   - random play in the hall (the drive, arm and claw buttons held in any order, any length) never makes a check fire
     that the physics, measured here another way, doesn't show; standing still fires none;
   - the workshop's wishes: a robot painted all in one coat, a robot that gets its sixth wheel – and random edits never
     fire them falsely;
   - the day's pick is the same for the same day and save, easy first, never a wish he can't do (a gift's part before
     its gift is opened), never one done lately or yesterday's;
   - the save keeps it (and a save from before it, or a damaged one, gets the default);
   - Námsferill tells a wish done as a fact among what he tried, never as something he figured out.
   Run: npm test */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../src/parts/index.js';
import { buildRobot } from '../../src/parts/build.js';
import { starterRobot } from '../../src/parts/starter.js';
import { createWorld, STEP, PLANETS } from '../../src/sim/world.js';
import { addRobot } from '../../src/sim/robot.js';
import { addToys, createGeysir } from '../../src/sim/toys.js';
import { createLimbs } from '../../src/sim/limbs.js';
import { createGrab } from '../../src/sim/grab.js';
import { createPower } from '../../src/sim/power.js';
import { createBoosters } from '../../src/sim/boost.js';
import { createFeats } from '../../src/sim/feats.js';
import { LAYOUT } from '../../src/scenes/hall.js';
import { createAir } from '../../src/sim/bigair.js';
import { WISHES, wishById, lineOf, wishOfDay, wishDone, freshWishes, cleanWishes, bandFor, canDo, inHall, RECENT, TRIED } from '../../src/rewards/wishes.js';
import { keptBack } from '../../src/rewards/gifts.js';
import { freshState, upgrade } from '../../src/core/save.js';
import { storyOf, momentsOf } from '../../src/core/report.js';
import { freshLine } from '../../src/core/learn.js';
import { addPart, removePart, freeSockets } from '../../src/workshop/edit.js';
import { withPaint } from '../../src/workshop/repaint.js';
import { propTable, homeProps } from '../../src/sim/arrange.js';
import { createRng } from '../../src/core/rng.js';
import { T } from '../../src/text/is.js';
import { BUILDS, POWER_BUILDS } from '../builds.mjs';

const SECOND = Math.round(1 / STEP);
const PAD = [LAYOUT.spawn.pos[0], 0.05, LAYOUT.spawn.pos[2]];
/** Turned to face +X (yaw 0 faces +Z, the start pad's yaw π faces −Z). */
const EAST = Math.PI / 2;

/**
 * The hall as the test drive has it (src/scenes/testdrive.js), without the page: the robot `data` at pos turned by
 * yaw, every toy, the claws, the Geysir, the power model, the boosters and the feats, with today's wishes checked after
 * every step (fired: id → the step it first fired); big air is noticed by the hall's rule (src/sim/bigair.js). run(seconds, act) runs physics; act(i, h) moves the robot before
 * step i through h.bot / h.limbs / h.boost(true) – as the buttons do. world(key) switches the gravity (`world`: the
 * world it starts on).
 */
async function hall(data = starterRobot(), { pos = PAD, yaw = Math.PI, world = 'earth' } = {}) {
  const w = await createWorld();
  w.addStatics(LAYOUT.statics);
  const built = buildRobot(data, () => assert.fail('nothing reported'));
  const bot = addRobot(w, built, { pos, yaw });
  const limbs = createLimbs(bot, built, STEP), boosters = createBoosters(bot, built, STEP);
  const toys = addToys(w, LAYOUT.toys, LAYOUT.goal, () => {}), geysir = createGeysir(LAYOUT.geysir);
  const grab = createGrab(w, bot, built, limbs, toys.list), power = createPower(built.robot);
  const feats = createFeats({ bot, built, toys: toys.list, grab, layout: LAYOUT, step: STEP });
  const fired = new Map(), checks = WISHES.filter(x => x.hall);
  let tick = 0, planet = 'earth', blow = false;
  const air = createAir();
  bot.power(power.gains);
  const h = {
    w, bot, built, limbs, grab, toys, feats, fired,
    /** Hold the boost button in this step. */
    boost() { blow = true; },
    /** The gravity switch. */
    world(key) { planet = key; w.setGravity(PLANETS[key]); },
    /** Run `seconds` of physics; act(i, h) before every step; each(h) after it. */
    run(seconds, act = null, each = null) {
      for (let i = 0; i < seconds * SECOND; i++) {
        blow = false;
        act?.(i, h);
        const boosting = boosters.step(blow);
        if (power.step(bot.work)) bot.power(power.gains);
        w.step();
        bot.remember();
        grab.step();
        if (toys.step(tick)) feats.note('goal');
        if (geysir.step(bot, w.gravity)) feats.note('geysir');
        const at = bot.main.translation();
        if (air.see(bot.clearance(), at.x, at.z)) feats.note('air');
        feats.step({ planet, gains: power.gains, boosting });
        for (const x of checks) if (!fired.has(x.id) && x.hall(feats)) fired.set(x.id, tick);
        each?.(h);
        tick++;
      }
      return h;
    },
  };
  h.world(world);
  return h.run(0.5);
}

/** Drive with the buttons as he does: forward and turn from −1 to 1. */
const drive = (forward, turn = 0) => (_, h) => h.bot.drive(forward, turn);
/** How much a body's top points up. */
const upness = body => { const r = body.rotation(); return 1 - 2 * (r.x * r.x + r.z * r.z); };
/** Push a pin over by hand: lying on its side where it stood. */
const lay = body => { const p = body.translation(); body.setTranslation({ x: p.x, y: 0.6, z: p.z }, true); body.setRotation({ x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 }, true); };
/** The toys of one kind. */
const kind = (h, name) => h.toys.list.filter(t => t.toy.kind === name);

test('every wish: a unique id kept for good, a line of at most 7 words, a fact for Námsferill, and one check the game can see', () => {
  const ids = WISHES.map(x => x.id);
  assert.equal(new Set(ids).size, ids.length, 'ids are unique');
  assert.ok(WISHES.length >= 20, `${WISHES.length} wishes`);
  for (const x of WISHES) {
    assert.match(x.id, /^[A-Za-z0-9]{1,18}$/, 'an id that fits the save and the diary');
    const line = T.hannesSays[lineOf(x.id)];
    assert.ok(line, `${x.id}: Hannes's line`);
    assert.ok(line.split(/\s+/).length <= 7, `${x.id}: "${line}" has at most 7 words`);
    assert.ok(T.report.wishes[x.id], `${x.id}: its fact`);
    assert.ok(!!x.hall !== !!x.shop, `${x.id}: one check, in the hall or the workshop`);
    assert.ok([1, 2, 3].includes(x.band), `${x.id}: a band`);
  }
  assert.ok(T.hannesSays.wishDone.split(/\s+/).length <= 7);
  assert.equal(WISHES.filter(x => x.band === 1).length >= 8, true, 'plenty of easy ones');
});

test('scripted successes in the hall fire their wish; near misses don\'t', async () => {
  // up the hill: from in front of it, straight up the slope onto the flat top (and over it)
  let h = await hall(starterRobot(), { pos: [13, 0.05, 10] });
  h.run(1, drive(1));
  assert.ok(!h.fired.has('hill'), 'on the slope, not yet up');
  h.run(2, drive(1));
  assert.ok(h.fired.has('hill'), 'up on the hill');
  assert.ok(!h.fired.has('marsHill'), 'not on Mars');
  // the same on Mars
  h = await hall(starterRobot(), { pos: [13, 0.05, 10], world: 'mars' });
  h.run(3, drive(1));
  assert.ok(h.fired.has('marsHill') && h.fired.has('hill'), 'up the hill on Mars');

  // bowling: straight down the lane into the pins
  h = await hall(starterRobot(), { pos: [LAYOUT.toys[0].pos[0], 0.05, 10] });
  h.run(1.6, drive(1)).run(3);
  assert.ok(h.fired.has('pins'), `five pins down (${h.feats.pinsDown})`);
  assert.ok(!h.fired.has('lift') && !h.fired.has('carry'), 'pins knocked over are not lifted or carried');
  assert.ok(!h.fired.has('strike'), `the robot driven through them is no strike, however many fall (${h.feats.pinsDown}; the strike is a ball's, D-126)`);
  // a strike, every pin pushed over by hand
  h = await hall();
  for (const t of kind(h, 'pin').slice(0, 9)) lay(t.body);
  h.run(3);
  assert.ok(!h.fired.has('strike') && h.fired.has('pins'), `nine down is no strike (${h.feats.pinsDown})`);
  lay(kind(h, 'pin')[9].body);
  h.run(3);
  assert.ok(h.fired.has('strike'), 'all ten down');
  // four pins is not five
  h = await hall();
  for (const t of kind(h, 'pin').slice(6, 10)) lay(t.body);
  h.run(3);
  assert.equal(h.feats.pinsDown, 4);
  assert.ok(!h.fired.has('pins'), 'four pins: not yet');

  // the dominoes: into the first one, along its row
  h = await hall(starterRobot(), { pos: [7, 0.05, 15], yaw: EAST });
  h.run(2, drive(1)).run(4);
  assert.ok(h.fired.has('dominoes'), `${h.feats.dominoesDown} of ${h.feats.dominoes} down`);

  // the crate tower pushed along onto the start pad (it slides, it doesn't fall)
  h = await hall(starterRobot(), { pos: [-17, 0.05, 12], yaw: EAST });
  h.run(1.5, drive(1));
  assert.ok(!h.fired.has('crate'), 'not there yet');
  h.run(1.5, drive(1));
  assert.ok(h.fired.has('crate'), 'a crate on the start pad');

  // the ball into the goal; the Geysir's throw; on the Moon only the Moon's wish
  h = await hall();
  kind(h, 'ball')[0].body.setLinvel({ x: 0, y: 0, z: -10 }, true);
  h.run(1.5);
  assert.ok(h.fired.has('goal'));
  h = await hall(starterRobot(), { pos: [LAYOUT.geysir.centre[0], 0.05, LAYOUT.geysir.centre[1]] });
  h.run(1.5);
  assert.ok(h.fired.has('geysir') && !h.fired.has('moonJump'), 'thrown up on Earth: not a Moon jump');
  h = await hall(starterRobot(), { pos: [LAYOUT.geysir.centre[0], 0.05, LAYOUT.geysir.centre[1]], world: 'moon' });
  h.run(1.5);
  assert.ok(h.fired.has('moonJump'), 'thrown up on the Moon');

  // off the jump ramp at full speed: on Earth the starter only drops past the lip (no flight, no wish); on the Moon it flies (B-081)
  h = await hall(starterRobot(), { pos: [21, 0.05, 20] });
  h.run(1.5, drive(1));
  assert.ok(!h.fired.has('rampJump'), 'on the run-up: not yet');
  h.run(1.5, drive(1));
  assert.ok(!h.fired.has('rampJump'), 'a drop off the lip on Earth is no jump');
  h = await hall(starterRobot(), { pos: [21, 0.05, 20], world: 'moon' });
  h.run(3, drive(1));
  assert.ok(h.fired.has('rampJump') && h.fired.has('moonJump'), 'off the lip on the Moon: a flight – the ramp jump, and a Moon jump too');

  // round on the spot; far, and on the Moon (a wide circle in the open middle of the hall)
  h = await hall();
  h.run(1.5, drive(0, 1));
  assert.ok(!h.fired.has('spin'), 'half a turn: not yet');
  h.run(1.5, drive(0, 1));
  assert.ok(h.fired.has('spin') && !h.fired.has('far'), `a full turn (${h.feats.turns})`);
  h = await hall(starterRobot(), { pos: [-2, 0.05, 0], world: 'moon' });
  h.run(1, drive(1, 1));
  assert.ok(!h.fired.has('moon'), `${h.feats.planetSquares} squares on the Moon: not yet`);
  for (let s = 0; s < 10 && !h.fired.has('moon'); s++) h.run(1, drive(1, 1));
  assert.ok(h.fired.has('moon'), `ten squares on the Moon (${h.feats.planetSquares})`);
  h = await hall(starterRobot(), { pos: [-2, 0.05, 0] });
  for (let s = 0; s < 10 && !h.fired.has('far'); s++) h.run(1, drive(1, 1));
  assert.ok(h.fired.has('far') && !h.fired.has('moon'), `twenty squares (${h.feats.squares}) – on Earth`);
});

/**
 * Where the starter robot's claw comes down to a pin's neck: its arm lowered bit by bit on an open floor, the claw
 * open. Returns the arm's place and where the claw's middle is then, from the robot's middle.
 */
async function clawDown() {
  const h = await hall(starterRobot(), { pos: [-2, 0.05, 0] });
  const arm = h.limbs.joints.arm[0];
  h.run(1, (_, x) => x.limbs.reach('claw', Infinity));
  let place = 0;
  while (place < arm.span && h.grab.tools[0].at.y > 2) {
    place += 0.02;
    h.run(0.3, (_, x) => { x.limbs.reach('arm', place, arm.key); x.limbs.reach('claw', Infinity); });
  }
  const at = h.grab.tools[0].at, p = h.bot.main.translation();
  return { place, dx: at.x - p.x, dz: at.z - p.z };
}

test('the claw: a pin lifted fires "lift"; carried three squares fires "carry"', async () => {
  const { place, dx, dz } = await clawDown();
  // the robot next to the bowling pins' front pin, so its open claw comes down just in front of the pin, then creeps in
  const pin = LAYOUT.toys[0].pos, h = await hall(starterRobot(), { pos: [pin[0] - dx, 0.05, pin[2] - dz + 2.5] });
  const arm = h.limbs.joints.arm[0];
  h.run(2.5, (_, x) => { x.limbs.reach('arm', place, arm.key); x.limbs.reach('claw', Infinity); });
  let steps = 0;
  while (!h.grab.ready && steps++ < 240) h.run(STEP, (_, x) => { x.bot.drive(0.25, 0); x.limbs.reach('arm', place, arm.key); });
  h.bot.drive(0, 0);
  assert.ok(h.grab.ready, 'the ring says "close now"');
  h.run(1.2, (_, x) => x.limbs.reach('claw', 0));
  assert.ok(!h.fired.has('lift'), 'caught, not lifted yet');
  h.run(3, (_, x) => { x.limbs.reach('claw', 0); x.limbs.reach('arm', 0.6, arm.key); });
  assert.ok(h.fired.has('lift'), 'lifted');
  assert.ok(!h.fired.has('carry'), 'not carried yet');
  h.run(4, (_, x) => { x.limbs.reach('claw', 0); x.bot.drive(-1, 0); });
  assert.ok(h.fired.has('carry'), `carried ${h.feats.carried.toFixed(1)} squares`);
});

test('wishes need their gift parts: the boosters blew a second, the bubble blower had power three seconds', async () => {
  let h = await hall(BUILDS.boosterCar(), { pos: [-2, 0.05, 0] });
  h.run(0.4, (_, x) => x.boost());
  assert.ok(!h.fired.has('boost'), 'a short puff: not yet');
  h.run(1, (_, x) => x.boost());
  assert.ok(h.fired.has('boost'), 'a tank of air');
  h = await hall(BUILDS.partyCar(), { pos: [-2, 0.05, 0] });
  h.run(3.5);
  assert.ok(h.fired.has('bubbles'));
  const party = BUILDS.partyCar();
  h = await hall({ ...party, wires: party.wires.filter(w => party.parts.find(p => p.n === w.to).part !== 'bubbles') }, { pos: [-2, 0.05, 0] });
  h.run(4);
  assert.ok(!h.fired.has('bubbles'), 'a blower without a wire blows nothing');
  // solar: the starter robot on a solar cell crawls three squares; on its battery box it is not solar
  h = await hall(POWER_BUILDS.solarCar(), { pos: [-2, 0.05, 0] });
  for (let s = 0; s < 30 && !h.fired.has('solar'); s++) h.run(1, drive(1, 0.25));
  assert.ok(h.fired.has('solar'), `three squares on sunlight (${h.feats.squares})`);
  h = await hall(starterRobot(), { pos: [-2, 0.05, 0] });
  h.run(4, drive(1, 0.25));
  assert.ok(h.feats.squares >= 3 && !h.fired.has('solar'), 'a battery box is not the sun');
});

test('standing still in the hall fires no wish', async () => {
  const h = await hall();
  h.run(10);
  assert.deepEqual([...h.fired.keys()], []);
});

/**
 * Another way to see each wish done, for the random play: measured on the bodies with other lines than src/sim/feats.js
 * (the middle's height, not how a toy is turned). restY: the robot's middle at the start.
 */
const FALLEN = { pin: 1.4, domino: 1.3 };   // a toy whose middle is this much lower than standing has fallen or leans on another (standing: a pin's at 1.5, a domino's at 1.4)
const SEEN = {
  hill: (h, restY) => {
    const p = h.bot.main.translation(), { min, max, height } = LAYOUT.hill;
    return p.x > min[0] && p.x < max[0] && p.z > min[1] && p.z < max[1] && p.y > restY + 0.6 * height;
  },
  pins: h => kind(h, 'pin').filter(t => t.body.translation().y < FALLEN.pin).length >= 5,
  strike: h => kind(h, 'pin').every(t => t.body.translation().y < FALLEN.pin),
  dominoes: h => kind(h, 'domino').filter(t => t.body.translation().y < FALLEN.domino).length >= 12,
  crate: h => kind(h, 'crate').some(t => { const p = t.body.translation(), [cx, cz] = LAYOUT.pad.centre; return Math.abs(p.x - cx) < 3 && Math.abs(p.z - cz) < 3 && p.y < 1.5; }),
  lift: h => kind(h, 'pin').some(t => t.body.translation().y > 2.5),
};

test('random play in the hall: every wish that fires, the physics shows another way too; nothing fires that can\'t have happened', async () => {
  const counts = {};
  for (const seed of [1, 2, 3]) {
    const rng = createRng(`wish-random-${seed}`), h = await hall();
    const restY = h.bot.main.translation().y, arm = h.limbs.joints.arm[0];
    let hold = 0, input = { f: 0, t: 0, a: 0, c: 0 };
    const odometer = { last: { ...h.bot.main.translation() }, units: 0 };
    h.run(60, (_, x) => {
      if (hold-- <= 0) {
        hold = rng.int(10, 90);
        input = { f: rng.pick([-1, 0, 1, 1]), t: rng.pick([-0.5, 0, 0, 0.5]), a: rng.pick([-1, 0, 0, 1]), c: rng.pick([-1, 0, 1]) };
      }
      x.bot.drive(input.f, input.t);
      if (input.a) x.limbs.reach('arm', input.a > 0 ? 0 : Infinity, arm.key);
      if (input.c) x.limbs.reach('claw', input.c > 0 ? Infinity : 0);
    }, x => {
      const p = x.bot.main.translation();
      odometer.units += Math.hypot(p.x - odometer.last.x, p.z - odometer.last.z);
      odometer.last = { ...p };
      for (const [id, at] of x.fired) {
        if (counts[`${seed}:${id}`]) continue;
        counts[`${seed}:${id}`] = at;
        const pins = kind(x, 'pin').map(t => `${t.body.translation().y.toFixed(2)}/${upness(t.body).toFixed(2)}`).join(' ');
        if (SEEN[id]) assert.ok(SEEN[id](x, restY), `seed ${seed}: "${id}" fired, and the bodies show it (pins' height/upness: ${pins})`);
        if (id === 'far') assert.ok(odometer.units >= 39.9, `twenty squares on the robot's own path (${odometer.units.toFixed(1)}; feats ${x.feats.driven.toFixed(1)})`);
        assert.ok(!['moon', 'moonJump', 'marsHill', 'boost', 'bubbles', 'solar'].includes(id), `"${id}" can't happen on Earth with the starter robot`);
      }
    });
    assert.ok(!h.bot.isWild());
  }
  console.log(`  random play, 3 × 60 s: fired ${Object.keys(counts).join(', ') || 'nothing'}`);
});

/** The starter robot as built (for the workshop's wishes). */
const built = data => buildRobot(data, () => {});

test('the workshop\'s wishes: painted all in one coat; a sixth turning wheel – and random edits never fire them falsely', () => {
  const paint = wishById('paint'), wheels = wishById('wheels');
  const start = starterRobot(), all = start.parts.map(p => p.n);
  const ruby = withPaint(start, all, { main: 'ruby' });
  assert.ok(paint.shop(built(ruby), built(start)), 'the whole robot painted ruby');
  assert.ok(!paint.shop(built(withPaint(start, all.slice(1), { main: 'ruby' })), built(start)), 'all but one part: not yet');
  assert.ok(!paint.shop(built(ruby), built(ruby)), 'no paint changed (it was all ruby already): nothing done now');
  assert.ok(paint.shop(built(withPaint(ruby, all, { main: 'sapphire' })), built(ruby)), 'all ruby → all sapphire: painted all in one coat');

  // the ready 4-wheeler gets a wheel on each side: six
  const car4 = BUILDS.car4(), five = addPart(car4, { part: 'mover-wheel', on: [1, 'left'] }).robot, six = addPart(five, { part: 'mover-wheel', on: [1, 'right'] }).robot;
  assert.ok(!wheels.shop(built(five), built(car4)), 'five wheels: not yet');
  assert.ok(wheels.shop(built(six), built(five)), 'the sixth wheel');
  assert.ok(!wheels.shop(built(addPart(six, { part: 'horn', on: [1, 'front'] }).robot), built(six)), 'a horn on a six-wheeler: built before, nothing done now');

  // random edits: whenever one fires, the robot shows it in its saved data
  const rng = createRng('wish-edits'), PARTS = ['mover-wheel', 'mover-wheel-free', 'mover-wheel-big', 'horn', 'arm-short', 'light'], COATS = ['ruby', 'sapphire', 'emerald'];
  let robot = starterRobot(), fired = { paint: 0, wheels: 0 };
  /** Turning wheels counted from the saved parts: the 3-wheeler's two, the 4-wheeler's four, and every wheel part. */
  const wheelCount = r => r.parts.reduce((n, p) => n + ({ 'chassis-car3': 2, 'chassis-car4': 4 }[p.part] ?? (/^mover-wheel/.test(p.part) ? 1 : 0)), 0);
  for (let i = 0; i < 400; i++) {
    const before = robot, roll = rng.next();
    if (roll < 0.45) { const at = rng.pick(freeSockets(robot)); if (at) robot = addPart(robot, { part: rng.pick(PARTS), on: [at.n, at.socket], turn: rng.int(0, 3) }).robot ?? robot; }
    else if (roll < 0.7 && robot.parts.length > 3) robot = removePart(robot, rng.pick(robot.parts.slice(1)).n).robot ?? robot;
    else robot = withPaint(robot, rng.chance(0.5) ? robot.parts.map(p => p.n) : [rng.pick(robot.parts).n], { main: rng.pick(COATS) });
    if (robot === before) continue;
    const a = built(before), b = built(robot);
    if (paint.shop(b, a)) {
      fired.paint++;
      assert.equal(new Set(b.parts.map(p => p.paint.main)).size, 1, 'one coat on every part');
    }
    if (wheels.shop(b, a)) {
      fired.wheels++;
      assert.ok(wheelCount(robot) >= 6 && wheelCount(before) < 6, `six wheels now, fewer before (${wheelCount(before)} → ${wheelCount(robot)})`);
    }
  }
  console.log(`  400 random edits: "paint" fired ${fired.paint} times, "wheels" ${fired.wheels}, each with the robot to show it`);
});

/** Is part `id` his in a fresh game (no gift opened, no lesson done yet, only the starter robot)? */
const fresh = id => !keptBack([], new Set(), id);

test('the day\'s pick: the same for the same day and save, easy first, never one he can\'t do, never one done lately or yesterday\'s', () => {
  const a = wishOfDay(freshWishes(), '2026-12-05', fresh), b = wishOfDay(freshWishes(), '2026-12-05', fresh);
  assert.deepEqual(a, b, 'the same day and save: the same wish');
  assert.equal(wishOfDay(a, '2026-12-05', fresh), a, 'kept all day');
  assert.equal(wishById(a.id).band, 1, 'the first wish is an easy one');

  // two years of days, doing every other wish: always one he can do, in his band, not done lately, not yesterday's
  let record = freshWishes();
  const seen = new Set(), dates = Array.from({ length: 730 }, (_, i) => new Date(Date.UTC(2026, 11, 5 + i)).toISOString().slice(0, 10));
  for (const [i, day] of dates.entries()) {
    const yesterday = record.id, next = wishOfDay(record, day, fresh), x = wishById(next.id);
    assert.ok(x, `${day}: a wish`);
    assert.ok(canDo(x, fresh), `${day}: "${x.id}" needs nothing he lacks`);
    assert.ok(x.band <= bandFor(record.n), `${day}: within his band`);
    assert.ok(!record.past.includes(x.id) && x.id !== yesterday, `${day}: not done lately, not yesterday's`);
    seen.add(x.id);
    record = i % 2 ? wishDone(next) : next;
  }
  for (const gift of ['boost', 'bubbles']) assert.ok(!seen.has(gift), `"${gift}" never offered before its gift is opened`);
  assert.ok(!seen.has('solar'), '"solar" never offered while the solar cell waits for its chapter');
  assert.ok(seen.size >= 15, `${seen.size} different wishes over two years`);

  // once the booster is his, its wish comes; a part on one of his robots counts as his too
  const has = id => fresh(id) || id === 'booster';
  assert.ok(dates.some(day => wishOfDay({ ...freshWishes(), n: 10 }, day, has).id === 'boost'), 'the booster\'s wish once it is his');
  assert.ok(WISHES.some(x => x.band === 1 && !x.needs), 'easy wishes that need no part: there is always one');
  const done = wishDone({ ...a, past: ['x1', 'x2', 'x3', 'x4', 'x5', 'x6', 'x7', 'x8'] });
  assert.equal(done.past.length, RECENT);
  assert.equal(done.past.at(-1), a.id);
  assert.ok(done.done && done.n === 1);
});

/** Two years of days, doing every other wish: the id picked each day, in his hall `props` (null = as built). */
function twoYears(props, has = fresh) {
  let record = freshWishes();
  return Array.from({ length: 730 }, (_, i) => {
    const next = wishOfDay(record, new Date(Date.UTC(2026, 11, 5 + i)).toISOString().slice(0, 10), has, inHall(props));
    record = i % 2 ? wishDone(next) : next;
    return next.id;
  });
}

test('the wish never asks for a prop he took out of his hall; nothing taken away, nothing changes; there is always one', () => {
  const table = propTable(LAYOUT), all = homeProps(table).map(p => p.id);
  for (const w of WISHES) for (const need of w.toys ?? []) {
    for (const id of [need].flat()) assert.ok(all.includes(id), `"${w.id}" needs a prop of the hall: "${id}"`);
  }
  // the hall as built (null: an old save has no list) and the same hall as a saved list: the very same wishes every day
  const before = twoYears(null), saved = twoYears(homeProps(table));
  assert.deepEqual(saved, before, 'every prop in place: the same wishes as the hall as built');
  assert.equal(before.slice(0, 12).join(), 'hill,moon,geysir,dance,rampJump,horn,rampJump,pins,dominoes,crate,dominoes,strike', 'the wishes the game picked before the props were his to take away');
  // each prop taken away: the wishes that need it are never picked, others still come, and the rest of the hall is as before
  const needing = prop => WISHES.filter(w => (w.toys ?? []).some(need => [need].flat().includes(prop) && [need].flat().every(id => id === prop))).map(w => w.id);
  for (const prop of all) {
    const without = homeProps(table).filter(p => p.id !== prop), picked = new Set(twoYears(without));
    for (const id of needing(prop)) assert.ok(!picked.has(id), `without "${prop}": never "${id}"`);
    assert.ok(picked.size >= 12, `without "${prop}": ${picked.size} different wishes over two years`);
  }
  const noPins = new Set(twoYears(homeProps(table).filter(p => p.id !== 'pins')));
  for (const id of ['pins', 'strike', 'lift', 'carry']) assert.ok(!noPins.has(id), `no pins: never "${id}"`);
  assert.ok(new Set(before).has('pins'), 'with the pins there, the pins wish comes');
  // a wish with a list of props (the crates) stays offered while any one of them stands
  assert.ok(canDo(wishById('crate'), fresh, inHall([{ id: 'crate-back' }])), 'one crate left: the crate wish stays');
  assert.ok(!canDo(wishById('crate'), fresh, inHall([{ id: 'pins' }])), 'no crates left: no crate wish');

  // everything he may take away is gone, every part he could have: still a doable wish, every day, every band
  const bare = twoYears([]), has = () => true;
  for (const n of [0, 5, 20]) {
    for (const day of ['2026-12-05', '2027-03-14', '2027-09-01']) {
      const x = wishById(wishOfDay({ ...freshWishes(), n }, day, has, inHall([])).id);
      assert.ok(x && !(x.toys ?? []).length, `n=${n}, ${day}: a wish that needs no prop (${x?.id})`);
    }
  }
  assert.equal(bare.length, 730);
  assert.ok(new Set(bare).size >= 4, `with an empty hall: ${new Set(bare).size} different wishes`);

  // a wish already kept for today stays when its prop is taken away (and can be done again when it comes back)
  const day = '2026-12-05', today = wishOfDay(freshWishes(), day, fresh, inHall(homeProps(table)));
  assert.equal(wishOfDay(today, day, fresh, inHall([])), today, 'kept all day, whatever he takes away');
  const pinsDay = { ...today, id: 'pins' };
  assert.equal(wishOfDay(pinsDay, day, fresh, inHall([])).id, 'pins', 'the pins wish stays today with the pins gone');
  assert.ok(wishOfDay(pinsDay, '2026-12-06', fresh, inHall([])).id !== 'pins', 'tomorrow it is something he can do');
});

test('the save keeps the wish of the day; an old or damaged save gets the default', () => {
  const state = freshState();
  assert.deepEqual(state.wishes, freshWishes());
  state.wishes = wishDone(wishOfDay(state.wishes, '2026-12-05', fresh));
  assert.deepEqual(upgrade(JSON.parse(JSON.stringify(state))).wishes, state.wishes, 'round trip');
  const old = JSON.parse(JSON.stringify(state));
  delete old.wishes;
  assert.deepEqual(upgrade(old).wishes, freshWishes(), 'a save from before the wishes');
  assert.deepEqual(upgrade({ ...old, wishes: { day: 'yesterday', id: 5, done: 'yes', past: 'x', n: -2 } }).wishes, freshWishes(), 'damaged: the defaults');
  assert.equal(cleanWishes({ day: '2027-01-01', id: 'aNewerWish', past: ['aNewerWish'] }).id, 'aNewerWish', 'a newer game\'s wish is kept');
});

test('Námsferill: a wish done is a fact among what he tried – never something he figured out', () => {
  const l = freshLine('2026-12-05');
  l.ex.push(TRIED + 'hill');
  l.min = { hall: 6 };
  const story = storyOf(l).join(' ');
  assert.ok(story.includes(`${T.report.wishes.hill} (ósk Hannesar)`), story);
  const m = momentsOf(l);
  assert.equal(m.understand + m.solve + m.persist, 0, 'no understanding, solving or persisting claimed');
  assert.equal(m.create, 1, 'one thing tried');
});
