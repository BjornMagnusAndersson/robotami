// @ts-check
/* ---------------------------------------------------------------
   The music player. It plays the songs (src/core/songs.js, read by
   src/core/score.js) on the synth band (src/core/band.js), into the
   same limiter and volume as every sound (src/core/sound.js), with its
   own on/off and loudness (settings.music, settings.musicVolume).

   What plays when:
   - each place has its music (the workshop radio, the test hall's
     tune): it plays a few rounds when he comes in, ends on its last
     chord, then rests; after REST seconds the next touch brings it back
     (a tune that never stops gets tiresome, and a quiet iPad naps:
     the audio nap of sound.js only happens while no song plays);
   - a dance has its own song, in step with the robot (below);
   - a fanfare (the robot assembled, a gift out of the crate) plays over
     the place's music, which steps back while it lasts.

   Scheduling ahead (the "two clocks" way): a timer every TIMER ms puts
   the notes of the next AHEAD seconds on the audio clock, row by row
   (a row is a 16th note), so the timing is exact even when a frame is
   late. While the sound is paused (in the background, or napping) the
   audio clock stands still and so does the music.

   A dance's song follows the game (never the other way round: the
   simulation doesn't know music exists). The test hall tells it every
   frame how far the dance has come in physics steps (follow); the song
   keeps its position 0 at the audio time that matches, plus LATE (a
   little later than the picture, so notes made during a frame still
   land on the grid). The robot's beeps (lead) become the band's lead,
   with a harmony note under it from the song's chord. When the dance
   ends (end) the song plays its last chord on the next beat.
   --------------------------------------------------------------- */
import { compile, rowAt, roundRows, harmonyFor, follow as keepTime, midiOfHz, OFF, NEW, ROWS_PER_BEAT } from './score.js';
import { SONGS, PLACE_SONGS } from './songs.js';
import { createBand } from './band.js';
import { soundOut, wakeSound, keepAwake } from './sound.js';

const AHEAD = 0.15;          // seconds of music put on the audio clock ahead of time
const TIMER = 40;            // ms between two runs of the scheduler
const LATE = 0.06;           // a dance's music plays this many seconds after the picture (room for the frame's jitter)
const FADE = 0.12;           // how quickly a song that is cut off fades (time constant, seconds)
const REST = 90;             // seconds of quiet after a place's music before a touch may bring it back
const DIP = 0.35;            // the place's music this loud while a fanfare plays
const RING = 3;              // beats the last chord rings, then …
const TAIL = 1.6;            // … seconds until it is silent and the band is let go

const scores = {};           // song key → its worked-out rows (made the first time it plays)
/** The worked-out song for a key. */
const scoreOf = key => (scores[key] ??= compile(SONGS[key]));

let on = true;               // settings.sound and settings.music
let loudness = 0.8;          // settings.musicVolume (0.1–1)
let bus = null;              // the music's own volume, into the limiter (made with the first band)
let place = null;            // the song of the place he is in (null: none)
let current = null;          // the place's song or a dance's song, playing or about to
let fanfare = null;          // a fanfare playing over it
let restUntil = 0;           // page clock (ms): the place's music may come back after this
let timer = 0;               // the scheduler's interval while anything plays
let listening = false;       // the touch that brings the place's music back is listened for

/** The music's volume setting as a gain: squared like the sound's volume, so the steps sound even. */
const musicGain = () => (on ? loudness * loudness : 0);

/**
 * A song ready to play (its band is made once the sound is running). rounds = how often through it (0 = until
 * end() is asked, a dance), rowSec = the length of a row in seconds.
 */
function newSong(key, { rounds = SONGS[key].rounds ?? 1, rowSec = 15 / SONGS[key].bpm } = {}) {
  const score = scoreOf(key);
  return {
    key, score, rounds, rowSec, beatSec: rowSec * ROWS_PER_BEAT, band: null, ac: null,
    clock: { anchor: NaN, drift: 0 },         // anchor = the audio time of row 0 (NaN until known)
    pos: 0,                                    // the next row to put on the clock (counted from the start, rounds and all)
    stopAt: rounds ? roundRows(score, rounds) : Infinity,   // the row where the last chord comes instead
    done: false, endsAt: Infinity,             // the last chord is on the clock; the audio time the band is let go
    leading: false,                            // the lead holds a note (the next one glides to it)
  };
}

/** Play one row r of the song at audio time t: every channel's hit or note. */
function playRow(s, r, t) {
  const { ch, chords, chord } = s.score, b = s.band;
  if (ch.kick[r]) b.kick(t, ch.kick[r]);
  if (ch.snare[r]) b.snare(t, ch.snare[r]);
  if (ch.hat[r]) b.hat(t, ch.hat[r]);
  if (ch.crash[r]) b.crash(t, ch.crash[r]);
  const bass = ch.bass[r], arp = ch.arp[r], pad = ch.pad[r], lead = ch.lead[r];
  if (bass > 0) b.bass(t, bass); else if (bass === OFF) b.bassOff(t);
  if (arp > 0) b.arp(t, arp);
  if (pad === NEW) b.pad(t, chords[chord[r]].pad); else if (pad === OFF) b.padOff(t);
  if (lead > 0) { b.lead(t, lead, s.leading); s.leading = true; } else if (lead === OFF) { b.leadOff(t); s.leading = false; }
}

