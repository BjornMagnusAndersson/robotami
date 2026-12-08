/* Unit tests for the daily report home (src/core/report-home.js): the package from a sample save and the sample diary
   has every field and nothing he typed; it goes once a calendar day, only with the switch on and an address; offline or
   failed, nothing is stamped and the next start tries again; turning the switch off stops a send on its way; old and
   damaged saves upgrade; the diary's new kinds (the lab, the garden and lessons in minutes; lessons begun, done and
   left; programs run) are counted; the page's security rules let it talk to Google's script hosts and nothing else new.
   Run: node --test tools/test/report-home.test.mjs */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../src/parts/index.js';
import { packageOf, createReportHome, nameless } from '../../src/core/report-home.js';
import { parseAddress, shownAddress } from '../../src/core/report-address.js';
import { createDiary, countsOf, diary as gameDiary, KINDS, ROOMS, ALONGSIDE } from '../../src/core/diary.js';
import { freshState, upgrade, readBackup, backupText } from '../../src/core/save.js';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { starterRobot } from '../../src/parts/starter.js';
import { LESSONS } from '../../src/learn/course.js';
import { T } from '../../src/text/is.js';
import { securityRules } from '../csp.mjs';
import { sampleBook } from '../diary-sample.mjs';
import { setUp, play } from './lessonrig.mjs';

const URL = 'https://script.google.com/macros/s/AKfycbxTEST/exec';
const SECRET = 'abcdefghijklmnop1234';
const LINE = `${URL}#${SECRET}`;                                // what a grown-up pastes into the menu
const GAME = { version: '0.9.9', build: 'abc123', home: 'robotami' };
const NAME = 'Leynivélmenni';                               // a name he typed: it must never be sent

/** A save with two named robots (one in the bin), two lessons finished, three letters found. */
function sampleState() {
  const s = freshState();
  s.robots = [{ ...starterRobot(), id: 'r1', name: NAME }, { ...starterRobot(), id: 'r2', name: 'Annað' }];
  s.recycled = [{ ...starterRobot(), id: 'r3', name: NAME }];
  s.learning.lessons = { 's1-wheels': { t: 1, d: '2027-01-20' }, 's2-servo': { t: 2, d: '2027-01-21' } };
  s.egg.found = ['r', 'o', 'b'];
  return s;
}

/** The sample diary with lessons, a program and the new rooms noted on its detailed Thursday. */
function sampleWithNew() {
  const book = sampleBook();
  Object.assign(book.detail[0].notes, {
    'lessonStart:s2-servo': [1, '14:12'], 'lessonDone:s2-servo': [1, '14:20'], 'lessonLeft:c1-crash-2': [1, '14:50'],
    'programRun:4': [3, '14:55'], 'partOn:claw': [2, '14:15'], 'time:lab': [300, '14:58'], 'time:lesson': [480, '14:20'],
  });
  return book;
}

/** An error log with one line before the last send and one after. @returns {ErrorEntry[]} */
const sampleErrors = () => [
  { code: 'RA-G02', detail: '', msg: '', where: '', n: 2, first: '2027-01-24T10:00:00.000Z', last: '2027-01-24T10:05:00.000Z', build: 'abc123' },
  { code: 'RA-A01', detail: 'x.js:1:2', msg: 'boom', where: '', n: 1, first: '2027-01-19T10:00:00.000Z', last: '2027-01-19T10:00:00.000Z', build: 'abc122' },
];

/**
 * A report home on fakes: { home, game, sent (bodies posted), logged (codes reported), clock, net }. net.online,
 * net.answer ('ok', or another text), net.status, net.fail (fetch throws), net.hold (fetch waits until aborted).
 */
