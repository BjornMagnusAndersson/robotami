/* Unit tests for the gifts in the delivery crate (src/rewards/gifts.js): which wait on which day, that nothing
   expires, that opening is saved and unlocks the paints and the parts – and that every gift gives something real.
   Days are passed in, so no test depends on today's date. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GIFTS, dayOf, waitingGifts, openGift, isLocked, wrapped } from '../../src/rewards/gifts.js';
import { KEY, freshState, upgrade, createStore } from '../../src/core/save.js';
import { GEMS, METALS, GLOWS, gem, metal, lookOf } from '../../src/gfx/paint.js';
import { STRIPES, cleanRobot } from '../../src/parts/robot.js';
import { stripes } from '../../src/gfx/stripes.js';
import { starterRobot } from '../../src/parts/starter.js';
import { PARTS } from '../../src/parts/index.js';
import { buildRobot } from '../../src/parts/build.js';
import { trayOf } from '../../src/workshop/place.js';
import { giftToken } from '../../src/scenes/crate.js';
import { Box3, Sphere } from 'three/webgpu';
import { T } from '../../src/text/is.js';

/** A localStorage stand-in. */
function fakeStorage() {
  const m = new Map();
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
}

/** The ids of the gifts waiting on a day for someone who has opened these. */
const ids = (opened, day) => waitingGifts(opened, day).map(g => g.id);

test('before 12 December nothing waits; on the 12th the first gift does', () => {
  assert.deepEqual(ids([], '2026-12-01'), []);
  assert.deepEqual(ids([], '2026-12-11'), []);
  assert.deepEqual(ids([], '2026-12-12'), ['gift-chrome']);
});

test('one gift each night from the 12th to the 24th, and a special one on the 24th', () => {
  const nights = GIFTS.filter(g => !g.big).map(g => g.from);
  assert.deepEqual(nights, Array.from({ length: 13 }, (_, i) => `2026-12-${12 + i}`));
  const special = GIFTS.filter(g => g.big);
  assert.equal(special.length, 1);
  assert.equal(special[0].from, '2026-12-24');
});

test('missed nights are not lost: on the 15th four gifts wait, oldest first', () => {
  assert.deepEqual(ids([], '2026-12-15'), ['gift-chrome', 'gift-stardust', 'gift-checker', 'gift-eyes']);
});

test('on the 24th all thirteen and the special one wait, the special one last', () => {
  const all = waitingGifts([], '2026-12-24');
  assert.equal(all.length, 14);
  assert.equal(all.at(-1).big, true);
  assert.equal(all.filter(g => !g.big).length, 13);
});

test('nothing expires: years later every unopened gift still waits', () => {
  assert.equal(waitingGifts([], '2031-07-01').length, GIFTS.length);
  assert.deepEqual(ids(GIFTS.slice(1).map(g => g.id), '2031-07-01'), ['gift-chrome']);
});

test('opening a gift takes it out of the crate, once', () => {
  const state = freshState();
  assert.equal(openGift(state, 'gift-chrome'), true);
  assert.equal(openGift(state, 'gift-chrome'), false);
  assert.deepEqual(state.gifts.opened, ['gift-chrome']);
  assert.deepEqual(ids(state.gifts.opened, '2026-12-15'), ['gift-stardust', 'gift-checker', 'gift-eyes']);
});

test('opened gifts are saved and still opened after a reload', () => {
  const storage = fakeStorage(), store = createStore(storage, () => {});
  const state = store.load();
  openGift(state, 'gift-chrome');
  openGift(state, 'gift-stardust');
  store.save(state);
  const again = createStore(storage, () => {}).load();
  assert.deepEqual(again.gifts.opened, ['gift-chrome', 'gift-stardust']);
  assert.deepEqual(ids(again.gifts.opened, '2026-12-15'), ['gift-checker', 'gift-eyes']);
  assert.equal(isLocked(again.gifts.opened, 'metal', 'chrome'), false);
  assert.ok(JSON.parse(storage.getItem(KEY)).gifts.opened.includes('gift-stardust'));
});

test('an older save has no gifts yet; strange values are repaired; ids from a newer version are kept', () => {
  assert.deepEqual(freshState().gifts, { opened: [] });
  assert.deepEqual(upgrade({ robots: [] }).gifts, { opened: [] });
  assert.deepEqual(upgrade({ gifts: 'lots' }).gifts, { opened: [] });
  assert.deepEqual(upgrade({ gifts: { opened: 'gift-chrome' } }).gifts, { opened: [] });
  assert.deepEqual(upgrade({ gifts: { opened: ['gift-chrome', 7, null, 'gift-chrome', 'Not An Id', 'gift-from-2027', { id: 1 }] } }).gifts,
    { opened: ['gift-chrome', 'gift-from-2027'] });
});

