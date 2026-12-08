// @ts-check
/* ---------------------------------------------------------------
   Sound. Every sound is made on the spot with Web Audio (no sound
   files): a few oscillators and noise bursts with quick envelopes, so
   they stay small, toy-like and easy to tune.

   The path every sound takes:
     voice (its own loudness) → limiter (a soft ceiling, so sounds that
     pile up never clip) → volume (the grown-up menu's setting) → speakers
   The music (src/core/music.js) comes in at the limiter too, through
   its own volume (soundOut), so music and sounds share one ceiling.

   iPad Safari only lets sound start inside a tap, so main.js calls
   unlock() when "Byrja" is tapped (the menu does too). Until then, and
   forever if Web Audio can't start (RA-A03), every call does nothing.

   Battery: a running audio context keeps the iPad's sound hardware
   awake even while it only plays silence. After NAP seconds with
   nothing to hear it is paused ("a nap"); the next touch wakes it, and
   a sound asked for while it is paused plays as soon as it is awake.

   Each recipe in SOUNDS plays into any audio context, so the smoke test
   renders the very same recipes into an OfflineAudioContext
   (renderSound) to check each one stays well below the ceiling, is
   loud enough to hear and lasts as long as SOUNDS says.
   Nothing here touches the browser until unlock(), so Node can import
   this file for the unit tests.
   --------------------------------------------------------------- */

const RATE = 44100;               // samples per second for the offline check
const KNEE = 0.6;                 // the limiter leaves everything below this untouched…
const CEILING = 0.98;             // …and bends louder peaks smoothly towards this, never above
const REPEAT_GAP = 0.03;          // the same sound again within 30 ms is skipped (a burst of hits stays one sound)
const NAP = 30;                   // seconds with nothing to hear before the sound hardware is paused (battery)

/** Set a gain to a quick rise then a smooth fade: up to peak in `attack` s, then down to silence over `decay` s. */
function envelope(param, t, peak, attack, decay) {
  param.setValueAtTime(0.0001, t);
  param.linearRampToValueAtTime(peak, t + attack);
  param.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  param.setValueAtTime(0, t + attack + decay);
}

/**
 * One tone: an oscillator gliding from f0 to f1 Hz over `glide` s, with an envelope.
 * Options: type (sine, triangle, square, sawtooth), peak loudness, attack and decay in s,
 * lowpass (Hz) to soften buzzy waves.
 */
function tone(ac, out, t, { type = 'sine', f0, f1 = f0, glide = 0.1, peak, attack = 0.004, decay, lowpass = 0 }) {
  const osc = ac.createOscillator(), amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(f1, t + glide);
  envelope(amp.gain, t, peak, attack, decay);
  if (lowpass) {
    const filter = ac.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = lowpass;
    osc.connect(filter).connect(amp);
  } else osc.connect(amp);
  amp.connect(out);
  osc.start(t);
  osc.stop(t + attack + decay + 0.02);
}

const noiseBuffers = new WeakMap();   // one second of noise per audio context, made once

/** One second of white noise for this context (made once; a fixed sequence, so every run sounds the same). */
export function noiseBuffer(ac) {
  let buf = noiseBuffers.get(ac);
  if (!buf) {
    buf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = buf.getChannelData(0);
    let x = 0x2f6b1d;
    for (let i = 0; i < d.length; i++) { x = (x * 1103515245 + 12345) >>> 0; d[i] = x / 2147483648 - 1; }
    noiseBuffers.set(ac, buf);
  }
  return buf;
}

/**
 * A burst of filtered noise (clicks, crackle, hiss, a whoosh). Filter `type` at `freq` Hz with sharpness q; with
 * `to` the filter glides to that many Hz over the whole sound.
 */
function noise(ac, out, t, { type = 'bandpass', freq, to = 0, q = 1, peak, attack = 0.001, decay }) {
  const src = ac.createBufferSource(), filter = ac.createBiquadFilter(), amp = ac.createGain();
  src.buffer = noiseBuffer(ac);
  filter.type = type; filter.Q.value = q;
  filter.frequency.setValueAtTime(freq, t);
  if (to) filter.frequency.exponentialRampToValueAtTime(to, t + attack + decay);
  envelope(amp.gain, t, peak, attack, decay);
  src.connect(filter).connect(amp).connect(out);
  src.start(t);
  src.stop(t + attack + decay + 0.02);
}

/** A soft bell note: a sine with a faint overtone, for the helper's chimes. */
function bell(ac, out, t, f, decay, peak = 0.3) {
  tone(ac, out, t, { f0: f, peak, decay });
  tone(ac, out, t, { f0: f * 2.01, peak: peak * 0.18, decay: decay * 0.5 });
}

/** The notes a robot can beep, by name (C4 = middle C), in Hz. Names are saved in programs later: never rename one. */
export const NOTES = {
  C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.0, A4: 440.0, B4: 493.88,
  C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880.0, B5: 987.77, C6: 1046.5,
};

/**
 * Every one-shot sound. len = how long it lasts in seconds (checked by the smoke test);
 * play(ac, out, t, pitch) schedules it on context ac into node out, starting at time t (pitch in Hz: only for
 * sounds that can be played at different pitches).
 */
