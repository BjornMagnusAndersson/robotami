// @ts-check
/* ---------------------------------------------------------------
   The score: turns a song written as text (src/core/songs.js) into
   plain number lists the music player reads one row at a time
   (src/core/music.js). Pure code: no sound, no browser, so the unit
   tests check every song here.

   A row is a 16th note: 16 rows make a bar of 4 beats. Each channel
   (kick, snare, hat, crash, bass, arp, pad, lead) gets one number per
   row of the whole song (its sections in order, see `order`):
     drums        how hard it is hit (0 = not hit); an open hat is a negative number
     bass, arp, lead   a note (MIDI number, 60 = middle C), HOLD (keep the note) or OFF (let it go)
     pad          NEW (play the row's chord), HOLD or OFF
   and every row knows its chord (an index into `chords`).
   Nothing is made while the song plays: it is all worked out here, once.
   --------------------------------------------------------------- */

export const ROWS_PER_BAR = 16;
export const ROWS_PER_BEAT = 4;
export const HOLD = 0;                    // keep whatever sounds (or the silence)
export const OFF = -1;                    // let the note go
export const NEW = 1;                     // the pad plays the row's chord
export const CHANNELS = ['kick', 'snare', 'hat', 'crash', 'bass', 'arp', 'pad', 'lead'];
const DRUMS = ['kick', 'snare', 'hat', 'crash'];
const HIT = { X: 1, x: 0.75, g: 0.4, '.': 0 };      // drum letters: accent, normal, ghost (soft), nothing
const OPEN_HAT = 'o';                              // an open hat (rings longer)
const PITCH = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
// chord qualities: the notes above the root, in semitones (the 4th note, if any, is what "7" plays in a pattern)
const QUALITY = {
  '': [0, 4, 7], m: [0, 3, 7], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], 7: [0, 4, 7, 10],
  sus4: [0, 5, 7], sus2: [0, 2, 7], add9: [0, 4, 7, 14], m6: [0, 3, 7, 9], '7sus4': [0, 5, 7, 10],
};
// the chord-relative digits of bass and arp patterns: chord note 1, 3, 5, 7 (the 4th note, or the octave), the
// octave, the ninth, and the fifth below the root
const DEGREE = { 1: q => q[0], 3: q => q[1], 5: q => q[2], 7: q => q[3] ?? 12, 8: () => 12, 9: () => 14, 0: q => q[2] - 12 };
const RANGE = { bass: 36, arp: 60, pad: 55 };     // where each part's chords sit: bass roots C2–B2, arp roots C4–B4 (+12 per octave), pad around G3–F#4

