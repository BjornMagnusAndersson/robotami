// @ts-check
/* ---------------------------------------------------------------
   The letter hunt on the screen (the hunt itself: src/rewards/egg.js;
   the 3D letters and the fireworks: src/gfx/letters.js).
   - Six glowing letters hide around the game: four in the 3D places
     (the bay, the test hall twice, the lab) and two on the workshop's
     screens (the paint panel's corner, the top of the garage shelf).
     Each 3D letter has its own big see-through button (.egg-spot) over
     it while it is on the screen, so a finger finds it easily and one
     letter never takes another's button.
   - A tap: the letter bursts into sparks, a rising note plays (higher
     with every letter), and the letter flies into his holder – the
     row of six slots under Hannes, shown from the first find on (in
     the workshop; elsewhere only while a letter flies in). Hannes is
     delighted.
   - After a few play sessions without a find, Hannes hints at one
     missing letter (an unasked tip: his manners decide when). A tap on
     the holder says the last hint again.
   - The sixth letter: the card opens in the middle, the letters fly
     from the holder into M.A.G.N.U.S., and then Hannes's own unfolding
     trick (src/ui/hannes.js) writes out their words while fireworks
     burst and a fanfare plays; the card says who made the game for
     him, and gives the new paint (Mála opens the paint screen on it).
     A tap on the full holder plays it all again.
   - In a lesson (the gate, src/learn/allow.js: 'egg' asleep) every
     letter and the holder sleep: nothing to find, nothing said.
   Calm motion: no sparks, no flying, no fireworks – the card simply
   opens unfolded. Styles: egg.css.
   --------------------------------------------------------------- */
import { Group, Vector3 } from 'three/webgpu';
import { T } from '../text/is.js';
import { iconSvg } from './icons.js';
import { nameWords, unfoldWords } from './hannes.js';
import { paintChip } from './paint.js';
import { LETTERS, EGG_PAINT, letterById, findLetter, complete, played, hintDue, hinted, lastHint } from '../rewards/egg.js';
import { createLetter, createFireworks } from '../gfx/letters.js';
import { play, NOTES } from '../core/sound.js';
import { playFanfare } from '../core/music.js';
import { allow } from '../learn/allow.js';

const SPOT = 88;                     // px: the button over a 3D letter (bigger than the letter: easy to hit)
const FAR = 80;                      // units: a 3D letter further from the camera than this can't be tapped (a speck: across the whole hall)
const FLASH = 3500;                  // ms the holder stays out in the hall or the lab after a letter flew in
const HINT_EVERY = 20;               // seconds between tries to hint (his manners decide whether it is said)
const PITCHES = [NOTES.C5, NOTES.D5, NOTES.E5, NOTES.G5, NOTES.A5, NOTES.C6];   // each find's note starts higher
// where the letters on the workshop's screens sit, by letter: the panel they sit on, and the places to try in turn (the
// first that is whole on the screen) – the letter's middle at [share of the panel's width, share of its height, px
// across, px down] from its top left: just outside a corner, or on its top edge
const CORNERS = {
  u: { anchor: '#paint', spots: [[0, 1, -30, -34], [0, 0, 44, -34], [1, 1, -40, 34]] },
  s: { anchor: '#garage', spots: [[0.2, 0, 0, -30], [1, 1, 34, -40], [1, 0, -44, -30]] },
};
const HALF = 36;                     // px: half a letter button on a workshop screen

/**
 * Make the hunt's page parts and wire them up. game: { state (its `egg`), persist() }; hannes: the helper; camera: the
 * one camera (to find a 3D letter on the screen and to aim the fireworks); calm(): true for calm motion.
 * Returns { dress(place, scene), connect(around), session(), update(dt, still), busy }.
 * @param {{ game: Game, hannes: Hannes, camera: import('three/webgpu').PerspectiveCamera, calm: () => boolean }} options
 */
