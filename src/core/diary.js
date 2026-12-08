// @ts-check
/* ---------------------------------------------------------------
   The play diary behind the parents' learning report (Námsferill in
   the grown-up menu, src/ui/report.js). On this device only, it keeps:
   - the notes of the newest days in detail (`detail`, DETAIL_DAYS):
     a count per kind of moment (and what it was about: a part id, a
     screen …) with the time it last happened – "Sýna allt";
   - one short line per day (`days`, DAY_WEEKS weeks): minutes per
     room, sessions, robots made, the stuck moments, and what the
     learning watcher (src/core/learn.js) saw – the episodes of a
     problem met and fixed, new parts, experiments, loops, goals;
   - older days merged into one line per week (`weeks`), kept;
   - the watcher's mind: each idea's stages, the open episodes, the
     part ids ever used.
   About 5 KB a month. Never a name or anything typed: a detail is an
   id from the game's own code, cut down to letters, digits and
   hyphens.

   The diary has its own storage key, apart from the save, so it can
   never damage a robot; a diary that can't be read is just emptied.
   It travels in the grown-up's backup file as a part of its own beside
   the save (diaryPart: the same as the diary file a grown-up can save),
   and loading a backup reads that part on its own (readDiary, restore):
   a part that can't be read leaves the diary as it was.
   A diary from before the report (version 1: counts per day) is
   upgraded once when read (upgradeDiary): its text is copied to
   `<key>.v1` first (kept 60 days), its days keep their counts and get
   no episodes – counts have no order, so nothing is made up.
   Notes are made by the screens (never by the simulation: nothing in
   the game reads the diary back), and written a moment later, several
   at once. The storage, the clock and the wait are passed in, so the
   tests run this file without a browser.

   A new kind of moment: one line in KINDS, its Icelandic sentence in
   T.diary.kinds (src/text/is.js), and one line where it happens:
   diary.note('kind', detail).
   --------------------------------------------------------------- */
import { createLearner, freshMind, freshLine, dayOf, dayNumber } from './learn.js';
import { plugsOf } from '../parts/drive.js';
import { step } from './trail.js';

const VERSION = 2;
const FILE_MARK = 'robotami-diary';           // marks a saved diary file as ours
const DETAIL_DAYS = 7, DAY_WEEKS = 13;        // days kept in detail; weeks of day lines (older days are merged per week)
const KEEP_V1 = 60;                           // days the copy of a version 1 diary is kept
const MAX_NOTES = 60;                         // different notes kept per day (the rest are counted together as "more")
const MAX_COUNT = 99999;                      // no count grows past this
const HARD = 4;                               // the kinds of stuck moment a day line keeps (the most frequent)
const QUICK = 10;                             // seconds: a screen closed sooner than this was "left at once"
const HOME = 'shop';                          // the place he is in whenever he isn't elsewhere: leaving it quickly says nothing
const WRITE_MS = 2000;                        // notes are written this long after the first one (several in one write)
export const ROOMS = ['build', 'hall', 'wires', 'paint', 'garage', 'shop', 'lab', 'garden'];   // the rooms whose minutes a day line keeps (shop: the rest of the workshop; hall: the rest of the test hall)
export const ALONGSIDE = ['lesson'];          // time a day line keeps too, spent in the rooms at the same time (in a lesson): never added to the rooms' total
const INSIDE = { shop: ['build', 'wires', 'paint', 'garage'], hall: ['garden'] };   // screens open inside a room: their time is taken off the room's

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
  empty: { group: 'stuck', about: 'Hannes said a power source is empty: its parts crawled until the robot had stood still a moment.' },
  hot: { group: 'stuck', about: 'Hannes said a part got hot: a power source two steps too strong for it, so it stopped until it cooled.' },
  tipped: { group: 'stuck', about: 'The robot lay on its side until Hannes said how to stand it up.' },
  lean: { group: 'stuck', about: 'Hannes said the robot leaned far over on its wheels (past 25° for half a second) – driven fast, or a load far out.' },
  grabMiss: { group: 'stuck', after: 3, about: 'A claw closed with a toy in reach but did not get it, 3 times in a row (a grab starts the row again). Detail = the toy.' },
  helpWake: { group: 'stuck', about: 'Calm Hannes was woken for help. Detail = the screen.' },
  helpAgain: { group: 'stuck', about: 'Calm Hannes glowed about a problem and he tapped him to hear it. Detail = the screen.' },
  told: { group: 'stuck', about: 'Hannes had to say that something can\'t be done. Detail = the key of his line.' },
  lessonLeft: { group: 'stuck', about: 'A lesson was closed before its end. Detail = the lesson and the step it was on (c2-bugs-3: its 3rd step).' },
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
  helpRest: { group: 'made', about: 'Hannes was made calm (a tap on his face). Detail = the screen.' },
  lessonStart: { group: 'made', about: 'A lesson on the course map was started. Detail = the lesson.' },
  lessonDone: { group: 'made', about: 'A lesson was played to its end. Detail = the lesson.' },
  programRun: { group: 'made', about: 'A program was run in the lab (the ▶ button). Detail = how many blocks ran.' },
  time: { group: 'time', about: 'Seconds with a screen open, while he was playing. Detail = the screen: shop, hall and lab are the places; build, wires, paint and garage are inside the shop; garden is inside the hall (from the garden card\'s Byrja until he leaves the hall); lesson runs alongside them (from a lesson\'s start until it is closed).' },
  more: { group: 'made', about: 'Notes beyond the day\'s limit, counted together.' },
};

