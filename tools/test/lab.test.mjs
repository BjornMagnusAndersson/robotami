/* Unit tests for the lab (D-106): his program as data (src/logic/program.js) – the edits his fingers make, how long a
   row its brain runs, what a save may hold, the plan of where a program goes and the verdict after a run – and real
   runs in headless physics on the lab's grid (src/scenes/lab.js LAYOUT): a row of blocks takes the robot to the squares
   the plan says, also a robot that drifts, and a robot whose wheels skid in a turn is caught sliding off its square. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { starterRig } from './rig.mjs';
import { BUILDS } from '../builds.mjs';
import { starterRobot } from '../../src/parts/starter.js';
import { LAYOUT, onGrid } from '../../src/scenes/lab.js';
import { standOn } from '../../src/sim/robot.js';
import { SQUARE } from '../../src/logic/run.js';
import {
  PALETTE, SAY, MEMORY, MOST_SQUARES, memoryOf, EMOJI, kindOf, cleanProgram, insert, move, remove, change, plan, squareOf, verdict,
} from '../../src/logic/program.js';
import { freshState, upgrade } from '../../src/core/save.js';
import { T } from '../../src/text/is.js';

const forward = squares => ({ b: 'forward', squares }), left = { b: 'turn', dir: 'left', amount: 'quarter' };
const right = { b: 'turn', dir: 'right', amount: 'quarter' }, say = line => ({ b: 'say', line });
const START = { x: 0, z: (LAYOUT.grid - 1) * SQUARE, heading: Math.PI };     // the start square, looking away from the camera

/** His robot (or `data`) standing on the lab's start square with the middle of its wheels, settled. */
async function onStart(options = {}) {
  const s = await starterRig({ statics: LAYOUT.statics, pos: LAYOUT.spawn.pos, yaw: LAYOUT.spawn.yaw, lines: SAY, ...options });
  standOn(s.bot, s.built, LAYOUT.spawn, LAYOUT.statics);
  s.still(0.5);
  return s;
}

/** Where a run starts and ends, as the lab sees it: its pose for the plan, and the square it stopped on. */
function runOnGrid(s, blocks) {
  const p = s.pose(), from = { x: p.x, z: p.z, heading: p.heading * Math.PI / 180 };
  s.run(blocks);
  const end = s.pose(), path = plan(blocks, from), want = path.at(-1);
  return { end, path, want, square: squareOf(end.x, end.z), off: Math.hypot(end.x - want.x, end.z - want.z) };
}

test('the box of blocks: four blocks, each makes a block the runner knows, with words and pictures', () => {
  assert.deepEqual(PALETTE.map(k => k.key), ['forward', 'left', 'right', 'say']);
  for (const { key, make } of PALETTE) {
    assert.equal(kindOf(make()), key);
    assert.ok(T.lab.blocks[key], `words for ${key}`);
  }
  for (const line of SAY) assert.ok(T.lab.say[line] && EMOJI[line], `words and a picture for ${line}`);
});

test("his fingers' edits: add at a place, move, bin, change – a new list each time, never past the brain's memory", () => {
  let row = [];
  row = insert(row, 0, forward(1));
  row = insert(row, 99, right);                         // past the end: last
  row = insert(row, 1, say('wow'));
  assert.deepEqual(row.map(kindOf), ['forward', 'say', 'right']);
  const before = row;
  row = move(row, 0, 2);
  assert.deepEqual(row.map(kindOf), ['say', 'right', 'forward']);
  assert.deepEqual(before.map(kindOf), ['forward', 'say', 'right'], 'the old list is untouched');
  row = change(row, 2, { squares: 4 });
  assert.equal(row[2].squares, 4);
  assert.equal(change(row, 2, { squares: 99 })[2].squares, MOST_SQUARES, 'a number is kept to 1 … 5');
  assert.equal(change(row, 0, { line: 'nonsense' })[0].line, SAY[0]);
  row = remove(row, 0);
  assert.deepEqual(row.map(kindOf), ['right', 'forward']);
  let full = [];
  for (let i = 0; i < 15; i++) full = insert(full, i, forward(1), 12);
  assert.equal(full.length, 12, 'a full row takes no more');
  assert.equal(insert(full, 3, right, 12), full, 'the same list: nothing changed');
  assert.equal(move(full, 0, 11).length, 12, 'blocks move in a full row');
});

