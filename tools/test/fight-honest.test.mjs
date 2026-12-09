/* Unit tests for the owner's fight test of 8 Dec (his four-wheeler with a flipper, an arm and a Lóð at the back), all in
   Node:
   - no robot sinks into the ring: in whole fights of his build against each opponent no piece's middle goes under the
     canvas inside the ring, and no piece presses into the canvas deeper than a hair (a wheel squeezed under a pile once
     sank 1.7 units);
   - a round on points is judged by what he could watch: the judges' paddles go two of three to the winner, each for its
     own thing (pushing, tipping over and grabbing, knocking things off), and the deciding moment is the winner's best
     scored moment – never an edge it didn't go over; a ring-out's deciding moment is the step the loser went past the edge;
   - his robot keeps using the tools he gave it all fight long: the flipper and every arm (one arm, two arms with a
     flipper, two arms alone), in the first round and the last, and no arm twitches on the spot (it swings all the way);
   - a part knocked off a robot (a bolted one, or a moving piece like a wheel) lies loose on the canvas and stays there
     when its robot drives away, and is drawn where it lies however its robot's nodes are placed (the replay, the photo) or
   its character moves it (a taunt, a spin); a knocked-off mask or cape too, also while the next round is made, and it
   is back on its robot after;
   - things happen to the robots that he can see: a piece knocked off, a plug popped out or a flat tyre in most fights of
     his build (the starter robot's claw knocks less: against Krabbi a damage moment comes in only a few fights). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../src/parts/index.js';
import * as physics from '../../src/sim/world.js';
import { buildRobot } from '../../src/parts/build.js';
import { createFight, roundSeed } from '../../src/arena/fight-rounds.js';
import { createBout, BOUT } from '../../src/arena/bout.js';
import { TOP, HALF, edgeOf } from '../../src/arena/ring.js';
import { robotByName } from '../fight.mjs';
import { createFallen } from '../../src/gfx/fallen.js';
import { pieceOf } from '../../src/parts/build.js';
import { Box3, Group, Matrix4, Quaternion, Vector3 } from 'three/webgpu';
import { createGadgets } from '../../src/gfx/gadgets.js';
import { createCharacter, MOVES } from '../../src/gfx/character.js';

const FOES = ['kubbur', 'krabbi', 'flippi'];
const SINK = { under: 0.2, deep: 0.45 };   // units: a piece's middle this far under the canvas, or pressed this deep into it, is sinking
const TWITCH = { flips: 6, ticks: 60, small: 0.3 };   // an arm that turns round this often within this many steps, each time after going less than `small` radians, twitches on the spot
const DAMAGE = ['loose', 'unplug', 'flat'];

/** How many times an arm that turned round at these steps had turned round TWITCH.flips times within TWITCH.ticks steps. @param {number[]} flips */
const twitching = flips => flips.filter((tick, k) => k >= TWITCH.flips - 1 && tick - flips[k - TWITCH.flips + 1] <= TWITCH.ticks).length;

/** Robots a and b by name (tools/fight.mjs), built, with their brain styles. */
function pair(a, b) {
  const A = robotByName(a), B = robotByName(b);
  return { builts: [buildRobot(A.data, () => {}), buildRobot(B.data, () => {})], styles: [A.style, B.style] };
}

/**
 * Play a whole fight of a against b from seed, calling look(fight, world) after every step of a round's fighting. Returns
 * the rounds: [{ how, winner, log }].
 */
async function play(a, b, seed, look = () => {}) {
  let w = null;
  const phys = { ...physics, createWorld: async () => (w = await physics.createWorld()) };
  const fight = await createFight({ physics: phys, ...pair(a, b), seed: `honest:${seed}` });
  const rounds = [];
  while (!fight.over) {
    const bout = fight.bout;
    while (!bout.result) {
      fight.step();
      if (bout.phase === 'fight' || bout.result) look(bout, w.world);
    }
    rounds.push({ how: bout.result.how, winner: bout.result.winner, log: [...bout.log], result: bout.result });
    if (!fight.over) await fight.next();
  }
  fight.dispose();
  return rounds;
}

