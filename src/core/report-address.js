// @ts-check
/* ---------------------------------------------------------------
   Where the daily report goes (D-171). The owner's Apps Script address and its secret are not in the game's code
   (the code is public): a grown-up pastes one line into the grown-up menu, `<address>#<secret>`, and it is kept in
   that iPad's save – never in a backup file, never in the report itself. This file reads that line. Pure.
   --------------------------------------------------------------- */

/** The only host the page posts the report to (the script's answer may come from googleusercontent.com: tools/csp.mjs). */
const HOST = 'https://script.google.com';

/**
 * The address and the secret in a pasted line `https://script.google.com/macros/s/…/exec#secret`, or null when it isn't
 * one (wrong host, not an /exec address, no secret of at least 16 letters, digits, - or _).
 * @param {unknown} line
 * @returns {{ url: string, secret: string } | null}
 */
export function parseAddress(line) {
  if (typeof line !== 'string') return null;
  const at = line.trim().indexOf('#');
  if (at < 0) return null;
  const secret = line.trim().slice(at + 1);
  try {
    const url = new URL(line.trim().slice(0, at));
    if (url.origin !== HOST || url.search || url.hash || !/^(\/macros|\/a\/macros\/[\w.-]+)\/s\/[\w-]+\/exec$/.test(url.pathname) || !/^[\w-]{16,}$/.test(secret)) return null;
    return { url: url.origin + url.pathname, secret };
  } catch (e) { return null; }
}

/**
 * The saved line as it is shown on screen: the address cut short and the secret hidden ("script.google.com/…/AKfycb…xyz/exec #••••").
 * @param {string} line
 */
export function shownAddress(line) {
  const a = parseAddress(line);
  if (!a) return '';
  const id = a.url.match(/\/s\/([\w-]+)\/exec$/)?.[1] ?? '';
  return `script.google.com/…/${id.slice(0, 6)}…${id.slice(-4)}/exec #••••`;
}
