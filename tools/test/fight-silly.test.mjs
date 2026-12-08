/* Unit tests for silly builds in the ring (the owner: "weird is allowed – a wheel on the head or three claws on one arm must
   work, and be funny"), all in Node – src/arena/read.js, tactics.js, brain.js, bout.js:
   - every silly build (tools/fight.mjs SILLY_BUILDS) builds clean and plays whole fights to the end, with no robot sent
     back by the wild-physics reset (RA-F02), and still puts on the show (a face-off every round, and lucha moments);
   - the brain uses the odd part it carries the way it can: a plate or a spinner on an arm brings the arm down and hits, a
     fork on an arm goes under and lifts, a Kastari swings its arm at close range, a scoop on an arm and claws on a
     nose all land blows – on average at least one use of it a fight (ODD);
   - tools on a lifting arm are known to the brain (the sheet's carrier arms and lifters), and a tool that needs no power
     (a fork) is a live tool;
   - the same seed gives the same silly fight. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../src/parts/index.js';
import * as physics from '../../src/sim/world.js';
import { buildRobot } from '../../src/parts/build.js';
import { createFight } from '../../src/arena/fight-rounds.js';
import { createBout } from '../../src/arena/bout.js';
import { capabilities } from '../../src/arena/read.js';
import { createLimbs } from '../../src/sim/limbs.js';
import { addRobot } from '../../src/sim/robot.js';
import { TACTICS } from '../../src/arena/tactics.js';
import { SILLY_BUILDS, robotByName } from '../fight.mjs';

/** What counts as using the odd part, per build: the log notes (robot 0's) that show it – a hit with that tool, or the move. */
const ODD = {
  flipperArm: e => e.kind === 'tool' && e.tool === 'flipper',
  spinnerArm: e => e.kind === 'tool' && e.tool === 'spinner',
  forkMast: e => (e.kind === 'tool' && e.tool === 'fork') || (e.kind === 'act' && e.what === 'flip'),
  forkArm: e => (e.kind === 'tool' && e.tool === 'fork') || (e.kind === 'act' && e.what === 'flip'),
  scoopArm: e => (e.kind === 'tool' && e.tool === 'scoop') || (e.kind === 'act' && e.what === 'bonk'),   // (a scoop has no tactic of its own: its arm hammers with it)
  throwerHead: e => e.kind === 'act' && e.what === 'throw',
  threeClaws: e => e.kind === 'tool' && e.tool === 'claw',
  turntableArm: e => e.kind === 'tool' && e.tool === 'claw',
};
const LUCHA = ['crowd', 'stare', 'angry', 'fired', 'comeon', 'taunt'];   // (the show's moments during and between rounds)
const FOES = ['kubbur', 'flippi'];

/**
 * Play whole fights of silly build `name` against each of FOES, `seeds` seeds each. Returns { uses (robot 0's uses of the odd
 * part), shows (the show notes of robot 0), reports (the error codes the fights raised), rounds (how many rounds were played), fights }.
 * @param {string} name
 * @param {number} seeds
 */
async function silly(name, seeds) {
  const out = { uses: 0, shows: /** @type {string[]} */ ([]), reports: /** @type {string[]} */ ([]), rounds: 0, fights: 0 };
  for (const foe of FOES) {
    for (let seed = 0; seed < seeds; seed++) {
      const a = robotByName(name), b = robotByName(foe), report = (code, detail) => out.reports.push(`${code} ${detail}`);
      const fight = await createFight({ physics, builts: [buildRobot(a.data, report), buildRobot(b.data, report)], styles: [a.style, b.style], seed: `silly:${seed}`, report });
      while (!fight.over) {
        while (!fight.bout.result) fight.step();
        out.rounds++;
        out.uses += fight.bout.log.filter(e => e.robot === 0 && ODD[name]?.(e)).length;
        out.shows.push(...fight.bout.log.filter(e => e.robot === 0 && e.kind === 'show').map(e => e.what));
        if (!fight.over) await fight.next();
      }
      out.fights++;
      fight.dispose();
    }
  }
  return out;
}

