// @ts-check
/* ---------------------------------------------------------------
   Saving. Everything the game remembers is one JSON object in the
   browser's localStorage, with two safety nets (the same pattern as
   Fjársjóðskistan):
     KEY          the save
     KEY.backup   the last save that loaded fine (written once per start)
     KEY.broken   an unreadable save is parked here instead of being lost
   Rules: never rename an id that a save stores; a new field gets a
   default in freshState() and is read carefully in upgrade(); bump
   SAVE_VERSION only together with a migration in upgrade().
   A backup file (the grown-up menu) carries the save and, as a part
   of its own, Námsferill (src/core/diary.js); each part is read on its
   own, so a missing or damaged Námsferill part never touches the save.
   The storage and the error reporter are passed in, so tests can run
   this file without a browser.
   --------------------------------------------------------------- */
import { freshSettings, cleanSettings } from './settings.js';
import { freshHelp, cleanHelp } from './help.js';
import { freshLearning, cleanLearning } from '../learn/progress.js';
import { freshWishes, cleanWishes } from '../rewards/wishes.js';
import { freshLab, cleanLab } from '../logic/program.js';
import { freshEgg, cleanEgg } from '../rewards/egg.js';
import { cleanProps, cleanCourses } from '../sim/arrange.js';
import { cleanBelts } from '../arena/belts.js';
import { freshAdapt, cleanAdapt } from '../arena/answers.js';
import { parseAddress } from './report-address.js';

export const KEY = 'robotami.v1';             // the live game's save (the preview's is 'robotami-preview.v1')
export const SAVE_VERSION = 1;
export const BIN_SIZE = 5;                    // robots the garage's recycle bin keeps (src/workshop/garage.js)
const BACKUP_MARK = 'robotami-backup';        // marks a backup file as ours

/** Default state: everything the game remembers. @returns {GameState} */
export function freshState() {
  return {
    version: SAVE_VERSION,
    settings: freshSettings(), // the grown-up menu's settings: sound, music, vibration, calm motion, math level, font (src/core/settings.js)
    robots: [],                // his robots; the first is the one on the assembly pad (src/workshop/garage.js)
    recycled: [],              // the garage's recycle bin: the last BIN_SIZE robots he threw away, newest first
    lastBackup: '',            // when a grown-up last saved a backup file (ISO time)
    gifts: { opened: [] },     // the ids of the gifts he has opened (src/rewards/gifts.js); an opened gift stays his
    help: freshHelp(),         // Hannes's help: the grown-up's level, resting or not, what he did himself (src/core/help.js)
    learning: freshLearning(), // the course: the lessons he started, finished and skipped, his band per math area (src/learn/progress.js)
    garden: { stars: 0 },      // the most stars he has earned in the test hall's garden, 0–3 (src/sim/garden.js)
    wishes: freshWishes(),     // Hannes's wish of the day: today's, done or not, told or not; the ones done lately (src/rewards/wishes.js)
    fights: { bouts: 0, won: 0, foe: 'kubbur', belts: {}, adapt: freshAdapt() }, // the ring: bouts fought (the next bout's seed) and won, the opponent he picked last (src/scenes/fight.js), each robot's belts (src/arena/belts.js), what each opponent has seen him win with (src/arena/answers.js)
    lab: freshLab(),           // the lab: the row he builds for each robot (by its id), his shelf of programs and its bin (src/logic/program.js)
    egg: freshEgg(),           // the letter hunt: the letters he has found, sessions since the last find or hint, the last hint (src/rewards/egg.js)
    theatre: { seen: false },  // the robot theatre: he has seen the first show, Hannes's duet (src/logic/duet.js); after it his own rows play
    reportHome: { on: false, sent: '', at: '', address: '' },   // the daily report to the owner: the grown-up's switch (off), the day and time it last went, the pasted address#secret (this iPad only; src/core/report-home.js)
    hall: { props: null, course: 0, courses: [null, null, null] },   // his own test hall (Brautasmiðja, src/sim/arrange.js): the props as he placed them, null = the hall as built; he keeps three courses (the one he is on, 0–2, is `props` too and saves itself)
  };
}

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
 * Turn whatever was stored (or imported) into a valid current-version state.
 * Every field is checked on its own, so a damaged or strange value falls back to its default
 * instead of breaking the game. Add migrations here when SAVE_VERSION goes up:
 *   if (d.version < 2) { ...change d... }
 * @param {any} d  whatever was stored: it may be anything
 * @returns {GameState}
 */