// what Hannes says (the key of his line) that is worth a note: [kind, detail]
const SAID = {
  tooHeavy: ['heavy'], tipped: ['tipped'], lean: ['lean'],
  noPowerWheels: ['noPower', 'wheels'], noPowerArm: ['noPower', 'servo'], noPowerClaw: ['noPower', 'fingers'],
  powerSag: ['sag'], powerFuse: ['fuse'], powerEmpty: ['empty'], powerHot: ['hot'],
  dance: ['dance'], goal: ['goal'], wow: ['bigAir'],
  newRobot: ['robotNew'], copied: ['robotCopy'], codeIn: ['robotCode'], nameNew: ['robotNamed'], binned: ['robotBinned'],
  ...Object.fromEntries(['full', 'ports', 'portsWheel', 'oneBrain', 'noSide', 'socketTaken', 'baseStays', 'wireSame', 'garageFull', 'lastRobot', 'codeBad'].map(key => [key, ['told', key]])),
};

// a version 1 diary's stuck kinds tell which ideas he met (and when): he met them, nothing more is claimed
const MET_BY = { noPower: 'wire', fuse: 'powerShare', sag: 'powerShare', tipped: 'balance', heavy: 'armLoad', empty: 'energy', hot: 'powerLevel' };

/** True for a plain object (not null, not a list). */
const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
/** A whole number 0 … MAX_COUNT made of v (anything else: 0). */
const int = v => (Number.isFinite(v) ? Math.min(MAX_COUNT, Math.max(0, Math.floor(v))) : 0);
/** v when it is a text matching `re`, else `or`. */
const text = (v, re, or = '') => (typeof v === 'string' && re.test(v) ? v : or);
/** The items of list v that `keep` accepts (made by it; null = left out), at most `most` of the newest. */
const list = (v, keep, most = Infinity) => (Array.isArray(v) ? v.map(keep).filter(x => x !== null) : []).slice(-most);
const DAY = /^\d{4}-\d\d-\d\d$/, ID = /^[A-Za-z0-9-]{1,24}$/, WORD = /^[A-Za-z0-9-]{0,24}$/;
// an idea's key: an id, or an id with a part after a dot (a skill and its range, for the lessons later: 'plus.20');
// flags: one letter each (h a l o s now; room for more, e.g. how he worked)
const IDEA = /^[A-Za-z0-9-]{1,24}(\.[A-Za-z0-9-]{1,16})?$/, FLAGS = /^[a-z]{0,16}$/;
/** A day, or '' (a stage not reached). */
const dayOr = v => text(v, DAY);
/** A number as two digits: 7 → '07'. @param {number} n */
const two = n => String(n).padStart(2, '0');
/** [key, count] pairs from a plain object of counts (or such a list): ids and counts over 0 only. @returns {[string, number][]} */
const pairs = v => (isObj(v) ? Object.entries(v) : Array.isArray(v) ? v : []).filter(p => Array.isArray(p) && ID.test(p[0]) && int(p[1]) > 0).map(p => [p[0], int(p[1])]);

