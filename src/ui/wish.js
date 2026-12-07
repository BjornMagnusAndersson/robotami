// @ts-check
/* ---------------------------------------------------------------
   Hannes's wish of the day on the page (the wishes and the day's pick:
   src/rewards/wishes.js; what the hall sees: src/sim/feats.js).
   - Once a day, as he comes into the workshop, Hannes says the wish –
     as an unasked tip, so his manners decide when (src/core/help.js:
     never mid-show or mid-drive, not right after another tip). Calm
     Hannes doesn't say it: his orb glows, and a tap on it tells it.
   - A round star button by the magnifier ("Ósk") says it again at
     any time – also to a calm Hannes, since he asked.
   - When the game sees it done (the hall's feats after every physics
     step, or his change in the workshop), Hannes is delighted, the
     star fills in gold with a burst of little stars and a short tune
     plays; it is saved, and Námsferill notes it among what he tried
     that day (a fact, never a claim of learning).
   - Ignored, nothing happens: no reminder, no streak, nothing lost.
   The day is read from the iPad's clock here, in the UI (like the
   gifts), and again whenever the game comes back to the front.
   Styles: wish.css.
   --------------------------------------------------------------- */
import { T } from '../text/is.js';
import { iconSvg } from './icons.js';
import { pointAt } from './hannes.js';
import { wishOfDay, wishById, wishDone, lineOf, inHall, TRIED } from '../rewards/wishes.js';
import { keptBack, dayOf } from '../rewards/gifts.js';
import { begun } from '../learn/course.js';
import { diary } from '../core/diary.js';
import { play } from '../core/sound.js';
import { playFanfare } from '../core/music.js';
import { allow } from '../learn/allow.js';

const SPARKS = 8;                    // little stars in the burst when a wish comes true

/**
 * Make the wish button and wire it up. game: { state, persist() }; hannes: the helper; bench: the workbench (its
 * changes are checked against a workshop wish); calm(): true for calm motion (no burst then).
 * Returns { arrived(), hall(feats) }.
 * @param {{ game: Game, hannes: Hannes, bench: ReturnType<typeof import('../workshop/bench.js').createBench>, calm: () => boolean }} options
 */
export function createWish({ game, hannes, bench, calm }) {
  const button = Object.assign(document.createElement('button'), { id: 'wish', hidden: true });
  button.dataset.allow = 'wish';                     // (asleep in a lesson, and the wish then sleeps too: see open())
  button.setAttribute('aria-label', T.wish);
  button.innerHTML = `${iconSvg('wish')}<span>${T.wish}</span><b class="w-burst">${'<i></i>'.repeat(SPARKS)}</b>`;
  document.getElementById('gear').before(button);
  /** @type {typeof import('../rewards/wishes.js').WISHES[number] | null} */
  let wish = null;                   // today's wish, or null (a wish of a newer game's, from a backup: it can't be checked)

  /** True when part `id` is his: it isn't kept back (keptBack in src/rewards/gifts.js), or it is on one of his robots already. */
  const has = id => !keptBack(game.state.gifts.opened, begun(game.state.learning), id) || game.state.robots.some(r => r.parts.some(p => p?.part === id));

  /** Look at the calendar: today's wish (a new one on a new day, saved), and the button as it should be. */
  function refresh() {
    const next = wishOfDay(game.state.wishes, dayOf(new Date()), has, inHall(game.state.hall.props));
    if (next !== game.state.wishes) { game.state.wishes = next; game.persist(); }
    wish = wishById(next.id) ?? null;
    button.hidden = !wish;
    button.classList.toggle('done', next.done);
  }

  /** Hannes says today's wish (or, once it is done, how glad he is); he was asked, so a calm Hannes says it too. */
  function tell() {
    const done = game.state.wishes.done;
    hannes.say(done ? 'success' : 'tip', done ? 'wishDone' : lineOf(wish.id), { icon: 'wish', loud: true });
    if (!done) told();
  }

  /** Today's wish has been told (saved: not again unasked today). */
  function told() {
    game.state.wishes.told = true;
    game.persist();
  }

  /**
   * Today's wish is done: saved and noted in Námsferill; Hannes is delighted (calm, he keeps quiet), the star fills
   * in with a burst of little stars, a short tune.
   */
  function come() {
    game.state.wishes = wishDone(game.state.wishes);
    game.persist();
    diary.tried(TRIED + wish.id);
    button.classList.add('done');
    hannes.say('success', 'wishDone', { icon: 'wish', target: pointAt(button) });
    play('sparkle');
    playFanfare('wish');
    if (calm()) return;
    button.classList.remove('burst');
    void button.offsetWidth;          // (so the burst plays again)
    button.classList.add('burst');
  }

  /**
   * True while today's wish waits to be done and the game checks it `how`: 'hall' (the hall's feats) or 'shop' (a
   * change) – never while a lesson holds the gate (its star sleeps: nothing of the wish is told or saved meanwhile).
   */
  const open = how => allow.button('wish') && !!wish?.[how] && !game.state.wishes.done;

  // a change in the workshop: the screen that made it says its own words as it is made ("Vá, glansandi fínt!"); the
  // wish's delight comes right after them (a microtask), so it is the line he sees
  let before = bench.built;          // his robot as built before the last change (a workshop wish compares the two)
  bench.onChange((built, why) => {
    if (why === 'change' && open('shop') && wish.shop(built, before)) queueMicrotask(come);
    before = built;
  });
  button.addEventListener('click', () => { if (wish) tell(); });
  addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  refresh();

  return /** @satisfies {Sealed} */ ({
    /**
     * He is in the workshop: the first time today, Hannes says today's wish as an unasked tip (when his manners allow;
     * else the next time he comes in). Calm, his orb glows instead (a tap on it tells the wish).
     */
    arrived() {
      const day = game.state.wishes;
      if (!wish || day.done || day.told || !allow.button('wish')) return;
      const key = lineOf(wish.id), options = { icon: 'wish', target: pointAt(button) };
      if (game.state.help.rest) hannes.say('tip', key, options);
      else if (!hannes.tip('tip', key, options)) return;
      told();
    },

    /** After every physics step in the hall: did it see today's wish done? @param {Feats} feats */
    hall(feats) { if (open('hall') && wish.hall(feats)) come(); },
  });
}