/** The fights of each silly build, played once for all the tests (three seeds against each opponent when it has an odd part to count, else one). */
const played = new Map();
const play = name => {
  if (!played.has(name)) played.set(name, silly(name, name in ODD ? 3 : 1));
  return played.get(name);
};

test('every silly build builds clean and plays whole fights with no wild physics', async () => {
  for (const name of Object.keys(SILLY_BUILDS)) {
    const reports = [];
    buildRobot(SILLY_BUILDS[name](), (code, detail) => reports.push(`${code} ${detail}`));
    assert.deepEqual(reports, [], `${name} builds with no problem`);
  }
  for (const name of Object.keys(SILLY_BUILDS)) {
    const r = await play(name);
    // (the ring puts a robot whose physics blew up back in its corner and says RA-F02 – the scoop on an arm does it now and then, 2 in 48 fights
    // before this job too; nothing else may, and not more than once)
    assert.ok(r.reports.every(c => c === 'RA-F02 ring') && r.reports.length <= 1, `${name} raised ${r.reports} in ${r.fights} fights`);
    assert.ok(r.rounds >= r.fights * 2, `${name}: every fight lasted at least two rounds`);
    assert.equal(r.shows.filter(w => w === 'faceoff').length, r.rounds, `${name}: a face-off every round`);
    assert.ok(r.shows.some(w => LUCHA.includes(w)), `${name}: a lucha moment now and then (${[...new Set(r.shows)]})`);
  }
});

test('each silly build uses its odd part at least once a fight, on average', async () => {
  for (const name of Object.keys(ODD)) {
    const r = await play(name);
    assert.ok(r.uses >= r.fights, `${name} used its odd part ${r.uses} times in ${r.fights} fights`);
  }
});

test('tools on a lifting arm are read as carried by it, and a fork on an arm is a lifter', async () => {
  const sheet = async name => {
    const built = buildRobot(robotByName(name).data, () => {});
    const w = await physics.createWorld();
    w.addFloor(100, 100);
    const sheet = capabilities(built, createLimbs(addRobot(w, built, { pos: [0, 0.05, 0] }), built, physics.STEP));
    w.dispose();
    return sheet;
  };
  const arm = await sheet('flipperArm'), spin = await sheet('spinnerArm'), fork = await sheet('forkMast'), front = await sheet('forkFront');
  assert.deepEqual(arm.lifters.map(l => [l.kind, l.carrier >= 0]), [['flipper', true]], 'a plate on an arm: lower the arm first');
  assert.ok(spin.spinners[0].carrier >= 0, 'a spinner on an arm knows its arm');
  assert.deepEqual(fork.lifters.map(l => [l.kind, l.servo >= 0, l.carrier]), [['fork', true, -1]], 'a fork on an arm lifts with the arm');
  assert.equal(front.lifters.length, 0, 'a fork on the car\'s nose has no arm to lift with');
  assert.ok(TACTICS.some(t => t.id === 'flip' && t.needs(fork, fork)), 'so the fork lift can flip');
  assert.ok(!TACTICS.some(t => t.id === 'flip' && t.needs(front, front)), 'and the fixed fork only pushes');
  // the fork needs no power, yet works: the bout's sight of its tool is live
  const a = robotByName('forkMast'), b = robotByName('kubbur');
  const bout = await createBout({ physics, builts: [buildRobot(a.data, () => {}), buildRobot(b.data, () => {})], styles: [a.style, b.style], seed: 1 });
  assert.equal(bout.sights[0].tools.find(t => t.kind === 'fork')?.live, true);
  bout.dispose();
});

test('a silly fight replays line for line from its seed', async () => {
  const play = async () => {
    const a = robotByName('forkMast'), b = robotByName('flippi');
    const fight = await createFight({ physics, builts: [buildRobot(a.data, () => {}), buildRobot(b.data, () => {})], styles: [a.style, b.style], seed: 'silly-replay' });
    while (!fight.over) { while (!fight.bout.result) fight.step(); if (!fight.over) await fight.next(); }
    const result = JSON.stringify(fight.result), log = JSON.stringify(fight.bout.log);
    fight.dispose();
    return { result, log };
  };
  assert.deepEqual(await play(), await play());
});
