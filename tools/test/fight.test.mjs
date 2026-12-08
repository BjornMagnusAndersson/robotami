/* Unit tests for the sumo bout (src/arena/bout.js), its fight brains (src/arena/brain.js, tactics.js) and what hits do
   (src/arena/effects.js), all in Node – no browser:
   - a bout between his starter robot and Kubbur ends with a winner within the time cap, and the loser comes back to
     its corner whole and standing;
   - the same robots and seed give exactly the same bout (every pose, every hit, every line of the log), another seed
     another bout – also with claws grabbing;
   - over many seeds his robot is the favourite against Kubbur in a fight of rounds, and rounds are worth watching: mostly
     ring-outs, short;
   - every tactic is chosen and used in a real bout (its move in the log); each robot only tries what its build can do;
   - tools hit, and the hits are in the log; the claw grabs;
   - every effect fires and is undone: dizzy passes, a knocked-off part and a pulled plug come back when the robot is
     put back in its corner, the others pass by themselves in real bouts;
   - weird robots (the fuzz's) and a robot that can't move never break a bout, also against a claw;
   - tools matter: a claw robot beats the same robot without its claw most of the time;
   - the flipper (D-115): its plate goes down to the floor as a ramp; on a battery box its snap lifts a robot's front, on
     a Hleðslupakki it flips it; the flip help finishes only flips that nearly happened, never against a much heavier
     robot, never twice for one snap; a flip replays exactly;
   - getting up (D-115): a robot on its back swings its arms to push itself up – a robot with arms sometimes gets up
     (helped when it is nearly up), a robot with nothing to push with never gets help. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../src/parts/index.js';
import * as physics from '../../src/sim/world.js';
import { Quaternion, Vector3 } from 'three/webgpu';
import { buildRobot, disposeRobot } from '../../src/parts/build.js';
import { ROSTER, FIRST_FOE } from '../../src/arena/roster.js';
import { createBout, BOUT } from '../../src/arena/bout.js';
import { TACTICS } from '../../src/arena/tactics.js';
import { EFFECTS, FX, W0 } from '../../src/arena/effects.js';
import { RING, TOP, edgeOf } from '../../src/arena/ring.js';
import { T } from '../../src/text/is.js';
import { randomRobot } from '../fuzz.mjs';
import { runBout, runFight, robotByName, describe, toolWorth, getsUp, turnOver, DOWN } from '../fight.mjs';
import { HELP, flipNudge, rightNudge } from '../../src/arena/help.js';
import { addRobot } from '../../src/sim/robot.js';
import { createLimbs } from '../../src/sim/limbs.js';
import { createPower } from '../../src/sim/power.js';

const CAP = BOUT.count + BOUT.fight + 1;               // no bout runs past this many steps

/** A problem logger that keeps what it was told. */
function logger() {
  const seen = [];
  const report = (code, detail) => { seen.push(`${code} ${detail}`); };
  return { seen, report };
}

/** Two robots by name (tools/fight.mjs robotByName), built, with their brain styles and names. */
function pair(a, b, report = () => {}) {
  const A = robotByName(a), B = robotByName(b);
  return { builts: [buildRobot(A.data, report), buildRobot(B.data, report)], styles: [A.style, B.style], names: [a, b] };
}

