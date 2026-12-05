/* ---------------------------------------------------------------
   The grown-up menu ("Fyrir fullorðna"): hold the gear for 1 second.
   A short tap only shows "Haltu inni", so the player doesn't open it by
   accident, and a small sum comes first (the grown-up gate, ui/gate.js).
   Inside: version and graphics info, sound, volume, music and its
   loudness, vibration, the reading font, Hannes's help, the switch
   of the daily report to the owner (src/core/report-home.js), backup
   export/import, the error log (copy / clear), Námsferill (the
   learning report, src/ui/report.js: it opens over the menu, and
   back), Leyfi (the licences of what others made, src/ui/licences.js:
   the same way) and how to install on the iPad.
   --------------------------------------------------------------- */
import { T } from '../text/is.js';
import { backupText, readBackup } from '../core/save.js';
import { diary, diaryPart } from '../core/diary.js';
import { reportHome } from '../core/report-home.js';
import { play, unlock } from '../core/sound.js';
import { playFanfare } from '../core/music.js';
import { applySettings, canVibrate, feel } from '../core/feel.js';
import { applyFont } from '../core/fonts.js';
import { createGate } from './gate.js';
import { createReport } from './report.js';
import { createLicences } from './licences.js';

const HOLD_MS = 1000;

/** Shorthand: the element with this id. */
const $ = id => document.getElementById(id);

/** Hand the grown-up a file to keep: `text` as a JSON file called `name` (on the iPad it goes to the Files app). */
function download(text, name) {
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([text], { type: 'application/json' })), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/**
 * Wire up the gear and the menu.
 * game: { state, persist(), replaceState(newState), info() → { backend, tier, ceiling, fps } }
 */
export function setupMenu(game) {
  const gear = $('gear'), menu = $('menu');
  const gate = createGate();
  let holdTimer = 0;

  // hold-to-open: the ring around the gear fills during the hold (CSS animation on .holding)
  gear.addEventListener('pointerdown', e => {
    e.preventDefault();
    gear.classList.add('holding');
    holdTimer = setTimeout(() => { gear.classList.remove('holding'); gate.ask(open); }, HOLD_MS);
  });
  /** Let go too early (or slid off the gear): stop the hold and remind them to hold. */
  const cancel = () => {
    if (!gear.classList.contains('holding')) return;
    gear.classList.remove('holding'); clearTimeout(holdTimer);
    toast(T.hold);
  };
  gear.addEventListener('pointerup', cancel);
  gear.addEventListener('pointerleave', cancel);
  // two ways to close it: the X in the top corner (stays in sight while the menu scrolls) and "Loka" at the bottom
  $('menuX').setAttribute('aria-label', T.menuClose);
  for (const id of ['menuX', 'menuClose']) $(id).addEventListener('click', () => { menu.hidden = true; });

  const showSettings = setupSettings(game);
  const report = createReport({ toast, download, onClose: () => { menu.hidden = false; } });
  $('reportOpen').addEventListener('click', () => { menu.hidden = true; report.open(); });
  const licences = createLicences({ onClose: () => { menu.hidden = false; } });
  $('licencesOpen').addEventListener('click', () => { menu.hidden = true; licences.open(); });

  /** Fill in the menu's live parts and show it. */
  function open() {
    const i = game.info();
    const floats = i.floats === null || i.floats === undefined ? '' : ` (${T.floats} ${i.floats ? '✓' : '✗'})`;
    const device = [i.small && T.smallIPad, i.old && T.oldSafari].filter(Boolean).join(', ');
    $('menuInfo').textContent = `${T.version} ${RA.version}${RA.home === 'robotami' ? '' : ' ' + RA.home.replace('robotami-preview', T.preview).replace('-', ' ')} · ${RA.build} · ${i.backend}${floats} · ` +
      `${T.quality}: ${i.tier} (${T.qualityTop} ${i.ceiling}) · ${i.fps || '–'} fps · CPU ${i.cpu?.toFixed(1) ?? '–'} ms · ${i.calls ?? '–'} ${T.draws}` +
      ` · ${T.screen} ${i.screen ?? '–'}${device ? ' (' + device + ')' : ''} · ${T.startTime} ${i.startSeconds ?? '–'} s · ${T.lostTimes} ${i.lost ?? 0}×`;
    showSettings();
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

  // backup: a small JSON file the grown-up keeps – the save, and Námsferill as a part of its own
  $('backupExport').addEventListener('click', () => {
    try {
      game.state.lastBackup = new Date().toISOString();
      const part = RA.guard('RA-S08', 'export', () => diaryPart(diary.book(), diary.old(), RA.version), null);   // without it, the save alone
      download(backupText(game.state, part), `robotami-${game.state.lastBackup.slice(0, 10)}.json`);
      game.persist();
      toast(T.backupDone);
    } catch (e) { RA.report('RA-S05', '', e); }
  });
  $('backupImport').addEventListener('click', () => $('importFile').click());
  $('importFile').addEventListener('change', async e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const backup = readBackup(await file.text());
    if (!backup) { RA.report('RA-S04', file.name.slice(0, 60)); showErrors(); return; }
    if (backup.diary && !diary.restore(backup.diary)) RA.report('RA-S08', file.name.slice(0, 60));   // the save loads all the same
    game.replaceState(backup.state);
    toast(T.backupLoaded);
  });
}

