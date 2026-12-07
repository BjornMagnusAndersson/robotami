// @ts-check
/* ---------------------------------------------------------------
   The first of the game's code the page runs: the loading toy
   (src/ui/toy.js), so Hannes's orb answers a finger from the start's
   first second – long before the game's big files (main.js, the 3D
   engine) have been read, which takes many seconds on an old iPad.
   The page runs this before main.js (src/index.html's scripts are run
   in order); what both use is shared, so nothing downloads twice.
   --------------------------------------------------------------- */
import { startToy } from './ui/toy.js';
import { apply as applySound } from './core/sound.js';
import { cleanSettings } from './core/settings.js';

/**
 * The save's settings, only read (main.js loads the save properly later, with its backup and the error log): a
 * missing or unreadable save gives the defaults.
 */
function savedSettings() {
  try { return cleanSettings(JSON.parse(localStorage.getItem(RA.home + '.v1') ?? 'null')?.settings); }
  catch (e) { return cleanSettings(null); }
}

// Safari: stop pinch-zooming the page itself (the 3D view handles pinch on its own). From the start's first second, not
// once the game has loaded: a pinch on the loading toy used to zoom the page, and then the game's block stopped the
// pinch back out, so the page stayed zoomed in.
document.addEventListener('gesturestart', e => e.preventDefault());

const settings = savedSettings();
applySound(settings);                                   // sound off in the grown-up menu: the toy is silent too
startToy({ calm: () => settings.reducedMotion || matchMedia('(prefers-reduced-motion: reduce)').matches });