export const SOUNDS = {
  // a part snaps onto a socket: a low knock, a click and a short metal ring
  clunk: {
    len: 0.22,
    /** Low knock + click + ring. */
    play(ac, out, t) {
      tone(ac, out, t, { f0: 150, f1: 60, glide: 0.12, peak: 0.5, decay: 0.2 });
      noise(ac, out, t, { freq: 1800, q: 1.2, peak: 0.3, decay: 0.04 });
      tone(ac, out, t + 0.005, { type: 'triangle', f0: 620, peak: 0.07, decay: 0.14 });
      tone(ac, out, t + 0.005, { f0: 1560, peak: 0.03, decay: 0.09 });
    },
  },
  // a bolt being tightened: seven quick clicks, each a little higher
  ratchet: {
    len: 0.4,
    /** Seven rising clicks. */
    play(ac, out, t) {
      for (let i = 0; i < 7; i++) {
        noise(ac, out, t + i * 0.052, { freq: 2400 + i * 160, q: 4, peak: 0.6, decay: 0.03 });
        tone(ac, out, t + i * 0.052, { type: 'triangle', f0: 1100 + i * 60, peak: 0.04, decay: 0.025 });
      }
    },
  },
  // power on / a spark: a falling fizz with crackle
  zap: {
    len: 0.22,
    /** Falling fizz + crackle. */
    play(ac, out, t) {
      tone(ac, out, t, { type: 'sawtooth', f0: 1600, f1: 180, glide: 0.2, peak: 0.12, decay: 0.22, lowpass: 3200 });
      tone(ac, out, t, { f0: 2400, f1: 500, glide: 0.15, peak: 0.08, decay: 0.16 });
      noise(ac, out, t, { type: 'highpass', freq: 4000, q: 0.7, peak: 0.12, decay: 0.08 });
    },
  },
  // too much power: a sharp pop, a long crackle and a falling fizz (sparks and smoke)
  fizz: {
    len: 0.7,
    /** Pop + crackle + a falling buzz. */
    play(ac, out, t) {
      tone(ac, out, t, { f0: 220, f1: 60, glide: 0.08, peak: 0.3, decay: 0.12 });
      noise(ac, out, t, { type: 'highpass', freq: 3000, q: 0.7, peak: 0.16, decay: 0.1 });
      for (let i = 0; i < 5; i++) noise(ac, out, t + 0.1 + i * 0.08, { freq: 5200 - i * 500, q: 4, peak: 0.12, decay: 0.03 });
      tone(ac, out, t + 0.08, { type: 'sawtooth', f0: 1400, f1: 120, glide: 0.45, peak: 0.1, decay: 0.5, lowpass: 2600 });
    },
  },
  // a part runs hot (too strong a source): a soft hiss, like a drop on a hot pan, with a few crackles
  sizzle: {
    len: 0.5,
    /** A falling hiss + three small crackles. */
    play(ac, out, t) {
      noise(ac, out, t, { type: 'highpass', freq: 5200, to: 2400, q: 0.6, peak: 0.1, attack: 0.02, decay: 0.45 });
      for (let i = 0; i < 3; i++) noise(ac, out, t + 0.04 + i * 0.07, { freq: 4200 - i * 600, q: 5, peak: 0.07, decay: 0.025 });
    },
  },
  // the power sags or a battery is empty: a motor winding down, sleepily
  droop: {
    len: 0.7,
    /** Two slightly detuned falling buzzes. */
    play(ac, out, t) {
      tone(ac, out, t, { type: 'sawtooth', f0: 330, f1: 70, glide: 0.6, peak: 0.16, attack: 0.02, decay: 0.66, lowpass: 900 });
      tone(ac, out, t, { type: 'triangle', f0: 336, f1: 72, glide: 0.6, peak: 0.14, attack: 0.02, decay: 0.66 });
    },
  },
  // a servo turning: a soft rising buzz
  whirr: {
    len: 0.42,
    /** Two slightly detuned rising buzzes. */
    play(ac, out, t) {
      tone(ac, out, t, { type: 'sawtooth', f0: 190, f1: 310, glide: 0.4, peak: 0.16, attack: 0.05, decay: 0.4, lowpass: 900 });
      tone(ac, out, t, { type: 'sawtooth', f0: 192, f1: 314, glide: 0.4, peak: 0.1, attack: 0.05, decay: 0.4, lowpass: 900 });
    },
  },
  // the helper: a plain beep
  beep: {
    len: 0.12,
    /** One soft note. */
    play(ac, out, t) { tone(ac, out, t, { f0: 880, peak: 0.3, attack: 0.006, decay: 0.13 }); },
  },
  // the helper: a tiny upward blip (taps, small news)
  blip: {
    len: 0.07,
    /** A short upward chirp. */
    play(ac, out, t) { tone(ac, out, t, { f0: 1050, f1: 1600, glide: 0.04, peak: 0.25, decay: 0.07 }); },
  },
  // the helper says something: two notes going up
  chime: {
    len: 0.45,
    /** G5 then C6. */
    play(ac, out, t) { bell(ac, out, t, 784, 0.3); bell(ac, out, t + 0.12, 1047, 0.36); },
  },
  // well done: three notes up
  success: {
    len: 0.68,
    /** C5, E5, G5. */
    play(ac, out, t) { bell(ac, out, t, 523, 0.3); bell(ac, out, t + 0.11, 659, 0.3); bell(ac, out, t + 0.22, 784, 0.5); },
  },
  // careful: two soft notes going down
  warning: {
    len: 0.45,
    /** A4 then F4, on a warmer wave. */
    play(ac, out, t) {
      tone(ac, out, t, { type: 'triangle', f0: 440, peak: 0.3, decay: 0.18 });
      tone(ac, out, t + 0.17, { type: 'triangle', f0: 349, peak: 0.3, decay: 0.3 });
    },
  },
  // a robot's beep at any pitch (the "beep" block of a program): a round toy-keyboard note
  note: {
    len: 0.22,
    /** A soft triangle note with a little square-wave buzz and a quick bright ping on top. */
    play(ac, out, t, pitch = NOTES.C5) {
      tone(ac, out, t, { type: 'triangle', f0: pitch, peak: 0.3, attack: 0.006, decay: 0.26 });
      tone(ac, out, t, { type: 'square', f0: pitch, peak: 0.05, attack: 0.006, decay: 0.16, lowpass: pitch * 3 });
      tone(ac, out, t, { f0: pitch * 2, peak: 0.06, decay: 0.07 });
    },
  },
  // a squeeze horn (the part "Flauta"): two reedy notes a little apart buzzing together – "mööp!" – sagging at the end,
  // with a puff of air at the start; at any pitch (a program's notes honk their tune)
  honk: {
    len: 0.44,
    /** Three overlapping buzzes of two reeds (so it holds on like a honk), sliding down a little, and a puff of air. */
    play(ac, out, t, pitch = 311) {
      for (let i = 0; i < 3; i++) {
        const from = pitch * (1.03 - i * 0.03), at = t + i * 0.085;
        tone(ac, out, at, { type: 'sawtooth', f0: from, f1: from * 0.96, glide: 0.2, peak: 0.15, attack: 0.012, decay: 0.21, lowpass: 2100 });
        tone(ac, out, at, { type: 'square', f0: from * 1.26, f1: from * 1.21, glide: 0.2, peak: 0.07, attack: 0.012, decay: 0.21, lowpass: 2600 });
      }
      noise(ac, out, t, { freq: 800, q: 0.8, peak: 0.07, attack: 0.004, decay: 0.09 });
    },
  },
  // the robots' voices (their personalities, src/parts/personality.js), each at any pitch:
  // Kátur – a bright chirp: two quick blips skipping up, over a soft round note
  chirp: {
    len: 0.25,
    /** Two rising blips, the second higher, and a low triangle under the first. */
    play(ac, out, t, pitch = 880) {
      tone(ac, out, t, { f0: pitch, f1: pitch * 1.5, glide: 0.06, peak: 0.26, decay: 0.09 });
      tone(ac, out, t, { type: 'triangle', f0: pitch / 2, peak: 0.08, decay: 0.08 });
      tone(ac, out, t + 0.09, { f0: pitch * 1.25, f1: pitch * 2, glide: 0.07, peak: 0.26, decay: 0.12 });
    },
  },
  // Feiminn – a tiny shy peep: a soft high note bending down a little, and a smaller one after it
  peep: {
    len: 0.2,
    /** Two soft sines, the second quieter and lower. */
    play(ac, out, t, pitch = 1320) {
      tone(ac, out, t, { f0: pitch, f1: pitch * 0.94, glide: 0.05, peak: 0.14, attack: 0.01, decay: 0.09 });
      tone(ac, out, t + 0.11, { f0: pitch * 0.9, peak: 0.07, attack: 0.01, decay: 0.07 });
    },
  },
  // Montinn – a fanfare-ish honk: "ta-ta-taaa!" on a brassy buzz, the last note a fourth up and held
  fanfare: {
    len: 0.64,
    /** Two short brassy notes, then a long one a fourth higher with a round note under it. */
    play(ac, out, t, pitch = 392) {
      for (const at of [t, t + 0.1]) {
        tone(ac, out, at, { type: 'sawtooth', f0: pitch, peak: 0.12, attack: 0.01, decay: 0.08, lowpass: 2400 });
        tone(ac, out, at, { type: 'square', f0: pitch * 2, peak: 0.03, attack: 0.01, decay: 0.07, lowpass: 3000 });
      }
      const top = pitch * 4 / 3;
      tone(ac, out, t + 0.2, { type: 'sawtooth', f0: top, f1: top * 1.01, glide: 0.3, peak: 0.14, attack: 0.015, decay: 0.4, lowpass: 2600 });
      tone(ac, out, t + 0.2, { type: 'square', f0: top * 2, peak: 0.04, attack: 0.015, decay: 0.3, lowpass: 3200 });
      tone(ac, out, t + 0.2, { type: 'triangle', f0: top / 2, peak: 0.1, attack: 0.015, decay: 0.35 });
    },
  },
  // Syfjaður – a slow yawn: a sleepy slide up, then a long slide down, with a breath of air
  yawn: {
    len: 0.9,
    /** A triangle sliding up, then down to under half its pitch, over soft low noise. */
    play(ac, out, t, pitch = 520) {
      tone(ac, out, t, { type: 'triangle', f0: pitch * 0.8, f1: pitch, glide: 0.25, peak: 0.2, attack: 0.08, decay: 0.25 });
      tone(ac, out, t + 0.3, { type: 'triangle', f0: pitch, f1: pitch * 0.45, glide: 0.5, peak: 0.2, attack: 0.03, decay: 0.55 });
      noise(ac, out, t, { type: 'lowpass', freq: 900, q: 0.7, peak: 0.05, attack: 0.15, decay: 0.6 });
    },
  },
  // a robot swallows a gulp of oil in the ring's corner (src/scenes/swig.js): a bubbly "gl-uk", two quick bubbles going up
  // over a soft low thump
  glug: {
    len: 0.24,
    /** Two rising sine bubbles, the second a little higher, and a low thump of noise. */
    play(ac, out, t) {
      tone(ac, out, t, { f0: 160, f1: 420, glide: 0.07, peak: 0.3, attack: 0.008, decay: 0.1 });
      tone(ac, out, t + 0.09, { f0: 220, f1: 520, glide: 0.06, peak: 0.26, attack: 0.008, decay: 0.12 });
      noise(ac, out, t, { type: 'lowpass', freq: 500, q: 0.8, peak: 0.12, attack: 0.005, decay: 0.06 });
    },
  },
  // Kátur after its oil: a little cartoon burp – a low, buzzy croak sagging down, with a rumble of air
  burp: {
    len: 0.48,
    /** A low sawtooth and a square sagging down (softened), over a short rumble of noise. */
    play(ac, out, t) {
      tone(ac, out, t, { type: 'sawtooth', f0: 125, f1: 85, glide: 0.35, peak: 0.24, attack: 0.02, decay: 0.42, lowpass: 650 });
      tone(ac, out, t, { type: 'square', f0: 127, f1: 84, glide: 0.35, peak: 0.08, attack: 0.02, decay: 0.38, lowpass: 500 });
      noise(ac, out, t, { type: 'lowpass', freq: 320, q: 1, peak: 0.1, attack: 0.01, decay: 0.3 });
    },
  },
  // the Geysir erupts: a rushing whoosh that rises, a deep rumble under it and a hiss of steam
  whoosh: {
    len: 0.95,
    /** Rising band of noise + falling rumble + steam hiss. */
    play(ac, out, t) {
      noise(ac, out, t, { freq: 260, to: 2600, q: 0.9, peak: 0.5, attack: 0.14, decay: 0.78 });
      tone(ac, out, t, { f0: 90, f1: 38, glide: 0.5, peak: 0.28, attack: 0.02, decay: 0.55 });
      noise(ac, out, t + 0.1, { type: 'highpass', freq: 5200, q: 0.7, peak: 0.07, attack: 0.15, decay: 0.65 });
    },
  },
  // rubber tyres gripping the floor as a robot slows (the grip lesson, the floor's slide): a short rubbery squeak, up then down
  squeak: {
    len: 0.4,
    /** Two quick squeaks (a triangle wave sliding up, then down) over a little scuff of noise. */
    play(ac, out, t) {
      tone(ac, out, t, { type: 'triangle', f0: 820, f1: 1500, glide: 0.1, peak: 0.2, attack: 0.01, decay: 0.14 });
      tone(ac, out, t + 0.15, { type: 'triangle', f0: 1450, f1: 960, glide: 0.12, peak: 0.16, attack: 0.01, decay: 0.16 });
      noise(ac, out, t, { type: 'highpass', freq: 3800, q: 0.7, peak: 0.05, decay: 0.3 });
    },
  },
  // the delivery crate (src/scenes/crate.js) rattles before it opens: four knocks, each a little higher
  rattle: {
    len: 0.42,
    /** Four knocks with a click on each. */
    play(ac, out, t) {
      for (let i = 0; i < 4; i++) {
        noise(ac, out, t + i * 0.1, { freq: 1500 + i * 250, q: 3, peak: 0.3, decay: 0.035 });
        tone(ac, out, t + i * 0.1, { f0: 110 + i * 12, f1: 70, glide: 0.05, peak: 0.22, decay: 0.09 });
      }
    },
  },
  // its lid pops open and the gift rises: a quick upward pop with a puff of air, then a rising shimmer
  pop: {
    len: 0.9,
    /** Pop + puff + a long soft glide upwards. */
    play(ac, out, t) {
      tone(ac, out, t, { f0: 190, f1: 620, glide: 0.09, peak: 0.34, decay: 0.16 });
      noise(ac, out, t, { type: 'highpass', freq: 3000, q: 0.7, peak: 0.14, decay: 0.18 });
      tone(ac, out, t + 0.12, { f0: 420, f1: 1250, glide: 0.7, peak: 0.09, attack: 0.25, decay: 0.5 });
    },
  },
  // the gift is out: four quick bells going up
  sparkle: {
    len: 0.75,
    /** C6, E6, G6, C7. */
    play(ac, out, t) { [1047, 1319, 1568, 2093].forEach((f, i) => bell(ac, out, t + i * 0.09, f, 0.44, 0.17)); },
  },
  // the letter hunt (src/ui/egg.js): a letter is found – a note sweeping up into a bright bell and its fifth; pitch = the
  // note it starts from (each letter found starts higher)
  letter: {
    len: 0.7,
    /** A sine gliding up an octave, then two bells above it. */
    play(ac, out, t, pitch = NOTES.C5) {
      tone(ac, out, t, { f0: pitch, f1: pitch * 2, glide: 0.18, peak: 0.22, attack: 0.01, decay: 0.3 });
      bell(ac, out, t + 0.16, pitch * 2, 0.45, 0.24);
      bell(ac, out, t + 0.26, pitch * 3, 0.38, 0.14);
    },
  },
  // the garden (src/sim/garden.js): the blade cuts grass – a short leafy swish
  snip: {
    len: 0.09,
    /** A quick band of noise sweeping up, with a tiny tick. */
    play(ac, out, t) {
      noise(ac, out, t, { freq: 2400, to: 5200, q: 1.4, peak: 0.12, attack: 0.008, decay: 0.09 });
      tone(ac, out, t, { f0: 1900, peak: 0.04, decay: 0.03 });
    },
  },
  // the blade went over a flower: a cartoon "oh!" sliding down, and a soft boing as it droops
  ouch: {
    len: 0.75,
    /** A squeaky voice-like slide down, then a wobbling low boing. */
    play(ac, out, t) {
      tone(ac, out, t, { type: 'triangle', f0: 1180, f1: 520, glide: 0.22, peak: 0.3, attack: 0.01, decay: 0.26 });
      tone(ac, out, t, { type: 'square', f0: 1180, f1: 520, glide: 0.22, peak: 0.04, attack: 0.01, decay: 0.2, lowpass: 2400 });
      tone(ac, out, t + 0.24, { f0: 260, f1: 150, glide: 0.4, peak: 0.24, attack: 0.01, decay: 0.48 });
    },
  },
  // the flowers sing (a star in the garden): a happy little tune of our own, bells over soft round notes
  sing: {
    len: 0.98,
    /** Six notes skipping up and back (C major), then a bright high chord to end on. */
    play(ac, out, t) {
      [[523, 0], [659, 0.1], [784, 0.2], [659, 0.3], [880, 0.4], [988, 0.5]].forEach(([f, at]) => {
        bell(ac, out, t + at, f, 0.16, 0.16);
        tone(ac, out, t + at, { type: 'triangle', f0: f / 2, peak: 0.1, attack: 0.01, decay: 0.12 });
      });
      for (const f of [1047, 1319, 1568]) bell(ac, out, t + 0.6, f, 0.34, 0.1);
    },
  },
  // the ring's bell (src/scenes/fight.js), at the start of a bout and at its end: the boxing ring's ding-ding-ding – a
  // big brass bell struck three times quickly, each strike ringing on under the next
  bell: {
    len: 0.95,
    /** Three strikes: the hum, the strike note and its inharmonic partials (the high ones dying first), and the clack. */
    play(ac, out, t) {
      [0, 0.13, 0.26].forEach((at, n) => {
        const k = n === 2 ? 1 : 0.8;                  // (the last strike a little louder: it rings out)
        [[1, 0.13, 0.66], [2.0, 0.08, 0.55], [2.76, 0.05, 0.4], [5.4, 0.035, 0.26], [8.9, 0.02, 0.15]].forEach(([f, peak, decay]) =>
          tone(ac, out, t + at, { f0: 740 * f, peak: peak * k, attack: 0.003, decay }));
        noise(ac, out, t + at, { type: 'highpass', freq: 3500, q: 0.7, peak: 0.07 * k, decay: 0.03 });
      });
    },
  },
  // two robots locked together in the ring (src/scenes/fight.js, a clinch): a low metal groan with a creak in it
  strain: {
    len: 0.55,
    /** A low sawtooth sliding down and wobbling, a creaking band of noise, and a faint knock of metal on metal. */
    play(ac, out, t) {
      tone(ac, out, t, { type: 'sawtooth', f0: 96, f1: 70, glide: 0.45, peak: 0.1, attack: 0.05, decay: 0.45, lowpass: 420 });
      tone(ac, out, t + 0.04, { type: 'sawtooth', f0: 101, f1: 74, glide: 0.4, peak: 0.07, attack: 0.05, decay: 0.4, lowpass: 380 });
      noise(ac, out, t, { freq: 700, to: 1500, q: 6, peak: 0.07, attack: 0.08, decay: 0.4 });
      tone(ac, out, t + 0.3, { type: 'triangle', f0: 330, f1: 260, glide: 0.08, peak: 0.05, decay: 0.12 });
    },
  },
  // the referee's whistle in the ring: a short high trill, twice (he parts two robots that cannot get free)
  whistle: {
    len: 0.55,
    /** Two bursts of a bright, slightly breathy sine trill. */
    play(ac, out, t) {
      for (const at of [0, 0.26]) {
        tone(ac, out, t + at, { f0: 2350, f1: 2500, glide: 0.04, peak: 0.16, attack: 0.01, decay: 0.2 });
        tone(ac, out, t + at, { f0: 2365, f1: 2520, glide: 0.04, peak: 0.1, attack: 0.01, decay: 0.2 });
        noise(ac, out, t + at, { type: 'highpass', freq: 5000, q: 0.7, peak: 0.04, decay: 0.2 });
      }
    },
  },
  // a big moment in the ring: the whole crowd swells into a roar and dies away – a band of noise rising and falling,
  // a rumble of stamping under it and a flurry of happy robot chirps from all over the stands
  swell: {
    len: 0.98,
    /** A rising and falling roar, a low rumble, and twelve chirps going up. */
    play(ac, out, t) {
      noise(ac, out, t, { freq: 900, to: 2400, q: 0.5, peak: 0.15, attack: 0.35, decay: 0.6 });
      noise(ac, out, t, { type: 'lowpass', freq: 320, q: 0.6, peak: 0.1, attack: 0.3, decay: 0.65 });
      [1046, 1319, 1175, 1568, 1397, 1760, 1568, 2093, 1760, 2349, 1976, 2637].forEach((f, i) =>
        tone(ac, out, t + 0.08 + i * 0.055, { type: 'triangle', f0: f * 0.75, f1: f, glide: 0.06, peak: 0.055, decay: 0.16 }));
    },
  },
  // a spark fountain by the corner post at a robot's entrance: a whoosh up as it lights, and its sparks crackling
  gerb: {
    len: 0.9,
    /** A rising hiss, then a run of tiny crackles. */
    play(ac, out, t) {
      noise(ac, out, t, { type: 'highpass', freq: 1800, to: 5200, q: 0.6, peak: 0.11, attack: 0.05, decay: 0.8 });
      for (let i = 0; i < 7; i++) noise(ac, out, t + 0.08 + i * 0.09, { freq: 5600 - (i % 3) * 700, q: 5, peak: 0.06, decay: 0.02 });
    },
  },
  // the winner photo's camera (src/scenes/fight.js): a toy camera's shutter – a crisp click-clack and the flash's whine
  shutter: {
    len: 0.5,
    /** Two short clicks of noise, a low knock under them, and a thin tone gliding up (the flash charging again). */
    play(ac, out, t) {
      noise(ac, out, t, { freq: 3600, q: 2.2, peak: 0.26, decay: 0.025 });
      tone(ac, out, t, { f0: 140, f1: 90, glide: 0.04, peak: 0.16, decay: 0.06 });
      noise(ac, out, t + 0.07, { freq: 2600, q: 2, peak: 0.2, decay: 0.03 });
      tone(ac, out, t + 0.12, { f0: 1800, f1: 4200, glide: 0.34, peak: 0.025, attack: 0.05, decay: 0.32 });
    },
  },
  // the best moment again (src/scenes/fight.js): a tape winding back – a falling warble of noise and a wobbling tone
  rewind: {
    len: 0.6,
    /** A band of noise sweeping down, fast clicks over it, a tone sliding down. */
    play(ac, out, t) {
      noise(ac, out, t, { freq: 4200, to: 900, q: 2.5, peak: 0.16, attack: 0.02, decay: 0.55 });
      for (let i = 0; i < 6; i++) noise(ac, out, t + i * 0.07, { freq: 3000, q: 6, peak: 0.05, decay: 0.015 });
      tone(ac, out, t, { type: 'triangle', f0: 1400, f1: 300, glide: 0.5, peak: 0.07, decay: 0.55 });
    },
  },
  // two robots crash in the ring: a hollow metal bonk (a panel struck) and a spit of grit – a toy crash, nothing breaks
  clang: {
    len: 0.42,
    /** Low knock, two clashing metal tones and a short scrape of noise. */
    play(ac, out, t) {
      tone(ac, out, t, { f0: 170, f1: 85, glide: 0.1, peak: 0.34, decay: 0.2 });
      tone(ac, out, t, { type: 'triangle', f0: 523, peak: 0.08, decay: 0.38 });
      tone(ac, out, t, { type: 'triangle', f0: 739, peak: 0.06, decay: 0.3 });
      noise(ac, out, t, { freq: 2600, q: 1.1, peak: 0.2, decay: 0.07 });
    },
  },
  // the robot fans cheer: a swelling roar of the crowd (a band of noise) under happy little robot chirps going up
  cheer: {
    len: 0.95,
    /** A roar that swells and fades, and eight chirps from all over the crowd. */
    play(ac, out, t) {
      noise(ac, out, t, { freq: 1400, to: 2200, q: 0.6, peak: 0.16, attack: 0.25, decay: 0.65 });
      noise(ac, out, t, { type: 'lowpass', freq: 600, q: 0.5, peak: 0.08, attack: 0.2, decay: 0.6 });
      [1046, 1319, 1175, 1568, 1397, 1760, 1568, 2093].forEach((f, i) =>
        tone(ac, out, t + 0.05 + i * 0.09, { type: 'triangle', f0: f * 0.8, f1: f, glide: 0.07, peak: 0.07, decay: 0.16 }));
    },
  },
  // a felt bump: a short deep drop (the iPad's stand-in for vibration)
  thump: {
    len: 0.18,
    /** Deep falling sine + a soft knock. */
    play(ac, out, t) {
      tone(ac, out, t, { f0: 120, f1: 45, glide: 0.12, peak: 0.62, attack: 0.003, decay: 0.18 });
      noise(ac, out, t, { type: 'lowpass', freq: 400, q: 0.7, peak: 0.2, decay: 0.03 });
    },
  },
  // the theatre's audience claps as the robots bow (src/scenes/showrun.js plays it a few times in a row, louder then softer):
  // many hands at once
  applause: {
    len: 0.95,
    /** About forty short claps, each its own pitch and length (a fixed sequence: it sounds the same every time). */
    play(ac, out, t) {
      let x = 0x51f2a7;
      for (let i = 0; i < 40; i++) {
        x = (x * 1103515245 + 12345) >>> 0;
        const at = (i / 40) * 0.8 + (x % 1000) / 1000 * 0.05, swell = 0.6 + 0.4 * Math.sin(Math.PI * at / 0.85);
        noise(ac, out, t + at, { freq: 900 + (x % 1900), q: 1.4, peak: 0.06 + 0.3 * swell, decay: 0.03 + (x % 37) / 1000 });
      }
    },
  },
};

