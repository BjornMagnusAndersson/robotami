/* Unit tests for stripes (src/gfx/stripes.js): the ribbons lie where the pattern says. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stripes } from '../../src/gfx/stripes.js';

/**
 * How far a chevron's front arrow falls back over the flat top of a box zone (run z, face y): the front edge of its
 * tip (x = 0) minus the front edge where the flat top ends (x = ±(width/2 − bevel)), in units.
 */
function fallBack(zone) {
  const p = stripes('chevron', null, zone).geometry.attributes.position, flat = zone.size[0] / 2 - zone.bevel;
  let tip = -Infinity, edge = -Infinity;
  for (let i = 0; i < p.count; i++) {
    if (p.getY(i) < zone.size[1] / 2) continue;                       // only what lies on the top face
    if (Math.abs(p.getX(i)) < 1e-4) tip = Math.max(tip, p.getZ(i));
    if (Math.abs(Math.abs(p.getX(i)) - flat) < 1e-4) edge = Math.max(edge, p.getZ(i));
  }
  return tip - edge;
}

test('chevrons read as arrows on a tall head as well as on a flat deck (their arms fall back over the top)', () => {
  const head = { size: [2.6, 2.1, 2.3], bevel: 0.38, run: 'z', face: 'y' };      // the brain's head
  const deck = { size: [3.1, 0.18, 3.5], bevel: 0.08, run: 'z', face: 'y' };     // the car's top plate
  const onHead = fallBack(head), onDeck = fallBack(deck);
  console.log(`  arrow arms fall back ${onHead.toFixed(2)} over the head's top, ${onDeck.toFixed(2)} over the deck`);
  // the arms fall back 0.27 of the box's length from the tip to the far side of the face's rounded edge
  const flat = deck.size[0] / 2 - deck.bevel, face = flat + deck.bevel * Math.PI / 2;
  assert.ok(Math.abs(onDeck - 0.27 * deck.size[2] * flat / face) < 0.02, `the deck's arrows stay as they were (${onDeck.toFixed(3)})`);
  assert.ok(onHead > 0.3, `on the head they are clear arrows, not wavy bands (they fell back only 0.15 when the drop was spread down the sides too: ${onHead.toFixed(2)})`);
});
