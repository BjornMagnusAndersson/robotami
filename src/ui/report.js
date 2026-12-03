// @ts-check
/* ---------------------------------------------------------------
   Námsferill – the parents' learning report (D-080, D-082), opened
   from the grown-up menu (src/ui/menu.js, behind its gate). Three
   tabs: Dagur, Vika, Mánuður, each with ‹ › to step back and forward.
   - Dagur: the story (what he figured out, strongest first), the ring
     of time per room, four tiles, "Það besta í dag", "Var að glíma
     við", "Spurðu hann", where it showed, the hints line, "Sýna allt"
     (the day's raw notes, while kept).
   - Vika: minutes per day with a gold dot per fix, Lærði / Glímdi við
     / Prófaði, the areas per day, the ideas that moved.
   - Mánuður: minutes per week, a few sentences (only what the data
     shows), the areas per week, the idea map, what the game can't see,
     and "Sýna allt" with saving the diary as a file and clearing it.
   The words and numbers come from src/core/report.js; this file only
   draws them: plain HTML and SVG drawn here (no library), targets of
   72 px or more, no hover. Nothing here changes the diary except the
   clear button (a second tap within 4 s confirms).
   --------------------------------------------------------------- */
import { T } from '../text/is.js';
import { diary, diaryFile } from '../core/diary.js';
import { dayView, weekView, monthView, addDays, fill } from '../core/report.js';
import { dayOf } from '../core/learn.js';

const R = T.report;
const SURE_MS = 4000;                          // the clear button asks "sure?" for this long
const VIEWS = ['day', 'week', 'month'];
const STEP = { week: 7, month: 28 };           // how far ‹ › go in the week and month views (the day view goes from played day to played day)

/** Text made safe for HTML, with **bold** parts as <strong>. @param {string | number} s */
const html = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');

/** A card: an optional heading and its inside. kind: '' · 'gold' · 'amber' · 'cyan'. */
const card = (kind, title, inside) => `<section class="rp-card ${kind}">${title ? `<h3>${html(title)}</h3>` : ''}${inside}</section>`;

/** Three stage pips (met, solved, known) filled up to `stage` (-1: none); gold when known. */
const pips = stage => `<span class="rp-pips${stage === 2 ? ' gold' : ''}" aria-hidden="true">${[0, 1, 2].map(i => `<i${i <= stage ? ' class="f"' : ''}></i>`).join('')}</span>`;

/**
 * The ring of minutes per room: one arc per room, in the room's colour, the total in the middle; the legend beside it.
 * @param {ReturnType<typeof dayView>['ring']} ring
 * @param {number} total
 */
function ringOf(ring, total) {
  const r = 60, round = 2 * Math.PI * r, gap = ring.length > 1 ? 3 : 0;
  let at = 0;
  const arcs = ring.map(({ room, name, min }) => {
    const len = (min / total) * round, arc = `<circle cx="75" cy="75" r="${r}" class="rp-r-${room}" stroke-dasharray="${Math.max(0.5, len - gap).toFixed(1)} ${round}" stroke-dashoffset="${(-at).toFixed(1)}"><title>${html(name)} ${min}</title></circle>`;
    at += len;
    return arc;
  });
  const label = ring.map(x => `${x.name} ${x.min}`).join(', ');
  return `<div class="rp-ringbox"><svg viewBox="0 0 150 150" role="img" aria-label="${html(`${total} ${R.minutes}: ${label}`)}">
<g transform="rotate(-90 75 75)" fill="none" stroke-width="20">${arcs.join('')}</g>
<text x="75" y="80" text-anchor="middle" class="rp-big">${total}</text><text x="75" y="100" text-anchor="middle" class="rp-soft">${html(R.minutes)}</text></svg>
<ul class="rp-legend">${ring.map(x => `<li><i class="rp-r-${x.room}"></i>${html(x.name)}<b>${x.min}</b></li>`).join('')}</ul></div>`;
}