/** The song's last chord at audio time t: a big hit, the chord rings for RING beats and fades; then the band goes. */
function playEnd(s, t) {
  const { chord, lead } = s.score.end, b = s.band, ring = s.beatSec * RING;
  b.kick(t, 1); b.crash(t, 1);
  b.bass(t, 36 + chord.root); b.bassOff(t + ring * 0.6);
  b.pad(t, chord.pad); b.padOff(t + ring);
  if (lead) { b.lead(t, lead, false); b.leadOff(t + ring * 0.8); } else b.leadOff(t);
  s.done = true;
  s.endsAt = t + ring + TAIL;
  b.stop(s.endsAt);
}

/**
 * Put the song's rows on the clock up to audio time `until` (now = the audio time now; rows that are already past
 * are skipped). At stopAt the last chord comes instead.
 */
function advance(s, now, until) {
  while (!s.done) {
    const t = s.clock.anchor + s.pos * s.rowSec;
    if (t >= until) return;
    if (s.pos >= s.stopAt) { playEnd(s, Math.max(t, now)); return; }
    if (t >= now - 0.005) playRow(s, rowAt(s.score, s.pos), Math.max(t, now));
    s.pos++;
  }
}

/** Ask the song to end on its last chord at the next beat that isn't on the clock yet. */
function finish(s) {
  if (s) s.stopAt = Math.min(s.stopAt, Math.ceil(s.pos / ROWS_PER_BEAT) * ROWS_PER_BEAT);
}

/** Cut a song off: it fades out quickly (no last chord), and its band goes by itself. */
function cut(s) {
  if (!s || s.done) return;
  s.done = true;
  s.endsAt = 0;
  if (!s.band) return;
  const t = s.ac.currentTime;
  s.band.level(t, 0, FADE);
  s.band.stop(t + FADE * 8);
}

/** Set a song's loudness from time t: its own level, stepped back (dip) while a fanfare plays over it. */
const level = (s, t, dip, tau) => s?.band?.level(t, s.score.level * (dip ? DIP : 1), tau);

/** Make a song's band in the live context (and the music's volume, the first time), starting now. */
function startBand(s, out) {
  if (!bus) {
    bus = out.ac.createGain();
    bus.gain.value = musicGain();
    bus.connect(out.input);
  }
  const now = out.ac.currentTime;
  s.ac = out.ac;
  s.band = RA.guard('RA-A07', s.key, () => createBand(out.ac, bus, { beatSec: s.beatSec, start: now, soft: s.score.soft }), null);
  if (!s.band) { s.done = true; s.endsAt = 0; return; }
  if (Number.isNaN(s.clock.anchor)) s.clock.anchor = now + 0.05;
  level(s, now, s === current && fanfare && !fanfare.done, 0.01);
}

/**
 * The scheduler, every TIMER ms while anything plays: start the bands of songs that wait for one, put the next
 * AHEAD seconds of each song on the clock, let finished songs go. While sound is silent or paused nothing moves.
 */
function pump() {
  const out = soundOut();
  if (!out) return;
  const now = out.ac.currentTime;
  if (fanfare && !fanfare.band) startBand(fanfare, out);
  // the place's music waits until a fanfare is over; a dance's song starts at once
  if (current && !current.band && (current.rounds === 0 || !fanfare)) startBand(current, out);
  for (const s of [fanfare, current]) if (s?.band) advance(s, now, now + AHEAD);
  if (fanfare?.done && now > fanfare.endsAt - TAIL) {
    level(current, now, false, 0.3);
    fanfare = null;
  }
  if (current?.done && now > current.endsAt) {
    restUntil = performance.now() + REST * 1000;
    current = null;
  }
  if (current || fanfare) keepAwake();
  else { clearInterval(timer); timer = 0; }
}

/** Make sure the scheduler runs (and the sound is awake): something wants to play. */
function run() {
  wakeSound();
  if (!timer) timer = setInterval(() => RA.guard('RA-A07', 'scheduler', pump, 'failed') === 'failed' && silence(), TIMER);
}

/** Something went wrong in the scheduler (logged once): every song stops, and the game goes on without music. */
function silence() {
  cut(current); cut(fanfare);
  current = fanfare = place = null;
  clearInterval(timer); timer = 0;
}

/** The place's music again, if he is in a place with music and it has rested long enough. */
function placeAgain() {
  if (!on || current || !place || performance.now() < restUntil) return;
  current = newSong(place);
  run();
}

/** Take the music settings (settings.sound, settings.music, settings.musicVolume). Call again when the menu changes them. */
export function applyMusic(settings) {
  const was = on;
  on = settings.sound && settings.music;
  loudness = settings.musicVolume;
  if (bus) bus.gain.setTargetAtTime(musicGain(), bus.context.currentTime, 0.05);
  if (!on) {
    cut(current); cut(fanfare);
    current = fanfare = null;
  } else if (!was) { restUntil = 0; placeAgain(); }
}

