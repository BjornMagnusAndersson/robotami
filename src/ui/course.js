// @ts-check
/* ---------------------------------------------------------------
   The course on screen (Námsleið, LEARNING.md): the course map, the
   lesson bar, the guess card and the Hvers vegna card. The lessons
   themselves are data (src/learn/lessons/), played by the lesson
   engine (src/learn/engine.js); this file connects them to the game.
   - Námskort (a button in the workshop, top right): the map – a holo
     panel with the chapter's stations on a glowing circuit line, a
     tick on every lesson he finished, the next one glowing gold. A tap
     on a station shows its name and "Byrja" (and, once finished,
     "Hvers vegna?" again).
   - Byrja: behind the wipe the stage is set (src/learn/stage.js) –
     Hannes's robot lent to the workbench, or his own; the build screen,
     wiring or the test hall opens – and Hannes says the hook. A lesson
     with a guess asks it first on a card with two big pictures.
   - The lesson bar (round buttons, top right where Námskort was): 💡
     (the next hint), Næsta (skip to the next lesson) and Hætta (stop).
     Nothing is lost: his robot comes back as it was, the lesson can be
     started again any time.
   - Done: Hannes says the idea; the bar offers "Hvers vegna?" (the card:
     a small looping drawing, two short lines, Orð dagsins, and how his
     guess went) and "Búið" (back to the map, with its new tick).
   - The hall (src/scenes/testdrive.js teach): the lesson's toys are set
     out and its check gets a look after every physics step.
   What he did goes to his progress (state.learning, saved) and a
   finished lesson to Námsferill (diary.lesson). No scores, no timers,
   nothing locked (P11): every lesson of a chapter is open.
   Everything is DOM + SVG + CSS (course.css).
   --------------------------------------------------------------- */
import { T } from '../text/is.js';
import { iconSvg } from './icons.js';
import { play } from '../core/sound.js';
import { diary } from '../core/diary.js';
import { dayOf } from '../core/learn.js';
import { CHAPTERS, LESSONS, bandFor, nextLesson } from '../learn/course.js';
import { createLesson } from '../learn/engine.js';
import { lessonRobot, BORROW } from '../learn/stage.js';
import { started, finished, skipped, isDone } from '../learn/progress.js';
import { buildRobot } from '../parts/build.js';
import { robotFacts } from '../workshop/facts.js';

const W = T.lessons;
const NUDGE_MS = 45000;                  // the 💡 glows after this long without a step forward (LEARNING §5: ~45 s idle)

/** A button's inside: an icon and a word. */
const label = (icon, word) => `${iconSvg(icon)}<span>${word}</span>`;

/*
 * The guess cards' pictures (100 × 80, the hologram's lines): what each choice looks like – never a hint at the answer.
 * out: a servo with its arm straight out of the top ring; side: the arm on the ring on its side; stays: a robot holding
 * a crate up on a long arm, standing; tips: the same robot lying on its side with the crate.
 */
const SERVO = '<rect x="30" y="38" width="40" height="30" rx="6"/><ellipse cx="50" cy="38" rx="14" ry="4"/><circle class="gold" cx="70" cy="53" r="5"/>';
const CAR = '<rect x="14" y="44" width="40" height="16" rx="5"/><circle class="f" cx="22" cy="64" r="6"/><circle class="f" cx="46" cy="64" r="6"/><rect x="24" y="30" width="20" height="14" rx="4"/>';
const PICTURES = {
  out: `${SERVO}<rect class="gold f" x="46" y="6" width="8" height="32" rx="3"/>`,
  side: `${SERVO}<rect class="gold f" x="72" y="20" width="8" height="34" rx="3" transform="rotate(30 76 53)"/>`,
  stays: `${CAR}<path class="gold" d="M44 37L80 18"/><rect class="gold" x="74" y="6" width="14" height="14" rx="2"/><path d="M4 71h92"/>`,
  tips: '<rect x="46" y="27" width="16" height="40" rx="5"/><circle class="f" cx="68" cy="35" r="6"/><circle class="f" cx="68" cy="59" r="6"/><rect x="32" y="37" width="14" height="20" rx="4"/><path class="gold" d="M38 62L20 59"/><rect class="gold" x="6" y="57" width="14" height="14" rx="2"/><path d="M4 71h92"/><path class="gold" d="M80 18q8 6 4 16M86 12q12 10 6 24"/>',
};

