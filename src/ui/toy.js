// @ts-check
/* ---------------------------------------------------------------
   The loading toy: something to poke while the game starts (the first
   start on an old iPad takes over a minute).

   Hannes's orb floats in the middle of the dark screen (its drawing is
   in src/index.html, so it is there from the page's first moment, and
   it floats by itself: src/ui/toy.css). This file makes it answer a
   finger:
   - poke him: he squeezes his eyes shut, hops and spins, sparks fly
     and he plays the next note of a little tune; every fifth poke is a
     big spin with bells
   - drag him: he follows the finger, wide-eyed, and springs home when
     let go
   - tap anywhere else: sparks there and a note – lower on the left,
     higher on the right (a hidden piano)
   Nothing to read and nothing to get wrong. src/early.js starts it,
   before the game's big files are read. When the game is ready (or
   gave up on 3D), main.js calls endToy(): he flies up to his corner
   (where Hannes lives in the game) and the toy is taken away with
   everything it listens to.

   Cheap on purpose: it runs while the game makes its graphics. No
   frame loop – a finger starts a few short animations of whole boxes,
   which the browser plays by itself.
   --------------------------------------------------------------- */
import { play, unlock, NOTES } from '../core/sound.js';

/** The tune his pokes play, one note per poke, round and round (our own: up the five-note scale and down again). */
const TUNE = ['C5', 'D5', 'E5', 'G5', 'A5', 'C6', 'A5', 'G5', 'E5', 'D5'];
/** The hidden piano across the screen, from the left edge to the right (a five-note scale: any notes sound well together). */
const PIANO = ['C4', 'D4', 'E4', 'G4', 'A4', 'C5', 'D5', 'E5', 'G5', 'A5', 'C6'];
const BIG = 5;                // every fifth poke is a big one
const DRAG = 12;              // px a finger moves on him before it drags him (less is a poke)
const MOODS_MS = { squeeze: 260, happy: 1400 };   // how long a poke's faces last
const CORNER = [112, 84];     // px: where Hannes's orb sits in the game (src/ui/hannes.css), where he flies off to

/** @typedef {'calm' | 'happy' | 'wide' | 'squeeze'} Mood */

/** Ends the toy that is running (nothing before startToy). */
let ending = () => {};

/**
 * The game is ready (or gave up on 3D): Hannes's orb flies up to his corner and fades, and the toy is taken off the
 * page with its listeners and sparks. Safe to call twice, or when the toy never started.
 */
export const endToy = () => ending();

/**
 * Make the orb on the page (#toy) answer fingers. calm(): true while motion should be calm (the game's one test,
 * main.js) – then he doesn't hop, spin or fly, and sparks glow where they are. endToy() ends it.
 * @param {{ calm: () => boolean }} options
 */