function rig({ state = sampleState(), line = LINE } = {}) {
  state.reportHome.address = line;
  const game = { state, saves: 0, persist() { game.saves++; } };
  const sent = [], logged = [];
  const clock = { at: new Date(2027, 0, 24, 15, 0, 0) };
  const net = { online: true, answer: 'ok', status: 200, fail: false, hold: false };
  const fakeDiary = { book: () => sampleWithNew(), old: () => null };
  const log = {
    list: () => sampleErrors(),
    report: code => logged.push(code),
    guard: (code, detail, fn, fallback) => { try { return fn(); } catch (e) { logged.push(code); return fallback; } },
  };
  /** The fake network: records the post, then answers as `net` says. */
  const fetch = (to, init) => {
    sent.push({ to, ...init });
    if (net.fail) return Promise.reject(new TypeError('Load failed'));
    if (net.hold) return new Promise((_, no) => init.signal.addEventListener('abort', () => no(new DOMException('aborted', 'AbortError'))));
    return Promise.resolve(new Response(net.answer, { status: net.status }));
  };
  const home = createReportHome({ game, diary: fakeDiary, now: () => clock.at, fetch, online: () => net.online, log, about: () => GAME });
  return { home, game, sent, logged, clock, net };
}

test('the package from the sample: every field, the days since the last send, the moments, totals, errors and the save', () => {
  const state = sampleState();
  const pkg = packageOf({ state, book: sampleWithNew(), diaryPart: { game: 'robotami-diary', v: 2 }, errors: sampleErrors(), game: GAME, now: new Date(2027, 0, 24, 15) });
  assert.deepEqual(Object.keys(pkg), ['game', 'v', 'version', 'build', 'home', 'sentAt', 'today', 'since', 'days', 'moments', 'lessons', 'letters', 'robots', 'parts', 'errors', 'save']);
  assert.equal(pkg.game, 'robotami-report');
  assert.deepEqual([pkg.version, pkg.build, pkg.home, pkg.today, pkg.since], ['0.9.9', 'abc123', 'robotami', '2027-01-24', '']);
  assert.equal(pkg.days.length, sampleBook().days.length, 'never sent before: every day line kept goes');
  const thu = pkg.days.find(d => d.day === '2027-01-21');
  assert.deepEqual(Object.keys(thu), ['day', 'minutes', 'rooms', 'lesson', 'sessions', 'robotsMade', 'lessonsDone', 'lessonsLeft', 'programs', 'parts', 'stuck', 'look']);
  assert.equal(thu.minutes, 15 + 16 + 4 + 3 + 2 + 2, 'the rooms\' minutes add up');
  assert.deepEqual(thu.lessonsDone, ['s2-servo']);
  assert.deepEqual(thu.lessonsLeft, ['c1-crash-2'], 'a lesson left, with the step it was on');
  assert.equal(thu.programs, 3);
  assert.deepEqual(thu.parts, [['claw', 2], ['arm-short', 1], ['mover-caster', 1]], 'the 3 parts put on most');
  assert.deepEqual(thu.stuck, [['fuse', 2], ['tipped', 1], ['quickExit', 1], ['missed', 1]]);
  const quiet = pkg.days.find(d => d.day === '2027-01-24');
  assert.deepEqual([quiet.lessonsDone, quiet.parts, quiet.programs], [[], [], 0], 'a day without detail: empty lists, never made up');
  assert.ok(pkg.moments.some(m => m.join() === '2027-01-21,made,partOn,claw,2'), 'moments are [day, group, kind, detail, count]');
  assert.ok(pkg.moments.some(m => m.join() === '2027-01-21,stuck,lessonLeft,c1-crash-2,1'));
  assert.ok(pkg.moments.some(m => m.join() === '2027-01-21,time,time,lab,300'));
  assert.deepEqual(pkg.lessons, { done: 2, ids: ['s1-wheels', 's2-servo'] });
  assert.deepEqual([pkg.letters, pkg.robots], [3, 2]);
  assert.deepEqual(pkg.parts[0], ['claw', 2]);
  assert.equal(pkg.errors.length, 2, 'never sent: the whole error log');
  // the save: a backup file the grown-up menu can load, every robot's name left out
  assert.equal(pkg.save.game, 'robotami-backup');
  assert.deepEqual(pkg.save.diary, { game: 'robotami-diary', v: 2 }, 'Námsferill beside it');
  const back = readBackup(JSON.stringify(pkg.save));
  assert.ok(back && back.state.robots.length === 2 && back.state.recycled.length === 1, 'it loads as a backup');
  assert.ok(!JSON.stringify(pkg).includes(NAME) && !JSON.stringify(pkg).includes('Annað'), 'no name he typed goes anywhere in it');
  assert.equal(state.robots[0].name, NAME, 'his own save keeps its names (only the copy is nameless)');
  assert.deepEqual(nameless(state).robots.map(r => r.name), ['', '']);
});

