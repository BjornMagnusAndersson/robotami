// @ts-check
/* ---------------------------------------------------------------
   The band: a small 80s synth band made of Web Audio nodes, for the
   music player (src/core/music.js). No sound files.

     kick    a sine that drops from 260 to 52 Hz, with a tiny click on top
     snare   a burst of noise and a short low "body" tone, sent into a
             gated reverb (a big room cut off short: the 80s snare)
     hat     high noise, short (closed) or ringing (open); crash: longer
     bass    saw + square through a lowpass that opens on every note
             (the iPad's small speakers hear its overtones, so keep them)
     pad     four voices of two slightly detuned saws, a slow-moving
             lowpass, soft attack, glides from chord to chord
     arp     a thin 12.5 % pulse, plucked (the chiptune sound)
     lead    a 25 % pulse + a saw, delayed vibrato, glide between tied notes
     harmony a square a little under the lead (the robot's second voice)
   Every voice is made ONCE when a song starts and stays: a note only
   moves numbers on it (pitch, loudness, filter), like a chip's fixed
   channels. Loudness and filters always glide (setTargetAtTime), never
   jump, so nothing clicks. The lead, harmony and arp feed an echo (a
   dotted-8th delay); the kick briefly ducks the bass and the pad (the
   synthwave "pump").
   The band plays into any audio context: the game's, or an
   OfflineAudioContext for the tests and the listening files.
   --------------------------------------------------------------- */
import { noiseBuffer } from './sound.js';
import { hzOf } from './score.js';

// how each voice sounds: loudness peaks, envelope times (seconds; time constants of the glides), filter Hz
const MIX = {
  master: 0.56,                                            // the whole band (the mix below sums to about twice the room it may use)
  kick: { peak: 0.5, decay: 0.07, click: 0.08 },
  snare: { peak: 0.26, decay: 0.065, body: 0.13, room: 0.35 },
  hat: { peak: 0.18, closed: 0.02, open: 0.1 },
  crash: { peak: 0.13, decay: 0.55 },
  bass: { peak: 0.13, sustain: 0.55, decay: 0.12, release: 0.03, cutoff: 260, sweep: 1500, sweepDecay: 0.09 },
  pad: { peak: 0.05, attack: 0.09, release: 0.3, glide: 0.03, cutoff: 1700, wobble: 500 },
  arp: { peak: 0.1, decay: 0.07, pan: -0.35, echo: 0.45 },
  lead: { peak: 0.17, sustain: 0.7, decay: 0.25, release: 0.07, glide: 0.025, vibrato: 0.006, echo: 0.4, pan: 0.1 },
  robot: { decay: 0.4 },                                   // the robot's own notes fade by themselves (no "let go" from the dance)
  harmony: { peak: 0.07, decay: 0.35, echo: 0.3 },
  echo: { feedback: 0.32, tone: 2800, wet: 0.5, pan: 0.3 },
  duck: { depth: 0.4 },
};

const pulses = new WeakMap();   // per audio context: duty → its pulse wave

/** A pulse wave (on for `duty` of each cycle, e.g. 0.125 or 0.25) for this context, made once. */
function pulseWave(ac, duty) {
  let waves = pulses.get(ac);
  if (!waves) pulses.set(ac, waves = {});
  if (!waves[duty]) {
    const n = 64, re = new Float32Array(n), im = new Float32Array(n);
    for (let k = 1; k < n; k++) {
      re[k] = Math.sin(2 * Math.PI * k * duty) / (Math.PI * k);
      im[k] = (1 - Math.cos(2 * Math.PI * k * duty)) / (Math.PI * k);
    }
    waves[duty] = ac.createPeriodicWave(re, im);
  }
  return waves[duty];
}

const rooms = new WeakMap();    // per audio context: the gated reverb's room

/** The gated reverb's sound of a room: 0.26 s of noise that stays loud and is then cut off (stereo, made once per context). */
function gatedRoom(ac) {
  let buf = rooms.get(ac);
  if (!buf) {
    const len = Math.round(ac.sampleRate * 0.26), scale = 1.2 / Math.sqrt(len);
    buf = ac.createBuffer(2, len, ac.sampleRate);
    let x = 0x51ed27;
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) {
        x = (x * 1103515245 + 12345) >>> 0;
        const k = i / len, shape = k < 0.85 ? 1 - 0.4 * k : (1 - k) / 0.15 * 0.66;   // nearly flat, then a quick cut
        d[i] = (x / 2147483648 - 1) * shape * scale;
      }
    }
    rooms.set(ac, buf);
  }
  return buf;
}

