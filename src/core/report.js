// @ts-check
/* ---------------------------------------------------------------
   The learning report's words and numbers (Námsferill, D-080): what
   the page shows for a day, a week and a month, made from the diary
   (src/core/diary.js) and its episodes (src/core/learn.js), in the
   sentences of T.report (src/text/is.js). The page itself is
   src/ui/report.js; this file only makes plain data, so it is tested
   in Node.

   One rule above all: nothing claims more than the game saw.
   - The story opens with the day's strongest episodes, strongest
     first: used without a problem (known) > his own way > fixed with
     no hint on screen > came back to it on a later day > fixed with
     Hannes's hint > only met. "Fann út" (figured out) is said only of
     a fix the robot showed with no hint on screen; with a hint the
     sentence says so. A day without a fix tells facts only (what he
     tried, built and tested, how long he played).
   - Areas are moments seen, never a score: Skilningur (an idea shown
     without a hint), Lausnaleit (a problem fixed; his own way),
     Sköpun og tilraunir (new parts, robots, experiments, build → test
     loops), Þrautseigja (came back on a later day, kept trying).
   - An old day (from before the report) has counts only: no story.
   Bold parts of a sentence are marked **like this**.
   --------------------------------------------------------------- */
import { T } from '../text/is.js';
import { byCount } from '../text/count.js';
import { IDEAS, dayNumber } from './learn.js';
import { ROOMS, mondayOf } from './diary.js';
import { TRIED } from '../rewards/wishes.js';

const R = T.report;
const CLAIMS = ['fixed', 'confirmed', 'known'];
export const AREAS = ['understand', 'solve', 'create', 'persist'];
const TRY_ON = 3;                              // build → test loops in a day (or a week's sum in a month) that are "trying his way on"

/** True for an entry of a learning idea (not a snap). @param {DayLine['ep'][number]} e */
const ofIdea = e => Object.hasOwn(IDEAS, e[0]);
/** True for an entry that says he solved it (fixed, confirmed by a drive, or known). */
const claim = e => ofIdea(e) && CLAIMS.includes(e[1]);
/** True when the entry has this flag (h hint, a asked, l later day, o own way, s set aside). */
const flag = (e, f) => e[4].includes(f);
/** Got it in the end after misses: a part onto a ring (snap), a toy into the claw (grip) – kept at it, not a claim. */
const keptAt = e => e[0] === 'snap' || e[0] === 'grip';
/** Without a hint on screen: what he did himself. */
const himself = e => claim(e) && !flag(e, 'h');