/** The day view (see dayView in src/core/report.js). @param {ReturnType<typeof dayView>} v @param {boolean} isToday */
function dayHtml(v, isToday) {
  const raw = v.raw.length ? `<details class="rp-all"><summary>${html(R.all)}</summary><pre>${html(v.raw.join('\n'))}</pre></details>` : '';
  if (v.none) return card('', '', `<p class="rp-soft">${html(R.none)}</p>`) + raw;
  return [
    card('cyan rp-story', isToday ? R.today : R.thatDay, v.story.map(p => `<p>${html(p)}</p>`).join('')),
    v.total ? card('', R.time, ringOf(v.ring, v.total)) : '',
    `<div class="rp-tiles">${v.tiles.map(([n, word], i) => `<div class="rp-tile${i === 0 ? ' gold' : ''}"><b>${n}</b><span>${html(word)}</span></div>`).join('')}</div>`,
    v.best ? card('gold', R.best, `<p>${html(v.best.text)}</p><p class="rp-tags"><span class="rp-tag g">${html(v.best.idea)}</span>${v.best.tags.map(t => `<span class="rp-tag">${html(t)}</span>`).join('')}</p>`) : '',
    v.hard.length ? card('amber', R.hard, `<ol class="rp-hard">${v.hard.map(h => `<li>${html(h.text)}${h.tries ? ` <em>${html(h.tries)}</em>` : ''}${h.end ? ` <span class="${h.ok ? 'rp-ok' : 'rp-open'}">${html(h.end)}</span>` : ''}</li>`).join('')}</ol>`) : '',
    v.ask ? card('cyan', R.ask, `<p class="rp-ask">${html(v.ask.q)}</p><p class="rp-soft">${html(v.ask.note)}</p>`) : '',
    v.areas.length || v.hints ? card('', R.seen, `<p class="rp-tags">${v.areas.map(([name, n]) => `<span class="rp-tag">${html(name)} · ${n}</span>`).join('')}</p>${v.hints ? `<p class="rp-soft">${html(v.hints)}</p>` : ''}`) : '',
    raw,
  ].join('');
}

/**
 * The week's bars: minutes per day (the day shown brighter), a gold dot per fix, a dashed line at 30 and 60 minutes.
 * @param {ReturnType<typeof weekView>['bars']} bars
 */
function barsOf(bars) {
  const top = Math.max(60, ...bars.map(b => b.min)), h = 96, base = 112, w = 28;
  /** The height on the drawing of m minutes. */
  const y = m => base - (m / top) * h;
  const lines = [30, 60].filter(m => m <= top).map(m => `<line x1="0" x2="316" y1="${y(m)}" y2="${y(m)}" class="rp-grid"/><text x="314" y="${y(m) - 4}" text-anchor="end" class="rp-axis">${m === 60 ? `60 ${R.min.replace('{m} ', '')}` : m}</text>`);
  const cols = bars.map((b, i) => {
    const x = 12 + i * 44, dots = Array.from({ length: Math.min(b.dots, 3) }, (_, k) => `<circle cx="${x + w / 2 + (k - (Math.min(b.dots, 3) - 1) / 2) * 11}" cy="${y(b.min) - 10}" r="5" class="rp-dot"/>`).join('');
    return (b.min ? `<path class="rp-bar${b.now ? ' now' : ''}" d="M${x},${base}V${y(b.min) + 4}Q${x},${y(b.min)} ${x + 4},${y(b.min)}H${x + w - 4}Q${x + w},${y(b.min)} ${x + w},${y(b.min) + 4}V${base}Z"><title>${html(b.short)} ${b.min}</title></path>` : '') + dots;
  });
  const label = bars.map(b => `${b.short} ${b.min}`).join(', ');
  return `<svg viewBox="0 0 316 120" role="img" aria-label="${html(label)}">${lines.join('')}${cols.join('')}<line x1="0" x2="316" y1="${base + 0.5}" y2="${base + 0.5}" class="rp-base"/></svg>
<div class="rp-daytable">${bars.map(b => `<div${b.now ? ' class="now"' : ''}><b>${html(b.short)}</b>${b.min || '–'}</div>`).join('')}</div>`;
}

