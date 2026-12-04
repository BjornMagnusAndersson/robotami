// @ts-check
/* ---------------------------------------------------------------
   His progress through the course, in the save (state.learning):
     lessons: { [lesson id]: { t, d, s } }  t = times he started it,
              d = the day he first finished it ('YYYY-MM-DD', '' = not
              yet), s = times he skipped it
     bands:   { [math area]: 1–5 }  his band per area (LEARNING §5;
              none yet = band 1 – the climb comes with later lessons)
     pages:   the lab notebook (Rannsóknabók): one page per guess he
              made in a lesson – [{ l: lesson id, d: day, g: his guess,
              r: what happened (a choice id or a number) }], oldest
              first, the last MAX_PAGES kept
   Nothing here is a score: the course map shows a tick for a finished
   lesson and nothing else (P11). Lesson ids this version doesn't know
   are kept (a save from a newer game). Pure: tested in Node.
   --------------------------------------------------------------- */

const ID = /^[a-z0-9-]{1,40}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_LESSONS = 400;
const MAX_PAGES = 200;
const CHOICE = /^[a-z0-9]{1,12}$/;

/** Progress as a new save has it. @returns {Learning} */
export const freshLearning = () => ({ lessons: {}, bands: {}, pages: [] });

/** A whole number from 0 to 9999 (anything else: 0). */
const count = v => (Number.isFinite(v) && v > 0 ? Math.min(9999, Math.floor(v)) : 0);

/**
 * Progress from whatever a save holds (anything): every lesson entry and band is checked on its own, so a damaged
 * value falls back to its default instead of breaking the game.
 * @param {any} d
 * @returns {Learning}
 */
export function cleanLearning(d) {
  const out = freshLearning();
  if (d === null || typeof d !== 'object' || Array.isArray(d)) return out;
  if (d.lessons && typeof d.lessons === 'object' && !Array.isArray(d.lessons)) {
    for (const [id, e] of Object.entries(d.lessons).slice(0, MAX_LESSONS)) {
      if (!ID.test(id) || !e || typeof e !== 'object') continue;
      out.lessons[id] = { t: count(e.t), d: typeof e.d === 'string' && DAY.test(e.d) ? e.d : '', s: count(e.s) };
    }
  }
  if (Array.isArray(d.pages)) {
    out.pages = d.pages.filter(p => p && ID.test(p.l) && typeof p.d === 'string' && DAY.test(p.d) && CHOICE.test(p.g)
      && ((typeof p.r === 'string' && CHOICE.test(p.r)) || (Number.isInteger(p.r) && p.r >= 0 && p.r <= 9999)))
      .slice(-MAX_PAGES).map(({ l, d: day, g, r }) => ({ l, d: day, g, r }));
  }
  if (d.bands && typeof d.bands === 'object' && !Array.isArray(d.bands)) {
    for (const [area, band] of Object.entries(d.bands).slice(0, 40)) {
      if (ID.test(area) && Number.isInteger(band) && band >= 1 && band <= 5) out.bands[area] = band;
    }
  }
  return out;
}

/** The entry of lesson `id` (made when he first meets it). @param {Learning} learning @param {string} id */
const entryOf = (learning, id) => (learning.lessons[id] ??= { t: 0, d: '', s: 0 });

/** He started lesson `id`. @param {Learning} learning @param {string} id */
export function started(learning, id) { entryOf(learning, id).t++; }

/** He finished lesson `id` on `day` ('YYYY-MM-DD'): the first finish is kept. @param {Learning} learning @param {string} id @param {string} day */
export function finished(learning, id, day) {
  const e = entryOf(learning, id);
  e.d ||= day;
}

/** He skipped lesson `id`. @param {Learning} learning @param {string} id */
export function skipped(learning, id) { entryOf(learning, id).s++; }

/**
 * A page for the notebook: his guess `g` in lesson `l` on day `d` and what happened `r` (only the last MAX_PAGES are
 * kept).
 * @param {Learning} learning
 * @param {Learning['pages'][number]} page
 */
export function noted(learning, page) {
  learning.pages.push(page);
  if (learning.pages.length > MAX_PAGES) learning.pages.shift();
}

/** True once he has finished lesson `id`. @param {Learning} learning @param {string} id */
export const isDone = (learning, id) => !!learning.lessons[id]?.d;
