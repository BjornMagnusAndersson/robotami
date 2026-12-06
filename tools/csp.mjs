/* The page's security rules (its Content-Security-Policy, put in by tools/build.mjs): only the game's own files, the
   page's own inline scripts (by their sha256) and the physics engine's WebAssembly – nothing from other websites.
   The one way out: the daily report home (src/core/report-home.js) may post to the owner's Apps Script, so the page
   may talk to Google's two script hosts (the web app's address, and where it answers from). */

export const REPORT_HOSTS = ['https://script.google.com', 'https://script.googleusercontent.com'];

/**
 * The rules, as the content of the page's CSP meta tag.
 * @param {string[]} hashes  the inline scripts' "'sha256-…'" sources
 */
export function securityRules(hashes) {
  return ["default-src 'self'", `script-src 'self' 'wasm-unsafe-eval' ${hashes.join(' ')}`, "style-src 'self'", "font-src 'self'",
    "img-src 'self' data: blob:", `connect-src 'self' ${REPORT_HOSTS.join(' ')}`, "worker-src 'self'", "manifest-src 'self'", "object-src 'none'",
    "base-uri 'none'", "form-action 'none'"].join('; ');
}
