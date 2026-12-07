/* ---------------------------------------------------------------
   The garage ("Bílskúr"): a hologram shelf in the bay with a card for
   each of his robots (at most 12). A button in the shop opens it; it
   is one of the workshop's modes (src/ui/modes.js: one at a time).
   - A card shows a picture of the robot (drawn by the game's one
     renderer, src/workshop/pictures.js, and drawn again when the robot
     has changed), its name and how many parts it has. The robot on the
     assembly pad is marked in gold. The cards keep their places: they
     stand in the order the robots were made, after the "Nýtt" card –
     first, so it is in sight however many robots fill the shelf.
   - Tap a card: that robot comes onto the pad, put together by the
     bay's assembly show (undo starts afresh for it).
   - "Nýtt": pick a base (every chassis) – a new robot with a brain on
     it comes onto the pad – or "Úr kóða": paste a share code.
   - The robot on the pad: its name (tap it – the on-screen keyboard,
     the only place it is used, D-034), the name machine (two wheels of
     words spin to a fun name), Afrita (a copy), Deila (its share code,
     src/core/share.js), Henda (into the recycle bin, which keeps the
     last 5; "Ruslið" fetches one back).
   - Its personality (D-149, src/parts/personality.js): its face beside
     its name; a tap shows the four big faces – Kátur, Feiminn, Montinn,
     Syfjaður – and a tap on one gives it that one: the robot answers at
     once in character. The faces come by themselves the first time a
     robot gets a name of his own. Every card wears its robot's face.
   - The belts a robot has won in the ring (D-148, src/arena/belts.js)
     stand as little belts in their colours in its card's corner – only
     what it won, never a count of anything lost.
   - Limits (12 robots, the last robot stays) and broken codes are
     explained by Hannes, never a bare "no". A robot whose base this
     game doesn't know (a newer game's, B-013) gets a "?" card.
   The robot lists are changed by the pure functions in
   src/workshop/garage.js; the robot on the pad by the workbench
   (src/workshop/bench.js). The name of the robot on the pad also
   shows on a plate in the shop. The panel is DOM + CSS (garage.css);
   what a player can see is on it as data- attributes too (view,
   robots, pad, bin, busy) for the browser tests.
   --------------------------------------------------------------- */
import { T } from '../text/is.js';
import { ICONS } from './icons.js';
import { pointAt } from './hannes.js';
import { play } from '../core/sound.js';
import { PARTS } from '../parts/registry.js';
import { encodeRobot, decodeRobot } from '../core/share.js';
import { PERSONALITY_KEYS, characterOf } from '../parts/personality.js';
import { beltsOf } from '../arena/belts.js';
import {
  MAX_ROBOTS, freshId, canBuild, bases, partCount, cleanName, freeName, newRobot, copyRobot, owned, toFront, addRobot,
  throwAway, restore, shelfOrder, machineName, receive, unnamedYet,
} from '../workshop/garage.js';

const TAP_PX = 12, TAP_MS = 500;       // a finger that moves less and lifts sooner than this tapped
const SPIN = [1300, 1900];             // ms each wheel of the name machine spins (the second stops later)
const REEL = 14;                       // words that roll past in a wheel before it stops

/** An icon drawing for this screen's buttons (lines take the text colour). */
const icon = name => `<svg class="gr-ico" viewBox="0 0 48 48" aria-hidden="true">${ICONS[name]}</svg>`;

/** Text made safe to put into the page's HTML (a name he typed, or one that came in a code). */
const esc = text => String(text).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

/** "1 hlutur", "6 hlutir" (Icelandic: 1, 21, 31 … take the singular, 11 doesn't). */
const partsText = n => `${n} ${n % 10 === 1 && n % 100 !== 11 ? T.garage.part : T.garage.parts}`;

/** A random item of a list (the name machine: not part of any simulation, so the browser's own random is fine). */
const any = list => list[Math.floor(Math.random() * list.length)];

