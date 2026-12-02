/* ---------------------------------------------------------------
   The workshop's shared controls, for every screen that changes his
   robot (painting, wiring, and the build screen to come):
   - One mode at a time: opening a mode (Mála, Víra, Smíða …) closes
     the one that was open, and leaving the workshop closes it. The
     page says which is open (body[data-mode]), so the stylesheet can
     let the other modes' buttons step aside meanwhile (ui/page.css).
   - The undo button (↶): takes back the last change on the workbench,
     whichever screen made it (src/workshop/bench.js keeps the list).
   --------------------------------------------------------------- */
import { T } from '../text/is.js';
import { iconSvg } from './icons.js';
import { play } from '../core/sound.js';

/**
 * One mode at a time. Returns { opened(name, close), closed(name), close(), now }: a mode calls opened() as it opens
 * (with the function that closes it) and closed() once it has closed; close() closes whichever is open; now is the
 * name of the open mode (or null).
 */
export function createModes() {
  let open = null;                                   // the open mode: { name, close }
  return {
    /** Mode `name` opens; close() is how to close it. The mode that was open closes first. */
    opened(name, close) {
      if (open && open.name !== name) open.close();
      open = { name, close };
      document.body.dataset.mode = name;
    },
    /** Mode `name` has closed. */
    closed(name) {
      if (open?.name !== name) return;
      open = null;
      delete document.body.dataset.mode;
    },
    /** Close the open mode, if there is one (leaving the workshop, a gift arriving). */
    close() { open?.close(); },
    /** The name of the open mode, or null. */
    get now() { return open?.name ?? null; },
  };
}

/**
 * The undo button (↶) at the start of the workshop's button row (`row`): a tap takes back the last change on the
 * workbench (`bench`). It is dimmed while there is nothing to take back.
 */
export function createUndo({ bench, row }) {
  const button = Object.assign(document.createElement('button'), { id: 'undo', innerHTML: iconSvg('undo') });
  button.setAttribute('aria-label', T.undo);
  row.prepend(button);
  /** Dim the button when there is nothing to undo. */
  const refresh = () => { button.disabled = !bench.canUndo; };
  button.addEventListener('click', () => { if (bench.undo()) play('blip'); });
  bench.onChange(refresh);
  refresh();
}
