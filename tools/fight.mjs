/* The fight lab (FIGHTS.md §6), all in Node – no browser: runs sumo bouts (src/arena/bout.js) between two robots and
   prints who won, how and with what, or one bout's log as plain lines a person can read.
     node tools/fight.mjs [--a=starter] [--b=kubbur] [--seeds=0-11] [--log=seed]
     node tools/fight.mjs --tools=10      the win table: each tool robot against the same robot without its tool
     node tools/fight.mjs --flips=8 [--a=flippi]   flips by power source: a flipper robot on each source vs each robot
     node tools/fight.mjs --right=6       getting up by build: robots turned onto their back, side and nose
     node tools/fight.mjs --spin=10       spinner self-tips by mount height, against Kubbur
     node tools/fight.mjs --ladder=12 [--a=starter]  a robot against each robot of the roster (and Flippi on a pack)
     node tools/fight.mjs --counters=12 [--a=kubbur,starter] [--b=flippi] [--as=his]   each robot plain, with Brynja, with Lóð,
                                          with both (ADDS in src/arena/answers.js) against a flipper robot, corners swapped
     node tools/fight.mjs --tips=12       Hannes's tip after each lost bout, by match-up (TIP_PAIRS)
     node tools/fight.mjs --table=16 [--a=starter,starter+lod] [--b=kubbur,flippi]   wins and how long a bout lasts, each of
                                          the first robots against each of the others (TABLE_BUILDS, TABLE_FOES by default)
     node tools/fight.mjs --tourney=4     everyone in TOURNEY against everyone: each one's win rate, how long bouts last
     node tools/fight.mjs --fights=16 [--a=starter,…] [--b=kubbur,…]  FIGHTS (best of three rounds, src/arena/fight-rounds.js): wins, and how the
                                          rounds end (out / ko / points) and how long a round lasts, for each robot against each opponent
     node tools/fight.mjs --adapt=16 [--a=starter,…]  his builds (ADAPT_BUILDS) against each opponent plain and as it comes after
                                          he beat it with each trick (src/arena/answers.js): what each trick is worth, and the
                                          build that does best against each answering opponent
     node tools/fight.mjs --humor=100 [--a=starter] [--b=kubbur,flippi]  the fight's show: whole fights of the first robot
                                          against each opponent – show moments a fight by kind, plugs popped on purpose, clinches
   --rounds makes --table, --tourney and --adapt count whole fights (best of three rounds) instead of single bouts.
   A robot is the starter ('starter'), an opponent of the roster (src/arena/roster.js, with its own style) or one of
   the example builds (tools/builds.mjs BUILDS, e.g. flipperCar) or a fight build of his (FIGHT_BUILDS: flipArm – the
   owner's flipper-and-arm four-wheeler of 8 Dec, flipClaw, flipArms, twoArms); --as=style / --bs=style give it another brain style
   (src/arena/brain.js STYLES; the first robot is 'his' unless told). 'name~part' is that robot without that part
   (e.g. krabbi~claw: Krabbi with no claw), 'name@source' that robot on another power source (e.g. flippi@power-pack),
   'name+counter' that robot with a counter built on (ADDS: starter+brynja, kubbur+lod, starter+brynja+lod).
   --log=seed prints that bout step by step.
   Also used by tools/test/fight.test.mjs (runBout, describe, robotByName, toolWorth, turnOver). */
import { Quaternion, Vector3 } from 'three/webgpu';
import { PARTS } from '../src/parts/index.js';
import * as physics from '../src/sim/world.js';
import { buildRobot } from '../src/parts/build.js';
import { TOP } from '../src/arena/ring.js';
import { starterRobot } from '../src/parts/starter.js';
import { ROSTER } from '../src/arena/roster.js';
import { withAdds, answerFor, trickOf, freshAdapt } from '../src/arena/answers.js';
import { createBout, BOUT } from '../src/arena/bout.js';
import { createFight } from '../src/arena/fight-rounds.js';
import { CLINCH } from '../src/arena/clinch.js';
import { BUILDS } from './builds.mjs';
import { T } from '../src/text/is.js';
import { tipFor, boutFacts } from '../src/arena/tips.js';

const CAP = BOUT.count + BOUT.fight + 1;               // no bout runs past this many steps

/**
 * Fight builds of his, for the lab and the fight tests (not example builds for the workshop's tests: the owner's own, as he
 * built it for the ring – a battery box carrying more than it can hold up – is not a robot the other tests should judge).
 * @type {Record<string, () => SavedRobot>}
 */
export const FIGHT_BUILDS = {
  /**
   * The owner's fight build (8 Dec): the ready 4-wheeler with a flipper on its front, the servo arm on Heili's ear and a
   * Lóð on its back corner (weight at the back).
   */
  flipArm: () => ({
    id: 'flip-arm', v: 1, name: '',
    parts: [
      { n: 1, part: 'chassis-car4', paint: { main: 'emerald', metal: 'gunmetal', stripe: { pattern: 'racing', color: 'citrine' } } },
      { n: 2, part: 'brain', on: [1, 'top'], turn: 0 },
      { n: 3, part: 'power-aa', on: [1, 'back'], turn: 0 },
      { n: 4, part: 'flipper', on: [1, 'front'], turn: 0 },
      { n: 5, part: 'servo-disk', on: [2, 'left'], turn: 3 },
      { n: 6, part: 'arm-short', on: [5, 'horn'], turn: 0 },
      { n: 7, part: 'ballast', on: [1, 'top-back-right'], turn: 0 },
    ],
    wires: [1, 4, 5].map(to => ({ from: 3, to })),
  }),
  /** The owner's fight build with the starter robot's claw on the end of its arm. */
  flipClaw: () => {
    const robot = FIGHT_BUILDS.flipArm();
    return { ...robot, id: 'flip-claw', parts: [...robot.parts, { n: 8, part: 'claw', on: [6, 'end'], turn: 1 }], wires: [...robot.wires, { from: 3, to: 8 }] };
  },
  /** The owner's fight build with a second arm on Heili's other ear (two arms and a flipper). */
  flipArms: () => {
    const robot = FIGHT_BUILDS.flipArm();
    return { ...robot, id: 'flip-arms', parts: [...robot.parts, { n: 8, part: 'servo-disk', on: [2, 'right'], turn: 1 }, { n: 9, part: 'arm-short', on: [8, 'horn'], turn: 0 }], wires: [...robot.wires, { from: 3, to: 8 }] };
  },
  /** The ready 4-wheeler with an arm on each of Heili's ears and no flipper: two hammers. */
  twoArms: () => {
    const robot = FIGHT_BUILDS.flipArms();
    return { ...robot, id: 'two-arms', parts: robot.parts.filter(p => p.part !== 'flipper'), wires: robot.wires.filter(w => w.to !== 4) };
  },
};

/**
 * The ready 4-wheeler with a brain on top and a battery box on its back, plus `more` parts (numbered from 4); the battery
 * is wired to the car and to each part number in `wired`. The shape of the silly builds below.
 * @param {string} id
 * @param {SavedPart[]} more
 * @param {number[]} wired
 * @returns {SavedRobot}
 */
