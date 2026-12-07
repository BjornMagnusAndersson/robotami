/* Unit tests for robot share codes (src/core/share.js): a robot goes in and comes out the same, damaged and foreign
   codes are refused with a reason, a code with parts this game doesn't know still brings the robot (the build drops
   those parts later), and the starter robot's code stays short. Node has the same CompressionStream as the browser. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../src/parts/index.js';
import { encodeRobot, decodeRobot, pack, unpack } from '../../src/core/share.js';
import { starterRobot } from '../../src/parts/starter.js';
import { derived } from '../../src/parts/personality.js';
import { buildRobot } from '../../src/parts/build.js';

/** The starter robot as a code gives it back: everything but the id (the garage gives one). */
const asShared = robot => { const { id, ...rest } = robot; return { ...rest, lastN: rest.parts.at(-1).n }; };

test('a robot comes out of its code exactly as it went in (without its id)', async () => {
  const robot = { ...starterRobot(), name: 'Bolta-Bjartur' };
  robot.parts[1].paint.glow = 'gold';
  const code = await encodeRobot(robot);
  assert.match(code, /^R1\.[A-Za-z0-9_-]+$/, 'letters, digits, - and _ only');
  assert.deepEqual(await decodeRobot(code), asShared(robot));
});

test('Icelandic letters and odd characters in a name survive', async () => {
  const robot = { ...starterRobot(), name: 'Þrumu-Ýr | Æði; 5>3' };
  assert.equal((await decodeRobot(await encodeRobot(robot))).name, robot.name);
});

test('the starter robot\'s code is short', async () => {
  const code = await encodeRobot(starterRobot());
  assert.ok(code.length <= 200, `${code.length} characters: ${code}`);
});

test('a pasted code is found in the text around it, line breaks and all', async () => {
  const code = await encodeRobot(starterRobot());
  const text = `Hér er vélmennið mitt:\n ${code.slice(0, 40)}\n${code.slice(40)}  `;
  assert.deepEqual(await decodeRobot(text), asShared(starterRobot()));
});

test('parts get new numbers in a code, and parents and wires follow them', async () => {
  const robot = starterRobot();
  robot.parts = robot.parts.map(p => ({ ...p, n: p.n * 10, ...(p.on ? { on: [p.on[0] * 10, p.on[1]] } : {}) }));
  robot.wires = robot.wires.map(w => ({ from: w.from * 10, to: w.to * 10 }));
  assert.deepEqual(await decodeRobot(await encodeRobot(robot)), asShared(starterRobot()));
});

test('damaged codes are refused with a reason', async () => {
  const code = await encodeRobot(starterRobot());
  await assert.rejects(decodeRobot(''), /no code/);
  await assert.rejects(decodeRobot('hello there'), /no code/);
  await assert.rejects(decodeRobot(code.slice(0, 60)));                                   // cut off
  await assert.rejects(decodeRobot(code.slice(0, 20) + 'xyz' + code.slice(23)));         // letters changed
  await assert.rejects(decodeRobot('R1.!!!!'), /no code/);
  await assert.rejects(decodeRobot(code.replace(/^R1/, 'R7')), /code version 7/, 'a code from a newer format');
});

test('a code from a newer game with parts this game doesn\'t know still brings the robot', async () => {
  const robot = starterRobot();
  robot.parts.push({ n: 7, part: 'rocket-boots', on: [1, 'top-front-left'], turn: 0, paint: { main: 'unobtainium', metal: 'steel', stripe: null } });
  const back = await decodeRobot(await encodeRobot(robot));
  assert.equal(back.parts.length, 7);
  assert.equal(back.parts[6].part, 'rocket-boots', 'the unknown part stays in the data');
  const codes = [];
  const built = buildRobot(back, code => codes.push(code));
  assert.equal(built.robot.parts.length, 6, 'the build drops it');
  assert.ok(codes.includes('RA-S06'), 'and logs RA-S06');
});

test('unpack leaves out what makes no sense', () => {
  assert.throws(() => unpack('||'), /no parts/);
  const robot = unpack('chassis-car3;BAD ID,1,top;brain,1,top,9,ruby,<script>;claw,x,end|3>1,0>2,2>2|Kalli');
  assert.equal(robot.name, 'Kalli');
  assert.deepEqual(robot.parts.map(p => p.part), ['chassis-car3', 'brain']);
  assert.deepEqual(robot.parts[1], { n: 3, part: 'brain', on: [1, 'top'], turn: 0, paint: { main: 'ruby', stripe: null } });
  assert.deepEqual(robot.wires, [{ from: 3, to: 1 }, { from: 2, to: 2 }]);
  assert.equal(pack({ parts: [null, { n: 1, part: 'chassis-car3' }] }), `chassis-car3,,,,,,,,,${derived('')}||`, 'the root line ends in its personality');
});
