// @ts-check
/* ---------------------------------------------------------------
   The play diary. The game quietly notes, on this device only, the
   moments that show where the player got stuck or gave up, and what
   was made and done – so a grown-up who couldn't watch can look at it
   in the grown-up menu (src/ui/menu.js), or save it as a file.
   Nothing here ever leaves the device by itself.

   What is kept: for each day played, a count per kind of moment (and
   what it was about: a part id, a screen …) with the time it last
   happened. Never a name or anything typed: a detail is an id from
   the game's own code, cut down to letters, digits and hyphens.
   It stays small: the newest MAX_DAYS days, at most MAX_NOTES
   different notes a day (the rest are counted together as "more").

   The diary has its own storage key, apart from the save, so it can
   never damage a robot; a diary that can't be read is just emptied.
   Notes are made by the screens (never by the simulation: nothing in
   the game reads the diary back), and written a moment later, several
   at once. The storage, the clock and the wait are passed in, so the
   tests run this file without a browser.

   A new kind of moment: one line in KINDS, its Icelandic sentence in
   T.diary.kinds (src/text/is.js), and one line where it happens:
   diary.note('kind', detail).
   --------------------------------------------------------------- */

const VERSION = 1;
const FILE_MARK = 'robotami-diary';           // marks a saved diary file as ours
const MAX_DAYS = 60, MAX_NOTES = 60;          // days kept (the oldest are dropped); different notes kept per day
const MAX_COUNT = 99999;                      // no count grows past this
const QUICK = 10;                             // seconds: a screen closed sooner than this was "left at once"
const HOME = 'shop';                          // the place he is in whenever he isn't elsewhere: leaving it quickly says nothing
const WRITE_MS = 2000;                        // notes are written this long after the first one (several in one write)
const TOP_STUCK = 5;                          // the summary shows this many stuck moments a day (the most frequent)

/**
 * Every kind of moment the diary notes. group: 'stuck' (a sign he was stuck or gave up), 'made' (what he made and
 * did) or 'time' (seconds, per screen). after (and within, seconds): the note is only written once it has happened
 * `after` times in a row (within that long); diary.ok(kind) starts the row again. about: what it means.
 * @type {Record<string, { group: string, about: string, after?: number, within?: number }>}
 */
export const KINDS = {
  missed: { group: 'stuck', after: 3, about: 'A part was let go (or tapped down) away from every ring 3 times in a row. Detail = the part.' },
  undoStorm: { group: 'stuck', after: 4, within: 20, about: '4 undos within 20 seconds.' },
  quickExit: { group: 'stuck', about: 'A screen was left within 10 seconds of opening it. Detail = the screen.' },
  armLimit: { group: 'stuck', about: 'An arm button was held for over 2 seconds with the arm already as far as it goes. Detail = up or down.' },
  heavy: { group: 'stuck', about: 'Hannes said "too heavy": the servo strained to lift, or the robot tipped instead.' },
  noPower: { group: 'stuck', about: 'A part was used without power (its wire missing or unplugged). Detail = wheels, servo or fingers (a claw).' },
  sag: { group: 'stuck', about: 'Hannes said everything gets slow: the parts asked a power source for more than it can give at once.' },
  fuse: { group: 'stuck', about: 'Hannes said the fuse rests: far too much was asked of a power source at once.' },
  empty: { group: 'stuck', about: 'Hannes said a power source is empty: it slept until it had filled up a little.' },
  tipped: { group: 'stuck', about: 'The robot lay on its side until Hannes said how to stand it up.' },
  grabMiss: { group: 'stuck', after: 3, about: 'A claw closed with a toy in reach but did not get it, 3 times in a row (a grab starts the row again). Detail = the toy.' },
  helpWake: { group: 'stuck', about: 'The resting Hannes was woken for help. Detail = the screen.' },
  helpAgain: { group: 'stuck', about: '"Útskýrðu aftur" (explain again) was tapped. Detail = the screen.' },
  told: { group: 'stuck', about: 'Hannes had to say that something can\'t be done. Detail = the key of his line.' },
  session: { group: 'made', about: 'The game was started ("Byrja").' },
  partOn: { group: 'made', about: 'A part was added to a robot. Detail = the part.' },
  partOff: { group: 'made', about: 'A part was taken off a robot. Detail = the part.' },
  wire: { group: 'made', about: 'A power wire was connected.' },
  wireOff: { group: 'made', about: 'A power wire was taken away.' },
  paint: { group: 'made', about: 'A part or the whole robot was painted.' },
  undo: { group: 'made', about: 'The undo button was used.' },
  robotNew: { group: 'made', about: 'A new robot was started in the garage.' },
  robotCopy: { group: 'made', about: 'A robot was copied.' },
  robotCode: { group: 'made', about: 'A robot was fetched with a share code.' },
  robotNamed: { group: 'made', about: 'A robot was given a name (counted only: the name itself is never noted).' },
  robotBinned: { group: 'made', about: 'A robot was thrown into the recycle bin.' },
  gift: { group: 'made', about: 'A gift was opened. Detail = the gift.' },
  squares: { group: 'made', about: 'Squares driven in the test hall (a sum).' },
  dance: { group: 'made', about: 'The dance button was tapped.' },
  goal: { group: 'made', about: 'The ball went into the goal.' },
  grab: { group: 'made', about: 'A claw (or gripper) caught a toy and held it. Detail = the toy.' },
  drop: { group: 'made', about: 'A claw opened and let go of a toy it held. Detail = the toy.' },
  bigAir: { group: 'made', about: 'A big jump off a ramp (the slow-motion moment).' },
  helpRest: { group: 'made', about: 'Hannes was sent to rest. Detail = the screen.' },
  time: { group: 'time', about: 'Seconds with a screen open, while he was playing. Detail = the screen (shop and hall are the places; the others are inside the shop).' },
  more: { group: 'made', about: 'Notes beyond the day\'s limit, counted together.' },
};