test('no robot sinks into the ring: no piece under the canvas, none pressed deep into it (his flipper build against each opponent)', async () => {
  for (const foe of FOES) {
    for (const seed of [1, 2]) {
      let under = 0, deep = 0, worst = 0;
      await play('flipArm', foe, seed, (_, world) => {
        let now = 0;                                  // (how deep the deepest piece presses into the ring in this step)
        world.forEachRigidBody(body => {              // (every robot piece, and every piece knocked off)
          if (!body.isDynamic()) return;
          const c = body.worldCom();
          if (Math.abs(c.x) < HALF - 0.5 && Math.abs(c.z) < HALF - 0.5 && c.y < TOP - SINK.under) under++;
          for (let k = 0; k < body.numColliders(); k++) {
            const mine = body.collider(k);
            world.contactPairsWith(mine, other => {
              if (!other.parent()?.isFixed()) return;
              world.contactPair(mine, other, m => { for (let q = 0; q < m.numContacts(); q++) now = Math.max(now, -m.contactDist(q)); });
            });
          }
        });
        worst = Math.max(worst, now);
        if (now > SINK.deep) deep++;
      });
      assert.equal(under, 0, `flipArm vs ${foe} (seed ${seed}): no piece's middle under the canvas`);
      assert.equal(deep, 0, `flipArm vs ${foe} (seed ${seed}): nothing pressed into the canvas deeper than ${SINK.deep} (worst ${worst.toFixed(2)})`);
    }
  }
});

test('a round on points is judged by what he saw; its deciding moment is the winner\'s best moment, a ring-out\'s the push over the edge', async () => {
  // starter vs Flippi, fight seed 50: its first round goes the whole 30 s (the smoke's fight too)
  const judged = pair('starter', 'flippi');
  const bout = await createBout({ physics, ...judged, seed: roundSeed(50, 1) });
  while (!bout.result) bout.step();
  const r = bout.result;
  assert.equal(r.how, 'points', 'the round went the whole time');
  assert.equal(r.judges.paddles.length, 3, 'three judges');
  assert.ok(r.judges.paddles.filter(p => p === r.winner).length >= 2, 'two paddles or more for the winner');
  assert.ok(['push', 'ctrl', 'knock', 'middle'].includes(r.judges.why), `a reason he can see (${r.judges.why})`);
  const won = r.judges.scores[r.judges.why === 'middle' ? 'push' : r.judges.why];
  if (r.judges.why !== 'middle') assert.ok(won[r.winner] > won[1 - r.winner], `the winner did more of it (${won})`);
  assert.ok(r.at >= BOUT.count && r.at <= r.tick, 'the deciding moment is a step of the fight');
  const said = bout.log.find(e => e.kind === 'won');
  assert.deepEqual([said.paddles, said.why], [r.judges.paddles, r.judges.why], 'the log has the judges too');
  bout.dispose();
  // ring-outs: the deciding moment is the step the loser's middle went past the edge (it was on the canvas before it)
  let outs = 0;
  const { builts, styles } = pair('starter', 'kubbur');
  for (const seed of [0, 1, 2, 3]) {
    const b = await createBout({ physics, builts, styles, seed: roundSeed(seed, 1) });
    const edges = [];
    while (!b.result) {
      b.step();
      const c = b.bots[1 - (b.result?.winner ?? 0)].main.worldCom();
      edges[b.tick - 1] = [edgeOf(b.bots[0].main.worldCom().x, b.bots[0].main.worldCom().z), edgeOf(c.x, c.z)];
    }
    if (b.result.how === 'out') {
      outs++;
      const loser = 1 - b.result.winner, at = b.result.at;
      const edgeAt = k => (loser === 0 ? edges[k][0] : edges[k][1]);
      assert.ok(edgeAt(at) < 0 && edgeAt(at - 1) >= 0, `seed ${seed}: the moment is the step it went over (${edgeAt(at - 1)} → ${edgeAt(at)})`);
    }
    b.dispose();
  }
  assert.ok(outs > 0, 'some ring-outs were seen');
});