/**
 * The limiter's shape: straight up to KNEE, then a smooth bend that flattens out just below CEILING.
 * (A wave shaper rather than a compressor: it changes nothing below the knee and never pumps.)
 */
function limiterCurve() {
  const curve = new Float32Array(1025);
  for (let i = 0; i < curve.length; i++) {
    const x = (i / 512) - 1, a = Math.abs(x);
    curve[i] = Math.sign(x) * (a <= KNEE ? a : KNEE + (CEILING - KNEE) * Math.tanh((a - KNEE) / (CEILING - KNEE)));
  }
  return curve;
}

/** The shared ending of every sound: limiter → volume → speakers. Returns { input, volume }. */
function buildChain(ac) {
  const limiter = ac.createWaveShaper(), volume = ac.createGain();
  limiter.curve = limiterCurve();
  limiter.oversample = '2x';
  limiter.connect(volume).connect(ac.destination);
  return { input: limiter, volume };
}

/** The motor hum's nodes: a buzz and a sub-buzz through a lowpass, with a slow wobble in loudness. Silent until set. */
function buildHum(ac, out) {
  const buzz = ac.createOscillator(), sub = ac.createOscillator(), wobble = ac.createOscillator();
  const filter = ac.createBiquadFilter(), amp = ac.createGain(), depth = ac.createGain();
  buzz.type = 'sawtooth'; sub.type = 'square'; filter.type = 'lowpass';
  amp.gain.value = 0; depth.gain.value = 0;
  buzz.connect(filter); sub.connect(filter); filter.connect(amp).connect(out);
  wobble.connect(depth).connect(amp.gain);
  buzz.start(); sub.start(); wobble.start();
  return { buzz, sub, wobble, filter, amp, depth };
}

