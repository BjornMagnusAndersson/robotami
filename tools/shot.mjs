/* Screenshot the built game, to look at it (open the PNG with Read afterwards). Run npm run build first.

     npm run shot                                 → tools/shot.png after the game is ready + 4 s
     npm run shot -- --wait=8000 --size=1366x1024 --webgl --start --drag=-600,0 --zoom=5 --menu --out=tools/x.png

   --hall opens the test hall instead of the shop; --webgl forces the WebGL 2 fallback; --fps shows the live speed display; --start presses "Byrja"; --drag=dx,dy orbits the camera by dragging that many pixels;
   --zoom=N scrolls N steps closer (negative: further away);
   --name taps Hannes's name (it unfolds into its words; use with --start); --menu opens the grown-up menu.
   Prints any logged error codes; with --menu also the version, graphics backend, quality tier and fps. */
import { openChrome, newPage, waitReady } from './browser.mjs';

const arg = (name, fallback) => (process.argv.find(a => a.startsWith(`--${name}=`)) || '').split('=')[1] || fallback;
const flag = name => process.argv.includes(`--${name}`);
const [width, height] = arg('size', '1180x820').split('x').map(Number);
const out = arg('out', 'tools/shot.png');

const chrome = await openChrome();
try {
  const page = await newPage(chrome.browser, { width, height });
  const query = [flag('hall') && 'hall', flag('webgl') && 'webgl', flag('fps') && 'fps'].filter(Boolean).join('&');
  await page.goto(chrome.url + (query ? '?' + query : ''));
  await waitReady(page);
  if (flag('start')) await page.click('#start');
  if (flag('name')) await page.click('#hannesName');
  const [dx, dy] = arg('drag', '0,0').split(',').map(Number);
  if (dx || dy) {
    await page.mouse.move(width / 2, height / 3); await page.mouse.down();
    await page.mouse.move(width / 2 + dx, height / 3 + dy, { steps: 25 }); await page.mouse.up();
  }
  const zoom = Number(arg('zoom', 0));
  await page.mouse.move(width / 2, height / 3);
  for (let i = 0; i < Math.abs(zoom); i++) await page.mouse.wheel(0, zoom > 0 ? -200 : 200);
  await page.waitForTimeout(Number(arg('wait', 4000)));
  if (flag('menu')) {
    await page.evaluate(() => document.getElementById('gear').dispatchEvent(new PointerEvent('pointerdown')));
    await page.waitForTimeout(1200);
  }
  await page.screenshot({ path: out });
  const info = await page.evaluate(() => ({ menu: document.getElementById('menuInfo').textContent, errors: RA.list().map(e => `${e.code} ${e.detail} ${e.msg}`) }));
  console.log(out, '|', await page.evaluate(() => document.getElementById('status').textContent) || 'ready', flag('menu') ? '| ' + info.menu : '');
  console.log('errors:', info.errors.length ? info.errors : 'none', page.errors.length ? page.errors.slice(0, 5) : '');
} finally { await chrome.close(); }