const sillyCar = (id, more, wired) => ({
  id, v: 1, name: '',
  parts: [
    { n: 1, part: 'chassis-car4', paint: { main: 'amber', metal: 'gunmetal', stripe: null } },
    { n: 2, part: 'brain', on: [1, 'top'], turn: 0 }, { n: 3, part: 'power-aa', on: [1, 'back'], turn: 0 }, ...more,
  ],
  wires: [1, ...wired].map(to => ({ from: 3, to })),
});

/**
 * Silly builds a child might take to the ring (weird is allowed): a flipper or a spinner on the end of an arm, a forklift
 * front, a crane on a turntable, three claws, wheels on the head, a tentacle with no hand. The brain has to use what they
 * carry (tools/test/fight-silly.test.mjs).
 * @type {Record<string, () => SavedRobot>}
 */
export const SILLY_BUILDS = {
  /** A flipper on the end of the short arm: the plate swings with the arm. */
  flipperArm: () => sillyCar('flipper-arm', [
    { n: 4, part: 'servo-disk', on: [2, 'left'], turn: 3 }, { n: 5, part: 'arm-short', on: [4, 'horn'], turn: 0 }, { n: 6, part: 'flipper', on: [5, 'end'], turn: 0 },
  ], [4, 6]),
  /** A spinner on the end of the short arm. */
  spinnerArm: () => sillyCar('spinner-arm', [
    { n: 4, part: 'servo-disk', on: [2, 'left'], turn: 3 }, { n: 5, part: 'arm-short', on: [4, 'horn'], turn: 0 }, { n: 6, part: 'spinner', on: [5, 'end'], turn: 0 },
  ], [4, 6]),
  /** A forklift front: the Lyftigaffall bolted to the car's nose, no arm, no power. */
  forkFront: () => sillyCar('fork-front', [{ n: 4, part: 'lifter-fork', on: [1, 'front'], turn: 0 }], []),
  /** A forklift mast: the fork on the end of a long arm on a servo (the lifting arm of a real fork lift). */
  forkMast: () => sillyCar('fork-mast', [
    { n: 4, part: 'servo-disk', on: [2, 'left'], turn: 3 }, { n: 5, part: 'arm-long', on: [4, 'horn'], turn: 0 }, { n: 6, part: 'lifter-fork', on: [5, 'end'], turn: 1 },
  ], [4]),
  /** A crane: the brain turns on a turntable on the car's top and carries a servo, a short arm and a claw. */
  turntableArm: () => ({
    id: 'turntable-arm', v: 1, name: '',
    parts: [
      { n: 1, part: 'chassis-car4', paint: { main: 'amber', metal: 'gunmetal', stripe: null } },
      { n: 2, part: 'turntable', on: [1, 'top'], turn: 0 }, { n: 3, part: 'brain', on: [2, 'top'], turn: 0 }, { n: 4, part: 'power-aa', on: [1, 'back'], turn: 0 },
      { n: 5, part: 'servo-disk', on: [3, 'left'], turn: 3 }, { n: 6, part: 'arm-short', on: [5, 'horn'], turn: 0 }, { n: 7, part: 'claw', on: [6, 'end'], turn: 1 },
    ],
    wires: [1, 2, 5, 7].map(to => ({ from: 4, to })),
  }),
  /** A turntable with a spinner on it: the bar sweeps round the robot. */
  turntableSpinner: () => ({
    id: 'turntable-spinner', v: 1, name: '',
    parts: [
      { n: 1, part: 'chassis-car4', paint: { main: 'amber', metal: 'gunmetal', stripe: null } },
      { n: 2, part: 'brain', on: [1, 'front'], turn: 0 }, { n: 3, part: 'power-aa', on: [1, 'back'], turn: 0 },
      { n: 4, part: 'turntable', on: [1, 'top'], turn: 0 }, { n: 5, part: 'spinner', on: [4, 'top'], turn: 0 },
    ],
    wires: [1, 4, 5].map(to => ({ from: 3, to })),
  }),
  /** Three claws: one on the arm, two on the car's nose. */
  threeClaws: () => sillyCar('three-claws', [
    { n: 4, part: 'servo-disk', on: [2, 'left'], turn: 3 }, { n: 5, part: 'arm-short', on: [4, 'horn'], turn: 0 }, { n: 6, part: 'claw', on: [5, 'end'], turn: 1 },
    { n: 7, part: 'claw', on: [1, 'front'], turn: 0 }, { n: 8, part: 'claw', on: [1, 'top-front-left'], turn: 0 },
  ], [4, 6, 7, 8]),
  /** Wheels on the head: four on the car's top corners. */
  headWheels: () => sillyCar('head-wheels', ['top-front-left', 'top-front-right', 'top-back-left', 'top-back-right'].map((on, i) => ({ n: 4 + i, part: 'mover-wheel', on: [1, on], turn: 0 })), [4, 5, 6, 7]),
  /** Wheels on the head and nothing else: a box on its belly with four wheels on its roof (they spin in the air). */
  headOnly: () => ({
    id: 'head-only', v: 1, name: '',
    parts: [
      { n: 1, part: 'chassis-box', paint: { main: 'amber', metal: 'gunmetal', stripe: null } },
      { n: 2, part: 'brain', on: [1, 'front'], turn: 0 }, { n: 3, part: 'power-aa', on: [1, 'back'], turn: 0 },
      ...['top-front-left', 'top-front-right', 'top-back-left', 'top-back-right'].map((on, i) => ({ n: 4 + i, part: 'mover-wheel', on: [1, on], turn: 0 })),
    ],
    wires: [4, 5, 6, 7].map(to => ({ from: 3, to })),
  }),
  /** A Kastari on the brain's head and nothing else to fight with: it throws over its own nose (a dry throw in the ring). */
  throwerHead: () => sillyCar('thrower-head', [{ n: 4, part: 'thrower', on: [2, 'top'], turn: 0 }], [4]),
  /** A scoop on the end of the short arm. */
  scoopArm: () => sillyCar('scoop-arm', [
    { n: 4, part: 'servo-disk', on: [2, 'left'], turn: 3 }, { n: 5, part: 'arm-short', on: [4, 'horn'], turn: 0 }, { n: 6, part: 'scoop', on: [5, 'end'], turn: 0 },
  ], [4]),
  /** Two arms, one on each ear of the brain: a claw on the left one, nothing on the right one. */
  clawAndArm: () => sillyCar('claw-and-arm', [
    { n: 4, part: 'servo-disk', on: [2, 'left'], turn: 3 }, { n: 5, part: 'arm-short', on: [4, 'horn'], turn: 0 }, { n: 6, part: 'claw', on: [5, 'end'], turn: 1 },
    { n: 7, part: 'servo-disk', on: [2, 'right'], turn: 1 }, { n: 8, part: 'arm-short', on: [7, 'horn'], turn: 0 },
  ], [4, 6, 7]),
  /** Two arms with a claw on each. */
  twoClaws: () => sillyCar('two-claws', [
    { n: 4, part: 'servo-disk', on: [2, 'left'], turn: 3 }, { n: 5, part: 'arm-short', on: [4, 'horn'], turn: 0 }, { n: 6, part: 'claw', on: [5, 'end'], turn: 1 },
    { n: 7, part: 'servo-disk', on: [2, 'right'], turn: 1 }, { n: 8, part: 'arm-short', on: [7, 'horn'], turn: 0 }, { n: 9, part: 'claw', on: [8, 'end'], turn: 1 },
  ], [4, 6, 7, 9]),
  /** A tentacle arm with nothing on its tip. */
  tentacleBare: () => sillyCar('tentacle-bare', [
    { n: 4, part: 'servo-disk', on: [2, 'left'], turn: 3 }, { n: 5, part: 'arm-tentacle', on: [4, 'horn'], turn: 1 },
  ], [4]),
};

