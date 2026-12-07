/* Unit tests for robot personalities (D-149: src/parts/personality.js, src/gfx/character.js): a robot that never got
   one has one from its id – the same every time, spread over the four; a picked one is saved, travels in share codes and
   survives a save's round trip; an old save, an old share code and a key this game doesn't know all land on the one the
   id gives; a robot that gets a new id keeps the one it showed; the data is all there (every move, every voice, a
   lean that is flavour, never a stat; victory dances that run); and the idle moves are a picture only – a robot
   bouncing, spinning and dozing all through a drive ends exactly where it would have without them. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../src/parts/index.js';
import { Group, Vector3 } from 'three/webgpu';
import { PERSONALITIES, PERSONALITY_KEYS, characterOf, derived, isPersonality, withId } from '../../src/parts/personality.js';
import { MOVES, createCharacter } from '../../src/gfx/character.js';
import { SOUNDS } from '../../src/core/sound.js';
import { freshState, upgrade } from '../../src/core/save.js';
import { encodeRobot, decodeRobot, pack } from '../../src/core/share.js';
import { freshId, copyRobot, owned, unnamedYet } from '../../src/workshop/garage.js';
import { keepRobot } from '../../src/workshop/repaint.js';
import { cleanRobot } from '../../src/parts/robot.js';
import { starterRobot } from '../../src/parts/starter.js';
import { buildRobot } from '../../src/parts/build.js';
import { createWorld, STEP } from '../../src/sim/world.js';
import { addRobot } from '../../src/sim/robot.js';
import { T } from '../../src/text/is.js';
import { starterRig } from './rig.mjs';

/** A robot as an older game saved it: no personality key. */
const oldRobot = id => { const { personality, ...rest } = { ...starterRobot(), id }; return rest; };

test('a robot he never gave a personality gets one from its id: the same every time, spread over the four', () => {
  const ids = Array.from({ length: 400 }, freshId);
  for (const id of ids.slice(0, 20)) assert.equal(derived(id), derived(id));
  const counts = Object.fromEntries(PERSONALITY_KEYS.map(k => [k, 0]));
  for (const id of ids) counts[derived(id)]++;
  for (const k of PERSONALITY_KEYS) assert.ok(counts[k] >= 60, `${k}: ${counts[k]} of 400 (${JSON.stringify(counts)})`);
  assert.equal(characterOf(oldRobot('r1')), derived('r1'));
  assert.ok(isPersonality(derived('')), 'even a robot without an id has one');
});

test('a picked personality wins; a key this game doesn\'t know falls back to the one the id gives', () => {
  assert.equal(characterOf({ ...oldRobot('r1'), personality: 'showoff' }), 'showoff');
  assert.equal(characterOf({ ...oldRobot('r1'), personality: 'grumpy' }), derived('r1'), 'a newer game\'s key');
  assert.equal(characterOf({ ...oldRobot('r1'), personality: 7 }), derived('r1'));
  assert.equal(cleanRobot({ ...oldRobot('r1'), personality: 'grumpy' }, () => {}).personality, undefined, 'the build leaves it off');
  assert.equal(cleanRobot({ ...oldRobot('r1'), personality: 'sleepy' }, () => {}).personality, 'sleepy');
  assert.equal(starterRobot().personality, 'cheerful', 'the first robot he meets is Kátur');
});

test('a picked personality is saved, and an old save loads with the ones the ids give', () => {
  const state = freshState();
  state.robots = [{ ...oldRobot('r1'), personality: 'shy' }, oldRobot('r2'), { ...oldRobot('r3'), personality: 'grumpy' }];
  const back = upgrade(JSON.parse(JSON.stringify(state)));
  assert.deepEqual(back.robots.map(characterOf), ['shy', derived('r2'), derived('r3')]);
  assert.equal(back.robots[2].personality, 'grumpy', 'the save keeps what it doesn\'t know (a newer game may)');
});

