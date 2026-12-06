/* Unit tests for the lab (D-106): his program as data (src/logic/program.js) – the edits his fingers make, how long a
   row its brain runs, what a save may hold, the plan of where a program goes and the verdict after a run, his shelf of
   programs (Forritin mín: save, load, bin, restore, 12 at most, nothing lost) and the move of old saves' rows onto
   it – and real runs in headless physics on the lab's grid (src/scenes/lab.js LAYOUT): a row of blocks takes the robot
   to the squares the plan says, also a robot that drifts, and a robot whose wheels skid in a turn is caught sliding
   off its square; a program from the shelf runs on other robots too; the wait block (Bíða) stands still its seconds,
   counted in physics steps; the step button's run (one block per tap) ends on the same square as ▶. The repeat block
   (Aftur, D-131): its edits (in and out, no repeat in a repeat), how it counts against the brain's memory, the part of a
   long row a brain runs (fit), a square of four sides run with it on the same square as the eight blocks written out,
   and the step button through it, one block inside it per tap. The same program from where the robot stands ends on the
   same square in the lab and in the test hall (its 2-unit squares, a flat floor). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { starterRig, apart } from './rig.mjs';
import { addToys } from '../../src/sim/toys.js';
import { labCrates } from '../../src/learn/stage.js';
import { BUILDS } from '../builds.mjs';
import { starterRobot } from '../../src/parts/starter.js';
import { LAYOUT, onGrid } from '../../src/scenes/lab.js';
import { standOn } from '../../src/sim/robot.js';
import { SQUARE } from '../../src/logic/run.js';
import {
  PALETTE, ARMS, SAY, MEMORY, MOST_SQUARES, MOST_SECONDS, MAX_PROGRAMS, TIMES, memoryOf, EMOJI, kindOf, secondsOf, waitBlock, cleanProgram, insert, move,
  remove, change, plan, squareOf, verdict, freshLab, cardOf, saveCard, throwCard, restoreCard, setAside, takeBack, sizeOf, fit, unroll, cellsOf,
  placeBefore, placeKey, blockAt,
} from '../../src/logic/program.js';
import { LAYOUT as HALL } from '../../src/scenes/hall.js';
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

test('the box of blocks: nine blocks (the arm, the claw and the pen last: only for a robot with them), each makes a block the runner knows, with words and pictures', () => {
  assert.deepEqual(PALETTE.map(k => k.key), ['forward', 'left', 'right', 'say', 'wait', 'repeat', 'arm', 'claw', 'pen']);
  for (const { key, make } of PALETTE) {
    assert.equal(kindOf(make()), key);
    assert.ok(T.lab.blocks[key], `words for ${key}`);
  }
  for (const line of SAY) assert.ok(T.lab.say[line] && EMOJI[line], `words and a picture for ${line}`);
  assert.ok(ARMS.every(to => T.lab.arms[to]) && T.lab.claws.open && T.lab.claws.close && T.lab.pens.down && T.lab.pens.up, 'words for the places of the arm and the ways of the claw and the pen');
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

test('four right turns on the start square: every ready robot spins in place and stays on its square (B-068)', async () => {
  const robots = { starter: starterRobot, ...BUILDS }, shoved = [];
  for (const [name, make] of Object.entries(robots)) {
    const s = await onStart({ data: make() });
    const before = s.pose();
    s.run([right, right, right, right]);
    const after = s.pose(), off = apart(before, after);
    if (name === 'starter') assert.ok(off < 0.1, `the starter's whole turn ends in the middle of its square (${off.toFixed(2)} off)`);
    if (off >= SQUARE / 2) shoved.push(`${name} ${off.toFixed(2)}`);
    s.w.dispose();
  }
  assert.deepEqual(shoved, [], 'no robot is shoved half a square or more by the rim behind the start square');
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
  assert.deepEqual(saveCard(shelf, [left]).shelf.map(c => c.blocks), [a, b, [left]], 'a new card goes at the end');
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

/**
 * His robot on the start square with crates on the lab's squares `crates` ([column, row] each), as a lesson sets them out.
 */
async function withCrates(crates) {
  const s = await onStart();
  const toys = addToys(s.w, labCrates(crates), null, () => {});
  s.still(0.5);
  return Object.assign(s, { toys });
}

/**
 * Run `blocks` one block at a time, as the step button does: whenever the robot waits it stands a while (it doesn't
 * drive on: at most it settles after a turn, the arm swinging round with it), then a tap. Returns, for every tap, the place that glowed as next (placeKey text) and the places of the blocks that began after it.
 */
