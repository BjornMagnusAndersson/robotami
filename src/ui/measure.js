// @ts-check
/* ---------------------------------------------------------------
   The measuring tools on the screen in the test hall (their toys in
   the hall: src/scenes/measure.js; styles: measure.css):
   - the readouts, small, in the squares meter's place (it rests while
     one shows – the hall itself, the robot and the finish line stay in
     view): the tape's count (an icon, the number, "reitir") as it
     unrolls, and the stopwatch – a little clock face whose ring of ten
     parts (a second each) fills as it runs, its hand going round, a
     gold mark where the last run stopped; in whole seconds (band 2)
     the number and "sekúndur" beside it. It pops as it stops. The big
     stopwatch is the one in the hall.
   - a number over each square of the tape as it unrolls (1, 2, 3 …),
     each popping up where the tape passes it.
   - the tilt meter (Hallamælir) while the tilt table is out: a little
     tilted table and the notch it is at (0 … 14, "hök"), counting up as
     it tilts; it holds the notch where the robot tipped, with a pop –
     or, for a robot that held at the top, the top notch with a gold
     star ("14 ★").
   - the drop tower's fall bars while it is out: a little tower and a
     gold bar beside each world's picture (Earth, Mars, the Moon) as
     long as the last fall there took – the one falling now grows as
     it falls. Side by side they are the lesson's chart.
   - the scale's reading while it is out: a little scale and the
     number the dial shows.
   - the kit: once a lesson has given him a tool, a round button for
     it above the arrows (Málband, Skeiðklukka, Hallaborð, Fallturn,
     Vog, Stökkmál, Hæðarmerki): a tap puts the tool out or away. The
     buttons are in two groups (the first three, the later ones) so a
     phone can put them in two places. On an upright phone the kit is
     folded into one toolbox button (it would cover the robot): a tap
     opens the tools, picking one folds them away again (phone.css).
     Not in a lesson (the lesson sets its tools out).
   Everything is DOM + SVG + CSS, inside the drive buttons' layer (so
   it shows and hides with them).
   --------------------------------------------------------------- */
import { T } from '../text/is.js';
import { byCount } from '../text/count.js';
import { iconSvg } from './icons.js';
import { notchShown } from '../sim/tilt.js';
import { lull } from './asleep.js';

const RING = 10;                         // seconds once round the clock face (a part of the ring per second)
const R = 38, C = 2 * Math.PI * R;       // the clock face's ring: its radius in the 100 × 100 picture and its length
const WORLDS = ['earth', 'mars', 'moon'];                // the fall bars, top to bottom
const RING_MOST = 96, RING_LEAST = 72;                   // the hill's tap rings: as wide as the marks are far apart on screen, between these (px)
const HILL = [0, 1, 2];                                  // the hill's three marks (a tap button over each)
const LONGEST = 2;                                       // seconds a full fall bar stands for (the Moon's fall is about 1.6)

/** Play element el's CSS pop (its class `name`) from the start again. @param {HTMLElement} el @param {string} name */
function pop(el, name) {
  el.classList.remove(name);
  void el.offsetWidth;                   // (the browser forgets the old one, so the animation starts again)
  el.classList.add(name);
}

/** The clock face as SVG (100 × 100): the ring's track, its fill, the gaps between its seconds, the last mark, the hand, the middle. */
const FACE = `<svg class="m-face" viewBox="0 0 100 100" aria-hidden="true">
  <path class="m-crown" d="M44 3h12M50 3v7"/><circle class="m-disc" cx="50" cy="54" r="45"/>
  <circle class="m-track" cx="50" cy="54" r="${R}"/>
  <circle class="m-fill" cx="50" cy="54" r="${R}" stroke-dasharray="0 ${C}" transform="rotate(-90 50 54)"/>
  ${Array.from({ length: RING }, (_, i) => `<path class="m-gap" d="M50 ${54 - R - 8}v16" transform="rotate(${i * 360 / RING} 50 54)"/>`).join('')}
  <path class="m-last" d="M50 ${54 - R - 9}l-4 -6h8Z" transform="rotate(0 50 54)"/>
  <path class="m-hand" d="M50 54V${54 - R + 6}" transform="rotate(0 50 54)"/><circle class="m-hub" cx="50" cy="54" r="5"/>
</svg>`;