/** A template with its {names} filled in. @param {string} t @param {Record<string, string | number>} values */
export const fill = (t, values) => t.replace(/\{(\w+)\}/g, (_, k) => String(values[k] ?? ''));
/** How it was fixed, in words; turned = "hann" after the verb ("setti hann …"). */
const howOf = (code, turned = false) => (R.how[code] ?? code).replace('{h}', turned ? ' hann' : '');
/** The problem as he met it, from the line that opened it. */
const problemOf = by => R.problems[/^(noPower|needWire)/.test(by) ? 'noPower' : by] ?? R.problems.noPower;
/** The first letter small (a sentence used inside another). */
const small = s => s.charAt(0).toLowerCase() + s.slice(1);
/** The first letter big. */
const big = s => s.charAt(0).toUpperCase() + s.slice(1);
/** A list in words: "a, b og c". @param {string[]} items */
export const andList = items => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} og ${items.at(-1)}`);
/** One of a [one, many] pair of templates, the one that fits the number n in Icelandic, filled with n. @param {readonly string[]} pair @param {number} n */
const count = (pair, n) => fill(byCount(pair, n), { n });
/** How many times, in words: "einu sinni", "3 sinnum", "21 sinni". */
const times = n => (n === 1 ? R.once : count(R.times, n));
/** A part's name. */
const partName = id => T.parts[id] ?? id;
/** An experiment in words: one of the hall's, or Hannes's wish of the day done ('wish-hill' → "keyrði upp brekkuna (ósk Hannesar)"). */
const exName = k => R.ex[k] ?? (k.startsWith(TRIED) && R.wishes[k.slice(TRIED.length)] ? fill(R.wishOf, { what: R.wishes[k.slice(TRIED.length)] }) : k);

/** A day as a date, at noon UTC (so a weekday never slips). @param {string} day */
const dateOf = day => new Date(dayNumber(day) * 86400000 + 43200000);
/** The day `n` days after `day`. */
export const addDays = (day, n) => new Date((dayNumber(day) + n) * 86400000).toISOString().slice(0, 10);
/** The weekday of a day: 0 = Sunday. */
const weekday = day => dateOf(day).getUTCDay();
/** "Fimmtudagur 21. janúar". */
export const dayTitle = day => `${T.diary.weekdays[weekday(day)]} ${dateOf(day).getUTCDate()}. ${T.diary.months[dateOf(day).getUTCMonth()]}`;
/** "21. jan". */
const shortDate = day => `${dateOf(day).getUTCDate()}. ${R.monthShort[dateOf(day).getUTCMonth()]}`;
/** "18.–24. janúar", or "28. des – 3. jan" across two months. */
const spanOf = (from, to) => (dateOf(from).getUTCMonth() === dateOf(to).getUTCMonth()
  ? `${dateOf(from).getUTCDate()}.–${dateOf(to).getUTCDate()}. ${T.diary.months[dateOf(to).getUTCMonth()]}` : `${shortDate(from)} – ${shortDate(to)}`);
/** Minutes in words: "3 klst. 15 mín." or "42 mín.". */
const minutesText = m => (m >= 60 ? fill(R.hoursMin, { h: Math.floor(m / 60), m: m % 60 }) : fill(R.min, { m }));
/** A line's minutes, all rooms together (a lesson's time is in the rooms already). */
const totalOf = l => ROOMS.reduce((sum, room) => sum + (l?.min[room] ?? 0), 0);

/**
 * How strong an entry is as evidence (the story's order): known 6 > his own way 5 > no hint 4 > came back 3 > with a
 * hint 2 > met 1 (a drive's confirmation adds a half). 0: not a story (a finished lesson has its own sentence).
 */
function strength(e) {
  if (!ofIdea(e) || e[1] === 'undone' || e[1] === 'lesson') return 0;
  if (e[1] === 'met') return 1;
  const base = e[1] === 'known' ? 6 : flag(e, 'o') ? 5 : !flag(e, 'h') ? 4 : flag(e, 'l') ? 3 : 2;
  return base + (e[1] === 'confirmed' ? 0.5 : 0);
}

/** The day's entries that say something, strongest first (the same strength: in the order they happened). */
const ranked = l => l.ep.map((e, i) => [e, i]).filter(([e]) => strength(e)).sort((a, b) => strength(b[0]) - strength(a[0]) || a[1] - b[1]).map(([e]) => e);

/**
 * One episode as a paragraph of the story. first: it opens the story ("Í dag fann hann út að …").
 * @param {DayLine['ep'][number]} e
 * @param {boolean} first
 */
function told(e, first) {
  const idea = R.ideas[e[0]], then = idea.then, problem = problemOf(e[6]);
  if (e[1] === 'known' && !e[6]) return R.known;       // used without a problem (a new part wired before its first drive)
  if (flag(e, 'h')) return fill(R.withHint, { problem, howTurned: howOf(e[2], true), then }) + (flag(e, 'o') ? ' ' + R.own : '');
  const back = flag(e, 'l') && e[5] ? fill(R.back, { day: R.fromDay[weekday(e[5])], problem: small(problem), howTurned: howOf(e[2], true), then }) : '';
  if (back && !first) return [back, flag(e, 'o') ? R.own : ''].filter(Boolean).join(' ');   // came back to it: that says it
  const lead = fill(first ? R.first : R.also, { lesson: idea.lesson });
  const how = back ? back.replace(' líka', '') : fill(R.did, { problem, how: howOf(e[2]), then });
  return [lead, how, first ? R.noHint : '', flag(e, 'o') ? R.own : ''].filter(Boolean).join(' ');
}

/** The things he tried for the first time that day, in words (new parts, a new robot, experiments). @param {DayLine} l */
const triedOf = l => [...l.new.map(partName), ...(l.robots ? [R.madeRobot] : []), ...l.ex.map(exName)];

/** A finished lesson: [idea, 'lesson', lesson id, …]. */
const isLesson = e => e[1] === 'lesson';

/** The lessons he finished that day (a day line's lesson entries). @param {DayLine} l */
const finishedOf = l => l.ep.filter(e => isLesson(e) && ofIdea(e));

/**
 * The lessons he finished that day, as sentences ([] for none): their names, then the ideas they were about (the parent
 * reads what the lessons taught, not only what they were called). @param {DayLine} l
 */
function lessonsOf(l) {
  const done = finishedOf(l);
  if (!done.length) return [];
  const titles = done.map(e => fill(R.lessonTitle, { title: T.lessons[e[2]]?.title ?? e[2] })), ideas = [...new Set(done.map(e => R.ideas[e[0]].name))];
  return [fill(R.lessonsDone, { lessons: andList(titles) }), fill(R.lessonIdeas, { ideas: andList(ideas) })];
}

/**
 * The story of a day: paragraphs (1–3) of its strongest episodes – the fixes first, strongest first, so it opens with
 * what he figured out; then what he used by himself without a problem; then the lessons he finished. A day without a
 * fix tells facts only: the lessons he finished first.
 * @param {DayLine} l
 */
export function storyOf(l) {
  if (l.old) return [R.old, count(R.played, totalOf(l))];
  const best = ranked(l).filter(claim).slice(0, 3), fixes = best.filter(e => e[6]), lessons = lessonsOf(l);
  if (best.length) return [...[...fixes, ...best.filter(e => !e[6])].map((e, i) => told(e, i === 0 && !!fixes.length)), ...lessons];
  const out = [...lessons], met = ranked(l).find(e => e[1] === 'met'), tried = triedOf(l);
  if (met) out.push(fill(R.met, { problem: small(problemOf(met[6])) }));
  if (tried.length) out.push(fill(R.tried, { what: andList(tried) }));
  if (l.loops) out.push(fill(R.loops, { times: times(l.loops) }));
  if (!out.length) out.push(totalOf(l) ? count(R.played, totalOf(l)) : R.moment);
  return out;
}

/**
 * The moments of each area on a day line (or a week line's sums): understand (an idea solved or used with no hint on
 * screen), solve (a fix, and his own way), create (new parts, robots, experiments), persist
 * (a fix on a later day, a fix after tries, a part that snapped on or a toy caught after misses).
 * @param {DayLine | WeekLine} l
 * @returns {Record<string, number>}
 */
export function momentsOf(l) {
  const create = l.new.length + l.ex.length + l.robots;
  if (!Array.isArray(l.ep)) {
    /** The week's count of one 'idea:outcome'. */
    const n = key => l.ep[key] ?? 0;
    /** The week's count of an outcome over every idea. */
    const sum = outcome => Object.keys(IDEAS).reduce((s, k) => s + n(`${k}:${outcome}`), 0);
    return { understand: sum('known') + sum('confirmed'), solve: sum('fixed') + sum('confirmed'), create, persist: n('snap:fixed') + n('grip:fixed') };
  }
  const ep = l.ep;
  return {
    understand: ep.filter(himself).length,
    solve: ep.filter(e => claim(e) && e[1] !== 'known').length + ep.filter(e => claim(e) && flag(e, 'o')).length,
    create,
    persist: ep.filter(e => claim(e) && (flag(e, 'l') || e[3] >= 2)).length + ep.filter(keptAt).length,
  };
}

/**
 * What he was working on that day (at most 3): the parts he got onto a ring after misses, the problems he met that
 * day and how each ended (a fix at the first try was no struggle: the story tells it), then stuck moments without an
 * episode. Each: { text, tries (or ''), end, ok (it ended well) }.
 * @param {DayLine} l
 */
function hardOf(l) {
  const out = [];
  for (const e of l.ep) {
    if (e[0] === 'snap') { out.push({ text: fill(R.snap, { part: partName(e[2]) }), tries: '', end: count(R.snapEnd, e[3]), ok: true }); continue; }
    if (e[0] === 'grip') { out.push({ text: fill(R.grip, { toy: T.diary.what[e[2]] ?? e[2] }), tries: count(R.tries, e[3] + 1), end: R.gripEnd, ok: true }); continue; }
    const ok = CLAIMS.includes(e[1]);
    if (!ofIdea(e) || !e[6] || e[5] || e[1] === 'known' || (ok && e[3] < 2)) continue;
    out.push({ text: problemOf(e[6]) + '.', tries: e[3] >= 2 ? count(R.tries, e[3] + 1) : '', end: ok ? R.solved : flag(e, 's') ? R.aside : R.open, ok });
  }
  const got = { missed: l.ep.some(e => e[0] === 'snap'), grabMiss: l.ep.some(e => e[0] === 'grip') };   // told above already
  for (const [kind] of l.hard) if (R.stuck[kind] && !got[kind]) out.push({ text: R.stuck[kind], tries: '', end: '', ok: false });
  return out.slice(0, 3);
}

/** The question a parent may ask about idea `k` (its own pair of lines), or the general one when no idea of the day. @param {string | undefined} k */
const askOf = k => (k ? { q: R.ideas[k].ask[0], note: R.ideas[k].ask[1] } : R.askAny);

/**
 * Everything the day view shows for `day` (a 'YYYY-MM-DD'): { day, title, none (nothing played), old, story,
 * ring: [{ room, name, min }], total, tiles: [[number, word]], best: { text, idea, tags } | null, hard, ask: { q,
 * note } | null, areas: [[name, moments]] (only those seen), hints (a fact line or ''), raw: [lines] (its notes,
 * while kept in detail) }.
 * @param {DiaryBook} book
 * @param {string} day
 */
export function dayView(book, day) {
  const l = book.days.find(x => x.d === day), notes = book.detail.find(x => x.day === day)?.notes;
  const title = dayTitle(day);
  if (!l || (!totalOf(l) && !l.ep.length && !l.s)) return { day, title, none: true, raw: notes ? rawOf(notes, l) : [] };
  const top = ranked(l).find(e => claim(e) && e[6]), m = momentsOf(l), total = totalOf(l);
  return {
    day, title, none: false, old: !!l.old, story: storyOf(l), total,
    ring: ROOMS.filter(room => l.min[room]).map(room => ({ room, name: R.rooms[room], min: l.min[room] })),
    tiles: [[l.ep.filter(himself).length, R.tiles[0]], [triedOf(l).length, R.tiles[1]], [l.loops, R.tiles[2]], [total, R.tiles[3]]],
    best: top ? {
      idea: R.ideas[top[0]].name,
      text: fill(R.bestText, { problem: problemOf(top[6]), how: howOf(top[2]), then: R.ideas[top[0]].then }),
      tags: [fill(R.tagTry, { n: top[3] + 1 }), flag(top, 'h') ? R.tagHint : R.tagNoHint, ...(top[1] === 'confirmed' ? [R.tagSeen] : []),
        ...(flag(top, 'l') ? [R.tagBack] : []), ...(flag(top, 'o') ? [R.tagOwn] : [])],
    } : null,
    hard: l.old ? [] : hardOf(l),
    ask: l.old ? null : askOf(top ? top[0] : finishedOf(l).at(-1)?.[0]),
    areas: AREAS.filter(a => m[a]).map(a => [R.areas[a][0], m[a]]),
    hints: l.goals[0] ? fill(byCount(R.hints, l.goals[0]), { done: l.goals[1], shown: l.goals[0] }) : '',
    raw: notes ? rawOf(notes, l) : [],
  };
}

/**
 * A day's notes as plain lines in time order ("14:05  Setti á: Kúluhjól"), then what came of its episodes
 * ("→ Jafnvægi: lagað (gerði vélmennið breiðara)").
 * @param {DiaryDay['notes']} notes
 * @param {DayLine} [l]
 */
export function rawOf(notes, l) {
  /** What a note was about, in words. */
  const name = d => T.diary.what[d] ?? T.parts[d] ?? T.hannesSays[d] ?? T.gifts[d] ?? d;
  const lines = Object.entries(notes).sort((a, b) => (a[1][1] < b[1][1] ? -1 : a[1][1] > b[1][1] ? 1 : 0)).map(([key, [n, at]]) => {
    const [kind, detail] = key.split(':');
    if (kind === 'time') return `${at}  ${detail === 'shop' ? R.workshop : R.rooms[detail] ?? name(detail)}: ${fill(R.min, { m: Math.round(n / 60) })}`;
    if (kind === 'session') return `${at}  ${R.started}${n > 1 ? ` ×${n}` : ''}`;
    const words = T.diary.kinds[kind] ?? kind, text = typeof words === 'string' ? words : byCount(words, n);   // a count is a [one, many] pair
    return `${at}  ${text.replace('{what}', name(detail)).replace('{n}', String(n))}${n > 1 && !text.includes('{n}') ? ` ×${n}` : ''}`;
  });
  for (const e of l?.ep ?? []) if (ofIdea(e)) lines.push(`→ ${R.ideas[e[0]].name}: ${R.outcomes[e[1]] ?? e[1]}${e[2] && e[1] !== 'met' ? ` (${howOf(e[2])})` : ''}`);
  return lines;
}

/** The seven days of the week of `day`, Monday first. */
const weekOf = day => Array.from({ length: 7 }, (_, i) => addDays(mondayOf(day), i));

/**
 * Everything the week view shows for the week of `day`: { title, total (in words), bars: [{ day, letter, short, min,
 * dots, now }], learned, struggled, tried (sentences), areas: [{ name, perDay: [7 counts] }] (only those seen),
 * moved: [{ name, stage (0 met, 1 solved, 2 known), note }] (ideas that moved a stage that week) }.
 * @param {DiaryBook} book
 * @param {string} day  any day of the week
 * @param {string} [today]  the day shown brighter
 */
export function weekView(book, day, today = day) {
  const days = weekOf(day), lines = days.map(d => book.days.find(x => x.d === d) ?? null);
  const all = lines.flatMap((l, i) => (l ? l.ep.map(e => ({ e, d: days[i] })) : []));
  const learned = [], seenIdea = new Set();
  for (const { e, d } of all) {
    if (!(claim(e) || isLesson(e)) || !ofIdea(e) || seenIdea.has(e[0])) continue;   // (a lesson of an idea this version doesn't know says nothing)
    seenIdea.add(e[0]);
    learned.push(fill(R.learnedLine, { lesson: big(R.ideas[e[0]].lesson), day: R.dayShort[weekday(d)], hint: flag(e, 'h') ? R.hintShort : '' }));
  }
  const struggled = [], open = new Set();
  all.forEach(({ e }, i) => {                   // a problem met and not fixed later that week
    if (!ofIdea(e) || !e[6] || CLAIMS.includes(e[1]) || open.has(e[6]) || all.slice(i + 1).some(x => x.e[0] === e[0] && claim(x.e))) return;
    open.add(e[6]);
    struggled.push(fill(R.openLine, { problem: problemOf(e[6]) }));
  });
  for (const [what, words] of /** @type {const} */ ([['snap', R.snapLine], ['grip', R.gripLine]])) {
    const tries = all.filter(({ e }) => e[0] === what).reduce((n, { e }) => n + e[3], 0);
    if (tries) struggled.push(count(words, tries));
  }
  /** The week's sum of a number in its day lines. */
  const sum = key => lines.reduce((n, l) => n + (l?.[key] ?? 0), 0);
  const news = [...new Set(lines.flatMap(l => l?.new ?? []))];
  const ex = [...new Set(lines.flatMap(l => l?.ex ?? []))];
  const tried = [
    ...(sum('robots') ? [sum('robots') > 1 ? count(R.robotsLine, sum('robots')) : R.robotLine] : []), ...(sum('loops') ? [fill(R.loopsLine, { times: times(sum('loops')) })] : []),
    ...(news.length ? [fill(R.newLine, { parts: andList(news.map(partName)) })] : []), ...(ex.length ? [fill(R.exLine, { what: andList(ex.map(exName)) })] : []),
  ];
  const moments = lines.map(l => (l ? momentsOf(l) : null));
  const moved = Object.keys(IDEAS).flatMap(k => {
    const stages = book.ideas[k] ?? [], stage = [2, 1, 0].find(i => days.includes(stages[i]));
    return stage === undefined ? [] : [{ name: R.ideas[k].name, stage, note: `${R.stages[stage]} (${R.dayShort[weekday(stages[stage])]})` }];
  });
  return {
    title: spanOf(days[0], days[6]), total: minutesText(lines.reduce((n, l) => n + totalOf(l), 0)),
    bars: days.map((d, i) => ({ day: d, letter: R.dayLetter[weekday(d)], short: R.dayShort[weekday(d)], min: totalOf(lines[i]), dots: lines[i]?.ep.filter(claim).length ?? 0, now: d === today })),
    learned, struggled, tried,
    areas: AREAS.filter(a => moments.some(m => m?.[a])).map(a => ({ name: R.areas[a][0], perDay: moments.map(m => m?.[a] ?? 0) })),
    moved,
  };
}

/**
 * Everything the month view shows for the 4 weeks ending with the week of `day`: { title, weeks: [{ label, min }],
 * summary (sentences, only what the data shows), areas: [{ name, sub, perWeek: [4], text }] (only those seen),
 * ideas: [{ name, stage (-1 none yet), dates (in words), waits }] }.
 * @param {DiaryBook} book
 * @param {string} day
 */
export function monthView(book, day) {
  const mondays = [3, 2, 1, 0].map(w => addDays(mondayOf(day), -7 * w));
  // per week: its day lines, or (older) its week line
  const weeks = mondays.map(m => {
    const days = Array.from({ length: 7 }, (_, i) => addDays(m, i));
    const lines = book.days.filter(l => days.includes(l.d)), old = book.weeks.find(w => w.w === m);
    return { m, lines, old, min: lines.reduce((n, l) => n + totalOf(l), 0) + totalOf(old) };
  });
  const moments = weeks.map(w => {
    const out = Object.fromEntries(AREAS.map(a => [a, 0]));
    for (const l of [...w.lines, ...(w.old ? [w.old] : [])]) { const m = momentsOf(l); for (const a of AREAS) out[a] += m[a]; }
    return out;
  });
  const ep = weeks.flatMap(w => w.lines.flatMap(l => l.ep)), claims = ep.filter(claim);
  const loops = weeks.reduce((n, w) => n + w.lines.reduce((s, l) => s + l.loops, 0) + (w.old?.loops ?? 0), 0);
  const counts = {};
  for (const e of claims) counts[e[0]] = (counts[e[0]] ?? 0) + 1;
  const most = [...new Set(Object.keys(counts).sort((a, b) => counts[b] - counts[a]).map(k => R.ideas[k].about))].slice(0, 2);
  /** The fixes with no hint on screen in these weeks. */
  const freeIn = ws => ws.reduce((n, w) => n + w.lines.reduce((s, l) => s + l.ep.filter(himself).length, 0), 0);
  const finished = ep.filter(e => isLesson(e) && ofIdea(e));   // (lessons finished: no fix, but not a quiet month)
  const summary = claims.length ? [
    fill(R.mostly, { ideas: andList(most) }),
    ...(freeIn(weeks.slice(2)) > freeIn(weeks.slice(0, 2)) && freeIn(weeks.slice(2)) >= 2 ? [R.oftener] : []),
    ...(loops >= TRY_ON ? [R.tryOn] : []),
  ] : finished.length ? [fill(R.monthLessons, { stations: count(R.stations, finished.length), ideas: andList([...new Set(finished.map(e => small(R.ideas[e[0]].name)))]) })] : [R.quietMonth];
  /** The month's sum of fn(day line). */
  const sum = fn => weeks.reduce((n, w) => n + w.lines.reduce((s, l) => s + fn(l), 0), 0);
  const understood = [...new Set(ep.filter(himself).map(e => e[0]))].map(k => small(R.ideas[k].name));
  const own = ep.filter(e => claim(e) && flag(e, 'o')).length, back = ep.filter(e => claim(e) && flag(e, 'l')).length;
  const A = R.areaLines, fixes = claims.filter(e => e[1] !== 'known'), snaps = ep.filter(e => e[0] === 'snap').length, grips = ep.filter(e => e[0] === 'grip').length;
  const robots = sum(l => l.robots), parts = sum(l => l.new.length);
  const texts = {
    understand: understood.length ? fill(A.understand, { ideas: big(andList(understood)) }) : '',
    solve: [fixes.length ? `${fill(A.solve, { n: fixes.length })}, ${fill(A.free, { n: fixes.filter(e => !flag(e, 'h')).length })}.` : '', own ? fill(A.own, { times: times(own) }) : ''].filter(Boolean).join(' '),
    create: big(andList([robots ? count(A.robots, robots) : '', parts ? count(A.parts, parts) : '', loops ? fill(A.loops, { times: times(loops) }) : ''].filter(Boolean))) + '.',
    persist: [back ? fill(A.persist, { times: times(back) }) : '', snaps ? fill(A.persistSnap, { times: times(snaps) }) : '', grips ? fill(A.persistGrip, { times: times(grips) }) : ''].filter(Boolean).join(' '),
  };
  return {
    title: `${shortDate(mondays[0])} – ${shortDate(addDays(mondays[3], 6))}`,
    weeks: weeks.map(w => ({ label: shortDate(w.m), min: w.min })),
    summary,
    areas: AREAS.filter(a => moments.some(m => m[a])).map(a => ({ name: R.areas[a][0], sub: R.areas[a][1], perWeek: moments.map(m => m[a]), text: texts[a] })),
    ideas: Object.keys(IDEAS).filter(k => !IDEAS[k].course || book.ideas[k]?.[0]).map(k => {   // the course's ideas once met
      const s = book.ideas[k] ?? ['', '', ''], stage = s[2] ? 2 : s[1] ? 1 : s[0] ? 0 : -1;
      const dates = [s[0] && `${R.stages[0]} ${shortDate(s[0])}`, s[1] && !s[2] && `${R.stages[1]} ${shortDate(s[1])}`, s[2] && fill(R.since, { day: shortDate(s[2]) })];
      return { name: R.ideas[k].name, stage, dates: dates.filter(Boolean).join(' · '), waits: stage < 0 && k === 'powerLevel' ? R.waits : '' };
    }),
  };
}