test('after a send, the next covers that day again and the days after it, and only the errors since', () => {
  const state = sampleState();
  Object.assign(state.reportHome, { on: true, sent: '2027-01-22', at: '2027-01-22T12:00:00.000Z' });
  const pkg = packageOf({ state, book: sampleWithNew(), diaryPart: null, errors: sampleErrors(), game: GAME, now: new Date(2027, 0, 24, 15) });
  assert.deepEqual(pkg.days.map(d => d.day), ['2027-01-22', '2027-01-23', '2027-01-24']);
  assert.equal(pkg.since, '2027-01-22');
  assert.deepEqual(pkg.moments, [], 'the detailed Thursday went before');
  assert.deepEqual(pkg.errors.map(e => e.code), ['RA-G02'], 'only the errors seen since the last send');
  assert.equal(pkg.save.diary, undefined, 'no Námsferill part when it could not be made');
});

test('it goes once a calendar day: the post, the stamp, nothing more that day, again the next day', async () => {
  const r = rig();
  r.game.state.reportHome.on = true;
  assert.equal(r.home.due(), true);
  assert.equal(await r.home.send(), true);
  assert.equal(r.sent.length, 1);
  const post = r.sent[0];
  assert.equal(post.to, URL);
  assert.equal(post.method, 'POST');
  assert.deepEqual(post.headers, { 'Content-Type': 'text/plain' }, 'plain text: no preflight');
  assert.equal(JSON.parse(post.body).game, 'robotami-report');
  assert.equal(JSON.parse(post.body).secret, SECRET, 'every post carries the secret');
  assert.equal(JSON.parse(post.body).save.state.reportHome.address, '', 'the save inside has no address');
  assert.ok(!post.body.includes('AKfycbxTEST'), 'the address itself is not in the body');
  assert.deepEqual(r.game.state.reportHome, { on: true, sent: '2027-01-24', at: new Date(2027, 0, 24, 15).toISOString(), address: LINE });
  assert.equal(r.game.saves, 1, 'the stamp is saved');
  assert.equal(await r.home.send(), false, 'the same day: nothing more');
  r.clock.at = new Date(2027, 0, 24, 23, 59);
  assert.equal(await r.home.send(), false, 'still the same calendar day');
  r.clock.at = new Date(2027, 0, 25, 0, 1);
  assert.equal(await r.home.send(), true, 'a new day: it goes again');
  assert.equal(r.sent.length, 2);
  assert.equal(JSON.parse(r.sent[1].body).since, '2027-01-24', 'covering the day before again (it was still going on)');
  assert.deepEqual(r.logged, []);
});

test('offline or failed: nothing stamped, logged as RA-S09 when it failed, and the next start sends it', async () => {
  const r = rig();
  r.game.state.reportHome.on = true;
  r.net.online = false;
  assert.equal(await r.home.send(), false);
  assert.deepEqual([r.sent.length, r.game.state.reportHome.sent, r.logged.length], [0, '', 0], 'offline: no try, nothing logged');
  r.net.online = true;
  for (const [set, why] of [[{ fail: true }, 'network'], [{ status: 500, answer: 'x' }, 'http'], [{ answer: '<html>sign in</html>' }, 'answer']]) {
    Object.assign(r.net, { fail: false, status: 200, answer: 'ok' }, set);
    assert.equal(await r.home.send(), false, why);
    assert.equal(r.game.state.reportHome.sent, '', `${why}: not stamped`);
  }
  assert.deepEqual(r.logged, ['RA-S09', 'RA-S09', 'RA-S09']);
  // the next start: a new report home on the same save, the network back (its answer with a line break: still ok)
  const next = createReportHome({ game: r.game, diary: { book: () => sampleWithNew(), old: () => null }, now: () => r.clock.at,
    fetch: () => Promise.resolve(new Response('ok\n')), online: () => true, log: { list: () => [], report: () => {}, guard: (c, d, fn) => fn() }, about: () => GAME });
  assert.equal(await next.send(), true);
  assert.equal(r.game.state.reportHome.sent, '2027-01-24');
});