test('his robot keeps using every arm and its flipper all fight long, and no arm twitches on the spot', async () => {
  // his build (a flipper and an arm), with a second arm, and two arms with no flipper
  for (const build of ['flipArm', 'flipArms', 'twoArms']) {
    const travel = { first: [], last: [] }, flips = { first: 0, last: 0 };
    let twitches = 0, fights = 0;
    for (const foe of ['kubbur', 'krabbi']) {
      for (const seed of [3, 4]) {
        const turns = new Map();                      // arm index → where it was, the way it went, how far, the steps it turned round (each round anew)
        let round = null, went = [];
        const rounds = [];
        await play(build, foe, seed, bout => {
          if (bout !== round) {
            for (const t of turns.values()) twitches += twitching(t.flips);
            turns.clear();
            if (round) rounds.push(went);
            went = bout.sights[0].arms.map(() => 0);
            round = bout;
          }
          bout.sights[0].arms.forEach((j, k) => {
            const t = turns.get(k) ?? { at: j.at, way: 0, went: 0, flips: [] }, d = Math.sign(j.at - t.at);
            if (d && t.way && d !== t.way) {          // (it turns round: a twitch when it went only a little way since the last turn)
              if (t.went < TWITCH.small) t.flips.push(bout.tick);
              t.went = 0;
            }
            t.went += Math.abs(j.at - t.at);
            went[k] += Math.abs(j.at - t.at);
            if (d) t.way = d;
            t.at = j.at;
            turns.set(k, t);
          });
        }).then(list => {
          rounds.push(went);
          fights++;
          for (const t of turns.values()) twitches += twitching(t.flips);
          travel.first.push(rounds[0]); travel.last.push(rounds.at(-1));
          const count = r => r.log.filter(e => e.robot === 0 && e.kind === 'act' && e.what === 'flip').length;
          flips.first += count(list[0]); flips.last += count(list.at(-1));
        });
      }
    }
    /** Each arm's mean travel (radians) in those rounds. */
    const mean = list => list[0].map((_, k) => list.reduce((sum, r) => sum + r[k], 0) / list.length);
    const first = mean(travel.first), last = mean(travel.last);
    console.log(`  ${build}: arm travel per arm, first round ${first.map(x => x.toFixed(1))}, last ${last.map(x => x.toFixed(1))}; flips ${JSON.stringify(flips)}`);
    assert.ok([...first, ...last].every(x => x >= 1), `${build}: every arm swings in the first round and the last (radians: ${first.map(x => x.toFixed(1))} / ${last.map(x => x.toFixed(1))})`);
    if (build !== 'twoArms') assert.ok(flips.first >= fights / 2 && flips.last >= fights / 2, `${build}: the flipper fires in the first and the last round (${JSON.stringify(flips)})`);
    assert.equal(twitches, 0, `${build}: no arm twitches on the spot`);
  }
});

test('in most fights of his build he sees something happen to a robot: a piece knocked off, a plug popped out or a flat tyre', async () => {
  let seen = 0, fights = 0;
  for (const [a, foe] of [['flipArm', 'kubbur'], ['flipArm', 'krabbi'], ['flipArm', 'flippi'], ['starter', 'flippi']]) {
    for (const seed of [5, 6]) {
      const rounds = await play(a, foe, seed);
      fights++;
      if (rounds.some(r => r.log.some(e => e.kind === 'fx' && DAMAGE.includes(e.fx) && (e.fx === 'loose' ? !!e.parts : e.on)))) seen++;
    }
  }
  assert.ok(seen >= fights * 0.6, `a damage moment in ${seen} of ${fights} fights`);
});

test('a part knocked off lies on the canvas and does not follow its robot: a bolted part and a wheel, in physics and as drawn', async () => {
  const { builts, styles } = pair('flipArm', 'kubbur');
  const bout = await createBout({ physics, builts, styles, seed: roundSeed(7, 1) });
  while (bout.phase !== 'fight') bout.step();
  for (let k = 0; k < 40; k++) bout.step();
  const mine = bout.bots[0], built = builts[0], battery = 3, wheel = '1:wheelFR';
  assert.ok(mine.drop(battery), 'a bolted part comes off');
  assert.ok(mine.shed(wheel), 'a wheel comes off');
  const vec = v => new Vector3(v.x, v.y, v.z), loose = mine.debris[0].body, free = built.bodies.findIndex(b => b.key === wheel);
  /** Where the loose part, the wheel that came off and the robot's main body are now. */
  const where = () => ({ part: vec(loose.worldCom()), wheel: new Vector3().fromArray(mine.pose, free * 7), main: vec(mine.main.translation()) });
  for (let k = 0; k < 60; k++) bout.step();                                      // (a second: it fell and settled)
  const rest = where();
  assert.ok(rest.part.y < TOP + 1.8 && rest.part.y > TOP - 0.1, `the part's middle lies on the canvas (height ${rest.part.y.toFixed(2)} over ${TOP})`);
  for (let k = 0; k < 120; k++) bout.step();
  const later = where();
  assert.ok(later.main.distanceTo(rest.main) > 1.5, `its robot drove away (${later.main.distanceTo(rest.main).toFixed(1)} units)`);
  assert.ok(later.part.distanceTo(rest.part) < 1, `the part stays where it fell (moved ${later.part.distanceTo(rest.part).toFixed(2)})`);
  assert.ok(later.wheel.clone().sub(later.main).distanceTo(rest.wheel.clone().sub(rest.main)) > 1, 'the wheel is no longer held at its robot: its place beside the robot changes as the robot drives');
  // as drawn: the part's drawn group stands where its piece lies, wherever the robot's nodes are put (the replay puts them where they were)
  const fallen = createFallen(), box = new Box3(), at = new Vector3(), piece = pieceOf(built, built.parts.find(p => p.n === battery));
  const drawn = () => { built.group.updateWorldMatrix(true, true); return box.setFromObject(piece).getCenter(at).clone(); };
  const bolted = piece.position.clone();
  mine.sync(1);
  fallen.note(built, mine.debris);
  fallen.place();
  const first = drawn();
  assert.ok(first.distanceTo(vec(loose.worldCom())) < 1, `drawn where its piece lies (${first.distanceTo(vec(loose.worldCom())).toFixed(2)} off)`);
  built.bodies[0].node.position.add(new Vector3(5, 0, 3));                      // (the replay draws the robot somewhere else)
  assert.ok(drawn().distanceTo(first) > 4, 'with nothing done a part still goes with the node of its robot');
  fallen.place();
  assert.ok(drawn().distanceTo(first) < 0.05, 'placed again it is back where it lies');
  fallen.mend();
  assert.ok(piece.position.distanceTo(bolted) < 1e-4, 'mended: it sits on its robot again');
  bout.dispose();
});

