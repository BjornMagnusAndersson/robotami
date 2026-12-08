/* The learning report's words (src/core/report.js) – what a parent reads in Námsferill:
   - the approved mockup's week (tools/diary-sample.mjs) gives the mockup's sentences, in our templates;
   - the proof of the goal: 30 minutes of scripted play through the real diary with two real fixes (one without a
     hint, one with Hannes's hint on screen) and plenty of noise → the day's first sentence names the fix he made
     himself, the other says "with a hint", nothing else claims anything;
   - a day without a fix tells facts only; an old (version 1) day tells counts only; no sentence claims an idea the
     day has no fix of; the words a teacher wouldn't want (scores, grades, comparisons) are never used;
   - counts agree with their number as Icelandic counts: 1, 21, 31 … take the singular, 2, 5, 11, 111 … the plural. Run: npm test */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../src/parts/index.js';
import { dayView, weekView, monthView, storyOf, rawOf } from '../../src/core/report.js';
import { isOne } from '../../src/text/count.js';
import { createDiary, upgradeDiary } from '../../src/core/diary.js';
import { freshLine } from '../../src/core/learn.js';
import { robotFacts } from '../../src/workshop/facts.js';
import { buildRobot } from '../../src/parts/build.js';
import { addPart, removePart, addWire, removeWire, turnPart } from '../../src/workshop/edit.js';
import { withPaint } from '../../src/workshop/repaint.js';
import { T } from '../../src/text/is.js';
import { sampleBook } from '../diary-sample.mjs';
import { ROBOTS } from './robots.mjs';

const R = T.report;

test('the mockup\'s Thursday: the story, the best, the struggles, the question, the areas, the hints line', () => {
  const v = dayView(sampleBook(), '2027-01-21');
  assert.equal(v.title, 'Fimmtudagur 21. janúar');
  assert.deepEqual(v.story, [
    'Í dag fann hann út að **vélmenni veltur síður ef það er lágt og breitt**. Það valt í prófunarsalnum; hann gerði vélmennið breiðara – og þá stóð það. Þetta gerði hann án ábendingar frá Hannesi.',
    'Hann kom líka aftur að vandanum frá mánudeginum: armurinn réð ekki við þungann. Nú **skipti hann langa arminum út fyrir stuttan** – og þá lyfti það.',
    'Hann **tengdi nýjan hlut við rafmagn áður en hann prófaði** – án þess að neinn minnti hann á það.',
  ]);
  assert.deepEqual(v.ring.map(r => [r.name, r.min]), [['Smíða', 15], ['Prófunarsalur', 16], ['Víra', 4], ['Mála', 3], ['Bílskúr', 2], ['Annað', 2]]);
  assert.equal(v.total, 42);
  assert.deepEqual(v.tiles.map(t => t[0]), [3, 1, 4, 42]);
  assert.deepEqual(v.best, { idea: 'Jafnvægi', text: 'Það valt í prófunarsalnum. Hann gerði vélmennið breiðara – og þá stóð það.', tags: ['í 2. tilraun', 'án ábendingar', 'sást í prófunarsalnum'] });
  assert.deepEqual(v.hard.map(h => [h.text, h.tries, h.end].filter(Boolean).join(' ')), [
    'Að grípa hlut með klónni (keila). Reyndi 5 sinnum náði á endanum.',
    'Að hitta á hringina með hlut: Kúluhjól. 3 sinnum utan við – svo tókst það.', 'Öryggið sló út. Ekki leyst enn.',
  ], 'as in the mockup: the grab, the snap, the fuse');
  assert.equal(v.ask.q, '„Af hverju hætti vélmennið þitt að velta?“');
  assert.deepEqual(v.areas, [['Skilningur', 3], ['Lausnaleit', 2], ['Sköpun og tilraunir', 1], ['Þrautseigja', 3]]);
  assert.equal(v.hints, 'Fór eftir 3 af 4 ábendingum Hannesar. Leikurinn sér ekki hvort hann las þær sjálfur eða einhver las fyrir hann.');
  assert.ok(v.raw.includes('14:05  Setti á: Kúluhjól') && v.raw.at(-1) === '→ Afl: margir á einni rafhlöðu: kynntist');
});