/*
 * The Hvers vegna card's drawings (200 × 120, looping by themselves in course.css; still with calm motion): each shows
 * its lesson's one idea without words.
 */
const ANIMS = {
  // a part comes down onto a glowing ring, clicks, lifts off and comes back
  snap: '<ellipse class="w-ring" cx="100" cy="92" rx="34" ry="9"/><g class="w-drop"><rect x="78" y="40" width="44" height="34" rx="8"/><circle class="f" cx="100" cy="57" r="6"/></g><path class="w-flash gold" d="M58 92h-14M156 92h-14M100 110v8"/>',
  // a door swings round its hinge, and beside it an arm swings round a servo's axis the same way
  hinge: '<path class="gold dash" d="M40 14v96"/><rect class="w-door" x="40" y="20" width="44" height="84" rx="3"/><circle cx="146" cy="78" r="16"/><circle class="gold f" cx="146" cy="78" r="5"/><g class="w-arm"><rect class="gold" x="141" y="22" width="10" height="56" rx="4"/></g>',
  // two fingers close across a pin, then lift it
  grip: '<g class="w-lift"><rect x="92" y="34" width="16" height="66" rx="8"/><g class="w-left"><path class="gold thick" d="M70 30v40l14 8"/></g><g class="w-right"><path class="gold thick" d="M130 30v40l-14 8"/></g><path d="M70 30h60M100 30V8"/></g><path d="M20 108h160"/>',
  // power runs from the battery along the wire into the servo, which turns
  pulse: '<rect x="14" y="44" width="46" height="30" rx="6"/><path class="f" d="M40 50l-8 9h6l-3 8 9-10h-6Z"/><path class="w-wire" d="M60 59C100 59 110 90 140 80"/><path class="w-run gold" d="M60 59C100 59 110 90 140 80"/><circle cx="156" cy="76" r="16"/><g class="w-turn"><rect class="gold" x="152" y="34" width="8" height="42" rx="3"/></g>',
  // a seesaw: a weight slides out on one side and tips it; a weight on the other side brings it level
  seesaw: '<path class="f" d="M100 92l-14 22h28Z"/><g class="w-plank"><rect x="20" y="84" width="160" height="8" rx="4"/><rect class="gold w-load" x="132" y="64" width="20" height="20" rx="3"/><rect class="w-weight" x="36" y="64" width="20" height="20" rx="3"/></g>',
  // four things he learned click together: a servo, an arm, a wire and a balance – and a star
  combine: '<g class="w-in w-1"><circle cx="40" cy="40" r="14"/></g><g class="w-in w-2"><rect x="146" y="26" width="10" height="34" rx="4"/></g><g class="w-in w-3"><path d="M30 88q20-16 40 0"/></g><g class="w-in w-4"><path d="M140 96l14-20 14 20Z"/></g><path class="gold f w-star" d="M100 34l7 16 17 1-13 11 4 17-15-9-15 9 4-17-13-11 17-1Z"/>',
};

/**
 * Build the course's screens and wire them up. game: { state, persist() }; bench: the workbench; hannes: the helper;
 * modes: one workshop mode at a time; build, wiring: the build screen and wiring mode (each with open()); place():
 * where he is ('shop' or 'hall'); go(name, whileCovered): go to a place (whileCovered runs behind the wipe); cover(name,
 * fn): the wipe with a name over the screen while fn runs; again(): build the hall's test drive again with the robot
 * on the workbench (a kit lent in the hall). Returns { active, hall(), left(), explain() } (see each).
 * @param {{ game: Game, bench: Bench, hannes: any, modes: Modes, build: { open(): void }, wiring: { open(): void },
 *   place: () => string, go: (name: string, whileCovered?: () => void) => Promise<void>,
 *   cover: (name: string, fn: () => void) => Promise<void>, again: () => Promise<void> }} options
 */