/** The week view (see weekView in src/core/report.js). @param {ReturnType<typeof weekView>} v */
function weekHtml(v) {
  /** @type {[string, string[]][]} */
  const three = [[R.learned, v.learned], [R.struggled, v.struggled], [R.triedWeek, v.tried]];
  return [
    card('rp-bars', fill(R.perDay, { total: v.total }), barsOf(v.bars)),
    card('cyan', R.week, `<dl class="rp-three">${three.map(([t, lines]) => `<dt>${html(t)}</dt><dd>${lines.length ? lines.map(html).join(' ') : html(R.nothing)}</dd>`).join('')}</dl>`),
    v.areas.length ? card('', R.where, `<div class="rp-grid7"><span></span>${v.bars.map(b => `<span class="h">${html(b.letter)}</span>`).join('')}${v.areas.map(a => `<span class="n">${html(a.name)}</span>${a.perDay.map(n => `<span class="rp-dots">${'<i></i>'.repeat(Math.min(n, 4))}</span>`).join('')}`).join('')}</div>`) : '',
    v.moved.length ? card('', R.moved, `<ul class="rp-moved">${v.moved.map(m => `<li>${pips(m.stage)}<b>${html(m.name)}</b> – <small>${html(m.note)}</small></li>`).join('')}</ul>`) : '',
  ].join('');
}

/**
 * Columns for a few numbers in an SVG of width × height (the page allows no inline styles): the last one brighter,
 * `gap` between them, the numbers over them when `labels` are given (a little room is left for them).
 * @param {number[]} values
 * @param {number} width
 * @param {number} height
 * @param {number} gap
 * @param {(string | number)[]} [labels]
 */
function columns(values, width, height, gap, labels) {
  const top = Math.max(1, ...values), room = labels ? 20 : 0, w = (width - gap * (values.length - 1)) / values.length;
  const bars = values.map((n, i) => {
    const h = Math.max(2, (n / top) * (height - room)), x = i * (w + gap);
    return `<rect x="${x.toFixed(1)}" y="${(height - h).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="3" class="rp-col${i === values.length - 1 ? ' now' : ''}"/>`
      + (labels ? `<text x="${(x + w / 2).toFixed(1)}" y="${(height - h - 6).toFixed(1)}" text-anchor="middle" class="rp-num">${html(labels[i])}</text>` : '');
  });
  return `<svg class="rp-cols" viewBox="0 0 ${width} ${height}" role="img" aria-label="${html(values.join(', '))}">${bars.join('')}</svg>`;
}

/** The month view (see monthView in src/core/report.js), with the diary's own buttons under "Sýna allt". @param {ReturnType<typeof monthView>} v */
function monthHtml(v) {
  return [
    card('rp-bars', R.perWeek, columns(v.weeks.map(w => w.min), 632, 150, 24, v.weeks.map(w => w.min)) + `<div class="rp-wklab">${v.weeks.map(w => `<span>${html(w.label)}</span>`).join('')}</div>`),
    card('cyan', R.month, v.summary.map(p => `<p>${html(p)}</p>`).join('')),
    v.areas.length ? card('', R.areasTitle, v.areas.map(a => {
      return `<div class="rp-area"><div class="rp-area-top"><div class="name">${html(a.name)}<small>${html(a.sub)}</small></div>
${columns(a.perWeek, 68, 38, 4)}</div>${a.text ? `<p>${html(a.text)}</p>` : ''}</div>`;
    }).join('') + `<p class="rp-later">${html(R.laterAreas)}</p>`) : '',
    card('', R.ideasTitle, `<table class="rp-ideas">${v.ideas.map(i => `<tr${i.stage < 0 ? ' class="wait"' : ''}><td>${pips(i.stage)}</td><td>${html(i.name)}<small>${html(i.dates || i.waits || R.stages[0] + ' –')}</small></td></tr>`).join('')}</table><p class="rp-soft">${html(R.stages.join(' · '))}</p>`),
    card('amber', R.unseen, `<p>${html(R.unseenText)}</p>`),
    `<details class="rp-all"><summary>${html(R.all)}</summary><p class="rp-soft">${html(R.allMonth)}</p><div class="row"><button id="diarySave">${html(T.diarySave)}</button><button id="diaryClear">${html(T.diaryClear)}</button></div></details>`,
  ].join('');
}

/**
 * Make the report's panel (hidden) and put it in the page. toast(text) shows a short message; download(text, name)
 * hands the grown-up a file; onClose() runs when it closes (back to the menu). Returns { open() }.
 * @param {{ toast: (text: string) => void, download: (text: string, name: string) => void, onClose: () => void }} options
 */
