/* The letter hunt (src/rewards/egg.js; its 3D letters: src/gfx/letters.js; the paint it unlocks: src/gfx/paint.js):
   - six letters that spell the name, each with its own id, colour and place; the 3D ones sit inside their place;
   - found in any order, a letter found again (or one the game doesn't have) changes nothing, and only the find that
     completes the name says so – once;
   - the hints: none until a few play sessions without a find, then one missing letter at a time, in turn, starting the
     count again; a find starts it again too; none once the name is complete; the holder's tap repeats the last hint
     only while that letter is still missing;
   - the paint is locked until the name is complete, and only the hunt's own paint;
   - the save keeps the hunt, and a save from before it (or a damaged one) gets the default – nothing found is lost;
   - every letter has a hint line of at most 7 words; the words of the name start with its letters;
   - each 3D letter's shape is a solid a unit tall, and the fireworks are made from the letters' colours.
   Run: npm test */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LETTERS, EGG_PAINT, HINT_AFTER, freshEgg, cleanEgg, findLetter, complete, played, hintDue, hinted, lastHint, eggLocks } from '../../src/rewards/egg.js';
import { freshState, upgrade } from '../../src/core/save.js';
import { GEMS, gem } from '../../src/gfx/paint.js';
import { glyph, createLetter, createFireworks } from '../../src/gfx/letters.js';
import { LAYOUT as HALL } from '../../src/scenes/hall.js';
import { BUTTONS } from '../../src/learn/allow.js';
import { T } from '../../src/text/is.js';
import { createRng } from '../../src/core/rng.js';

/** The hunt after finding these letters, in this order. */
const after = ids => ids.reduce((egg, id) => findLetter(egg, id).egg, freshEgg());

test('six letters spell the name; ids, colours and places are their own', () => {
  assert.equal(LETTERS.map(l => l.letter).join(''), 'MAGNUS');
  assert.equal(new Set(LETTERS.map(l => l.id)).size, 6);
  assert.equal(new Set(LETTERS.map(l => l.colour)).size, 6);
  assert.deepEqual(T.egg.words.map(w => w[0]), LETTERS.map(l => l.letter), 'each word starts with its letter');
  for (const l of LETTERS) {
    assert.ok(['shop', 'hall', 'lab', 'paint', 'garage'].includes(l.place), l.id);
    if (['shop', 'hall', 'lab'].includes(l.place)) assert.ok(l.spot?.length === 3 && l.size > 0.5, `${l.id}: a 3D letter has a spot and a size`);
  }
  for (const l of LETTERS.filter(l => l.place === 'hall')) {    // inside the hall's low walls, off the floor
    assert.ok(Math.abs(l.spot[0]) < 25 && Math.abs(l.spot[2]) < 25 && l.spot[1] > l.size / 2, l.id);
  }
  assert.ok(BUTTONS.includes('egg'), 'the lesson gate knows the hunt (no lesson wakes it)');
});

test('letters are found in any order; a letter found again changes nothing; complete says so once', () => {
  const rng = createRng('egg-order');
  for (let round = 0; round < 40; round++) {
    const order = LETTERS.map(l => l.id);
    for (let i = order.length - 1; i > 0; i--) { const j = rng.int(0, i); [order[i], order[j]] = [order[j], order[i]]; }   // a shuffle
    let egg = freshEgg(), completes = 0;
    for (const id of [...order, ...order]) {                    // every letter tapped twice
      const r = findLetter(egg, id);
      if (egg.found.includes(id)) { assert.equal(r.fresh, false); assert.equal(r.egg, egg, 'found again: the same hunt'); }
      if (r.complete) completes++;
      egg = r.egg;
    }
    assert.equal(completes, 1, 'the name completes once');
    assert.deepEqual(egg.found, order, 'kept in the order he found them');
    assert.ok(complete(egg));
  }
  const r = findLetter(freshEgg(), 'x');
  assert.equal(r.fresh, false, 'a letter the game does not have');
  assert.deepEqual(r.egg, freshEgg());
});

