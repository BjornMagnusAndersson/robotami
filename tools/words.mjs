/* npm run words – a machine proofread of every Icelandic line in src/text/is.js. A developer tool, never part of the game.

   This file reads the strings (is.js is plain data, so importing it runs nothing of the game), fills each {placeholder}
   with a sample like the one the game fills in, and hands the list to tools/words.py, which checks the grammar with
   GreynirCorrect (Miðeind), every word form against BÍN (Árnastofnun's inflection data, through the `islenska`
   package), numbers against the word after them (n = 1, 2, 5, 21), and the reading level. It prints the doubtful lines.

   One-time setup (Python 3.10+, about 250 MB, in a folder NEXT TO the repo – nothing Python goes inside it):
     py -m venv ..\robotami-words-venv
     ..\robotami-words-venv\Scripts\python -m pip install reynir-correct
   Another place: set WORDS_PYTHON to that venv's python.exe.

     npm run words                          → the doubtful lines: likely wrong / worth a look / style, then reading level
     npm run words -- --only=hannesSays     only the keys that start with this
     npm run words -- --text="Ók {n} reiti"   check one line of your own (before it goes into is.js) */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { T } from '../src/text/is.js';

const PYTHON = process.env.WORDS_PYTHON ?? fileURLToPath(new URL('../../robotami-words-venv/Scripts/python.exe', import.meta.url));

// What the game puts in each {placeholder} (src/core/report.js and src/core/diary.js fill them): realistic samples,
// so the grammar check reads a real sentence. Counts ({n}, {done}, {shown}) stay as they are: words.py tries several
// numbers. {h} is empty here, the plain form ("færði þyngdina neðar"); {howTurned} is the turned one with "hann".
const SAMPLES = {
  what: 'klóin', toy: 'bolti', part: 'Stuttur armur', parts: 'Kló og Servó',
  lesson: 'vélmenni veltur síður ef það er lágt og breitt', problem: 'Það valt í prófunarsalnum',
  how: 'færði þyngdina neðar', howTurned: 'færði hann þyngdina neðar', then: 'og þá stóð það',
  ideas: 'jafnvægi og rafmagn', day: 'mánudeginum', hint: ', með ábendingu Hannesar', times: '3 sinnum',
  shop: '12', hall: '8', total: '1 klst. 5 mín.', m: '5', h: '',
};
// Lines where a placeholder means something else than in SAMPLES
const SAMPLES_BY_KEY = {
  'report.hoursMin': { h: '2' },                      // {h} = hours here, not "hann"
  homeSent: { day: '5. desember' },                   // {day} = a date here (the grown-up menu's line under the report switch)
};
const COUNTS = ['n', 'done', 'shown'];
// Short forms that are not words (sun, mán …; jan, feb …): nothing to check
const SKIP = ['report.dayShort', 'report.dayLetter', 'report.monthShort'];

// The grown-up menu's keys (menu, settings, Námsferill …) run from menuTitle up to parts in is.js: not read by the
// player, so they get the grammar check but no reading-level flags.
const keys = Object.keys(T);
const GROWN_UP = new Set(keys.slice(keys.indexOf('menuTitle'), keys.indexOf('parts')));

/** Every string in a nested object as { key, text }, with keys like 'hannesSays.hello' or 'report.areaLines.solve[1]'. */
const strings = (value, key) => {
  if (typeof value === 'string') return [{ key, text: value }];
  if (Array.isArray(value)) return value.flatMap((v, i) => strings(v, `${key}[${i}]`));
  return Object.entries(value).flatMap(([k, v]) => strings(v, key ? `${key}.${k}` : k));
};

/** The text as the game shows it, with samples in the placeholders (counts kept) and no invisible hyphens or bold marks. */
const sampleOf = ({ key, text }) => {
  const samples = { ...SAMPLES, ...SAMPLES_BY_KEY[key] };
  return text.replace(/\{(\w+)\}/g, (all, name) => (COUNTS.includes(name) ? all : samples[name] ?? all))
    .replace(/\u00ad|\*\*/g, '');
};

const ALL = strings(T, '');
const TEXT = new Map(ALL.map(s => [s.key, s.text]));

/** True when a line has a count placeholder ({n}, {done}, {shown}). */
const counts = text => COUNTS.some(name => text.includes(`{${name}}`));

/**
 * Which half of a [one, many] pair a line is (src/text/count.js): 'one' (the game shows it for 1, 21, 31 …: only those
 * numbers are tried), 'many' (for 2, 5, 11 …) or '' for a line that isn't half of a pair – a pair being two lines
 * that both count, like ['Ók {n} reit', 'Ók {n} reiti'].
 */
const halfOf = ({ key }) => {
  const [, base, i] = key.match(/^(.*)\[([01])\]$/) ?? [];
  if (!base || TEXT.has(`${base}[2]`) || ![0, 1].every(k => counts(TEXT.get(`${base}[${k}]`) ?? ''))) return '';
  return i === '0' ? 'one' : 'many';
};

/** The value of a --name=value option, or undefined. */
const option = name => process.argv.find(a => a.startsWith(`--${name}=`))?.slice(name.length + 3);

/** The lines to check, each with its sample and who reads it: all of is.js, the keys starting with --only, or --text. */
const lines = () => {
  const text = option('text');
  const only = option('only') ?? '';
  const chosen = text ? [{ key: 'text', text }] : ALL.filter(s => s.key.startsWith(only) && !SKIP.some(k => s.key.startsWith(k)));
  return chosen.map(s => ({
    key: s.key,
    text: s.text,
    sample: sampleOf(s),
    child: !GROWN_UP.has(s.key.split(/[.[]/)[0]),
    hannes: s.key.startsWith('hannesSays.') || s.key === 'text',
    half: halfOf(s),
  }));
};

if (!existsSync(PYTHON)) {
  console.error(`No Python for the word check at ${PYTHON}.\nSet it up once (see the top of tools/words.mjs) or set WORDS_PYTHON.`);
  process.exit(1);
}
const run = spawnSync(PYTHON, [fileURLToPath(new URL('words.py', import.meta.url))], {
  input: JSON.stringify(lines()), stdio: ['pipe', 'inherit', 'inherit'],
  env: { ...process.env, PYTHONUTF8: '1', PYTHONIOENCODING: 'utf-8' },
});
process.exit(run.status ?? 1);