// what Hannes says (the key of his line) that is worth a note: [kind, detail]
const SAID = {
  tooHeavy: ['heavy'], tipped: ['tipped'],
  noPowerWheels: ['noPower', 'wheels'], noPowerArm: ['noPower', 'servo'], noPowerClaw: ['noPower', 'fingers'],
  powerSag: ['sag'], powerFuse: ['fuse'], powerEmpty: ['empty'],
  dance: ['dance'], goal: ['goal'], wow: ['bigAir'],
  newRobot: ['robotNew'], copied: ['robotCopy'], codeIn: ['robotCode'], nameNew: ['robotNamed'], binned: ['robotBinned'],
  ...Object.fromEntries(['full', 'ports', 'oneBrain', 'noSide', 'socketTaken', 'baseStays', 'wireSame', 'garageFull', 'lastRobot', 'codeBad'].map(key => [key, ['told', key]])),
};

/** True for a plain object (not null, not a list). */
const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);

/** A number as two digits: 7 → '07'. @param {number} n */
const two = n => String(n).padStart(2, '0');

/**
 * Whatever was stored, as a valid list of days (oldest first): anything that isn't a day or a note is left out, so a
 * damaged diary is simply shorter – or empty.
 * @param {any} stored
 * @returns {DiaryDay[]}
 */
function cleanDays(stored) {
  if (!isObj(stored) || !Array.isArray(stored.days)) return [];
  const days = [];
  for (const d of stored.days) {
    if (!isObj(d) || !/^\d{4}-\d\d-\d\d$/.test(d.day) || !isObj(d.notes)) continue;
    /** @type {DiaryDay} */
    const day = { day: d.day, notes: {} };
    for (const [key, v] of Object.entries(d.notes).slice(0, MAX_NOTES + 1)) {
      if (!/^[A-Za-z]{1,12}:[A-Za-z0-9-]{0,24}$/.test(key) || !Array.isArray(v) || !(v[0] >= 1) || !/^\d\d:\d\d$/.test(v[1])) continue;
      day.notes[key] = [Math.min(MAX_COUNT, Math.floor(v[0])), v[1]];
    }
    days.push(day);
  }
  return days.slice(-MAX_DAYS);
}

/**
 * What changed between a robot as it was and as it is now, as notes: [kind, detail, how many] for parts put on and
 * taken off (per part id) and wires made and taken away; a change that only gave a part new paint is one 'paint'.
 * @param {SavedRobot} before
 * @param {SavedRobot} after
 * @returns {[string, string, number][]}
 */
export function robotChange(before, after) {
  /** @type {[string, string, number][]} */
  const notes = [];
  /** How many of each part a robot has: Map(part id → count). @param {SavedRobot} robot */
  const count = robot => robot.parts.reduce((m, p) => m.set(p.part, (m.get(p.part) ?? 0) + 1), new Map());
  const was = count(before), is = count(after);
  for (const id of new Set([...was.keys(), ...is.keys()])) {
    const more = (is.get(id) ?? 0) - (was.get(id) ?? 0);
    if (more) notes.push([more > 0 ? 'partOn' : 'partOff', id, Math.abs(more)]);
  }
  const wires = (after.wires?.length ?? 0) - (before.wires?.length ?? 0);
  if (wires) notes.push([wires > 0 ? 'wire' : 'wireOff', '', Math.abs(wires)]);
  /** The paint of every part of a robot, as one text. @param {SavedRobot} robot */
  const paints = robot => JSON.stringify(robot.parts.map(p => p.paint ?? null));
  if (!notes.length && paints(before) !== paints(after)) notes.push(['paint', '', 1]);
  return notes;
}

