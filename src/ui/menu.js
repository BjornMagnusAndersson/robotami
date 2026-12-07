/* ---------------------------------------------------------------
   The grown-up menu ("Fyrir fullorðna"): hold the gear for 1 second.
   A short tap only shows "Haltu inni", so the player doesn't open it by
   accident, and a small sum comes first (the grown-up gate, ui/gate.js).
   Behind the gate it is a grown-up settings screen, not a child's one:
   normal-size text, compact controls, and tabs along the top. It always
   opens on the first tab and keeps the tab you choose while it stays open.
   - Námsferill: what he has been learning (src/ui/report.js, drawn here)
   - Stillingar: sound and music (switches, sliders), vibration, the
     reading font, Hannes's help
   - Afrit: backup export/import, and the daily report to the owner
     (src/core/report-home.js): its switch, its pasted address (kept in
     this iPad's save only, D-171) and a test post
   - Tæki: version and graphics info, the error log (copy / clear)
   - Um: how to install on the iPad, the about page, Leyfi (the licences
     of what others made, src/ui/licences.js)
   --------------------------------------------------------------- */
import { T } from '../text/is.js';
import { backupText, readBackup } from '../core/save.js';
import { diary, diaryPart } from '../core/diary.js';
import { reportHome } from '../core/report-home.js';
import { parseAddress, shownAddress } from '../core/report-address.js';
import { play, unlock } from '../core/sound.js';
import { playFanfare } from '../core/music.js';
import { applySettings, canVibrate, feel } from '../core/feel.js';
import { applyFont } from '../core/fonts.js';
import { createGate } from './gate.js';
import { createReport } from './report.js';
import { createLicences } from './licences.js';

const HOLD_MS = 1000;
const TABS = ['report', 'settings', 'backup', 'device', 'about'];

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
  $('menuX').setAttribute('aria-label', T.menuClose);
  $('menuX').addEventListener('click', () => { menu.hidden = true; });

  const settings = setupSettings(game);
  const home = setupHome(game, settings);
  const report = createReport({ panel: $('report'), toast, download });
  const licences = createLicences({ panel: $('licences') });
  const body = menu.querySelector('.mn-body');

  /** Show one tab (and mark it): its pane only, back at its top; the pages that fill themselves when shown do so now. @param {string} tab */
  function showTab(tab) {
    for (const b of menu.querySelectorAll('[data-tab]')) b.setAttribute('aria-selected', String(b.dataset.tab === tab));
    for (const p of menu.querySelectorAll('[data-pane]')) /** @type {HTMLElement} */ (p).hidden = p.dataset.pane !== tab;
    body.scrollTop = 0;
    if (tab === 'about') licences.open();
  }
  menu.querySelector('.mn-tabs').addEventListener('click', e => {
    const b = /** @type {HTMLElement} */ (e.target).closest('[data-tab]');
    if (b) showTab(b.dataset.tab);
  });

  /** Fill in the menu's live parts and show it, on its first tab. */
  function open() {
    showInfo();
    settings();
    home();
    showErrors();
    report.open();
    showTab(TABS[0]);
    menu.hidden = false;
  }

  /** The device rows (Tæki): what this copy of the game is and how this iPad runs it, one line each. */
  function showInfo() {
    const i = game.info();
    const floats = i.floats === null || i.floats === undefined ? '' : ` (${T.floats} ${i.floats ? '✓' : '✗'})`;
    const device = [i.small && T.smallIPad, i.old && T.oldSafari].filter(Boolean).join(', ');
    const copy = RA.home === 'robotami' ? '' : ' ' + RA.home.replace('robotami-preview', T.preview).replace('-', ' ');
    const rows = [
      [T.version, `${RA.version}${copy} · ${RA.build}`],
      [T.graphics, `${i.backend}${floats}`],
      [T.quality, `${i.tier} (${T.qualityTop} ${i.ceiling})`],
      [T.speed, `${i.fps || '–'} fps · CPU ${i.cpu?.toFixed(1) ?? '–'} ms · ${i.calls ?? '–'} ${T.draws}`],
      [T.screen, `${i.screen ?? '–'}${device ? ' (' + device + ')' : ''}`],
      [T.startTime, `${i.startSeconds ?? '–'} s`],
      [T.lostTimes, `${i.lost ?? 0}×`],
    ];
    $('menuInfo').replaceChildren(...rows.map(([name, value]) => {
      const row = document.createElement('div');
      row.append(Object.assign(document.createElement('dt'), { textContent: name }), Object.assign(document.createElement('dd'), { textContent: value }));
      return row;
    }));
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
    backup.state.reportHome.address = game.state.reportHome.address;      // a backup never holds the report's address: this iPad keeps its own
    game.replaceState(backup.state);
    toast(T.backupLoaded);
  });
}