/** A note name ('C5', 'Bb4', 'F#3') as a MIDI number (C4 = 60), or NaN for anything else. */
export function midiOf(name) {
  const m = /^([A-G])(b|#)?(-?\d)$/.exec(name ?? '');
  if (!m) return NaN;
  return 12 * (Number(m[3]) + 1) + PITCH[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}

/** A MIDI number as Hz (A4 = 69 = 440 Hz). */
export const hzOf = midi => 440 * 2 ** ((midi - 69) / 12);

/** The nearest MIDI number to a pitch in Hz. */
export const midiOfHz = hz => Math.round(69 + 12 * Math.log2(hz / 440));

/**
 * A chord name ('C', 'Am', 'Bbmaj7', 'F#m7', 'G7sus4') as { name, root (0–11), tones (semitones above the root),
 * pad (its notes as MIDI numbers, packed close around the middle of the pad's range) }; null if it isn't one.
 */
export function chordOf(name) {
  const m = /^([A-G])(b|#)?(.*)$/.exec(name ?? '');
  if (!m || !Object.hasOwn(QUALITY, m[3])) return null;
  const root = (PITCH[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? 11 : 0)) % 12, tones = QUALITY[m[3]];
  const pad = tones.map(t => RANGE.pad + ((root + t - RANGE.pad) % 12 + 12) % 12).sort((a, b) => a - b);
  // two notes a semitone apart sound muddy this low: the lower one goes up an octave (A Bb D F → Bb D F A)
  for (let i = 0; i < pad.length - 1; i++) if (pad[i + 1] - pad[i] === 1) pad[i] += 12;
  pad.sort((a, b) => a - b);
  return { name, root, tones, pad };
}

/**
 * The tokens of one pattern string, bar by bar: bars are split by '|'; a bar with spaces is split at the spaces
 * ('C5 - . E5'), one without is one token per letter ('x...x...'). Returns a list of bars, each a list of tokens.
 */
export function barsOf(pattern) {
  return pattern.split('|').map(bar => bar.trim()).map(bar => (bar.includes(' ') ? bar.split(/\s+/) : [...bar]));
}

/**
 * A song's sections with everything filled in: a section with `from` starts as a copy of that section (and so on),
 * its own fields win. Returns { name: section }.
 */
function sectionsOf(song) {
  const out = {};
  /** The section named n, with the sections it comes from folded in. */
  const resolve = (n, seen = 0) => {
    const s = song.sections[n];
    if (!s) throw new Error(`no section ${n}`);
    if (seen > 8) throw new Error(`section ${n} comes from itself`);
    return s.from ? { ...resolve(s.from, seen + 1), ...s, from: undefined } : s;
  };
  for (const n of Object.keys(song.sections)) out[n] = resolve(n);
  return out;
}

/**
 * Work a song out into rows (see the top of this file). Throws an Error saying what is wrong when the song can't be
 * read (the unit test calls this for every song). Returns { rows, loopRow, rowsPerBeat, bpm, level, chords,
 * chord (chord index per row), sections (start row per section played), ch: { channel: numbers per row }, end }.
 */
export function compile(song) {
  const sections = sectionsOf(song), order = song.order.split(/\s+/);
  const rows = order.reduce((n, name) => n + (sections[name]?.bars ?? 0) * ROWS_PER_BAR, 0);
  if (!rows) throw new Error('the song has no bars');
  const ch = {}, chords = [], chordIndex = new Map(), chord = new Uint8Array(rows), starts = [];
  for (const c of CHANNELS) ch[c] = DRUMS.includes(c) ? new Float32Array(rows) : new Int16Array(rows);
  /** The index of a chord in the song's chord list (added the first time it is used). */
  const chordId = name => {
    if (!chordIndex.has(name)) {
      const c = chordOf(name);
      if (!c) throw new Error(`unknown chord ${name}`);
      chordIndex.set(name, chords.length);
      chords.push(c);
    }
    return chordIndex.get(name);
  };

  let at = 0;
  for (const name of order) {
    const s = sections[name];
    if (!s) throw new Error(`unknown section ${name} in order`);
    const length = s.bars * ROWS_PER_BAR;
    starts.push({ name, row: at });
    // the chords, spread evenly over the section
    const names = s.chords.split(/\s+/);
    if (length % names.length) throw new Error(`section ${name}: ${names.length} chords don't fit ${s.bars} bars`);
    names.forEach((c, i) => chord.fill(chordId(c), at + i * length / names.length, at + (i + 1) * length / names.length));
    for (const c of CHANNELS) if (s[c]) fill(c, s[c], at, length, name);
    at += length;
  }

  /** Write channel c's pattern into its rows from `start` for `length` rows (the pattern's bars repeat as needed). */
  function fill(c, pattern, start, length, name) {
    const bars = barsOf(pattern);
    let last = OFF;                                     // what the channel did last: a note, or OFF (silent)
    for (let r = 0; r < length; r++) {
      const bar = bars[Math.floor(r / ROWS_PER_BAR) % bars.length];
      if (bar.length !== ROWS_PER_BAR) throw new Error(`section ${name}, ${c}: a bar has ${bar.length} steps, not ${ROWS_PER_BAR}`);
      const token = bar[r % ROWS_PER_BAR], row = start + r, where = `section ${name}, ${c}, step ${r + 1}: '${token}'`;
      if (DRUMS.includes(c)) {
        if (c === 'hat' && token === OPEN_HAT) ch[c][row] = -HIT.x;
        else if (Object.hasOwn(HIT, token)) ch[c][row] = HIT[token];
        else throw new Error(where);
        continue;
      }
      // a rest ends the note on its first row only; rests after it, and holds, change nothing
      let v;
      if (token === '-') v = HOLD;
      else if (token === '.') v = last === OFF ? HOLD : OFF;
      else if (c === 'pad') { if (token !== 'x') throw new Error(where); v = NEW; }
      else if (c === 'lead') v = midiOf(token);
      else {
        const q = chords[chord[row]], degree = DEGREE[token];
        if (!degree) throw new Error(where);
        v = RANGE[c] + (song.shift?.[c] ?? 0) + q.root + degree(q.tones);
      }
      if (Number.isNaN(v)) throw new Error(where);
      if (v === OFF || v > 0) last = v;
      ch[c][row] = v;
    }
  }

  const loopStart = starts[song.loop ?? 0];
  if (!loopStart) throw new Error(`no section ${song.loop} in order to loop back to`);
  const end = song.end && { chord: chordOf(song.end.chord), lead: song.end.lead ? midiOf(song.end.lead) : 0 };
  if (song.end && !end.chord) throw new Error(`unknown end chord ${song.end.chord}`);
  if (end && Number.isNaN(end.lead)) throw new Error(`unknown end note ${song.end.lead}`);
  return {
    rows, loopRow: loopStart.row, rowsPerBeat: ROWS_PER_BEAT, bpm: song.bpm, level: song.level ?? 1, soft: song.soft === true,
    chords, chord, sections: starts, ch, end,
  };
}

/** Which row of the song plays at position p (rows since it started): after the end it goes round from loopRow. */
export function rowAt(score, p) {
  return p < score.rows ? p : score.loopRow + (p - score.loopRow) % (score.rows - score.loopRow);
}

/** How many rows `rounds` times through the song take: the whole song once, then from loopRow again each time. */
export function roundRows(score, rounds) {
  return score.rows + (rounds - 1) * (score.rows - score.loopRow);
}

/**
 * A note to sing with a lead note (MIDI) over a chord: the highest note of the chord at least a minor third (3
 * semitones) under it, so the two always sound like they belong to the chord.
 */
export function harmonyFor(chord, lead) {
  let best = 0;
  for (const t of chord.tones) {
    let n = lead - 3 - (((lead - 3 - chord.root - t) % 12) + 12) % 12;   // the highest note of this pitch at least 3 below
    if (n > best) best = n;
  }
  return best;
}

/**
 * Keep a song in time with the game (music follows the game, never the other way round). clock = { anchor, drift }:
 * anchor = the audio time of the song's position 0; want = what the anchor should be from the game's position now.
 * Small differences (the frame's jitter) are smoothed and slid out slowly (at most 1 ms per frame); one of half a
 * beat or more that lasts (the game paused or ran slow) is put right in whole beats of beatSec, so the beat keeps its
 * place, and the rest slides. Changes clock.
 */
export function follow(clock, want, beatSec) {
  const off = want - clock.anchor, jump = Math.round(off / beatSec) * beatSec;
  clock.drift += (off - clock.drift) * 0.1;
  if (jump && Math.abs(clock.drift) > 0.1) {
    clock.anchor += jump;
    clock.drift = off - jump;
  } else if (Math.abs(clock.drift) > 0.015) {
    const slide = Math.sign(clock.drift) * Math.min(Math.abs(clock.drift), 0.001);
    clock.anchor += slide;
    clock.drift -= slide;
  }
}
