// @ts-check
/* ---------------------------------------------------------------
   Hannes's manners (D-060): help that steps back. Plain rules, no
   page and no clock of their own, so the unit tests can run them.
   - Every unasked tip has a key (TIPS). The save counts how often he
     did that thing himself (help.done[key]); after KNOWN times the
     tip no longer comes by itself (unless a grown-up chose "mikil").
   - Each unasked tip comes at most once per session, never while he
     drives or a show plays, and never while Hannes rests.
   - Two kinds: an "intro" is the first words on a screen he has just
     opened himself (the tray, the paint panel …); a "nudge" comes by
     itself after a while (press Prófa, a gift waits). Nudges keep a
     minute (GAP) from the last tip; an intro answers his own tap, so
     it may come at once (the build tip must not wait a minute). A nudge also
     never covers a line that is still on the chip (his cheer for a find, a
     fact): it waits its turn and the caller tries again. A "once"
     is an intro that comes the first time he does its thing and never
     again: one time of doing it himself (help.done) is enough to know it.
   - help.level: 'much' (no fading), 'normal', 'little' (Hannes starts
     every session resting). help.rest: he rests now – a tap on his
     face lasts this session only (a child taps faces: one curious tap
     must not quiet him for weeks, KID-REVIEW #16); every new session
     starts from the level, so only the grown-up's "Lítil" lasts.
   --------------------------------------------------------------- */

export const HELP_LEVELS = ['much', 'normal', 'little'];
export const KNOWN = 2;                  // done himself this many times: the tip no longer comes unasked
export const GAP = 60;                   // seconds between a tip and the next nudge

/** Every unasked tip (a key of T.hannesSays) and its kind: 'intro', 'nudge' or 'once' (see the top of this file). */
export const TIPS = {
  buildTip: 'intro', paintTip: 'intro', garageTip: 'intro', driveTip: 'intro', servoTip: 'intro', armTip: 'intro', boostTip: 'intro', weightTip: 'intro',
  labTip: 'intro', labGuessTip: 'intro', labStepTip: 'intro', blockTip: 'once', partBlockTip: 'once',
  pressTest: 'nudge', delivery: 'nudge',
  gearTip: 'once',
};

/** A help record as a new save has it. @returns {Help} */
export const freshHelp = () => ({ level: 'normal', rest: false, done: {} });

/**
 * A help record from whatever a save holds (anything): a damaged or strange value falls back to its default.
 * Counts of keys this version doesn't know are kept (a save from a newer game).
 * @param {any} d
 * @returns {Help}
 */
export function cleanHelp(d) {
  const help = freshHelp();
  if (d === null || typeof d !== 'object' || Array.isArray(d)) return help;
  if (HELP_LEVELS.includes(d.level)) help.level = d.level;
  help.rest = d.rest === true;
  if (d.done && typeof d.done === 'object' && !Array.isArray(d.done)) {
    for (const [key, n] of Object.entries(d.done).slice(0, 200)) {
      if (/^[A-Za-z0-9-]{1,40}$/.test(key) && Number.isFinite(n) && n > 0) help.done[key] = Math.min(99, Math.floor(n));
    }
  }
  return help;
}

/**
 * A new session starts (the game was opened): Hannes starts it resting only with help level 'little' (a rest he was
 * sent to last time is over). Returns what the session remembers: which tips came already and when the last one came
 * (seconds).
 * @param {Help} help
 * @returns {TipSession}
 */
export function startSession(help) {
  help.rest = help.level === 'little';
  return { shown: new Set(), last: -Infinity };
}

/**
 * May the unasked tip `key` come now (`time` in seconds; `busy` = he drives or a show plays; `talking` = a line is
 * still on Hannes's chip)? When it may, the session notes it as come. A key that isn't in TIPS is treated as a nudge;
 * a nudge waits while a line is on the chip (it must not cover his cheer), an intro answers his own tap and may not.
 * @param {Help} help
 * @param {TipSession} session
 * @param {string} key
 * @param {number} time
 * @param {boolean} busy
 * @param {boolean} [talking]
 */
export function mayTip(help, session, key, time, busy, talking = false) {
  if (help.rest || busy || session.shown.has(key)) return false;
  if (talking && TIPS[key] !== 'intro' && TIPS[key] !== 'once') return false;
  if (help.level !== 'much' && (help.done[key] ?? 0) >= (TIPS[key] === 'once' ? 1 : KNOWN)) return false;
  if (TIPS[key] !== 'intro' && TIPS[key] !== 'once' && time - session.last < GAP) return false;
  session.shown.add(key);
  session.last = time;
  return true;
}

/** He did the thing tip `key` is about himself: count it (up to 99). @param {Help} help @param {string} key */
export function didIt(help, key) {
  help.done[key] = Math.min(99, (help.done[key] ?? 0) + 1);
}