/** Glide the hum's pitch, brightness and loudness towards speed 0–1 from time t (numbers only, nothing new made). */
function setHum(h, speed, t) {
  const g = speed > 0.01 ? 0.03 + 0.07 * speed : 0;
  h.buzz.frequency.setTargetAtTime(55 + 120 * speed, t, 0.06);
  h.sub.frequency.setTargetAtTime(27.5 + 60 * speed, t, 0.06);
  h.wobble.frequency.setTargetAtTime(6 + 18 * speed, t, 0.06);
  h.filter.frequency.setTargetAtTime(300 + 1400 * speed, t, 0.06);
  h.amp.gain.setTargetAtTime(g, t, 0.06);
  h.depth.gain.setTargetAtTime(g * 0.3, t, 0.06);
}

let ac = null;              // the AudioContext, made on the first unlock()
let failed = false;         // Web Audio could not start: stay silent for good
let chain = null;           // { input, volume } of the live context
let humNodes = null;        // the motor hum, made the first time it is needed (false: it could not be made)
let humSpeed = 0;           // the speed the hum was last set to
let enabled = true;         // settings.sound
let volume = 1;             // settings.volume, 0.1–1
const lastPlayed = {};      // sound name (+ pitch) → context time it last started
let heard = 0;              // when something could last be heard (page clock, ms): the nap waits NAP seconds from then