test('switch off, or no address: nothing is ever sent', async () => {
  const off = rig();
  assert.equal(off.game.state.reportHome.on, false, 'off in a new save');
  assert.equal(await off.home.send(), false);
  off.home.changed();
  const empty = rig({ line: '' });
  empty.game.state.reportHome.on = true;
  assert.equal(await empty.home.send(), false);
  empty.home.changed();
  await new Promise(done => setTimeout(done, 10));
  assert.deepEqual([off.sent.length, empty.sent.length], [0, 0]);
});

test('the switch: on sends at once; off stops a send on its way, quietly, and nothing is stamped', async () => {
  const r = rig();
  r.game.state.reportHome.on = true;
  r.net.hold = true;
  r.home.changed();
  await new Promise(done => setTimeout(done, 10));
  assert.equal(r.sent.length, 1, 'turned on: it goes now');
  assert.equal(r.home.due(), false, 'one at a time');
  r.game.state.reportHome.on = false;
  r.home.changed();
  await new Promise(done => setTimeout(done, 10));
  assert.deepEqual([r.game.state.reportHome.sent, r.logged.length, r.home.due()], ['', 0, false], 'stopped: not stamped, no error, nothing due');
});

test('the save: a new one is off; an old one (none) upgrades to off; damage falls back; good values are kept', () => {
  assert.deepEqual(freshState().reportHome, { on: false, sent: '', at: '', address: '' });
  const old = { ...freshState() };
  delete old.reportHome;
  assert.deepEqual(upgrade(old).reportHome, { on: false, sent: '', at: '', address: '' });
  for (const bad of [null, 7, 'on', [], { on: 'yes', sent: 'tomorrow', at: 5 }, { on: 1, sent: '2027-1-2', at: 'x' }]) {
    assert.deepEqual(upgrade({ ...freshState(), reportHome: bad }).reportHome, { on: false, sent: '', at: '', address: '' }, JSON.stringify(bad));
  }
  assert.equal(upgrade({ ...freshState(), reportHome: { on: true, address: 'https://evil.example/exec#abcdefghijklmnop1234' } }).reportHome.address, '', 'an address that is not the script\'s is dropped');
  const good = { on: true, sent: '2027-01-24', at: '2027-01-24T15:00:00.000Z', address: LINE };
  assert.deepEqual(upgrade(JSON.parse(JSON.stringify({ ...freshState(), reportHome: good }))).reportHome, good);
});

test('the diary\'s new kinds: minutes in the lab, the garden (out of the hall\'s) and lessons (beside the rooms); lessons and programs counted', () => {
  for (const kind of ['lessonStart', 'lessonDone', 'lessonLeft', 'programRun']) {
    assert.ok(KINDS[kind]?.about && T.diary.kinds[kind], `${kind}: a meaning and a sentence`);
  }
  assert.equal(KINDS.lessonLeft.group, 'stuck');
  for (const room of [...ROOMS, ...ALONGSIDE]) assert.ok(T.report.rooms[room], `${room} has a name`);
  const c = countsOf({ 'time:hall': [1200, '10:00'], 'time:garden': [480, '10:00'], 'time:lab': [600, '11:00'], 'time:lesson': [300, '11:00'], 'time:shop': [60, '09:00'] });
  assert.deepEqual(c.min, { hall: 12, shop: 1, lab: 10, garden: 8, lesson: 5 });
  const store = new Map(), clock = { at: new Date(2027, 1, 3, 15) };
  const diary = createDiary({ storage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) }, key: 'd', now: () => clock.at, later: fn => fn() });
  diary.opened('lab');
  diary.note('programRun', '5');
  diary.opened('lesson');
  clock.at = new Date(2027, 1, 3, 15, 4);
  diary.closed('lesson');
  clock.at = new Date(2027, 1, 3, 15, 10);
  diary.closed('lab');
  const book = diary.book();
  assert.deepEqual(book.days.at(-1).min, { lab: 10, lesson: 4 }, 'the lab\'s 10 minutes; 4 of them in a lesson, not added again');
  assert.deepEqual(book.detail.at(-1).notes['programRun:5'][0], 1);
});