/**
 * Watches a bout for clinches (the bout counts them: bout.clinch, src/arena/bout.js – the robots touch and neither has
 * roamed further than CLINCH.spread in CLINCH.window steps). Call `step(bout)` after every step of the bout; `result` is
 * { locked (steps in a clinch, each clinch counted from after its first CLINCH.window steps), longest (the longest clinch,
 * steps, those first CLINCH.window ones counted in), steps (steps of fighting watched) }.
 */
export function lockWatch() {
  let locked = 0, longest = 0, steps = 0;
  return {
    step(bout) {
      if (bout.phase !== 'fight') return;
      steps++;
      if (bout.clinch > 0) { locked++; longest = Math.max(longest, bout.clinch + CLINCH.window); }
    },
    get result() { return { locked, longest, steps }; },
  };
}

/**
 * The same robot (saved data) without its parts of id `part`, nor what sits on them, nor their wires: the robot with no
 * tool, to see what the tool is worth.
 */
export function without(data, part) {
  const gone = new Set(data.parts.filter(p => p.part === part).map(p => p.n));
  for (let more = true; more;) {
    more = false;
    for (const p of data.parts) if (p.on && gone.has(p.on[0]) && !gone.has(p.n)) { gone.add(p.n); more = true; }
  }
  return { ...data, parts: data.parts.filter(p => !gone.has(p.n)), wires: data.wires.filter(w => !gone.has(w.from) && !gone.has(w.to)) };
}

/**
 * A robot's saved data and its brain style by name (see the top of this file; 'name~part' = that robot without that
 * part, 'name@source' = that robot with its power sources swapped for that one, 'name+counter' = that robot with a
 * counter of ADDS built on, e.g. starter+brynja+lod).
 */
export function robotByName(name) {
  if (name.includes('@')) {
    const [base, source] = name.split('@'), r = robotByName(base);
    return { ...r, data: { ...r.data, parts: r.data.parts.map(p => (PARTS.get(p.part)?.power === 'source' ? { ...p, part: source } : p)) } };
  }
  if (name.includes('+')) {
    const [base, ...adds] = name.split('+'), r = robotByName(base);
    return { ...r, data: withAdds(r.data, adds) };
  }
  if (name.includes('~')) {
    const [base, part] = name.split('~'), r = robotByName(base);
    return { ...r, data: without(r.data, part) };
  }
  if (name === 'starter') return { data: starterRobot(), style: 'his' };
  if (ROSTER[name]) return { data: ROSTER[name].robot(), style: ROSTER[name].style };
  if (BUILDS[name]) return { data: BUILDS[name](), style: 'his' };
  if (FIGHT_BUILDS[name]) return { data: FIGHT_BUILDS[name](), style: 'his' };
  if (SILLY_BUILDS[name]) return { data: SILLY_BUILDS[name](), style: 'his' };
  throw new Error(`no robot called ${name}`);
}

/**
 * Run one bout to its end (or the cap) between builts [a, b] with styles, from seed. Returns { result, steps, hits,
 * poses (every body's pose every 60 steps: the fingerprint of "the same bout"), tactics (step counts per tactic per
 * robot), lock (lockWatch's result), bout } – the bout is left open (dispose it).
 */
export async function runBout(builts, styles, seed, report = () => {}) {
  const bout = await createBout({ physics, builts, styles, seed, report });
  let hits = 0, poses = '';
  const tactics = [{}, {}], watch = lockWatch();
  while (!bout.result && bout.tick < CAP) {
    hits += bout.step().length;
    watch.step(bout);
    if (bout.phase === 'fight') bout.tactics.forEach((t, i) => { tactics[i][t] = (tactics[i][t] ?? 0) + 1; });
    if (bout.tick % 60 === 0) for (const bot of bout.bots) { const p = bot.main.translation(); poses += `${p.x.toFixed(4)},${p.y.toFixed(4)},${p.z.toFixed(4)};`; }
  }
  return { result: bout.result, steps: bout.tick, hits, poses, tactics, lock: watch.result, bout };
}

// how long the picture (src/scenes/fight.js) lets a round play on after it is decided: to the corner break (rest), and
// after the fight to the loser being put back in its corner (back) and the end of its bow (to: time for the crane too)
const PICTURE = { rest: 150, back: 150, to: 240 };

/**
 * A round that was just decided plays on as the picture lets it: to the corner break – the winner's flourish – or, the
 * fight's last, until the loser is back in its corner (unless the crane has it) and has bowed.
 */
function playOn(fight) {
  const bout = fight.bout, { winner, tick: end } = bout.result;
  while (bout.tick - end < (fight.over ? PICTURE.to : PICTURE.rest)) {
    if (fight.over && bout.tick - end === PICTURE.back && !bout.craned[1 - winner]) bout.back(1 - winner);
    fight.step();
  }
}

/**
 * Run one whole fight (best of three rounds, src/arena/fight-rounds.js) between builts [a, b] with styles, from seed.
 * Returns { result (the fight's: winner, how, wins, rounds), rounds: [{ winner, how, seconds, log, lock }], seconds (all the
 * rounds' fighting time together) } – each round also has its lock (lockWatch's result). With `show` each round plays on
 * after it is decided as long as the picture lets it (playOn), so its log has the flourishes and bows too.
 */
export async function runFight(builts, styles, seed, report = () => {}, show = false) {
  const fight = await createFight({ physics, builts, styles, seed, report });
  const rounds = [];
  while (!fight.over) {
    const watch = lockWatch();
    while (!fight.bout.result) { fight.step(); watch.step(fight.bout); }
    if (show) playOn(fight);
    const { winner, how, tick } = fight.bout.result;
    rounds.push({ winner, how, seconds: (tick - BOUT.count) / 60, log: fight.bout.log, lock: watch.result, tried: fight.bout.tried });
    if (!fight.over) await fight.next();
  }
  const result = fight.result;
  fight.dispose();
  return { result, rounds, seconds: rounds.reduce((sum, r) => sum + r.seconds, 0) };
}

const TELLS = { open: 'opens its claw wide', plate: 'lowers its flipper plate', rev: 'backs up, revving', steam: 'starts to steam', raise: 'raises its arm high' };
const ACTS = { throw: 'swings its throwing arm (a dry throw)', close: 'snaps its claw shut', lift: 'lifts and drags', flip: 'FLIPS', pass: 'lands a spinner pass', dash: 'BOOSTS and rams', sidestep: 'steps aside (olé!)', pinch: 'pinches at the plug', strike: 'strikes at the plug', bonk: 'BONKS it with its arm' };
const FX_ON = { loose: 'rattles: a piece is coming loose', unplug: 'has a wire popped out', dizzy: 'is dizzy', hot: 'runs hot: wheels let go', lifted: 'has its wheels in the air', flipped: 'is on its side', grabbed: 'is GRABBED', flat: 'has a FLAT tyre' };
const SHOWS = { faceoff: 'swaggers in the face-off', taunt: 'taunts', comeon: 'rocks: "come on!"', feint: 'swerves: a feint', hunt: 'eyes a plug', pop: 'POPS the plug out', bow: 'bows', cheer: 'cheers' };
const FX_OFF = { loose: 'loses a piece', dizzy: 'is clear-headed again', hot: 'has cooled down', lifted: 'is back on its wheels', flipped: 'is back up', grabbed: 'is free again' };