test('a bout between his robot and Kubbur ends with a winner within the time cap; the loser bounces back whole', async () => {
  const { builts, styles } = pair('starter', FIRST_FOE), { result, steps, bout } = await runBout(builts, styles, 1);
  console.log(`  winner ${result?.winner} by ${result?.how} after ${((steps - BOUT.count) / 60).toFixed(1)} s`);
  assert.ok(result, 'it has a result');
  assert.ok([0, 1].includes(result.winner) && ['out', 'ko', 'points'].includes(result.how), `a winner and a way (${JSON.stringify(result)})`);
  assert.ok(steps <= CAP, `within the cap (${steps} steps)`);
  // the loser is put back in the ring (the scene does it after the cheer): standing on the canvas in the corner furthest
  // from the winner, still, and whole – nothing that happened to it in the bout is left
  const loser = 1 - result.winner, corner = bout.back(loser);
  for (let i = 0; i < 90; i++) bout.step();
  const s = bout.sights[loser], p = bout.bots[loser].main.translation(), w = bout.sights[result.winner], fx = bout.effects.state[loser];
  assert.ok(s.up > 0.95 && p.y > TOP - 0.2 && edgeOf(s.x, s.z) > 2, `back on its wheels in the ring (up ${s.up.toFixed(2)}, y ${p.y.toFixed(2)})`);
  assert.ok(Math.hypot(s.x - corner[0], s.z - corner[2]) < 2.5, 'in a corner');
  assert.ok(RING.all.every(c => Math.hypot(c.pos[0] - w.x, c.pos[2] - w.z) <= Math.hypot(corner[0] - w.x, corner[2] - w.z) + 1e-9), 'the one furthest from the winner');
  assert.ok(!fx.lost.length && !fx.unplugged.length && !fx.grabbed && !bout.bots[loser].debris.length, 'whole again');
  bout.dispose();
});

test('the same seed gives exactly the same bout, another seed another one – claws and all', async () => {
  const { builts, styles } = pair('krabbi', 'starter');
  const a = await runBout(builts, styles, 7), b = await runBout(builts, styles, 7), c = await runBout(builts, styles, 8);
  for (const r of [a, b, c]) r.bout.dispose();
  assert.deepEqual(b.result, a.result, 'the same result');
  assert.equal(b.hits, a.hits, 'the same hits');
  assert.equal(b.poses, a.poses, 'the same poses all the way through');
  assert.equal(JSON.stringify(b.bout.log), JSON.stringify(a.bout.log), 'the same log: every tactic, move, hit and effect at the same step');
  assert.ok(a.bout.log.some(e => e.kind === 'act' && e.what === 'close'), 'claws closed in it');
  assert.notEqual(c.poses, a.poses, 'another seed: another bout');
});

test('fair, with his robot the favourite against Kubbur: a fight of rounds, mostly ring-outs, short rounds', async () => {
  const { builts, styles } = pair('starter', FIRST_FOE), n = 12, wins = [0, 0], how = { out: 0, ko: 0, points: 0 };
  let seconds = 0, rounds = 0;
  for (let seed = 100; seed < 100 + n; seed++) {
    const f = await runFight(builts, styles, seed);
    wins[f.result.winner]++;
    for (const r of f.rounds) { how[r.how]++; seconds += r.seconds; rounds++; }
  }
  console.log(`  ${n} fights (${rounds} rounds): his robot won ${wins[0]}, Kubbur ${wins[1]}; the rounds ${JSON.stringify(how)}; ${(seconds / rounds).toFixed(1)} s a round`);
  assert.ok(wins[0] >= n * 0.5 && wins[0] <= n * 0.9, `his robot is the favourite (${wins[0]} of ${n})`);
  assert.ok(how.out >= rounds * 0.6, `mostly ring-outs (${how.out} of ${rounds} rounds)`);
  assert.ok(seconds / rounds < 20, `a round lasts under 20 s on average (${(seconds / rounds).toFixed(1)} s)`);
});

// per tactic: robots whose bout shows it (the first one uses it), and the move it makes in the log (null: steering only)
const CASES = [
  ['centre', 'flippi', 'kubbur', null], ['push', 'kubbur', 'starter', null], ['flank', 'kubbur', 'starter', null],
  ['bait', 'spinnerBot', 'kubbur', 'sidestep'], ['guard', 'flippi', 'krabbi', null], ['grab', 'starter', 'kubbur', 'close'],
  ['flip', 'flippi', 'kubbur', 'flip'], ['spin', 'spinnerBot', 'kubbur', 'pass'], ['dash', 'boosterCar', 'kubbur', 'dash'],
  ['hunt', 'starter', 'flippi', null], ['bonk', 'twoArms', 'kubbur', 'bonk'], ['throw', 'throwerHead', 'kubbur', 'throw'],
];
const natural = [];                                    // every effect event of those bouts (for the effects test)

