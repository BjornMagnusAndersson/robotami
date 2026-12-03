/* ---------------------------------------------------------------
   The grown-up menu ("Fyrir fullorðna"): hold the gear for 1 second.
   A short tap only shows "Haltu inni", so the player doesn't open it by
   accident, and a small sum comes first (the grown-up gate, ui/gate.js).
   Inside: version and graphics info, sound, volume, music and its
   loudness, vibration, the reading font, Hannes's help, backup
   export/import, the error log (copy / clear), the play diary (what
   the game noted about his play: a summary per day, the raw list,
   save as a file / clear) and how to install on the iPad.
   --------------------------------------------------------------- */
import { T } from '../text/is.js';
import { backupText, readBackup } from '../core/save.js';
import { play, unlock } from '../core/sound.js';
import { playFanfare } from '../core/music.js';
import { applySettings, canVibrate, feel } from '../core/feel.js';
import { applyFont } from '../core/fonts.js';
import { createGate } from './gate.js';
import { diary, summary, sentences, rawText, diaryFile } from '../core/diary.js';

const HOLD_MS = 1000;
const DIARY_DAYS = 14;                // the diary shows this many days in sentences (the newest; the raw list has them all)
const SURE_MS = 4000;                 // the diary's clear button asks "sure?" for this long

/** Shorthand: the element with this id. */
const $ = id => document.getElementById(id);

/** Hand the grown-up a file to keep: `text` as a JSON file called `name` (on the iPad it goes to the Files app). */
function download(text, name) {
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([text], { type: 'application/json' })), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/** What a diary note was about, in words: a screen or joint, a part's name, Hannes's line, a gift's card – or the id itself. */
const diaryName = detail => T.diary.what[detail] ?? T.parts[detail] ?? T.hannesSays[detail] ?? T.gifts[detail] ?? detail;

/** A page element `tag` with this text (and class). */
const el = (tag, text, className = '') => Object.assign(document.createElement(tag), { textContent: text, className });

/**
 * The play diary's part of the menu: a summary per day (the newest DIARY_DAYS, newest first: the date, minutes per
 * place, what he made, the stuck moments), the raw list of every day under it, and its buttons – save as a file, and clear (a second tap confirms).
 * Returns show(), which fills it in.
 */
function setupDiary() {
  const clear = $('diaryClear');
  let sureTimer = 0;

  /** Put the clear button back to its own word (the "sure?" has passed, or it was done). */
  const unsure = () => { clearTimeout(sureTimer); clear.textContent = T.diaryClear; delete clear.dataset.sure; };

  /** Fill in the days and the raw list from the diary as it is now. */
  function show() {
    const days = diary.days();
    unsure();
    $('diaryList').textContent = days.length ? rawText(days) : T.diary.none;
    $('diaryDays').replaceChildren(...days.slice(-DIARY_DAYS).reverse().map(day => {
      const s = sentences(summary(day), T.diary, diaryName), box = el('section', '', 'day'), date = new Date(day.day + 'T12:00');
      box.append(el('h4', `${T.diary.weekdays[date.getDay()]} ${date.getDate()}. ${T.diary.months[date.getMonth()]}`), el('p', s.played, 'small'));
      if (s.made.length) box.append(el('p', `${T.diary.made} ${s.made.join(' · ')}`));
      if (s.stuck.length) {
        const list = el('ul', '');
        list.append(...s.stuck.map(line => el('li', line)));
        box.append(el('p', T.diary.stuck, 'stuck'), list);
      }
      return box;
    }));
  }

  $('diarySave').addEventListener('click', () => {
    download(diaryFile(diary.days(), RA.version), `robotami-dagbok-${new Date().toISOString().slice(0, 10)}.json`);
    toast(T.diary.saved);
  });
  clear.addEventListener('click', () => {
    if (!('sure' in clear.dataset)) {
      clear.dataset.sure = '';
      clear.textContent = T.diary.sure;
      sureTimer = window.setTimeout(unsure, SURE_MS);
      return;
    }
    diary.clear();
    show();
    toast(T.diary.cleared);
  });
  return show;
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

  const showSettings = setupSettings(game), showDiary = setupDiary();

  /** Fill in the menu's live parts and show it. */
  function open() {
    const i = game.info();
    $('menuInfo').textContent = `${T.version} ${RA.version}${RA.home === 'robotami' ? '' : ' ' + T.preview} · ${RA.build} · ${i.backend} · ${T.quality}: ${i.tier} (${T.qualityTop} ${i.ceiling}) · ${i.fps || '–'} fps` +
      ` · ${T.screen} ${i.screen ?? '–'}${i.small ? ' (' + T.smallIPad + ')' : ''} · ${T.startTime} ${i.startSeconds ?? '–'} s`;
    showSettings();
    showErrors();
    diary.pause(); diary.resume();      // the time played up to now is noted
    showDiary();
    menu.hidden = false;
  }

  /** The error log in the menu. */
  function showErrors() {
    const list = RA.list();
    $('errorList').textContent = list.length ? RA.asText() : T.errorsNone;
  }
  $('errorsCopy').addEventListener('click', () => navigator.clipboard?.writeText(RA.asText()).catch(() => {}));
  $('errorsClear').addEventListener('click', () => { RA.clear(); showErrors(); });

  // backup: a small JSON file the grown-up keeps
  $('backupExport').addEventListener('click', () => {
    try {
      game.state.lastBackup = new Date().toISOString();
      download(backupText(game.state), `robotami-${game.state.lastBackup.slice(0, 10)}.json`);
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
};

/**
 * Wire up the settings buttons (each group: .seg[data-setting], one button per value in data-v).
 * A tap stores the value, applies it, plays a sample and saves. Returns show(), which marks the current choices.
 */
function setupSettings(game) {
  const groups = document.querySelectorAll('.seg[data-setting]');

  /**
   * Mark the chosen button in every group (the same value, or for numbers the nearest), light the volume bars below
   * it, dim the volumes when muted (the music's also when the music is off).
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