test('the mockup\'s week and month: bars with a gold dot per fix, learned · struggled · tried, ideas that moved, the idea map', () => {
  const w = weekView(sampleBook(), '2027-01-21');
  assert.equal(w.title, '18.–24. janúar');
  assert.equal(w.total, '3 klst. 15 mín.');
  assert.deepEqual(w.bars.map(b => [b.short, b.min, b.dots]), [['mán', 25, 0], ['þri', 0, 0], ['mið', 38, 1], ['fim', 42, 3], ['fös', 20, 0], ['lau', 55, 0], ['sun', 15, 0]]);
  assert.deepEqual(w.learned.slice(0, 2), ['Ein rafhlaða ræður bara við visst marga hluti í einu (mið, með ábendingu Hannesar).', 'Vélmenni veltur síður ef það er lágt og breitt (fim).']);
  assert.deepEqual(w.struggled, ['Öryggið sló út – ekki leyst enn.', 'Rafhlaðan tæmdist – ekki leyst enn.', 'Að hitta á hringina: 3 tilraunir.', 'Að grípa með klónni: 4 tilraunir.']);
  assert.deepEqual(w.tried, ['Smíðaði nýtt vélmenni.', 'Smíða → prófa 12 sinnum.', 'Notaði í fyrsta sinn: Kúluhjól og Loftþota.', 'Gerði tilraunir: keyrði á Tunglinu.']);
  assert.deepEqual(w.moved.map(m => [m.name, m.stage]), [['Jafnvægi', 1], ['Afl: margir á einni rafhlöðu', 1], ['Vír ber rafmagn', 2], ['Þungi langt úti á armi', 1], ['Orka tæmist og fyllist', 0]]);
  const m = monthView(sampleBook(), '2027-01-21');
  assert.equal(m.title, '28. des – 24. jan');
  assert.deepEqual(m.weeks.map(x => x.min), [180, 95, 170, 195]);
  assert.equal(m.summary[0], 'Hann hefur mest lært um **rafmagn og jafnvægi**.');
  assert.deepEqual(m.areas.map(a => a.name), ['Skilningur', 'Lausnaleit', 'Sköpun og tilraunir', 'Þrautseigja']);
  assert.deepEqual(m.ideas.map(i => i.dates || i.waits), [
    'kynntist 14. des · leysti 21. jan', 'kynntist 30. des · leysti 20. jan', 'kynntist 12. des · notar sjálfur síðan 21. jan', 'kynntist 18. jan · leysti 21. jan', 'kynntist 22. jan',
    'bíður – kemur með sterkari hlutum',
  ]);
});

/** Every paragraph that claims he figured something out, and the ideas the day has a fix of. */
function claimsOf(view, line) {
  const claimed = view.story.filter(p => /fann (hann|líka) út|\*\*.*\*\* –|Nú \*\*|tengdi nýjan hlut/.test(p));
  const fixed = new Set(line.ep.filter(e => ['fixed', 'confirmed', 'known'].includes(e[1]) && e[0] !== 'snap').map(e => e[0]));
  return { claimed, fixed };
}