test('a robot that gets a new id keeps the character it showed: its first save, owned(), a copy', () => {
  const robots = [];
  keepRobot(robots, oldRobot('starter'), () => 'r9');
  assert.equal(robots[0].id, 'r9');
  assert.equal(robots[0].personality, derived('starter'));
  assert.equal(owned([], starterRobot(), 'r8')[0].personality, 'cheerful');
  const shy = { ...oldRobot('r1'), personality: 'shy' }, plain = oldRobot('r2');
  assert.equal(copyRobot(shy, [shy], 'r3', 'Vélmenni').personality, 'shy');
  assert.equal(copyRobot(plain, [plain], 'r4', 'Vélmenni').personality, derived('r2'));
  assert.deepEqual(withId(shy, 'r5'), { ...shy, id: 'r5' });
});

test('the faces come the first time a robot gets a name of his own', () => {
  const unnamed = T.garage.unnamed;
  for (const name of ['', undefined, unnamed, `${unnamed} 2`, `${unnamed} 12`]) assert.ok(unnamedYet(name, unnamed), String(name));
  for (const name of ['Bolta-Bjartur', `${unnamed}x`, `${unnamed} 2b`, 'Kalli']) assert.ok(!unnamedYet(name, unnamed), name);
});

test('a share code carries the personality; an old code (none) still loads and gets the one its new id gives', async () => {
  const showoff = { ...oldRobot('r1'), personality: 'showoff' };
  assert.equal((await decodeRobot(await encodeRobot(showoff))).personality, 'showoff');
  const plain = oldRobot('r2');
  assert.equal((await decodeRobot(await encodeRobot(plain))).personality, derived('r2'), 'the one it showed goes with it');
  // a code made by the game before personalities: nine fields on the root's line (empty ones at the end left off)
  const [root, ...others] = pack(plain).split(';');
  const before = [root.split(',').slice(0, 9).join(',').replace(/,+$/, ''), ...others].join(';');
  const old = await decodeRobot(await codeOf(before));
  assert.equal(old.personality, undefined);
  assert.equal(characterOf({ ...old, id: 'rnew' }), derived('rnew'));
  assert.deepEqual(old.parts, (await decodeRobot(await encodeRobot(plain))).parts, 'and the robot itself is whole');
});

