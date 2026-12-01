/* End-to-end checks of the built web app (docs/) in real Chrome. Run after npm run build (npm test runs it).

   Covers: a clean start (no errors, something drawn), a damaged save (RA-S02, backup used), a bad backup file
   (RA-S04), a good backup file (replaces the state), the gear's short tap vs. hold, and starting offline.
   Prints PASS/FAIL lines and ALL PASSED at the end; exit code 1 on any failure.

   Gotcha: the game saves when the page is hidden, so seeding localStorage while the game is open gets
   overwritten. Seed from another page of the site (manifest.webmanifest), then open the game. */
import { openChrome, newPage, waitReady } from './browser.mjs';
import { backupText, freshState, KEY } from '../src/core/save.js';

let fails = 0;
/** Print one check's result. */
function ok(cond, msg) { fails += cond ? 0 : 1; console.log((cond ? 'PASS ' : 'FAIL ') + msg); }

/** Error codes the game has logged (newest first). */
const codes = page => page.evaluate(() => RA.list().map(e => e.code));

/** Write storage while the game is NOT open, then open the game and wait until it is ready. */
async function seed(page, url, entries) {
  await page.goto(url + 'manifest.webmanifest');
  await page.evaluate(e => { localStorage.clear(); for (const [k, v] of Object.entries(e)) localStorage.setItem(k, v); }, entries);
  await page.goto(url);
  await waitReady(page);
}

/** Hold the gear for 1.1 s (opens the grown-up menu). */
async function openMenu(page) {
  const box = await page.locator('#gear').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down(); await page.waitForTimeout(1100); await page.mouse.up();
}

const chrome = await openChrome();
try {
  const { browser, url } = chrome;

  // 1. a clean start
  let page = await newPage(browser);
  await seed(page, url, {});
  await page.waitForTimeout(2500);
  ok(await page.evaluate(() => document.body.classList.contains('ready')), 'the game starts and shows the start button');
  ok((await codes(page)).length === 0, `no error codes on a clean start (${await codes(page)})`);
  // (Chrome asks for /favicon.ico while showing the manifest page we seed from: a test artefact, not the game)
  const consoleErrors = page.errors.filter(e => !e.endsWith('/favicon.ico'));
  ok(consoleErrors.length === 0, `no console errors (${consoleErrors.slice(0, 2)})`);
  const shot = await page.screenshot();
  ok(shot.length > 100000, `the 3D scene is drawn (screenshot ${Math.round(shot.length / 1024)} KB)`);

  // 2. the gear: a short tap only shows "Haltu inni", a hold opens the menu
  await page.locator('#gear').click();
  ok(await page.locator('#menu').isHidden(), 'a short tap on the gear does not open the menu');
  await openMenu(page);
  ok(await page.locator('#menu').isVisible(), 'holding the gear opens the grown-up menu');

  // 3. a bad backup file is refused and logged
  await page.locator('#importFile').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"hello":1}') });
  await page.waitForTimeout(300);
  ok((await codes(page))[0] === 'RA-S04', 'a bad backup file logs RA-S04');

  // 4. a good backup file replaces the state (the page reloads with it)
  const good = freshState(); good.settings.mathLevel = 3;
  await Promise.all([
    page.waitForEvent('load'),
    page.locator('#importFile').setInputFiles({ name: 'good.json', mimeType: 'application/json', buffer: Buffer.from(backupText(good)) }),
  ]);
  ok(await page.evaluate(k => JSON.parse(localStorage.getItem(k)).settings.mathLevel, KEY) === 3, 'a good backup file replaces the saved state');
  await page.context().close();

  // 5. a damaged save: parked in .broken, the backup copy is used, RA-S02 logged
  page = await newPage(browser);
  const backup = JSON.stringify({ ...freshState(), lastBackup: '2026-11-30T12:00:00.000Z' });
  await seed(page, url, { [KEY]: '{oops', [KEY + '.backup']: backup });
  ok((await codes(page)).includes('RA-S02'), 'a damaged save logs RA-S02');
  ok(await page.evaluate(k => localStorage.getItem(k + '.broken'), KEY) === '{oops', 'the damaged save is parked in .broken');
  await page.evaluate(() => dispatchEvent(new Event('pagehide')));
  ok(await page.evaluate(k => JSON.parse(localStorage.getItem(k)).lastBackup, KEY) === '2026-11-30T12:00:00.000Z', 'the backup copy was loaded and saved');
  await page.context().close();

  // 6. offline: once loaded, the game starts again without internet (service worker)
  page = await newPage(browser);
  await page.goto(url);
  await waitReady(page);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.context().setOffline(true);
  await page.reload();
  await waitReady(page);
  ok(await page.evaluate(() => document.body.classList.contains('ready')), 'the game starts offline');
  await page.context().close();
} finally { await chrome.close(); }

console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
process.exit(fails ? 1 : 0);