/** One log event as a line a person can read; names = [the first robot's, the second's]. */
export function describe(e, names) {
  const who = names[e.robot], t = `${(e.tick / 60).toFixed(2).padStart(5)} s  ${who.padEnd(8)}`;
  switch (e.kind) {
    case 'tactic': return `${t} tactic → ${e.id}`;
    case 'reflex': return `${t} reflex → ${e.id}`;
    case 'done': return `${t} ${e.id} ${e.ok ? 'done' : 'gave up'}`;
    case 'tell': return `${t} (tell) ${TELLS[e.what] ?? e.what}`;
    case 'act': return `${t} ${ACTS[e.what] ?? e.what}`;
    case 'tool': return `${t} hits with its ${e.tool} (part ${e.on}, force ${e.force})`;
    case 'fx': return `${t} ${e.on ? FX_ON[e.fx] : FX_OFF[e.fx] ?? `${e.fx} over`}${e.piece ? ` [${e.piece}]` : ''}${e.why ? ` (${e.why})` : ''}`;
    case 'horn': return `${t} honks`;
    case 'help': return `${t} (help) ${e.what === 'flip' ? 'nearly over' : 'nearly up'} (up ${e.up}): a nudge of ${e.extra} rad/s`;
    case 'snap': return `${t} snaps its plate up under the other robot's ${e.side}`;
    case 'weak': return `${t} its snap tipped nothing: too little power for the flipper`;
    case 'show': return `${t} (show) ${SHOWS[e.what] ?? e.what}${e.move ? ` (${e.move})` : ''}${e.why ? ` – ${e.why}` : ''}${e.n ? ` [part ${e.n}]` : ''}`;
    case 'break': return `${t} breaks off: ${e.move}${e.why ? ` (${e.why})` : ''}`;
    case 'beep': return `${t} (dance) beeps ${e.note}`;
    case 'crane': return `${t} (crane) ${e.what === 'hook' ? 'is hooked and lifted onto its wheels' : 'is set down'}`;
    case 'say': return `${t} Hannes: ${T.hannesSays[e.key] ?? e.key}`;
    case 'won': return `${t} WINS (${e.how}${e.paddles ? `: the judges ${e.paddles.join('')} for ${e.why}` : ''})`;
    default: return `${t} ${JSON.stringify(e)}`;
  }
}

/** The tool robots of the win table: robot name → the part that is its tool. */
export const TOOL_PAIRS = { krabbi: 'claw', starter: 'servo-disk', flippi: 'flipper', 'flippi@power-pack': 'flipper', spinnerBot: 'spinner', boosterCar: 'booster' };

/**
 * What a tool is worth: robot `name` against the same robot without its tool part (both with its own brain style), over
 * seeds 0 … n − 1, the corners swapped every other bout. Returns { wins: [with, without], how, moves } – how the bouts
 * were won, and how often each move, tool hit and effect showed up (on the robot without the tool: 'bare …').
 */
export async function toolWorth(name, part, n) {
  const r = robotByName(name), builts = [buildRobot(r.data, () => {}), buildRobot(without(r.data, part), () => {})];
  const wins = [0, 0], how = {}, moves = {};
  for (let seed = 0; seed < n; seed++) {
    const swap = seed % 2, res = await runBout(swap ? [builts[1], builts[0]] : builts, [r.style, r.style], seed);
    wins[swap ? 1 - res.result.winner : res.result.winner]++;
    how[res.result.how] = (how[res.result.how] ?? 0) + 1;
    for (const e of res.bout.log) {
      const k = e.kind === 'act' ? e.what : e.kind === 'tool' ? `${e.tool} hit` : e.kind === 'fx' && e.on ? e.fx : null;
      if (k) moves[(e.robot === swap ? '' : 'bare ') + k] = (moves[(e.robot === swap ? '' : 'bare ') + k] ?? 0) + 1;
    }
    res.bout.dispose();
  }
  return { wins, how, moves };
}

/**
 * Flips by power source: flipper robot `name` on each of `sources` against each robot of `foes` (each with its own
 * style; the flipper robot careful), seeds 0 … n − 1. Per pair: snaps (its plate snapped up under the other robot),
 * flips (the other robot on its side or back within 2 s of a snap), helped (of those, the flip help gave the last
 * nudge) and wins. Returns rows { source, foe, snaps, flips, helped, wins }.
 */
export async function flipCount(name, sources, foes, n) {
  const rows = [];
  for (const source of sources) {
    const a = robotByName(`${name}@${source}`), flipper = buildRobot(a.data, () => {});
    for (const foe of foes) {
      const b = robotByName(foe), other = buildRobot(b.data, () => {}), row = { source, foe, snaps: 0, flips: 0, helped: 0, wins: 0 };
      for (let seed = 0; seed < n; seed++) {
        const { result, bout } = await runBout([flipper, other], ['careful', b.style], seed);
        const snaps = bout.log.filter(e => e.robot === 0 && e.kind === 'act' && e.what === 'flip');
        const soon = e => snaps.some(s => e.tick >= s.tick && e.tick - s.tick < 120);
        row.snaps += snaps.length;
        row.flips += bout.log.filter(e => e.robot === 1 && e.kind === 'fx' && e.fx === 'flipped' && e.on && soon(e)).length;
        row.helped += bout.log.filter(e => e.robot === 1 && e.kind === 'help' && e.what === 'flip' && soon(e)).length;
        if (result.winner === 0) row.wins++;
        bout.dispose();
      }
      rows.push(row);
    }
  }
  return rows;
}

/**
 * Turn physics robot `bot` over in the middle of the ring: by `angle` radians about `axis`, standing still, its lowest
 * point just over the canvas – onto its back, its side or its nose, to see whether it gets up.
 */
export function turnOver(bot, axis, angle) {
  const c = bot.main.translation(), low = bot.hoist(new Quaternion().setFromAxisAngle(axis, angle), { x: -c.x, y: 0, z: -c.z });
  bot.hoist(new Quaternion(), { x: 0, y: TOP + 0.05 - low, z: 0 });
}

/** The ways a robot is turned over for the getting-up table: onto its back, its side, its nose. */
export const DOWN = { back: [new Vector3(1, 0, 0), Math.PI], side: [new Vector3(0, 0, 1), Math.PI / 2], nose: [new Vector3(1, 0, 0), Math.PI / 2] };
const LUMP = { id: 'lump', v: 1, name: '', parts: [{ n: 1, part: 'brain' }], wires: [] };   // a robot that can't move at all

/**
 * Getting up by build: robot `name` turned over each of `ways` (default: each way of DOWN; seeds 0 … n − 1, every other one the other way round)
 * in the middle of the ring, the other robot a lump that can't move. Returns { down, up, helped, ways: { back: […], … } }
 * – how many times it lay down, how many it got up before the knock-out (of those, helped by the getting-up help), and
 * per way a mark for each try: seconds to get up (+ 'h' helped), 'KO', 'out', or 'x' (it never lay down: it fell back
 * onto its wheels at once).
 */
