// @ts-check
/* ---------------------------------------------------------------
   Fonts. Titles, buttons and numbers use Oxanium (robot-like but easy
   to read). Everything he reads – Hannes's messages, part names – uses
   the reading font chosen in the grown-up menu ("Letur"). All of them
   draw every Icelandic letter (á ð é í ó ú ý þ æ ö) themselves.
   The font files are self-hosted (src/ui/page.css); the page switches
   fonts with <html data-font="…">, which sets the --read CSS variable.
   The keys are saved: NEVER rename one.
   --------------------------------------------------------------- */

/** The reading fonts, by saved key. The first is the default. */
export const FONTS = { nunito: 'Nunito', andika: 'Andika', atkinson: 'Atkinson Hyperlegible', lexend: 'Lexend' };
export const DEFAULT_FONT = 'nunito';

/** Show the game in the chosen reading font. */
export function applyFont(key) {
  document.documentElement.dataset.font = key;
}