test('every tactic is chosen and used in a real bout; a robot only tries what its build can do', async () => {
  assert.deepEqual(CASES.map(c => c[0]).sort(), TACTICS.map(t => t.id).sort(), 'a case for every tactic');
  for (const [id, a, b, move] of CASES) {
    const { builts, styles, names } = pair(a, b);
    let found = null;
    for (let seed = 0; seed < 24 && !found; seed++) {
      const r = await runBout(builts, styles, seed);
      natural.push(...r.bout.log.filter(e => e.kind === 'fx'));
      const chosen = r.bout.log.findIndex(e => e.robot === 0 && e.kind === 'tactic' && e.id === id);
      const used = chosen >= 0 && (!move || r.bout.log.some((e, k) => k > chosen && e.robot === 0 && e.kind === 'act' && e.what === move));
      if (used) {
        const lines = r.bout.log.slice(chosen).filter(e => e.robot === 0 && e.kind !== 'reflex').slice(0, 4).map(e => describe(e, names).trim());
        found = { seed, tried: r.bout.tried, lines };
      }
      r.bout.dispose();
    }
    assert.ok(found, `${a} chooses and uses ${id} against ${b} in one of 24 bouts`);
    console.log(`  ${id.padEnd(6)} ${a} vs ${b}, seed ${found.seed}: ${found.lines.join(' · ')}`);
    assert.ok(found.tried[0].includes(id), `${id} is among what ${a} tries`);
  }
  const bout = await createBout({ physics, ...pair('starter', 'kubbur'), seed: 0 }), [his, kubbur] = bout.tried;
  bout.dispose();
  assert.ok(his.includes('grab') && !his.includes('flip') && !his.includes('dash'), `his starter robot can grab, not flip or dash (${his})`);
  assert.ok(!['grab', 'flip', 'spin', 'dash'].some(t => kubbur.includes(t)), `Kubbur has no tools: it pushes, flanks, baits (${kubbur})`);
});

test('tools hit and the hits are in the log; claws grab', async () => {
  const { builts, styles } = pair('krabbi', 'kubbur');
  for (let seed = 0; seed < 3; seed++) {
    const r = await runBout(builts, styles, seed), log = r.bout.log;
    const hits = log.filter(e => e.kind === 'tool' && e.robot === 0), grabs = log.filter(e => e.kind === 'fx' && e.fx === 'grabbed' && e.on && e.robot === 1);
    console.log(`  seed ${seed}: Krabbi's claw hit ${hits.length} times (hardest ${Math.max(0, ...hits.map(h => h.force))}), grabbed Kubbur ${grabs.length} times; ${r.result.winner ? 'Kubbur' : 'Krabbi'} won by ${r.result.how}`);
    assert.ok(hits.length > 0 && hits.every(h => h.tool === 'claw' && h.force > 0 && h.on > 0), 'claw hits, each with what it hit and how hard');
    assert.ok(!log.some(e => e.kind === 'tool' && e.robot === 1), 'Kubbur has no tool to hit with');
    r.bout.dispose();
  }
  assert.ok(natural.some(e => e.fx === 'grabbed' && e.on), 'grabs happen');
});

