/* Unit tests for undo per room (src/ui/modes.js + src/workshop/bench.js): undo takes back only the changes made in
   the room he is in (Mála, Víra, Smíða); leaving a room locks its changes in; the undo button is dimmed when the room
   he is in has nothing to take back. His case from the play test: paint, then build – undo in the build screen took
   his paint away. The workbench runs here with a stand-in shop (no drawing) and the button on a stand-in page. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../src/parts/index.js';
import { createBench } from '../../src/workshop/bench.js';
import { createModes, createUndo } from '../../src/ui/modes.js';
import { turnPart, removeWire } from '../../src/workshop/edit.js';
import { withPaint } from '../../src/workshop/repaint.js';

/** A stand-in page: only what modes.js uses (the body's data-mode, a button with a click handler). */
globalThis.document = /** @type {any} */ ({
  body: { dataset: {} },
  /** A stand-in button: it keeps its click handler, so the test can tap it. */
  createElement: () => ({ dataset: {}, setAttribute() {}, addEventListener(type, fn) { this[type] = fn; } }),
});

/**
 * The workshop as the game puts it together (main.js): a workbench with a stand-in shop, one mode at a time, and the
 * undo button. A room is opened and closed as the screens do it. Returns { bench, button, open(name), close() }.
 */
function workshop() {
  const game = { state: { robots: [] }, persist() {} };
  const shop = { showRobot: robot => ({ robot, group: null, parts: [], bodies: [] }), assemble: () => null };
  const bench = createBench({ game, shop: /** @type {any} */ (shop), calm: () => true });
  bench.show();
  const modes = createModes();
  const row = { /** The button row: the undo button goes first. */ prepend(b) { this.button = b; } };
  createUndo({ bench, row: /** @type {any} */ (row), modes });
  let room = null;
  return {
    bench, button: row.button,
    /** Open a room (the one that was open closes first, as modes.js does it). */
    open(name) { room = name; modes.opened(name, () => { modes.closed(name); room = null; }); },
    /** Close the room that is open. */
    close() { modes.closed(room); room = null; },
  };
}

test('paint, then build: undo in the build screen takes back only what he built, never his paint', () => {
  const { bench, button, open, close } = workshop();
  assert.equal(button.disabled, true, 'nothing to undo at the start');
  open('paint');
  bench.change(withPaint(bench.robot, [1], { main: 'ruby' }));
  bench.change(withPaint(bench.robot, [1], { main: 'citrine' }));
  assert.equal(button.disabled, false, 'his paint can be taken back while he paints');
  close();
  const painted = bench.robot;
  assert.equal(button.disabled, true, 'leaving Mála locks his paint in: the button dims');
  open('build');
  assert.equal(button.disabled, true, 'Smíða opens with nothing to undo');
  assert.equal(bench.undo(), false, 'and undo does nothing to his paint');
  bench.change(turnPart(bench.robot, 4));
  assert.equal(button.disabled, false, 'a part turned in Smíða can be taken back');
  button.click();
  assert.equal(bench.robot.parts.find(p => p.n === 1).paint.main, 'citrine', 'the tap took back the turn, his paint stays');
  assert.deepEqual(bench.robot.parts, painted.parts, 'the robot is just as he painted it');
  assert.equal(button.disabled, true, 'and the button dims again');
});

test('going straight from one room to another locks the first one in too', () => {
  const { bench, button, open } = workshop();
  open('wires');
  const wire = bench.robot.wires[0];
  bench.change(removeWire(bench.robot, wire.from, wire.to));
  open('paint');                                     // Mála opens while Víra is open: Víra closes first
  assert.equal(button.disabled, true, 'his wiring is locked in when Mála opens');
  bench.change(withPaint(bench.robot, [1], { main: 'ruby' }));
  assert.equal(bench.undo(), true);
  assert.equal(bench.undo(), false, 'one paint undone, and the wire pulled out in Víra stays out');
  assert.equal(bench.robot.wires.length, 2);
});

test('several changes in one room are taken back one by one, newest first', () => {
  const { bench, open } = workshop();
  const start = bench.robot;
  open('build');
  bench.change(turnPart(bench.robot, 4));
  const once = bench.robot;
  bench.change(turnPart(bench.robot, 4));
  assert.equal(bench.undo(), true);
  assert.deepEqual(bench.robot.parts, once.parts);
  assert.equal(bench.undo(), true);
  assert.deepEqual(bench.robot.parts, start.parts);
  assert.equal(bench.undo(), false);
});