test('a mask or a cape knocked off lies still where it fell while its robot takes every pose of its character, stays while the next round is made, and is back on after', async () => {
  for (const [name, seed] of [['wrestler', 7], ['maskedCar', 3]]) {
    const A = robotByName(name), foe = robotByName('flippi');
    const builts = [buildRobot(A.data, () => {}), buildRobot(foe.data, () => {})];
    const bout = await createBout({ physics, builts, styles: [A.style, foe.style], seed: roundSeed(seed, 1) });
    while (bout.phase !== 'fight') bout.step();
    for (let k = 0; k < 40; k++) bout.step();
    const built = builts[0], mine = bout.bots[0], scene = new Group().add(built.group);
    const look = built.parts.filter(p => /^(mask|cape)/.test(p.def.id)).map(p => p.n);
    assert.equal(look.length, 2, `${name}: a mask and a cape`);
    const pieces = look.map(n => pieceOf(built, built.parts.find(p => p.n === n)));
    const bolted = pieces.map(piece => new Matrix4().compose(piece.position, piece.quaternion, piece.scale));
    for (const n of look) assert.ok(mine.drop(n), `${name}: part ${n} comes off`);
    const gadgets = createGadgets(built, []), character = createCharacter(built, 'showoff', { free: true }), fallen = createFallen();
    const eye = new Vector3(0, 10, 10), at = new Vector3(), turn = new Quaternion(), ONE = new Vector3(1, 1, 1);
    /** Where each piece (in the order of `look`) must be drawn: where its loose piece lies, as it sat on its robot (world matrices, from the physics now). */
    const lies = () => look.map((n, k) => {
      const t = mine.debris.find(d => d.n === n).body.translation(), r = mine.debris.find(d => d.n === n).body.rotation();
      return new Matrix4().compose(at.set(t.x, t.y, t.z), turn.set(r.x, r.y, r.z, r.w), ONE).multiply(bolted[k]);
    });
    /** How far (the biggest number of a matrix) each drawn piece is from where it must be. */
    const off = want => Math.max(...pieces.map((piece, k) => Math.max(...piece.matrixWorld.elements.map((e, i) => Math.abs(e - want[k].elements[i])))));
    /** One drawn frame as the ring does it: the nodes placed, the gadgets, the characters, and the fallen parts after each. */
    const frame = () => {
      for (let k = 0; k < 2; k++) bout.step();
      mine.sync(1);
      fallen.note(built, mine.debris); fallen.place();
      gadgets.update(1 / 30, null);
      character.update(1 / 30, false, false, eye);
      fallen.note(built, mine.debris); fallen.place();
      scene.updateMatrixWorld(true);
    };
    for (const move of Object.keys(MOVES)) {
      character.act(move, false);
      let worst = 0;
      for (let k = 0; k < 60; k++) { frame(); worst = Math.max(worst, off(lies())); }
      assert.ok(worst < 1e-3, `${name}: in the move '${move}' the parts that lie on the canvas stay on it (${worst.toFixed(3)} off)`);
    }
    // the next round's world is being made: no bout to ask where they lie, and the robot's character still moves it
    const kept = lies();
    bout.dispose();
    character.act('spin', false);
    for (let k = 0; k < 40; k++) {
      character.update(1 / 30, false, false, eye);
      fallen.place();
      scene.updateMatrixWorld(true);
      assert.ok(off(kept) < 1e-3, `${name}: they stay where they lie while no bout is there (${off(kept).toFixed(3)} off)`);
    }
    // back in the corner only a robot the physics renewed gets its parts back; the next round, both
    fallen.mend([builts[1]]);
    scene.updateMatrixWorld(true);
    assert.ok(off(kept) < 1e-3, `${name}: the other robot's mending leaves them lying`);
    fallen.mend([built]);
    pieces.forEach((piece, k) => {
      piece.updateMatrix();
      assert.ok(piece.matrixAutoUpdate && piece.matrix.elements.every((e, i) => Math.abs(e - bolted[k].elements[i]) < 1e-5), `${name}: mended, part ${look[k]} sits on its robot as built`);
    });
  }
});