function stepThrough(s, blocks) {
  const taps = [];
  let began = '';                                      // the last block that began
  s.runner.start(blocks);
  s.runner.pace(true);
  for (let n = 0; s.runner.running && n < 30000; n++) {
    if (s.runner.waiting) {
      const before = s.pose(), next = placeKey(s.runner.coming);
      for (let i = 0; i < 45; i++) s.tick();
      assert.ok(s.runner.waiting && placeKey(s.runner.coming) === next && apart(before, s.pose()) < 0.1, 'it waits, standing, for the next tap');
      taps.push([next]);
      began = '';
      s.runner.more();
    }
    s.tick();
    const at = s.runner.at === -1 ? '' : placeKey(s.runner.at);
    if (at && at !== began) { taps.at(-1).push(at); began = at; }
  }
  s.still(0.5);
  return taps;
}

test('the step button: one block per tap – and the run ends on the same square as ▶ (turns, Bíða, Segja, crates in the way)', async () => {
  const programs = [
    { name: "Villuveiðar's bug, into the crates", blocks: [forward(2), right, forward(3)], crates: [[3, 0], [3, 1], [3, 2]] },
    { name: 'turns, a wait and a say', blocks: [left, forward(3), wait(2), right, right, forward(1), say('wow')], crates: [] },
    { name: 'Forritaðu Hannes: straight into a crate', blocks: [forward(2), forward(2)], crates: [[0, -1]] },
    { name: 'a whole turn on the spot', blocks: [right, right, right, right, forward(1)], crates: [] },
  ];
  for (const { name, blocks, crates } of programs) {
    const straight = await withCrates(crates);
    straight.run(blocks);
    const a = straight.pose(), crateA = straight.toys.list.map(t => ({ ...t.body.translation() }));
    straight.w.dispose();
    const stepped = await withCrates(crates);
    const taps = stepThrough(stepped, blocks), b = stepped.pose();
    const crateB = stepped.toys.list.map(t => ({ ...t.body.translation() }));
    const moved = crateA.map((p, i) => Math.hypot(p.x - crateB[i].x, p.z - crateB[i].z));
    console.log(`  ${name}: ▶ ends on (${squareOf(a.x, a.z).c}, ${squareOf(a.x, a.z).r}), stepped on (${squareOf(b.x, b.z).c}, ${squareOf(b.x, b.z).r}), ${apart(a, b).toFixed(3)} apart, ${taps.length} taps`);
    assert.deepEqual(taps, blocks.map((_, i) => [String(i), String(i)]), `${name}: every tap ran exactly one block, in order – the one that glowed next`);
    assert.deepEqual(squareOf(b.x, b.z), squareOf(a.x, a.z), `${name}: the same end square as ▶`);
    assert.ok(apart(a, b) < 0.3, `${name}: near the same spot`);
    if (crates.length) assert.ok(Math.max(...moved) < 0.6, `${name}: the crates end up about where ▶ pushed them`);
    assert.deepEqual(stepped.said.map(l => l.line), blocks.filter(x => x.b === 'say').map(x => x.line), `${name}: the say block spoke`);
    assert.deepEqual(stepped.reports, []);
    stepped.w.dispose();
  }
});

test('the step button while ▶ runs waits after the block running now; ▶ while it waits runs the rest – the same end square', async () => {
  const blocks = [forward(3), right, forward(2), left, forward(1)];
  const straight = await onStart();
  straight.run(blocks);
  const a = straight.pose();
  straight.w.dispose();
  const s = await onStart();
  s.runner.start(blocks);
  for (let i = 0; i < 40; i++) s.tick();
  assert.equal(s.runner.at, 0, '▶: the first block runs');
  s.runner.pace(true);
  assert.ok(!s.runner.waiting && s.runner.at === 0, 'the block running now goes on');
  let n = 0;
  while (!s.runner.waiting && n++ < 2000) s.tick();
  assert.ok(s.runner.waiting && s.runner.coming === 1, `it waits after the first block (${n} steps), the turn next`);
  for (let i = 0; i < 60; i++) s.tick();
  assert.ok(s.runner.waiting, 'and keeps waiting');
  s.runner.more();
  s.tick();
  assert.equal(s.runner.at, 1, 'a tap: the turn runs');
  while (!s.runner.waiting && n++ < 4000) s.tick();
  assert.ok(s.runner.waiting && s.runner.coming === 2, 'and it waits again, the forward next');
  s.runner.pace(false);
  s.tick();
  assert.ok(s.runner.at === 2 && !s.runner.waiting, '▶: the rest runs straight through');
  while (s.runner.running && n++ < 9000) s.tick();
  s.still(0.5);
  const b = s.pose();
  console.log(`  ▶ ends on (${squareOf(a.x, a.z).c}, ${squareOf(a.x, a.z).r}); paused, stepped and run on: (${squareOf(b.x, b.z).c}, ${squareOf(b.x, b.z).r}), ${apart(a, b).toFixed(3)} apart`);
  assert.deepEqual(squareOf(b.x, b.z), squareOf(a.x, a.z), 'the same end square');
  s.w.dispose();
});