test('a paint that a gift gives is locked until that gift is opened; other paints never are', () => {
  assert.equal(isLocked([], 'metal', 'chrome'), true);
  assert.equal(isLocked(['gift-chrome'], 'metal', 'chrome'), false);
  assert.equal(isLocked(['gift-chrome'], 'metal', 'gold'), true);
  assert.equal(isLocked(['gift-gold-set'], 'metal', 'gold'), false);
  assert.equal(isLocked([], 'stripe', 'checker'), true);
  assert.equal(isLocked([], 'glow', 'red'), true);
  assert.equal(isLocked([], 'glow', 'cyan'), false);
  for (const key of ['emerald', 'ruby', 'pearl']) assert.equal(isLocked([], 'gem', key), false);
  for (const key of ['steel', 'brass']) assert.equal(isLocked([], 'metal', key), false);
  assert.equal(isLocked([], 'stripe', 'racing'), false);
  assert.equal(isLocked(GIFTS.map(g => g.id), 'gem', 'aurora'), false);
});

test('every gift is real: a unique id the save keeps, a valid day, paints and parts that exist, and a card text of at most 7 words', () => {
  const lists = { gem: Object.keys(GEMS), metal: Object.keys(METALS), stripe: STRIPES, glow: Object.keys(GLOWS), part: PARTS.all().map(d => d.id) };
  const seen = new Set(), given = new Set();
  for (const g of GIFTS) {
    assert.ok(!seen.has(g.id), `${g.id} appears twice`);
    seen.add(g.id);
    assert.deepEqual(upgrade({ gifts: { opened: [g.id] } }).gifts.opened, [g.id], `${g.id}: the save keeps it`);
    assert.match(g.from, /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(dayOf(new Date(`${g.from}T12:00:00`)), g.from, `${g.id}: ${g.from} is a real day`);
    assert.ok(g.gives.length > 0, `${g.id} gives something`);
    for (const { slot, key } of g.gives) {
      assert.ok(lists[slot]?.includes(key), `${g.id}: ${slot} ${key} exists`);
      assert.ok(!given.has(`${slot}:${key}`), `${g.id}: ${slot} ${key} is given only once`);
      given.add(`${slot}:${key}`);
      const names = { gem: T.gems, metal: T.metals, stripe: T.stripes, glow: T.glows, part: T.parts }[slot];
      assert.ok(names[key], `${g.id}: ${slot} ${key} has an Icelandic name`);
    }
    const words = (T.gifts[g.id] ?? '').split(/\s+/).filter(Boolean);
    assert.ok(words.length > 0 && words.length <= 7, `${g.id}: card text "${T.gifts[g.id]}"`);
  }
});

test('every gifted paint works on a robot: it is kept, builds its material, and nothing is reported', () => {
  const zone = { size: [2, 1, 2], bevel: 0.2, run: 'z', face: 'y' };
  for (const { slot, key } of GIFTS.flatMap(g => g.gives).filter(unlock => unlock.slot !== 'part')) {
    const paint = { gem: { main: key }, metal: { metal: key }, stripe: { stripe: { pattern: key, color: 'ruby' } }, glow: { glow: key } }[slot];
    const robot = starterRobot();
    robot.parts = robot.parts.map(p => ({ ...p, paint: { ...p.paint, ...paint } }));
    const reported = [], clean = cleanRobot(robot, (code, detail) => reported.push(`${code} ${detail}`));
    assert.deepEqual(reported, [], `${slot} ${key}`);
    const kept = clean.parts[1].paint;                       // the brain
    assert.deepEqual({ gem: kept.main, metal: kept.metal, stripe: kept.stripe?.pattern, glow: kept.glow }[slot], key, `${slot} ${key} is kept`);
    const look = lookOf(kept);
    if (slot === 'gem') assert.equal(look.main, gem(key));
    if (slot === 'metal') assert.equal(look.metal, metal(key));
    if (slot === 'glow') assert.equal(look.glow, GLOWS[key]);
    if (slot === 'stripe') assert.ok(stripes(key, look.stripe, zone).geometry.index.count > 0, `${key} stripes have triangles`);
  }
});

test('the Christmas gifts (12–24 December) come wrapped in the red ribbon; a gift for another day comes in the plain crate', () => {
  assert.ok(GIFTS.every(wrapped), 'every gift of the December set, the gold one too');
  for (const from of ['2026-12-11', '2026-12-25', '2027-01-12', '2027-06-24']) assert.equal(wrapped({ id: 'x', from, gives: [] }), false, from);
  assert.equal(wrapped({ id: 'x', from: '2027-12-12', gives: [] }), true, 'any year');
});

test('the five gift parts come on 14, 19, 21, 22 and 23 December, each with the paint its gift always gave', () => {
  const parts = GIFTS.filter(g => g.gives.some(u => u.slot === 'part')).map(g => [g.id, g.from, ...g.gives.map(u => `${u.slot}:${u.key}`)]);
  assert.deepEqual(parts, [
    ['gift-checker', '2026-12-14', 'part:servo-strong', 'stripe:checker'],
    ['gift-lava', '2026-12-19', 'part:mover-wheel-monster', 'gem:lava'],
    ['gift-plasma', '2026-12-21', 'part:booster', 'gem:plasma'],
    ['gift-ice', '2026-12-22', 'part:light-bar', 'gem:ice'],
    ['gift-rainbow', '2026-12-23', 'part:bubbles', 'metal:rainbow'],
  ]);
});

test('a gift part is locked until its gift is opened: it is kept out of the build tray, every other part is in it', () => {
  /** The ids of the parts the tray shows for someone who has opened these gifts (as src/ui/build.js fills it). */
  const tray = opened => trayOf(PARTS.all().filter(d => !isLocked(opened, 'part', d.id))).flatMap(g => g.parts.map(d => d.id));
  const gifted = ['servo-strong', 'mover-wheel-monster', 'booster', 'light-bar', 'bubbles'];
  for (const id of gifted) assert.equal(isLocked([], 'part', id), true, id);
  for (const id of ['mover-wheel', 'claw', 'brain', 'spinner']) assert.equal(isLocked([], 'part', id), false, id);
  assert.deepEqual(tray([]).filter(id => gifted.includes(id)), []);
  assert.equal(tray([]).length, PARTS.all().length - gifted.length);
  assert.equal(isLocked(['gift-lava'], 'part', 'mover-wheel-monster'), false);
  assert.deepEqual(tray(['gift-lava']).filter(id => gifted.includes(id)), ['mover-wheel-monster']);
  assert.equal(tray(GIFTS.map(g => g.id)).length, PARTS.all().length);
});

test('a robot that has a locked part all the same (a friend sent its code) is kept whole and builds with nothing reported', () => {
  const robot = starterRobot();
  robot.parts.push({ n: 7, part: 'booster', on: [1, 'top-back-left'], turn: 0 }, { n: 8, part: 'light-bar', on: [1, 'front'], turn: 0 });
  robot.wires.push({ from: 3, to: 7 });
  const reported = [], built = buildRobot(robot, (code, detail) => reported.push(`${code} ${detail}`));
  assert.deepEqual(reported, []);
  assert.deepEqual(built.robot.parts.map(p => p.part).slice(-2), ['booster', 'light-bar']);
  assert.deepEqual(built.robot.wires.at(-1), { from: 3, to: 7 });
});

test("a gift's token: its part alone, in the gift's new paint, made to fit over the crate; a gift of paints shows each paint", () => {
  for (const gift of GIFTS) {
    const token = giftToken(gift), part = gift.gives.find(u => u.slot === 'part');
    assert.ok(!part || part === gift.gives[0], `${gift.id}: its part comes first`);
    assert.equal(token.children.length, part ? 1 : gift.gives.length, gift.id);
    if (!part) continue;
    const used = new Set();
    token.traverse(o => { if (o.isMesh) used.add(o.material); });
    for (const { slot, key } of gift.gives) {
      if (slot === 'gem') assert.ok(used.has(gem(key)), `${gift.id}: the part wears ${key}`);
      if (slot === 'metal') assert.ok(used.has(metal(key)), `${gift.id}: the part wears ${key}`);
      if (slot === 'stripe') {
        const plain = PARTS.get(part.key).build(lookOf(PARTS.get(part.key).paint)), meshes = o => { let n = 0; o.traverse(x => { n += x.isMesh ? 1 : 0; }); return n; };
        assert.equal(meshes(token), meshes(plain) + 1, `${gift.id}: the part wears the ${key} stripes`);
      }
    }
    const round = new Box3().setFromObject(token).getBoundingSphere(new Sphere());
    assert.ok(round.radius > 1.2 && round.radius < 3 && round.center.length() < 0.3, `${gift.id}: it fits over the crate (the ball round its box: radius ${round.radius.toFixed(2)})`);
  }
});

test('the light colour of a robot: left out means cyan, a known one is kept, an unknown one is dropped and reported', () => {
  const report = [], robot = starterRobot();
  assert.equal('glow' in cleanRobot(robot, () => {}).parts[1].paint, false);
  assert.equal(lookOf(cleanRobot(robot, () => {}).parts[1].paint).glow, GLOWS.cyan);
  robot.parts[1].paint = { ...robot.parts[1].paint, glow: 'ultraviolet' };
  assert.equal('glow' in cleanRobot(robot, (code, detail) => report.push(`${code} ${detail}`)).parts[1].paint, false);
  assert.deepEqual(report, ['RA-S06 colour:ultraviolet']);
});

test('dayOf gives the calendar day of the device', () => {
  assert.equal(dayOf(new Date(2026, 11, 5, 0, 0, 1)), '2026-12-05');
  assert.equal(dayOf(new Date(2026, 11, 24, 23, 59, 59)), '2026-12-24');
  assert.equal(dayOf(new Date(2027, 0, 1, 12)), '2027-01-01');
});