/** Glide an audio setting to value from time t (tau = how quickly, in seconds): smooth, so it never clicks. */
const to = (param, value, t, tau) => param.setTargetAtTime(value, t, tau);

/** A stereo panner at pan (−1 left … 1 right), or a plain pass-through where the browser has none. */
function panner(ac, pan) {
  if (!ac.createStereoPanner) return ac.createGain();
  const p = ac.createStereoPanner();
  p.pan.value = pan;
  return p;
}

/** A filter of this type at freq Hz with sharpness q. */
function filter(ac, type, freq, q = 0.7) {
  const f = ac.createBiquadFilter();
  f.type = type; f.frequency.value = freq; f.Q.value = q;
  return f;
}

/** A gain node starting at value. */
function gain(ac, value = 0) {
  const g = ac.createGain();
  g.gain.value = value;
  return g;
}

/** An oscillator of a built-in type ('sine', 'sawtooth', …) or a pulse duty (a number), detuned by cents. */
function osc(ac, type, cents = 0) {
  const o = ac.createOscillator();
  if (typeof type === 'number') o.setPeriodicWave(pulseWave(ac, type)); else o.type = type;
  o.detune.value = cents;
  return o;
}

/**
 * Make the band in context ac, playing into node dest. beatSec = the length of a beat (for the echo and the pump),
 * start = when its voices start (they are silent until a note), soft = a gentle lead for calm songs (a round, hollow
 * square through a low filter instead of the bright pulse + saw – held high notes don't whine). Returns the band: one
 * function per voice (below), level(t, value) for the whole band's loudness, and stop(t).
 */