export async function getsUp(name, n, ways = Object.keys(DOWN)) {
  const r = robotByName(name), built = buildRobot(r.data, () => {}), lump = buildRobot(LUMP, () => {});
  const out = { down: 0, up: 0, helped: 0, ways: {} };
  for (const way of ways) {
    const [axis, angle] = DOWN[way];
    out.ways[way] = [];
    for (let seed = 0; seed < n; seed++) {
      const bout = await createBout({ physics, builts: [built, lump], styles: [r.style, 'his'], seed });
      while (bout.tick < BOUT.count) bout.step();
      const from = bout.log.length;
      turnOver(bout.bots[0], axis, seed % 2 ? -angle : angle);
      for (let t = 0; t < BOUT.koAfter + (BOUT.koCount + 2) * 60 && !bout.result; t++) bout.step();
      const mine = bout.log.slice(from).filter(e => e.robot === 0), down = mine.find(e => e.kind === 'fx' && e.fx === 'flipped' && e.on);
      const up = down && mine.find(e => e.kind === 'fx' && e.fx === 'flipped' && !e.on), helped = mine.some(e => e.kind === 'help');
      if (down) out.down++;
      if (up) { out.up++; if (helped) out.helped++; }
      out.ways[way].push(!down ? 'x' : up ? `${((up.tick - down.tick) / 60).toFixed(1)}${helped ? 'h' : ''}` : bout.result?.how === 'out' ? 'out' : 'KO');
      bout.dispose();
    }
  }
  return out;
}

/** A 3- or 4-wheeler (car3, car4) with a brain on top, a battery box on its back and a spinner on `on` ([part, socket]). */
const spinCar = (chassis, on) => ({ id: 'spin-car', v: 1, name: '', parts: [
  { n: 1, part: chassis }, { n: 2, part: 'brain', on: [1, 'top'], turn: 0 }, { n: 3, part: 'power-aa', on: [1, 'back'], turn: 0 },
  { n: 4, part: 'spinner', on, turn: 0 }], wires: [{ from: 3, to: 1 }, { from: 3, to: 4 }] });
/** Spinner mounts, from low and wide to high: name → saved robot. */
export const SPIN_MOUNTS = {
  'car4 front (low, wide)': () => spinCar('chassis-car4', [1, 'front']),
  'box front (spinnerBot)': BUILDS.spinnerBot,
  'car3 front': () => spinCar('chassis-car3', [1, 'front']),
  'car3 brain front (high)': () => spinCar('chassis-car3', [2, 'front']),
};

/**
 * Spinner self-tips by mount: each robot of SPIN_MOUNTS against `foe`, seeds 0 … n − 1. Per mount: how often it lay on
 * its own side or back (self), how often the other robot did, the other robot's parts knocked loose, its spinner's hits
 * and its wins. Returns rows.
 */
export async function spinTips(foe, n) {
  const b = robotByName(foe), other = buildRobot(b.data, () => {}), rows = [];
  for (const [mount, make] of Object.entries(SPIN_MOUNTS)) {
    const robot = buildRobot(make(), () => {}), row = { mount, self: 0, them: 0, loose: 0, hits: 0, wins: 0 };
    for (let seed = 0; seed < n; seed++) {
      const { result, bout } = await runBout([robot, other], ['his', b.style], seed);
      for (const e of bout.log) {
        if (e.kind === 'fx' && e.fx === 'flipped' && e.on) row[e.robot ? 'them' : 'self']++;
        if (e.kind === 'fx' && e.fx === 'loose' && e.on && e.robot === 1) row.loose++;
        if (e.kind === 'tool' && e.robot === 0) row.hits++;
      }
      if (result.winner === 0) row.wins++;
      bout.dispose();
    }
    rows.push(row);
  }
  return rows;
}

/** The ladder: robot `name` (with its own style) against each robot of `foes`, seeds 0 … n − 1. Returns rows { foe, wins, how }. */
export async function ladder(name, foes, n) {
  const a = robotByName(name), mine = buildRobot(a.data, () => {}), rows = [];
  for (const foe of foes) {
    const b = robotByName(foe), other = buildRobot(b.data, () => {}), row = { foe, wins: 0, how: {} };
    for (let seed = 0; seed < n; seed++) {
      const { result, bout } = await runBout([mine, other], [a.style, b.style], seed);
      if (result.winner === 0) row.wins++;
      const k = `${result.winner ? 'lost' : 'won'} ${result.how}`;
      row.how[k] = (row.how[k] ?? 0) + 1;
      bout.dispose();
    }
    rows.push(row);
  }
  return rows;
}

/** The counter sets of the counters table: none, each alone, both. */
export const COUNTER_SETS = ['', '+brynja', '+lod', '+brynja+lod'];

/**
 * Counters against a flipper: each robot of `bases` plain and with each set of COUNTER_SETS (with its own brain style,
 * or `style`) against `foe`, seeds 0 … n − 1, the corners swapped every other bout. Per row: its wins, how the bouts went, how often it
 * was flipped (on its side or back) and how often the flipper's snaps hit it. Returns rows { name, wins, how, flipped, snaps }.
 */
export async function counterTable(foe, bases, n, style) {
  const b = robotByName(foe), other = buildRobot(b.data, () => {}), rows = [];
  for (const base of bases) {
    for (const set of COUNTER_SETS) {
      const name = base + set, a = { ...robotByName(name), ...(style && { style }) }, mine = buildRobot(a.data, () => {});
      const row = { name, wins: 0, how: {}, flipped: 0, snaps: 0 };
      for (let seed = 0; seed < n; seed++) {
        const swap = seed % 2, me = swap ? 1 : 0;
        const { result, bout } = await runBout(swap ? [other, mine] : [mine, other], swap ? [b.style, a.style] : [a.style, b.style], seed);
        const won = result.winner === me;
        if (won) row.wins++;
        const k = `${won ? 'won' : 'lost'} ${result.how}`;
        row.how[k] = (row.how[k] ?? 0) + 1;
        for (const e of bout.log) {
          if (e.robot === me && e.kind === 'fx' && e.fx === 'flipped' && e.on) row.flipped++;
          if (e.robot !== me && e.kind === 'act' && e.what === 'flip') row.snaps++;
        }
        bout.dispose();
      }
      rows.push(row);
    }
  }
  return rows;
}

/** The robots a table's rows are by default: his starter plain and with each counter, and Kubbur the same. */
export const TABLE_BUILDS = ['starter', 'starter+wheels', 'starter+lod', 'starter+brynja', 'kubbur', 'kubbur+wheels', 'kubbur+lod', 'kubbur+brynja'];
/** … and the robots it fights. */
export const TABLE_FOES = ['kubbur', 'krabbi', 'flippi', 'flippi@power-pack'];
/** Everyone in the tourney: the roster (Flippi on a pack too), his starter plain and with counters, and tool robots he might build. */
export const TOURNEY = ['kubbur', 'krabbi', 'flippi', 'flippi@power-pack', 'starter', 'starter+lod', 'starter+brynja', 'starter+wheels',
  'flipperCar', 'spinnerBot', 'boosterCar', 'strongArm', 'tentacleClaw', 'octopus'];

