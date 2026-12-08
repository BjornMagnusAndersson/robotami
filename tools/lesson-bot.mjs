// @ts-check
/* ---------------------------------------------------------------
   A child's evening, played in the real game: the lessons are started from the course map and followed the way a child
   follows Hannes – each step's line points at one thing (the lesson's own data says what), and the bot taps or holds
   exactly that, nothing else. It writes down, on the real clock of the page, every line Hannes says, every card and wipe,
   and what is awake – and lists a DEAD PAUSE: more than 1.5 s when nothing is awake, no ring counts down on Hannes's chip,
   no wipe or card shows, no line changes and the bot is not holding a button (the robot may still be moving: the walk,
   tools/lesson-walk.mjs, tells that from the physics – a candidate is only a candidate). Steps the bot cannot do by
   pointer alone (a part dragged in the workshop, a wire) stop it: that lesson is listed as "needs hands".
   --evening plays the lessons and then opens Námsferill (the grown-up menu) for a look: shots in --out.
   Run: node tools/lesson-bot.mjs --lessons=s3-lift,c0-book [--evening] [--shots] [--size=1180x820] [--out=private/lesson-audit/browser] [--date=2026-12-08]
   Needs a built docs/ (npm run build). RA_PORT picks the port.
   --------------------------------------------------------------- */
import { mkdirSync, writeFileSync } from 'node:fs';
import { openChrome, newPage, waitReady, start, holdGear, answerGate } from './browser.mjs';
import '../src/parts/index.js';
import { lineOf } from '../src/text/is.js';
import { LESSONS, atBand } from '../src/learn/course.js';

const arg = name => { const a = process.argv.find(x => x === `--${name}` || x.startsWith(`--${name}=`)); return a === undefined ? '' : a.includes('=') ? a.slice(name.length + 3) : '1'; };
const LESSON_IDS = (arg('lessons') || 's3-lift,c0-book,c0-clock,c1-crash').split(',');
const OUT = arg('out') || 'private/lesson-audit/browser';
const DATE = arg('date') || '2026-12-08';
const POLL = 100;                              // how often the page is looked at (ms)
const DEAD_MS = 1500;
const HOLD_MS = 1500;                          // a child holds an arrow about this long, looks, holds again
const GIVE_UP = 70000;                         // a lesson the bot cannot finish in this long is left (Hætta)

mkdirSync(OUT, { recursive: true });
const { browser, url, close } = await openChrome('docs');
const [width, height] = (arg('size') || '1180x820').split('x').map(Number);
const page = await newPage(browser, { date: DATE, width, height });
await page.goto(url);
await waitReady(page);
await start(page);

/** What the page shows now: Hannes's line, the cards, the wipe, the ring, the place, and which gated buttons are awake. */
const look = () => page.evaluate(() => {
  const shown = (/** @type {Element | null} */ el) => !!el && !el.hasAttribute('hidden') && el.checkVisibility({ visibilityProperty: true });
  const awake = [...document.querySelectorAll('[data-allow]')].filter(el => !el.classList.contains('asleep') && el.checkVisibility({ visibilityProperty: true }) && /** @type {HTMLElement} */ (el).dataset.allow !== 'course').map(el => /** @type {HTMLElement} */ (el).dataset.hold ?? /** @type {HTMLElement} */ (el).dataset.allow);
  return {
    text: document.querySelector('#hannesText')?.textContent ?? '',
    ring: !!document.querySelector('#hannesChip')?.closest('.waiting') || document.querySelector('.waiting') !== null,
    guess: shown(document.getElementById('lessonGuess')), why: shown(document.getElementById('lessonWhy')),
    veil: !document.getElementById('veil')?.hidden, place: document.body.dataset.place ?? '', lesson: document.body.dataset.lesson ?? '',
    mode: document.querySelector('#build:not([hidden]), #wires:not([hidden])')?.id ?? '', awake: [...new Set(awake)],
  };
});

/** The step of lesson `id` whose line Hannes is saying (by its words), or null. @param {string} id @param {string} text */
function stepOf(id, text) {
  const l = LESSONS.get(id), r = atBand(l, l.band), key = n => { const k = [`lessons.${id}.${n}`, `lessons.${n}`].find(x => lineOf(x) !== x); return k ? lineOf(k) : ''; };
  const hints = s => [s.hint ?? []].flat().map(h => (typeof h === 'string' ? h : h.say));
  return r.steps.find(s => [s.say, ...hints(s)].some(n => n && key(`steps.${n}`) === text)) ?? null;
}

/** Hold a hall button for ms, as a finger does. @param {string} key @param {number} ms */
async function hold(key, ms) {
  const box = await page.locator(`#drive [data-hold="${key}"]`).first().boundingBox();
  if (!box) return false;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down(); await page.waitForTimeout(ms); await page.mouse.up();
  return true;
}

/**
 * Play lesson `id` from the map to its Flott. Returns { rows, dead, seconds, done, note }.
 * @param {string} id
 */