const loop = (times, body) => ({ b: 'repeat', times, body });

test('Aftur: blocks go in and out of it by their place, no Aftur inside an Aftur, its times 2 … 9; a save keeps it clean', () => {
  let row = insert([forward(1)], 1, PALETTE.find(k => k.key === 'repeat').make(), 12);
  assert.deepEqual(row[1], loop(TIMES.fewest, []), 'a new Aftur does its blocks twice, and holds none yet');
  let cells = cellsOf(row);
  assert.deepEqual(cells.map(c => `${c.kind}:${placeKey(c.at)}`), ['block:0', 'head:1', 'hole:1.0', 'end:1.0'], 'an empty one has a hole to drop a block in');
  row = insert(row, placeBefore(cells, 2, row), forward(2), 12);                 // let go before the hole: inside
  row = insert(row, placeBefore(cellsOf(row), 3, row), right, 12);              // let go before its end: inside, at its end
  assert.deepEqual(row, [forward(1), loop(2, [forward(2), right])]);
  assert.deepEqual(insert(row, [1, 1], loop(3, []), 12).map(kindOf), ['forward', 'repeat', 'repeat'], 'an Aftur let go inside one goes right after it');
  assert.equal(placeBefore(cellsOf(row), cellsOf(row).length, row), 2, 'let go past the last cell: the end of the row');
  const out = move(row, [1, 0], 0);                                             // dragged out to the front of the row
  assert.deepEqual(out, [forward(2), forward(1), loop(2, [right])]);
  assert.deepEqual(move(out, 0, [1, 1]), [forward(1), loop(2, [right, forward(2)])], 'and back in, after the turn (its place counted without it)');
  assert.deepEqual(move(row, 1, 0), [loop(2, [forward(2), right]), forward(1)], 'the head carries the blocks inside it');
  assert.deepEqual(remove(row, [1, 1]), [forward(1), loop(2, [forward(2)])], 'a block binned from inside');
  assert.deepEqual(remove(row, 1), [forward(1)], 'the Aftur binned: with the blocks inside it');
  assert.equal(change(row, 1, { times: 99 })[1].times, TIMES.most, 'its times are kept to 2 … 9');
  assert.equal(change(row, 1, { times: 0 })[1].times, TIMES.fewest);
  assert.equal(change(row, [1, 0], { squares: 4 })[1].body[0].squares, 4, "a block inside gets its number");
  assert.equal(blockAt(row, [1, 1]), row[1].body[1]);
  assert.deepEqual(cleanProgram([loop(12.4, [forward(9), loop(3, [left]), { b: 'zap' }, right]), loop('x', 'y')]),
    [loop(9, [forward(MOST_SQUARES), right]), loop(2, [])], 'mended: no Aftur inside it, unknown blocks gone, its times 2 … 9');
  const saved = upgrade({ ...freshState(), lab: { programs: { r001: row }, shelf: [{ blocks: row }], bin: [] } });
  assert.deepEqual([saved.lab.programs.r001, saved.lab.shelf[0].blocks], [row, row], 'an Aftur is saved and loads unchanged');
});