test('every effect fires and is undone: by itself, or when the robot is put back in its corner', async () => {
  const bout = await createBout({ physics, ...pair('starter', 'kubbur'), seed: 3 }), fx = bout.effects, kubbur = bout.bots[1];
  /** n steps of the bout. */
  const run = n => { for (let i = 0; i < n; i++) bout.step(); };
  /** True when effect `id` started (on) or ended (!on) for Kubbur in this bout so far (its log). */
  const told = (id, on) => bout.log.some(e => e.kind === 'fx' && e.robot === 1 && e.fx === id && e.on === on);
  run(BOUT.count + 10);
  const brain = 2, battery = 3, horn = 4;               // Kubbur's parts (src/arena/roster.js)
  // a spinner knocks its brain: dizzy for a moment
  fx.hit(1, brain, 'main', 4 * W0, 'spinner', () => null);
  assert.ok(fx.state[1].dizzy > 0, 'dizzy');
  run(EFFECTS.dizzy.ticks + 1);
  assert.ok(!fx.state[1].dizzy && told('dizzy', false), 'and over it by itself');
  // a hard knock on its horn: it rattles (the tell), then comes off and lies there
  fx.hit(1, horn, 'main', 6 * W0, 'spinner', () => null);
  assert.ok(told('loose', true) && !kubbur.debris.length, 'the horn rattles first');
  run(EFFECTS.loose.tell + 1);
  assert.ok(kubbur.debris.length === 1 && fx.state[1].lost.includes(horn), 'then it comes off as a piece of its own');
  // a knock right at its battery's plug pops the wire out: its wheels stop getting power
  const port = bout.sheets[1].ports.find(p => p.n === 1), body = kubbur.body(port.key), t = body.translation(), r = body.rotation();
  const at = port.at.clone().applyQuaternion(new Quaternion(r.x, r.y, r.z, r.w)).add(new Vector3(t.x, t.y, t.z));
  fx.hit(1, battery, 'main', 2 * W0, 'spinner', () => at);
  run(2);
  assert.ok(fx.state[1].unplugged.length === 1 && kubbur.gain(1) === 0, 'the plug is out: no power to its wheels');
  // turned over onto its back (set up here, not left to a flipper's luck): it lies on its back – the knock-out count starts
  turnOver(kubbur, ...DOWN.back);
  run(FX.flipped.ticks + 5);
  assert.ok(fx.state[1].flipped && told('flipped', true), 'flipped');
  // put back in its corner: whole again – the horn on, the wire in, nothing left over
  bout.back(1);
  run(2);
  const s = fx.state[1], events = bout.log.filter(e => e.kind === 'fx');
  assert.ok(!s.lost.length && !s.unplugged.length && !s.dizzy && !kubbur.debris.length && kubbur.gain(1) > 0, 'whole again in its corner');
  bout.dispose();
  // the rest pass by themselves in real bouts (the bouts of the tactics test, and some of his claw against Kubbur: it lifts)
  const claw = pair('starter', 'kubbur'), more = [];
  for (let seed = 0; seed < 24; seed++) {
    const r = await runBout(claw.builts, claw.styles, seed);
    more.push(...r.bout.log.filter(e => e.kind === 'fx'));
    r.bout.dispose();
  }
  const all = [...natural, ...more, ...events];
  for (const id of Object.keys(EFFECTS)) {
    assert.ok(all.some(e => e.fx === id && e.on), `${id} happens`);
    if (EFFECTS[id].undo === 'self') assert.ok(all.some(e => e.fx === id && !e.on), `${id} passes by itself`);
    assert.ok(T.fight.fx[id], `${id} has a name in src/text/is.js`);
  }
  for (const tactic of TACTICS) assert.ok(T.fight.tactics[tactic.id], `${tactic.id} has a name in src/text/is.js`);
  for (const id of Object.keys(ROSTER)) assert.ok(T.fight.foes[id], `${id} has a name in src/text/is.js`);
});

test('weird robots and a robot that cannot move never break a bout, also against a claw', async () => {
  const brainOnly = { id: 'lump', v: 1, name: '', parts: [{ n: 1, part: 'brain' }], wires: [] };
  const robots = [brainOnly, ...[3, 11, 27, 42, 58].map(k => randomRobot(`fight:${k}`).data)];
  for (const [i, data] of robots.entries()) {
    for (const foe of i % 2 ? [FIRST_FOE, 'krabbi'] : [FIRST_FOE]) {
      const log = logger(), builts = [buildRobot(data, log.report), buildRobot(ROSTER[foe].robot(), log.report)];
      const { result, steps, bout } = await runBout(builts, ['his', ROSTER[foe].style], i, log.report);
      const numbers = bout.sights.every(s => [s.x, s.z, s.heading, s.up].every(Number.isFinite));
      console.log(`  robot ${i} (${data.parts.length} parts) vs ${foe}: winner ${result?.winner} by ${result?.how} after ${((steps - BOUT.count) / 60).toFixed(1)} s, tries ${bout.tried[0].join(', ') || 'nothing'}${log.seen.length ? ' – ' + log.seen.join(', ') : ''}`);
      assert.ok(result && steps <= CAP, `robot ${i}: the bout ends (${steps} steps)`);
      assert.ok(numbers, `robot ${i}: no broken numbers`);
      assert.ok(!log.seen.some(s => s.startsWith('RA-F02')), `robot ${i}: nothing went wild`);
      if (data === brainOnly) assert.deepEqual([result.winner, result.how], [1, 'out'], 'a robot that cannot move is pushed out');
      bout.dispose();
      for (const b of builts) disposeRobot(b.group);
    }
  }
});