test("the row's length goes with the brain: Heili 12, Ofurheili 20, no brain 12; any length the table gives works", () => {
  const starter = starterRobot();
  assert.equal(memoryOf(starter), 12);
  const big = { ...starter, parts: starter.parts.map(p => (p.part === 'brain' ? { ...p, part: 'brain-super' } : p)) };
  assert.equal(memoryOf(big), 20);
  assert.equal(memoryOf({ parts: starter.parts.filter(p => p.part !== 'brain') }), 12, "no brain: Heili's");
  assert.equal(memoryOf(null), 12);
  const was = { ...MEMORY.brains }, top = MEMORY.top;
  try {                                                  // a bigger brain later is one line in the table: 80 blocks work
    MEMORY.brains.brain = 80;
    assert.equal(memoryOf(starter), top, "never past today's top value");
    MEMORY.top = 80;
    assert.equal(memoryOf(starter), 80);
    let row = [];
    for (let i = 0; i < 90; i++) row = insert(row, i, forward(1), memoryOf(starter));
    assert.equal(row.length, 80);
  } finally { Object.assign(MEMORY.brains, was); MEMORY.top = top; }
});

test("a saved row longer than the brain's memory is kept whole (nothing he made is lost)", () => {
  const long = Array.from({ length: 20 }, (_, i) => forward(1 + (i % 5)));
  assert.equal(cleanProgram(long).length, 20);
  const saved = upgrade({ ...freshState(), lab: { programs: { r001: long } } });
  assert.deepEqual(saved.lab.programs.r001, long);
  assert.equal(cleanProgram(Array.from({ length: 80 }, () => right)).length, 80, 'any length');
});

test('a saved program is read carefully: unknown or damaged blocks go, numbers are mended; a save keeps it per robot', () => {
  assert.deepEqual(cleanProgram('nope'), []);
  assert.deepEqual(cleanProgram([forward(2.6), { b: 'moonwalk' }, null, { b: 'turn', dir: 'left', amount: 'half' }, say(42), forward(-3)]),
    [forward(3), left, say(SAY[0]), forward(1)]);
  assert.deepEqual(freshState().lab, { programs: {} });
  const saved = upgrade({ ...freshState(), lab: { programs: { r001: [forward(2), right, { b: 'zap' }], 'bad id!': [forward(1)], r002: 'x' } } });
  assert.deepEqual(saved.lab.programs, { r001: [forward(2), right], r002: [] });
  assert.deepEqual(upgrade({ robots: [] }).lab, { programs: {} }, 'a save from before the lab');
});

test('the plan: squares forward the way it faces, quarter turns left and right; say waits where it is', () => {
  const path = plan([forward(2), right, forward(1), say('hi'), left, forward(3)], START);
  assert.deepEqual(path.map(p => squareOf(p.x, p.z)), [
    { c: 0, r: 3 }, { c: 0, r: 1 }, { c: 0, r: 1 }, { c: 1, r: 1 }, { c: 1, r: 1 }, { c: 1, r: -2 }]);
  assert.ok(Math.abs(path.at(-1).heading - START.heading) < 1e-9, 'a right and a left turn: facing the same way again');
});