/**
 * Whatever was stored as a list of detailed days (v1 days or v2 `detail`), cleaned: anything that isn't a day or a
 * note is left out, so a damaged diary is simply shorter – or empty.
 * @param {any} days
 * @returns {DiaryDay[]}
 */
function cleanDays(days) {
  return list(days, d => {
    if (!isObj(d) || !DAY.test(d.day) || !isObj(d.notes)) return null;
    /** @type {DiaryDay} */
    const day = { day: d.day, notes: {} };
    for (const [key, v] of Object.entries(d.notes).slice(0, MAX_NOTES + 1)) {
      if (!/^[A-Za-z]{1,12}:[A-Za-z0-9-]{0,24}$/.test(key) || !Array.isArray(v) || !(v[0] >= 1) || !/^\d\d:\d\d$/.test(v[1])) continue;
      day.notes[key] = [Math.min(MAX_COUNT, Math.floor(v[0])), v[1]];
    }
    return day;
  });
}

/** A stored day line, cleaned (see DayLine in src/types.d.ts); null when it isn't one. @returns {DayLine | null} */
function cleanLine(l) {
  if (!isObj(l) || !DAY.test(l.d)) return null;
  /** @type {DayLine} */
  const line = {
    d: l.d, min: Object.fromEntries(pairs(l.min)), s: int(l.s),
    ep: list(l.ep, e => (Array.isArray(e) && IDEA.test(e[0]) && ID.test(e[1])
      ? /** @type {DayLine['ep'][number]} */ ([e[0], e[1], text(e[2], WORD), int(e[3]), text(e[4], FLAGS), dayOr(e[5]), text(e[6], WORD)]) : null), 40),
    new: list(l.new, id => text(id, ID, null), 40), ex: list(l.ex, k => text(k, ID, null), 20), loops: int(l.loops), robots: int(l.robots),
    hard: pairs(l.hard), goals: [int(l.goals?.[0]), int(l.goals?.[1])],
  };
  if (l.old) line.old = 1;
  return line;
}

/** A stored week line, cleaned (see WeekLine in src/types.d.ts); null when it isn't one. @returns {WeekLine | null} */
function cleanWeek(w) {
  if (!isObj(w) || !DAY.test(w.w)) return null;
  return {
    w: w.w, n: int(w.n), min: Object.fromEntries(pairs(w.min)), s: int(w.s),
    ep: Object.fromEntries((isObj(w.ep) ? Object.entries(w.ep) : []).filter(([k, n]) => IDEA.test(k.split(':')[0]) && /^[a-z]{1,12}$/.test(k.split(':')[1] ?? '') && int(n) > 0).map(([k, n]) => [k, int(n)])),
    new: list(w.new, id => text(id, ID, null), 60), ex: list(w.ex, k => text(k, ID, null), 20), loops: int(w.loops), robots: int(w.robots),
    hard: pairs(w.hard), goals: [int(w.goals?.[0]), int(w.goals?.[1])],
  };
}

/** A stored open episode, cleaned; null when it isn't one. @returns {Episode | null} */
function cleanEpisode(e) {
  if (!isObj(e) || !IDEA.test(e.k) || typeof e.r !== 'string' || !DAY.test(e.d) || !isObj(e.b)) return null;
  const b = Object.fromEntries(Object.entries(e.b).filter(([, v]) => typeof v === 'string' || Number.isFinite(v) || (Array.isArray(v) && v.every(Number.isFinite))));
  return { k: e.k, r: e.r.slice(0, 40), d: e.d, on: text(e.on, DAY, e.d), i: int(e.i), by: text(e.by, WORD), b, t: int(e.t), h: text(e.h, WORD), a: e.a ? 1 : 0, s: e.s ? 1 : 0 };
}

/** A day or week line without its empty fields (0, '', [], {}), as it is stored – cleanLine and cleanWeek put them back. */
const pack = l => Object.fromEntries(Object.entries(l).filter(([, v]) => !(v === 0 || v === '' || (Array.isArray(v) ? !v.length || v.every(x => x === 0) : isObj(v) && !Object.keys(v).length))));

/** An empty diary (version 2). @returns {DiaryBook} */
export const freshBook = () => ({ v: VERSION, detail: [], days: [], weeks: [], ...freshMind(), v1: '' });

