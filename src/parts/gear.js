// @ts-check
/* ---------------------------------------------------------------
   Gírval, the gears of a wheel (LEARNING.md, chapter 8): a placed part
   that has wheel motors can be geared Hratt ('fast', the hare) or Sterkt
   ('strong', the snail with muscles). It is one optional word on the saved
   part (`gear`); missing means the wheel as it always was, so nothing he
   built before changes (not even by a rounding error).
   A gear is what a link's own `speed` and `strength` are – the motor's top
   turning speed and its push (src/parts/registry.js "gearing"): the gear's
   factors multiply the link's. The keys are saved and carried in share
   codes: NEVER rename or reuse one.
   Pure data and two small questions, so it is unit-tested in Node.
   --------------------------------------------------------------- */

/**
 * The gears: how much faster or slower the wheel turns at most (speed) and how much harder or softer its motor pushes
 * (strength). Hratt wins a race and loses a pushing match; Sterkt is the other way round (measured on the hall's hill
 * and the race, tools/test/gear.test.mjs).
 */
export const GEARS = {
  fast: { speed: 1.4, strength: 0.6 },
  strong: { speed: 0.6, strength: 1.8 },
};

/** True for a gear this game knows ('fast' or 'strong'). @param {unknown} v @returns {v is 'fast' | 'strong'} */
export const isGear = v => typeof v === 'string' && Object.hasOwn(GEARS, v);

/** True when a part has a wheel motor a gear can change (a Hjól, a ready car's built-in wheels – not a free wheel). @param {PartDef} def */
export const canGearPart = def => Object.values(def.links).some(l => l.joint === 'motor');
