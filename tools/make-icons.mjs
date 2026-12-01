/* Draw the app icons (PNG) from src/web/icon.svg, using Chrome to render the SVG.

     node tools/make-icons.mjs

   Writes src/web/icon-192.png, icon-512.png, icon-maskable-512.png (with a safe margin for round masks)
   and apple-touch-icon.png (180). Commit them; the build copies them into docs/. */
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const path = f => fileURLToPath(new URL('../' + f, import.meta.url));
const svg = readFileSync(path('src/web/icon.svg'), 'utf8');
const ICONS = [['icon-192.png', 192, 1], ['icon-512.png', 512, 1], ['apple-touch-icon.png', 180, 1], ['icon-maskable-512.png', 512, 0.78]];

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage();
for (const [name, size, scale] of ICONS) {
  await page.setViewportSize({ width: size, height: size });
  // the maskable icon shrinks the picture onto the icon's own background, so a circle mask never cuts it
  await page.setContent(`<body style="margin:0;background:#05080d;display:grid;place-items:center;height:${size}px">
    <div style="width:${size * scale}px;height:${size * scale}px">${svg.replace('<svg ', '<svg width="100%" height="100%" ')}</div></body>`);
  await page.screenshot({ path: path('src/web/' + name) });
  console.log(name, size);
}
await browser.close();
