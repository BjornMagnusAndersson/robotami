// @ts-check
/* ---------------------------------------------------------------
   Gifts: things that arrive in the delivery crate in the workshop.
   A gift is data:
     { id, from: 'YYYY-MM-DD', gives: [{ slot, key }, …], big? }
   id     saved in his save when he opens it – NEVER rename or reuse one
   from   the first day it waits in the crate (his iPad's own calendar day)
   gives  what opening it unlocks, each a slot and a key: a paint – slot 'gem' (a coat), 'metal', 'stripe' (a
          pattern) or 'glow' (an eye colour), and the paint's key (src/gfx/paint.js, STRIPES in src/parts/robot.js) –
          or a part: slot 'part' and the part's id (src/parts/). A gift's part comes first: the crate shows
          it, wearing the gift's paint, and "Prófa núna" fits it on his robot in place of the part of its kind
          he has (his Servó, his Hjól) – or, when he has none, opens the build tray on it – or a whole robot: slot
          'robot' and a key of READY (src/parts/ready.js), first of all: opening the gift puts a copy of it
          into his garage, the crate shows it, and "Prófa núna" brings it onto the pad
   big    a special gift: the crate glows gold and the show is grander
   brings a part (id) that comes in the crate along with the gift's part, so it works at
          full strength at once (the Hleðslupakki of the Kraftservó and of the Tröllahjól):
          not locked – he has it already – shown on the card, and fitted with the gift's
          part by "Prófa núna" when no battery on his robot suits it with room to spare
          (fitGift in src/workshop/edit.js)

   Rules (DESIGN.md "Fun extras"): a gift waits from its day on and NEVER
   expires – if he misses days, every gift he hasn't opened waits in the
   crate, oldest first. A paint or a part that a gift gives is locked
   until he has opened that gift; everything else is his from the start.
   A locked part is only kept out of the build tray: a robot that has
   one all the same (from a friend's share code) is built, shown and
   driven like any other – nothing he has is ever taken away.

   A few parts wait for a chapter of the course instead (WAITS, D-103):
   the three strong power packs, whose rules (too strong, soon empty,
   only in the light) only make sense once the power chapter has begun,
   the Pennaarmur (the pen arm), chapter 4's own (Endurtekning), the
   Lyftigaffall (the lifting fork), chapter 5's own (Kraninn), and the
   Kastari (the throwing arm), chapter 6's own (Kastvélin).
   keptBack() is the one rule for both: what it keeps back is only kept
   out of the tray, the same way.

   The December set: one gift each night from the 12th to the 24th, and
   two special ones on the 24th (the gold set, then a whole robot). The only holiday look is the red ribbon and
   bow their crate wears (wrapped, D-088); a gift for another day comes in
   the plain crate.

   Plain data and plain functions (no drawing, no clock of their own:
   the date is passed in), so they are unit-tested in Node.
   --------------------------------------------------------------- */

export const GIFTS = [
  { id: 'gift-chrome', from: '2026-12-12', gives: [{ slot: 'metal', key: 'chrome' }] },
  { id: 'gift-stardust', from: '2026-12-13', gives: [{ slot: 'gem', key: 'stardust' }] },
  // the strong servo came later to the checker day (D-078): the gift keeps its id and its stripes
  { id: 'gift-checker', from: '2026-12-14', gives: [{ slot: 'part', key: 'servo-strong' }, { slot: 'stripe', key: 'checker' }], brings: 'power-pack' },
  { id: 'gift-eyes', from: '2026-12-15', gives: [{ slot: 'glow', key: 'red' }, { slot: 'glow', key: 'lime' }, { slot: 'glow', key: 'pink' }, { slot: 'glow', key: 'violet' }] },
  { id: 'gift-cobalt', from: '2026-12-16', gives: [{ slot: 'metal', key: 'cobalt' }] },
  { id: 'gift-opal', from: '2026-12-17', gives: [{ slot: 'gem', key: 'opal' }] },
  { id: 'gift-zigzag', from: '2026-12-18', gives: [{ slot: 'stripe', key: 'zigzag' }] },
  { id: 'gift-lava', from: '2026-12-19', gives: [{ slot: 'part', key: 'mover-wheel-monster' }, { slot: 'gem', key: 'lava' }], brings: 'power-pack' },
  // the big brain came later to the rose-gold day (D-103): the gift keeps its id and its metal
  { id: 'gift-rose-gold', from: '2026-12-20', gives: [{ slot: 'part', key: 'brain-super' }, { slot: 'metal', key: 'rose-gold' }] },
  { id: 'gift-plasma', from: '2026-12-21', gives: [{ slot: 'part', key: 'booster' }, { slot: 'gem', key: 'plasma' }] },
  { id: 'gift-ice', from: '2026-12-22', gives: [{ slot: 'part', key: 'light-bar' }, { slot: 'gem', key: 'ice' }] },
  { id: 'gift-rainbow', from: '2026-12-23', gives: [{ slot: 'part', key: 'bubbles' }, { slot: 'metal', key: 'rainbow' }] },
  { id: 'gift-aurora', from: '2026-12-24', gives: [{ slot: 'gem', key: 'aurora' }] },
  // the special ones: a whole golden set, and a whole robot with its four new parts
  { id: 'gift-gold-set', from: '2026-12-24', big: true, gives: [{ slot: 'metal', key: 'gold' }, { slot: 'gem', key: 'sunstone' }, { slot: 'glow', key: 'gold' }] },
  {
    id: 'gift-octopus', from: '2026-12-24', big: true,
    gives: [{ slot: 'robot', key: 'octopus' }, ...['arm-tentacle', 'shoulder-spikes', 'mover-feet', 'plate-riveted'].map(key => ({ slot: 'part', key }))],
  },
];