test('tools matter: a claw robot beats the same robot without its claw most of the time', async () => {
  for (const [name, part, least] of [['krabbi', 'claw', 6], ['starter', 'servo-disk', 5]]) {
    const t = await toolWorth(name, part, 10);
    console.log(`  ${name} with ${part} ${t.wins[0]} – ${t.wins[1]} without; ${JSON.stringify(t.moves)}`);
    assert.ok(t.wins[0] >= least, `${name} with its ${part} wins at least ${least} of 10 (${t.wins[0]})`);
  }
});

test('the flip help only finishes a flip that nearly happened: never a much heavier robot, never from a lift, never twice, never a big push', () => {
  const h = HELP.flip, near = { up: h.up - 0.1, past: h.past + 5, rate: h.spin - h.most / 2, heavier: 1 };
  assert.equal(flipNudge(near), h.most / 2, 'nearly over and still tipping: the rest of the turn it needs');
  assert.equal(flipNudge({ ...near, heavier: h.heavier + 0.01 }), 0, 'never against a much heavier robot');
  assert.equal(flipNudge({ ...near, past: h.past - 1 }), 0, 'heavy and low: not yet far enough past its own tipping point');
  assert.equal(flipNudge({ ...near, up: h.up + 0.01 }), 0, 'a robot only lifted at the front (not tipped far): no help');
  assert.equal(flipNudge({ ...near, rate: h.spin - h.most - 0.01 }), 0, 'turning far too slowly to go over: no help');
  assert.equal(flipNudge({ ...near, rate: -1 }), 0, 'falling back: no help');
  assert.equal(flipNudge({ ...near, rate: h.spin + 1 }), 0, 'going over by itself: nothing to add');
  assert.equal(flipNudge({ ...near, given: true }), 0, 'once a snap');
  assert.ok(h.most < h.spin, 'the help is never the whole turn: physics does most of it');
});

test('the getting-up help only finishes what an arm nearly did: never without an arm pressing on the canvas, never while still low', () => {
  const h = HELP.right, near = { up: h.up + 0.1, rate: h.spin - h.most / 2, pushed: true };
  assert.equal(rightNudge(near), h.most / 2, 'pushed nearly up by its arm and rising: the rest of the turn');
  assert.equal(rightNudge({ ...near, pushed: false }), 0, 'nothing pressing on the canvas: no help (arms help you get up)');
  assert.equal(rightNudge({ ...near, up: h.up - 0.01 }), 0, 'still low on its side or back: no help');
  assert.equal(rightNudge({ ...near, rate: -0.5 }), 0, 'falling back: no help');
  assert.equal(rightNudge({ ...near, given: true }), 0, 'once a rise');
});

