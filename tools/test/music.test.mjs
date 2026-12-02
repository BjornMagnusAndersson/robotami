/* Unit tests for the music as data: the songs (src/core/songs.js) read by the score (src/core/score.js), the way a
   dance's song keeps in step with the game, the robot's harmony notes, and the measuring tools (tools/audio-check.mjs)
   on signals whose answers are known. The music itself is rendered and measured in real Chrome (tools/smoke.mjs). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compile, chordOf, midiOf, hzOf, midiOfHz, rowAt, roundRows, harmonyFor, follow, barsOf, CHANNELS, ROWS_PER_BAR, NEW, OFF } from '../../src/core/score.js';
import { SONGS, PLACE_SONGS } from '../../src/core/songs.js';
import { DANCES } from '../../src/logic/dances.js';
import { NOTES } from '../../src/core/sound.js';
import { peak, loudness, bands, onsets, wav } from '../audio-check.mjs';

const RATE = 44100;
const STEP = 1 / 60;                        // a physics step (src/sim/world.js)

/** True when note (MIDI) rubs against the chord: a semitone above one of its notes (a minor ninth: the note to avoid). */
const rubs = (chord, note) => chord.tones.some(t => (((note - chord.root - t - 1) % 12) + 12) % 12 === 0);

test('note names, chords and pitches read right', () => {
  assert.equal(midiOf('C4'), 60);
  assert.equal(midiOf('A4'), 69);
  assert.equal(midiOf('Bb3'), 58);
  assert.equal(midiOf('F#5'), 78);
  assert.ok(Number.isNaN(midiOf('H2')) && Number.isNaN(midiOf('C')));
  assert.ok(Math.abs(hzOf(69) - 440) < 1e-9);
  for (const [name, hz] of Object.entries(NOTES)) assert.equal(midiOfHz(hz), midiOf(name), name);
  assert.deepEqual(chordOf('Am').tones, [0, 3, 7]);
  assert.equal(chordOf('Bbmaj7').root, 10);
  assert.deepEqual(chordOf('Bbmaj7').pad, [58, 62, 65, 69], 'no muddy semitone low in the pad');
  assert.equal(chordOf('Hm'), null);
  assert.equal(chordOf('Cdim'), null);
  assert.deepEqual(barsOf('x...|x.x.'), [['x', '.', '.', '.'], ['x', '.', 'x', '.']]);
  assert.deepEqual(barsOf('C5 - . E5'), [['C5', '-', '.', 'E5']]);
});

for (const [key, song] of Object.entries(SONGS)) {
  test(`song ${key}: every bar reads, every note is in its range and the song ends on a chord`, () => {
    const s = compile(song);
    assert.ok(s.rows % ROWS_PER_BAR === 0 && s.rows > 0, 'whole bars');
    assert.ok(s.loopRow >= 0 && s.loopRow < s.rows && s.loopRow % ROWS_PER_BAR === 0, 'it goes round from a bar line');
    assert.ok(s.end?.chord, 'an end chord');
    assert.ok(song.bpm >= 80 && song.bpm <= 140, `a tempo between 80 and 140 (${song.bpm})`);
    const ranges = { bass: [36, 62], arp: [55, 100], lead: [55, 96] };
    for (const [c, [lo, hi]] of Object.entries(ranges)) {
      for (const v of s.ch[c]) if (v > 0) assert.ok(v >= lo && v <= hi, `${c} note ${v} in ${lo}–${hi}`);
    }
    for (const c of s.chords) for (const n of c.pad) assert.ok(n >= 55 && n <= 80, `pad note ${n} of ${c.name}`);
    // a held note or chord always has something to hold, and something is played at all
    assert.ok(s.ch.kick.some(v => v) || s.ch.arp.some(v => v > 0), 'it has a beat or an arp');
    assert.ok(s.ch.pad.includes(NEW), 'it has chords');
  });

  test(`song ${key}: its tune never rubs against its chords`, () => {
    const s = compile(song);
    s.ch.lead.forEach((v, r) => { if (v > 0) assert.ok(!rubs(s.chords[s.chord[r]], v), `lead note ${v} on ${s.chords[s.chord[r]].name} (row ${r})`); });
    if (s.end.lead) assert.ok(!rubs(s.end.chord, s.end.lead), 'the last note fits the last chord');
  });
}

test('every place with music and every dance has a song; a dance\'s song has no tune of its own', () => {
  for (const key of Object.values(PLACE_SONGS)) {
    const s = compile(SONGS[key]), seconds = roundRows(s, SONGS[key].rounds) * 15 / SONGS[key].bpm;
    assert.ok(seconds > 60 && seconds < 150, `${key} plays 1 to 2½ minutes, then rests (${seconds.toFixed(0)} s)`);
  }
  for (const dance of DANCES) {
    const song = SONGS[dance.id];
    assert.ok(song, `a song for ${dance.id}`);
    assert.ok(Math.abs(song.bpm - 3600 / dance.beat) < 1e-9, 'its tempo is the dance\'s beat');
    assert.ok(!compile(song).ch.lead.some(v => v > 0), 'the robot plays the tune');
  }
});