test('the proof: 30 minutes of scripted play with two real fixes – the first sentence names the one he made himself; nothing else claims more', () => {
  const store = new Map(), clock = { at: new Date('2027-02-03T15:00:00') };
  const diary = createDiary({ storage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) }, key: 'd', now: () => clock.at, later: fn => fn() });
  const wait = minutes => { clock.at = new Date(clock.at.getTime() + minutes * 60000); };
  let robot = ROBOTS.noCaster(), past = [];
  /** His edit, the way the bench tells the diary (parts noted, then the facts of the robot built again). */
  const change = next => { diary.change(robot, next); past.push(robot); robot = next; diary.robot(robot.id, robotFacts(buildRobot(robot, () => {})), 'change'); };
  const undo = () => { robot = past.pop(); diary.note('undo'); diary.robot(robot.id, robotFacts(buildRobot(robot, () => {})), 'undo'); };
  /** Hannes says a line; awake, it is on screen. */
  const say = (key, awake = true) => { diary.said(key); if (awake) diary.shown(key); };
  /** A drive: the lines said in the hall, the seconds driven and lifted. */
  const drive = (minutes, lines = [], lift = 0) => {
    diary.closed('shop'); diary.opened('hall');
    for (const k of lines) say(k);
    wait(minutes);
    diary.drive(robot.id, { seconds: minutes * 60, lift }); diary.closed('hall'); diary.opened('shop');
  };

  diary.note('session');
  diary.opened('shop');
  diary.robot(robot.id, robotFacts(buildRobot(robot, () => {})), 'show');
  diary.opened('paint');
  for (const gem of ['ruby', 'sapphire', 'emerald']) { change(withPaint(robot, robot.parts.map(p => p.n), { main: gem })); wait(0.5); }
  undo();
  diary.closed('paint');
  drive(3, ['tipped']);                                                    // the plate car without a caster falls on its nose
  diary.opened('build');
  for (let i = 0; i < 3; i++) diary.note('missed', 'mover-caster');
  wait(2);
  change(addPart(robot, { part: 'mover-caster', on: [1, 'bottom-front'] }).robot);   // fix 1: wider – no hint on screen
  diary.ok('missed', 'mover-caster');
  diary.closed('build');
  drive(4, [], 2);
  diary.opened('wires');
  change(removeWire(robot, 6, 2));                                         // he pulls a wheel's wire …
  diary.closed('wires');
  drive(2, ['noPowerWheels']);                                             // … the wheel gets no power: Hannes says so
  diary.opened('wires');
  wait(1);
  change(addWire(robot, 6, 2));                                            // fix 2: the wire back in – with the line on screen
  diary.closed('wires');
  drive(5);
  diary.opened('build');
  say('goalArm');
  change(addPart(robot, { part: 'servo-disk', on: [5, 'left'], turn: 3 }).robot);
  change(turnPart(robot, robot.lastN));
  undo();
  change(removePart(robot, robot.lastN).robot);
  wait(6);
  diary.closed('build');
  drive(3, ['powerSag'], 0);                                               // a sag on a robot that doesn't sag: met at most
  diary.closed('shop');
  wait(1);

  const book = diary.book(), line = book.days.at(-1), view = dayView(book, '2027-02-03');
  assert.ok(view.total >= 25 && view.total <= 35, `about 30 minutes (${view.total})`);
  assert.equal(view.story[0].split('. ')[0] + '.', 'Í dag fann hann út að **vélmenni veltur síður ef það er lágt og breitt**.', view.story[0]);
  assert.match(view.story[0], /gerði vélmennið breiðara/);
  assert.match(view.story[1], /^Hlutur fékk ekki rafmagn\. Með ábendingu frá Hannesi \*\*tengdi hann vír\*\*/);
  assert.equal(view.story.length, 2, 'two fixes, two paragraphs');
  const { claimed, fixed } = claimsOf(view, line);
  assert.deepEqual([...fixed].sort(), ['balance', 'wire']);
  assert.equal(claimed.length, 2);
  assert.ok(!view.story.join(' ').includes(R.ideas.powerShare.lesson), 'the sag claims nothing');
  assert.equal(view.best.idea, 'Jafnvægi');
});

test('a day without a fix tells facts only; an old day counts only; a quiet day is no evidence of anything', () => {
  const l = { ...freshLine('2027-02-01'), min: { build: 20, hall: 10 }, ep: [['balance', 'met', '', 0, '', '', 'tipped'], ['balance', 'undone', '', 0, '', '', 'red']], new: ['claw'], loops: 2, robots: 1 };
  assert.deepEqual(storyOf(l), ['Hann rakst á nýtt: það valt í prófunarsalnum.', 'Hann prófaði nýtt: Kló og nýtt vélmenni.', 'Hann smíðaði og prófaði til skiptis, 2 sinnum.']);
  const old = upgradeDiary({ v: 1, days: [{ day: '2026-12-01', notes: { 'session:': [1, '10:00'], 'time:shop': [600, '10:10'], 'fuse:': [3, '10:05'] } }] }, '2026-12-02');
  const v = dayView(old, '2026-12-01');
  assert.deepEqual(v.story, [R.old, 'Hann lék sér í 10 mínútur.']);
  assert.equal(v.best, null);
  assert.deepEqual([v.hard, v.ask], [[], null], 'old days: no struggles or questions made up from counts');
  assert.ok(dayView(old, '2026-11-30').none, 'a day without play: nothing to say');
  assert.deepEqual(monthView(old, '2026-12-01').summary, [R.quietMonth]);
});

