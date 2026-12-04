/* Unit tests for the feel layer (src/core/feel.js) and the sound recipes list (src/core/sound.js).
   Node has no Web Audio: these also prove both files import and run quietly without it. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FEEL, feel, applySettings, onBump, scalePattern, canVibrate } from '../../src/core/feel.js';
import { SOUNDS, play, hum, unlock } from '../../src/core/sound.js';
import { freshState } from '../../src/core/save.js';

/** Settings as the save has them, with some changed. */
const settings = changes => ({ ...freshState().settings, ...changes });

const bumps = [];
let calmNow = false;                     // what the game's calm() says (reduced motion in the menu or on the device)
onBump(level => bumps.push(level), () => calmNow);

/**
 * Run feel(event) with a stand-in navigator.vibrate (or none), motion calm or not; returns { vibrated: [patterns],
 * bumps: [levels] }.
 */
function tryFeel(event, changes, vibrate, calm = false) {
  const vibrated = [];
  calmNow = calm;
  if (vibrate) navigator.vibrate = p => { vibrated.push(p); return true; };
  else delete navigator.vibrate;
  bumps.length = 0;
  applySettings(settings(changes));
  feel(event);
  delete navigator.vibrate;
  return { vibrated, bumps: [...bumps] };
}

test('every felt event has a known sound, a valid vibration pattern and a bump strength 0–1', () => {
  for (const [name, f] of Object.entries(FEEL)) {
    assert.ok(SOUNDS[f.sound], `${name}: sound ${f.sound}`);
    assert.ok(f.vibrate.length % 2 === 1 && f.vibrate.every(ms => Number.isInteger(ms) && ms > 0 && ms <= 200), `${name}: vibrate`);
    assert.ok(f.bump > 0 && f.bump <= 1, `${name}: bump`);
  }
  for (const name of ['snap', 'clunk', 'zap', 'overload', 'bump', 'win']) assert.ok(FEEL[name], name);
});

test('every sound recipe has a length and a play function', () => {
  for (const [name, s] of Object.entries(SOUNDS)) assert.ok(s.len > 0 && s.len < 1 && typeof s.play === 'function', name);
});

test('stronger vibration makes the buzzes longer and leaves the gaps alone', () => {
  assert.deepEqual(scalePattern([20, 80, 50], 1), [12, 80, 30]);
  assert.deepEqual(scalePattern([20, 80, 50], 2), [20, 80, 50]);
  assert.deepEqual(scalePattern([20, 80, 50], 3), [30, 80, 75]);
});

test('vibration off: no buzz; but a device that cannot vibrate (the iPad) still gets the bump, at the middle strength', () => {
  assert.deepEqual(tryFeel('clunk', { vibration: 0 }, true), { vibrated: [], bumps: [] });
  assert.deepEqual(tryFeel('clunk', { vibration: 0 }, false), { vibrated: [], bumps: [FEEL.clunk.bump * 0.75] });
});

test('a device that can vibrate buzzes the scaled pattern and needs no visual bump', () => {
  assert.deepEqual(tryFeel('win', { vibration: 3 }, true), { vibrated: [scalePattern(FEEL.win.vibrate, 3)], bumps: [] });
});

test('without vibration (the iPad) the game gets a visual bump instead, scaled by strength', () => {
  assert.deepEqual(tryFeel('bump', { vibration: 3 }, false).bumps, [FEEL.bump.bump]);
  assert.deepEqual(tryFeel('bump', { vibration: 1 }, false).bumps, [FEEL.bump.bump * 0.5]);
});

test("calm motion: no visual bump – the game's one calm() decides (reduced motion on the device too, B-017)", () => {
  assert.deepEqual(tryFeel('bump', { vibration: 2, reducedMotion: false }, false, true).bumps, [], "the device's reduced motion");
  assert.deepEqual(tryFeel('bump', { vibration: 2 }, false, false).bumps, [FEEL.bump.bump * 0.75], 'lively: the bump');
});

test('canVibrate follows navigator.vibrate', () => {
  delete navigator.vibrate;
  assert.equal(canVibrate(), false);
  navigator.vibrate = () => true;
  assert.equal(canVibrate(), true);
  delete navigator.vibrate;
});

test('before sound has started, every sound call quietly does nothing', () => {
  play('clunk');
  play('no-such-sound');
  hum.set(0.5);
  feel('zap');
  feel('no-such-event');
  assert.equal(typeof unlock, 'function');
});