test('hints: only after a few sessions without a find, one missing letter at a time, in turn', () => {
  let egg = after(['m']);
  for (let i = 0; i < HINT_AFTER - 1; i++) { egg = played(egg); assert.equal(hintDue(egg), null, `session ${i + 1}: too soon`); }
  egg = played(egg);
  assert.equal(hintDue(egg)?.id, 'a', 'the first missing letter');
  egg = hinted(egg, 'a');
  assert.equal(egg.since, 0, 'a hint starts the count again');
  assert.equal(hintDue(egg), null);
  assert.equal(lastHint(egg)?.id, 'a', 'the holder repeats it');
  for (let i = 0; i < HINT_AFTER; i++) egg = played(egg);
  assert.equal(hintDue(egg)?.id, 'g', 'then the next missing one');
  egg = findLetter(egg, 'a').egg;
  assert.equal(egg.since, 0, 'a find starts the count again');
  assert.equal(lastHint(egg), null, 'the hinted letter was found: nothing to repeat');
  egg = hinted({ ...egg, since: HINT_AFTER }, 's');
  for (let i = 0; i < HINT_AFTER; i++) egg = played(egg);
  assert.equal(hintDue(egg)?.id, 'g', 'after the last letter it goes round again, skipping found ones');
  const done = after(LETTERS.map(l => l.id));
  assert.equal(played(done), done, 'complete: sessions are not counted');
  assert.equal(hintDue({ ...done, since: 99 }), null, 'complete: no hints');
  for (const l of LETTERS) {
    const line = T.hannesSays['eggHint' + l.id.toUpperCase()];
    assert.ok(line && line.split(/\s+/).length <= 7, `${l.id}: a hint of at most 7 words`);
  }
  for (const key of ['eggFirst', 'eggFound', 'eggLast', 'eggAll', 'eggPaint', 'eggAsk']) assert.ok(T.hannesSays[key].split(/\s+/).length <= 7, key);
});

test('the paint is locked until the name is complete – only the hunt\'s own paint', () => {
  assert.ok(Object.hasOwn(GEMS, EGG_PAINT) && T.gems[EGG_PAINT], 'a gem coat with a name');
  assert.ok(gem(EGG_PAINT).emissiveNode, 'its own finish (stripes and a gleam)');
  assert.ok(eggLocks(freshEgg(), 'gem', EGG_PAINT));
  assert.ok(eggLocks(after(['m', 'a', 'g', 'n', 'u']), 'gem', EGG_PAINT), 'five is not enough');
  assert.ok(!eggLocks(after(LETTERS.map(l => l.id)), 'gem', EGG_PAINT));
  assert.ok(!eggLocks(freshEgg(), 'gem', 'ruby') && !eggLocks(freshEgg(), 'metal', EGG_PAINT), 'nothing else');
});

test('the save keeps the hunt; an old or damaged save gets the default, and nothing found is lost', () => {
  assert.deepEqual(freshState().egg, freshEgg());
  const old = freshState();
  delete old.egg;                                               // a save from before the hunt
  assert.deepEqual(upgrade(JSON.parse(JSON.stringify(old))).egg, freshEgg());
  const kept = upgrade(JSON.parse(JSON.stringify({ ...freshState(), egg: { found: ['m', 'u', 'm', 'zz-new'], since: 4, hinted: 'a' } })));
  assert.deepEqual(kept.egg, { found: ['m', 'u', 'zz-new'], since: 4, hinted: 'a' }, 'duplicates dropped, a newer game\'s id kept');
  for (const bad of [null, 7, 'x', [], { found: 'm', since: -3, hinted: 5 }, { found: [1, null, 'M A'], since: 'lots' }]) {
    assert.deepEqual(upgrade({ ...freshState(), egg: bad }).egg, freshEgg(), JSON.stringify(bad));
  }
  assert.deepEqual(cleanEgg({ found: ['g'], since: 2.7 }), { found: ['g'], since: 2, hinted: '' });
});

test('the letters\' shapes are chunky solids a unit tall; a letter and the fireworks build', () => {
  for (const l of LETTERS) {
    const g = glyph(l.letter);
    g.computeBoundingBox();
    const size = g.boundingBox.getSize(g.boundingBox.min.clone());
    assert.ok(size.y > 1 && size.y < 1.15 && size.x > 0.5 && size.x < 1.2 && size.z > 0.2, `${l.letter}: ${size.toArray().map(v => v.toFixed(2))}`);
    assert.ok(g.attributes.position.count > 100 && g.attributes.normal, l.letter);
  }
  const look = createLetter('A', 0xffa526, [1, 2, 3], 1.5);
  assert.deepEqual(look.at.toArray(), [1, 2, 3]);
  assert.ok(!look.busy);
  look.pop();
  assert.ok(look.busy, 'bursting');
  for (let i = 0; i < 120; i++) look.update(1 / 60, false);
  assert.ok(!look.group.visible && !look.busy, 'gone after its burst');
  const fireworks = createFireworks(LETTERS.map(l => l.colour));
  assert.equal(fireworks.later.length, 24, 'two shells and their glitter for each colour');
  assert.ok(HALL.statics.length > 0);
});