test('the flipper plate is a ramp to the floor; its snap lifts a robot on a battery box and flips it on a Hleðslupakki', async () => {
  // Flippi (its flipper wants ⚡2) lowers its plate and drives it under a standing Kubbur; the plate snaps up – no help,
  // physics only
  const kubbur = buildRobot(ROSTER.kubbur.robot(), () => {});
  const seen = {};
  for (const source of ['power-aa', 'power-pack']) {
    const built = buildRobot(robotByName(`flippi@${source}`).data, () => {}), power = createPower(built.robot);
    const w = await physics.createWorld();
    w.addStatics(RING.statics);
    const a = addRobot(w, built, { pos: [0, TOP, -4.5], yaw: 0, team: 0 }), b = addRobot(w, kubbur, { pos: [0, TOP, 4.5], yaw: Math.PI, team: 1 });
    a.power(power.gains);
    const limbs = createLimbs(a, built, physics.STEP), plate = limbs.joints.arm[0], mine = new Set(kubbur.bodies.map(x => b.body(x.key).handle));
    let fired = -1, lowest = 1;
    for (let t = 0; t < 360; t++) {
      if (fired < 0) {
        limbs.reach('arm', 'floor', plate.key);
        a.drive(t > 20 ? 0.5 : 0, 0);
        // Kubbur is up on the ramp: something of it within 0.5 of the plate's middle (the flip tactic's own rule)
        const body = a.body(plate.key), t0 = body.translation(), r = body.rotation();
        const mid = new Vector3(0, 0.1, -1).applyQuaternion(new Quaternion(r.x, r.y, r.z, r.w)).add(new Vector3(t0.x, t0.y, t0.z));
        const near = w.world.projectPoint(mid, true, undefined, undefined, undefined, undefined, c => mine.has(c.parent()?.handle));
        if (near && plate.at >= plate.floor * 0.8 && (near.isInside || Math.hypot(near.point.x - mid.x, near.point.y - mid.y, near.point.z - mid.z) < 0.5)) fired = t;
      } else { limbs.reach('arm', 0, plate.key); a.drive(0, 0); }
      w.step();
      const q = b.main.rotation();
      if (fired >= 0) lowest = Math.min(lowest, 1 - 2 * (q.x * q.x + q.z * q.z));
    }
    const q = b.main.rotation(), up = 1 - 2 * (q.x * q.x + q.z * q.z);
    seen[source] = { state: power.users.find(u => u.n === 4).state, fired, lowest, up, floor: plate.floor };
    w.dispose();
  }
  console.log(`  battery box (${seen['power-aa'].state}): Kubbur tipped to up ${seen['power-aa'].lowest.toFixed(2)}, ends ${seen['power-aa'].up.toFixed(2)}; pack (${seen['power-pack'].state}): lowest ${seen['power-pack'].lowest.toFixed(2)}, ends ${seen['power-pack'].up.toFixed(2)}`);
  assert.ok(seen['power-aa'].floor > Math.PI / 2 + 0.2, `arm down swings the plate on past level, down to the floor: a ramp (${seen['power-aa'].floor.toFixed(2)} rad from up)`);
  assert.deepEqual([seen['power-aa'].state, seen['power-pack'].state], ['weak', 'ok'], 'the flipper wants ⚡2: weak on the battery box, fitted on the pack');
  assert.ok(seen['power-aa'].fired > 0 && seen['power-pack'].fired > 0, 'Kubbur went up onto the ramp both times');
  assert.ok(seen['power-aa'].lowest < 0.9 && seen['power-aa'].up > 0.5, 'battery box: its front is lifted, but it is not flipped');
  assert.ok(seen['power-pack'].up < 0.3, 'Hleðslupakki: flipped over');
});

test('in bouts: the flip help finishes some flips of a lighter robot, never of a much heavier one; a flip replays exactly', async () => {
  const light = pair('flippi@power-pack', 'kubbur'), heavy = pair('flipperCar@power-pack', 'flippi');
  light.styles[0] = heavy.styles[0] = 'careful';
  let helped = 0, flips = 0, heavyHelped = 0;
  for (let seed = 0; seed < 12; seed++) {
    const a = await runBout(light.builts, light.styles, seed), b = await runBout(heavy.builts, heavy.styles, seed);
    helped += a.bout.log.filter(e => e.kind === 'help' && e.what === 'flip').length;
    flips += a.bout.log.filter(e => e.robot === 1 && e.kind === 'fx' && e.fx === 'flipped' && e.on).length;
    heavyHelped += b.bout.log.filter(e => e.robot === 1 && e.kind === 'help' && e.what === 'flip').length;
    a.bout.dispose(); b.bout.dispose();
  }
  console.log(`  Flippi on a pack vs Kubbur: ${flips} flips, ${helped} helps in 12 bouts; the light flipper car vs Flippi (1.8 × its weight): ${heavyHelped} helps`);
  assert.ok(flips >= 3 && helped >= 1, 'Kubbur gets flipped, now and then with the help');
  assert.equal(heavyHelped, 0, 'never a help against a much heavier robot');
  // the same seed: the same bout, flips and helps and all
  const x = await runBout(light.builts, light.styles, 3), y = await runBout(light.builts, light.styles, 3);
  assert.ok(x.bout.log.some(e => e.kind === 'act' && e.what === 'flip'), 'it flips in it');
  assert.equal(JSON.stringify(y.bout.log), JSON.stringify(x.bout.log), 'the same log');
  assert.equal(y.poses, x.poses, 'the same poses');
  x.bout.dispose(); y.bout.dispose();
});