/** The Monday of a day's week, as a day. @param {string} day */
export function mondayOf(day) {
  const at = dayNumber(day);
  return new Date((at - ((new Date(at * 86400000).getUTCDay() + 6) % 7)) * 86400000).toISOString().slice(0, 10);
}

/**
 * Day lines older than DAY_WEEKS weeks (counted from `today`) are merged into their week's line: minutes, sessions,
 * episodes per idea and outcome, new part ids, experiments, loops, robots, stuck moments and goals summed.
 * @param {DiaryBook} book
 * @param {string} today
 */
function roll(book, today) {
  const t = dayNumber(today);
  while (book.days.length && t - dayNumber(book.days[0].d) >= DAY_WEEKS * 7) {
    const day = book.days.shift(), w = mondayOf(day.d);
    let week = book.weeks.find(x => x.w === w);
    if (!week) { week = { w, n: 0, min: {}, s: 0, ep: {}, new: [], ex: [], loops: 0, robots: 0, hard: [], goals: [0, 0] }; book.weeks.push(week); }
    week.n++;
    for (const [room, m] of Object.entries(day.min)) week.min[room] = (week.min[room] ?? 0) + m;
    for (const [idea, outcome] of day.ep) week.ep[`${idea}:${outcome}`] = (week.ep[`${idea}:${outcome}`] ?? 0) + 1;
    week.new.push(...day.new);
    week.ex.push(...day.ex.filter(k => !week.ex.includes(k)));
    for (const [kind, n] of day.hard) { const h = week.hard.find(p => p[0] === kind); if (h) h[1] += n; else week.hard.push([kind, n]); }
    Object.assign(week, { s: week.s + day.s, loops: week.loops + day.loops, robots: week.robots + day.robots, goals: [week.goals[0] + day.goals[0], week.goals[1] + day.goals[1]] });
  }
  book.weeks.sort((a, b) => (a.w < b.w ? -1 : 1));
}

/**
 * A day's counts from its detailed notes, for its day line: minutes per room (a room's own: its time without the
 * screens inside it – the workshop's modes, the hall's garden) and in a lesson (ALONGSIDE), sessions, robots made, and
 * the stuck moments per kind (the HARD most frequent, most first).
 * @param {DiaryDay['notes']} notes
 */
export function countsOf(notes) {
  /** @type {Record<string, number>} */
  const seconds = {}, hard = {};
  let s = 0, robots = 0;
  for (const [key, [n]] of Object.entries(notes)) {
    const [kind, detail] = key.split(':');
    if (kind === 'time') seconds[detail] = n;
    else if (kind === 'session') s = n;
    else if (['robotNew', 'robotCopy', 'robotCode'].includes(kind)) robots += n;
    else if (KINDS[kind]?.group === 'stuck') hard[kind] = (hard[kind] ?? 0) + n;
  }
  for (const [room, inside] of Object.entries(INSIDE)) seconds[room] = Math.max(0, (seconds[room] ?? 0) - inside.reduce((sum, screen) => sum + (seconds[screen] ?? 0), 0));
  const min = Object.fromEntries([...ROOMS, ...ALONGSIDE].map(room => /** @type {[string, number]} */ ([room, Math.round((seconds[room] ?? 0) / 60)])).filter(([, m]) => m > 0));
  return { min, s, robots, hard: /** @type {[string, number][]} */ (Object.entries(hard).sort((a, b) => b[1] - a[1]).slice(0, HARD)) };
}

/**
 * Any stored diary as version 2 (see the top of this file). A version 2 diary is cleaned (reading it twice gives the
 * same); a version 1 diary is upgraded: its newest days stay in detail, every day gets a line from its counts (minutes,
 * sessions, robots, stuck moments, part ids used for the first time) marked `old` – no episodes, nothing claimed –
 * and the ideas he met get their first day from the stuck moments. Anything else is an empty diary. today: for the
 * week lines.
 * @param {any} stored
 * @param {string} today
 * @returns {DiaryBook}
 */