/**
 * He is in a place now ('shop', 'hall', or null for none): its music starts (anything else playing fades out). The
 * same place again changes nothing.
 */
export function placeMusic(name) {
  const key = PLACE_SONGS[name] ?? null;
  if (key === place && current) return;
  if (!listening) addEventListener('pointerdown', placeAgain, { passive: true });   // after a rest, a touch brings it back
  listening = true;
  place = key;
  cut(current);
  current = null;
  restUntil = 0;
  placeAgain();
}

/** A fanfare by key ('built', 'gift', 'entrance', 'rival' …) over the place's music, which steps back meanwhile. */
export function playFanfare(key) {
  if (!on) return;
  cut(fanfare);
  fanfare = newSong(key);
  if (current?.band) level(current, current.ac.currentTime, true, 0.05);
  run();
}

/**
 * A dance's song (its key is the dance's id), in step with the dance: beatTicks = physics steps a beat (the dance's
 * beat), stepSec = the length of one physics step. The place's music stops. Returns null when music is off, else
 * { follow(pos), lead(hz, tick), end() }.
 */
export function danceMusic(id, beatTicks, stepSec) {
  if (!on || !SONGS[id]) return null;
  cut(current);
  const s = current = newSong(id, { rounds: 0, rowSec: beatTicks * stepSec / ROWS_PER_BEAT }), out = soundOut();
  if (out) startBand(s, out);                     // at once: the dance's first note comes with the next physics step
  run();
  return /** @satisfies {Sealed} */ ({
    /** Every frame: the dance is pos physics steps in (fractions allowed); the song keeps in step with it. */
    follow(pos) {
      const out = soundOut();
      if (!out || s.done) return;
      const want = out.ac.currentTime + LATE - pos * stepSec;
      if (Number.isNaN(s.clock.anchor)) s.clock.anchor = want;
      else keepTime(s.clock, want, s.beatSec);
    },
    /**
     * The robot beeps a note (hz) at physics step `tick` of the dance: the band's lead plays it, with a harmony note.
     * False when the song can't (not started yet, or over): then the robot beeps on its own.
     */
    lead(hz, tick) {
      const out = soundOut();
      if (!out || !s.band || s.done) return false;
      playLead(s, midiOfHz(hz), tick * stepSec, out.ac.currentTime);
      return true;
    },
    /** The dance is over (or stopped): the song ends on its last chord at the next beat. */
    end() { finish(s); },
  });
}

/** The robot's note (MIDI) at song time `at` seconds (from row 0), no earlier than now: the lead and its harmony. */
function playLead(s, midi, at, now) {
  const t = Math.max(s.clock.anchor + at, now + 0.005), row = rowAt(s.score, Math.floor(at / s.rowSec));
  s.band.lead(t, midi, false, true);
  s.band.harmony(t, harmonyFor(s.score.chords[s.score.chord[row]], midi));
}

/**
 * Testing aid (the smoke test and tools/music.mjs): render a song into an OfflineAudioContext, in stereo, as it
 * leaves the band (before the music volume and the limiter). Options: rounds (how often through; a place's own
 * number by default), beat + step + notes (a dance: steps a beat, seconds a step, and the robot's notes as
 * [{ tick, hz }] – the song ends at the beat after `length` steps), only = the channels to keep (e.g. ['kick']).
 * Returns a promise of { buffer, rowSec, endAt (seconds: when the last chord starts) }.
 * @param {string} key
 * @param {{ rounds?: number, beat?: number, step?: number, notes?: { tick: number, hz: number }[], length?: number, only?: string[] | null, rate?: number }} [options]
 */
export function renderSong(key, { rounds, beat = 0, step = 1 / 60, notes = [], length = 0, only = null, rate = 44100 } = {}) {
  const s = beat ? newSong(key, { rounds: 1, rowSec: beat * step / ROWS_PER_BEAT }) : newSong(key, { rounds });
  if (beat) s.stopAt = Math.ceil(length / (beat / ROWS_PER_BEAT) / ROWS_PER_BEAT) * ROWS_PER_BEAT;
  const endAt = 0.05 + s.stopAt * s.rowSec;
  const oc = new OfflineAudioContext(2, Math.ceil((endAt + s.beatSec * RING + TAIL + 0.2) * rate), rate);
  s.band = createBand(oc, oc.destination, { beatSec: s.beatSec, start: 0, soft: s.score.soft });
  level(s, 0, false, 0.001);
  if (only) for (const k of Object.keys(s.band)) if (k !== 'level' && k !== 'stop' && !only.some(o => k.startsWith(o))) s.band[k] = () => {};
  s.clock.anchor = 0.05;
  for (const n of notes) playLead(s, midiOfHz(n.hz), n.tick * step, 0);
  advance(s, 0, Infinity);
  return oc.startRendering().then(buffer => ({ buffer, rowSec: s.rowSec, endAt }));
}