export function createBand(ac, dest, { beatSec, start = ac.currentTime, soft = false }) {
  const sources = [];                                      // everything that must be started and stopped
  /** Remember a source node and return it. */
  const keep = node => { sources.push(node); return node; };
  const out = gain(ac, 1), master = gain(ac, MIX.master), duck = gain(ac, 1);
  out.connect(master).connect(dest);
  duck.connect(out);

  // the echo: a dotted 8th, each repeat a little darker
  const delay = ac.createDelay(2), feedback = gain(ac, MIX.echo.feedback), wet = gain(ac, MIX.echo.wet), echoIn = gain(ac, 1);
  delay.delayTime.value = beatSec * 0.75;
  echoIn.connect(delay).connect(filter(ac, 'lowpass', MIX.echo.tone)).connect(feedback).connect(delay);
  delay.connect(wet).connect(panner(ac, MIX.echo.pan)).connect(out);
  /** A send of a voice into the echo, this loud. */
  const send = (node, amount) => node.connect(gain(ac, amount)).connect(echoIn);

  // one stream of noise feeds every drum that needs it
  const noise = keep(ac.createBufferSource());
  noise.buffer = noiseBuffer(ac);
  noise.loop = true;

  // drums
  const kick = keep(osc(ac, 'sine')), kickAmp = gain(ac), click = gain(ac);
  kick.connect(kickAmp).connect(out);
  noise.connect(filter(ac, 'bandpass', 1400, 1)).connect(click).connect(out);
  const snareAmp = gain(ac), body = keep(osc(ac, 'triangle')), bodyAmp = gain(ac), room = ac.createConvolver();
  noise.connect(filter(ac, 'bandpass', 3200, 0.5)).connect(snareAmp).connect(out);
  body.connect(bodyAmp).connect(out);
  room.normalize = false;
  room.buffer = gatedRoom(ac);
  snareAmp.connect(gain(ac, MIX.snare.room)).connect(room).connect(out);
  const hatAmp = gain(ac), crashAmp = gain(ac);
  noise.connect(filter(ac, 'highpass', 7500)).connect(hatAmp).connect(panner(ac, 0.25)).connect(out);
  noise.connect(filter(ac, 'highpass', 3500)).connect(crashAmp).connect(panner(ac, -0.2)).connect(out);

  // bass: saw + square, one lowpass that opens on each note
  const bassA = keep(osc(ac, 'sawtooth')), bassB = keep(osc(ac, 0.5, 6)), bassFilter = filter(ac, 'lowpass', MIX.bass.cutoff, 4);
  const bassAmp = gain(ac);
  bassA.connect(bassFilter); bassB.connect(bassFilter);
  bassFilter.connect(bassAmp).connect(duck);

  // pad: four voices (left, right, left, right) through one slowly moving lowpass
  const padFilter = filter(ac, 'lowpass', MIX.pad.cutoff, 1), padAmp = gain(ac), padVoices = [];
  const wobble = keep(osc(ac, 'sine')), wobbleDepth = gain(ac, MIX.pad.wobble);
  wobble.frequency.value = 0.11;
  wobble.connect(wobbleDepth).connect(padFilter.frequency);
  const sides = [panner(ac, -0.45), panner(ac, 0.45)];
  for (const side of sides) side.connect(padFilter);
  for (let v = 0; v < 4; v++) {
    for (const cents of [-9, 9]) {
      const o = keep(osc(ac, 'sawtooth', cents + v * 2));
      o.connect(sides[v % 2]);
      padVoices.push(o);
    }
  }
  padFilter.connect(padAmp).connect(duck);

  // arp: a thin pluck on the left, into the echo
  const arpOsc = keep(osc(ac, 0.125)), arpAmp = gain(ac);
  arpOsc.connect(arpAmp).connect(panner(ac, MIX.arp.pan)).connect(out);
  send(arpAmp, MIX.arp.echo);

  // lead: pulse + saw, delayed vibrato, into the echo (soft: a hollow square alone, filtered low)
  const leadA = keep(osc(ac, soft ? 0.5 : 0.25)), leadB = keep(osc(ac, 'sawtooth', 8)), leadMix = gain(ac, soft ? 0 : 0.35);
  const leadFilter = filter(ac, 'lowpass', soft ? 1400 : 5000), leadPeak = MIX.lead.peak * (soft ? 0.7 : 1);   // soft sits back
  const leadAmp = gain(ac), vibrato = keep(osc(ac, 'sine')), vibratoDepth = gain(ac);
  vibrato.frequency.value = 5.6;
  vibrato.connect(vibratoDepth);
  vibratoDepth.connect(leadA.frequency); vibratoDepth.connect(leadB.frequency);
  leadA.connect(leadFilter); leadB.connect(leadMix).connect(leadFilter);
  leadFilter.connect(leadAmp).connect(panner(ac, MIX.lead.pan)).connect(out);
  send(leadAmp, MIX.lead.echo);

  // harmony: a soft square under the lead
  const harmOsc = keep(osc(ac, 0.5)), harmAmp = gain(ac);
  harmOsc.connect(filter(ac, 'lowpass', 2400)).connect(harmAmp).connect(panner(ac, -0.15)).connect(out);
  send(harmAmp, MIX.harmony.echo);

  for (const s of sources) s.start(start);

  /** Set an oscillator's pitch to a MIDI note at t: gliding there when glide > 0, else at once. */
  const pitch = (o, midi, t, glide) => (glide ? to(o.frequency, hzOf(midi), t, glide) : o.frequency.setValueAtTime(hzOf(midi), t));

  return /** @satisfies {Sealed} */ ({
    /** The kick at time t, v = how hard (0–1); it also ducks the bass and the pad for a moment. */
    kick(t, v) {
      kick.frequency.setValueAtTime(260, t);
      kick.frequency.exponentialRampToValueAtTime(110, t + 0.015);
      kick.frequency.exponentialRampToValueAtTime(52, t + 0.11);
      to(kickAmp.gain, MIX.kick.peak * v, t, 0.0015);
      to(kickAmp.gain, 0, t + 0.02, MIX.kick.decay);
      to(click.gain, MIX.kick.click * v, t, 0.0005);
      to(click.gain, 0, t + 0.002, 0.004);
      to(duck.gain, 1 - MIX.duck.depth * v, t, 0.004);
      to(duck.gain, 1, t + 0.03, beatSec * 0.22);
    },
    /** The snare at t (v = how hard): noise, a low body tone and the gated room. */
    snare(t, v) {
      body.frequency.setValueAtTime(230, t);
      body.frequency.exponentialRampToValueAtTime(170, t + 0.05);
      to(snareAmp.gain, MIX.snare.peak * v, t, 0.001);
      to(snareAmp.gain, 0, t + 0.005, MIX.snare.decay);
      to(bodyAmp.gain, MIX.snare.body * v, t, 0.001);
      to(bodyAmp.gain, 0, t + 0.004, 0.04);
    },
    /** A hat at t: v > 0 closed (short), v < 0 open (rings). */
    hat(t, v) {
      to(hatAmp.gain, MIX.hat.peak * Math.abs(v), t, 0.0005);
      to(hatAmp.gain, 0, t + 0.002, v < 0 ? MIX.hat.open : MIX.hat.closed);
    },
    /** The crash cymbal at t. */
    crash(t, v) {
      to(crashAmp.gain, MIX.crash.peak * v, t, 0.001);
      to(crashAmp.gain, 0, t + 0.01, MIX.crash.decay);
    },
    /** A bass note (MIDI) at t: it plucks the filter open and settles. */
    bass(t, midi) {
      pitch(bassA, midi, t, 0); pitch(bassB, midi, t, 0);
      to(bassAmp.gain, MIX.bass.peak, t, 0.002);
      to(bassAmp.gain, MIX.bass.peak * MIX.bass.sustain, t + 0.01, MIX.bass.decay);
      to(bassFilter.frequency, MIX.bass.cutoff + MIX.bass.sweep, t, 0.002);
      to(bassFilter.frequency, MIX.bass.cutoff, t + 0.006, MIX.bass.sweepDecay);
    },
    /** Let the bass note go at t. */
    bassOff(t) { to(bassAmp.gain, 0, t, MIX.bass.release); },
    /** The pad plays these MIDI notes from t (3 or 4; a triad doubles its root an octave up), gliding from the last chord. */
    pad(t, notes) {
      for (let v = 0; v < 4; v++) {
        const n = notes[v] ?? notes[0] + 12;
        pitch(padVoices[v * 2], n, t, MIX.pad.glide); pitch(padVoices[v * 2 + 1], n, t, MIX.pad.glide);
      }
      to(padAmp.gain, MIX.pad.peak, t, MIX.pad.attack);
    },
    /** The pad fades away from t. */
    padOff(t) { to(padAmp.gain, 0, t, MIX.pad.release); },
    /** One arp pluck (MIDI) at t. */
    arp(t, midi) {
      pitch(arpOsc, midi, t, 0);
      to(arpAmp.gain, MIX.arp.peak, t, 0.001);
      to(arpAmp.gain, 0, t + 0.004, MIX.arp.decay);
    },
    /**
     * A lead note (MIDI) at t. legato = the last note still sounds: glide to this one. fade = the note dies away by
     * itself (the robot's notes) instead of holding until leadOff.
     */
    lead(t, midi, legato, fade = false) {
      pitch(leadA, midi, t, legato ? MIX.lead.glide : 0); pitch(leadB, midi, t, legato ? MIX.lead.glide : 0);
      if (!legato) to(leadAmp.gain, leadPeak, t, 0.003);
      to(leadAmp.gain, fade ? 0 : leadPeak * MIX.lead.sustain, t + 0.015, fade ? MIX.robot.decay : MIX.lead.decay);
      to(vibratoDepth.gain, 0, t, 0.01);
      to(vibratoDepth.gain, hzOf(midi) * MIX.lead.vibrato, t + 0.2, 0.1);
    },
    /** Let the lead note go at t. */
    leadOff(t) {
      to(leadAmp.gain, 0, t, MIX.lead.release);
      to(vibratoDepth.gain, 0, t, 0.05);
    },
    /** A harmony note (MIDI) at t: it fades by itself. */
    harmony(t, midi) {
      pitch(harmOsc, midi, t, 0);
      to(harmAmp.gain, MIX.harmony.peak, t, 0.003);
      to(harmAmp.gain, 0, t + 0.015, MIX.harmony.decay);
    },
    /** Glide the whole band's loudness to value from t (tau seconds). */
    level(t, value, tau = 0.05) { to(out.gain, value, t, tau); },
    /** Stop every voice at t (fade it first with level). Nodes free themselves once stopped and let go. */
    stop(t) {
      for (const s of sources) s.stop(t);
      sources[0].onended = () => master.disconnect();     // the whole band is cut loose from the music
    },
  });
}
