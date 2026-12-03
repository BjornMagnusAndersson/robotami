// @ts-check
/* ---------------------------------------------------------------
   The start: its steps, the loading bar, and a note that outlives a
   killed page.

   The steps, in order: the game's files download (the page shows that
   by itself, before the game runs), the workshop is built, then the
   graphics chip's programs are made (slow the first time on an iPad).
   Each step fills its own part of the loading bar.

   The start note: a small note under its own storage key, written as
   the start begins and kept up to date with the step it has reached,
   removed when the start is finished. If the iPad (or a person) closes
   the page in the middle, the note is still there at the next start:
   that start logs RA-A08 with the step the last one reached, so the
   grown-up menu shows where a start died even though nothing could be
   logged at the time. When the game starts itself again on purpose
   (lighter graphics after a failure, a restored backup), it says so in
   the note instead: the next start shows why and logs nothing.

   The note never stops a start: storage that can't be read or written
   is simply left alone. The storage, the error reporter and the clock
   are passed in, so tests run this file without a browser.
   --------------------------------------------------------------- */

/**
 * The steps of a start in order: the words shown for it (a key of text/is.js) and how full the loading bar is when it
 * ends (it starts where the step before it ended).
 */
export const STEPS = {
  files: { text: 'startFiles', to: 0.1 },          // downloading the game's files (shown by the page itself: tools/build.mjs)
  workshop: { text: 'startWorkshop', to: 0.3 },    // the 3D starts, the workshop is built (and captured for its reflections)
  graphics: { text: 'startGraphics', to: 1 },      // the graphics chip's programs are made, the first pictures drawn
};
/** @typedef {keyof typeof STEPS} Step */

/** What the graphics step says after the game started itself again on purpose (a key of text/is.js, by reason). */
const WHY = { lighter: 'startLighter', again: 'restarting' };
/** @typedef {keyof typeof WHY} Why */

/**
 * How full the loading bar is (0–1) when `step` has come a part k (0–1) of its way.
 * @param {Step} step
 * @param {number} k
 */
export function barOf(step, k) {
  const names = /** @type {Step[]} */ (Object.keys(STEPS)), i = names.indexOf(step);
  const from = i > 0 ? STEPS[names[i - 1]].to : 0;
  return from + (STEPS[step].to - from) * Math.min(1, Math.max(0, k));
}

/**
 * The words for a step (a key of text/is.js): the graphics step says why when the game started itself again.
 * @param {Step} step
 * @param {Why | null} why
 */
export const textOf = (step, why) => (step === 'graphics' && why ? WHY[why] : STEPS[step].text);

/**
 * What a start note left behind by an unfinished start says, for the error log: the step, how far into it, the
 * graphics (renderer and tier, once known) and the seconds from the start's beginning to its last step.
 * @param {any} note
 */
export function detailOf(note) {
  const step = typeof note?.step === 'string' ? note.step.slice(0, 20) : '?';
  const k = Number.isFinite(note?.k) ? ` ${Math.round(note.k * 100)} %` : '';
  const gfx = typeof note?.gfx === 'string' ? ` · ${note.gfx.slice(0, 40)}` : '';
  const s = Number.isFinite(note?.at - note?.began) ? ` · ${Math.round((note.at - note.began) / 1000)} s` : '';
  return step + k + gfx + s;
}

/**
 * Begin a start: read what the last start left behind – an unfinished start is logged (report('RA-A08', step …)), a
 * restart on purpose gives its reason (why) – and keep this start's note under `key`. Returns { why, seconds, step,
 * about, leave, done }; nothing is written until the first step().
 * @param {{ getItem(k: string): string | null, setItem(k: string, v: string): void, removeItem(k: string): void }} storage
 * @param {string} key
 * @param {(code: string, detail: string) => void} report
 * @param {() => number} [now] the clock (ms)
 */
export function createStart(storage, key, report, now = Date.now) {
  /** Read the note (null when there is none or storage is closed; {} when it is unreadable). */
  const read = () => {
    let text = null;
    try { text = storage.getItem(key); } catch (e) { return null; }
    if (text === null) return null;
    try { return JSON.parse(text) ?? {}; } catch (e) { return {}; }
  };
  /** Write a note, or remove it (null). Storage that refuses is left alone: the note never stops a start. */
  const write = value => {
    try { if (value) storage.setItem(key, JSON.stringify(value)); else storage.removeItem(key); } catch (e) { /* not important */ }
  };

  const last = read();
  /** @type {Why | null} */
  const why = last && Object.hasOwn(WHY, last.why) ? last.why : null;
  if (last && !why) report('RA-A08', detailOf(last));
  /** @type {{ step: string, k: number, gfx?: string, began: number, at: number }} */
  const note = { step: '', k: 0, began: now(), at: 0 };
  let finished = false, seconds = null;

  return {
    /** Why the game started itself again just before this start ('lighter', 'again'), or null. */
    why,
    /** How long this start took (seconds, from the game's first step to done()), or null until it is done. */
    get seconds() { return seconds; },
    /**
     * The start has come a part k (0–1) of the way through `step`: kept in the note (when the step changes or k passes
     * another tenth: a handful of small writes per start). Returns how full the loading bar is (0–1).
     * @param {Step} step
     * @param {number} [k]
     */
    step(step, k = 0) {
      if (!finished && (step !== note.step || Math.floor(k * 10) !== Math.floor(note.k * 10))) {
        Object.assign(note, { step, k, at: now() });
        write(note);
      }
      return barOf(step, k);
    },
    /**
     * What the graphics are (renderer and quality tier), kept in the note: a start that dies says what it ran on.
     * @param {string} gfx
     */
    about(gfx) {
      note.gfx = gfx;
      if (!finished && note.step) write(note);
    },
    /**
     * The game is about to start itself again on purpose. With a reason (why), the next start shows it; without one
     * (a restored backup), the note just goes. Either way the next start logs nothing.
     * @param {Why | ''} [reason]
     */
    leave(reason = '') {
      finished = true;
      write(reason ? { why: reason } : null);
    },
    /** The start is finished: the note goes, and how long it took is kept (seconds). */
    done() {
      if (!finished) seconds = Math.round((now() - note.began) / 100) / 10;
      finished = true;
      write(null);
    },
  };
}
