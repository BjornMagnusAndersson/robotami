// @ts-check
/* ---------------------------------------------------------------
   H.A.N.N.E.S. – the holographic helper.
   A glowing orb with a face in the top-left corner, his name under it,
   and one message chip next to it: a big icon and a few words.
   - say(level, textKey, { icon, target, seconds }) shows a message.
     Levels: info (cyan), tip (gold), success (mint), warning (amber),
     overload (red-orange). Each has its own colour and face; laugh
     gives a funny moment the laughing face (whatever its colour).
   - tip(level, textKey, …) is an unasked tip: it comes only when his
     manners allow (src/core/help.js: once a session, fading once he
     can do the thing, never mid-drive or during a show). did(key)
     counts that he did a tip's thing himself (saved).
   - With a target, a thin glowing line runs from the chip to that
     point on the screen and follows it (call update() every frame).
   What he says that is a sign of something (a part without power, a
   limit, a goal), and being woken, asked again or sent to rest, is
   noted in the play diary (src/core/diary.js); so is every line that
   was really on screen (resting, a problem only glows: not shown).
   Help that steps back (D-060, PLAYTEST batch 3):
   - A tap on the chip folds it into the orb at once.
   - A tap on his face (the orb) makes him calm – "Rólegur Hannes" –
     and another tap wakes him; calm lasts until the game is closed
     (help.rest; only the grown-up's "Lítil" makes him start calm).
   - Calm, the orb dims, his eyes close under a sleeping cap and a slow
     "z" rises; he says nothing unasked. A real problem (a tip-,
     warning- or overload-level message) only makes the orb glow softly:
     a tap on the glowing face tells it, and he stays calm. Only "the
     wheels get no power" (the robot can't go anywhere) is said anyway
     (say's loud). A tap on the calm face with nothing waiting wakes
     him: "Ég er hér!", then what is on the screen now when the screen
     explains what he has chosen (a fresh explanation), else the last
     tip or problem again, else the screen (connect({ explain })).
   - Tapping his name unfolds the letters into the words they stand
     for; tapping again folds them.
   In a lesson (the gate, src/learn/allow.js: 'hannes' asleep) he says
   only the lesson's lines – his own tips and lines wait, what he does
   isn't counted for them – and a tap on his face says the lesson's
   step again, pointing at it (never calm or awake then).
   Everything is DOM + SVG + CSS (styles in hannes.css): cheap on an iPad.
   No speech: text here, beeps through the onSay hook.
   --------------------------------------------------------------- */
import { T, lineOf } from '../text/is.js';
import { ICONS } from './icons.js';
import { startSession, mayTip, didIt } from '../core/help.js';
import { diary } from '../core/diary.js';
import { allow } from '../learn/allow.js';

/** For every level: the icon used when none is given, and how many seconds the message stays (0 = until hidden). */
const LEVELS = {
  info: { icon: 'smile', seconds: 6 },
  tip: { icon: 'bulb', seconds: 8 },
  success: { icon: 'check', seconds: 5 },
  warning: { icon: 'warning', seconds: 0 },
  overload: { icon: 'bolt', seconds: 0 },
};
const PROBLEMS = ['tip', 'warning', 'overload'];   // levels that matter enough to glow while he rests (and to say again)
const WAKE_MS = 1400;                              // "Ég er hér!" shows this long before he explains

/** The orb: a soft halo, slowly turning rings, a tilted ring with a gold bead running round it (behind and in front
    of the ball), and a dark glass ball with scanlines and a face. One face per mood (and closed eyes, a sleeping cap
    and a rising "z" while calm); the stylesheet shows the right one. */
