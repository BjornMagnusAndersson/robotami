/* ---------------------------------------------------------------
   H.A.N.N.E.S. – the holographic helper (v1).
   A glowing orb with a face in the top-left corner, his name under it,
   and one message chip next to it: a big icon and a few words.
   - say(level, textKey, { icon, target, seconds }) shows a message.
     Levels: info (cyan), tip (gold), success (mint), warning (amber),
     overload (red-orange). Each has its own colour and face.
   - With a target, a thin glowing line runs from the chip to that
     point on the screen and follows it (call update() every frame).
   - Tapping the orb or the name unfolds the letters into the words
     they stand for; tapping again folds them.
   Everything is DOM + SVG + CSS (styles in hannes.css): cheap on an iPad.
   No speech: text here, beeps through the onSay hook.
   --------------------------------------------------------------- */
import { T } from '../text/is.js';

/** For every level: the icon used when none is given, and how many seconds the message stays (0 = until hidden). */
const LEVELS = {
  info: { icon: 'smile', seconds: 6 },
  tip: { icon: 'bulb', seconds: 8 },
  success: { icon: 'check', seconds: 5 },
  warning: { icon: 'warning', seconds: 0 },
  overload: { icon: 'bolt', seconds: 0 },
};

/** The same shape drawn `count` times around the middle of a 48-unit icon (teeth of a gear, spokes of a wheel). */
const around = (shape, count) => Array.from({ length: count }, (_, i) => `<g transform="rotate(${i * 360 / count} 24 24)">${shape}</g>`).join('');

/** Our own icon drawings, on a 48 × 48 grid. Lines take the level's colour; class "f" fills a shape with it. */
const ICONS = {
  smile: '<circle cx="24" cy="24" r="18"/><circle class="f" cx="17.5" cy="20" r="2.4"/><circle class="f" cx="30.5" cy="20" r="2.4"/><path d="M15.5 28Q24 37 32.5 28"/>',
  bulb: '<path d="M18.5 29.6A12 12 0 1 1 29.5 29.6V34H18.5Z"/><path d="M19.5 39.5h9M22 44h4M24 34V24l-3.5-3.5M24 24l3.5-3.5"/>',
  check: '<circle cx="24" cy="24" r="19"/><path class="thick" d="M14.5 24.5l7 7L34 17"/>',
  warning: '<path d="M24 6.5L43.5 40h-39Z"/><path class="thick" d="M24 18.5V28"/><circle class="f" cx="24" cy="34" r="2.6"/>',
  bolt: '<path class="f" d="M27.5 4.5L10.5 27H22l-3 16.5L37.5 20H26Z"/>',
  plug: '<path d="M19 17V7M29 17V7M13 17h22v7a11 11 0 0 1-22 0ZM24 35v3.5q0 5 5 5h9"/>',
  wheel: `<circle class="thick" cx="24" cy="24" r="18"/><circle cx="24" cy="24" r="5"/>${around('<path d="M24 19v-8.5"/>', 5)}`,
  gear: `<circle cx="24" cy="24" r="12.5"/><circle cx="24" cy="24" r="4.5"/>${around('<path class="thick" d="M24 11.5V6"/>', 8)}`,
  brush: '<path d="M41 7a4.2 4.2 0 0 1 0 6L26 28l-6-6L35 7a4.2 4.2 0 0 1 6 0Z"/><path class="f" d="M17.5 24.5l6 6C23 37 17.5 41.5 7 41.5c4.5-4 3.5-10 10.5-17Z"/>',
  star: '<path class="f" d="M24 6l4.4 12.6 13.3.4-10.6 8.1 3.8 12.8L24 32.3l-10.9 7.6 3.8-12.8L6.3 19l13.3-.4Z"/>',
};

/** The orb: a soft halo, slowly turning rings, a tilted ring with a gold bead running round it (behind and in front
    of the ball), and a dark glass ball with scanlines and a face. One face per mood; the stylesheet shows the right one. */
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
  </g>
  <g transform="translate(60 60) rotate(-18)" clip-path="url(#hannesFront)"><ellipse class="h-loop" rx="55" ry="15"/><ellipse class="h-bead" rx="55" ry="15" pathLength="100"/></g>
</svg>`;

/** A number kept between a lowest and a highest value. */
const clamp = (value, low, high) => Math.min(Math.max(value, low), high);

/**
 * Build Hannes and put him on the page (hidden until his first message).
 * reducedMotion: true keeps him still (no turning rings, no flying letters).
 * onSay(level): called for every message, so sounds can be played for it.
 * Returns { say, hide, update }.
 */
export function createHannes({ reducedMotion = false, onSay = null } = {}) {
  const calm = reducedMotion || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const root = document.createElement('div');
  root.id = 'hannes';
  root.hidden = true;
  root.classList.toggle('calm', calm);
  root.innerHTML = `
