/* The fight lab (FIGHTS.md §6), all in Node – no browser: runs sumo bouts (src/arena/bout.js) between two robots and
   prints who won, how and with what, or one bout's log as plain lines a person can read.
     node tools/fight.mjs [--a=starter] [--b=kubbur] [--seeds=0-11] [--log=seed]
     node tools/fight.mjs --tools=10      the win table: each tool robot against the same robot without its tool
     node tools/fight.mjs --flips=8 [--a=flippi]   flips by power source: a flipper robot on each source vs each robot
     node tools/fight.mjs --right=6       getting up by build: robots turned onto their back, side and nose
     node tools/fight.mjs --spin=10       spinner self-tips by mount height, against Kubbur
     node tools/fight.mjs --ladder=12 [--a=starter]  a robot against each robot of the roster (and Flippi on a pack)
   A robot is the starter ('starter'), an opponent of the roster (src/arena/roster.js, with its own style) or one of
   the example builds (tools/builds.mjs BUILDS, e.g. flipperCar); --as=style / --bs=style give it another brain style
   (src/arena/brain.js STYLES; the first robot is 'his' unless told). 'name~part' is that robot without that part
   (e.g. krabbi~claw: Krabbi with no claw), 'name@source' that robot on another power source (e.g. flippi@power-pack).
   --log=seed prints that bout step by step.
   Also used by tools/test/fight.test.mjs (runBout, describe, robotByName, toolWorth, turnOver). */
import { Matrix4, Quaternion, Vector3 } from 'three/webgpu';
import { PARTS } from '../src/parts/index.js';
import * as physics from '../src/sim/world.js';
import { buildRobot } from '../src/parts/build.js';
import { lowPoint } from '../src/sim/robot.js';
import { TOP } from '../src/arena/ring.js';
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
 * Turn physics robot `bot` (built as `built`) over in the middle of the ring: by `angle` radians about `axis`, standing
 * still, its lowest point just over the canvas – onto its back, its side or its nose, to see whether it gets up.
 */
export function turnOver(bot, built, axis, angle) {
  const q = new Quaternion().setFromAxisAngle(axis, angle), c = bot.main.translation(), middle = new Vector3(c.x, c.y, c.z);
  const at = new Vector3(), pose = new Matrix4(), m = new Matrix4(), ONE = new Vector3(1, 1, 1);
  let low = Infinity;
  for (const b of built.bodies) {
    const body = bot.body(b.key), t = body.translation(), r = body.rotation();
    at.set(t.x, t.y, t.z).sub(middle).applyQuaternion(q);
    const turned = q.clone().multiply(new Quaternion(r.x, r.y, r.z, r.w));
    body.setTranslation({ x: at.x, y: at.y + middle.y, z: at.z }, true);
    body.setRotation(turned, true);
    body.setLinvel({ x: 0, y: 0, z: 0 }, true); body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    pose.compose(at.set(at.x, at.y + middle.y, at.z), turned, ONE);
    for (const col of b.colliders) low = Math.min(low, lowPoint(col, m.multiplyMatrices(pose, col.matrix)));
  }
  for (const b of built.bodies) {
    const body = bot.body(b.key), t = body.translation();
    body.setTranslation({ x: t.x, y: t.y - low + TOP + 0.05, z: t.z }, true);
  }
}

/** The ways a robot is turned over for the getting-up table: onto its back, its side, its nose. */
export const DOWN = { back: [new Vector3(1, 0, 0), Math.PI], side: [new Vector3(0, 0, 1), Math.PI / 2], nose: [new Vector3(1, 0, 0), Math.PI / 2] };
const LUMP = { id: 'lump', v: 1, name: '', parts: [{ n: 1, part: 'brain' }], wires: [] };   // a robot that can't move at all

/**
 * Getting up by build: robot `name` turned over each way of DOWN (seeds 0 … n − 1, every other one the other way round)
 * in the middle of the ring, the other robot a lump that can't move. Returns { down, up, helped, ways: { back: […], … } }
 * – how many times it lay down, how many it got up before the knock-out (of those, helped by the getting-up help), and
 * per way a mark for each try: seconds to get up (+ 'h' helped), 'KO', 'out', or 'x' (it never lay down: it fell back
 * onto its wheels at once).
 */
export async function getsUp(name, n) {
  const r = robotByName(name), built = buildRobot(r.data, () => {}), lump = buildRobot(LUMP, () => {});
  const out = { down: 0, up: 0, helped: 0, ways: {} };
  for (const [way, [axis, angle]] of Object.entries(DOWN)) {
    out.ways[way] = [];
    for (let seed = 0; seed < n; seed++) {
      const bout = await createBout({ physics, builts: [built, lump], styles: [r.style, 'his'], seed });
      while (bout.tick < BOUT.count) bout.step();
      const from = bout.log.length;
      turnOver(bout.bots[0], built, axis, seed % 2 ? -angle : angle);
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
