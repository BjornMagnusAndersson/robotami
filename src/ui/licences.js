// @ts-check
/* ---------------------------------------------------------------
   Leyfi – the licences page, opened from the grown-up menu (src/ui/
   menu.js, behind its gate). The game ships code and fonts others
   made (three.js, Rapier, the five fonts); this page shows each one's
   name, what it does in the game, version, licence and home page, and
   the full licence text. The build copies the texts from the packages
   in node_modules into licences.json (tools/build.mjs), so they stay
   current; the page fetches that file the first time it opens (the
   offline copy keeps it). The X in the corner goes back to the menu.
   The texts are wrapped by hand at about 80 letters. On an iPad they
   show just so; on a phone that line is too long, so the line breaks
   inside a paragraph are marked (.lc-soft) and phone.css lets them run
   on as spaces – the words then wrap at the phone's edge (B-058).
   --------------------------------------------------------------- */
import { T } from '../text/is.js';
import { iconSvg } from './icons.js';

const L = T.licences;

/** An element with this tag, class and text (text, so nothing in a licence is read as HTML). */
function el(tag, className, text = '') {
  return Object.assign(document.createElement(tag), { className, textContent: text });
}

const SOFT = 50;                                          // a line this long was wrapped by its author at the margin: it may run on
const ITEM = /^\s*(\(?[a-z0-9]{1,3}[.)]|[-*•])\s/i;        // a line that starts a list item ("(a) ", "1. ", "- ") keeps its own line

/**
 * A licence text as it is (a <pre>), with every line break that only wrapped a long line at the margin in its own
 * .lc-soft span (the break and the next line's indent): phone.css turns those into spaces, an iPad shows them as breaks.
 */
function licenceText(text) {
  const pre = el('pre', '');
  const lines = text.split('\n');
  let run = lines[0];                                     // plain text not yet put on the page
  for (const [i, line] of lines.slice(1).entries()) {
    if (lines[i].trim().length >= SOFT && line.trim() && !ITEM.test(line)) {
      const indent = line.length - line.trimStart().length;
      pre.append(run, el('span', 'lc-soft', '\n' + line.slice(0, indent)));
      run = line.slice(indent);
    } else run += '\n' + line;
  }
  pre.append(run);
  return pre;
}

/**
 * Make the licences page (hidden) and put it in the page, after the menu. onClose() runs when its X is tapped (back to
 * the menu). Returns { open() }.
 * @param {{ onClose: () => void }} options
 */
export function createLicences({ onClose }) {
  const panel = Object.assign(document.createElement('section'), { id: 'licences', className: 'panel', hidden: true });
  const close = Object.assign(document.createElement('button'), { className: 'panel-x', innerHTML: iconSvg('close') });
  close.setAttribute('aria-label', T.menuClose);
  const list = el('div', 'lc-list');
  panel.append(close, el('h2', '', T.licencesTitle), el('p', '', T.licencesOwner), el('p', 'small', T.licencesAbout), list);
  document.getElementById('menu').after(panel);
  close.addEventListener('click', () => { panel.hidden = true; onClose(); });
  let loaded = false;                                     // the texts are on the page (fetched once)

  /**
   * Fetch licences.json and put one entry per package on the page: its name and what it does, the version, licence and
   * home page, and its full text. If the file can't be had (offline before it was stored), a line says so and the
   * error log notes it (RA-A06); the next open tries again.
   */
  async function load() {
    try {
      const response = await fetch('licences.json');
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      /** @type {{ name: string, use: string, version: string, licence: string, home: string, text: string }[]} */
      const entries = await response.json();
      list.replaceChildren(...entries.map(e => {
        const entry = el('section', 'lc-entry');
        entry.append(el('h3', '', `${e.name} – ${L.uses[e.use] ?? ''}`), el('p', 'small', `${T.version} ${e.version} · ${e.licence} · ${e.home}`), licenceText(e.text));
        return entry;
      }));
      loaded = true;
    } catch (err) {
      RA.report('RA-A06', 'licences.json', err);
      list.replaceChildren(el('p', '', L.missing));
    }
  }

  return {
    /** Show the page, at its top; the texts are fetched the first time. */
    open() {
      panel.hidden = false;
      panel.scrollTop = 0;
      if (!loaded) load();
    },
  };
}
