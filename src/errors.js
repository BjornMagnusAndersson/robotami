/* =====================================================================
   RobotAmI – error codes
   When something goes wrong the game carries on quietly (never a pop-up
   for the player), but it writes a short note with an error code into a
   small log. Grown-ups see the log in the grown-up menu (hold the gear
   button for 1 second) and can copy it, so a problem can be traced: the
   code says WHAT went wrong and WHERE to look in the code.

   This file is a plain script loaded before the game itself, so it also
   catches the game failing while it starts (code RA-A05).
   The log lives under its own key, separate from the save, so it can
   never damage his robots. It keeps the newest MAX entries; the same
   problem repeating only raises its counter (×n).

   The trail: the game also remembers (in memory only, never saved) the
   last TRAIL steps he took – a screen opened, a button or part tapped,
   a lesson step – and a new log entry copies them in, so a problem
   comes with how he got there. A step is only an id from the game's own
   code (never anything he typed), with the seconds since the page
   began. The screens and lessons call RA.step(); the taps are caught
   here, at the one place every tap passes.

   Add a new code: add a line to CODES below (and to ERRORS.md in the
   notes), then call RA.report('RA-X00', 'what it was about', error).
   ===================================================================== */
(function (root) {
  'use strict';
  const HOME = 'HOME';          // filled in by tools/build.mjs: 'robotami' (the live game), 'robotami-preview' or 'robotami-preview-<idea>'
  const LOG_KEY = HOME + '.errors';
  const MAX = 40;
  const TRAIL = 30;             // steps remembered, and copied into an entry
  const STEP_CHARS = 24;        // the longest a step's text is (ids are short; this keeps the log small whatever is passed in)
  const REPEAT_MAX = 99;        // a step tapped again and again is shown ×n, never more than this

  /** Every code: a short Icelandic label for the grown-up menu, and an English note on where to look. */
  const CODES = {
    // S: saving and backups (src/core/save.js, the grown-up menu)
    'RA-S01': ['Gat ekki vistað', 'Saving failed: browser storage is full or blocked. save() in src/core/save.js.'],
    'RA-S02': ['Vistunin var skemmd, afritið var notað', 'The save could not be read; it was parked in .broken and the backup loaded. load() in src/core/save.js.'],
    'RA-S03': ['Vafrinn leyfir ekki að lesa vistun', 'Reading browser storage was refused (private mode or blocked site data). readJSON in src/core/save.js.'],
    'RA-S04': ['Afritsskráin var ekki rétt', 'An imported backup file was not a backup from this game. importBackup in src/core/save.js.'],
    'RA-S05': ['Gat ekki búið til afrit', 'Exporting the backup file failed. exportBackup in src/ui/menu.js.'],
    'RA-S06': ['Hlutur er ekki lengur til', 'A saved id (part, socket, colour, stripe pattern, block) no longer exists and was skipped. Ids must never be renamed.'],
    'RA-S07': ['Vélmennakóðinn virkaði ekki', 'A robot share code pasted into the garage could not be read (cut off, damaged or from a newer version). Detail = why (no code, code version N, …). decodeRobot in src/core/share.js, fromCode in src/ui/garage.js.'],
    'RA-S08': ['Námsferill í afritinu var ekki réttur', 'The Námsferill part of a backup file: on import it could not be read (damaged, not ours, or from a newer version) – the diary was left as it was and the save in the file loaded all the same (detail = the file name); or on export it could not be made – the file was saved with the save alone (detail = "export"). readDiary and diaryPart in src/core/diary.js, the backup buttons in src/ui/menu.js.'],
    'RA-S09': ['Framvindan sendist ekki', 'The daily report to the owner (src/core/report-home.js; only while the grown-up switch is on) did not go through: detail "network" (no connection, or the browser blocked it), "no answer" (30 s), "http N" (the address of the script answered N: wrong address, or the deployment archived), "answer …" (it answered something other than ok: the script failed, or access is not "Anyone") or "package" (the report could not be made). Nothing is lost: it tries again at the next start. send() in src/core/report-home.js, doPost in Code.gs of the owner (notes: private/report-home).'],
    // G: graphics (src/gfx/)
    'RA-G01': ['Þrívíddin fór ekki í gang', '3D could not start (neither WebGPU nor WebGL2). startRenderer in src/gfx/renderer.js.'],
    'RA-G02': ['Þrívíddin datt út', 'The graphics were lost (memory pressure; on iPadOS 16 also locking and waking the iPad, D-085) and the game builds them again in place, behind the wipe: he stays where he was. In view it also goes one quality tier lower for good (not when it happened while the page was out of view or just back). src/gfx/renderer.js (regained), regain in src/main.js, lost() in src/gfx/quality.js.'],
    'RA-G03': ['Prófunarsalurinn opnaðist ekki', 'The test hall (its scene, the robot or their physics) could not be built; the game stays in the workshop. openHall in src/main.js, src/scenes/testdrive.js.'],
    'RA-G04': ['Mynd teiknaðist ekki', 'The picture of a part (the tray of the build screen) or of a robot (a garage card) could not be made; it shows no picture. Detail = part id, or "robot" and its id. src/workshop/pictures.js.'],
    'RA-G05': ['Skipt yfir í WebGL 2', 'WebGPU failed while the game started (detail: "error" with the message, or "stuck"). The first time the game tries WebGPU again one quality tier lower; the second time this device starts on WebGL 2 from now on (localStorage robotami.webgl; ?webgpu in the address forgets it). watchStart in src/gfx/renderer.js.'],
    'RA-G06': ['Þrívíddin kom ekki aftur', 'The graphics were lost (RA-G02) and could not be built again in place: WebGL 2 did not come back within 10 s of the page being in view ("not back"), or the new renderer or its pictures failed (the message). The game then starts again – the last resort. regain in src/main.js, regained in src/gfx/renderer.js.'],
    // D: parts
    'RA-D01': ['Hlutur teiknaðist ekki', 'A part failed to build and is left out. Detail = part id; its build() in src/parts/.'],
    // F: physics
    'RA-F01': ['Eðlisfræðin fór ekki í gang', 'The physics engine could not start. src/sim/world.js.'],
    'RA-F02': ['Vélmenni var endurstillt', 'The physics went wild (a robot or a toy flew off or numbers broke), so it was put back. Detail = starter, or the toy (crate, pin, domino, ball). isWild in src/sim/world.js, step in src/scenes/testdrive.js and src/sim/toys.js.'],
    'RA-F03': ['Prufuakstur mistókst', 'The stopwatch lesson could not test-drive the robot to lay its finish line (trialRun in src/sim/measure.js, pacedCourse in src/learn/stage.js); the line stays where the hall has it. Detail = the message.'],
    // L: logic (program blocks)
    'RA-L01': ['Kubbur keyrðist ekki', 'A program block could not run and was skipped. Detail = block id. src/logic/run.js.'],
    // B: the ring
    'RA-B01': ['Bardaginn stoppaði', 'The fight brain failed; the fight ended as a draw. Detail = robot and seed. src/arena/.'],
    // A: the app itself
    'RA-A01': ['Óvænt villa', 'An unexpected error nobody caught. Detail = where (file:line) and the message.'],
    'RA-A02': ['Óvænt villa (bið)', 'An unexpected error in something that runs later (a promise). Detail = the message.'],
    'RA-A03': ['Hljóð fór ekki í gang', 'The sound system (Web Audio) could not start. src/core/sound.js.'],
    'RA-A04': ['Ónettengd útgáfa virkar ekki', 'The service worker (offline copy) could not be registered. The register script added by tools/build.mjs.'],
    'RA-A05': ['Leikurinn hlóðst ekki', 'The game script threw while starting. Detail = the message.'],
    'RA-A06': ['Leikjaskrá vantaði', 'A game file (assets/…, or licences.json for the Leyfi page in the grown-up menu) could not be downloaded: offline before it was stored, or a half-arrived update. Detail = the file. tools/build.mjs, src/web/sw.js.'],
    'RA-A07': ['Tónlist hikstaði', 'The music player (src/core/music.js) could not make the band for a song or schedule its notes. Detail = the song key or "scheduler". The game goes on without that song.'],
    'RA-A08': ['Síðasta ræsing kláraðist ekki', 'The last start did not finish: the page was closed or killed (by the iPad, or a person closing the app) before the start button showed. Logged by the next start, which found the start note (localStorage robotami.start). Detail = the step it reached and how far into it, the renderer and quality tier, and the seconds from the start to that step. src/core/start.js, boot in src/main.js.'],
  };

  let starting = true;          // true until the game says it has started (RA.started())
  let leaving = false;          // true once the page is going away (a reload, or the iPad closing it)
  // downloads that fail while the page is going away were only cut off (by the game's own restart, or the iPad): no problem
  const CUT_OFF = ['RA-A04', 'RA-A06', 'RA-F01'];

  // The trail is a ring of TRAIL strings ("41 tray", "58 canvas ×3"): a new step overwrites the oldest, nothing grows.
  const ring = new Array(TRAIL).fill('');
  let next = 0;                 // the slot the next step goes into
  let last = { text: '', at: 0, n: 0 };     // the newest step: a tap on the same thing again only raises its ×n
  /** Whole seconds since the page began. */
  const seconds = () => Math.round((root.performance ? root.performance.now() : 0) / 1000);

  /** Note one step he took (an id such as "build" or "lesson s2-servo 3"): anything but letters, digits and : . - _ space is dropped. */
  function step(text) {
    text = String(text).replace(/[^A-Za-z0-9:._ -]/g, '').slice(0, STEP_CHARS);
    if (!text) return;
    if (text === last.text && last.n < REPEAT_MAX) { ring[(next + TRAIL - 1) % TRAIL] = last.at + ' ' + text + ' ×' + (++last.n); return; }
    last = { text, at: seconds(), n: 1 };
    ring[next] = last.at + ' ' + text;
    next = (next + 1) % TRAIL;
  }

  /** The steps so far, oldest first (a copy; at most TRAIL). */
  function trail() {
    return ring.slice(next).concat(ring.slice(0, next)).filter(Boolean);
  }

  /** Read the log (newest first). Never throws: a broken log is just empty. */
  function list() {
    try { const l = JSON.parse(localStorage.getItem(LOG_KEY) || '[]'); return Array.isArray(l) ? l : []; }
    catch (e) { return []; }
  }

  /** Write the log back (silently gives up if storage is unavailable). */
  function save(log) {
    try { localStorage.setItem(LOG_KEY, JSON.stringify(log.slice(0, MAX))); } catch (e) { /* nothing more we can do */ }
  }

  /** First useful line of an error's stack ("at buildPart (index.html:1234:5)"), to see where it happened. */
  function whereOf(err) {
    const s = err && err.stack ? String(err.stack).split('\n').map(x => x.trim()).filter(x => x.startsWith('at ') || x.includes('@')) : [];
    return s.length ? s[0].replace(/^at /, '').replace(/\(?https?:\/\/[^)\s]*\//g, '(').slice(0, 120) : '';
  }

  /**
   * Note one problem in the log.
   * code: one of CODES; detail: what it was about (a part id, a robot …); err: the caught error (optional).
   * Repeats of the same code + detail + message only raise the counter, so one problem can't fill the log.
   */
  function report(code, detail = '', err = null) {
    if (leaving && CUT_OFF.includes(code)) return;
    const msg = err ? String(err.message || err).slice(0, 200) : '';
    detail = String(detail).slice(0, 120);
    const now = new Date().toISOString();
    const log = list();
    const same = log.find(e => e.code === code && e.detail === detail && e.msg === msg);
    if (same) { same.n++; same.last = now; log.splice(log.indexOf(same), 1); log.unshift(same); }
    else log.unshift({ code, detail, msg, where: whereOf(err), n: 1, first: now, last: now, build: RA.build, t: seconds(), trail: trail() });
    save(log);
    console.warn(code, (CODES[code] || [''])[1], detail, err || '');
  }

  /** Run fn(); if it throws, log the code and return the fallback instead, so the game carries on. */
  function guard(code, detail, fn, fallback) {
    try { return fn(); } catch (e) { report(code, detail, e); return fallback; }
  }

  /** An entry's trail as the end of its log line ("  – after: build → tray → claw"), or '' for an entry from before the trail. */
  function afterText(e) {
    return Array.isArray(e.trail) && e.trail.length ? '  – after: ' + e.trail.map(s => String(s).replace(/^\d+ /, '')).join(' → ') : '';
  }

  /** The log as plain text, one line per entry (for copying and sending). */
  function asText() {
    const log = list();
    if (!log.length) return 'RobotAmI: no errors logged (version ' + RA.version + ', build ' + RA.build + ').';
    return log.map(e => `${e.code}${e.n > 1 ? ' ×' + e.n : ''}  ${e.last.slice(0, 16).replace('T', ' ')}  [${e.build}]  ${e.detail}` +
      `${e.msg ? '  – ' + e.msg : ''}${e.where ? '  @ ' + e.where : ''}${afterText(e)}`).join('\n');
  }

  // Errors nobody caught: while the game is starting they are RA-A05, later RA-A01.
  root.addEventListener('error', e => {
    if (!e || !e.message) return;    // a picture or file that failed to download, not a code error
    if (starting) report('RA-A05', '', e.error || e.message);
    else report('RA-A01', `${(e.filename || '').split('/').pop()}:${e.lineno}:${e.colno}`, e.error || e.message);
  });
  root.addEventListener('unhandledrejection', e => report('RA-A02', '', e.reason));
  // Every tap passes here (before the game's own handlers): a button or a part he pressed is a step, a press in the scene is "canvas".
  // What he types is never a step: a press in a text box is skipped, and no step reads text, only ids and class names. The grown-up's gate and menu are left out (they are not his steps).
  const TAPPABLE = 'button, [role=button], a, [data-allow], [data-act], [data-do], [data-part], [data-lesson], [data-tab]';
  const KEYS = ['allow', 'act', 'do', 'part', 'lesson', 'tab'];     // the data-… ids, in the order they are tried
  root.addEventListener('pointerdown', e => {
    const el = e.target;
    if (!el || !el.closest || el.closest('input, textarea, select, [contenteditable], #gate, #menu')) return;
    if (el.tagName === 'CANVAS') return step('canvas');
    const hit = el.closest(TAPPABLE);
    if (!hit) return;
    const data = KEYS.find(k => hit.dataset && hit.dataset[k]);
    step(hit.id || (data ? hit.dataset[data] : '') || String((hit.classList && hit.classList[0]) || hit.tagName).toLowerCase());
  }, true);
  // A game file that could not be downloaded (load errors don't bubble, so listen while they travel down: capture).
  root.addEventListener('error', e => { if (e.target && /^(SCRIPT|LINK)$/.test(e.target.tagName)) report('RA-A06', e.target.src || e.target.href); }, true);

  const RA = {
    build: 'BUILD_ID',         // filled in by tools/build.mjs: a fingerprint of the built page
    version: 'VERSION',        // filled in by tools/build.mjs from package.json
    home: HOME,                // this copy's name: every storage key and cache of the game starts with it
    codes: CODES, report, guard, list, asText, step, trail,
    /** Remove every entry (the "Hreinsa" button in the grown-up menu). */
    clear() { save([]); },
    /** The game calls this once it is up and running; later uncaught errors become RA-A01. */
    started() { starting = false; },
    /** The game is about to start the page again itself (call it just before location.reload()). */
    leave() { leaving = true; },
  };
  root.addEventListener('pagehide', () => { leaving = true; });
  root.addEventListener('pageshow', () => { leaving = false; });    // back from the browser's page cache: here again
  root.RA = RA;
})(window);