/** True for a Christmas gift (its day is 12–24 December): its crate comes wrapped in a red ribbon and bow (D-088). */
export const wrapped = gift => gift.from.slice(5) >= '12-12' && gift.from.slice(5) <= '12-24';

/** A date as the calendar day on this device: 'YYYY-MM-DD' (his own time zone – a gift arrives at his midnight). */
export function dayOf(date) {
  /** A number as two digits ('05'). */
  const two = n => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

/**
 * The gifts waiting in the crate on a day: every gift whose day has come and that he hasn't opened, oldest
 * first (the special gifts after the ordinary one of the same day). opened = the ids in his save; today = dayOf(a date).
 */
export function waitingGifts(opened, today) {
  return GIFTS.filter(g => g.from <= today && !opened.includes(g.id));
}

/** Mark a gift as opened in the state (the caller saves). Returns false if it already was. */
export function openGift(state, id) {
  if (state.gifts.opened.includes(id)) return false;
  state.gifts.opened.push(id);
  return true;
}

/**
 * True while a paint or a part is still locked: some gift gives it, and he hasn't opened any gift that does
 * (slot and key as in a gift's `gives`).
 */
export function isLocked(opened, slot, key) {
  const givers = GIFTS.filter(g => g.gives.some(u => u.slot === slot && u.key === key));
  return givers.length > 0 && !givers.some(g => opened.includes(g.id));
}

/**
 * Parts that wait for a chapter of the course (its id in CHAPTERS, src/learn/course.js): out of his tray until he has
 * finished a lesson in it. Chapter 9, Orka, teaches what makes these packs hard (D-103, KID-REVIEW #3); the Pennaarmur
 * and the drawing cart are chapter 4's – Endurtekning, 'endurtekning' – the Lyftigaffall chapter 5's – Kraninn,
 * 'kraninn' – and the Kastari chapter 6's – Kastvélin, 'kastvelin': each stays out of his tray until its chapter is
 * there and begun.
 */
export const WAITS = {
  'power-lightning': 'orka', 'power-burst': 'orka', 'power-solar': 'orka', 'pen-arm': 'endurtekning', 'chassis-draw': 'endurtekning', 'lifter-fork': 'kraninn', thrower: 'kastvelin',
};

/**
 * True while part `id` is kept out of his build tray: a gift he hasn't opened gives it, or it waits for a chapter he
 * hasn't begun. opened = the gifts he has opened; begun = the chapters he has finished a lesson in (begun() in
 * src/learn/course.js). Nothing else is kept from him: a robot that has the part works as any other (D-071).
 * @param {string[]} opened
 * @param {Set<string>} begun
 * @param {string} id
 */
export const keptBack = (opened, begun, id) => isLocked(opened, 'part', id) || (Object.hasOwn(WAITS, id) && !begun.has(WAITS[id]));

/** The key of the ready robot a gift gives (READY in src/parts/ready.js), or undefined. */
export const giftRobot = gift => gift.gives.find(unlock => unlock.slot === 'robot')?.key;

/** The id of the first part a gift gives, or undefined. */
export const giftPart = gift => gift.gives.find(unlock => unlock.slot === 'part')?.key;

/**
 * A part's paint as the gift shows it (in the crate, and on his robot once "Prófa núna" has fitted it): its own paint
 * with the gift's coat, metal and stripe pattern on it (a pattern keeps the part's stripe colour, or pearl).
 * @param {{ gives: { slot: string, key: string }[] }} gift
 * @param {Paint} paint
 * @returns {Paint}
 */
export function giftPaint(gift, paint) {
  const out = structuredClone(paint);
  for (const { slot, key } of gift.gives) {
    if (slot === 'gem') out.main = key;
    else if (slot === 'metal') out.metal = key;
    else if (slot === 'stripe') out.stripe = { pattern: key, color: paint.stripe?.color ?? 'pearl' };
  }
  return out;
}
