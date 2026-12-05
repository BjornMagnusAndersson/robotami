/* The fight lab (FIGHTS.md §6), all in Node – no browser: runs sumo bouts (src/arena/bout.js) between two robots and
   prints who won, how and with what, or one bout's log as plain lines a person can read.
     node tools/fight.mjs [--a=starter] [--b=kubbur] [--seeds=0-11] [--log=seed]
     node tools/fight.mjs --tools=10      the win table: each tool robot against the same robot without its tool
   A robot is the starter ('starter'), an opponent of the roster (src/arena/roster.js, with its own style) or one of
   the example builds (tools/builds.mjs BUILDS, e.g. flipperCar); --as=style / --bs=style give it another brain style
   (src/arena/brain.js STYLES; the first robot is 'his' unless told). 'name~part' is that robot without that part
   (e.g. krabbi~claw: Krabbi with no claw), 'name@source' that robot on another power source (e.g. flippi@power-pack).
   --log=seed prints that bout step by step.
   Also used by tools/test/fight.test.mjs (runBout, describe, robotByName, toolWorth). */
import { PARTS } from '../src/parts/index.js';
import * as physics from '../src/sim/world.js';
import { buildRobot } from '../src/parts/build.js';
import { starterRobot } from '../src/parts/starter.js';
import { ROSTER } from '../src/arena/roster.js';
import { createBout, BOUT } from '../src/arena/bout.js';
import { BUILDS } from './builds.mjs';

const CAP = BOUT.count + BOUT.fight + 1;               // no bout runs past this many steps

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
 * part, 'name@source' = that robot with its power sources swapped for that one).
 */
export function robotByName(name) {
  if (name.includes('@')) {
    const [base, source] = name.split('@'), r = robotByName(base);
    return { ...r, data: { ...r.data, parts: r.data.parts.map(p => (PARTS.get(p.part)?.power === 'source' ? { ...p, part: source } : p)) } };
  }
  if (name.includes('~')) {
    const [base, part] = name.split('~'), r = robotByName(base);
    return { ...r, data: without(r.data, part) };
  }
  if (name === 'starter') return { data: starterRobot(), style: 'his' };
  if (ROSTER[name]) return { data: ROSTER[name].robot(), style: ROSTER[name].style };
  if (BUILDS[name]) return { data: BUILDS[name](), style: 'his' };
  throw new Error(`no robot called ${name}`);
}

/**
 * Run one bout to its end (or the cap) between builts [a, b] with styles, from seed. Returns { result, steps, hits,
 * poses (every body's pose every 60 steps: the fingerprint of "the same bout"), tactics (step counts per tactic per
 * robot), bout } – the bout is left open (dispose it).
 */
export async function runBout(builts, styles, seed, report = () => {}) {
  const bout = await createBout({ physics, builts, styles, seed, report });
  let hits = 0, poses = '';
  const tactics = [{}, {}];
  while (!bout.result && bout.tick < CAP) {
    hits += bout.step().length;
    if (bout.phase === 'fight') bout.tactics.forEach((t, i) => { tactics[i][t] = (tactics[i][t] ?? 0) + 1; });
    if (bout.tick % 60 === 0) for (const bot of bout.bots) { const p = bot.main.translation(); poses += `${p.x.toFixed(4)},${p.y.toFixed(4)},${p.z.toFixed(4)};`; }
  }
  return { result: bout.result, steps: bout.tick, hits, poses, tactics, bout };
}

const TELLS = { open: 'opens its claw wide', plate: 'lowers its flipper plate', rev: 'backs up, revving', steam: 'starts to steam' };
const ACTS = { close: 'snaps its claw shut', lift: 'lifts and drags', flip: 'FLIPS', pass: 'lands a spinner pass', dash: 'BOOSTS and rams', sidestep: 'steps aside (olé!)' };
const FX_ON = { loose: 'rattles: a piece is coming loose', unplug: 'has a wire popped out', dizzy: 'is dizzy', hot: 'runs hot: wheels let go', lifted: 'has its wheels in the air', flipped: 'is on its side', grabbed: 'is GRABBED' };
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
    case 'won': return `${t} WINS (${e.how})`;
    default: return `${t} ${JSON.stringify(e)}`;
  }
}

/** The tool robots of the win table: robot name → the part that is its tool. */
export const TOOL_PAIRS = { krabbi: 'claw', starter: 'servo-disk', flippi: 'flipper', spinnerBot: 'spinner', boosterCar: 'booster' };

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

/** The command line: a table of bouts, one bout's log, or the tools' win table (--tools=n). */
async function main() {
  const arg = Object.fromEntries(process.argv.slice(2).map(a => a.replace(/^--/, '').split('=')));
  if (arg.tools) {
    for (const [name, part] of Object.entries(TOOL_PAIRS)) {
      const t = await toolWorth(name, part, Number(arg.tools));
      console.log(`${name.padEnd(11)} with ${part.padEnd(10)} ${t.wins[0]} – ${t.wins[1]} without | ${JSON.stringify(t.how)} | ${JSON.stringify(t.moves)}`);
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