const ORB = `
<svg class="h-orb" viewBox="0 0 120 120" aria-hidden="true">
  <defs>
    <radialGradient id="hannesHalo"><stop class="h-s1" offset=".35"/><stop class="h-s2" offset=".7"/><stop class="h-s3" offset="1"/></radialGradient>
    <radialGradient id="hannesBall" cx=".36" cy=".3" r=".85"><stop class="h-b1" offset="0"/><stop class="h-b2" offset=".45"/><stop class="h-b3" offset="1"/></radialGradient>
    <clipPath id="hannesInside"><circle cx="60" cy="60" r="27"/></clipPath>
    <clipPath id="hannesFront"><rect x="-60" y="0" width="120" height="30"/></clipPath>
  </defs>
  <circle class="h-halo" cx="60" cy="60" r="60"/>
  <circle class="h-ticks h-turn" cx="60" cy="60" r="40"/>
  <circle class="h-arcs h-turn" cx="60" cy="60" r="47"/>
  <g transform="translate(60 60) rotate(-18)"><ellipse class="h-loop" rx="55" ry="15"/><ellipse class="h-bead" rx="55" ry="15" pathLength="100"/></g>
  <circle class="h-wave" cx="60" cy="60" r="27"/>
  <g class="h-ball">
    <circle class="h-glass" cx="60" cy="60" r="27"/>
    <g class="h-scan" clip-path="url(#hannesInside)"><g>${Array.from({ length: 14 }, (_, i) => `<path d="M30 ${28 + i * 5}h60"/>`).join('')}</g></g>
    <path class="h-shine" d="M40 50a22 22 0 0 1 16-13"/>
    <g class="h-face h-calm"><rect x="47.5" y="49" width="7" height="14" rx="3.5"/><rect x="65.5" y="49" width="7" height="14" rx="3.5"/><path d="M53 70q7 5 14 0"/></g>
    <g class="h-face h-happy"><path d="M45.5 59q5.5-10 11 0M63.5 59q5.5-10 11 0M51 67q9 11 18 0"/></g>
    <g class="h-face h-wide"><circle cx="50" cy="55" r="6"/><circle cx="70" cy="55" r="6"/><ellipse class="h-o" cx="60" cy="72" rx="3.2" ry="3.8"/></g>
    <g class="h-face h-squeeze"><path d="M45.5 50l9.5 6-9.5 6M74.5 50l-9.5 6 9.5 6M50 73l5-3.5 5 3.5 5-3.5 5 3.5"/></g>
    <g class="h-face h-sleep"><path d="M45.5 56q5.5 5 11 0M63.5 56q5.5 5 11 0M56 70.5h8"/></g>
    <g class="h-cap"><path class="h-cone" d="M33 47Q58 30 87 42L68 15Q46 8 29 23Q35 33 33 47Z"/><path class="h-fur" d="M31 47Q58 31 89 43"/><circle class="h-fur" cx="27" cy="23" r="5"/></g>
  </g>
  <g transform="translate(60 60) rotate(-18)" clip-path="url(#hannesFront)"><ellipse class="h-loop" rx="55" ry="15"/><ellipse class="h-bead" rx="55" ry="15" pathLength="100"/></g>
  <g class="h-zzz"><path d="M80 34h11l-11 12h11"/><path d="M94 18h9l-9 10h9"/><path d="M106 4h7l-7 8h7"/></g>
</svg>`;

/**
 * A callout target for say() that points at the middle of a page element (a button), wherever it is on the screen
 * at the moment – or nowhere while it is hidden (a tip said again after its screen closed).
 */
export const pointAt = el => out => {
  const b = el.getBoundingClientRect();
  if (!b.width) return null;
  out.x = b.left + b.width / 2; out.y = b.top + b.height / 2;
  return out;
};

/**
 * A name whose letters stand for words (H.A.N.N.E.S.), as page markup: for each word its first letter, a dot, and the
 * rest of the word (shown only when the name is unfolded: the stylesheet). Its words are the .h-word elements.
 * @param {string[]} words
 */
export const nameWords = words => words.map(w => `<span class="h-word"><b>${w[0]}</b><span class="h-dot">.</span><span class="h-rest">${w.slice(1)}</span></span>`).join('');

/**
 * Hannes's unfolding trick, once the name has been unfolded (open) or folded by the stylesheet: each letter flies from
 * where it was (before: the words' places on the screen before the change) to its new place, one after the other,
 * and unfolding, the rest of each word writes itself out. delay: ms before the first letter flies.
 * @param {Element[]} words
 * @param {DOMRect[]} before
 * @param {boolean} open
 * @param {number} [delay]
 * @param {number} [gap]  ms between one word and the next
 */
export function unfoldWords(words, before, open, delay = 0, gap = 50) {
  words.forEach((word, i) => {
    const after = word.getBoundingClientRect();
    word.animate(
      [{ transform: `translate(${before[i].left - after.left}px, ${before[i].top - after.top}px)` }, { transform: 'none' }],
      { duration: 420, delay: delay + i * gap, easing: 'cubic-bezier(.3, 1.4, .5, 1)', fill: 'backwards' });
    if (open) /** @type {HTMLElement} */ (word.lastChild).animate(
      [{ opacity: 0, clipPath: 'inset(0 100% 0 0)' }, { opacity: 1, clipPath: 'inset(0 0 0 0)' }],
      { duration: 320, delay: delay + 300 + i * gap, easing: 'ease-out', fill: 'backwards' });
  });
}