/**
 * Make a diary. storage: where it is kept (localStorage in the game, a fake in the tests; none: it only lasts until
 * the page closes); key: its storage key; now(): the clock; later(fn): run fn a moment later (the delayed write).
 * @param {{ storage?: Pick<Storage, 'getItem' | 'setItem'> | null, key?: string, now?: () => Date, later?: (fn: () => void) => void }} [options]
 */
export function createDiary({ storage = null, key = '', now = () => new Date(), later = fn => { setTimeout(fn, WRITE_MS); } } = {}) {
  /** @type {DiaryDay[] | null} */
  let days = null;                         // the days, oldest first (read from the storage the first time they are needed)
  let waiting = false;                     // a write is on its way
  /** @type {Record<string, number[]>} */
  const rows = {};                         // per kind with `after`: when each of the last times in a row happened (ms)
  /** @type {Map<string, { since: number | null, spent: number }>} */
  const open = new Map();                  // the screens open now: since when it has been counting (ms; null while paused), ms counted before

  /** The days (read once; a diary that can't be read is empty). */
  function all() {
    if (days) return days;
    try { days = cleanDays(JSON.parse(storage?.getItem(key) || 'null')); } catch (e) { days = []; }
    return days;
  }

  /** Write the diary now (quietly gives up when the browser refuses: the diary is never worth a problem). */
  function write() {
    waiting = false;
    try { storage?.setItem(key, JSON.stringify({ v: VERSION, days: all() })); } catch (e) { /* a full or blocked storage: it is only kept until the page closes */ }
  }

  /** Something changed: write it a moment later (one write for everything noted meanwhile). */
  function changed() {
    if (!storage || waiting) return;
    waiting = true;
    later(write);
  }

  /** Count `amount` more of `kind` (about `detail`) on today's page. */
  function count(kind, detail, amount) {
    const at = now(), today = `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}`;
    const list = all();
    if (list.at(-1)?.day !== today) { list.push({ day: today, notes: {} }); list.splice(0, list.length - MAX_DAYS); }
    const notes = list.at(-1).notes;
    let name = `${kind}:${String(detail).replace(/[^A-Za-z0-9-]/g, '').slice(0, 24)}`;
    if (!notes[name] && Object.keys(notes).length >= MAX_NOTES) name = 'more:';
    notes[name] = [Math.min(MAX_COUNT, (notes[name]?.[0] ?? 0) + amount), `${two(at.getHours())}:${two(at.getMinutes())}`];
    changed();
  }

  /**
   * Note a moment: a kind from KINDS, what it was about (an id from the game's code – never anything he typed) and
   * how many (1; a sum for squares and seconds). A kind with `after` is only written when its row is full.
   * @param {string} kind
   * @param {string} [detail]
   * @param {number} [amount]
   */
  function note(kind, detail = '', amount = 1) {
    const rule = KINDS[kind];
    amount = Math.round(amount);
    if (!rule || !(amount >= 1)) return;
    if (rule.after) {
      const t = now().getTime(), row = (rows[kind] ??= []);
      row.push(t);
      while (rule.within && t - row[0] > rule.within * 1000) row.shift();
      if (row.length < rule.after) return;
      delete rows[kind];
    }
    count(kind, detail, amount);
  }

  /** Stop counting a screen's time for now (the page is hidden): what it has had so far is noted. */
  function rest(screen, o, t) {
    if (o.since === null) return;
    const stretch = t - o.since;
    o.spent += stretch;
    o.since = null;
    note('time', screen, stretch / 1000);
  }

  return /** @satisfies {Sealed} */ ({
    note,

    /** It went well this time: the row of `kind` (a kind with `after`) starts again. @param {string} kind */
    ok(kind) { delete rows[kind]; },

    /** Hannes said the line with this key: noted when the line is a sign of something (SAID). @param {string} key */
    said(key) { if (Object.hasOwn(SAID, key)) note(SAID[key][0], SAID[key][1]); },

    /**
     * His robot changed from `before` to `after`: note the parts, wires and paint (see robotChange).
     * @param {SavedRobot} before
     * @param {SavedRobot} after
     */
    change(before, after) { for (const n of robotChange(before, after)) note(...n); },

    /** A screen (a place: shop, hall; a workshop mode: build, paint, wires, garage) opens: its time starts. @param {string} screen */
    opened(screen) { if (!open.has(screen)) open.set(screen, { since: now().getTime(), spent: 0 }); },

    /** A screen closes: its time is noted, and that it was left at once when it was. @param {string} screen */
    closed(screen) {
      const o = open.get(screen);
      if (!o) return;
      rest(screen, o, now().getTime());
      open.delete(screen);
      if (o.spent < QUICK * 1000 && screen !== HOME) note('quickExit', screen);
    },

    /** The screen he is on now (the one opened last that is still open), or ''. */
    get screen() { return [...open.keys()].at(-1) ?? ''; },

    /** He isn't playing just now (the page is hidden or closing, or nothing has moved for a while): time stops, everything is written. */
    pause() {
      const t = now().getTime();
      for (const [screen, o] of open) rest(screen, o, t);
      if (waiting) write();
    },

    /** He is back: time counts again. */
    resume() {
      const t = now().getTime();
      for (const o of open.values()) o.since ??= t;
    },

    /** The days noted, oldest first (a copy: changing it changes nothing). @returns {DiaryDay[]} */
    days() { return structuredClone(all()); },

    /** Empty the diary (the "Hreinsa" button in the grown-up menu). */
    clear() { days = []; write(); },
  });
}