/**
 * What each setting stores and the sample the grown-up hears or sees after changing it. read: turns a segment button's
 * data-v text into the value (the switches and sliders give their value themselves). A setting kept outside
 * state.settings says where: get(state) and set(state, value).
 */
const SETTINGS = {
  sound: { sample: () => play('chime') },
  volume: { sample: () => play('beep') },
  music: { sample: () => playFanfare('gift') },
  musicVolume: { sample: () => playFanfare('gift') },
  vibration: { read: Number, sample: () => feel('clunk') },
  font: { read: v => v, sample: () => play('blip') },
  // Hannes's help (src/core/help.js): 'little' sends him to rest now (and he starts every game resting)
  help: { read: v => v, sample: () => play('blip'), get: s => s.help.level, set: (s, v) => { s.help.level = v; s.help.rest = v === 'little'; } },
  // the daily report to the owner (src/core/report-home.js): on sends today's at once (if not sent yet), off stops a send on its way
  reportHome: { sample: () => { play('blip'); reportHome.changed(); }, get: s => s.reportHome.on, set: (s, v) => { s.reportHome.on = v; } },
};

/**
 * Wire up the settings controls (every element with data-setting: a switch, a slider, or a segmented group with one
 * button per value in data-v). A switch or a segment tap stores the value, applies it, plays a sample and saves; a
 * slider stores as it moves and plays its sample when let go. Returns show(), which sets every control to what the
 * save says and dims the volumes that don't count now (sound off, music off).
 * @param {{ state: GameState, persist: () => void }} game
 */
function setupSettings(game) {
  const controls = [...document.querySelectorAll('#menu [data-setting]')];

  /** The stored value of a setting. @param {string} key */
  const valueOf = key => (SETTINGS[key].get ? SETTINGS[key].get(game.state) : game.state.settings[key]);

  /** Store a value (apply it too: volume, vibration and font take effect at once). @param {string} key @param {any} value */
  function store(key, value) {
    if (SETTINGS[key].set) SETTINGS[key].set(game.state, value); else game.state.settings[key] = value;
    applySettings(game.state.settings);
    applyFont(game.state.settings.font);
  }

  /** Save, play the setting's sample (a tap: the moment iPad Safari allows sound to start) and redraw the controls. @param {string} key */
  function done(key) {
    unlock().then(SETTINGS[key].sample);
    game.persist();
    show();
  }

  /** Put a slider at its value: its percent beside it, its track filled (the page's styles take --fill) up to it. @param {HTMLInputElement} c */
  function place(c) {
    c.nextElementSibling.textContent = `${Math.round(+c.value * 100)} %`;
    c.style.setProperty('--fill', `${((+c.value - +c.min) / (+c.max - +c.min)) * 100}%`);
  }

  /** Put every control right: switch on/off, slider place and its percent, the chosen segment, and the dimmed rows. */
  function show() {
    const s = game.state.settings;
    for (const c of controls) {
      const key = c.dataset.setting, value = valueOf(key);
      if (c.getAttribute('role') === 'switch') {
        c.setAttribute('aria-checked', String(value));
        if (key === 'reportHome') c.disabled = !parseAddress(game.state.reportHome.address);       // the report's switch sleeps until an address is saved
      } else if (c instanceof HTMLInputElement) {
        c.value = String(value);
        place(c);
      } else {
        const buttons = [...c.children], read = SETTINGS[key].read;
        const chosen = buttons.find(b => read(b.dataset.v) === value) ?? buttons.reduce((a, b) => (Math.abs(b.dataset.v - value) < Math.abs(a.dataset.v - value) ? b : a));
        for (const b of buttons) b.setAttribute('aria-pressed', String(b === chosen));
      }
    }
    $('vibrationNote').hidden = canVibrate();
    document.querySelector('[data-setting="volume"]').closest('.mn-row').classList.toggle('off', !s.sound);
    document.querySelector('[data-setting="musicVolume"]').closest('.mn-row').classList.toggle('off', !s.sound || !s.music);
  }

  for (const c of controls) {
    const key = c.dataset.setting;
    if (c.getAttribute('role') === 'switch') c.addEventListener('click', () => { store(key, c.getAttribute('aria-checked') !== 'true'); done(key); });
    else if (c instanceof HTMLInputElement) {
      c.addEventListener('input', () => { store(key, Number(c.value)); place(c); });
      c.addEventListener('change', () => done(key));
    } else {
      c.addEventListener('click', e => {
        const b = /** @type {HTMLElement} */ (e.target).closest('button');
        if (!b) return;
        store(key, SETTINGS[key].read(b.dataset.v));
        done(key);
      });
    }
  }
  return show;
}