/**
 * Build the garage and wire it up. game: { state, persist() }; bench: the workbench (src/workshop/bench.js); hannes:
 * the helper; pictures: the picture maker (src/workshop/pictures.js); orbit: the shop's camera control (to make room
 * for the panel); calm(): true for calm motion; modes: one workshop mode at a time (src/ui/modes.js).
 * Returns { receive(robot), bringOut(id) }: a robot from a gift joins the garage, and comes onto the pad.
 */
export function createGarage({ game, bench, hannes, pictures, orbit, calm, modes }) {
  const openButton = Object.assign(document.createElement('button'), { id: 'garageOpen' });
  openButton.dataset.allow = 'garage';               // (asleep in a lesson: src/ui/asleep.js)
  const plate = Object.assign(document.createElement('div'), { id: 'robotName', hidden: true });
  const panel = Object.assign(document.createElement('section'), { id: 'garage', className: 'panel', hidden: true });
  panel.innerHTML = `
    <div class="gr-head">
      <button class="gr-back" aria-label="${T.garage.back}">${icon('back')}</button>
      <div class="gr-who">
        <small>${T.garage.onPad}<span class="gr-count"></span></small>
        <label class="gr-name">${icon('pencil')}<input id="garageName" type="text" maxlength="20" autocomplete="off" autocapitalize="words"
          spellcheck="false" enterkeyhint="done" aria-label="${T.garage.rename}"></label>
        <div class="gr-reels" hidden><span><i></i></span><b>-</b><span><i></i></span></div>
      </div>
      <button id="garageMood" aria-label="${T.garage.mood}"></button>
      <h2 class="gr-title"></h2>
      <button id="garageBin" aria-label="${T.garage.bin}">${icon('trash')}<b></b></button>
    </div>
    <div class="gr-body"></div>
    <div class="gr-acts">
      <button data-act="spin">${icon('slots')}<span>${T.garage.nameMachine}</span></button>
      <button data-act="copy">${icon('copy')}<span>${T.garage.copy}</span></button>
      <button data-act="share">${icon('share')}<span>${T.garage.share}</span></button>
      <button data-act="remove">${icon('toss')}<span>${T.garage.remove}</span></button>
    </div>`;
  document.getElementById('test').before(openButton, plate);
  document.getElementById('gear').before(panel);

  const body = panel.querySelector('.gr-body'), nameField = panel.querySelector('#garageName'), reels = panel.querySelector('.gr-reels');
  const binButton = panel.querySelector('#garageBin'), removeButton = panel.querySelector('[data-act="remove"]'), moodButton = panel.querySelector('#garageMood');
  const canvas = document.querySelector('#stage canvas');
  const shots = new Map();             // robot id → { data, url (a promise of its picture) }: drawn again when the robot changes
  let open = false, view = 'shelf';
  let show = null;                     // the assembly show of the robot that came onto the pad last (it may still play)
  let spinning = false;                // the name machine's wheels are turning
  let touch = null;                    // a finger down on the 3D view: { x, y, time }

  /** His robots as the shelf shows them: the saved list, or the ready robot on the pad before he has changed anything. */
  const list = () => (game.state.robots.length ? game.state.robots : [bench.robot]);

  /** His robots as the garage changes them: the ready robot made his own first (see owned() in garage.js). */
  const mine = () => owned(game.state.robots, bench.robot, freshId());

  /** The names on the shelf, with "Vélmenni" for a robot without a name (so a new one becomes "Vélmenni 2"). */
  const names = robots => robots.map(r => ({ name: r.name || T.garage.unnamed }));

  /** Save new robot lists (the robot on the pad first, and the bin). */
  function keep(robots, recycled = game.state.recycled) {
    game.state.robots = robots;
    game.state.recycled = recycled;
    game.persist();
  }

  /** A promise of a robot's picture: made once for each version of the robot (an old picture is freed). */
  function shot(robot) {
    const had = shots.get(robot.id);
    if (had?.data === robot) return had.url;
    const url = pictures.robot(robot);
    shots.set(robot.id, { data: robot, url });
    had?.url.then(u => u && URL.revokeObjectURL(u));
    return url;
  }

  /** Free the pictures of robots that are neither in the garage nor in the bin any more. */
  function forget() {
    const ids = new Set([...list(), ...game.state.recycled].map(r => r.id));
    for (const [id, s] of shots) if (!ids.has(id)) { s.url.then(u => u && URL.revokeObjectURL(u)); shots.delete(id); }
  }

  /**
   * A card for robot `r` (data- attribute `key` = its place in its list), wearing its face and the belts it has won in
   * the ring (src/arena/belts.js, each in its colours); onPad marks it in gold.
   */
  function card(r, key, value, onPad = false) {
    const known = canBuild(r), mood = characterOf(r), belts = beltsOf(game.state.fights, r.id);
    return `<button class="gr-card${known ? '' : ' gr-unknown'}" data-${key}="${value}" data-id="${esc(r.id)}" aria-pressed="${onPad}">
      <i class="gr-tag" data-mood="${mood}">${icon(mood)}</i>${belts.length ? `
      <i class="gr-belts" aria-label="${T.fight.belts}">${belts.map(b => `<i class="belt-${b}">${icon('belt')}</i>`).join('')}</i>` : ''}
      <i class="gr-pic">${known ? '<img alt="" draggable="false" hidden>' : icon('unknown')}</i>
      <b>${esc(r.name || T.garage.unnamed)}</b><small>${partsText(partCount(r))}</small></button>`;
  }

  /** Put the robots' pictures into their cards as they arrive (each card shows the robot it was made for). */
  function showPictures(robots, key) {
    for (const el of body.querySelectorAll(`[data-${key}] img`)) {
      const r = robots[Number(el.closest(`[data-${key}]`).dataset[key])];
      shot(r).then(url => { if (url && el.isConnected) { el.src = url; el.hidden = false; } });
    }
  }

  /** Fill the panel for the view it is on now: the shelf, the bases, the bin, a share code or the code field. */
  function render() {
    const robots = list(), recycled = game.state.recycled;
    panel.dataset.view = view;
    panel.dataset.robots = robots.length;
    panel.dataset.pad = robots[0].id;
    panel.dataset.bin = recycled.length;
    panel.querySelector('.gr-count').textContent = `${robots.length} / ${Math.max(robots.length, MAX_ROBOTS)}`;   // (a gift robot may take it past the limit)
    binButton.querySelector('b').textContent = recycled.length || '';
    panel.querySelector('.gr-title').textContent = { bases: T.garage.pickBase, bin: T.garage.bin, share: T.garage.code, paste: T.garage.pasteTitle, mood: T.garage.mood }[view] ?? '';
    if (document.activeElement !== nameField) nameField.value = robots[0].name;
    nameField.placeholder = T.garage.unnamed;
    const mood = panel.dataset.mood = moodButton.dataset.mood = characterOf(robots[0]);
    moodButton.innerHTML = icon(mood);
    if (view === 'shelf') {
      body.innerHTML = `<div class="gr-cards"><button class="gr-card gr-new" data-new>${icon('plus')}<b>${T.garage.newRobot}</b></button>
        ${shelfOrder(robots).map(i => card(robots[i], 'i', i, i === 0)).join('')}</div>`;
      showPictures(robots, 'i');
    } else if (view === 'bin') {
      body.innerHTML = recycled.length ? `<p class="gr-hint">${T.garage.binTip}</p><div class="gr-cards">${recycled.map((r, j) => card(r, 'bin', j)).join('')}</div>`
        : `<p class="gr-hint">${T.garage.binEmpty}</p>`;
      showPictures(recycled, 'bin');
    } else if (view === 'bases') {
      body.innerHTML = `<div class="gr-cards">${bases().map(d => `<button class="gr-card gr-base" data-base="${d.id}"><i class="gr-pic"><img alt="" draggable="false" hidden></i><b>${T.parts[d.id] ?? d.id}</b></button>`).join('')}
        <button class="gr-card gr-base" data-code>${icon('code')}<b>${T.garage.fromCode}</b></button></div>`;
      for (const el of body.querySelectorAll('[data-base]')) pictures.of(PARTS.get(el.dataset.base)).then(url => { const img = el.querySelector('img'); if (url) { img.src = url; img.hidden = false; } });
    } else if (view === 'mood') {
      body.innerHTML = `<div class="gr-faces">${PERSONALITY_KEYS.map(k => `<button class="gr-face" data-mood="${k}" aria-pressed="${k === mood}">
        ${icon(k)}<b>${T.personalities.names[k]}</b></button>`).join('')}</div>`;
    } else if (view === 'share') {
      body.innerHTML = `<textarea class="gr-code" readonly rows="4"></textarea><div class="gr-row"><button data-copy>${icon('copy')}<span>${T.garage.copyCode}</span></button>
        ${navigator.share ? `<button data-send>${icon('share')}<span>${T.garage.send}</span></button>` : ''}</div>`;
      const robot = robots[0], box = body.querySelector('.gr-code');
      encodeRobot(robot).then(code => { if (box.isConnected) { box.value = code; panel.dataset.code = code; } });
    } else {
      body.innerHTML = `<textarea class="gr-code" rows="4" placeholder="${T.garage.pasteHint}" autocomplete="off" spellcheck="false"></textarea>
        <div class="gr-row">${navigator.clipboard?.readText ? `<button data-paste>${icon('paste')}<span>${T.garage.paste}</span></button>` : ''}
        <button data-fetch>${icon('done')}<span>${T.garage.fetch}</span></button></div>`;
    }
    if (view !== 'share') delete panel.dataset.code;
    busy();
    forget();
  }

  /** Show whether an assembly show plays (Henda waits until the robot is whole, so a mashed button can't empty the garage). */
  function busy() {
    const on = !!show?.running;
    removeButton.disabled = on;
    if (on) panel.dataset.busy = ''; else delete panel.dataset.busy;
  }

  /** The robot first in the list now comes onto the pad with the assembly show; Hannes says `key` (with an icon). */
  function bring(key, iconName, target) {
    if (show?.running) show.skip();
    show = bench.bring(() => { show = null; busy(); });
    play('whoosh', 0.5);
    if (key) hannes.say('success', key, { icon: iconName, target });
    render();
  }

  /** Hannes explains a limit ('full': 12 robots; 'last': the only robot stays). */
  function explain(why) {
    hannes.say('tip', why === 'full' ? 'garageFull' : 'lastRobot', { icon: why === 'full' ? 'garage' : 'robot' });
  }

  /** Add a robot (a new one, a copy, one from a code) to the garage and onto the pad; Hannes says `key` (pointing at `target`). */
  function add(robot, key, iconName, target) {
    const done = addRobot(mine(), robot);
    if (done.why) { explain(done.why); return; }
    keep(done.robots);
    view = 'shelf';
    bring(key, iconName, target);
  }

  /** A card on the shelf was tapped: robot i comes onto the pad (one this game can't build: Hannes says why). */
  function choose(i) {
    const robots = list();
    if (i === 0) { play('beep'); return; }
    if (!canBuild(robots[i])) { hannes.say('tip', 'unknownBase', { icon: 'unknown' }); return; }
    keep(toFront(mine(), i));
    bring();
  }

  /**
   * Give the robot on the pad a new name (tidied; an empty name stays as it was). Its first name of his own brings
   * the four faces, to pick who it is.
   */
  function rename(text) {
    const name = cleanName(text);
    if (name && name !== bench.robot.name) {
      if (unnamedYet(bench.robot.name, T.garage.unnamed)) view = 'mood';
      bench.rename(name);
      hannes.say('success', 'nameNew', { icon: 'star' });
    }
    render();
    showPlate();
  }

  /** He picked personality `key` for the robot on the pad: saved, and the robot answers in character. */
  function characterise(key) {
    bench.characterise(key);
    render();
    showPlate();
  }

  /**
   * The name machine: two wheels of words roll and stop one after the other on a first and a second part of a name
   * ("Bolta" – "Bjartur"); then it is the robot's name. With calm motion the words are just there.
   */
  function spin() {
    if (spinning) return;
    spinning = true;
    const words = [any(T.nameFirst), any(T.nameSecond)];
    reels.hidden = false;
    panel.querySelector('.gr-name').hidden = true;
    const ends = [...reels.querySelectorAll('i')].map((strip, k) => {
      const roll = [...Array.from({ length: REEL }, () => any(k ? T.nameSecond : T.nameFirst)), words[k]];
      strip.innerHTML = roll.map(w => `<em>${esc(w)}</em>`).join('');
      const move = strip.animate([{ transform: 'translateY(0)' }, { transform: `translateY(-${(REEL / (REEL + 1)) * 100}%)` }],
        { duration: calm() ? 1 : SPIN[k], easing: 'cubic-bezier(.15, .6, .25, 1)', fill: 'forwards' });
      return move.finished.then(() => play('clunk', 0.6));
    });
    play('ratchet', 0.6);
    Promise.all(ends).then(() => setTimeout(() => {
      spinning = false;
      reels.hidden = true;
      panel.querySelector('.gr-name').hidden = false;
      play('sparkle');
      rename(machineName(...words));
    }, 500));
  }

  /** The robot on the pad gets a copy of itself (the copy comes onto the pad). */
  function copy() {
    const robots = mine();
    add(copyRobot(robots[0], names(robots), freshId(), T.garage.unnamed), 'copied', 'copy');
  }

  /** The robot on the pad goes into the recycle bin; the next one comes onto the pad. */
  function remove() {
    const done = throwAway(mine(), game.state.recycled, 0);
    if (done.why) { explain(done.why); return; }
    keep(done.robots, done.recycled);
    bring('binned', 'trash', pointAt(binButton));
  }

  /** Robot j comes back from the bin, onto the pad. */
  function fetchBack(j) {
    const done = restore(mine(), game.state.recycled, j);
    if (done.why) { explain(done.why); return; }
    keep(done.robots, done.recycled);
    view = 'shelf';
    bring('restored', 'star');
  }

  /**
   * A new robot on base part `id` comes onto the pad – it drives at once, so Hannes points at Prófa (D-104); while the
   * garage hides Prófa, at Búið, the way to it (his line moves on to Prófa as the garage closes).
   */
  function make(id) {
    const robots = mine(), test = pointAt(document.getElementById('test'));
    add(newRobot(id, { id: freshId(), name: freeName(T.garage.unnamed, names(robots)) }), 'newRobot', 'wheel', out => test(out) ?? pointAt(openButton)(out));
  }

  /** Make a robot from the share code in the code field (a broken code: Hannes says so, RA-S07 is logged). */
  function fromCode() {
    const text = body.querySelector('.gr-code').value;
    if (!text.trim()) { hannes.say('tip', 'codeEmpty', { icon: 'paste' }); return; }
    decodeRobot(text).then(robot => {
      add({ ...robot, id: freshId(), name: cleanName(robot.name) }, 'codeIn', 'code');
    }, e => {
      RA.report('RA-S07', e.message, e);
      hannes.say('tip', 'codeBad', { icon: 'code' });
    });
  }

  /** Copy the share code on show to the clipboard (where the browser allows it; else it is selected to copy by hand). */
  function copyCode() {
    const box = body.querySelector('.gr-code');
    box.select();
    (navigator.clipboard?.writeText(box.value) ?? Promise.reject(new Error('no clipboard')))
      .then(() => hannes.say('success', 'codeCopied', { icon: 'copy' }), () => {});
  }

  /** Go to another view of the panel. */
  function go(next) {
    view = next;
    play('beep');
    render();
    if (next === 'bases') hannes.say('tip', 'pickBase', { icon: 'car' });
    if (next === 'share') hannes.say('tip', 'codeShown', { icon: 'share' });
  }

  /** The name plate in the shop: the robot on the pad's face and name (hidden when it has no name). */
  function showPlate() {
    const mood = plate.dataset.mood = characterOf(bench.robot);
    plate.innerHTML = `${icon(mood)}${esc(bench.robot.name)}`;
    plate.hidden = !bench.robot.name;
  }

  /**
   * Tell the camera how much of the screen the panel covers, so the robot stands in the middle of the rest. Beside
   * the robot the panel stands on the right – on a phone held sideways on the left (src/ui/phone.css).
   */
  function makeRoom() {
    const r = panel.getBoundingClientRect(), beside = open && matchMedia('(orientation: landscape)').matches;
    const onLeft = r.left + r.right < innerWidth;
    orbit.makeRoom(beside && !onLeft ? 1 - r.left / innerWidth : 0, open && !beside ? 1 - r.top / innerHeight : 0, beside && onLeft ? r.right / innerWidth : 0);
  }

  /** Open or close the garage (it opens on the shelf). */
  function setOpen(on) {
    if (on) modes.opened('garage', () => setOpen(false)); else modes.closed('garage');
    open = on;
    panel.hidden = !on;
    openButton.innerHTML = on ? `${icon('done')}<span>${T.paintDone}</span>` : `${icon('garage')}<span>${T.garage.open}</span>`;
    if (on) { view = 'shelf'; render(); } else nameField.blur();
    makeRoom();
    if (!(on && hannes.tip('info', 'garageTip', { icon: 'garage' }))) play('beep');
    if (on) hannes.did('garageTip');
  }

  openButton.addEventListener('click', () => setOpen(!open));
  addEventListener('resize', makeRoom);
  panel.querySelector('.gr-back').addEventListener('click', () => go(view === 'paste' ? 'bases' : 'shelf'));
  binButton.addEventListener('click', () => go('bin'));
  moodButton.addEventListener('click', () => go('mood'));
  panel.querySelector('.gr-acts').addEventListener('click', e => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'spin') spin();
    else if (act === 'copy') copy();
    else if (act === 'share') go('share');
    else if (act === 'remove') remove();
  });
  body.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    if (d.i !== undefined) choose(Number(d.i));
    else if (d.new !== undefined) list().length >= MAX_ROBOTS ? explain('full') : go('bases');
    else if (d.base) make(d.base);
    else if (d.code !== undefined) go('paste');
    else if (d.bin !== undefined) fetchBack(Number(d.bin));
    else if (d.copy !== undefined) copyCode();
    else if (d.send !== undefined) navigator.share({ text: body.querySelector('.gr-code').value }).catch(() => {});
    else if (d.paste !== undefined) navigator.clipboard.readText().then(text => { body.querySelector('.gr-code').value = text.trim(); }, () => {});
    else if (d.fetch !== undefined) fromCode();
    else if (d.mood) characterise(d.mood);
  });
  // the name: typed on the on-screen keyboard; "done" (Enter) or tapping elsewhere keeps it
  nameField.addEventListener('change', () => rename(nameField.value));
  nameField.addEventListener('keydown', e => { if (e.key === 'Enter') nameField.blur(); });

  // the 3D view: a short tap while the assembly show plays skips it
  canvas.addEventListener('pointerdown', e => { touch = open && e.isPrimary ? { x: e.clientX, y: e.clientY, time: e.timeStamp } : null; });
  canvas.addEventListener('pointerup', e => {
    if (!touch || !e.isPrimary) return;
    if (Math.hypot(e.clientX - touch.x, e.clientY - touch.y) < TAP_PX && e.timeStamp - touch.time < TAP_MS && show?.running) show.skip();
    touch = null;
  });

  bench.onChange(showPlate);
  showPlate();
  openButton.innerHTML = `${icon('garage')}<span>${T.garage.open}</span>`;

  return /** @satisfies {Sealed} */ ({
    /**
     * A robot that came as a gift joins the garage (named as it came, or 'name 2' when one is called that already):
     * on the shelf, even a full one (receive() in garage.js). Saved at once.
     * @param {SavedRobot} robot
     */
    receive(robot) {
      const robots = mine();
      keep(receive(robots, { ...robot, name: freeName(robot.name, names(robots)) }));
      if (open) render();
    },

    /**
     * Bring the robot with this id onto the pad, with the assembly show (Hannes says it is his now).
     * @param {string} id
     */
    bringOut(id) {
      const i = list().findIndex(r => r.id === id);
      if (i > 0) { keep(toFront(mine(), i)); bring('giftRobot', 'robot'); }
    },
  });
}