export function upgradeDiary(stored, today) {
  const book = freshBook();
  if (isObj(stored) && stored.v === VERSION) {
    Object.assign(book, {
      detail: cleanDays(stored.detail).slice(-DETAIL_DAYS), days: list(stored.days, cleanLine), weeks: list(stored.weeks, cleanWeek),
      ideas: Object.fromEntries(Object.entries(isObj(stored.ideas) ? stored.ideas : {}).filter(([k, v]) => IDEA.test(k) && Array.isArray(v)).map(([k, v]) => [k, [0, 1, 2].map(i => dayOr(v[i]))])),
      open: list(stored.open, cleanEpisode, 12), seen: list(stored.seen, id => text(id, ID, null)), v1: dayOr(stored.v1),
    });
  } else if (isObj(stored)) {
    const days = cleanDays(stored.days);
    for (const day of days) {
      const line = { ...freshLine(day.day), ...countsOf(day.notes), old: 1 };
      for (const key of Object.keys(day.notes)) {
        const [kind, detail] = key.split(':');
        if (kind === 'partOn' && detail && !book.seen.includes(detail)) { book.seen.push(detail); line.new.push(detail); }
        if (MET_BY[kind]) book.ideas[MET_BY[kind]] ??= [day.day, '', ''];
      }
      book.days.push(line);
    }
    book.detail = days.slice(-DETAIL_DAYS);
  }
  book.days.sort((a, b) => (a.d < b.d ? -1 : 1));
  roll(book, today);
  return book;
}

/**
 * What changed between a robot as it was and as it is now, as notes: [kind, detail, how many] for parts put on and
 * taken off (per part id) and wires made and taken away – counted as plugs: a side of wheels on one plug is one wire
 * (src/parts/drive.js) – and a change that only gave a part new paint is one 'paint'.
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
  const wires = plugsOf(after).length - plugsOf(before).length;
  if (wires) notes.push([wires > 0 ? 'wire' : 'wireOff', '', Math.abs(wires)]);
  /** The paint of every part of a robot, as one text. @param {SavedRobot} robot */
  const paints = robot => JSON.stringify(robot.parts.map(p => p.paint ?? null));
  if (!notes.length && paints(before) !== paints(after)) notes.push(['paint', '', 1]);
  return notes;
}

/**
 * Make a diary. storage: where it is kept (localStorage in the game, a fake in the tests; none: it only lasts until
 * the page closes); key: its storage key; now(): the clock; later(fn): run fn a moment later (the delayed write).
 * @param {{ storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null, key?: string, now?: () => Date, later?: (fn: () => void) => void }} [options]
 */
