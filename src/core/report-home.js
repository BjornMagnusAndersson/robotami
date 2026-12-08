// @ts-check
/* ---------------------------------------------------------------
   The report home: once a day, a short report from his iPad to the
   owner's own Google Sheet (D-130) – only while a grown-up has turned
   on "Senda framvindu til Magnúsar" in the grown-up menu (off in a
   new save). One way: nothing comes back but "ok".
   What goes (packageOf, pure):
   - the game's version, build and copy (live or a preview);
   - for each day since the last send (that day again too: it was
     still going on) a row – minutes in all and per room, minutes in
     lessons, sessions, robots made, lessons finished and left, the
     parts put on most, the stuck moments, and "worth a look"
     (src/core/worth.js: a lesson started again and again and not
     finished, the same stuck moment repeating … – a few plain-English
     lines);
   - every noted moment of those days, counted by kind and detail
     (the play diary's notes, src/core/diary.js – ids only);
   - lessons finished, letters found, robots kept, in all;
   - the error log's lines (RA-…) since the last send, each with the trail
     of steps he took before it (src/errors.js; ids only);
   - the whole save as a backup file (the same as the grown-up menu
     saves, Námsferill beside it), every robot's name left out: a
     name is the one thing he types.
   When: the first start of a calendar day (a little after the start,
   never in its way), when the iPad comes online, and when the switch
   is turned on. Offline, or a send that fails: tried again the next
   time. A send that went through stamps the save (`reportHome.sent`:
   that day, `at`: that moment); turning the switch off stops a send
   on its way. Never touches the simulation; the clock, fetch and the
   error log are passed in, so the tests run this without a browser.
   Where it goes is not in this code (it is public): a grown-up pastes the script's address and secret into the
   grown-up menu (src/core/report-address.js, D-171); they stay in that iPad's save. Every post carries the secret;
   the script answers "no" to a post without the right one. "Prófa" sends a small test post (nothing is written).
   The receiving end is the owner's Apps Script (private/report-home/).
   --------------------------------------------------------------- */
import { ROOMS, ALONGSIDE, KINDS, diaryPart } from './diary.js';
import { dayOf } from './learn.js';
import { worthALook } from './worth.js';
import { T } from '../text/is.js';
import { backupOf } from './save.js';
import { parseAddress } from './report-address.js';

const MARK = 'robotami-report';               // marks the package as ours (the Apps Script checks it)
const DAY_PARTS = 3, ALL_PARTS = 5;           // the parts put on most: per day, and over all the days sent

/** How the owner knows a lesson: its Icelandic title and its id. @param {string} id */
const lessonName = id => `${T.lessons[id]?.title ?? id} (${id})`;
const WAIT_MS = 30000;                       // a send that hasn't answered by then has failed (tried again next time)

/**
 * [id, count] pairs, the largest first (the same counts: by id), at most `most`.
 * @param {Record<string, number>} counts
 * @param {number} most
 * @returns {[string, number][]}
 */
const top = (counts, most) => Object.entries(counts).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, most);

/**
 * The save as it is sent: a copy with every robot's name left out (also in the recycle bin) – nothing he typed leaves
 * the iPad. The rest is the save as it is.
 * @param {GameState} state
 * @returns {GameState}
 */
export function nameless(state) {
  const copy = structuredClone(state);
  for (const r of [...copy.robots, ...copy.recycled]) r.name = '';
  return copy;
}

/**
 * The package one send carries (see the top of this file), from the save, the diary's book (diary.book()), the error
 * log (RA.list()), what this game is ({ version, build, home }) and the time now. Pure.
 * @param {{ state: GameState, book: DiaryBook, diaryPart: object | null, errors: ErrorEntry[],
 *   game: { version: string, build: string, home: string }, now: Date }} from
 */