/** A share code of text written by hand (the code format: R1. + the text deflated, in base64url). */
async function codeOf(text) {
  const stream = new Blob([new TextEncoder().encode(text)]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  return `R1.${Buffer.from(bytes).toString('base64url')}`;
}

test('every personality is whole: a name and title, a voice, a face, moves that exist, a small lean', () => {
  assert.deepEqual(Object.keys(PERSONALITIES), [...PERSONALITY_KEYS]);
  for (const [key, p] of Object.entries(PERSONALITIES)) {
    assert.ok(T.personalities.names[key] && T.personalities.titles[p.title], `${key}: its text`);
    assert.ok(SOUNDS[p.voice.sound] && p.voice.pitch > 100, `${key}: its voice`);
    for (const move of [p.idle.move, p.answer, p.bow.move, p.entrance, p.taunt, p.swig]) assert.ok(MOVES[move], `${key}: move ${move}`);
    assert.ok(p.eyes.lid > 0 && p.eyes.lid <= 1 && p.eyes.smile >= 0 && p.eyes.smile <= 1, `${key}: its face`);
    assert.ok(p.idle.wait > 0 && (p.idle.every > 0 || MOVES[p.idle.move].len === Infinity), `${key}: when it idles`);
    for (const [tactic, w] of Object.entries(p.lean.like)) assert.ok(w >= 0.85 && w <= 1.2, `${key}: ${tactic} ${w} is flavour, never a stat`);
    assert.ok(p.lean.showy >= 0 && p.lean.showy <= 1 && p.bow.nod > 0 && p.bow.nod <= 1.5);
  }
  assert.equal(new Set(PERSONALITY_KEYS.map(k => PERSONALITIES[k].voice.sound)).size, 4, 'four voices');
  assert.equal(new Set(PERSONALITY_KEYS.map(k => PERSONALITIES[k].idle.move)).size, 4, 'four idle moves');
  for (const [name, move] of Object.entries(MOVES)) assert.ok(move.len > 0 && (move.say === undefined || move.say < move.len), name);
});

test('each victory dance runs on the starter robot, every block understood, and it stays upright', async () => {
  for (const [key, p] of Object.entries(PERSONALITIES)) {
    const rig = await starterRig();
    rig.run(p.victory, 32);
    assert.deepEqual(rig.reports, [], `${key}: ${rig.reports}`);
    assert.ok(rig.pose().up > 0.9 && !rig.pose().wild, `${key}: upright`);
    assert.ok(rig.beeps.length >= 2, `${key}: it sings`);
  }
});

test('every move\'s pose stays small and comes back to rest at its end', () => {
  const pose = () => ({ lift: 0, yaw: 0, pitch: 0, roll: 0, squash: 1, lid: 1, smile: 0, lookX: 0, lookY: 0, looking: 0, wink: 0 });
  for (const [name, move] of Object.entries(MOVES)) {
    const len = Math.min(move.len, 12);
    for (let t = 0; t < len; t += 1 / 60) {
      const o = pose();
      move.pose(t, o, 1);
      for (const [f, v] of Object.entries(o)) assert.ok(Number.isFinite(v), `${name} ${f} at ${t}`);
      assert.ok(o.lift >= -0.01 && o.lift <= 1 && Math.abs(o.pitch) <= 0.5 && Math.abs(o.roll) <= 0.2 && o.squash > 0.8 && o.squash < 1.2, `${name} at ${t.toFixed(2)}: ${JSON.stringify(o)}`);
    }
    if (move.len === Infinity) continue;
    const end = pose();
    move.pose(move.len - 1e-3, end, 1);
    const yaw = Math.abs(Math.atan2(Math.sin(end.yaw), Math.cos(end.yaw)));
    assert.ok(Math.abs(end.lift) < 0.02 && yaw < 0.02 && Math.abs(end.pitch) < 0.02 && Math.abs(end.squash - 1) < 0.02, `${name} ends at rest: ${JSON.stringify(end)}`);
  }
});

test('idle moves are a picture only: the physics ends exactly where it would without them', async () => {
  /** The robot's physics state after a drive (every body's place, turn and speed), as plain numbers. */
  const run = async acting => {
    const w = await createWorld();
    w.addFloor(400, 400);
    const built = buildRobot(starterRobot(), () => {});
    new Group().add(built.group);
    const bot = addRobot(w, built, { pos: [0, 0.05, 0], yaw: 0 });
    const characters = acting ? PERSONALITY_KEYS.map(k => createCharacter(built, k, { free: true })) : [];
    const eye = new Vector3(5, 8, 20), seen = new Set();
    for (let i = 0; i < 6 / STEP; i++) {
      const t = i * STEP;
      bot.drive(t < 1.5 ? 1 : 0, t > 1 && t < 2 ? 0.6 : 0, false);
      w.step();
      bot.remember();
      bot.sync(1);
      characters.forEach((c, k) => {
        if (i % 90 === 45 + k) c.set(PERSONALITY_KEYS[(Math.floor(i / 90) + k) % 4]);   // an answer now and then
        c.update(STEP, true, false, eye);
        if (c.moving) seen.add(c.moving);
      });
    }
    const pieces = built.bodies.map(b => b.node.position.toArray().map(v => +v.toFixed(9)));
    return { pieces, seen, main: { ...bot.main.translation() }, turn: { ...bot.main.rotation() }, speed: { ...bot.main.linvel() } };
  };
  const plain = await run(false), acting = await run(true);
  assert.ok(acting.seen.size >= 4, `the moves played: ${[...acting.seen]}`);
  assert.deepEqual(acting.main, plain.main);
  assert.deepEqual(acting.turn, plain.turn);
  assert.deepEqual(acting.speed, plain.speed);
  assert.deepEqual(acting.pieces, plain.pieces, 'and the drawn pieces stand where the physics puts them (only their group moves)');
});
