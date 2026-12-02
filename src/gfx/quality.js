/* ---------------------------------------------------------------
   Adaptive quality: keep the game smooth by lowering resolution, never
   by making it look basic. It measures how long frames take and steps
   down a tier when the game is slow for a while. The tier it settled
   on is remembered (its own small storage key, not the save) and the
   next start tries one tier better, so a cooler iPad gets the chance.
   --------------------------------------------------------------- */
const KEY = 'robotami.quality';

/** Tiers from best to cheapest: screen pixel ratio (capped by the device) and effects resolution. */
export const TIERS = [
  { name: 'ultra', pixelRatio: 2, effects: 0.5 },
  { name: 'high', pixelRatio: 1.5, effects: 0.5 },
  { name: 'medium', pixelRatio: 1.25, effects: 0.4 },
  { name: 'low', pixelRatio: 1, effects: 0.3 },
];

const SLOW_MS = 1000 / 50;      // a window of frames averaging slower than 50 fps counts as slow
const WINDOW_MS = 1500;        // length of one measurement window (time, so slow devices adapt as fast as quick ones)
const WARMUP_MS = 3000;         // ignore the first seconds (shaders compiling)
// Phone mode: a phone (the screen's short side under 600 CSS pixels; an iPad's is 744 or more) that has not settled on
// a tier yet starts at 'high'. At 1.5 pixels per CSS pixel a phone's picture is about as sharp as an iPad's at 2, for
// a bit more than half the pixels of 'ultra' – and a phone heats up sooner.
const PHONE_FIRST = 1;

/**
 * Create the controller. apply(tier) changes the renderer; it is called once at the start and on every change.
 * Call frame(ms) once per frame with that frame's duration.
 */
export function createQuality(apply) {
  let saved = 0;
  try { saved = Math.min(TIERS.length - 1, Math.max(0, parseInt(localStorage.getItem(KEY), 10) || 0)); } catch (e) { /* no storage: start at the top */ }
  let index = Math.max(0, saved - 1), sum = 0, count = 0, slowWindows = 0, age = 0;
  if (!saved && Math.min(screen.width, screen.height) < 600) index = PHONE_FIRST;
  apply(TIERS[index]);

  return {
    get tier() { return TIERS[index]; },
    fps: 0,
    /** Feed one frame's duration; may step down a tier after two slow windows in a row. */
    frame(ms) {
      age += ms;
      if (age < WARMUP_MS || ms > 250) return;          // skip start-up and pauses (tab hidden, debugger)
      sum += ms; count++;
      if (sum < WINDOW_MS) return;
      const avg = sum / count;
      this.fps = Math.round(1000 / avg);
      sum = count = 0;
      slowWindows = avg > SLOW_MS ? slowWindows + 1 : 0;
      if (slowWindows >= 2 && index < TIERS.length - 1) {
        index++; slowWindows = 0; apply(TIERS[index]);
        try { localStorage.setItem(KEY, String(index)); } catch (e) { /* not important */ }
      }
    },
  };
}