/** The volume setting as a gain: squared, so the steps sound even to the ear; 0 when sound is off. */
const volumeGain = () => (enabled ? volume * volume : 0);

/**
 * Resume the context if the browser paused it (a background trip, a call on the iPad). Safe to call often.
 * Returns a promise that settles once it is running (or can't be).
 */
function wake() {
  if (!ac || !enabled || ac.state === 'running' || document.hidden) return Promise.resolve();
  return ac.resume().then(heardNow, e => RA.report('RA-A03', 'resume', e));
}

/** Something can be heard (or is about to be): the next nap waits NAP seconds from now. */
function heardNow() { heard = performance.now(); }

/** Checked every few seconds: nothing heard for NAP seconds and the motor hum quiet, so the context pauses. */
function napIfQuiet() {
  if (ac.state === 'running' && humSpeed < 0.01 && performance.now() - heard > NAP * 1000) ac.suspend().catch(() => {});
}

/** Pause sound while the game is in the background (saves battery); resume when it comes back. */
function onVisibility() {
  if (document.hidden) ac.suspend().catch(() => {});   // nothing to do if it is already paused
  else wake();
}

/**
 * Start sound. Call it inside a tap (iPad Safari only allows that). The first call makes the context;
 * later calls resume it if it was paused. If Web Audio can't start, logs RA-A03 and the game stays silent.
 * Returns a promise that settles when sound is ready: play the tap's own sound after it (Safari starts a little late).
 */
