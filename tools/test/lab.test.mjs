/* Unit tests for the lab (D-106): his program as data (src/logic/program.js) – the edits his fingers make, how long a
   row its brain runs, what a save may hold, the plan of where a program goes and the verdict after a run, his shelf of
   programs (Forritin mín: save, load, copy, bin, restore, 12 at most, nothing lost) and the move of old saves' rows onto
   it – and real runs in headless physics on the lab's grid (src/scenes/lab.js LAYOUT): a row of blocks takes the robot
   to the squares the plan says, also a robot that drifts, and a robot whose wheels skid in a turn is caught sliding
   off its square; a program from the shelf runs on other robots too; the wait block (Bíða) stands still its seconds,
   counted in physics steps. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { starterRig } from './rig.mjs';
import { BUILDS } from '../builds.mjs';
import { starterRobot } from '../../src/parts/starter.js';
import { LAYOUT, onGrid } from '../../src/scenes/lab.js';
import { standOn } from '../../src/sim/robot.js';
import { SQUARE } from '../../src/logic/run.js';
import {
  PALETTE, SAY, MEMORY, MOST_SQUARES, MOST_SECONDS, MAX_PROGRAMS, memoryOf, EMOJI, kindOf, secondsOf, waitBlock, cleanProgram, insert, move,
  remove, change, plan, squareOf, verdict, freshLab, cardOf, saveCard, copyCard, throwCard, restoreCard, setAside, takeBack,
} from '../../src/logic/program.js';
import { BIN_SIZE } from '../../src/core/save.js';
import { sampleShelf, SAMPLE_PROGRAMS } from '../builds.mjs';
import { freshState, upgrade } from '../../src/core/save.js';
import { T } from '../../src/text/is.js';

const forward = squares => ({ b: 'forward', squares }), left = { b: 'turn', dir: 'left', amount: 'quarter' };
const right = { b: 'turn', dir: 'right', amount: 'quarter' }, say = line => ({ b: 'say', line }), wait = waitBlock;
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

test('the box of blocks: five blocks, each makes a block the runner knows, with words and pictures', () => {
  assert.deepEqual(PALETTE.map(k => k.key), ['forward', 'left', 'right', 'say', 'wait']);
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
  assert.deepEqual(freshState().lab, { programs: {}, shelf: [], bin: [] });
  const saved = upgrade({ ...freshState(), lab: { programs: { r001: [forward(2), right, { b: 'zap' }], 'bad id!': [forward(1)], r002: 'x' } } });
  assert.deepEqual(saved.lab.programs, { r001: [forward(2), right], r002: [] });
  assert.deepEqual(upgrade({ robots: [] }).lab, { programs: {}, shelf: [], bin: [] }, 'a save from before the lab');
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

test('the wait block (Bíða): 1 … 5 whole seconds, kept as the runner\'s wait in half-second beats; it never moves the plan', () => {
  assert.deepEqual(wait(1), { b: 'wait', beats: 2 }, 'a new wait block: 1 second');
  assert.equal(secondsOf(wait(4)), 4);
  let row = insert([], 0, wait(1), 12);
  row = change(row, 0, wait(3));
  assert.deepEqual(row, [wait(3)]);
  assert.deepEqual(change(row, 0, wait(9)), [wait(MOST_SECONDS)], 'kept to 5 seconds');
  assert.deepEqual(cleanProgram([{ b: 'wait', beats: 3 }, { b: 'wait', beats: -4 }, { b: 'wait', beats: 'x' }, { b: 'wait', beats: 40 }]),
    [wait(2), wait(1), wait(1), wait(5)], 'a saved wait is mended to whole seconds 1 … 5');
  const path = plan([forward(1), wait(2), right, wait(1), forward(1)], START);
  assert.equal(path.length, 4, 'waits take no step on the plan');
  assert.deepEqual(squareOf(path.at(-1).x, path.at(-1).z), { c: 1, r: 2 }, 'forward, a right turn (to his right), forward');
});

test('Bíða in physics: the robot stands still for its seconds – 60 physics steps a second, as the runner counts', async () => {
  const s = await onStart();
  const before = s.pose(), steps = s.run([wait(2)]), after = s.pose();
  console.log(`  wait 2 s: ${steps} steps, moved ${Math.hypot(after.x - before.x, after.z - before.z).toFixed(4)}`);
  assert.ok(Math.abs(steps - 120) <= 2, `2 seconds = 120 steps (${steps})`);
  assert.ok(Math.hypot(after.x - before.x, after.z - before.z) < 0.02, 'it stood still');
  const plain = s.run([forward(1), forward(1)]), paused = s.run([right, right, forward(1), wait(1), forward(1)]) - s.run([right, right]);
  console.log(`  forward, forward: ${plain} steps; with a 1 s wait between: ${paused}`);
  assert.ok(Math.abs(paused - plain - 60) < 20, `a 1 s wait between two moves adds about 60 steps (${paused - plain})`);
  for (const n of [1, 3, 5]) assert.ok(Math.abs(s.run([wait(n)]) - 60 * n) <= 2, `${n} s = ${60 * n} steps`);
  assert.deepEqual(s.reports, []);
  s.w.dispose();
});

test('his shelf: Vista puts the row on a new card (once – a card holding it already is found), never past 12; nothing changes in place', () => {
  let shelf = freshLab().shelf;
  const a = [forward(2), right], b = [left, say('wow')];
  const first = saveCard(shelf, a);
  assert.deepEqual(first, { shelf: [{ blocks: a }], at: 0 });
  assert.notEqual(first.shelf[0].blocks, a, 'the card keeps its own copy of the row');
  shelf = first.shelf;
  assert.deepEqual(saveCard(shelf, [forward(2), right]), { shelf, at: 0 }, 'the same blocks again: that card, no second one');
  assert.deepEqual(saveCard(shelf, []), { why: 'empty' });
  shelf = saveCard(shelf, b).shelf;
  assert.equal(cardOf(shelf, b), 1);
  assert.equal(cardOf(shelf, [forward(3)]), -1);
  let full = [];
  for (let i = 1; full.length < MAX_PROGRAMS; i++) full = saveCard(full, [forward(1 + (i % 5)), ...Array(Math.floor(i / 5)).fill(right)]).shelf;
  assert.equal(MAX_PROGRAMS, 12);
  assert.deepEqual(saveCard(full, [left, left, left]), { why: 'full' });
  assert.deepEqual(saveCard(full, full[3].blocks), { shelf: full, at: 3 }, 'a full shelf still finds a card it has');
  assert.deepEqual(copyCard(full, 0), { why: 'full' });
  const copied = copyCard(shelf, 0);
  assert.deepEqual(copied.shelf.map(c => c.blocks), [a, a, b], 'a copy goes right after its card');
  assert.equal(copied.at, 1);
  assert.deepEqual(shelf.map(c => c.blocks), [a, b], 'the old shelf is untouched');
});

test('his shelf\'s bin: thrown cards and rows he left, newest first, the last 5; a tap fetches one back (not onto a full shelf)', () => {
  const programs = Array.from({ length: 7 }, (_, i) => [forward(1 + (i % 5)), ...(i >= 5 ? [left] : [])]);
  let shelf = programs.slice(0, 3).map(blocks => ({ blocks })), bin = [];
  ({ shelf, bin } = throwCard(shelf, bin, 1));
  assert.deepEqual(shelf.map(c => c.blocks), [programs[0], programs[2]]);
  assert.deepEqual(bin.map(c => c.blocks), [programs[1]]);
  for (const p of programs.slice(3)) bin = setAside(shelf, bin, p);
  assert.equal(bin.length, BIN_SIZE, 'the bin keeps the last 5');
  assert.deepEqual(bin[0].blocks, programs[6], 'newest first');
  assert.equal(setAside(shelf, bin, programs[0]), bin, 'a row a card holds is not put in the bin');
  assert.equal(setAside(shelf, bin, []), bin, 'nor an empty row');
  assert.equal(setAside(shelf, bin, programs[6]), bin, 'nor the bin\'s newest again');
  const back = restoreCard(shelf, bin, 2);
  assert.deepEqual(back.shelf.at(-1).blocks, bin[2].blocks, 'fetched back onto the end of the shelf');
  assert.equal(back.at, 2);
  assert.equal(back.bin.length, BIN_SIZE - 1);
  const full = sampleShelf(MAX_PROGRAMS).map((c, i) => ({ blocks: [...c.blocks, ...Array(i).fill(left)] }));
  assert.deepEqual(restoreCard(full, bin, 0), { why: 'full' }, 'a full shelf: it stays in the bin');
  const had = restoreCard([{ blocks: bin[0].blocks }], bin, 0);
  assert.deepEqual([had.shelf.length, had.at, had.bin.length], [1, 0, BIN_SIZE - 1], 'one the shelf holds already: no second card, it leaves the bin');
  assert.deepEqual(takeBack(bin, programs[5]).map(c => c.blocks), bin.filter(c => c.blocks !== bin[1].blocks).map(c => c.blocks), 'undo takes a swept row back out');
  assert.equal(takeBack(bin, [right, right, right]), bin);
});

test('nothing he made is lost: loading cards, sweeping and fetching back – every row he built is on a card, in the bin or in the row', () => {
  let shelf = [], bin = [], row = [];
  const kept = [];
  /** He lays blocks: his row is now `blocks`. */
  const build = blocks => { row = blocks; kept.push(blocks); };
  /** A card is loaded: the row he leaves goes to the bin unless a card holds it (as src/ui/shelf.js does). */
  const load = i => { bin = setAside(shelf, bin, row); row = [...shelf[i].blocks]; };
  build([forward(1), right]);
  shelf = saveCard(shelf, row).shelf;
  build([forward(2), left, say('hi')]);
  load(0);                                                // the unsaved row → the bin
  build([...row, wait(2)]);
  shelf = saveCard(shelf, row).shelf;
  build([right, right]);
  bin = setAside(shelf, bin, row); row = [];              // Hreinsa
  build([forward(5)]);
  load(1);
  const everywhere = [...shelf.map(c => c.blocks), ...bin.map(c => c.blocks), row];
  for (const blocks of kept) assert.ok(everywhere.some(b => JSON.stringify(b) === JSON.stringify(blocks)), `kept: ${blocks.map(kindOf).join(' ')}`);
});