test('getting up: a robot with arms pushes itself up off its back (helped when nearly up); one with nothing to push with is never helped', async () => {
  // (measured over 48 tries on its back: 21 got up before the count, 44 % ± 7 – "mostly" was luck over four tries; 48 tries and a
  // bar of 14 (29 %, two standard errors under) say it gets up often, however the bouts shuffle)
  // Kubbur rolls back onto its wheels on its own in about four tries of five (0.6 s: it tips over its roof parts), so a try that
  // stays down comes now and then (12 of 96, about 1 in 8) – 48 tries see one every time (a miss: 1 in 500)
  const arms = await getsUp('tentacleClaw', 48, ['back']), none = await getsUp('kubbur', 48, ['back']);
  console.log(`  tentacle claw on its back: up ${arms.up} of ${arms.down} (${arms.helped} helped); Kubbur: up ${none.up} of ${none.down} (${none.helped} helped), stayed down ${none.ways.back.filter(m => m === 'KO').length} of ${none.ways.back.length}`);
  assert.ok(arms.up >= 14, `the tentacle claw often gets up off its back before the count (${arms.up} of ${arms.down})`);
  assert.ok(arms.helped >= 1, 'with a little help now and then');
  assert.equal(none.helped, 0, 'Kubbur has nothing to push with: never helped');
  assert.ok(none.ways.back.some(m => m === 'KO'), 'and stays on its back at least once (the count)');
  assert.deepEqual(await getsUp('tentacleClaw', 6, ['back']), await getsUp('tentacleClaw', 6, ['back']), 'the same every time');
});

test('every robot gets a ring title of its own: the same id always the same one, the opponents their own (D-148); its name in the ring comes with a flavour from its personality, an unnamed robot is called by its personality (D-149); the save keeps the opponent he picked', async () => {
  const { titleOf, ringName, flavourOf } = await import('../../src/arena/titles.js');
  const { T } = await import('../../src/text/is.js');
  const { freshState, upgrade } = await import('../../src/core/save.js');
  const ids = Array.from({ length: 40 }, (_, i) => `r${String(i).padStart(3, '0')}`);
  for (const id of ids) {
    assert.ok(T.fight.titles.includes(titleOf({ id })), `${id} has a title from the list`);
    assert.equal(titleOf({ id }), titleOf({ id, name: 'Annað nafn' }), 'a new name keeps the title');
  }
  assert.ok(new Set(ids.map(id => titleOf({ id }))).size >= 8, 'robots get different titles');
  assert.equal(ringName({ id: 'r001', v: 1, name: 'Bolti', parts: [], wires: [] }), 'Bolti', 'his robot is called by its name');
  assert.equal(ringName({ id: 'r001', v: 1, name: '', personality: 'sleepy', parts: [], wires: [] }), T.personalities.names.sleepy, '… or, unnamed, by its personality');
  assert.equal(ringName(ROSTER.kubbur.robot(), 'kubbur'), T.fight.foes.kubbur, 'an opponent by its own name');
  assert.equal(flavourOf(ROSTER.kubbur.robot()), T.personalities.titles.showoff, 'Kubbur is the show-off: "hinn Stórkostlegi"');
  for (const id of Object.keys(ROSTER)) assert.equal(titleOf({}, id), T.fight.foeTitles[id], `${id} has its own title`);
  assert.equal(freshState().fights.foe, FIRST_FOE);
  assert.equal(upgrade({ ...freshState(), fights: { bouts: 3, won: 1, foe: 'flippi' } }).fights.foe, 'flippi');
  assert.equal(upgrade({ ...freshState(), fights: { bouts: 3, won: 1 } }).fights.foe, FIRST_FOE, 'an older save starts with the first opponent');
  assert.equal(upgrade({ ...freshState(), fights: { bouts: 3, won: 1, foe: '<b>' } }).fights.foe, FIRST_FOE, 'a broken id is dropped');
});
