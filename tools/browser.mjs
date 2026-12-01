/* Opens the built game in real Chrome (with the GPU on, so WebGPU works) for screenshots and tests.
   Shared by tools/shot.mjs and tools/smoke.mjs. Needs Playwright (npm install) and Google Chrome. */
import { chromium } from 'playwright';
import { serve } from './serve.mjs';

/** Start the server (for docs/, or another folder) and Chrome. Returns { browser, url, close() }.
    Set RA_PORT to use another port, so two copies (e.g. two agents' worktrees) can run at once. */
export async function openChrome(root) {
  const port = Number(process.env.RA_PORT) || 8791;
  const server = serve(port, root);
  const browser = await chromium.launch({
    channel: 'chrome', headless: true,
    args: ['--enable-unsafe-webgpu', '--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'],
  });
  return { browser, url: `http://localhost:${port}/`, close: async () => { await browser.close(); server.close(); } };
}

/** Open a page that collects console errors in page.errors. */
export async function newPage(browser, { width = 1180, height = 820 } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.errors = [];
  page.on('console', m => { if (m.type() === 'error') page.errors.push(`${m.text()} ${m.location().url || ''}`.trim()); });
  page.on('pageerror', e => page.errors.push(String(e)));
  return page;
}

/** Wait until the game has arrived in a place ('shop' or 'hall') and the wipe between places is gone. */
export const settled = (page, place) => page.waitForFunction(p => document.body.dataset.place === p && document.getElementById('veil').hidden, place, { timeout: 60000 });

/** Wait until the game says it is ready (the start button shows) or gave up on 3D. */
export const waitReady = page => page.waitForFunction(() => document.body.classList.contains('ready') || document.getElementById('status').textContent.length > 20, null, { timeout: 60000 });