/**
 * Wire up the daily report's address (Afrit tab): the grown-up pastes the line "address#secret" and saves it, can test
 * it with a small post, or remove it; the switch only works once an address is saved (D-171: the settings' show()
 * puts it to sleep). Returns show(), which draws the field or the saved address and the last-sent line.
 * @param {{ state: GameState, persist: () => void }} game
 * @param {() => void} redrawSettings the settings' show(): called when this changes the switch
 */
function setupHome(game, redrawSettings) {
  const status = $('homeStatus');

  /** Say something under the field (nothing: hide the line). @param {string} text */
  function say(text) {
    status.textContent = text;
    status.hidden = !text;
  }

  /** Draw the Afrit tab's report part: the paste field or the saved address, and the last send. */
  function show() {
    const home = game.state.reportHome, has = !!parseAddress(home.address);
    $('homeNew').hidden = has;
    $('homeSet').hidden = !has;
    $('homeShown').textContent = shownAddress(home.address);
    $('homeSent').hidden = !home.sent;
    if (home.sent) $('homeSent').textContent = T.homeSent.replace('{day}', `${+home.sent.slice(8)}. ${T.diary.months[+home.sent.slice(5, 7) - 1]}`);
    say('');
  }

  /** Keep the pasted line if it reads as address#secret, else say it doesn't. */
  function save() {
    const field = /** @type {HTMLInputElement} */ ($('homeAddress')), line = field.value.trim();
    if (!parseAddress(line)) { say(T.homeBad); return; }
    game.state.reportHome.address = line;
    field.value = '';
    game.persist();
    show();
    redrawSettings();
    say(T.homeSaved);
    if (game.state.reportHome.on) reportHome.changed();
  }
  $('homeSave').addEventListener('click', save);
  $('homeAddress').addEventListener('keydown', e => { if (e.key === 'Enter') save(); });

  $('homeTest').addEventListener('click', async () => {
    const button = /** @type {HTMLButtonElement} */ ($('homeTest'));
    button.disabled = true;
    say(T.homeTesting);
    const result = await reportHome.ping();
    button.disabled = false;
    say(T.homeResult[result]);
  });

  $('homeRemove').addEventListener('click', () => {
    game.state.reportHome.address = '';
    game.state.reportHome.on = false;
    reportHome.changed();                       // off: a send on its way stops
    game.persist();
    redrawSettings();
    show();
  });
  return show;
}

/** A short message that fades away by itself. */
export function toast(text) {
  const t = $('toast');
  t.textContent = text;
  t.classList.remove('show'); void t.offsetWidth; t.classList.add('show');
}
