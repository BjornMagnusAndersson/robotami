/* How tidy the cables of a crane family are, and how long routing them takes (B-055).

     node tools/looms.mjs            → the counts and times
     node tools/looms.mjs --list     → and every untidy build with its findings

   The family (craneFamily, tools/test/robots.mjs): a car with the brain on top, a servo on one of the brain's ears
   lifting an arm with a gripper, every chassis, servo, ear and turn – 192 builds. Each is checked for tidy cables
   (tidyFindings, tools/validate.mjs: no-go places, loops, length and looms). The time is the routing alone (wireRoutes,
   src/parts/wires.js), per robot – it runs on every change of a build, on an old iPad too. Also the example builds
   and 50 fuzzed robots, as a check that nothing else got worse. */
import '../src/parts/index.js';
import { buildRobot } from '../src/parts/build.js';
import { wireRoutes } from '../src/parts/wires.js';
import { starterRobot } from '../src/parts/starter.js';
import { tidyFindings, cableFindings } from './validate.mjs';
import { BUILDS } from './builds.mjs';
import { randomRobot } from './fuzz.mjs';
import { craneFamily } from './test/robots.mjs';

const list = process.argv.includes('--list');

/** Route one robot's cables, timed: { built, ms }. */
function routed(data) {
  const built = buildRobot(data, () => {}), start = performance.now();
  wireRoutes(built);
  return { built, ms: performance.now() - start };
}

/** A list of times as "median / slowest ms". */
const times = ms => {
  const sorted = ms.slice().sort((a, b) => a - b);
  return `${sorted[sorted.length >> 1].toFixed(1)} / ${sorted.at(-1).toFixed(1)} ms`;
};

const family = craneFamily().map(({ label, data }) => ({ label, ...routed(data) })), untidy = family.filter(c => tidyFindings(c.built).length);
console.log(`crane family: ${untidy.length} of ${family.length} untidy; routing per robot ${times(family.map(c => c.ms))} (median / slowest)`);
if (list) for (const c of untidy) console.log(`  ${c.label}: ${tidyFindings(c.built).join('; ')}`);

const examples = Object.entries({ starter: starterRobot, ...BUILDS }).map(([label, make]) => ({ label, ...routed(make()) }));
const messy = examples.filter(e => tidyFindings(e.built).length);
console.log(`example builds: ${messy.length ? messy.map(e => `${e.label} (${tidyFindings(e.built).join('; ')})`).join(', ') : 'all tidy'}; routing ${times(examples.map(e => e.ms))}`);
console.log(`  through a part: ${examples.filter(e => cableFindings(e.built).length).map(e => e.label).join(', ') || 'none'}`);

const fuzzed = Array.from({ length: 50 }, (_, i) => routed(randomRobot(`1:${i + 1}`).data)), found = fuzzed.map(f => tidyFindings(f.built).length);
console.log(`50 fuzzed robots: ${found.reduce((a, b) => a + b)} tidy findings on ${found.filter(Boolean).length} robots; routing ${times(fuzzed.map(f => f.ms))}`);