const fighters = new Map();
/** Robot `name` built, with its brain style (kept: the same robot is used for bout after bout). */
function fighter(name) {
  if (!fighters.has(name)) { const r = robotByName(name); fighters.set(name, { ...r, built: buildRobot(r.data, () => {}) }); }
  return fighters.get(name);
}

/**
 * One bout between robots `a` and `b` (names), from `seed`: `a` stands in the first corner for an even seed, the second for
 * an odd one. Returns { won (`a` won), seconds (the fight's length), how ('out', 'ko', 'points') }. With `rounds` it is a
 * whole fight (best of three) and also returns the rounds: [{ won (`a` won the round), how, seconds, lock }], seconds = all of them.
 */
export async function meet(a, b, seed, rounds = false) {
  const A = fighter(a), B = fighter(b), swap = seed % 2;
  const builts = swap ? [B.built, A.built] : [A.built, B.built], styles = swap ? [B.style, A.style] : [A.style, B.style];
  if (rounds) {
    const f = await runFight(builts, styles, seed);
    return { won: f.result.winner === swap, seconds: f.seconds, how: f.result.how, rounds: f.rounds.map(r => ({ won: r.winner === swap, how: r.how, seconds: r.seconds, lock: r.lock })) };
  }
  const { result, bout } = await runBout(builts, styles, seed);
  bout.dispose();
  return { won: result.winner === swap, seconds: (result.tick - BOUT.count) / 60, how: result.how };
}

/** The middle one of a list of numbers (the upper one of two). */
export const median = list => [...list].sort((x, y) => x - y)[Math.floor(list.length / 2)];

/**
 * Wins and the length of bouts: each robot of `names` against each of `foes`, seeds 0 … n − 1. Returns rows
 * { name, cells: [{ foe, wins, seconds: [the bouts' lengths], rounds: [every round played: { won, how, seconds, lock }] }] }
 * (with `rounds`: whole fights, best of three, seconds = a fight's fighting time; else rounds is empty).
 */
export async function table(names, foes, n, rounds = false) {
  const rows = [];
  for (const name of names) {
    const cells = [];
    for (const foe of foes) {
      const cell = { foe, wins: 0, seconds: [], rounds: [] };
      for (let seed = 0; seed < n; seed++) {
        const r = await meet(name, foe, seed, rounds);
        if (r.won) cell.wins++;
        cell.seconds.push(r.seconds);
        cell.rounds.push(...(r.rounds ?? []));
      }
      cells.push(cell);
    }
    rows.push({ name, cells });
  }
  return rows;
}

/**
 * Everyone of `names` against everyone else, seeds 0 … n − 1 (FIGHTS.md §6: no build may win more than 60 %). Returns
 * { rows: [{ name, wins, bouts, seconds: [its bouts' lengths] }], seconds: [every bout's length] } (`rounds`: whole fights).
 */
export async function tourney(names, n, rounds = false) {
  const rows = names.map(name => ({ name, wins: 0, bouts: 0, seconds: [] })), seconds = [];
  for (let i = 0; i < names.length; i++) {
    for (let j = i + 1; j < names.length; j++) {
      for (let seed = 0; seed < n; seed++) {
        const r = await meet(names[i], names[j], seed, rounds);
        rows[r.won ? i : j].wins++;
        for (const row of [rows[i], rows[j]]) { row.bouts++; row.seconds.push(r.seconds); }
        seconds.push(r.seconds);
      }
    }
  }
  return { rows, seconds };
}

/** His builds in the answers table (src/arena/answers.js): the starter plain and with each counter, the claw robots, the weak tool robots. */
export const ADAPT_BUILDS = ['starter', 'starter+lod', 'starter+brynja', 'starter+wheels', 'starter+brynja+lod', 'strongArm', 'tentacleClaw', 'octopus',
  'flipperCar', 'spinnerBot', 'boosterCar'];

/** Opponent `foe` as it comes to a bout after he beat it with a robot of trick `trick` (a robot name for robotByName): its plain self when it has no answer. */
export function answeredName(foe, trick) {
  const adapt = freshAdapt();
  adapt.seen[foe] = trick;
  return [foe, ...answerFor(adapt, foe).adds].join('+');
}

/**
 * What his builds are worth against opponents that answer (D-170): each of `builds` against every opponent of the roster plain
 * and as it comes after it saw him win with each trick that has an answer, seeds 0 … n − 1. Returns { foes (the opponents'
 * names, plain first), rows: [{ name, trick, plain (wins against each plain opponent), own (wins against each opponent as it
 * answers this build's own trick – the build that keeps being used), wins (wins against every one of `foes`) }] }
 * (`rounds`: whole fights, best of three).
 */
export async function adaptTable(builds, n, rounds = false) {
  const plain = Object.keys(ROSTER), tricks = builds.map(name => trickOf(robotByName(name).data));
  const foes = [...new Set([...plain, ...plain.flatMap(foe => tricks.map(t => answeredName(foe, t)))])];
  const rows = (await table(builds, foes, n, rounds)).map((row, i) => {
    const wins = row.cells.map(c => c.wins), at = name => wins[foes.indexOf(name)];
    return { name: row.name, trick: tricks[i], plain: plain.map(at), own: plain.map(foe => at(answeredName(foe, tricks[i]))), wins };
  });
  return { foes, rows };
}

/** The match-ups of the tips table: his robot (with his brain) against another, each losing in its own way. */
export const TIP_PAIRS = [
  ['starter', 'flippi'], ['starter', 'flippi@power-pack'], ['starter+brynja', 'flippi@power-pack'], ['starter+lod', 'flippi@power-pack'],
  ['kubbur', 'flippi'], ['flipperCar', 'kubbur+lod'], ['starter', 'krabbi'], ['flippi~flipper', 'kubbur'],
];

/**
 * Hannes's tips after lost bouts (src/arena/tips.js): each pair of TIP_PAIRS (the first robot with his brain, the other
 * with its own), seeds 0 … n − 1. Returns rows { pair, lost, tips (tip key → how many times), example (one lost
 * bout's facts) }.
 */
export async function tipsTable(n) {
  const rows = [];
  for (const [a, b] of TIP_PAIRS) {
    const A = robotByName(a), B = robotByName(b), builts = [buildRobot(A.data, () => {}), buildRobot(B.data, () => {})];
    const row = { pair: `${a} vs ${b}`, lost: 0, tips: {}, example: '' };
    for (let seed = 0; seed < n; seed++) {
      const { result, bout } = await runBout(builts, ['his', B.style], seed);
      const tip = tipFor(bout.log, result, bout.sheets, 0);
      if (tip) {
        row.lost++;
        row.tips[tip.key] = (row.tips[tip.key] ?? 0) + 1;
        const f = boutFacts(bout.log, result, bout.sheets, 0);
        row.example ||= Object.entries(f).filter(([, v]) => v).map(([k, v]) => (v === true ? k : `${k} ${v}`)).join(', ');
      }
      bout.dispose();
    }
    rows.push(row);
  }
  return rows;
}