/**
 * What each setting button group stores (read: from the button's data-v text) and the sample the grown-up hears or
 * sees after changing it. A setting kept outside state.settings says where: get(state) and set(state, value).
 */
const SETTINGS = {
  sound: { read: v => v === '1', sample: () => play('chime') },
  volume: { read: Number, sample: () => play('beep') },
  music: { read: v => v === '1', sample: () => playFanfare('gift') },
  musicVolume: { read: Number, sample: () => playFanfare('gift') },
  vibration: { read: Number, sample: () => feel('clunk') },
  font: { read: v => v, sample: () => play('blip') },
  // Hannes's help (src/core/help.js): 'little' sends him to rest now (and he starts every game resting)
  help: { read: v => v, sample: () => play('blip'), get: s => s.help.level, set: (s, v) => { s.help.level = v; s.help.rest = v === 'little'; } },
  // the daily report to the owner (src/core/report-home.js): on sends today's at once (if not sent yet), off stops a send on its way
  reportHome: { read: v => v === '1', sample: () => { play('blip'); reportHome.changed(); }, get: s => s.reportHome.on, set: (s, v) => { s.reportHome.on = v; } },
};

/**
 * Wire up the settings buttons (each group: .seg[data-setting], one button per value in data-v).
 * A tap stores the value, applies it, plays a sample and saves. Returns show(), which marks the current choices.
 */
function setupSettings(game) {
  const groups = document.querySelectorAll('.seg[data-setting]');

  /**
   * Mark the chosen button in every group (the same value, or for numbers the nearest), light the volume bars below
   * it, dim the volumes when muted (the music's also when the music is off), and say when the report last went home.
   */
  function show() {
    const s = game.state.settings;
    for (const g of groups) {
      const { read, get } = SETTINGS[g.dataset.setting], value = get ? get(game.state) : s[g.dataset.setting], buttons = [...g.children];
      const chosen = buttons.find(b => read(b.dataset.v) === value)
        ?? buttons.reduce((a, b) => (Math.abs(b.dataset.v - value) < Math.abs(a.dataset.v - value) ? b : a));
      for (const b of buttons) {
        b.setAttribute('aria-pressed', b === chosen);
        b.classList.toggle('lit', +b.dataset.v <= +chosen.dataset.v);
      }
    }
    $('vibrationNote').hidden = canVibrate();
    document.querySelector('.seg[data-setting="volume"]').classList.toggle('off', !s.sound);
    document.querySelector('.seg[data-setting="musicVolume"]').classList.toggle('off', !s.sound || !s.music);
    const sent = game.state.reportHome.sent;
    $('homeSent').hidden = !sent;
    if (sent) $('homeSent').textContent = T.homeSent.replace('{day}', `${+sent.slice(8)}. ${T.diary.months[+sent.slice(5, 7) - 1]}`);
  }

  for (const g of groups) {
    const setting = SETTINGS[g.dataset.setting];
    g.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (setting.set) setting.set(game.state, setting.read(b.dataset.v)); else game.state.settings[g.dataset.setting] = setting.read(b.dataset.v);
      applySettings(game.state.settings);
      applyFont(game.state.settings.font);
      unlock().then(setting.sample);    // a tap: the moment iPad Safari allows sound to start
      game.persist();
      show();
    });
  }
  return show;
}

/** A short message that fades away by itself. */
export function toast(text) {
  const t = $('toast');
  t.textContent = text;
  t.classList.remove('show'); void t.offsetWidth; t.classList.add('show');
}
