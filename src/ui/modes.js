// @ts-check
/* ---------------------------------------------------------------
   The workshop's shared controls, for every screen that changes his
   robot (painting, wiring, and the build screen to come):
   - One mode at a time: opening a mode (Mála, Víra, Smíða …) closes
     the one that was open, and leaving the workshop closes it. The
     page says which is open (body[data-mode]), so the stylesheet can
     let the other modes' buttons step aside meanwhile (ui/page.css).
   - The undo button (↶): takes back the last change on the workbench,
     whichever screen made it (src/workshop/bench.js keeps the list).
   Both tell the play diary (src/core/diary.js): how long a mode was
   open, and every undo.
   --------------------------------------------------------------- */
import { T } from '../text/is.js';
import { iconSvg } from './icons.js';
import { play } from '../core/sound.js';
import { diary } from '../core/diary.js';

/**
 * One mode at a time. Returns { opened(name, close), closed(name), close(), now }: a mode calls opened() as it opens
 * (with the function that closes it) and closed() once it has closed; close() closes whichever is open; now is the
 * name of the open mode (or null).
 */
export function createModes() {
  /** @type {{ name: string, close: () => void } | null} */
  let open = null;                                   // the open mode: { name, close }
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
    },
    /** Mode `name` has closed. @param {string} name */
    closed(name) {
      if (open?.name !== name) return;
      open = null;
      diary.closed(name);
      delete document.body.dataset.mode;
    },
    /** Close the open mode, if there is one (leaving the workshop, a gift arriving). */
    close() { open?.close(); },
    /** The name of the open mode, or null. */
    get now() { return open?.name ?? null; },
  });
}

/**
 * The undo button (↶) at the start of the workshop's button row (`row`): a tap takes back the last change on the
 * workbench (`bench`). It is dimmed while there is nothing to take back.
 * @param {{ bench: Bench, row: HTMLElement }} options
 */
export function createUndo({ bench, row }) {
  const button = Object.assign(document.createElement('button'), { id: 'undo', innerHTML: iconSvg('undo') });
  button.setAttribute('aria-label', T.undo);
  row.prepend(button);
  /** Dim the button when there is nothing to undo. */
  const refresh = () => { button.disabled = !bench.canUndo; };
  button.addEventListener('click', () => { if (bench.undo()) { play('blip'); diary.note('undo'); diary.note('undoStorm'); } });
  bench.onChange(refresh);
  refresh();
}
