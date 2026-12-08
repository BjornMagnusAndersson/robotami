/* Unit tests for the swig of oil in the ring's corner (src/scenes/swig.js), in Node:
   - every personality drinks its own way in at most three seconds: the can comes, pours before the first swallow and
     until after the last, then goes; Kátur's burp puffs steam;
   - the same fight with and without the swig: a whole fight of rounds with every personality's swig played on his
     robot's drawing before round 1 and in every corner break (uneven frames, the moves, the gold lights, the can) ends
     with the same result, the same rounds and the same steps, line for line, as one stepped straight through;
   - the can pours onto the robot's head (its eyes) – or onto what sits on its head (a wheel) – and weird robots (the
     fuzz's) all get their swig without throwing. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Group, Vector3 } from 'three/webgpu';
import '../../src/parts/index.js';
import * as physics from '../../src/sim/world.js';
import { buildRobot } from '../../src/parts/build.js';
import { createFight } from '../../src/arena/fight-rounds.js';
import { createCharacter, MOVES } from '../../src/gfx/character.js';
import { createRobotLights } from '../../src/gfx/eyeglow.js';
import { PERSONALITIES, PERSONALITY_KEYS } from '../../src/parts/personality.js';
import { createSwig, SWIG } from '../../src/scenes/swig.js';
import { BUILDS } from '../builds.mjs';
import { randomRobot } from '../fuzz.mjs';
import { robotByName } from '../fight.mjs';

const EYE = new Vector3(0, 21, 29);                                    // the ring's camera

/** A stand-in for the ring: it writes down where the can is asked to be, how far it tips, the drops and the steam. */
function fakeRing() {
  const seen = { oil: [], pour: 0, drips: 0, steam: 0, gone: 0 };
  return {
    seen,
    stage: {
      /** The can's spout at p (null: away), tipped by pour. */
      oil(p, pour = 0) { if (p) { seen.oil.push(p.clone()); seen.pour = Math.max(seen.pour, pour); } else seen.gone++; },
    },
    fx: {
      /** Gold drops at the spout. */
      drip() { seen.drips++; },
      /** A puff of steam. */
      steam() { seen.steam++; },
    },
  };
}

/** Built robot data with personality `key`, in a scene, with its character, its lights and a swig on a fake ring. */
function dresser(built, key) {
  new Group().add(built.group);
  const robot = { built, character: createCharacter(built, key, { free: true }), who: PERSONALITIES[key] };
  const ring = fakeRing(), lights = createRobotLights(built);
  return { robot, ring, lights, swig: createSwig({ ring, robot, lights, calm: () => false }) };
}

/**
 * Play the swig of `d` to its end in uneven frames, as the ring draws it (the character after the swig, every frame).
 * Returns the most the drawn robot tipped (radians), the brightest its lights got and how bright they are after it (shares
 * of their own).
 */
function playSwig(d) {
  const { robot, swig, lights } = d, frames = [1 / 60, 1 / 30, 1 / 45, 1 / 120];
  const home = d.robot.built.lights[0]?.material.emissiveIntensity ?? 1;
  let tipped = 0, bright = 1, n = 0;
  swig.start(EYE);
  for (let t = 0; swig.playing && t < 5; n++) {
    const dt = frames[n % 4];
    t += dt;
    swig.update(dt);
    robot.character.update(dt, false, false, EYE);
    tipped = Math.max(tipped, robot.built.group.quaternion.angleTo(new Group().quaternion));
    bright = Math.max(bright, (robot.built.lights[0]?.material.emissiveIntensity ?? home) / home);
  }
  for (let t = 0; t < SWIG.fade + 0.3; t += 1 / 60) { swig.update(1 / 60); robot.character.update(1 / 60, false, false, EYE); }
  assert.ok(lights && !swig.playing, 'the swig ends by itself');
  return { tipped, bright, after: (robot.built.lights[0]?.material.emissiveIntensity ?? home) / home };
}