/**
 * The show moments the humor table counts, from a round's log: the face-off swagger, a taunt, backing off to charge
 * again (charge; of those, after losing a shove: losing; with the "come on!" rock: comeon), a flank's feint, a cable
 * hunt (its eyes on a plug) and the plug it popped, a bow, a winner's cheer.
 */
export const MOMENTS = ['faceoff', 'taunt', 'charge', 'losing', 'comeon', 'feint', 'hunt', 'pop', 'bow', 'cheer'];
/** The moments in the middle of a round (not the face-off, the bow or the cheer, which every round has). */
const MIDDLE = ['taunt', 'charge', 'feint', 'hunt', 'pop'];

/** The show moments of one log event (MOMENTS), as a list (a break that backs off after losing a shove is two). */
function momentsOf(e) {
  if (e.kind === 'show') return [e.what];
  if (e.kind === 'break' && e.move === 'feint') return e.why === 'losing' ? ['charge', 'losing'] : ['charge'];
  return [];
}

/**
 * The fight's show (the humor table): robot `a` against each of `foes`, whole fights over seeds 0 … n − 1 (the corners
 * swapped every other fight), every round played on after it is decided as the picture does it (playOn). Per foe:
 * { foe, fights, wins (a's), moments (MOMENTS → how many in all), middle (the fights' counts of moments in the middle of
 * a round), others (the fights' counts of moments besides the face-off), huntable (fights where a robot could hunt a
 * plug), popped (of those, fights where a hunt popped a plug), pulled (fights where a claw pulled a plug out, hunting or
 * grabbing: on purpose too), unplugs (plugs popped in all, on purpose or not),
 * locked, steps (steps in a clinch, steps of fighting), longest (the longest clinch, steps), rounds }.
 */
export async function humorTable(a, foes, n) {
  const rows = [], A = fighter(a);
  for (const foe of foes) {
    const B = fighter(foe), row = { foe, fights: n, wins: 0, moments: Object.fromEntries(MOMENTS.map(k => [k, 0])), middle: [], others: [],
      huntable: 0, popped: 0, pulled: 0, unplugs: 0, locked: 0, steps: 0, longest: 0, rounds: 0 };
    for (let seed = 0; seed < n; seed++) {
      const swap = seed % 2, builts = swap ? [B.built, A.built] : [A.built, B.built], styles = swap ? [B.style, A.style] : [A.style, B.style];
      const f = await runFight(builts, styles, seed, () => {}, true);
      if (f.result.winner === swap) row.wins++;
      let middle = 0, others = 0, pops = 0, pulls = 0, hunts = false;
      for (const r of f.rounds) {
        row.rounds++;
        row.locked += r.lock.locked; row.steps += r.lock.steps; row.longest = Math.max(row.longest, r.lock.longest);
        hunts ||= r.tried.some(t => t.includes('hunt'));
        for (const e of r.log) {
          for (const k of momentsOf(e)) {
            row.moments[k]++;
            if (MIDDLE.includes(k)) middle++;
            if (k !== 'faceoff' && k !== 'losing' && k !== 'comeon') others++;
            if (k === 'pop') pops++;
          }
          if (e.kind === 'fx' && e.fx === 'unplug' && e.on) { row.unplugs++; if (e.how === 'pull') pulls++; }
        }
      }
      row.middle.push(middle); row.others.push(others);
      if (hunts) { row.huntable++; if (pops) row.popped++; }
      if (pops || pulls) row.pulled++;
    }
    rows.push(row);
  }
  return rows;
}