export function unlock() {
  if (ac) return wake();
  if (failed) return Promise.resolve();
  try {
    const Ctx = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Ctx) throw new Error('no Web Audio in this browser');
    ac = new Ctx({ latencyHint: 'interactive' });
    chain = buildChain(ac);
    chain.volume.gain.value = volumeGain();
    document.addEventListener('visibilitychange', onVisibility);
    // iPad Safari can leave the context paused after a phone call or the lock screen, and it naps when quiet: any later
    // touch resumes it (already as the finger goes down, so a tap's sound is ready by the time the tap is over)
    for (const type of ['pointerdown', 'pointerup']) addEventListener(type, wake, { passive: true });
    setInterval(napIfQuiet, 5000);
    return wake();
  } catch (e) { failed = true; ac = null; RA.report('RA-A03', '', e); return Promise.resolve(); }
}

/** Take the sound settings from the save (settings.sound, settings.volume). Call again after the menu changes them. */
export function apply(settings) {
  enabled = settings.sound;
  volume = settings.volume;
  if (!ac) return;
  chain.volume.gain.setTargetAtTime(volumeGain(), ac.currentTime, 0.02);
  wake();
}

/** True when a sound would really be heard now (started, running, sound on). */
const live = () => ac !== null && enabled && ac.state === 'running';