export function upgrade(d) {
  const s = freshState();
  if (!isObj(d)) return s;
  s.settings = cleanSettings(d.settings);
  // every robot is kept, even more than the garage's limit (it is checked where robots are added): never one lost
  if (Array.isArray(d.robots)) s.robots = d.robots.filter(r => isObj(r) && typeof r.id === 'string');
  if (Array.isArray(d.recycled)) s.recycled = d.recycled.filter(r => isObj(r) && typeof r.id === 'string').slice(0, BIN_SIZE);
  if (typeof d.lastBackup === 'string' && d.lastBackup.length < 40) s.lastBackup = d.lastBackup;
  // opened gifts: every id-like text is kept, also one this version doesn't know (a save from a newer version)
  if (Array.isArray(d.gifts?.opened)) s.gifts.opened = [...new Set(d.gifts.opened.filter(id => typeof id === 'string' && /^[a-z0-9-]{1,40}$/.test(id)))].slice(0, 400);
  s.help = cleanHelp(d.help);                 // a save from before 0.3.4 has none: the defaults
  s.learning = cleanLearning(d.learning);     // a save from before the course has none: nothing started yet
  s.garden.stars = Math.round(num(d.garden?.stars, 0, 3, 0));   // a save from before the garden has none: no stars yet
  s.wishes = cleanWishes(d.wishes);           // a save from before the wishes has none: no wish yet
  // a save from before the ring has fought nothing yet
  s.fights.bouts = Math.round(num(d.fights?.bouts, 0, Number.MAX_SAFE_INTEGER, 0));
  s.fights.won = Math.round(num(d.fights?.won, 0, s.fights.bouts, 0));
  if (typeof d.fights?.foe === 'string' && /^[a-z0-9-]{1,20}$/.test(d.fights.foe)) s.fights.foe = d.fights.foe;   // (an id this version doesn't know: the ring starts with its first opponent)
  s.fights.belts = cleanBelts(d.fights?.belts);    // (a save from before the belts: none won yet)
  s.fights.adapt = cleanAdapt(d.fights?.adapt);   // a save from before the opponents answered has none: nothing seen yet
  // a save from before the lab has none: no programs yet; from before the shelf: its rows go onto the shelf. Each block
  // kept clean (a block this version doesn't know is left out)
  s.lab = cleanLab(d.lab);
  s.egg = cleanEgg(d.egg);                    // a save from before the letter hunt has none: nothing found yet
  s.theatre.seen = d.theatre?.seen === true;  // a save from before the duet has none: the first show is still to come
  // the report home: off unless the save says on, its stamps only when they look like a day and a time (a save from
  // before it has none: off, never sent)
  s.reportHome.on = d.reportHome?.on === true;
  if (typeof d.reportHome?.sent === 'string' && /^\d{4}-\d\d-\d\d$/.test(d.reportHome.sent)) s.reportHome.sent = d.reportHome.sent;
  if (typeof d.reportHome?.at === 'string' && /^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(d.reportHome.at)) s.reportHome.at = d.reportHome.at;
  if (parseAddress(d.reportHome?.address)) s.reportHome.address = d.reportHome.address.trim();   // only a line that reads as address#secret
  s.hall.props = cleanProps(d.hall?.props);   // a save from before Brautasmiðja has none: the hall as built
  s.hall.course = [0, 1, 2].includes(d.hall?.course) ? d.hall.course : 0;
  s.hall.courses = cleanCourses(d.hall?.courses);   // (a save from before the courses has none: three halls as built)
  s.hall.courses[s.hall.course] = s.hall.props;     // the one he is on is his hall now
  return s;
}

/**
 * The save store for one storage (localStorage in the game, a fake in tests).
 * report(code, detail, err) is RA.report: problems are logged, never thrown. saveKey = the save's key (KEY, or this copy's
 * own: the preview keeps its save apart from the live game's on a shared device); its .backup and .broken sit beside it.
 * @param {Pick<Storage, 'getItem' | 'setItem'>} storage
 * @param {LogProblem} report
 * @param {string} [saveKey]
 */
export function createStore(storage, report, saveKey = KEY) {
  const backup = saveKey + '.backup', broken = saveKey + '.broken';
  /** Read stored JSON: { raw text, data } where data is null when missing or unreadable. */
  function readJSON(key) {
    let raw = null;
    try { raw = storage.getItem(key); } catch (e) { report('RA-S03', key, e); return { raw: null, data: null }; }
    try { const d = JSON.parse(raw || 'null'); return { raw, data: isObj(d) ? d : null }; }
    catch (e) { return { raw, data: null }; }
  }

  /** Write one key; false (and logged as RA-S01) if the browser refused. */
  function write(key, text, what) {
    try { storage.setItem(key, text); return true; } catch (e) { report('RA-S01', what, e); return false; }
  }

  return /** @satisfies {Sealed} */ ({
    ok: true,                  // false while the browser refuses to store anything
    /** Read the state. A damaged save is parked in .broken and the backup copy is used (RA-S02). */
    load() {
      const main = readJSON(saveKey);
      if (main.data) { write(backup, main.raw, 'backup copy'); return upgrade(main.data); }
      if (main.raw) { report('RA-S02', main.raw.length + ' characters'); write(broken, main.raw, 'parking the damaged save'); }
      return upgrade(readJSON(backup).data);
    },
    /** Write the whole state; remembers whether it worked so the grown-up menu can say so. @param {GameState} state */
    save(state) { this.ok = write(saveKey, JSON.stringify(state), 'save'); return this.ok; },
  });
}

/**
 * What a backup file holds: the save (`state`) and Námsferill's part beside it (`diary`: what a diary file holds,
 * diaryPart in src/core/diary.js, with its own version; left out when null). The daily report home sends one too.
 * The report's address and secret never go in it (D-171): they stay on the iPad they were pasted on.
 * @param {GameState} state
 * @param {object | null} [diary]
 * @param {Date} [now]
 */
export const backupOf = (state, diary = null, now = new Date()) => ({
  game: BACKUP_MARK, savedAt: now.toISOString(), state: { ...state, reportHome: { ...state.reportHome, address: '' } }, ...(diary && { diary }),
});

/** The text of a backup file (see backupOf). @param {Parameters<typeof backupOf>} args */
export const backupText = (...args) => JSON.stringify(backupOf(...args), null, 1);

/**
 * What a backup file's text holds: { state (the save, upgraded), diary (Námsferill's part as it is in the file – the
 * diary reads it itself: readDiary in src/core/diary.js – or null when the file has none) }, or null if it isn't one
 * of ours (the caller logs RA-S04). A backup from before Námsferill travelled has no diary part.
 * @param {string} text
 * @returns {{ state: GameState, diary: any } | null}
 */
export function readBackup(text) {
  try {
    const f = JSON.parse(text);
    return isObj(f) && f.game === BACKUP_MARK && isObj(f.state) ? { state: upgrade(f.state), diary: f.diary ?? null } : null;
  } catch (e) { return null; }
}