<button id="hannesName" class="h-who">${ORB}<span class="h-name">${T.hannesMeaning.map(w => `<span class="h-word"><b>${w[0]}</b><span class="h-dot">.</span><span class="h-rest">${w.slice(1)}</span></span>`).join('')}</span></button>
<button id="hannesChip" class="h-chip"><svg class="h-icon" viewBox="0 0 48 48" aria-hidden="true"></svg><span id="hannesText" role="status"></span></button>
<svg class="h-callout" aria-hidden="true"><line class="h-glow"/><line class="h-beam"/><circle class="h-from" r="3.5"/><circle class="h-ping" r="15"/><circle class="h-dot" r="6"/></svg>`;
  document.getElementById('stage').after(root);

  const who = root.querySelector('.h-who'), orb = root.querySelector('.h-orb'), words = [...root.querySelectorAll('.h-word')];
  const chip = root.querySelector('.h-chip'), icon = root.querySelector('.h-icon'), text = root.querySelector('#hannesText');
  const callout = root.querySelector('.h-callout');
  const [glow, beam] = callout.querySelectorAll('line'), [from, ping, dot] = callout.querySelectorAll('circle');

  const box = { left: 0, top: 0, right: 0, bottom: 0 };   // where the chip is on the screen (the line starts at its edge)
  const point = { x: 0, y: 0 };                           // reused every frame for the target's answer
  let aim = null, lineOn = false, hideTimer = 0;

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

  /** Start a one-shot CSS animation again: take the class off, let the browser notice, put it back. */
  function replay(el, name) {
    el.classList.remove(name); void el.getBoundingClientRect(); el.classList.add(name);
  }

  /**
   * Show a message. level: info | tip | success | warning | overload. textKey: a key of T.hannesSays.
   * icon: a name from ICONS (each level has its own if left out). target: a function called every frame with a
   * reusable { x, y } object; it returns a screen point (that object or its own) for the callout line, or nothing
   * while the point can't be seen. seconds: how long it stays (0 = until hide() or a tap on the chip).
   */
  function say(level, textKey, { icon: iconName, target = null, seconds } = {}) {
    const mood = LEVELS[level] ? level : 'info';
    clearTimeout(hideTimer);
    root.hidden = false;
    root.dataset.level = mood;
    icon.innerHTML = ICONS[iconName] || ICONS[LEVELS[mood].icon];
    text.textContent = T.hannesSays[textKey] ?? textKey;
    replay(chip, 'show');
    replay(orb, 'pulse');
    measureChip();
    aim = target;
    showLine(false);
    const stay = seconds ?? LEVELS[mood].seconds;
    if (stay) hideTimer = setTimeout(hide, stay * 1000);
    onSay?.(mood);
  }

  /** Take the message (and its line) away; the orb stays and goes back to its calm blue. */
  function hide() {
    clearTimeout(hideTimer);
    chip.classList.remove('show');
    orb.classList.remove('pulse');
    root.dataset.level = 'info';
    aim = null;
    showLine(false);
  }

  /** Every frame: move the callout line so it runs from the nearest edge of the chip to the target point. */
  function update() {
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
    who.setAttribute('aria-expanded', open);
    who.setAttribute('aria-label', open ? T.hannesMeaning.join(' ') : T.hannes);
    if (calm) return;
    words.forEach((word, i) => {
      const after = word.getBoundingClientRect();
      word.animate(
        [{ transform: `translate(${before[i].left - after.left}px, ${before[i].top - after.top}px)` }, { transform: 'none' }],
        { duration: 420, delay: i * 50, easing: 'cubic-bezier(.3, 1.4, .5, 1)', fill: 'backwards' });
      if (open) word.lastChild.animate(
        [{ opacity: 0, clipPath: 'inset(0 100% 0 0)' }, { opacity: 1, clipPath: 'inset(0 0 0 0)' }],
        { duration: 320, delay: 300 + i * 50, easing: 'ease-out', fill: 'backwards' });
    });
  }

  who.setAttribute('aria-expanded', false);
  who.setAttribute('aria-label', T.hannes);
  who.addEventListener('click', toggleName);
  chip.addEventListener('click', hide);
  addEventListener('resize', measureChip);

  return { say, hide, update };
}