/** The command line: a table of bouts, one bout's log, or one of the lab's tables (see the top of this file). */
async function main() {
  const arg = Object.fromEntries(process.argv.slice(2).map(a => a.replace(/^--/, '').split('=')));
  if (arg.tools) {
    for (const [name, part] of Object.entries(TOOL_PAIRS)) {
      const t = await toolWorth(name, part, Number(arg.tools));
      console.log(`${name.padEnd(18)} with ${part.padEnd(10)} ${t.wins[0]} – ${t.wins[1]} without | ${JSON.stringify(t.how)} | ${JSON.stringify(t.moves)}`);
    }
    return;
  }
  if (arg.flips) {
    for (const r of await flipCount(arg.a ?? 'flippi', ['power-aa', 'power-pack', 'power-lightning'], ['kubbur', 'krabbi', 'starter', 'flippi', 'octopus'], Number(arg.flips))) {
      console.log(`${(arg.a ?? 'flippi')} on ${r.source.padEnd(15)} vs ${r.foe.padEnd(8)} snaps ${String(r.snaps).padStart(3)}, flips ${String(r.flips).padStart(2)} (helped ${r.helped}), won ${r.wins}/${arg.flips}`);
    }
    return;
  }
  if (arg.right) {
    for (const name of ['starter', 'kubbur', 'krabbi', 'flippi', 'flipperCar', 'tentacleClaw', 'strongArm', 'octopus']) {
      const t = await getsUp(name, Number(arg.right));
      console.log(`${name.padEnd(13)} up ${String(t.up).padStart(2)}/${t.down} (helped ${t.helped}) | ${Object.entries(t.ways).map(([w, m]) => `${w} ${m.join(' ')}`).join(' | ')}`);
    }
    return;
  }
  if (arg.spin) {
    for (const r of await spinTips(arg.b ?? 'kubbur', Number(arg.spin))) {
      console.log(`${r.mount.padEnd(24)} self-tips ${r.self} | the other tipped ${r.them} | its parts knocked loose ${r.loose} | spinner hits ${r.hits} | won ${r.wins}/${arg.spin}`);
    }
    return;
  }
  if (arg.tips) {
    for (const r of await tipsTable(Number(arg.tips))) console.log(`${r.pair.padEnd(40)} lost ${String(r.lost).padStart(2)}/${arg.tips} | ${JSON.stringify(r.tips)} | e.g. ${r.example}`);
    return;
  }
  if (arg.counters) {
    const foe = arg.b ?? 'flippi', bases = (arg.a ?? 'kubbur,starter').split(',');
    for (const r of await counterTable(foe, bases, Number(arg.counters), arg.as)) {
      console.log(`${r.name.padEnd(20)} vs ${foe.padEnd(8)} ${String(r.wins).padStart(2)} – ${String(arg.counters - r.wins).padEnd(2)} | flipped ${String(r.flipped).padStart(2)}, snaps at it ${String(r.snaps).padStart(2)} | ${JSON.stringify(r.how)}`);
    }
    return;
  }
  if (arg.humor) {
    const a = arg.a ?? 'starter', n = Number(arg.humor), mean = list => (list.reduce((s, x) => s + x, 0) / list.length).toFixed(1);
    for (const r of await humorTable(a, (arg.b ?? 'kubbur,flippi').split(','), n)) {
      const per = Object.entries(r.moments).map(([k, v]) => `${k} ${(v / n).toFixed(2)}`).join(', ');
      console.log(`${a} vs ${r.foe}: ${r.wins}-${n - r.wins} in ${n} fights (${(r.rounds / n).toFixed(2)} rounds a fight)`);
      console.log(`  per fight: ${per}`);
      console.log(`  besides the face-off ${mean(r.others)} a fight (fewest ${Math.min(...r.others)}, ${r.others.filter(x => x >= 2).length}/${n} fights ≥ 2); in the middle of rounds ${mean(r.middle)} a fight`);
      console.log(`  plugs: a claw pulled one out (a hunt's, or a grab's) in ${r.pulled}/${n} fights (${(r.pulled / n * 100).toFixed(0)} %); a hunt popped one in ${r.popped}/${r.huntable} fights a robot could hunt, ${r.unplugs} popped in all`);
      console.log(`  clinches: ${(r.locked / r.steps * 100).toFixed(0)} % of the time, the longest ${(r.longest / 60).toFixed(1)} s`);
    }
    return;
  }
  const rounds = 'rounds' in arg;
  if (arg.fights) {
    const foes = (arg.b ?? 'kubbur,krabbi,flippi').split(','), n = Number(arg.fights);
    console.log(`${'robot'.padEnd(18)} ${foes.map(f => f.padEnd(10)).join(' ')}| the rounds: out / ko / points, a round lasts (mean), rounds per fight | clinches: locked share of the time, rounds with a lock over 3 s, the longest lock`);
    for (const r of await table((arg.a ?? 'starter,starter+brynja,starter+lod,starter+wheels').split(','), foes, n, true)) {
      const played = r.cells.flatMap(c => c.rounds), pct = how => (played.filter(x => x.how === how).length / played.length * 100).toFixed(0).padStart(2);
      const mean = played.reduce((sum, x) => sum + x.seconds, 0) / played.length;
      const locked = played.reduce((sum, x) => sum + x.lock.locked, 0) / played.reduce((sum, x) => sum + x.lock.steps, 0);
      const long = played.filter(x => x.lock.longest > 180).length / played.length, longest = Math.max(...played.map(x => x.lock.longest)) / 60;
      console.log(`${r.name.padEnd(18)} ${r.cells.map(c => `${c.wins}-${n - c.wins}`.padEnd(10)).join(' ')}| ${pct('out')} / ${pct('ko')} / ${pct('points')} %, ${mean.toFixed(1)} s, ${(played.length / (n * foes.length)).toFixed(2)} | ${(locked * 100).toFixed(0)} %, ${(long * 100).toFixed(0)} %, ${longest.toFixed(1)} s`);
    }
    return;
  }
  if (arg.table) {
    const foes = (arg.b ?? TABLE_FOES.join(',')).split(','), n = Number(arg.table), all = [];
    for (const r of await table((arg.a ?? TABLE_BUILDS.join(',')).split(','), foes, n, rounds)) {
      all.push(...r.cells.flatMap(c => c.seconds));
      console.log(r.name.padEnd(18), r.cells.map(c => `${String(c.wins).padStart(2)}-${String(n - c.wins).padEnd(2)} ${median(c.seconds).toFixed(0).padStart(2)} s`).join(' | '));
    }
    console.log(`foes: ${foes.join(' | ')}; a bout lasts ${median(all).toFixed(1)} s (middle one), ${(all.filter(x => x < 5).length / all.length * 100).toFixed(0)} % under 5 s`);
    return;
  }
  if (arg.adapt) {
    const n = Number(arg.adapt), { foes, rows } = await adaptTable((arg.a ?? ADAPT_BUILDS.join(',')).split(','), n, rounds);
    const names = Object.keys(ROSTER).join(' | ');
    console.log(`${'build'.padEnd(20)} trick    | each opponent plain: ${names} | each one answering this trick: ${names}`);
    for (const r of rows) console.log(`${r.name.padEnd(20)} ${r.trick.padEnd(8)} | ${r.plain.map(w => `${w}-${n - w}`.padEnd(5)).join(' | ')} | ${r.own.map(w => `${w}-${n - w}`.padEnd(5)).join(' | ')}`);
    for (const [i, foe] of foes.entries()) {
      const best = rows.map(r => ({ name: r.name, wins: r.wins[i] })).sort((x, y) => y.wins - x.wins)[0];
      console.log(`${foe.padEnd(22)} the best build against it: ${best.name} ${best.wins}-${n - best.wins} (${(best.wins / n * 100).toFixed(0)} %)`);
    }
    return;
  }
  if (arg.tourney) {
    const { rows, seconds } = await tourney(TOURNEY, Number(arg.tourney), rounds);
    for (const r of rows.sort((x, y) => y.wins - x.wins)) console.log(`${r.name.padEnd(18)} wins ${String(r.wins).padStart(3)} of ${r.bouts} = ${(r.wins / r.bouts * 100).toFixed(0)} %, its bouts last ${median(r.seconds).toFixed(1)} s`);
    console.log(`a bout lasts ${median(seconds).toFixed(1)} s (middle one), ${(seconds.filter(x => x < 5).length / seconds.length * 100).toFixed(0)} % under 5 s, ${(seconds.filter(x => x >= 29.9).length / seconds.length * 100).toFixed(0)} % to the end of the time`);
    return;
  }
  if (arg.ladder) {
    for (const r of await ladder(arg.a ?? 'starter', ['kubbur', 'krabbi', 'flippi', 'flippi@power-pack'], Number(arg.ladder))) {
      console.log(`${(arg.a ?? 'starter')} vs ${r.foe.padEnd(18)} ${r.wins} – ${arg.ladder - r.wins} | ${JSON.stringify(r.how)}`);
    }
    return;
  }
  const a = robotByName(arg.a ?? 'starter'), b = robotByName(arg.b ?? 'kubbur');
  const styles = [arg.as ?? 'his', arg.bs ?? b.style], names = [arg.a ?? 'starter', arg.b ?? 'kubbur'];
  const builts = [buildRobot(a.data, console.log), buildRobot(b.data, console.log)];
  if (arg.log !== undefined) {
    const r = await runBout(builts, styles, Number(arg.log));
    console.log(`${names[0]} (${styles[0]}: ${r.bout.tried[0].join(', ')}) vs ${names[1]} (${styles[1]}: ${r.bout.tried[1].join(', ')}), seed ${arg.log}`);
    for (const e of r.bout.log) console.log(describe(e, names));
    r.bout.dispose();
    return;
  }
  const [from, to] = (arg.seeds ?? '0-11').split('-').map(Number);
  const wins = [0, 0], how = {}, tools = [{}, {}], fx = [{}, {}];
  for (let seed = from; seed <= to; seed++) {
    const r = await runBout(builts, styles, seed);
    wins[r.result.winner]++; how[r.result.how] = (how[r.result.how] ?? 0) + 1;
    for (const e of r.bout.log) {
      if (e.kind === 'tool') tools[e.robot][e.tool] = (tools[e.robot][e.tool] ?? 0) + 1;
      if (e.kind === 'fx' && e.on) fx[e.robot][e.fx] = (fx[e.robot][e.fx] ?? 0) + 1;
    }
    const top = r.tactics.map(t => Object.entries(t).sort((x, y) => y[1] - x[1]).slice(0, 3).map(([k, v]) => `${k} ${(v / 60).toFixed(1)}s`).join(', '));
    console.log(`seed ${seed}: ${names[r.result.winner]} by ${r.result.how} at ${((r.result.tick - BOUT.count) / 60).toFixed(1)} s | ${top[0]} | ${top[1]}`);
    r.bout.dispose();
  }
  console.log(`${names[0]} ${wins[0]} – ${wins[1]} ${names[1]}; ${JSON.stringify(how)}; tool hits ${JSON.stringify(tools)}; effects ${JSON.stringify(fx)}`);
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}`) await main();