export function createReport({ toast, download, onClose }) {
  const panel = Object.assign(document.createElement('section'), { id: 'report', className: 'panel', hidden: true });
  panel.innerHTML = `<div class="rp-wrap"><header class="rp-head"><div><h2>${html(R.title)}</h2><p class="rp-soft">${html(R.sub)}</p></div><button class="rp-close">${html(R.close)}</button></header>
<nav class="rp-tabs" role="tablist">${VIEWS.map((v, i) => `<button role="tab" data-view="${v}">${html(R.tabs[i])}</button>`).join('')}</nav>
<div class="rp-nav"><button data-go="-1" aria-label="${html(R.earlier)}">‹</button><b></b><button data-go="1" aria-label="${html(R.later)}">›</button></div>
<div class="rp-body"></div><p class="rp-footer">${html(R.footer)}</p></div>`;
  document.getElementById('menu').after(panel);
  const body = panel.querySelector('.rp-body'), title = panel.querySelector('.rp-nav b');
  let view = 'day', at = '', today = '', played = [], first = '', sureTimer = 0;   // first: the oldest day kept (a week line's Monday, or a played day)
  /** @type {DiaryBook} */
  let book = null;

  /** Draw the chosen view for the chosen day, and mark the tab and the ‹ › that can go somewhere. */
  function draw() {
    let v;
    if (view === 'day') { v = dayView(book, at); body.innerHTML = dayHtml(v, at === today); title.textContent = v.title; }
    else if (view === 'week') { v = weekView(book, at, today); body.innerHTML = weekHtml(v); title.textContent = v.title; }
    else { v = monthView(book, at); body.innerHTML = monthHtml(v); title.textContent = v.title; }
    for (const b of panel.querySelectorAll('[data-view]')) b.setAttribute('aria-selected', String(b.dataset.view === view));
    for (const b of panel.querySelectorAll('[data-go]')) /** @type {HTMLButtonElement} */ (b).disabled = !target(Number(b.dataset.go));
    panel.dataset.view = view;
    panel.scrollTop = 0;
  }

  /** Where ‹ (-1) or › (1) goes from here: the played day before or after (day view), a week or 4 weeks; '' = nowhere. */
  function target(way) {
    if (view === 'day') return (way < 0 ? played.filter(d => d < at).at(-1) : played.find(d => d > at)) ?? '';
    const next = addDays(at, way * STEP[view]);
    return next > today || addDays(next, STEP[view]) < first ? '' : next;
  }

  /** Put the clear button back to its own word (the "sure?" has passed, or it was done). */
  function unsure() {
    clearTimeout(sureTimer);
    const clear = panel.querySelector('#diaryClear');
    if (!clear) return;
    clear.textContent = T.diaryClear;
    delete clear.dataset.sure;
  }

  panel.addEventListener('click', e => {
    const b = /** @type {HTMLElement} */ (e.target).closest('button');
    if (!b) return;
    if (b.classList.contains('rp-close')) { panel.hidden = true; unsure(); onClose(); }
    else if (b.dataset.view) { view = b.dataset.view; draw(); }
    else if (b.dataset.go) { const to = target(Number(b.dataset.go)); if (to) { at = to; draw(); } }
    else if (b.id === 'diarySave') {
      download(diaryFile(diary.book(), diary.old(), RA.version), `robotami-namsferill-${today}.json`);
      toast(T.diary.saved);
    } else if (b.id === 'diaryClear') {
      if (!('sure' in b.dataset)) { b.dataset.sure = ''; b.textContent = T.diary.sure; sureTimer = window.setTimeout(unsure, SURE_MS); return; }
      diary.clear();
      toast(T.diary.cleared);
      book = diary.book();
      draw();
    }
  });

  /** Open the report on today (the time played up to now is noted first), on view `on` (the day at first). */
  function open(on = 'day') {
    diary.pause(); diary.resume();
    book = diary.book();
    today = dayOf(new Date());
    played = book.days.filter(l => l.d <= today && (Object.values(l.min).some(m => m > 0) || l.ep.length)).map(l => l.d);
    if (!played.includes(today)) played.push(today);
    first = book.weeks[0]?.w ?? played[0];
    view = on;
    at = today;
    panel.hidden = false;
    draw();
  }

  return { open };
}
