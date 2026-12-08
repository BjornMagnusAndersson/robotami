// @ts-check
/* ---------------------------------------------------------------
   The lab notebook (Rannsóknabók, LEARNING §4): a page for every guess
   he made in a lesson – what he guessed beside what happened, both as
   pictures (src/ui/guesses.js: a drawing, or that many things drawn as
   a little picture bar), and a mark: a green tick when they matched, a
   gold star "Óvænt!" when they didn't. A guess is never wrong (P2): a
   surprise means we know more. No scores, no reading needed.
   The pages are saved with his progress (state.learning.pages,
   src/learn/progress.js); newest first. The course map opens it, and
   the Hvers vegna card shows the page just written (after several
   tries, what happened is his own tries as picture bars).
   --------------------------------------------------------------- */
import { T } from '../text/is.js';
import { iconSvg } from './icons.js';
import { play } from '../core/sound.js';
import { LESSONS, atBand } from '../learn/course.js';
import { guessedRight, canGuess } from '../learn/engine.js';
import { choicePicture, resultPicture, tallyPicture, pictureSvg } from './guesses.js';

const W = T.lessons;

/**
 * One page of the notebook as HTML: the lesson's icon and name, his guess and what happened side by side, and the
 * mark. The guess is read at the band whose question has that choice (or takes a flag). Empty for a page this version can't draw (a
 * lesson or a choice it doesn't know). tally: the tries just played (src/learn/engine.js), drawn as what happened.
 * @param {Learning['pages'][number]} page
 * @param {number[]} [tally]
 * @param {{ slow: boolean, batteries: number }[]} [marks]  what each bar of the tally was (the snail or the hare, its battery boxes)
 */
export function pageHtml(page, tally = [], marks = []) {
  const l = LESSONS.get(page.l);
  if (!l) return '';
  const record = [l.band, ...Object.keys(l.levels ?? {}).map(Number)].map(b => atBand(l, b)).find(r => r.predict && canGuess(r.predict, page.g));
  if (!record) return '';
  const predict = record.predict, right = guessedRight(record, page.g, page.r);
  return `<article class="nb-page${right ? ' right' : ''}">
    <header>${iconSvg(l.icon)}<b>${W[l.id].title}</b></header>
    <div class="nb-pair">
      <figure>${iconSvg('pencil2')}${pictureSvg(choicePicture(predict, page.g))}<figcaption>${W.notebook.guessed}</figcaption></figure>
      <figure class="seen">${iconSvg('eye')}${pictureSvg(tally.length ? tallyPicture(tally, predict.pictures, marks) : resultPicture(predict, page.r))}<figcaption>${W.notebook.happened}</figcaption></figure>
    </div>
    <p class="nb-mark">${iconSvg(right ? 'check' : 'star')}<span>${right ? W.guessRight : W.guessNew}</span></p>
  </article>`;
}

/**
 * Build the notebook's panel (it lies over the course map). game: { state }. Returns { open() }.
 * @param {{ game: Game }} options
 */
export function createNotebook({ game }) {
  const panel = Object.assign(document.createElement('section'), { id: 'notebook', className: 'panel', hidden: true });
  document.getElementById('gear').before(panel);

  /** Draw the pages, newest first (or the empty book's one line), and show the panel. */
  function open() {
    const pages = [...game.state.learning.pages].reverse().map(page => pageHtml(page)).join('');
    panel.innerHTML = `<div class="c-head"><h2>${iconSvg('book')}${W.notebook.title}</h2><button class="panel-x" aria-label="${W.stop}">${iconSvg('close')}</button></div>
      <div class="nb-pages">${pages || `<p class="nb-empty">${iconSvg('pencil2')}${W.notebook.empty}</p>`}</div>`;
    panel.hidden = false;
  }

  panel.addEventListener('click', e => {
    if (!/** @type {HTMLElement} */ (e.target).closest('.panel-x')) return;
    play('blip');
    panel.hidden = true;
  });

  return /** @satisfies {Sealed} */ ({ open });
}
