// @ts-check
/* ---------------------------------------------------------------
   The lesson seesaw's buttons on the page (styles in seesaw.css; the
   seesaw itself: src/sim/seesaw.js, src/scenes/seesaw.js):
   - "Stoðir burt!", a big gold button at the bottom middle: the
     supports under the beam go and it is free to turn;
   - on every seat a tap area over its tile (a crate goes on) and one
     over its crates (the top crate comes off) – every action works by
     a tap, no dragging. They follow the beam on the screen; the
     lesson gate (src/learn/allow.js) puts the ones the step doesn't
     want to sleep: 'supports' for the big button, 'seats' for the taps
     (a lesson may open only some seats: seats(keys)).
   A seat is named by its side and number: 'l3', 'r2'.
   --------------------------------------------------------------- */
import { T } from '../text/is.js';
import { iconSvg } from './icons.js';
import { lull } from './asleep.js';

const MOST = 96, LEAST = 36;                 // a tap area's width, as wide as a seat is on the screen, between these (px) – its height is at least 72

/**
 * Make the seesaw's buttons inside `root` (the hall's button layer), hidden until shown. onSeat(side, seat, put) = a tap on
 * a seat's tile (put: a crate goes on) or on its crates (a crate comes off), onOut() = a tap on "Stoðir burt!".
 * Returns { show(seats), hide(), seats(keys), ready(on), place(spots), key(side, seat), remove() }.
 * @param {HTMLElement} root
 * @param {{ onSeat: (side: 'left' | 'right', seat: number, put: boolean) => void, onOut: () => void }} options
 */
export function createSeesawUI(root, { onSeat, onOut }) {
  const box = document.createElement('div');
  box.id = 'seesaw';
  box.hidden = true;
  box.innerHTML = `<button id="seesawOut" class="word" data-allow="supports">${iconSvg('supports')}<span>${T.drive.supports}</span></button><div class="ss-seats"></div>`;
  root.append(box);
  const out = /** @type {HTMLButtonElement} */ (box.querySelector('#seesawOut')), seatBox = /** @type {HTMLElement} */ (box.querySelector('.ss-seats'));
  out.addEventListener('click', onOut);
  /** @type {Map<string, { put: HTMLButtonElement, take: HTMLButtonElement }>} */
  const buttons = new Map();

  /** The key of a seat: 'l3' (left, seat 3) or 'r2'. @param {'left' | 'right'} side @param {number} seat */
  const key = (side, seat) => `${side === 'left' ? 'l' : 'r'}${seat}`;

  return {
    key,

    /** Show the buttons for a beam with `seats` seats on each side (new ones each time: the beam may be longer). @param {number} seats */
    show(seats) {
      seatBox.replaceChildren();
      buttons.clear();
      for (const side of /** @type {const} */ (['left', 'right'])) for (let seat = 1; seat <= seats; seat++) {
        const k = key(side, seat);
        const put = document.createElement('button'), take = document.createElement('button');
        put.className = 'ss-put';
        take.className = 'ss-take';
        put.dataset.seat = take.dataset.seat = k;
        put.dataset.allow = take.dataset.allow = 'seats';
        put.setAttribute('aria-label', T.drive.seatAdd);
        take.setAttribute('aria-label', T.drive.seatTake);
        put.hidden = take.hidden = true;
        put.addEventListener('click', () => onSeat(side, seat, true));
        take.addEventListener('click', () => onSeat(side, seat, false));
        seatBox.append(put, take);
        buttons.set(k, { put, take });
      }
      lull(box);
      box.hidden = false;
    },

    /** Take the buttons away (the lesson seesaw isn't out). */
    hide() { box.hidden = true; },

    /** The seats a lesson opens for taps ('r2' …): the others have no tap area. @param {string[]} keys */
    seats(keys) {
      for (const [k, b] of buttons) b.put.classList.toggle('closed', !keys.includes(k)), b.take.classList.toggle('closed', !keys.includes(k));
    },

    /** The beam can take crates now (the supports hold it): the taps and the big button wake; while it is free they rest. @param {boolean} on */
    ready(on) {
      box.classList.toggle('busy', !on);
    },

    /**
     * Put every tap area where its seat is on the screen: spots[k] = { on – the seat is in view, x, y – the tile's middle,
     * w – how wide a seat is on screen, crates: { on – it has crates, h – how tall they look } }. The tile's area lies a little
     * above and below the tile's middle, the crates' area stands right over it (they never overlap).
     * @param {Record<string, SeatSpot>} spots
     */
    place(spots) {
      for (const [k, b] of buttons) {
        const s = spots[k];
        b.put.hidden = !s.on;
        b.take.hidden = !s.crates.on;
        if (!s.on) continue;
        const w = Math.round(Math.min(MOST, Math.max(LEAST, s.w)));
        b.put.style.setProperty('--w', `${w}px`);
        b.put.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px)`;
        if (!s.crates.on) continue;
        b.take.style.setProperty('--w', `${w}px`);
        b.take.style.setProperty('--h', `${Math.round(Math.max(72, s.crates.h))}px`);
        b.take.style.transform = b.put.style.transform;
      }
    },

    /** Take it all off the page. */
    remove() { box.remove(); },
  };
}
