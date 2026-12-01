/* List functions in src/ that have no comment, so every function is explained in plain words (the owner's rule).

     npm run check            → summary per file + every uncommented function; exit code 1 if any is missing

   A function counts as commented when the line just above it is a comment (// … or the end of a /** … *\/ block),
   or when its own line ends with a // comment. Found: `function name(`, `const name = (…) =>`, `const name = x =>`,
   and object methods `name(…) {`. Tiny arrow functions inside expressions (like .map(x => …)) are not counted. */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, relative } from 'node:path';

const SRC = fileURLToPath(new URL('../src/', import.meta.url));
const FUNC = [
  /^\s*(?:export\s+)?(?:async\s+)?function\s+(\w+)\s*\(/,
  /^\s*(?:export\s+)?(?:const|let)\s+(\w+)\s*=\s*(?:async\s*)?(?:\([^)]*\)|\w+)\s*=>/,
  /^\s*(?!if\b|for\b|while\b|switch\b|catch\b|return\b|else\b|function\b)(?:get\s+)?(\w+)\s*\([^)]*\)\s*\{\s*(?:$|\/\/)/,
];

/** True when this line ends a comment. */
const isCommentEnd = line => { const s = line.trim(); return s.startsWith('//') || s.endsWith('*/') || s.startsWith('*'); };

/** Every .js file under a folder. */
const files = dir => readdirSync(dir).flatMap(f => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? files(p) : p.endsWith('.js') ? [p] : [];
});

let missing = 0;
for (const file of files(SRC)) {
  const lines = readFileSync(file, 'utf8').split('\n');
  const bad = [];
  let total = 0;
  lines.forEach((line, i) => {
    const name = FUNC.map(rx => line.match(rx)).find(Boolean)?.[1];
    if (!name) return;
    total++;
    if (!(i > 0 && isCommentEnd(lines[i - 1])) && !/\/\/.*$/.test(line.replace(/'[^']*'|"[^"]*"|`[^`]*`/g, ''))) bad.push(`${i + 1}: ${name}`);
  });
  missing += bad.length;
  console.log(`${relative(SRC, file).padEnd(24)} ${total - bad.length}/${total} commented`);
  for (const b of bad) console.log('   missing:', b);
}
console.log(missing ? `${missing} function(s) without a comment` : 'every function has a comment');
process.exit(missing ? 1 : 0);
