// @ts-check
/* ---------------------------------------------------------------
   The grown-up menu's settings as the save keeps them: their defaults
   and how a stored value is read (each one on its own, so a damaged or
   strange value falls back to its default). Used by the save
   (src/core/save.js) and by src/early.js, which reads the sound setting
   before the rest of the game has arrived – so this file stays small
   and imports nothing heavy.
   --------------------------------------------------------------- */
import { FONTS, DEFAULT_FONT } from './fonts.js';

/**
 * The default settings: sound on/off and volume 0.1–1; music on/off and its own loudness 0.1–1 (src/core/music.js);
 * vibration 0 = off, 1–3 = strength (src/core/feel.js); reducedMotion = calmer camera and effects; mathLevel 1–4
 * (adaptive start, set in the grown-up menu); font = the reading font's key (src/core/fonts.js).
 */
export const freshSettings = () => ({ sound: true, volume: 1, music: true, musicVolume: 0.8, vibration: 0, reducedMotion: false, mathLevel: 1, font: DEFAULT_FONT });

/** True for a plain object (not null, not a list). */
const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);

/**
 * A number clamped to [lo, hi], or the fallback when it isn't a number.
 * @param {unknown} v
 * @param {number} lo
 * @param {number} hi
 * @param {number} fallback
 * @returns {number}
 */
const num = (v, lo, hi, fallback) => (Number.isFinite(+v) && v !== '' && v !== null ? Math.min(hi, Math.max(lo, +v)) : fallback);

/**
 * The settings from whatever was stored (it may be anything): every value checked on its own.
 * @param {any} o
 */
export function cleanSettings(o) {
  const t = freshSettings();
  if (!isObj(o)) return t;
  t.sound = o.sound !== false;
  t.volume = num(o.volume, 0.1, 1, t.volume);
  t.music = o.music !== false;
  t.musicVolume = num(o.musicVolume, 0.1, 1, t.musicVolume);
  t.vibration = Math.round(num(o.vibration, 0, 3, t.vibration));
  t.reducedMotion = o.reducedMotion === true;
  t.mathLevel = Math.round(num(o.mathLevel, 1, 4, t.mathLevel));
  if (Object.hasOwn(FONTS, o.font)) t.font = o.font;
  return t;
}
