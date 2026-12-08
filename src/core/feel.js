// @ts-check
/* ---------------------------------------------------------------
   Feel: things the player should FEEL, not only hear.
   Each felt event (a part snapping on, a zap, a bump, a win) has a
   sound, a vibration pattern and a bump strength (FEEL below).

   feel('snap') plays the sound, and when the grown-up has turned on
   Titringur (settings.vibration 1–3):
   - vibrates where the device can (navigator.vibrate: Android),
   - rumbles a connected game controller (Gamepad API, where supported),
   - and where neither works (the iPad has no vibration motor) adds a
     low "thump" sound and asks the game for a small visual bump
     (onBump: the camera or the part gives a short jolt), unless
     motion should be calm (the game's one calm(): reduced motion in
     the grown-up menu or on the device).
   --------------------------------------------------------------- */
import { apply as applySound, play } from './sound.js';
import { applyMusic } from './music.js';

/**
 * Every felt event. sound: a name in SOUNDS (sound.js); vibrate: on/off times in ms (on, off, on, …);
 * bump: how strong it feels, 0–1 (controller rumble, thump loudness, visual bump size).
 */
export const FEEL = {
  snap: { sound: 'clunk', vibrate: [15], bump: 0.4 },                       // a part clicks onto a socket
  clunk: { sound: 'clunk', vibrate: [30], bump: 0.6 },                      // something heavy lands
  ratchet: { sound: 'ratchet', vibrate: [8, 44, 8, 44, 8, 44, 8], bump: 0.3 }, // a bolt is tightened
  zap: { sound: 'zap', vibrate: [15, 25, 15], bump: 0.4 },                  // power on, a spark
  overload: { sound: 'fizz', vibrate: [40, 30, 70], bump: 0.9 },            // a fuse trips: sparks and smoke
  hot: { sound: 'sizzle', vibrate: [20, 30, 20], bump: 0.3 },               // a part runs hot: a small fizz and puff
  sag: { sound: 'droop', vibrate: [70], bump: 0.3 },                        // the power sags, a battery is empty
  bump: { sound: 'thump', vibrate: [35], bump: 0.7 },                       // the robot hits something
  win: { sound: 'success', vibrate: [20, 80, 20, 80, 50], bump: 0.6 },     // a challenge is done, a goal
  launch: { sound: 'whoosh', vibrate: [60, 40, 30], bump: 0.8 },           // the Geysir throws the robot up
  boost: { sound: 'whoosh', vibrate: [40, 20, 40], bump: 0.5 },            // a booster blows: a burst of speed
  fling: { sound: 'whoosh', vibrate: [25, 15, 45], bump: 0.5 },            // a throwing arm swings (the Kastari)
  honk: { sound: 'honk', vibrate: [25, 30, 60], bump: 0.3 },               // the horn honks
  rattle: { sound: 'rattle', vibrate: [15, 85, 15, 85, 15, 85, 15], bump: 0.3 }, // the delivery crate shakes before it opens
  pop: { sound: 'pop', vibrate: [45], bump: 0.6 },                          // its lid pops open
  clang: { sound: 'clang', vibrate: [30], bump: 0.6 },                      // two robots crash in the ring
};

const TIME_SCALE = [0, 0.6, 1, 1.5];   // per strength 0–3: how much longer the buzzes get
const LEVEL = [0, 0.5, 0.75, 1];       // per strength 0–3: how strong rumble, thump and bump get

let strength = 0;            // settings.vibration: 0 = off, 1–3
const bumpers = [];          // what the game registered with onBump: { fn, calm }

/** Take the save's settings (sound, volume, music, vibration). Call again after the menu changes them. */
export function applySettings(settings) {
  applySound(settings);
  applyMusic(settings);
  strength = settings.vibration;
}

/**
 * Register a visual bump: fn(strength 0–1) is called when a felt event can't vibrate (the iPad) – unless calm() says
 * motion should be calm right now (the game's calm(), in src/main.js).
 */
export function onBump(fn, calm) { bumpers.push({ fn, calm }); }

/** True when this device can really vibrate or rumble (else the menu shows the "not supported" note). */
export function canVibrate() {
  return typeof globalThis.navigator?.vibrate === 'function' || controllers().length > 0;
}

/** The connected game controllers that can rumble (an empty list when there are none or no Gamepad API). */
function controllers() {
  const pads = globalThis.navigator?.getGamepads?.() ?? [];
  return Array.from(pads).filter(p => p?.vibrationActuator?.playEffect);
}

/** A vibration pattern for this strength: the buzzes (every other number) get longer or shorter, the gaps stay. */
export function scalePattern(pattern, s) {
  return pattern.map((ms, i) => (i % 2 ? ms : Math.round(ms * TIME_SCALE[s])));
}

/** Vibrate the device and rumble the controllers. True if anything really buzzed. */
function buzz(f, level) {
  const pattern = scalePattern(f.vibrate, strength);
  let done = typeof navigator.vibrate === 'function' && navigator.vibrate(pattern);
  const duration = pattern.reduce((a, b) => a + b, 0);
  for (const pad of controllers()) {
    pad.vibrationActuator.playEffect('dual-rumble', { duration, strongMagnitude: level, weakMagnitude: level * 0.6 })
      .catch(() => {});   // a controller that refuses just stays still
    done = true;
  }
  return done;
}

/** Play one felt event from FEEL by name (see the top of this file for what happens). */
export function feel(event) {
  const f = FEEL[event];
  if (!f) return;
  play(f.sound);
  // real vibration only when a grown-up switched it on; a device that can't vibrate (the iPad) always gets the felt
  // thump and bump, at the chosen strength or the middle one (owner's choice: on by default there)
  if (strength && buzz(f, f.bump * LEVEL[strength])) return;
  if (canVibrate() && !strength) return;
  const level = f.bump * LEVEL[strength || 2];
  play('thump', level);
  for (const bump of bumpers) if (!bump.calm()) bump.fn(level);
}
