/* The music, rendered and measured in real Chrome (Web Audio's OfflineAudioContext: the same band and songs as the
   game, faster than real time). Shared by the smoke test (tools/smoke.mjs) and, run on its own, it writes listening
   files:

     npm run music                     → a WAV per song in private/music/ (gitignored: never commit audio) + the numbers
     npm run music -- --out=some/folder

   The dance's song is rendered with the notes the starter robot really plays in that dance (run in headless
   physics, as tools/test/dance.test.mjs does), so it sounds as it does in the test hall.
   Each song is measured as it leaves the band (music volume 1, before the limiter):
     peak       the loudest sample (must stay under the limiter's knee, 0.6)
     lufs       integrated loudness (ITU-R BS.1770) of the song before its last chord
     bands      energy shares of lows (< 250 Hz), mids, highs (> 2 kHz)
     grid       how far the kick's hits are from the 16th-note grid, at most (ms)
     rough      the biggest jump in slope of the smooth voices (bass, pad, lead, harmony): a click would be a spike
     seam       a place's song: the first bar of round two against the same bar the first time (dB; 0 = seamless)
     edges      the loudest sample in the first 3 ms and in the last 0.1 s (a song starts and ends in silence) */
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { SONGS } from '../src/core/songs.js';
import { DANCES } from '../src/logic/dances.js';
import { LAYOUT } from '../src/scenes/hall.js';
import { NOTES } from '../src/core/sound.js';
import { compile } from '../src/core/score.js';

/** The notes the starter robot plays in a dance, as [{ tick, hz }], and how many steps the dance takes. */
export async function danceNotes(dance) {
  const { starterRig } = await import('./test/rig.mjs');
  const s = await starterRig({ statics: LAYOUT.statics, pos: [LAYOUT.spawn.pos[0], 0.05, LAYOUT.spawn.pos[2]], yaw: LAYOUT.spawn.yaw });
  const length = s.run(dance.blocks, dance.beat);
  s.w.dispose();
  return { length, notes: s.beeps.map(b => ({ tick: b.tick, hz: NOTES[b.note] })) };
}

/** Put the music player and the measuring tools into the page (as the global musicTest). */
async function loadInto(page) {
  const code = (await build({
    stdin: {
      contents: `export { renderSong } from './src/core/music.js'; export * as check from './tools/audio-check.mjs';`,
      resolveDir: fileURLToPath(new URL('..', import.meta.url)),
    },
    bundle: true, format: 'iife', globalName: 'musicTest', write: false, logLevel: 'error',
  })).outputFiles[0].text;
  await page.evaluate(code);
}

/**
 * Render and measure every song in the page (see the top of this file). withWav = also return each song as a WAV
 * file (base64). Returns { key: { seconds, peak, lufs, bands, grid, hits, rough, seam, edges, wav? } }.
 */
export async function measureMusic(page, withWav = false) {
  await loadInto(page);
  const out = {};
  for (const key of Object.keys(SONGS)) {
    const dance = DANCES.find(d => d.id === key);
    const opts = dance ? { beat: dance.beat, ...(await danceNotes(dance)) } : {};
    const loop = compile(SONGS[key]), rounds = SONGS[key].rounds > 1 ? 2 : 1;
    out[key] = await page.evaluate(async ({ key, opts, rounds, loopRow, rows, withWav }) => {
      const { renderSong, check } = musicTest;
      const whole = await renderSong(key, { ...opts, rounds }), b = whole.buffer, rate = b.sampleRate;
      const ch = [b.getChannelData(0), b.getChannelData(1)], playing = ch.map(d => d.subarray(0, Math.round(whole.endAt * rate)));
      const r = { seconds: b.duration, peak: check.peak(ch), lufs: check.loudness(playing, rate), bands: check.bands(playing, rate) };
      r.edges = Math.max(check.peak(ch.map(d => d.subarray(0, Math.round(0.003 * rate)))), check.peak(ch.map(d => d.subarray(d.length - Math.round(0.1 * rate)))));
      // the kick on its own: every hit on the grid of 16th notes (row 0 at 0.05 s)
      const kick = (await renderSong(key, { ...opts, rounds, only: ['kick'] })).buffer.getChannelData(0);
      const hits = check.onsets(kick, rate);
      r.hits = hits.length;
      r.grid = hits.reduce((m, t) => Math.max(m, Math.abs(((t - 0.05) / whole.rowSec - Math.round((t - 0.05) / whole.rowSec)) * whole.rowSec)), 0) * 1000;
      // the smooth voices on their own: no clicks
      const smooth = (await renderSong(key, { ...opts, rounds, only: ['bass', 'pad', 'lead', 'harmony'] })).buffer;
      r.rough = check.roughness([smooth.getChannelData(0), smooth.getChannelData(1)]);
      // the seam: the first bar after going round, against the same bar the first time
      if (rounds > 1) {
        const bar = 16 * whole.rowSec, at = s => Math.round((0.05 + s) * rate);
        /** The RMS of one bar starting at song time s. */
        const rms = s => { const d = ch[0].subarray(at(s), at(s + bar)); return Math.sqrt(d.reduce((a, v) => a + v * v, 0) / d.length); };
        r.seam = 20 * Math.log10(rms(rows * whole.rowSec) / rms(loopRow * whole.rowSec));
      }
      if (withWav) {
        const bytes = check.wav(ch, rate);
        let s = '';
        for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        r.wav = btoa(s);
      }
      return r;
    }, { key, opts, rounds, loopRow: loop.loopRow, rows: loop.rows, withWav });
  }
  return out;
}

/** One line of numbers for a song. */
export const describe = (key, m) => `${key}: ${m.seconds.toFixed(1)} s, peak ${m.peak.toFixed(3)}, ${m.lufs.toFixed(1)} LUFS, `
  + `low/mid/high ${(m.bands.low * 100).toFixed(0)}/${(m.bands.mid * 100).toFixed(0)}/${(m.bands.high * 100).toFixed(1)} %, `
  + `kick ${m.hits} hits within ${m.grid.toFixed(2)} ms of the grid, rough ${m.rough.toFixed(4)}`
  + `${m.seam === undefined ? '' : `, seam ${m.seam.toFixed(2)} dB`}, edges ${m.edges.toFixed(4)}`;

// run on its own: write the listening files
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { openChrome } = await import('./browser.mjs');
  const arg = process.argv.find(a => a.startsWith('--out='));
  const folder = arg ? arg.slice(6) : fileURLToPath(new URL('../private/music/', import.meta.url));
  mkdirSync(folder, { recursive: true });
  const chrome = await openChrome();
  const page = await chrome.browser.newPage();
  try {
    for (const [key, m] of Object.entries(await measureMusic(page, true))) {
      writeFileSync(`${folder}/${key}.wav`, Buffer.from(m.wav, 'base64'));
      console.log(describe(key, m));
    }
    console.log(`WAV files in ${folder}`);
  } finally { await chrome.close(); }
}