export function startToy({ calm }) {
  const root = /** @type {HTMLElement} */ (document.getElementById('toy'));
  const home = /** @type {HTMLElement} */ (root.querySelector('.toy-home'));
  const ball = root.querySelector('svg.toy-ball');
  let pokes = 0, moodTimer = 0;
  /** @type {{ id: number, x: number, y: number, moved: boolean } | null} */
  let finger = null;              // the finger on him (one at a time)
  root.classList.toggle('calm', calm());

  /**
   * Show a face; after `ms` (if given) the next one in `then` follows (a poke: squeezed, then happy, then calm).
   * @param {Mood} mood
   * @param {Mood[]} then
   */
  const face = (mood, ...then) => {
    clearTimeout(moodTimer);
    root.dataset.mood = mood;
    const ms = MOODS_MS[mood];
    if (ms && then.length) moodTimer = window.setTimeout(() => face(then[0], ...then.slice(1)), ms);
  };

  /**
   * A burst of n sparks from (x, y) on the screen, flying `reach` px out (calm: they glow and fade where they are).
   * Each one is taken away when its flight is over.
   */
  const sparks = (x, y, n, reach) => {
    const turn = pokes * 0.7;                           // each burst a little turned from the last
    for (let i = 0; i < n; i++) {
      const spark = document.createElement('i'), a = turn + (i / n) * Math.PI * 2, far = calm() ? 0 : reach * (i % 2 ? 1 : 0.7);
      spark.className = i % 3 ? 'toy-spark' : 'toy-spark cyan';
      spark.style.left = `${x}px`; spark.style.top = `${y}px`;
      root.append(spark);
      spark.animate([
        { transform: 'scale(1.3)', opacity: 1 },
        { transform: `translate(${Math.cos(a) * far}px, ${Math.sin(a) * far}px) scale(.3)`, opacity: 0 },
      ], { duration: 850, easing: 'cubic-bezier(.2, .7, .4, 1)' }).finished.then(() => spark.remove(), () => spark.remove());
    }
  };

  /** Sound starts inside a touch (iPad Safari), then plays a sound; the first touch's note comes as the finger lifts. */
  const sound = (name, gain, pitch) => { unlock(); play(name, gain, pitch); };

  /** He is poked: squeezed eyes, a hop and a spin (every fifth a big one), sparks and the tune's next note. */
  const poke = () => {
    pokes++;
    const big = pokes % BIG === 0, spin = pokes % 2 ? 1 : -1, b = home.getBoundingClientRect();
    face('squeeze', 'happy', 'calm');
    root.dataset.pokes = String(pokes);
    if (!calm()) {
      const turns = big ? 720 : 360, high = big ? -38 : -22;
      ball.animate([
        { transform: 'none' },
        { transform: 'scale(1.18, .82)', offset: 0.14 },
        { transform: `translateY(${high}%) rotate(${spin * turns / 2}deg) scale(1.06)`, offset: 0.5 },
        { transform: `rotate(${spin * turns}deg) scale(.94, 1.06)`, offset: 0.86 },
        { transform: `rotate(${spin * turns}deg)` },
      ], { duration: big ? 1000 : 700, easing: 'ease-out' });
    }
    sparks(b.left + b.width / 2, b.top + b.height / 2, big ? 14 : 8, b.width * (big ? 0.95 : 0.7));
    if (big) sound('sparkle', 0.8);
    else sound('note', 0.8, NOTES[TUNE[(pokes - 1) % TUNE.length]]);
  };

  /** A finger goes down on him: a poke at once (dragging comes once it moves). */
  const onDown = (/** @type {PointerEvent} */ e) => {
    e.stopPropagation();
    if (finger) return;
    finger = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
    home.setPointerCapture(e.pointerId);
    home.getAnimations().forEach(a => a.cancel());     // (caught while springing home)
    poke();
  };

  /** The finger moves: past DRAG px he is dragged along, wide-eyed. */
  const onMove = (/** @type {PointerEvent} */ e) => {
    if (e.pointerId !== finger?.id) return;
    const dx = e.clientX - finger.x, dy = e.clientY - finger.y;
    if (!finger.moved && Math.hypot(dx, dy) < DRAG) return;
    if (!finger.moved) { finger.moved = true; face('wide'); sound('blip', 0.7); }
    home.style.transform = `translate(${dx}px, ${dy}px)`;
  };

  /** The finger lifts: dragged, he springs home with a wobble and a pop. */
  const onUp = (/** @type {PointerEvent} */ e) => {
    if (e.pointerId !== finger?.id) return;
    const moved = finger.moved;
    finger = null;
    if (!moved) return;
    const from = home.style.transform;
    home.style.transform = '';
    face('happy', 'calm');
    sound('pop', 0.7);
    if (calm()) return;
    home.animate([
      { transform: from },
      { transform: 'translate(0, 0) scale(.9, 1.1)', offset: 0.55 },
      { transform: 'scale(1.06, .94)', offset: 0.78 },
      { transform: 'none' },
    ], { duration: 600, easing: 'ease-out' });
  };

  /** A tap on the empty screen: sparks under the finger and a note from the hidden piano. */
  const onTap = (/** @type {PointerEvent} */ e) => {
    sparks(e.clientX, e.clientY, 6, 60);
    const key = PIANO[Math.min(PIANO.length - 1, Math.floor((e.clientX / innerWidth) * PIANO.length))];
    sound('note', 0.6, NOTES[key]);
  };

  home.addEventListener('pointerdown', onDown);
  home.addEventListener('pointermove', onMove);
  home.addEventListener('pointerup', onUp);
  home.addEventListener('pointercancel', onUp);
  root.addEventListener('pointerdown', onTap);

  /** He flies up to Hannes's corner and fades; then the toy (its listeners and sparks with it) leaves the page. */
  ending = () => {
    if (!root.isConnected) return;
    clearTimeout(moodTimer);
    root.style.pointerEvents = 'none';
    face('happy');
    const b = home.getBoundingClientRect(), x = CORNER[0] - (b.left + b.width / 2), y = CORNER[1] - (b.top + b.height / 2);
    const away = calm()
      ? [{ opacity: 1 }, { opacity: 0 }]
      : [{ transform: home.style.transform || 'none', opacity: 1 }, { transform: `translate(${x}px, ${y}px) scale(.5)`, opacity: 0 }];
    home.animate(away, { duration: 700, easing: 'cubic-bezier(.5, 0, .7, .4)', fill: 'forwards' })
      .finished.then(() => root.remove(), () => root.remove());
  };
}