test('the verdict after a run: on his flag, he guessed right but it slid, a square off, further; without a flag', () => {
  const path = plan([forward(2)], START);                // ends on (0, 1)
  assert.equal(verdict({ c: 0, r: 1 }, path, { c: 0, r: 1 }, onGrid), 'right');
  assert.equal(verdict({ c: 1, r: 1 }, path, { c: 0, r: 1 }, onGrid), 'slid');
  assert.equal(verdict({ c: 0, r: 1 }, path, { c: 1, r: 0 }, onGrid), 'near');
  assert.equal(verdict({ c: 0, r: 1 }, path, { c: 3, r: -2 }, onGrid), 'miss');
  assert.equal(verdict({ c: 0, r: 1 }, path, null, onGrid), 'ok');
  assert.equal(verdict({ c: 1, r: 1 }, path, null, onGrid), 'drift');
  assert.equal(verdict({ c: 0, r: -4 }, plan([forward(9)], START), null, onGrid), 'wall');
});

test('a row of blocks takes his robot to the squares the plan says, and the say block speaks on the way', async () => {
  const s = await onStart(), start = s.pose();
  console.log(`  start at (${start.x.toFixed(2)}, ${start.z.toFixed(2)}) – the start square's middle is (0, ${START.z})`);
  assert.ok(Math.hypot(start.x - START.x, start.z - START.z) < 0.1, 'it stands on the start square with the middle of its wheels');
  for (const blocks of [[forward(2), right, forward(1), say('wow')], [left, forward(3), left, forward(2), say('yay')], [right, right, forward(1)]]) {
    const r = runOnGrid(s, blocks);
    console.log(`  ${blocks.map(kindOf).join(' ')} → square (${r.square.c}, ${r.square.r}), ${r.off.toFixed(3)} from the plan's end`);
    assert.deepEqual(r.square, squareOf(r.want.x, r.want.z), 'on the planned square');
    assert.ok(r.off < 0.3, 'near its middle');
    assert.equal(verdict(r.square, r.path, null, onGrid), 'ok');
  }
  assert.deepEqual(s.said.map(l => l.line), ['wow', 'yay']);
  assert.deepEqual(s.reports, []);
  s.w.dispose();
});

test('a robot that drifts (one motor weaker) is steered back by the runner and still lands on the planned square', async () => {
  for (const pull of [0.15, -0.25]) {
    const s = await onStart({ pull });
    const r = runOnGrid(s, [forward(3), right, forward(2), left, forward(1)]);
    console.log(`  pulling ${pull > 0 ? 'left' : 'right'} ${Math.abs(pull)}: square (${r.square.c}, ${r.square.r}), ${r.off.toFixed(3)} from the plan's end`);
    assert.deepEqual(r.square, squareOf(r.want.x, r.want.z));
    s.w.dispose();
  }
});

test('a car on four driven wheels skids in its turns: it stops off its square, and the lab tells (slid / drift)', async () => {
  const s = await onStart({ data: BUILDS.boxCar() });
  const r = runOnGrid(s, [forward(3), right, forward(2), left, forward(1)]);
  console.log(`  box car: square (${r.square.c}, ${r.square.r}), the plan's (${squareOf(r.want.x, r.want.z).c}, ${squareOf(r.want.x, r.want.z).r}), ${r.off.toFixed(2)} off`);
  assert.ok(r.off > 0.6, 'it slid well off the plan');
  const planned = squareOf(r.want.x, r.want.z);
  assert.notDeepEqual(r.square, planned, 'on another square than the plan’s');
  assert.equal(verdict(r.square, r.path, null, onGrid), 'drift');
  assert.equal(verdict(r.square, r.path, planned, onGrid), 'slid', 'his guess on the planned square counts as right');
  s.w.dispose();
});

test('a program that leads off the grid stops at the rim (the lab says it hit the wall)', async () => {
  const s = await onStart();
  const r = runOnGrid(s, [forward(5), forward(5)]);
  console.log(`  stopped at z ${r.end.z.toFixed(2)} (the rim is at ${-LAYOUT.edge})`);
  assert.ok(r.end.z > -LAYOUT.edge && onGrid(r.square), 'it stays on the grid');
  assert.equal(verdict(r.square, r.path, null, onGrid), 'wall');
  assert.ok(!r.end.wild && r.end.up > 0.9, 'standing, not thrown about');
  s.w.dispose();
});