test('no sentence claims an idea the day has no fix of – over every day of random sample lines', () => {
  const book = sampleBook();
  for (const l of book.days) {
    const view = dayView(book, l.d), { fixed } = claimsOf(view, l);
    for (const [k, idea] of Object.entries(R.ideas)) {
      if (view.story.some(p => p.includes(idea.lesson))) assert.ok(fixed.has(k), `${l.d}: "${idea.lesson}" without a fix`);
    }
  }
});

test('counts agree with their number as in Icelandic: 1, 21, 31, 101 take the singular; 2, 5, 11, 111 the plural', () => {
  assert.deepEqual([1, 21, 31, 101, 2, 5, 11, 12, 111, 0].map(isOne), [true, true, true, true, false, false, false, false, false, false]);
  /** The day's raw note line for driving n squares, without its time. */
  const squares = n => rawOf({ 'squares:': [n, '14:05'] })[0].slice(7);
  assert.deepEqual([1, 21, 2, 11].map(squares), ['Ók 1 reit', 'Ók 21 reit', 'Ók 2 reiti', 'Ók 11 reiti']);
  /** What an old day (counts only) says when he played m minutes. */
  const played = m => storyOf({ ...freshLine('2026-12-01'), old: true, min: { hall: m } })[1];
  assert.deepEqual([21, 11].map(played), ['Hann lék sér í 21 mínútu.', 'Hann lék sér í 11 mínútur.']);
});

test('the words a parent reads never score, grade or compare', () => {
  const BANNED = /\b(stig\w*|einkunn\w*|betri|verri|mistókst|rangt|lélegt|prósent\w*|level|röð)\b/i;
  /** Every string in an object, deep. */
  const strings = o => (typeof o === 'string' ? [o] : o && typeof o === 'object' ? Object.values(o).flatMap(strings) : []);
  for (const s of strings(R)) assert.ok(!BANNED.test(s) || s === R.unseenText, s);   // (except where it says there are none)
  for (const s of strings([dayView(sampleBook(), '2027-01-21'), weekView(sampleBook(), '2027-01-21'), monthView(sampleBook(), '2027-01-21')])) {
    if (!/^\d\d:\d\d {2}/.test(s) && s !== R.unseenText) assert.ok(!BANNED.test(s) && !/\{\w+\}/.test(s), s);   // (the raw notes in "Sýna allt" are plain on purpose)
  }
});

test('a month of finished lessons and no fix is not a quiet month: it names how many stations and the ideas; a lesson of an idea the page does not know says nothing', () => {
  const book = { ...sampleBook(), days: [], weeks: [], ideas: {}, detail: [] };
  const line = freshLine('2027-01-21');
  line.min = { hall: 6 };
  line.ep = [['measure', 'lesson', 'c0-tape', 1, '', '', ''], ['flight', 'lesson', 'c6-first', 1, '', '', ''], ['measure', 'lesson', 'c0-clock', 2, '', '', ''], ['nonsense', 'lesson', 'x', 1, '', '', '']];
  book.days.push(line);
  assert.deepEqual(monthView(book, '2027-01-21').summary, ['Hann kláraði 3 stöðvar í námskortinu og vann með hugmyndirnar: mæling og boginn á boltanum.']);
  assert.ok(dayView(book, '2027-01-21').story.every(p => !p.includes('nonsense')), 'an unknown idea is left out, not a crash');
  assert.ok(weekView(book, '2027-01-21').learned.length === 2, 'the week lists the two known ideas once each');
});
