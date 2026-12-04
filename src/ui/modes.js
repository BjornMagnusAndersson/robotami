// @ts-check
/* ---------------------------------------------------------------
   The workshop's shared controls, for every screen that changes his
   robot (painting, wiring, and the build screen to come):
   - One mode at a time: opening a mode (Mála, Víra, Smíða …) closes
     the one that was open, and leaving the workshop closes it. The
     page says which is open (body[data-mode]), so the stylesheet can
     let the other modes' buttons step aside meanwhile (ui/page.css).
   - The undo button (↶): takes back the last change made in the room
     he is in (Mála, Víra, Smíða); leaving a room locks its changes in,
     so undo never takes back his paint while he builds. It is dimmed
     while the room has nothing to take back. (src/workshop/bench.js
     keeps the list.)
   Both tell the play diary (src/core/diary.js): how long a mode was
   open, and every undo.
   --------------------------------------------------------------- */
import { T } from '../text/is.js';
import { iconSvg } from './icons.js';
import { play } from '../core/sound.js';
import { diary } from '../core/diary.js';

/**
 * One mode at a time. Returns { opened(name, close), closed(name), close(), now, onSwitch(fn) }: a mode calls opened()
 * as it opens (with the function that closes it) and closed() once it has closed; close() closes whichever is open;
 * now is the name of the open mode (or null); onSwitch(fn) calls fn() every time a mode opens or closes.
 */
export function createModes() {
  /** @type {{ name: string, close: () => void } | null} */
  let open = null;                                   // the open mode: { name, close }
  /** @type {(() => void)[]} */
  const switched = [];                               // who wants to hear when a mode opens or closes (onSwitch)
  return /** @satisfies {Sealed} */ ({
    /**
     * Mode `name` opens; close() is how to close it. The mode that was open closes first.
     * @param {string} name
     * @param {() => void} close
     */
    opened(name, close) {
      if (open && open.name !== name) open.close();
      open = { name, close };
      diary.opened(name);
      document.body.dataset.mode = name;
      for (const fn of switched) fn();
    },
    /** Mode `name` has closed. @param {string} name */
    closed(name) {
      if (open?.name !== name) return;
      open = null;
      diary.closed(name);
      delete document.body.dataset.mode;
      for (const fn of switched) fn();
    },
    /** Close the open mode, if there is one (leaving the workshop, a gift arriving). */
    close() { open?.close(); },
    /** The name of the open mode, or null. */
    get now() { return open?.name ?? null; },
    /** Call fn() every time a mode opens or closes. @param {() => void} fn */
    onSwitch(fn) { switched.push(fn); },
  });
}

/**
 * The undo button (↶) at the start of the workshop's button row (`row`): a tap takes back the last change on the
 * workbench (`bench`) made in the room he is in – when a room opens or closes (`modes`), the changes made so far are
 * locked in. It is dimmed while there is nothing to take back.
 * @param {{ bench: Bench, row: HTMLElement, modes: Modes }} options
 */
export function createUndo({ bench, row, modes }) {
  const button = Object.assign(document.createElement('button'), { id: 'undo', innerHTML: iconSvg('undo') });
  button.dataset.allow = 'undo';                     // (a lesson's step may put it to sleep: src/ui/asleep.js)
  button.setAttribute('aria-label', T.undo);
  row.prepend(button);
  /** Dim the button when there is nothing to undo. */
  const refresh = () => { button.disabled = !bench.canUndo; };
  button.addEventListener('click', () => { if (bench.undo()) { play('blip'); diary.note('undo'); diary.note('undoStorm'); } });
  bench.onChange(refresh);
  modes.onSwitch(() => { bench.lock(); refresh(); });
  refresh();
}