async function playLesson(id) {
  await page.waitForFunction(() => !document.getElementById('veil').hidden === false);
  if (await page.locator('#course[hidden]').count()) await page.click('#courseOpen');   // (the map opens by itself after a lesson)
  await page.click(`#course [data-lesson="${id}"]`);
  const t0 = Date.now(), rows = [], dead = [];
  const at = () => ((Date.now() - t0) / 1000).toFixed(1).padStart(6);
  await page.click('#lessonGo');
  await page.waitForFunction(() => document.body.dataset.lesson, null, { timeout: 15000 });
  let prev = '', quietSince = Date.now(), quietKey = '', note = '', done = false;
  while (Date.now() - t0 < GIVE_UP) {
    const s = await look();
    const key = JSON.stringify([s.text, s.guess, s.why, s.veil, s.ring, s.awake.join(), s.place, s.mode]);
    if (key !== prev) {
      rows.push(`${at()}s  ${s.veil ? 'WIPE ' : ''}${s.guess ? 'GUESS-CARD ' : ''}${s.why ? 'WHY-CARD ' : ''}${s.ring ? 'RING ' : ''}[${s.place}${s.mode ? `/${s.mode}` : ''}] awake=${s.awake.join('|') || '-'}  "${s.text}"`);
      prev = key;
    }
    const idle = !s.awake.length && !s.ring && !s.veil && !s.guess && !s.why;
    const still = JSON.stringify([s.text, s.place, s.mode]);
    if (!idle || still !== quietKey) {
      if (idle && quietKey === still && Date.now() - quietSince > DEAD_MS) dead.push(`${((Date.now() - quietSince) / 1000).toFixed(1)}s ending at ${at()}s, line "${s.text}"`);
      quietSince = Date.now(); quietKey = still;
    }
    if (!s.lesson) { done = true; break; }
    if (s.why) { await page.click('#lessonWhy [data-act="ok"]'); await page.waitForTimeout(300); if (await page.locator('#lessonWhy:not([hidden])').count()) await page.click('#lessonWhy [data-act="ok"]'); await page.waitForTimeout(1500); continue; }
    if (s.guess) { if (arg('shots')) await page.screenshot({ path: `${OUT}/guess-${id}-${width}x${height}.png` }); await page.click('#lessonGuess [data-choice]'); continue; }
    const step = stepOf(id, s.text), point = step?.point ?? '';
    const held = /\[data-hold=(\w+)\]/.exec(point)?.[1];
    if (s.veil || s.ring || !step) { await page.waitForTimeout(POLL); continue; }
    if (held && s.awake.includes(held)) { await hold(held, HOLD_MS); await page.waitForTimeout(500); continue; }
    if (/^[#.\[]/.test(point) && !held) {
      const target = page.locator(point.split(' ')[0].startsWith('.') || point.startsWith('#') || point.startsWith('[') ? point : point).first();
      if (await target.isVisible().catch(() => false)) { await target.click({ timeout: 2000 }).catch(() => {}); await page.waitForTimeout(/lab(Run|Box)|programGo/.test(point) ? 5000 : 500); continue; }   // (a program runs a few seconds: one tap, then look)
    }
    if (point.startsWith('hall:') && s.awake.includes('up')) { await hold('up', HOLD_MS); await page.waitForTimeout(500); continue; }   // (a thing in the hall: he drives at it)
    if (point.startsWith('tile:') || point.startsWith('part:') || point.startsWith('port:') || point.startsWith('socket:')) { note = `needs hands: "${s.text}" points at ${point}`; break; }
    await page.waitForTimeout(POLL);
  }
  if (!done) { if (!note) note = `gave up after ${GIVE_UP / 1000}s on "${(await look()).text}"`; await page.click('#lessonBar [data-act="stop"]').catch(() => {}); await page.waitForTimeout(2500); }
  return { rows, dead, seconds: (Date.now() - t0) / 1000, done, note };
}

const summary = [];
for (const id of LESSON_IDS) {
  const r = await playLesson(id);
  writeFileSync(`${OUT}/browser-${id}.txt`, `${id}  ${r.done ? 'DONE' : 'NOT DONE'}  ${r.seconds.toFixed(0)}s  dead candidates: ${r.dead.length}${r.note ? `  ${r.note}` : ''}\n${r.dead.map(d => `!! ${d}`).join('\n')}\n${r.rows.join('\n')}\n`);
  summary.push(`${id.padEnd(12)} ${r.done ? 'done    ' : 'NOT DONE'} ${r.seconds.toFixed(0).padStart(4)}s  dead ${r.dead.length} ${r.dead.join('; ')} ${r.note}`);
  console.log(summary.at(-1));
  await page.waitForTimeout(500);
}
writeFileSync(`${OUT}/browser-summary.txt`, `${summary.join('\n')}\n`);

if (arg('evening')) {
  // free play after the lessons: into the test hall, drive about, and back to the workshop
  await page.locator('#course:not([hidden])').waitFor({ timeout: 8000 }).catch(() => {});
  if (await page.locator('#course:not([hidden])').count()) await page.click('#course .panel-x');
  await page.locator('#test').waitFor({ state: 'visible', timeout: 15000 });   // (the map is open after the last Flott)
  await page.click('#test');
  await page.waitForFunction(() => document.body.dataset.place === 'hall' && document.getElementById('veil').hidden, null, { timeout: 60000 });
  for (const [key, ms] of [['up', 2500], ['left', 900], ['up', 2000]]) await hold(key, ms);
  await page.click('#back');
  await page.waitForFunction(() => document.body.dataset.place === 'shop' && document.getElementById('veil').hidden, null, { timeout: 60000 });
  await holdGear(page, { answer: false });
  await answerGate(page);
  await page.waitForSelector('.rp-tabs [data-view]');
  for (const view of ['day', 'week', 'month']) {
    await page.click(`.rp-tabs [data-view="${view}"]`);
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${OUT}/report-${view}.png` });
    writeFileSync(`${OUT}/report-${view}.txt`, await page.evaluate(() => document.querySelector('.rp-tabs').parentElement.innerText));
  }
}
await close();
process.exit(0);