/**
 * Build the tools' screen pieces inside `root` (the drive buttons' layer, src/ui/drive.js). onTool(key) = a kit button
 * was tapped ('tape', 'clock', 'table', 'drop', 'scale', 'jump' or 'hill'), onMark(i) = a tap on hill mark i (0 = the lowest).
 * Returns { kit(tools), on(key, shown), tape(n), clock(mode, seconds, last, running), tilt(notch, tipped), falls(times, now),
 * weight(n), marks(points), hill(points), clear(),
 * remove() } (see each).
 * @param {HTMLElement} root
 * @param {{ onTool: (key: string) => void, onMark: (i: number) => void }} options
 */
export function createMeasureUI(root, { onTool, onMark }) {
  const box = document.createElement('div');
  box.id = 'measure';
  box.innerHTML = `
<div class="m-kit">
  <button class="m-box" aria-pressed="false" aria-expanded="false" aria-label="${T.drive.tools}" hidden>${iconSvg('toolbox')}</button>
  <div class="m-kit-first">
  <button data-tool="tape" aria-pressed="false" aria-label="${T.drive.tape}" hidden>${iconSvg('tape')}</button>
  <button data-tool="clock" aria-pressed="false" aria-label="${T.drive.clock}" hidden>${iconSvg('clock')}</button>
  <button data-tool="table" aria-pressed="false" aria-label="${T.drive.table}" hidden>${iconSvg('tilt')}</button>
  </div>
  <div class="m-kit-more">
  <button data-tool="drop" aria-pressed="false" aria-label="${T.drive.tower}" hidden>${iconSvg('drop')}</button>
  <button data-tool="scale" aria-pressed="false" aria-label="${T.drive.scale}" hidden>${iconSvg('scale')}</button>
  <button data-tool="jump" aria-pressed="false" aria-label="${T.drive.jump}" hidden>${iconSvg('jump')}</button>
  <button data-tool="hill" aria-pressed="false" aria-label="${T.drive.hill}" hidden>${iconSvg('hill')}</button>
  </div>
</div>
<div id="measureReads"><div class="m-read m-clock" hidden>${FACE}<b></b><span></span></div><div class="m-read m-tape" hidden>${iconSvg('tape')}<b>0</b><span></span></div><div class="m-read m-tilt" hidden>${iconSvg('tilt')}<b>0</b><span></span></div><div class="m-read m-drop" role="img" aria-label="${T.drive.fall}" hidden>${iconSvg('drop')}<div class="m-falls">${WORLDS.map(k =>
    `<div data-world="${k}">${iconSvg(k)}<i></i></div>`).join('')}</div></div><div class="m-read m-weight" hidden>${iconSvg('scale')}<b>0</b></div></div>
<div class="m-marks"></div>
<div class="m-hill" hidden>${HILL.map((_, i) => `<button class="m-mark" data-mark="${i}" data-allow="mark${i + 1}" aria-label="${T.drive.mark} ${i + 1}" hidden></button>`).join('')}</div>`;
  root.append(box);
  lull(box);

  const kitButtons = /** @type {HTMLElement[]} */ ([...box.querySelectorAll('[data-tool]')]);
  const kitBox = /** @type {HTMLElement} */ (box.querySelector('.m-kit')), toolbox = /** @type {HTMLElement} */ (box.querySelector('.m-box'));
  const tapeChip = /** @type {HTMLElement} */ (box.querySelector('.m-tape')), count = tapeChip.querySelector('b'), word = tapeChip.querySelector('span');
  const clockChip = /** @type {HTMLElement} */ (box.querySelector('.m-clock'));
  const fill = clockChip.querySelector('.m-fill'), hand = clockChip.querySelector('.m-hand'), last = clockChip.querySelector('.m-last');
  const seconds = clockChip.querySelector('b'), secondsWord = clockChip.querySelector('span'), marksBox = box.querySelector('.m-marks');
  const tiltChip = /** @type {HTMLElement} */ (box.querySelector('.m-tilt')), notchCount = tiltChip.querySelector('b'), notchWord = tiltChip.querySelector('span');
  const dropChip = /** @type {HTMLElement} */ (box.querySelector('.m-drop'));
  const fallBars = WORLDS.map(k => /** @type {HTMLElement} */ (dropChip.querySelector(`[data-world="${k}"]`)));
  const weightChip = /** @type {HTMLElement} */ (box.querySelector('.m-weight')), weightCount = weightChip.querySelector('b');
  /** @type {HTMLElement[]} */
  const marks = [];                     // the number bubbles over the tape's squares (made as they are needed, kept for the next tape)
  let shownTape = -1, shownClock = '', shownTilt = '';  // what the readouts show now (the page changes only when it changes)
  let ran = false;                      // the stopwatch was running when last shown (it pops as it stops)

  const markButtons = /** @type {HTMLElement[]} */ ([...box.querySelectorAll('.m-mark')]), hillBox = /** @type {HTMLElement} */ (box.querySelector('.m-hill'));
  /** Fold the tools into the toolbox again (an upright phone shows only the toolbox button until it is tapped: phone.css). @param {boolean} [open] */
  const unfold = (open = false) => { kitBox.classList.toggle('open', open); toolbox.setAttribute('aria-expanded', String(open)); };
  toolbox.addEventListener('click', () => unfold(!kitBox.classList.contains('open')));
  for (const b of kitButtons) b.addEventListener('click', () => { unfold(); onTool(b.dataset.tool); });
  for (const b of markButtons) b.addEventListener('click', () => onMark(Number(b.dataset.mark)));

  return /** @satisfies {Sealed} */ ({
    /** The tools he has for free play (a button each), or none in a lesson ({}). @param {Tools} tools */
    kit(tools) {
      for (const b of kitButtons) b.hidden = !tools[b.dataset.tool];
      toolbox.hidden = kitButtons.every(b => b.hidden);
      unfold();
    },

    /** Mark a kit button as out (pressed) or away. @param {string} key @param {boolean} shown */
    on(key, shown) {
      box.querySelector(`[data-tool="${key}"]`)?.setAttribute('aria-pressed', String(shown));
      toolbox.setAttribute('aria-pressed', String(kitButtons.some(b => b.getAttribute('aria-pressed') === 'true')));   // (gold while a tool is out)
    },

    /** The tape's count: n squares so far (null: no tape shown). @param {number | null} n */
    tape(n) {
      tapeChip.hidden = n === null;
      if (n === null || n === shownTape) return;
      shownTape = n;
      count.textContent = String(n);
      word.textContent = byCount(T.drive.squares, n);
      pop(tapeChip, 'tick');
    },

    /**
     * The stopwatch (mode 'ring' – the ring fills; 'seconds' – whole seconds in the middle too; null: not shown) at
     * `time` seconds, its last run's mark at `before` seconds (null: none), running or not.
     * @param {'ring' | 'seconds' | null} mode
     * @param {number} time
     * @param {number | null} before
     * @param {boolean} running
     * @param {number} whole  the whole seconds it shows (src/sim/measure.js shownSeconds)
     */
    clock(mode, time, before, running, whole) {
      clockChip.hidden = !mode;
      if (!mode) return;
      const turn = Math.min(time / RING, 1), key = `${mode}:${turn.toFixed(3)}:${before}:${running}:${whole}`;
      if (key === shownClock) return;
      shownClock = key;
      clockChip.dataset.mode = mode;
      clockChip.classList.toggle('running', running);
      if (ran && !running && time > 0) pop(clockChip, 'stopped');   // (stopped at the line – not waiting again at 0)
      ran = running;
      fill.setAttribute('stroke-dasharray', `${(turn * C).toFixed(2)} ${C}`);
      hand.setAttribute('transform', `rotate(${(turn * 360).toFixed(1)} 50 54)`);
      last.setAttribute('transform', `rotate(${(Math.min((before ?? 0) / RING, 1) * 360).toFixed(1)} 50 54)`);
      last.classList.toggle('on', before !== null);
      seconds.textContent = mode === 'seconds' ? String(whole) : '';
      secondsWord.textContent = mode === 'seconds' ? byCount(T.drive.seconds, whole) : '';
      clockChip.setAttribute('aria-label', `${whole} ${byCount(T.drive.seconds, whole)}`);
    },

    /**
     * The tilt meter: the notch the table is at (null: the table isn't out) – or, once the meter has told (src/sim/tilt.js
     * at), the notch the robot tipped at (tipped), or HELD: the top notch with a gold star. Either is kept, with a pop.
     * @param {number | null} at
     * @param {boolean} tipped
     */
    tilt(at, tipped) {
      tiltChip.hidden = at === null;
      const key = `${at}:${tipped}`;
      if (at === null || key === shownTilt) return;
      shownTilt = key;
      const { notch, held } = notchShown(at), word = byCount(T.drive.notches, notch);
      notchCount.textContent = held ? `${notch} ★` : String(notch);
      notchWord.textContent = word;
      tiltChip.classList.toggle('tipped', tipped);
      tiltChip.classList.toggle('held', held);
      tiltChip.setAttribute('aria-label', `${notch} ${word}${held ? ' ★' : ''}`);
      pop(tiltChip, tipped || held ? 'stopped' : 'tick');
    },

    /**
     * The drop tower's fall bars: times = the seconds the last fall took on each world ({ earth, mars, moon }: null –
     * none yet there), now = the world a fall is under way on (its bar grows; null: none) – or times null: the tower
     * isn't out.
     * @param {Record<string, number | null> | null} times
     * @param {string | null} now
     */
    falls(times, now) {
      dropChip.hidden = times === null;
      if (!times) return;
      WORLDS.forEach((k, i) => {
        const t = times[k], bar = fallBars[i];
        bar.classList.toggle('now', k === now);
        bar.classList.toggle('none', t === null);
        bar.style.setProperty('--fall', String(Math.min(1, (t ?? 0) / LONGEST)));
      });
    },

    /** The scale's reading (a whole number; null: the scale isn't out). @param {number | null} n */
    weight(n) {
      weightChip.hidden = n === null;
      if (n === null || weightCount.textContent === String(n)) return;
      weightCount.textContent = String(n);
      weightChip.setAttribute('aria-label', `${T.drive.weight} ${n}`);
      pop(weightChip, 'tick');
    },

    /**
     * The number bubbles over the tape: points[i] = the screen spot { x, y } over square i + 1's end (null: behind the
     * camera), for as many squares as the tape has passed so far. A new one pops up.
     * @param {({ x: number, y: number } | null)[]} points
     */
    marks(points) {
      while (marks.length < points.length) {
        const el = document.createElement('b');
        el.className = 'm-num';
        el.innerHTML = `<i>${marks.length + 1}</i>`;            // (the inner one pops; the outer one follows the tape)
        marksBox.append(el);
        marks.push(el);
      }
      marks.forEach((el, i) => {
        const p = points[i];
        el.hidden = !p;
        if (p) el.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
      });
    },

    /**
     * The tap buttons over the hill's marks: points[i] = the screen spot { x, y } of mark i's tile (null: behind the camera) – or
     * points null: the marks aren't out.
     * @param {({ x: number, y: number } | null)[] | null} points
     */
    hill(points) {
      hillBox.hidden = !points;
      const [a, b] = points ?? [];
      if (a && b) hillBox.style.setProperty('--ring', `${Math.round(Math.min(RING_MOST, Math.max(RING_LEAST, Math.hypot(a.x - b.x, a.y - b.y))))}px`);   // (round buttons as wide as the marks are far apart – never under 72 px)
      markButtons.forEach((b, i) => {
        const p = points?.[i];
        b.hidden = !p;
        if (p) b.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
      });
    },

    /** Take the tape's numbers and count away (the tape rolls up). */
    clear() {
      for (const el of marks) el.remove();
      marks.length = 0;
      shownTape = -1;
      tapeChip.hidden = true;
    },

    /** Take it all off the page. */
    remove() { box.remove(); },
  });
}