export function createDiary({ storage = null, key = '', now = () => new Date(), later = fn => { setTimeout(fn, WRITE_MS); } } = {}) {
  /** @type {DiaryBook | null} */
  let book = null;                         // everything kept (read from the storage the first time it is needed)
  /** @type {ReturnType<typeof createLearner> | null} */
  let learner = null;                      // the learning watcher, on the book's mind and today's line
  let waiting = false;                     // a write is on its way
  /** @type {Record<string, number[]>} */
  const rows = {};                         // per kind with `after`: when each of the last times in a row happened (ms)
  /** @type {Map<string, { since: number | null, spent: number }>} */
  const open = new Map();                  // the screens open now: since when it has been counting (ms; null while paused), ms counted before
  const COPY = key + '.v1';                // where a version 1 diary is kept for a while, as it was

  /** Ask the storage, quietly: a storage that refuses is never worth a problem (null then). */
  const ask = fn => { try { return fn(); } catch (e) { return null; } };

  /**
   * The book (read and upgraded once; a diary that can't be read is empty). A version 1 diary is first copied, as it
   * was, to its own key; the copy goes after KEEP_V1 days.
   */
  function all() {
    if (book) return book;
    const today = dayOf(now()), stored = ask(() => storage?.getItem(key)) ?? null;
    let parsed = null;
    try { parsed = JSON.parse(stored || 'null'); } catch (e) { /* unreadable: an empty diary */ }
    book = upgradeDiary(parsed, today);
    if (stored && parsed?.v !== VERSION) {
      if (ask(() => storage.getItem(COPY)) === null) ask(() => storage.setItem(COPY, stored));
      book.v1 = today;
      changed();
    }
    if (book.v1 && dayNumber(today) - dayNumber(book.v1) > KEEP_V1) { ask(() => storage?.removeItem(COPY)); book.v1 = ''; changed(); }
    return book;
  }

  /** Today's day line (a new one when the day is new; the oldest are merged into weeks, with their counts final). */
  function line() {
    const b = all(), today = dayOf(now());
    if (b.days.at(-1)?.d !== today) { refresh(); b.days.push(freshLine(today)); roll(b, today); }
    return b.days.at(-1);
  }

  /** The learning watcher, on this diary's book. */
  const learn = () => (learner ??= createLearner({ mind: all(), line, now }));

  /** Bring the day lines of the detailed days up to date with their counts. */
  function refresh() {
    const b = all();
    for (const day of b.detail) { const l = b.days.find(x => x.d === day.day); if (l) Object.assign(l, countsOf(day.notes)); }
  }

  /** Write the diary now, its lines packed (quietly gives up when the browser refuses: the diary is never worth a problem). */
  function write() {
    waiting = false;
    refresh();
    const b = all();
    ask(() => storage?.setItem(key, JSON.stringify({ ...b, days: b.days.map(pack), weeks: b.weeks.map(pack) })));
  }

  /** Something changed: write it a moment later (one write for everything noted meanwhile). */
  function changed() {
    if (!storage || waiting) return;
    waiting = true;
    later(write);
  }

  /** Count `amount` more of `kind` (about `detail`) on today's page. */
  function count(kind, detail, amount) {
    const at = now(), today = dayOf(at), b = all();
    if (b.detail.at(-1)?.day !== today) { refresh(); b.detail.push({ day: today, notes: {} }); b.detail.splice(0, b.detail.length - DETAIL_DAYS); line(); }
    const notes = b.detail.at(-1).notes;
    let name = `${kind}:${String(detail).replace(/[^A-Za-z0-9-]/g, '').slice(0, 24)}`;
    if (!notes[name] && Object.keys(notes).length >= MAX_NOTES) name = 'more:';
    notes[name] = [Math.min(MAX_COUNT, (notes[name]?.[0] ?? 0) + amount), `${two(at.getHours())}:${two(at.getMinutes())}`];
    changed();
  }

  /**
   * Note a moment: a kind from KINDS, what it was about (an id from the game's code – never anything he typed) and
   * how many (1; a sum for squares and seconds). A kind with `after` is only written when its row is full. A part
   * let go away from the rings, and help asked for, are told to the learning watcher too.
   * @param {string} kind
   * @param {string} [detail]
   * @param {number} [amount]
   */
  function note(kind, detail = '', amount = 1) {
    const rule = KINDS[kind];
    amount = Math.round(amount);
    if (!rule || !(amount >= 1)) return;
    if (kind === 'missed' || kind === 'grabMiss') learn().missed(kind === 'missed' ? 'snap' : 'grip');
    if (kind === 'helpWake' || kind === 'helpAgain') learn().asked();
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

  /** Tell the learning watcher something (fn(watcher)), and write it a moment later. */
  const tell = fn => { fn(learn()); changed(); };

  /** Start again from book `b` (empty, or loaded from a backup): written now; the time on screens counts from now. @param {DiaryBook} b */
  function begin(b) {
    book = b;
    const t = now().getTime();
    for (const o of open.values()) if (o.since !== null) o.since = t;
    learner = null;
    ask(() => storage?.removeItem(COPY));
    write();
  }

  return /** @satisfies {Sealed} */ ({
    note,

    /**
     * It went well this time: the row of `kind` (a kind with `after`) starts again; a part (detail: its id) that
     * snapped onto a ring, or a toy the claw caught, after misses is told to the learning watcher.
     * @param {string} kind
     * @param {string} [detail]
     */
    ok(kind, detail = '') {
      delete rows[kind];
      if (kind === 'missed' || kind === 'grabMiss') tell(l => l.got(kind === 'missed' ? 'snap' : 'grip', detail));
    },

    /** Hannes said the line with this key: noted when it is a sign of something (SAID); the watcher hears every line. @param {string} key */
    said(key) {
      if (Object.hasOwn(SAID, key)) note(SAID[key][0], SAID[key][1]);
      tell(l => l.said(key));
    },

    /** Hannes's line with this key was on screen (he could read it). @param {string} key */
    shown(key) { tell(l => l.shown(key)); },

    /**
     * His robot changed from `before` to `after`: note the parts, wires and paint (see robotChange).
     * @param {SavedRobot} before
     * @param {SavedRobot} after
     */
    change(before, after) { for (const n of robotChange(before, after)) note(...n); },

    /**
     * The robot on the pad was built: its id, facts (src/workshop/facts.js) and why ('change', 'undo', 'show').
     * @param {string} id
     * @param {RobotFacts} facts
     * @param {Rebuilt} why
     */
    robot(id, facts, why) { tell(l => l.robot(id, facts, why)); },

    /**
     * He left the hall after driving robot `id`: seconds he drove or moved it, seconds it lifted with power.
     * @param {string} id
     * @param {{ seconds: number, lift: number }} stats
     */
    drive(id, stats) { tell(l => l.drive(id, stats)); },

    /** An experiment in the hall ('moon', 'mars', 'geysir', 'boost' …). @param {string} kind */
    tried(kind) { tell(l => l.tried(kind)); },

    /**
     * He finished lesson `id` of the course, whose idea is `idea` (src/learn/lessons/): how many visits to the hall it
     * took (the learning watcher's lesson()).
     * @param {string} idea
     * @param {string} id
     * @param {{ visits: number }} result
     */
    lesson(idea, id, result) { tell(l => l.lesson(idea, id, result)); },

    /** A screen (a place: shop, hall; a workshop mode: build, paint, wires, garage) opens: its time starts. @param {string} screen */
    opened(screen) {
      step(screen);
      if (!open.has(screen)) open.set(screen, { since: now().getTime(), spent: 0 });
      if (screen === 'hall') tell(l => l.hall());
    },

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

    /** Everything kept, up to date (a copy: changing it changes nothing). @returns {DiaryBook} */
    book() {
      refresh();
      return structuredClone(all());
    },

    /** The version 1 diary as it was before the upgrade (its copy, while kept), or null. */
    old() { return all().v1 ? ask(() => storage?.getItem(COPY)) ?? null : null; },

    /** Empty the diary, its old copy too (the "Hreinsa" button in the grown-up menu); the time on screens counts from now. */
    clear() { begin(freshBook()); },

    /**
     * Take Námsferill from a backup file's part (see readDiary) in place of this one – the old copy goes, it isn't
     * this book's. Returns false, and changes nothing, when the part can't be read.
     * @param {any} part
     */
    restore(part) {
      const loaded = readDiary(part, dayOf(now()));
      if (!loaded) return false;
      begin({ ...loaded, v1: '' });
      return true;
    },
  });
}

/**
 * What a diary file holds (also Námsferill's part of a backup file): everything kept (the book, with its storage
 * version `v`), the version 1 diary it was upgraded from (while its copy is kept) and what each kind of note means.
 * @param {DiaryBook} book
 * @param {string | null} old  the version 1 diary's text, or null
 * @param {string} version  the game's version
 * @param {Date} [now]
 */
export function diaryPart(book, old, version, now = new Date()) {
  const kinds = Object.fromEntries(Object.entries(KINDS).map(([kind, k]) => [kind, k.about]));
  let before = null;
  try { before = JSON.parse(old ?? 'null'); } catch (e) { before = old; }
  return { game: FILE_MARK, savedAt: now.toISOString(), version, ...book, before, kinds };
}

/**
 * The text of a diary file a grown-up can save and send (what diaryPart holds).
 * @param {DiaryBook} book
 * @param {string | null} old
 * @param {string} version
 * @param {Date} [now]
 */
export const diaryFile = (book, old, version, now = new Date()) => JSON.stringify(diaryPart(book, old, version, now), null, 1);

/**
 * The book in a diary file's contents (a backup's Námsferill part), upgraded as a stored diary is (upgradeDiary), or
 * null when it isn't one: not ours, or from a storage version this game doesn't know (a newer game's).
 * @param {any} part
 * @param {string} today
 * @returns {DiaryBook | null}
 */
export function readDiary(part, today) {
  if (!isObj(part) || part.game !== FILE_MARK || !Number.isInteger(part.v) || part.v < 1 || part.v > VERSION) return null;
  return upgradeDiary(part, today);
}

/** The game's own diary. Until startDiary() gives it a storage it keeps nothing (so the tests of other files write nowhere). */
export let diary = createDiary();

/**
 * Start the game's diary on this storage and key (src/main.js, once). Returns it.
 * @param {Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>} storage
 * @param {string} key
 */
export function startDiary(storage, key) {
  diary = createDiary({ storage, key });
  return diary;
}