test("Aftur counts against the brain's memory once – the blocks inside it once each – and a long row runs as far as it fits", () => {
  const square = [loop(4, [forward(1), right])], long = Array.from({ length: 4 }, () => [forward(1), right]).flat();
  assert.deepEqual([sizeOf(square), sizeOf(long)], [3, 8], 'the square with Aftur takes 3 places, written out 8');
  assert.deepEqual(unroll(square), long, 'it does the same blocks');
  let full = [loop(2, [])];
  for (let i = 0; i < 15; i++) full = insert(full, [0, i], forward(1), 12);
  assert.equal(sizeOf(full), 12, 'a full brain takes no more, inside an Aftur either');
  const row = [forward(1), loop(3, [left, right, left]), forward(2)];
  assert.deepEqual(fit(row, 12), row);
  assert.deepEqual(fit(row, 3), [forward(1), loop(3, [left])], 'an Aftur that only partly fits runs the blocks that do');
  assert.deepEqual(fit(row, 1), [forward(1)]);
  assert.deepEqual(cellsOf(row).map(c => c.n), [0, 1, 2, 3, 4, -1, 5], "each block's place in the memory; its end takes none");
});

test('Aftur 4 × [⬆ 1, ↻] drives a closed square – the same end as the 8 blocks written out; the plan closes too', async () => {
  const square = [forward(2), loop(4, [forward(1), right])], long = [forward(2), ...unroll([loop(4, [forward(1), right])])];
  const p = plan(square, START);
  assert.deepEqual(squareOf(p.at(-1).x, p.at(-1).z), squareOf(p[1].x, p[1].z), 'the plan ends where the square began');
  const ends = [];
  for (const blocks of [square, long]) {
    const s = await onStart();
    const r = runOnGrid(s, blocks);
    ends.push(r);
    assert.deepEqual(s.reports, []);
    s.w.dispose();
  }
  console.log(`  Aftur: (${ends[0].square.c}, ${ends[0].square.r}) ${ends[0].off.toFixed(3)} off its plan; written out: (${ends[1].square.c}, ${ends[1].square.r}); ${apart(ends[0].end, ends[1].end).toFixed(3)} apart`);
  assert.deepEqual(ends[0].square, squareOf(ends[0].want.x, ends[0].want.z), 'Aftur: on its planned square');
  assert.deepEqual(ends[0].square, ends[1].square, 'the same end square as the blocks written out');
  assert.ok(apart(ends[0].end, ends[1].end) < 0.3, 'near the same spot');
});

test('the step button through an Aftur: one block inside it per tap, round after round, the next one glowing', async () => {
  const blocks = [loop(3, [forward(1), right]), forward(1)];
  const s = await onStart();
  const taps = stepThrough(s, blocks);
  const want = [...Array(3).fill([['0.0', '0.0'], ['0.1', '0.1']]).flat(), ['1', '1']];
  assert.deepEqual(taps, want, `every tap ran one block, inside the Aftur round by round (${JSON.stringify(taps)})`);
  assert.deepEqual(s.reports, []);
  s.w.dispose();
  const r = await onStart();
  r.runner.start(blocks);
  r.runner.pace(true);
  r.runner.more();
  const rounds = [];
  for (let n = 0; r.runner.running && n < 20000; n++) {
    r.tick();
    if (r.runner.waiting) { rounds.push(r.runner.round); r.runner.more(); }
  }
  assert.deepEqual(rounds, [1, 2, 2, 3, 3, 0], `while it waits, the round the next block is in (${rounds})`);
  r.w.dispose();
});

test('the same program from where the robot stands ends on the same square in the lab and in the test hall (flat floor)', async () => {
  const blocks = [forward(2), right, forward(1), wait(1), left, loop(2, [forward(1)]), say('hi')];
  const lab = await onStart();
  const a = runOnGrid(lab, blocks), fromLab = { c: a.square.c - squareOf(a.path[0].x, a.path[0].z).c, r: a.square.r - squareOf(a.path[0].x, a.path[0].z).r };
  lab.w.dispose();
  const hall = await starterRig({ statics: HALL.statics, pos: HALL.spawn.pos, yaw: HALL.spawn.yaw, lines: SAY });
  hall.still(0.5);
  const b = runOnGrid(hall, blocks), fromHall = { c: b.square.c - squareOf(b.path[0].x, b.path[0].z).c, r: b.square.r - squareOf(b.path[0].x, b.path[0].z).r };
  console.log(`  lab: ${JSON.stringify(fromLab)} squares from its start; hall: ${JSON.stringify(fromHall)}`);
  assert.deepEqual(fromHall, fromLab, 'the same squares from where it started');
  assert.ok(b.off < 0.3 && a.off < 0.3, `both on their planned spot (${a.off.toFixed(3)}, ${b.off.toFixed(3)})`);
  assert.deepEqual([...lab.reports, ...hall.reports], []);
  hall.w.dispose();
});