export function packageOf({ state, book, diaryPart, errors, game, now }) {
  const today = dayOf(now), { sent, at } = state.reportHome;
  const inRange = d => d >= sent && d <= today;                 // the days this send covers (all, the first time)
  /** @type {Map<string, DiaryDay['notes']>} */
  const notes = new Map(book.detail.filter(d => inRange(d.day)).map(d => [d.day, d.notes]));
  /** @type {[string, string, string, string, number][]} */
  const moments = [];                                           // [day, group, kind, detail, count]
  /** @type {Record<string, number>} */
  const allParts = {};
  for (const [day, dayNotes] of notes) {
    for (const [key, [n]] of Object.entries(dayNotes)) {
      const [kind, detail] = key.split(':');
      moments.push([day, KINDS[kind]?.group ?? '', kind, detail, n]);
      if (kind === 'partOn') allParts[detail] = (allParts[detail] ?? 0) + n;
    }
  }
  /** The details of one kind noted on a day, as { detail: count }. @param {string} day @param {string} kind */
  const of = (day, kind) => {
    /** @type {Record<string, number>} */
    const out = {};
    for (const [key, [n]] of Object.entries(notes.get(day) ?? {})) if (key.startsWith(kind + ':')) out[key.slice(kind.length + 1)] = n;
    return out;
  };
  const days = book.days.filter(l => inRange(l.d)).map(l => ({
    day: l.d,
    minutes: ROOMS.reduce((sum, room) => sum + (l.min[room] ?? 0), 0),
    rooms: Object.fromEntries(ROOMS.filter(room => l.min[room]).map(room => [room, l.min[room]])),
    lesson: ALONGSIDE.reduce((sum, what) => sum + (l.min[what] ?? 0), 0),
    sessions: l.s,
    robotsMade: l.robots,
    lessonsDone: Object.keys(of(l.d, 'lessonDone')),
    lessonsLeft: Object.keys(of(l.d, 'lessonLeft')),
    programs: Object.values(of(l.d, 'programRun')).reduce((a, b) => a + b, 0),
    parts: top(of(l.d, 'partOn'), DAY_PARTS),
    stuck: l.hard,
    look: worthALook(notes.get(l.d) ?? {}, l.hard, lessonName),
  }));
  const done = Object.entries(state.learning.lessons).filter(([, e]) => e.t > 0).map(([id]) => id);
  return {
    game: MARK, v: 1, ...game, sentAt: now.toISOString(), today, since: sent,
    days, moments,
    lessons: { done: done.length, ids: done },
    letters: state.egg.found.length,
    robots: state.robots.length,
    parts: top(allParts, ALL_PARTS),
    errors: errors.filter(e => !at || e.last > at),
    save: backupOf(nameless(state), diaryPart, now),
  };
}

/**
 * The report home for this game: due() says whether a send should go now, send() sends when due, changed() is called
 * when the grown-up taps the switch, ping() tries the address once (for "Prófa"). game: { state, persist() } – the
 * address is state.reportHome.address, read at every send; diary: the play diary (its book, its old copy); now(),
 * fetch, online(), log and about(): the clock, the network, whether the device is online, the error log (RA: list,
 * report, guard) and what this game is – fakes in the tests.
 * @param {{ game: Game, diary: { book: () => DiaryBook, old: () => string | null }, now?: () => Date,
 *   fetch?: (input: string, init: RequestInit) => Promise<Response>, online?: () => boolean,
 *   log?: { list: () => ErrorEntry[], report: LogProblem, guard: <T>(code: string, detail: string, fn: () => T, fallback: T) => T },
 *   about?: () => { version: string, build: string, home: string } }} options
 */