/**
 * The music's way in (src/core/music.js): { ac, input } – the context and the limiter's input, so music and sounds
 * share one limiter and one volume – while sound can be heard; null while it is silent, paused or napping.
 */
export const soundOut = () => (live() ? { ac, input: chain.input } : null);

/** Wake the sound (the music asks before it starts; resolves once it is running or can't be). */
export const wakeSound = () => wake();

/** The music plays: the nap waits (called while a song is scheduled, so the iPad only naps after it is over). */
export const keepAwake = () => heardNow();

/**
 * Play one sound from SOUNDS by name. gain (0–1) makes it quieter; pitch (Hz) is for sounds that take one ('note').
 * Does nothing when silent or not started; while the context naps it is woken and the sound plays once it is awake.
 */
export function play(name, gain = 1, pitch) {
  if (!ac || !enabled || !SOUNDS[name]) return;
  if (live()) sound(name, gain, pitch);
  else wake().then(() => { if (live()) sound(name, gain, pitch); });
}

/** Play a sound now (the context is running). */
function sound(name, gain, pitch) {
  heardNow();
  const t = ac.currentTime, key = pitch ? name + pitch : name;      // two different notes may sound together
  if (t - (lastPlayed[key] ?? -1) < REPEAT_GAP) return;
  lastPlayed[key] = t;
  RA.guard('RA-A03', name, () => {
    const voice = ac.createGain();
    voice.gain.value = gain;
    voice.connect(chain.input);
    SOUNDS[name].play(ac, voice, t + 0.005, pitch);
  });
}

