/* ---------------------------------------------------------------
   The grown-up menu ("Fyrir fullorðna"): hold the gear for 1 second.
   A short tap only shows "Haltu inni", so the player doesn't open it by
   accident. Inside: version and graphics info, backup export/import,
   the error log (copy / clear) and how to install on the iPad.
   --------------------------------------------------------------- */
import { T } from '../text/is.js';
import { backupText, readBackup } from '../core/save.js';

const HOLD_MS = 1000;

/** Shorthand: the element with this id. */
const $ = id => document.getElementById(id);

/**
 * Wire up the gear and the menu.
 * game: { state, persist(), replaceState(newState), info() → { backend, tier, fps } }
 */
export function setupMenu(game) {
  const gear = $('gear'), menu = $('menu');
  let holdTimer = 0;

  // hold-to-open: the ring around the gear fills during the hold (CSS animation on .holding)
  gear.addEventListener('pointerdown', e => {
    e.preventDefault();
    gear.classList.add('holding');
    holdTimer = setTimeout(() => { gear.classList.remove('holding'); open(); }, HOLD_MS);
  });
  /** Let go too early (or slid off the gear): stop the hold and remind them to hold. */
  const cancel = () => {
    if (!gear.classList.contains('holding')) return;
    gear.classList.remove('holding'); clearTimeout(holdTimer);
    toast(T.hold);
  };
  gear.addEventListener('pointerup', cancel);
  gear.addEventListener('pointerleave', cancel);
  $('menuClose').addEventListener('click', () => { menu.hidden = true; });

  /** Fill in the menu's live parts and show it. */
  function open() {
    const i = game.info();
    $('menuInfo').textContent = `${T.version} ${RA.version} · ${RA.build} · ${i.backend} · ${T.quality}: ${i.tier} · ${i.fps || '–'} fps`;
    showErrors();
    menu.hidden = false;
  }

  /** The error log in the menu. */
  function showErrors() {
    const list = RA.list();
    $('errorList').textContent = list.length ? RA.asText() : T.errorsNone;
  }
  $('errorsCopy').addEventListener('click', () => navigator.clipboard?.writeText(RA.asText()).catch(() => {}));
  $('errorsClear').addEventListener('click', () => { RA.clear(); showErrors(); });

  // backup: a small JSON file the grown-up keeps (on the iPad it goes to the Files app)
  $('backupExport').addEventListener('click', () => {
    try {
      game.state.lastBackup = new Date().toISOString();
      const blob = new Blob([backupText(game.state)], { type: 'application/json' });
      const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `robotami-${game.state.lastBackup.slice(0, 10)}.json` });
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      game.persist();
      toast(T.backupDone);
    } catch (e) { RA.report('RA-S05', '', e); }
  });
  $('backupImport').addEventListener('click', () => $('importFile').click());
  $('importFile').addEventListener('change', async e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const state = readBackup(await file.text());
    if (!state) { RA.report('RA-S04', file.name.slice(0, 60)); showErrors(); return; }
    game.replaceState(state);
    toast(T.backupLoaded);
  });
}

/** A short message that fades away by itself. */
export function toast(text) {
  const t = $('toast');
  t.textContent = text;
  t.classList.remove('show'); void t.offsetWidth; t.classList.add('show');
}