/**
 * One day in short, for a grown-up: { day, minutes: per place (shop, hall), sessions, made: [kind, detail, count]
 * for everything he made and did, stuck: the same for the day's most frequent stuck moments (at most TOP_STUCK) }.
 * @param {DiaryDay} day
 */
export function summary(day) {
  /** @type {Record<string, [string, string, number][]>} */
  const groups = { stuck: [], made: [], time: [] };
  let sessions = 0;
  for (const [key, [n]] of Object.entries(day.notes)) {
    const [kind, detail] = key.split(':');
    if (kind === 'session') sessions = n; else groups[KINDS[kind]?.group ?? 'made'].push([kind, detail, n]);
  }
  /** The whole minutes of a place that day. @param {string} place */
  const minutes = place => Math.round((groups.time.find(t => t[1] === place)?.[2] ?? 0) / 60);
  return {
    day: day.day, sessions, minutes: { shop: minutes('shop'), hall: minutes('hall') }, made: groups.made,
    stuck: groups.stuck.sort((a, b) => b[2] - a[2]).slice(0, TOP_STUCK),
  };
}

/**
 * A day's summary as sentences. words: the diary's texts (T.diary in src/text/is.js – `played` and a sentence per
 * kind in `kinds`, with {what} for the detail and {n} for the count); name(detail): the detail in words.
 * Returns { played, made: [sentences], stuck: [sentences] }.
 * @param {ReturnType<typeof summary>} s
 * @param {{ played: string, kinds: Record<string, string> }} words
 * @param {(detail: string) => string} name
 */
export function sentences(s, words, name) {
  /** One note as a sentence; a count over 1 that the sentence doesn't say itself follows as ×n. @param {[string, string, number]} note */
  const line = ([kind, detail, n]) => {
    const text = words.kinds[kind] ?? kind;
    return text.replace('{what}', name(detail)).replace('{n}', String(n)) + (n > 1 && !text.includes('{n}') ? ` ×${n}` : '');
  };
  return {
    played: words.played.replace('{shop}', String(s.minutes.shop)).replace('{hall}', String(s.minutes.hall)),
    made: s.made.map(line), stuck: s.stuck.map(line),
  };
}

/**
 * The whole diary as plain lines, newest day first: "2026-12-02 14:05  missed:arm-short ×2" (the raw list).
 * @param {DiaryDay[]} days
 */
export function rawText(days) {
  return [...days].reverse().flatMap(d => Object.entries(d.notes).map(([key, [n, at]]) => `${d.day} ${at}  ${key.replace(/:$/, '')}${n > 1 ? ' ×' + n : ''}`)).join('\n');
}

/**
 * The text of a diary file a grown-up can save and send: the days as noted, and what each kind means.
 * @param {DiaryDay[]} days
 * @param {string} version  the game's version
 * @param {Date} [now]
 */
export function diaryFile(days, version, now = new Date()) {
  const kinds = Object.fromEntries(Object.entries(KINDS).map(([kind, k]) => [kind, k.about]));
  return JSON.stringify({ game: FILE_MARK, savedAt: now.toISOString(), version, days, kinds }, null, 1);
}

/** The game's own diary. Until startDiary() gives it a storage it keeps nothing (so the tests of other files write nowhere). */
export let diary = createDiary();

/**
 * Start the game's diary on this storage and key (src/main.js, once). Returns it.
 * @param {Pick<Storage, 'getItem' | 'setItem'>} storage
 * @param {string} key
 */
export function startDiary(storage, key) {
  diary = createDiary({ storage, key });
  return diary;
}
