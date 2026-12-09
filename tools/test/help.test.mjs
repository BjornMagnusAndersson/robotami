/* Unit tests for Hannes's manners (src/core/help.js) and the help record in the save. Run: npm test. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { freshHelp, cleanHelp, startSession, mayTip, didIt, KNOWN, GAP, TIPS } from '../../src/core/help.js';
import { freshState, upgrade } from '../../src/core/save.js';
import { T } from '../../src/text/is.js';

test('every tip key is something Hannes can say', () => {
  for (const key of Object.keys(TIPS)) assert.ok(T.hannesSays[key], key);
});

test('every line Hannes says is at most 7 words (dashes and signs are not words)', () => {
  for (const [key, line] of Object.entries(T.hannesSays)) {
    const words = line.split(/\s+/).filter(w => /\p{L}/u.test(w)).length;
    assert.ok(words <= 7, `${key}: "${line}" is ${words} words`);
  }
});

test('an unasked tip comes once per session', () => {
  const help = freshHelp(), session = startSession(help);
  assert.equal(mayTip(help, session, 'buildTip', 0, false), true);
  assert.equal(mayTip(help, session, 'buildTip', 500, false), false);
  assert.equal(mayTip(help, startSession(help), 'buildTip', 0, false), true, 'a new session may give it again');
});

test('after he has done the thing twice himself, its tip no longer comes (unless the help is "much")', () => {
  const help = freshHelp();
  for (let i = 0; i < KNOWN; i++) {
    assert.equal(mayTip(help, startSession(help), 'paintTip', 0, false), true, `still comes after ${i}`);
    didIt(help, 'paintTip');
  }
  assert.equal(help.done.paintTip, KNOWN);
  assert.equal(mayTip(help, startSession(help), 'paintTip', 0, false), false, 'faded');
  assert.equal(mayTip(help, startSession(help), 'garageTip', 0, false), true, 'other tips still come');
  help.level = 'much';
  assert.equal(mayTip(help, startSession(help), 'paintTip', 0, false), true, '"much": no fading');
});

test('nudges keep a minute from the last tip; an intro (his own tap) may come at once', () => {
  const help = freshHelp(), session = startSession(help);
  assert.equal(mayTip(help, session, 'delivery', 10, false), true);
  assert.equal(mayTip(help, session, 'pressTest', 10 + GAP - 1, false), false, 'a nudge within a minute');
  assert.equal(mayTip(help, session, 'buildTip', 12, false), true, 'an intro comes at once');
  assert.equal(mayTip(help, session, 'pressTest', 12 + GAP - 1, false), false, 'the intro counts for the next nudge');
  assert.equal(mayTip(help, session, 'pressTest', 12 + GAP, false), true, 'a minute later it may come');
});

test('a nudge never covers a line still on the chip (his cheer for a find); it waits its turn; an intro may come', () => {
  const help = freshHelp(), session = startSession(help);
  assert.equal(mayTip(help, session, 'pressTest', 7, false, true), false, 'the nudge waits while Hannes is talking');
  assert.equal(mayTip(help, session, 'eggHintM', 7, false, true), false, 'so does a hint (a key not in TIPS is a nudge)');
  assert.equal(session.last, -Infinity, 'a refused nudge is not counted as said');
  assert.equal(mayTip(help, session, 'pressTest', 8, false, false), true, 'the line is gone: the nudge comes');
  assert.equal(mayTip(help, session, 'buildTip', 9, false, true), true, 'an intro answers his own tap: it may come over a line');
});

test('no unasked tip while he drives or a show plays, or while Hannes rests', () => {
  const help = freshHelp(), session = startSession(help);
  assert.equal(mayTip(help, session, 'driveTip', 0, true), false, 'busy');
  assert.equal(mayTip(help, session, 'driveTip', 1, false), true, 'a tip held back may come later');
  help.rest = true;
  assert.equal(mayTip(help, session, 'buildTip', 2, false), false, 'resting');
});

test('calm lasts the session: a tap on his face is over when the game opens again; only help "little" starts every session resting', () => {
  const help = { ...freshHelp(), level: 'little' };
  startSession(help);
  assert.equal(help.rest, true);
  help.rest = false;                                 // he woke him with a tap
  startSession(help);
  assert.equal(help.rest, true, '"little": calm again next time');
  for (const level of ['normal', 'much']) {
    const other = { ...freshHelp(), level };
    startSession(other);
    assert.equal(other.rest, false, level);
    other.rest = true;                               // a tap on his face (and the save kept it)
    const next = cleanHelp(JSON.parse(JSON.stringify(other)));
    startSession(next);
    assert.equal(next.rest, false, `${level}: sent to rest, awake again in the next session`);
  }
});

test('the counts stop at 99', () => {
  const help = { ...freshHelp(), done: { buildTip: 99 } };
  didIt(help, 'buildTip');
  assert.equal(help.done.buildTip, 99);
});

test('a damaged help record falls back to its defaults; unknown keys are kept', () => {
  assert.deepEqual(cleanHelp(undefined), freshHelp());
  assert.deepEqual(cleanHelp('x'), freshHelp());
  assert.deepEqual(cleanHelp([]), freshHelp());
  assert.deepEqual(cleanHelp({ level: 'loud', rest: 'yes', done: { buildTip: -1, paintTip: 'many', 'bad key!': 3, laterTip: 2.7, garageTip: 1e9 } }),
    { level: 'normal', rest: false, done: { laterTip: 2, garageTip: 99 } });
  assert.deepEqual(cleanHelp({ level: 'little', rest: true, done: { buildTip: 1 } }), { level: 'little', rest: true, done: { buildTip: 1 } });
});

test('the save: a new game has the default help; an old save without it gets the defaults and keeps the rest', () => {
  assert.deepEqual(freshState().help, { level: 'normal', rest: false, done: {} });
  const old = { version: 1, settings: { volume: 0.5 }, robots: [{ id: 'r1', name: 'Bolti', parts: [] }], gifts: { opened: ['gift-chrome'] } };
  const s = upgrade(old);
  assert.deepEqual(s.help, freshHelp());
  assert.equal(s.settings.volume, 0.5);
  assert.deepEqual(s.robots, old.robots);
  assert.deepEqual(s.gifts.opened, ['gift-chrome']);
  const kept = upgrade({ ...freshState(), help: { level: 'much', rest: true, done: { buildTip: 2 } } });
  assert.deepEqual(kept.help, { level: 'much', rest: true, done: { buildTip: 2 } });
});