test('an old save\'s rows (one per robot) move onto the shelf – each once, empty ones not – and stay each robot\'s row', () => {
  const a = [forward(2), right, say('wow')], b = [left, forward(1)];
  const old = { robots: [], lab: { programs: { starter: a, r001: [...a], r002: [], r003: b, r004: [{ b: 'zap' }] } } };
  const lab = upgrade(old).lab;
  assert.deepEqual(lab.programs, { starter: a, r001: a, r002: [], r003: b, r004: [] }, 'every robot keeps its row');
  assert.deepEqual(lab.shelf.map(c => c.blocks), [a, b], 'the rows with blocks are on the shelf, each once');
  assert.deepEqual(lab.bin, []);
  const many = Object.fromEntries(Array.from({ length: 15 }, (_, i) => [`r${i}`, [forward(1 + (i % 5)), ...Array(Math.floor(i / 5)).fill(left)]]));
  assert.equal(upgrade({ lab: { programs: many } }).lab.shelf.length, 15, 'more rows than the shelf holds: all of them (nothing lost)');
  const now = upgrade({ lab: { programs: { starter: a }, shelf: [{ blocks: b }, { blocks: 'x' }, null, { blocks: [forward(9), { b: 'zap' }] }], bin: [{ blocks: a }, 7] } }).lab;
  assert.deepEqual(now.shelf.map(c => c.blocks), [b, [forward(5)]], 'a save with a shelf keeps it as it is (cleaned), its rows are not added again');
  assert.deepEqual(now.bin.map(c => c.blocks), [a]);
  assert.deepEqual(upgrade(JSON.parse(JSON.stringify(upgrade(old)))).lab, lab, 'saved and read again: the same');
});

test('a program from the shelf runs on every robot: the starter, Ofurheili\'s robot and a plate car each run all its blocks', async () => {
  const card = SAMPLE_PROGRAMS[5];                        // forward 3, wait, left, forward 3, wait, say
  for (const [name, data] of [['starter', starterRobot()], ['super brain', BUILDS.superBrain()], ['plate car', BUILDS.plateCar()]]) {
    const s = await onStart({ data });
    const r = runOnGrid(s, card), how = verdict(r.square, r.path, null, onGrid);
    console.log(`  ${name}: square (${r.square.c}, ${r.square.r}), the plan's (${squareOf(r.want.x, r.want.z).c}, ${squareOf(r.want.x, r.want.z).r}), ${r.off.toFixed(2)} off – ${how}`);
    assert.deepEqual(s.said.map(l => l.line), ['hi'], `${name}: every block ran, to the say at its end`);
    assert.ok(['ok', 'drift'].includes(how) && !r.end.wild && r.end.up > 0.9, `${name}: it drove the program (where it ended is its own lesson)`);
    assert.deepEqual(s.reports, []);
    s.w.dispose();
  }
});