test('every note a robot can beep fits every chord of every dance song, and its harmony is a chord note under it', () => {
  for (const dance of DANCES) {
    const s = compile(SONGS[dance.id]), used = new Set();
    // the notes this dance really plays
    (function walk(blocks) { for (const b of blocks) { if (b.b === 'beep') used.add(b.note); if (b.body) walk(b.body); } })(dance.blocks);
    for (const c of [...s.chords, s.end.chord]) {
      for (const name of used) assert.ok(!rubs(c, midiOf(name)), `${dance.id}: ${name} on ${c.name}`);
      for (const name of Object.keys(NOTES)) {
        const lead = midiOf(name), h = harmonyFor(c, lead);
        assert.ok(lead - h >= 3 && lead - h <= 12, `${name} on ${c.name}: harmony ${h} 3–12 semitones under`);
        assert.ok(c.tones.some(t => (h - c.root - t) % 12 === 0), `${name} on ${c.name}: harmony ${h} is a note of the chord`);
      }
    }
  }
});

test('the rows go round from the loop point; rounds count the intro once', () => {
  const s = compile(SONGS.hall);
  assert.equal(rowAt(s, 5), 5);
  assert.equal(rowAt(s, s.rows), s.loopRow);
  assert.equal(rowAt(s, s.rows + (s.rows - s.loopRow)), s.loopRow);
  assert.equal(roundRows(s, 1), s.rows);
  assert.equal(roundRows(s, 3), s.rows + 2 * (s.rows - s.loopRow));
});

test('a song that can\'t be read says why', () => {
  const bad = (sections, msg) => assert.throws(() => compile({ bpm: 100, order: 'A', sections, end: { chord: 'C' } }), msg);
  bad({ A: { bars: 1, chords: 'C', kick: 'x...' } }, /4 steps/);
  bad({ A: { bars: 1, chords: 'Q' } }, /unknown chord/);
  bad({ A: { bars: 1, chords: 'C', bass: '1.4.1.4.1.4.1.4.' } }, /'4'/);
  bad({ A: { bars: 1, chords: 'C', lead: 'C5 - - - H5 - - - C5 - - - C5 - - -' } }, /H5/);
  bad({ A: { bars: 1, chords: 'C Am F' } }, /don't fit/);
  bad({ A: { from: 'A', bars: 1, chords: 'C' } }, /itself/);
});

test('rests let a note go once; holds keep it', () => {
  const s = compile({ bpm: 100, order: 'A', end: { chord: 'C' }, sections: { A: { bars: 1, chords: 'C', bass: '1-..8...........', pad: 'x---....x-------' } } });
  assert.deepEqual([...s.ch.bass.slice(0, 6)], [36, 0, OFF, 0, 48, OFF]);
  assert.deepEqual([...s.ch.pad.slice(0, 9)], [NEW, 0, 0, 0, OFF, 0, 0, 0, NEW]);
});

test('a dance\'s song follows the game: jitter is smoothed, a pause is put right in whole beats', () => {
  const beatSec = 32 * STEP, clock = { anchor: 10, drift: 0 };
  // the frames come with ±8 ms of jitter: the song stays within 10 ms of where it began
  for (let f = 0; f < 600; f++) {
    follow(clock, 10 + 0.008 * Math.sin(f * 1.7), beatSec);
    assert.ok(Math.abs(clock.anchor - 10) < 0.01, `frame ${f}: ${clock.anchor}`);
  }
  // the game was held up for 1.3 s: the song waits whole beats (here 2 = 1.07 s), then slides the rest
  for (let f = 0; f < 5; f++) follow(clock, 11.3, beatSec);
  assert.ok(Math.abs(clock.anchor - (10 + 2 * beatSec)) < 0.01, `jumped two beats (${clock.anchor - 10})`);
  for (let f = 0; f < 600; f++) follow(clock, 11.3, beatSec);
  assert.ok(Math.abs(clock.anchor - 11.3) < 0.02, `then caught up (${clock.anchor})`);
});

/** A sine of f Hz with this peak, `seconds` long, as a Float32Array. */
const sine = (f, amp, seconds) => Float32Array.from({ length: Math.round(seconds * RATE) }, (_, i) => amp * Math.sin(2 * Math.PI * f * i / RATE));

test('the measuring tools give the known answers', () => {
  // BS.1770: a 1 kHz sine with a peak of −20 dBFS in both channels measures −20 LUFS (−23 in one channel)
  const s = sine(1000, 0.1, 5);
  assert.ok(Math.abs(loudness([s, s], RATE) + 20) < 0.1, `stereo ${loudness([s, s], RATE)}`);
  assert.ok(Math.abs(loudness([s, new Float32Array(s.length)], RATE) + 23.01) < 0.1, 'one channel');
  assert.equal(loudness([new Float32Array(RATE)], RATE), -Infinity);
  assert.ok(Math.abs(peak([s]) - 0.1) < 1e-4);
  const low = bands([sine(80, 0.5, 2)], RATE), high = bands([sine(6000, 0.5, 2)], RATE), mid = bands([sine(700, 0.5, 2)], RATE);
  assert.ok(low.low > 0.9 && mid.mid > 0.9 && high.high > 0.9, `${JSON.stringify({ low, mid, high })}`);
  // two clicks, 0.5 s apart
  const clicks = new Float32Array(RATE);
  clicks.fill(0.5, 1000, 1100); clicks.fill(0.5, 1000 + RATE / 2, 1100 + RATE / 2);
  assert.deepEqual(onsets(clicks, RATE).map(t => Math.round(t * RATE)), [1000, 1000 + RATE / 2]);
  const file = wav([s, s], RATE);
  assert.equal(String.fromCharCode(...file.slice(0, 4)), 'RIFF');
  assert.equal(file.length, 44 + s.length * 4);
});

test('every channel name the songs use is one the band plays', () => {
  for (const song of Object.values(SONGS)) {
    for (const section of Object.values(song.sections)) {
      for (const k of Object.keys(section)) assert.ok(['bars', 'chords', 'from', ...CHANNELS].includes(k), `unknown field ${k}`);
    }
  }
});