export function createReportHome({ game, diary, now = () => new Date(), fetch = (input, init) => globalThis.fetch(input, init),
  online = () => navigator.onLine, log = RA, about = () => ({ version: RA.version, build: RA.build, home: RA.home }) }) {
  /** @type {AbortController | null} */
  let going = null;                        // the send on its way (null: none)

  /** True when a send should go now: the switch on, an address, not sent today, online, none on its way. */
  const due = () => game.state.reportHome.on && !!parseAddress(game.state.reportHome.address) && game.state.reportHome.sent !== dayOf(now()) && online() && !going;

  /**
   * Post `body` to the address with the secret in it. Resolves { ok (http went well), status, answer (the script's
   * text, trimmed) }; throws when there is no connection or `signal` aborts.
   * @param {{ url: string, secret: string }} to
   * @param {object} body
   * @param {AbortSignal} signal
   */
  async function post(to, body, signal) {
    const res = await fetch(to.url, { method: 'POST', body: JSON.stringify({ ...body, secret: to.secret }), headers: { 'Content-Type': 'text/plain' }, signal });
    return { ok: res.ok, status: res.status, answer: res.ok ? (await res.text()).trim() : '' };
  }

  /**
   * Send the package now if it is due. Resolves true when the owner's script answered "ok" (the save is stamped),
   * false otherwise (not due, or failed: logged as RA-S09, tried again next time). Never throws.
   */
  async function send() {
    const to = parseAddress(game.state.reportHome.address);
    if (!due() || !to) return false;
    const at = now();
    const body = log.guard('RA-S09', 'package', () => {
      const book = diary.book();
      return packageOf({ state: game.state, book, diaryPart: diaryPart(book, diary.old(), about().version, at), errors: log.list(), game: about(), now: at });
    }, null);
    if (!body) return false;
    const trip = (going = new AbortController());
    const timer = setTimeout(() => trip.abort(), WAIT_MS);
    try {
      const { ok, status, answer } = await post(to, body, trip.signal);
      if (answer !== 'ok') { log.report('RA-S09', ok ? `answer ${answer.slice(0, 40)}` : `http ${status}`); return false; }
      Object.assign(game.state.reportHome, { sent: dayOf(at), at: at.toISOString() });
      game.persist();
      return true;
    } catch (e) {
      if (!trip.signal.aborted || game.state.reportHome.on) log.report('RA-S09', trip.signal.aborted ? 'no answer' : 'network', e);
      return false;
    } finally {
      clearTimeout(timer);
      going = null;
    }
  }

  /**
   * Try the saved address once with a small test post (nothing is written at the owner's end). Resolves 'none' (no
   * address saved), 'ok' (the script answered ok), 'no' (it answered no: the secret is wrong), 'other' (something else
   * answered: the address is not the script's, or it failed) or 'offline' (no connection, or no answer in time). Never throws.
   * @returns {Promise<'none' | 'ok' | 'no' | 'other' | 'offline'>}
   */
  async function ping() {
    const to = parseAddress(game.state.reportHome.address);
    if (!to) return 'none';
    const trip = new AbortController();
    const timer = setTimeout(() => trip.abort(), WAIT_MS);
    try {
      const { answer } = await post(to, { game: MARK, v: 1, test: true }, trip.signal);
      return answer === 'ok' || answer === 'no' ? answer : 'other';
    } catch (e) {
      return 'offline';
    } finally {
      clearTimeout(timer);
    }
  }

  return /** @satisfies {Sealed} */ ({
    due,
    send,
    ping,
    /** The grown-up tapped the switch: off stops a send on its way at once; on sends now, if not sent today. */
    changed() {
      if (game.state.reportHome.on) send();
      else going?.abort();
    },
  });
}

/** The game's report home. Until startReportHome() makes it, it sends nothing (the menu's switch may still be tapped). */
export let reportHome = { send: async () => false, changed() {}, due: () => false, ping: async () => /** @type {'none' | 'ok' | 'no' | 'other' | 'offline'} */ ('none') };

/**
 * Start the game's report home (src/main.js, once): it sends when the game has started (a little later, never in the
 * start's way) and whenever the iPad comes online. Returns it.
 * @param {Parameters<typeof createReportHome>[0]} options
 * @param {number} [wait] ms after the start before the first try
 */
export function startReportHome(options, wait = 20000) {
  const home = createReportHome(options);
  reportHome = home;
  addEventListener('online', () => home.send());
  setTimeout(() => home.send(), wait);
  return home;
}