export function createEgg({ game, hannes, camera, calm }) {
  const stage = document.getElementById('stage');
  // a button for each 3D letter: right over the picture, under every other button
  const spots = new Map(LETTERS.filter(l => !CORNERS[l.id]).map(l => {
    const b = Object.assign(document.createElement('button'), { className: 'egg-spot', hidden: true });
    b.dataset.letter = l.id;
    b.setAttribute('aria-label', T.egg.letter);
    return [l.id, b];
  }));
  stage.after(...spots.values());

  // the letters on the workshop's screens
  const pageLetters = LETTERS.filter(l => CORNERS[l.id]).map(l => {
    const b = Object.assign(document.createElement('button'), { className: 'egg-letter', hidden: true, innerHTML: `<b>${l.letter}</b>` });
    b.dataset.letter = l.id;
    b.style.setProperty('--c', hex(l.colour));
    b.setAttribute('aria-label', T.egg.letter);
    return { letter: l, button: b, ...CORNERS[l.id] };
  });

  // the holder: six slots, the found ones lit in their colours
  const holder = Object.assign(document.createElement('button'), { id: 'eggHolder', hidden: true });
  holder.dataset.allow = 'egg';
  holder.setAttribute('aria-label', T.egg.holder);
  holder.innerHTML = `<span class="e-row">${LETTERS.map(l => `<i data-letter="${l.id}">${l.letter}</i>`).join('')}</span>`;
  const slots = new Map([...holder.querySelectorAll('i')].map(i => [i.dataset.letter, /** @type {HTMLElement} */ (i)]));
  for (const l of LETTERS) slots.get(l.id).style.setProperty('--c', hex(l.colour));   // (styles set from code: the page allows no inline style)

  // the card: the name, its words, who made the game, the paint
  const card = Object.assign(document.createElement('section'), { id: 'eggCard', className: 'panel', hidden: true });
  card.innerHTML = `<div class="e-name" role="heading" aria-level="2" aria-label="${T.egg.words.join(' ')}">${nameWords(T.egg.words)}</div>
    <p class="e-made">${T.egg.made}</p>
    <div class="e-gift"><span class="e-chip"></span><b>${T.egg.paint}</b></div>
    <div class="e-buttons"><button data-paint>${iconSvg('brush')}<span>${T.paint}</span></button><button data-thanks>${iconSvg('check')}<span>${T.egg.thanks}</span></button></div>`;
  card.querySelector('.e-chip').append(paintChip('gem', EGG_PAINT));
  const words = [...card.querySelectorAll('.h-word')];
  words.forEach((w, i) => /** @type {HTMLElement} */ (w).style.setProperty('--c', hex(LETTERS[i].colour)));
  document.getElementById('gear').before(holder);
  document.body.append(...pageLetters.map(p => p.button), card);   // (over the panels they sit on, and the card over everything)

  /** @type {Map<string, { hunt: Group, looks: Map<string, ReturnType<typeof createLetter>>, fireworks: ReturnType<typeof createFireworks> }>} */
  const places = new Map();
  /** @type {{ paint: { unlocked(): void, show(slot: string, key: string): void }, modes: { close(): void }, go: (place: string, whileCovered?: () => void) => void } | null} */
  let around = null;
  let flashTimer = 0, hintWait = HINT_EVERY, playing = false;
  const point = new Vector3();

  /** The place he is in now ('shop', 'hall', 'lab'), or '' before he has started. */
  const here = () => document.body.dataset.place ?? '';

  /** True while the hunt may be seen: not in a lesson, not during a show, the card closed. */
  const awake = () => allow.button('egg') && !document.body.dataset.show && card.hidden;

  /** Show the holder as the save says: from the first find on, each found letter lit. */
  function showHolder() {
    const found = game.state.egg.found;
    holder.hidden = !found.length;
    for (const [id, slot] of slots) slot.classList.toggle('got', found.includes(id));
    holder.classList.toggle('full', complete(game.state.egg));
  }

  /**
   * He found letter `id`, seen on the screen at (x, y): saved, the sparks, the note, the flight into the holder and
   * Hannes's words – or, the sixth, the name unfolds. A letter found already does nothing.
   * @param {string} id
   * @param {number} x
   * @param {number} y
   */
  function collect(id, x, y) {
    const result = findLetter(game.state.egg, id);
    if (!result.fresh) return;
    game.state.egg = result.egg;
    game.persist();
    const n = result.egg.found.length, letter = letterById(id);
    for (const p of places.values()) p.looks.get(id)?.pop();
    play('letter', 1, PITCHES[Math.min(n, PITCHES.length) - 1]);
    holder.hidden = false;
    holder.classList.add('flash');
    clearTimeout(flashTimer);
    flashTimer = window.setTimeout(() => holder.classList.remove('flash'), FLASH);
    if (!result.complete) hannes.say('success', n === 1 ? 'eggFirst' : n === LETTERS.length - 1 ? 'eggLast' : 'eggFound', { icon: 'star' });
    if (result.complete) around?.paint.unlocked();
    fly(letter, x, y).then(() => {
      showHolder();
      if (!calm()) slots.get(id).animate([{ transform: 'scale(1.8)', filter: 'brightness(2)' }, { transform: 'none', filter: 'none' }], { duration: 500, easing: 'cubic-bezier(.3, 1.5, .5, 1)' });
      if (result.complete) celebrate();
    });
  }

  /**
   * The letter flies from (x, y) on the screen into its slot in the holder: big at first, along an arc, shrinking into
   * place. Resolves when it is there (at once with calm motion).
   * @param {typeof LETTERS[number]} letter
   * @param {number} x
   * @param {number} y
   */
  function fly(letter, x, y) {
    if (calm()) return Promise.resolve();
    const el = Object.assign(document.createElement('b'), { className: 'egg-fly', textContent: letter.letter });
    el.style.setProperty('--c', hex(letter.colour));
    document.body.append(el);
    const to = slots.get(letter.id).getBoundingClientRect(), tx = to.left + to.width / 2, ty = to.top + to.height / 2;
    const mx = (x + tx) / 2, my = Math.min(y, ty) - 120;
    return el.animate([
      { transform: `translate(${x}px, ${y}px) scale(.3) rotate(-20deg)`, opacity: 0 },
      { transform: `translate(${x}px, ${y - 30}px) scale(1.6)`, opacity: 1, offset: 0.2 },
      { transform: `translate(${mx}px, ${my}px) scale(1.2) rotate(10deg)`, offset: 0.6 },
      { transform: `translate(${tx}px, ${ty}px) scale(.7)`, opacity: 1 },
    ], { duration: 950, easing: 'cubic-bezier(.4, 0, .3, 1)' }).finished.then(() => el.remove());
  }

  /**
   * All six: the card opens, the letters fly from the holder into the name, then the name unfolds into its words while
   * fireworks burst over the place and the fanfare plays, and Hannes says who made the game. Again from the full holder.
   */
  function celebrate() {
    const from = [...slots.values()].map(s => s.getBoundingClientRect()), seen = !holder.hidden && from[0].width > 0;
    around?.modes.close();                                // (a workshop screen steps aside: the stage is the card's)
    card.classList.remove('open');
    card.hidden = false;
    hannes.say('success', 'eggAll', { icon: 'star', seconds: 9 });
    if (calm()) { card.classList.add('open'); return; }
    if (seen) unfoldWords(words, from, false, 0, 80);
    window.setTimeout(() => {
      if (card.hidden) return;
      const before = words.map(w => w.getBoundingClientRect());
      card.classList.add('open');
      unfoldWords(words, before, true, 0, 110);
      places.get(here())?.fireworks.fire(camera);
      playFanfare('magnus');
    }, seen ? 1100 : 600);
  }

  /** Close the card; with paint = true the paint screen opens on the new paint (in the workshop: he goes there first). */
  function closeCard(paint) {
    card.hidden = true;
    if (!paint || !around) return;
    /** Open the paint screen on the new paint, and Hannes says what it is. */
    const show = () => { around.paint.show('gem', EGG_PAINT); hannes.say('success', 'eggPaint', { icon: 'brush' }); };
    if (here() === 'shop') show(); else around.go('shop', show);
  }

  /** A tap on the holder: the whole name again once it is complete; else Hannes's last hint again, or that letters are hidden. */
  function askHolder() {
    if (complete(game.state.egg)) { celebrate(); return; }
    const hint = lastHint(game.state.egg);
    hannes.say(hint ? 'tip' : 'info', hint ? hintKey(hint.id) : 'eggAsk', { icon: 'star', loud: true });
  }

  /** Every so often: Hannes hints at a missing letter when one is due and his manners let him. */
  function tryHint() {
    const letter = hintDue(game.state.egg);
    if (!letter || !allow.button('egg') || !hannes.tip('tip', hintKey(letter.id), { icon: 'star' })) return;
    game.state.egg = hinted(game.state.egg, letter.id);
    game.persist();
  }

  /** Put each 3D letter's button over its letter while that letter is unfound, near enough and on the screen now; hide the rest. */
  function placeSpots() {
    const p = places.get(here());
    const live = !!p && awake() && !document.body.dataset.mode;
    for (const [id, spot] of spots) {
      const look = live ? p.looks.get(id) : null;
      const near = !!look && !game.state.egg.found.includes(id) && look.at.distanceTo(camera.position) <= FAR;
      if (near) point.copy(look.at).project(camera);
      const on = near && point.z <= 1 && Math.abs(point.x) <= 0.97 && Math.abs(point.y) <= 0.97;
      spot.hidden = !on;
      if (on) spot.style.transform = `translate(${((point.x + 1) / 2) * innerWidth - SPOT / 2}px, ${((1 - point.y) / 2) * innerHeight - SPOT / 2}px)`;
    }
  }

  /**
   * Put each letter on a workshop screen at its panel's corner while that panel is open (and the letter not found): the
   * first of its places that is whole on the screen.
   */
  function placePageLetters() {
    for (const p of pageLetters) {
      const panel = /** @type {HTMLElement | null} */ (document.querySelector(p.anchor));
      const r = panel && !panel.hidden && awake() && !game.state.egg.found.includes(p.letter.id) ? panel.getBoundingClientRect() : null;
      const at = r && p.spots.map(([fx, fy, dx, dy]) => [r.left + fx * r.width + dx, r.top + fy * r.height + dy])
        .find(([x, y]) => x >= HALF && y >= HALF && x <= innerWidth - HALF && y <= innerHeight - HALF);
      p.button.hidden = !at;
      if (at) p.button.style.transform = `translate(${at[0] - HALF}px, ${at[1] - HALF}px)`;
    }
  }

  for (const [id, spot] of spots) {
    spot.addEventListener('click', () => {
      const r = spot.getBoundingClientRect();
      collect(id, r.left + r.width / 2, r.top + r.height / 2);
    });
  }
  for (const p of pageLetters) {
    p.button.addEventListener('click', () => {
      const r = p.button.getBoundingClientRect();
      collect(p.letter.id, r.left + r.width / 2, r.top + r.height / 2);
    });
  }
  holder.addEventListener('click', askHolder);
  card.querySelector('[data-paint]').addEventListener('click', () => closeCard(true));
  card.querySelector('[data-thanks]').addEventListener('click', () => closeCard(false));
  showHolder();

  return /** @satisfies {Sealed} */ ({
    /**
     * Hide this place's letters in its scene (the ones not found yet) and its fireworks. Returns what shows there only
     * later (sparks), to be made ready ahead with the place.
     * @param {string} name
     * @param {import('three/webgpu').Scene} scene
     */
    dress(name, scene) {
      const hunt = new Group(), looks = new Map(), fireworks = createFireworks(LETTERS.map(l => l.colour));
      for (const l of LETTERS) {
        if (l.place !== name || game.state.egg.found.includes(l.id)) continue;
        const look = createLetter(l.letter, l.colour, l.spot, l.size);
        looks.set(l.id, look);
        hunt.add(look.group);
      }
      scene.add(hunt, fireworks.group);
      places.set(name, { hunt, looks, fireworks });
      return [...[...looks.values()].flatMap(look => look.later), ...fireworks.later];
    },
    /**
     * Tell the hunt about the game around it: the paint screen (a new paint, and opening it on one), the workshop's modes
     * (one closes for the card) and the way to go to another place (go in main.js).
     * @param {NonNullable<typeof around>} parts
     */
    connect(parts) { around = parts; },
    /** True while something of the hunt moves in the place he is in (a letter bursting, fireworks): drawn at full speed. */
    get busy() {
      const p = places.get(here());
      return !!p && (p.fireworks.busy || [...p.looks.values()].some(look => look.busy));
    },
    /** A play session begins ("Byrja"): counted for the hints. */
    session() {
      game.state.egg = played(game.state.egg);
      game.persist();
      playing = true;
    },
    /** Every frame: the place's letters turn and sparkle (still when calm), the fireworks, the buttons over the letters, a hint now and then. */
    update(dt, still) {
      const p = places.get(here());
      if (p) {
        p.hunt.visible = allow.button('egg');                  // (a lesson: the letters sleep)
        for (const look of p.looks.values()) look.update(dt, still);
        p.fireworks.update(dt);
      }
      placeSpots();
      placePageLetters();
      if (playing && (hintWait -= dt) < 0) { hintWait = HINT_EVERY; tryHint(); }
    },
  });
}

/** A colour number as CSS text ('#ff4f7a'). @param {number} n */
const hex = n => '#' + n.toString(16).padStart(6, '0');

/** The key of Hannes's hint at letter `id` ('m' → 'eggHintM'). @param {string} id */
const hintKey = id => 'eggHint' + id.toUpperCase();