/** The continuous motor hum. */
export const hum = {
  /** Speed 0–1 (0 = quiet). Cheap enough for every frame: small changes are skipped, nothing new is made. */
  set(speed) {
    speed = speed < 0 ? 0 : speed > 1 ? 1 : speed;
    if (!live()) { if (speed > 0.01) wake(); return; }
    if (Math.abs(speed - humSpeed) < 0.01) return;
    humNodes ??= RA.guard('RA-A03', 'hum', () => buildHum(ac, chain.input), false);
    if (!humNodes) return;
    humSpeed = speed;
    setHum(humNodes, speed, ac.currentTime);
    heardNow();                                       // the nap waits until the hum has been quiet for a while
  },
};

/**
 * Testing aid (the smoke test): render one recipe – or 'hum' at full speed – into an OfflineAudioContext, as it
 * leaves the recipe (before the limiter, so a sound that would lean on the limiter shows), with a little silence
 * after it. Returns a promise of the AudioBuffer.
 */
export function renderSound(name) {
  const seconds = name === 'hum' ? 0.6 : SOUNDS[name].len + 0.25;
  const oc = new OfflineAudioContext(1, Math.ceil(seconds * RATE), RATE);
  if (name === 'hum') setHum(buildHum(oc, oc.destination), 1, 0);
  else SOUNDS[name].play(oc, oc.destination, 0);
  return oc.startRendering();
}