test('a lesson tells the diary: begun, left with the step it was on, and begun again and done', async () => {
  const notes = () => gameDiary.book().detail.at(-1)?.notes ?? {};
  const count = key => notes()[key]?.[0] ?? 0;
  const l = LESSONS.get('s2-servo'), before = { start: count('lessonStart:s2-servo'), left: count('lessonLeft:s2-servo-1'), done: count('lessonDone:s2-servo') };
  setUp(l).session.stop();
  assert.equal(count('lessonStart:s2-servo'), before.start + 1);
  assert.equal(count('lessonLeft:s2-servo-1'), before.left + 1, 'stopped on its first step');
  const s = setUp(l);
  for (const action of s.lesson.record.solve) await play(s, [action]);
  await play(s, []);
  s.hall?.leave();
  s.lab?.leave();
  assert.ok(s.done, 'played to the end');
  s.session.stop();
  assert.equal(count('lessonDone:s2-servo'), before.done + 1);
  assert.equal(count('lessonLeft:s2-servo-1'), before.left + 1, 'closed after its end: not left');
});

test('the page may talk to Google\'s two script hosts, and to nothing else new', () => {
  const rules = securityRules(["'sha256-x'"]);
  assert.match(rules, /(^|; )connect-src 'self' https:\/\/script\.google\.com https:\/\/script\.googleusercontent\.com(;|$)/);
  assert.equal(rules.match(/https:/g).length, 2, 'only those two hosts anywhere in the rules');
  assert.match(rules, /default-src 'self'/);
  assert.match(rules, /script-src 'self' 'wasm-unsafe-eval' 'sha256-x'/);
});

test('the pasted line: only the owner\'s script address with a secret is taken; on screen the secret is hidden', () => {
  assert.deepEqual(parseAddress(` ${LINE} `), { url: URL, secret: SECRET });
  assert.equal(parseAddress(`https://script.google.com/a/macros/example.com/s/AKfycbxTEST/exec#${SECRET}`)?.url, 'https://script.google.com/a/macros/example.com/s/AKfycbxTEST/exec', 'a Workspace address');
  for (const bad of ['', URL, `${URL}#short`, `${URL}?x=1#${SECRET}`, `http://script.google.com/macros/s/AKfycbxTEST/exec#${SECRET}`, `https://script.google.com/macros/s/AKfycbxTEST/dev#${SECRET}`,
    `https://evil.example/macros/s/AKfycbxTEST/exec#${SECRET}`, `https://script.google.com.evil.example/macros/s/x/exec#${SECRET}`, 'not a line', null, 7]) {
    assert.equal(parseAddress(bad), null, String(bad));
  }
  assert.ok(!shownAddress(LINE).includes(SECRET) && shownAddress(LINE).includes('#••••'));
  assert.equal(shownAddress('nope'), '');
});

test('a backup file never holds the address and secret; the game\'s code never holds an address at all', () => {
  const state = sampleState();
  state.reportHome.address = LINE;
  assert.ok(!backupText(state).includes(SECRET) && !backupText(state).includes('AKfycbxTEST'));
  assert.equal(readBackup(backupText(state)).state.reportHome.address, '');
  assert.equal(state.reportHome.address, LINE, 'his own save keeps it');
  const walk = dir => readdirSync(dir, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
  for (const file of walk('src').filter(p => /\.(js|html|css)$/.test(p))) {
    assert.ok(!/script\.google\.com\/macros\/s\/[\w-]{8,}/.test(readFileSync(file, 'utf8')), `${file} holds a script address`);
  }
});

test('Prófa: no address says so; ok and no are told apart; anything else or no network is reported as it is, nothing is stamped', async () => {
  assert.equal(await rig({ line: '' }).home.ping(), 'none');
  const r = rig();
  assert.equal(await r.home.ping(), 'ok');
  const post = JSON.parse(r.sent[0].body);
  assert.deepEqual([r.sent[0].to, post.test, post.secret, post.days], [URL, true, SECRET, undefined], 'a small test post with the secret');
  r.net.answer = 'no';
  assert.equal(await r.home.ping(), 'no');
  r.net.answer = '<html>';
  assert.equal(await r.home.ping(), 'other');
  r.net.status = 500;
  assert.equal(await r.home.ping(), 'other');
  r.net.fail = true;
  assert.equal(await r.home.ping(), 'offline');
  assert.deepEqual([r.game.state.reportHome.sent, r.logged, r.game.saves], ['', [], 0], 'a test never stamps, logs or saves');
});