/** A number kept between a lowest and a highest value. */
const clamp = (value, low, high) => Math.min(Math.max(value, low), high);

/**
 * Build Hannes and put him on the page (hidden until his first message, or at once while he rests).
 * game: { state (its `help`), persist() }. calm(): true while motion should be calm (the game's one test, main.js) –
 * then he keeps still (no turning rings, no flying letters).
 * onSay(level): called for every message, so sounds can be played for it.
 * Returns { say, tip, talking, did, hide, update, connect }.
 * @param {{ game: Game, calm: () => boolean, onSay?: (level: string) => void }} options
 */
export function createHannes({ game, calm, onSay = null }) {
  const help = game.state.help, session = startSession(help);
  const root = document.createElement('div');
  root.id = 'hannes';
  root.hidden = true;
  root.innerHTML = `
<div class="h-who"><button id="hannesOrb" class="h-ball-button" aria-label="${T.hannes}">${ORB}</button>
<button id="hannesName" class="h-tag"><span class="h-name">${nameWords(T.hannesMeaning)}</span></button></div>
<button id="hannesChip" class="h-chip"><svg class="h-icon" viewBox="0 0 48 48" aria-hidden="true"></svg><span id="hannesText" role="status"></span><svg class="h-wait" viewBox="0 0 48 48" aria-hidden="true"><circle class="h-track" cx="24" cy="24" r="19"/><circle class="h-run" cx="24" cy="24" r="19" pathLength="100"/><path d="M19 15l10 9-10 9"/></svg></button>`;
  document.getElementById('stage').after(root);
  // his callout line is a layer of its own: it lies over the workshop's panels (he points at things in them), which
  // his chip and orb stay under
  root.insertAdjacentHTML('afterend', `<svg id="hannesLine" aria-hidden="true"><line class="h-glow"/><line class="h-beam"/><circle class="h-from" r="3.5"/><circle class="h-ping" r="15"/><circle class="h-dot" r="6"/></svg>`);
  const callout = /** @type {SVGSVGElement} */ (root.nextElementSibling);

  const orbButton = root.querySelector('#hannesOrb'), nameButton = root.querySelector('#hannesName');
  const orb = root.querySelector('.h-orb'), words = [...root.querySelectorAll('.h-word')];
  const chip = root.querySelector('.h-chip'), chipIcon = root.querySelector('.h-icon'), text = root.querySelector('#hannesText');
  const [glow, beam] = callout.querySelectorAll('line'), [from, ping, dot] = callout.querySelectorAll('circle');

  const box = { left: 0, top: 0, right: 0, bottom: 0 };   // where the chip is on the screen (the line starts at its edge)
  const point = { x: 0, y: 0 };                           // reused every frame for the target's answer
  let aim = null, lineOn = false, hideTimer = 0, nextTimer = 0;
  let resting = null;                                     // the rest shown now (help.rest is the truth: the menu may change it)
  /** @type {Said | null} */
  let last = null;                                        // the last tip, problem or explanation (waking says it again)
  /** @type {Said | null} */
  let waiting = null;                                     // a problem that came while he rested (the orb glows)
  /** @type {(() => void) | null} */
  let skipWait = null;                                    // ends the wait the chip's ring counts down (wait), while there is one
  let busy = () => false;                                // true while he drives or a show plays (connect)
  /** @type {() => (Said | null)} */
  let explain = () => null;                               // what is on the screen now, explained (connect)

  /** Find the chip's place on the screen (its offsets, so the slide-in animation doesn't disturb the numbers). */
  function measureChip() {
    const r = root.getBoundingClientRect();
    box.left = r.left + chip.offsetLeft; box.top = r.top + chip.offsetTop;
    box.right = box.left + chip.offsetWidth; box.bottom = box.top + chip.offsetHeight;
  }

  /** Show or hide the callout line (touches the page only when it changes). */
  function showLine(on) {
    if (on !== lineOn) { lineOn = on; callout.classList.toggle('on', on); }
  }

  /** Give Hannes (orb, chip and line) the colour of a message level. */
  function setMood(mood) {
    root.dataset.level = callout.dataset.level = mood;
  }

  /** Start a one-shot CSS animation again: take the class off, let the browser notice, put it back. */
  function replay(el, name) {
    el.classList.remove(name); void el.getBoundingClientRect(); el.classList.add(name);
  }

  /** True while a line is on the chip (a nudge doesn't cover it: src/core/help.js). */
  const talking = () => chip.classList.contains('show');

  /** Put the chip up with a message now (whatever his manners; the callers decide). */
  function show(/** @type {Said} */ said) {
    const { level, key, icon: iconName, target = null, seconds, act, laugh = false } = said;
    const mood = LEVELS[level] ? level : 'info';
    clearTimeout(hideTimer);
    root.hidden = false;
    setMood(mood);
    root.classList.toggle('laugh', laugh);
    chipIcon.innerHTML = ICONS[iconName] || ICONS[LEVELS[mood].icon];
    text.textContent = lineOf(key);
    diary.shown(key);                                     // on screen: he could read it (the learning report's hints)
    replay(chip, 'show');
    replay(orb, 'pulse');
    if (skipWait) replay(root, 'waiting');                // (a line said again during a wait: the ring starts over with it)
    measureChip();
    aim = target;
    showLine(false);
    const stay = seconds ?? LEVELS[mood].seconds;
    if (stay) hideTimer = window.setTimeout(hide, stay * 1000);
    act?.();
    onSay?.(mood);
  }

  /**
   * Show a message. level: info | tip | success | warning | overload. textKey: a key of T.hannesSays, a lesson's line
   * ('lessons.<id>.<line>') or the words themselves (lineOf in src/text/is.js). icon: a name from ICONS (each level has its own if left out). target: a function called every frame
   * with a reusable { x, y } object; it returns a screen point (that object or its own) for the callout line, or
   * nothing while the point can't be seen. seconds: how long it stays (0 = until hide() or a tap on the chip).
   * While he is calm: a problem (tip, warning, overload) only makes the orb glow softly; anything else is not said;
   * loud: said all the same (the robot can't go anywhere until it is fixed).
   * @param {string} level
   * @param {string} textKey
   * @param {SayOptions} [options]
   */
  function say(level, textKey, options = {}) {
    if (!allow.button('hannes') && !textKey.startsWith('lessons.')) return;   // a lesson leads: only its lines
    const said = { ...options, level, key: textKey }, problem = PROBLEMS.includes(level);
    root.hidden = false;                                  // (resting, the orb shows from his first message on)
    diary.said(textKey);
    if (problem) last = said;
    if (!help.rest || options.loud) show(said);
    else if (problem) { waiting = said; root.dataset.waiting = ''; }
  }

  /**
   * An unasked tip (a key of TIPS in src/core/help.js): said like say() when his manners allow it now. Returns true
   * when it was said.
   * @param {string} level
   * @param {string} textKey
   * @param {SayOptions} [options]
   */
  function tip(level, textKey, options = {}) {
    if (!allow.button('hannes') || !mayTip(help, session, textKey, performance.now() / 1000, busy(), talking())) return false;
    show(last = { ...options, level, key: textKey });
    return true;
  }

  /**
   * He did the thing tip `key` is about by himself: counted and saved (after a few times the tip stops coming) – not in
   * a lesson, where the lesson told him to.
   */
  function did(key) {
    if (!allow.button('hannes')) return;
    didIt(help, key);
    game.persist();
  }

  /**
   * A lesson holds on while he reads the line on the chip: a ring on the chip fills for `ms` and a tap on the chip goes on
   * at once (`skip`). ms 0 puts the ring away.
   * @param {number} ms
   * @param {() => void} [skip]
   */
  function wait(ms, skip) {
    skipWait = ms ? skip ?? null : null;
    root.style.setProperty('--wait', `${ms}ms`);
    if (ms) replay(root, 'waiting'); else root.classList.remove('waiting');
  }

  /** Take the message (and its line) away; the orb stays and goes back to its calm blue. */
  function hide() {
    clearTimeout(hideTimer);
    root.classList.remove('waiting');
    chip.classList.remove('show');
    orb.classList.remove('pulse');
    setMood('info');
    aim = null;
    showLine(false);
  }

  /** A tap on the chip: it folds into the orb at once (a quick shrink towards it; just gone with calm motion). */
  function fold() {
    hide();
    clearTimeout(nextTimer);
    if (calm()) return;
    chip.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(-150px) scale(.15)' }],
      { duration: 240, easing: 'cubic-bezier(.5, 0, .9, .4)' });
    replay(orb, 'pulse');
  }

  /** He asked for help just now: no nudge for a while (src/core/help.js). */
  const asked = () => { session.last = performance.now() / 1000; };

  /**
   * Explain: what is on screen now when it is fresh (it explains what he has chosen now: the build screen), else the
   * last tip, problem or explanation again (with its little animation), else what is on screen now.
   */
  function explainAgain() {
    const now = explain(), said = now?.fresh ? now : last ?? now;
    asked();
    if (said) show(last = said);
  }

  /** Show calm (dim orb, closed eyes, sleeping cap, rising "z") or awake, as help.rest says; awake, nothing waits any more. */
  function showRest() {
    resting = help.rest;
    root.classList.toggle('resting', resting);
    orbButton.setAttribute('aria-pressed', resting);
    if (resting) clearTimeout(nextTimer);
    else tell();
  }

  /** The problem that waited while he was calm is told now, or let go (awake): the orb stops glowing. */
  function tell(problem = null) {
    waiting = null;
    delete root.dataset.waiting;
    if (problem) show(problem);
  }

  /**
   * A tap on his face: he goes calm (Rólegur Hannes); calm, he tells the problem his glow stands for, or wakes. In a
   * lesson he says its step again instead.
   */
  function tapFace() {
    if (!allow.button('hannes')) explainAgain();
    else if (!help.rest) rest();
    else if (waiting) { diary.note('helpAgain', diary.screen); asked(); tell(waiting); }
    else wake();
  }

  /** Rólegur Hannes: he is calm (for this session: src/core/help.js startSession) and says how to wake him. */
  function rest() {
    help.rest = true;
    diary.note('helpRest', diary.screen);
    showRest();
    show({ level: 'info', key: 'resting', icon: 'sleep', seconds: 3 });
  }

  /** A tap on the calm face with nothing waiting: he wakes ("Ég er hér!"), then explains (explainAgain). */
  function wake() {
    diary.note('helpWake', diary.screen);
    help.rest = false;
    showRest();
    show({ level: 'success', key: 'awake', icon: 'smile', seconds: 0 });
    clearTimeout(nextTimer);
    nextTimer = window.setTimeout(explainAgain, WAKE_MS);
  }

  /**
   * Every frame: follow a rest the grown-up menu set and calm motion (set there or on the device); move the callout
   * line from the nearest edge of the chip to the target.
   */
  function update() {
    if (help.rest !== resting) showRest();
    const still = calm();
    if (still !== root.classList.contains('calm')) { root.classList.toggle('calm', still); callout.classList.toggle('calm', still); }
    if (!aim) return;
    const p = aim(point);
    if (!p) { showLine(false); return; }
    const x = clamp(p.x, box.left, box.right), y = clamp(p.y, box.top, box.bottom);
    if (x === p.x && y === p.y) { showLine(false); return; }   // the point is under the chip itself
    glow.x1.baseVal.value = beam.x1.baseVal.value = from.cx.baseVal.value = x;
    glow.y1.baseVal.value = beam.y1.baseVal.value = from.cy.baseVal.value = y;
    glow.x2.baseVal.value = beam.x2.baseVal.value = dot.cx.baseVal.value = ping.cx.baseVal.value = p.x;
    glow.y2.baseVal.value = beam.y2.baseVal.value = dot.cy.baseVal.value = ping.cy.baseVal.value = p.y;
    showLine(true);
  }

  /** Unfold the name into its words, or fold it back: the letters fly to their new places, then the words write themselves out. */
  function toggleName() {
    const before = words.map(w => w.getBoundingClientRect());
    const open = root.classList.toggle('open');
    nameButton.setAttribute('aria-expanded', open);
    nameButton.setAttribute('aria-label', open ? T.hannesMeaning.join(' ') : T.hannes);
    if (!calm()) unfoldWords(words, before, open);
  }

  nameButton.setAttribute('aria-expanded', false);
  nameButton.setAttribute('aria-label', T.hannes);
  nameButton.addEventListener('click', toggleName);
  orbButton.addEventListener('click', tapFace);
  chip.addEventListener('click', () => (skipWait ? skipWait() : fold()));
  addEventListener('resize', measureChip);
  showRest();

  return /** @satisfies {Sealed} */ ({
    say, tip, talking, did, hide, update, wait,
    /**
     * Tell Hannes about the game around him: busy() is true while he drives or a show plays (no unasked tips then);
     * explain() says what is on the screen now (when he wakes), or null.
     * @param {{ busy: () => boolean, explain: () => (Said | null) }} around
     */
    connect(around) { busy = around.busy; explain = around.explain; },
  });
}