test('every personality drinks its own way in at most three seconds: the can comes, pours around every swallow, then goes', () => {
  for (const key of PERSONALITY_KEYS) {
    const move = MOVES[PERSONALITIES[key].swig];
    assert.ok(SWIG.come + move.len <= 3, `${key}: ${SWIG.come + move.len} s`);
    assert.ok(move.pour[0] >= SWIG.tip && move.pour[0] < move.pour[1], `${key}: it pours once the can is there`);
    assert.ok(move.glugs.length >= 2 && move.glugs.every(g => g >= move.pour[0] && g <= move.pour[1]), `${key}: every glug while it pours`);
    const d = dresser(buildRobot(robotByName('starter').data, () => {}), key);
    const { tipped, bright, after } = playSwig(d);
    assert.ok(d.ring.seen.drips >= (move.pour[1] - move.pour[0]) / SWIG.drops - 1, `${key}: a stream of gold drops while it pours (${d.ring.seen.drips})`);
    assert.equal(d.ring.seen.steam, key === 'cheerful' ? 1 : 0, `${key}: only Kátur burps steam`);
    assert.ok(d.ring.seen.pour > 0.99 && d.ring.seen.gone === 1, `${key}: the can tips all the way to pour, then goes (${d.ring.seen.pour})`);
    assert.ok(tipped > 0.2, `${key}: it tips its head back (${tipped.toFixed(2)} rad)`);
    assert.ok(bright > 1.8, `${key}: its lights glow gold and bright (${bright.toFixed(2)} × their own)`);
    assert.ok(Math.abs(d.robot.built.group.quaternion.w) > 0.9999 && Math.abs(after - 1) < 1e-6, `${key}: afterwards it stands as it was, its lights its own`);
  }
});

test('the same fight with and without the swig: the same result, the same rounds, the same steps', async () => {
  const mine = robotByName('starter'), foe = robotByName('kubbur'), seed = 3;
  /** A whole fight; between its rounds (and before the first) `rest()` runs. Returns it as text, and its steps per round. */
  async function fight(builts, rest) {
    const f = await createFight({ physics, builts, styles: [mine.style, foe.style], seed });
    const steps = [];
    rest();
    while (!f.over) {
      while (!f.bout.result) f.step();
      steps.push(f.bout.tick);
      if (!f.over) { await f.next(); rest(); }
    }
    const text = JSON.stringify({ result: f.result, rounds: f.rounds, steps, poses: f.bout.bots.map(b => [{ ...b.main.translation() }, { ...b.main.rotation() }]) });
    f.dispose();
    return { text, steps };
  }
  const plain = await fight([buildRobot(mine.data, () => {}), buildRobot(foe.data, () => {})], () => {});
  const builts = [buildRobot(mine.data, () => {}), buildRobot(foe.data, () => {})];
  let swigs = 0, drips = 0;
  const shown = await fight(builts, () => {
    for (const key of PERSONALITY_KEYS) {                // (every personality's swig, on the very drawing the bout syncs)
      const d = dresser(builts[0], key);
      playSwig(d);
      swigs++;
      drips += d.ring.seen.drips;
    }
  });
  assert.ok(plain.steps.length >= 2 && swigs === 4 * plain.steps.length && drips > 0, `the swigs played (${swigs} in ${plain.steps.length} rounds)`);
  assert.equal(shown.text, plain.text, 'the same result, rounds, logs, steps and places');
});

test('the can pours onto the head – onto a wheel on the head – and weird robots all get their swig', () => {
  const eyes = new Vector3(), up = new Vector3(0, 1.5, 0);
  /** Where the can's spout is first asked to be for built robot `b`. */
  const spoutOf = b => {
    const d = dresser(b, 'cheerful');
    d.swig.start(EYE);
    d.swig.stop();
    return d.ring.seen.oil[0];
  };
  const starter = buildRobot(robotByName('starter').data, () => {});
  const at = spoutOf(starter);
  starter.group.getObjectByName('eyes').getWorldPosition(eyes);
  assert.ok(Math.abs(at.x - eyes.x) < 1e-6 && Math.abs(at.z - eyes.z) < 1e-6 && at.y > eyes.y + up.y + 0.3,
    `the starter robot: on the top of its head over its eyes (${(at.y - eyes.y).toFixed(2)} over them; its arm is beside its head)`);
  const face = new Vector3();
  dresser(starter, 'cheerful').swig.face(face);
  assert.ok(face.distanceTo(eyes) < 1e-6, 'the camera looks at its face: the eyes, below the spout');
  const wheely = buildRobot(BUILDS.wheelHead(), () => {});
  const onWheel = spoutOf(wheely);
  let wheel = null;
  wheely.group.traverse(o => { if (o.userData.n === 7) wheel = new Box3().setFromObject(o); });
  assert.ok(wheel.containsPoint(onWheel.clone().setY(wheel.max.y)) && Math.abs(onWheel.y - (wheel.max.y + up.y)) < 0.02,
    `a wheel on its head: poured onto the wheel (${onWheel.y.toFixed(2)}, the wheel's top ${wheel.max.y.toFixed(2)})`);
  for (let i = 0; i < 16; i++) {
    const b = buildRobot(randomRobot(`swig:${i}`).data, () => {});
    for (const key of PERSONALITY_KEYS) {
      const d = dresser(b, key);
      playSwig(d);
      assert.ok(d.ring.seen.oil.length > 10 && d.ring.seen.oil.every(q => Number.isFinite(q.x + q.y + q.z)), `fuzz swig:${i} ${key}: the can goes somewhere real`);
    }
  }
});