export function createCourse({ game, bench, hannes, modes, build, wiring, place, go, cover, again }) {
  /** His progress in the save (read each time: an imported backup replaces the state). */
  const learning = () => game.state.learning;
  const openButton = Object.assign(document.createElement('button'), { id: 'courseOpen', innerHTML: label('course', W.map) });
  const map = Object.assign(document.createElement('section'), { id: 'course', className: 'panel', hidden: true });
  const bar = Object.assign(document.createElement('div'), { id: 'lessonBar', hidden: true });
  const guessCard = Object.assign(document.createElement('section'), { id: 'lessonGuess', className: 'panel', hidden: true });
  const whyCard = Object.assign(document.createElement('section'), { id: 'lessonWhy', className: 'panel', hidden: true });
  document.getElementById('gear').before(openButton, map, bar, guessCard, whyCard);

  /** @type {ReturnType<typeof createLesson> | null} */
  let lesson = null;
  /** @type {LessonRecord | null} */
  let record = null;
  let picked = '';                         // the station chosen on the map
  let nudge = 0;                           // the timer that makes the 💡 glow
  let before = bench.robot;                // the robot on the workbench before its last build (for the checks)

  /** Hannes says a lesson's line – loud: the lesson is what he chose, so he hears it even from a calm Hannes. */
  const say = (level, key, options = {}) => hannes.say(level, key, { ...options, loud: true });

  /* ---- the map ---- */

  /** Draw the map: per chapter its name and stations, ticks on finished lessons, the next one gold, the chosen one lit. */
  function drawMap() {
    /** True once he finished lesson id. */
    const done = id => isDone(learning(), id);
    map.innerHTML = `<div class="c-head"><h2>${iconSvg('course')}${W.mapTitle}</h2><button class="panel-x" aria-label="${W.stop}">${iconSvg('close')}</button></div>`
      + CHAPTERS.map(c => {
        const next = c.lessons.find(l => !done(l.id));
        return `<div class="c-chapter"><b>${W.chapters[c.id].name}</b><small>${W.chapters[c.id].intro}</small></div>
          <div class="c-line">${c.lessons.map((l, i) => {
            const last = i === c.lessons.length - 1, cls = [done(l.id) && 'done', l === next && 'next', l.id === picked && 'picked', last && 'final'].filter(Boolean).join(' ');
            return `<button class="c-station ${cls}" data-lesson="${l.id}" aria-label="${W[l.id].title}">${iconSvg(l.icon)}<span>S${i + 1}</span>${done(l.id) ? `<i>${iconSvg('done')}</i>` : ''}</button>`;
          }).join('')}</div>`;
      }).join('')
      + (picked ? card(picked) : `<p class="c-pick">${iconSvg('up')}</p>`);
  }

  /** The chosen station's card: its name (and "Lokaverk" for a chapter's last), Byrja, and Hvers vegna? once finished. */
  function card(id) {
    const l = LESSONS.get(id), chapter = CHAPTERS.find(c => c.id === l.chapter), last = chapter.lessons.at(-1) === l;
    return `<div class="c-card"><div class="c-title">${iconSvg(l.icon)}<div>${last ? `<small>${W.final}</small>` : ''}<b>${W[id].title}</b></div></div>
      <div class="c-buttons">${isDone(learning(), id) ? `<button id="lessonWhyOpen">${label('unknown', W.why)}</button>` : ''}
      <button id="lessonGo" class="big">${label('right', W.start)}</button></div></div>`;
  }

  /** Open or close the map (a workshop mode of its own: other modes close). @param {boolean} on */
  function showMap(on) {
    if (on) { modes.opened('course', () => showMap(false)); picked = ''; drawMap(); } else modes.closed('course');
    map.hidden = !on;
    openButton.setAttribute('aria-pressed', String(on));
  }

  map.addEventListener('click', e => {
    const el = /** @type {HTMLElement} */ (e.target), station = /** @type {HTMLElement | null} */ (el.closest('[data-lesson]'));
    if (el.closest('.panel-x')) { play('blip'); showMap(false); return; }
    if (station) { play('blip'); picked = station.dataset.lesson; drawMap(); return; }
    if (el.closest('#lessonGo')) { play('success'); begin(picked); return; }
    if (el.closest('#lessonWhyOpen')) { play('blip'); showWhy(LESSONS.get(picked), null); }
  });
  openButton.addEventListener('click', () => { play('blip'); showMap(map.hidden); });

  /* ---- a lesson ---- */

  /**
   * Start lesson `id`: the map closes; behind the wipe (with the lesson's name) the robot is lent or his own stays, the
   * place opens; then Hannes says the hook and, for a lesson with a guess, the guess card comes.
   * @param {string} id
   */
  async function begin(id) {
    const l = LESSONS.get(id);
    showMap(false);
    record = l;
    started(learning(), id);
    game.persist();
    lesson = createLesson({
      lesson: l, band: bandFor(l, learning().bands), say,
      act: ({ borrow }) => lend(BORROW[borrow]),
      unasked: () => game.state.help.level !== 'little' && !game.state.help.rest,
      onDone: done,
    });
    const stage = lesson.record.stage;                  // (its band's stage)
    const { robot, lent } = lessonRobot(stage, bench.robot, r => buildRobot(r, () => {}));
    /** Behind the wipe: the lesson's robot on the pad, the place's screen open. */
    const set = () => {
      modes.close();
      if (lent) bench.lend(robot);
      if (stage.place === 'build') build.open();
      if (stage.place === 'wires') wiring.open();
    };
    document.body.dataset.lesson = id;
    if (stage.place === 'hall') await go('hall', set); else await cover(W[id].title, set);
    showBar();
    lesson.begin();
    if (lesson.phase === 'guess') showGuess();
    restartNudge();
  }

  /** A borrowed kit (src/learn/stage.js BORROW) goes onto the lent robot; in the hall the test drive is made again with it. */
  async function lend(kit) {
    bench.change(kit(bench.robot));
    if (place() === 'hall') await again();
  }

  /** The check saw it done: saved, told to Námsferill, the bar offers the why card. @param {LessonResult} result */
  function done(result) {
    finished(learning(), record.id, dayOf(new Date()));
    game.persist();
    diary.lesson(record.idea, record.id, result);
    play('success');
    clearTimeout(nudge);
    showBar();
  }

  /**
   * End the lesson (Búið, Hætta, Næsta): his own robot back on the pad (behind the wipe), back in the workshop; then
   * `then` – the map, the next lesson, or nothing.
   * @param {(() => void) | null} [then]
   */
  async function end(then = null) {
    const lent = bench.lent;
    lesson = null;
    clearTimeout(nudge);
    bar.hidden = guessCard.hidden = whyCard.hidden = true;
    delete document.body.dataset.lesson;
    hannes.hide();
    /** Behind the wipe: the lesson's screen closes, his robot comes back. */
    const back = () => { modes.close(); if (lent) bench.lend(null); };
    if (place() === 'hall') await go('shop', back); else if (lent) await cover('', back); else back();
    then?.();
  }

  /**
   * Draw the lesson bar (round icon buttons, top right beside the magnifier): while it runs 💡 Næsta Hætta; once done
   * Hvers vegna? (glowing) and Flott (back to the map).
   */
  function showBar() {
    /** One round button of the bar. */
    const button = (act, icon, word, cls = '') => `<button data-act="${act}" class="${cls}" aria-label="${word}">${iconSvg(icon)}</button>`;
    bar.hidden = false;
    bar.innerHTML = lesson.phase === 'done'
      ? button('why', 'unknown', W.why, 'gold') + button('finish', 'done', W.ok)
      : button('hint', 'bulb', W.hint) + button('skip', 'next', W.skip) + button('stop', 'close', W.stop);
  }

  bar.addEventListener('click', e => {
    const act = /** @type {HTMLElement} */ (e.target).closest('[data-act]')?.getAttribute('data-act');
    if (!act || !lesson) return;
    play('blip');
    if (act === 'hint') { lesson.hint(); restartNudge(); }
    if (act === 'why') showWhy(record, lesson);
    if (act === 'finish') end(() => showMap(true));
    if (act === 'stop') end();
    if (act === 'skip') {
      skipped(learning(), record.id);
      game.persist();
      const next = nextLesson(record.id);
      end(next ? () => begin(next.id) : () => showMap(true));
    }
  });

  /** The 💡 glows after a while without a step forward (it never says anything by itself). */
  function restartNudge() {
    clearTimeout(nudge);
    bar.querySelector('[data-act=hint]')?.classList.remove('nudge');
    nudge = window.setTimeout(() => bar.querySelector('[data-act=hint]')?.classList.add('nudge'), NUDGE_MS);
  }

  /** The guess card: the question and a big picture button per choice. */
  function showGuess() {
    const id = record.id;
    guessCard.innerHTML = `<h2>${W.guess}</h2><p>${W[id].ask}</p><div class="l-choices">${record.predict.choose.map(c =>
      `<button data-choice="${c}"><svg class="l-pic" viewBox="0 0 100 80" aria-hidden="true">${PICTURES[c]}</svg><span>${W[id].choices[c]}</span></button>`).join('')}</div>`;
    guessCard.hidden = false;
  }

  guessCard.addEventListener('click', e => {
    const choice = /** @type {HTMLElement} */ (e.target).closest('[data-choice]')?.getAttribute('data-choice');
    if (!choice || !lesson) return;
    play('blip');
    lesson.choose(choice);
    guessCard.hidden = true;
  });

  /**
   * The Hvers vegna card of lesson `l`: its drawing, its two lines, Orð dagsins – and, after a lesson with a guess just
   * played (`played`), how the guess went (never "wrong": a surprise means we know more).
   * @param {LessonRecord} l
   * @param {ReturnType<typeof createLesson> | null} played
   */
  function showWhy(l, played) {
    const w = W[l.id], guess = played?.record.predict && played.guess ? `<p class="l-guess">${played.guessed ? W.guessRight : W.guessNew}</p>` : '';
    whyCard.innerHTML = `<svg class="l-anim w-${l.why.anim}" viewBox="0 0 200 120" aria-hidden="true">${ANIMS[l.why.anim]}</svg>
      <div class="l-why"><h2>${W.why}</h2><p>${w.why[0]}</p><p>${w.why[1]}</p>${guess}
      <p class="l-word"><small>${W.word}</small><b>${w.word}</b></p></div>
      <button class="big" data-act="ok">${label('done', W.ok)}</button>`;
    whyCard.hidden = false;
  }

  whyCard.addEventListener('click', e => {
    if (!/** @type {HTMLElement} */ (e.target).closest('[data-act=ok]')) return;
    play('blip');
    whyCard.hidden = true;
  });

  // every build of the robot on the workbench is a change the lesson's check hears (with the robot's facts)
  bench.onChange((built, why) => {
    lesson?.edit({ why, before, after: built.robot, facts: robotFacts(built) });
    if (lesson && why !== 'show') restartNudge();          // he is doing something: the 💡 waits again
    before = built.robot;
  });

  return /** @satisfies {Sealed} */ ({
    /** True while a lesson runs. */
    get active() { return lesson !== null; },
    /**
     * He goes into the test hall: what watches it there (testdrive.js teach) – the lesson's toys and its check, as a new
     * visit – or null without a lesson.
     */
    hall() {
      if (!lesson) return null;
      lesson.visit();
      return { toys: lesson.record.stage.toys ?? [], see: look => lesson?.see(look) };
    },
    /** He left the hall: a visit that didn't do it may bring the next hint (his help allowing). */
    left() { lesson?.left(); },
    /** What Hannes says when asked during a lesson: its hook again (else null). @returns {Said | null} */
    explain() { return lesson ? { level: 'info', key: lesson.key('hook'), icon: record.icon, fresh: true } : null; },
  });
}
