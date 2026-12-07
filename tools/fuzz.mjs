/* The weird-robot fuzz: builds random robots from the real part catalogue the way a curious child (or a damaged
   save) might – parts on any free socket, deep chains, odd turns and paints, sensible and nonsense wires, and on
   purpose some broken data – and checks that every one of them behaves sanely:

     data      cleanRobot / buildRobot never throw, never change what was saved, report only the ids we broke
               on purpose (RA-S06), and give a robot that follows its own rules
     shape     every part is drawn exactly where it was placed, sits on its socket or on its spacer (no gap, not sunk
               in), and each body's physics shapes cover its meshes (a spacer's too)
     wires     every wire gets a route of real numbers through bodies that exist
     sides     a side of wheels is one plug: its wheels have power together or not at all, and writing its wires
               down (fillSides) only adds wires and changes nothing that has power (src/parts/drive.js)
     physics   a few seconds in the test hall with random driving, arm moves, boosts, plugs pulled and "start again": no
               broken numbers, nothing flies off or shoots away, nothing falls through the floor, joints hold, the
               same inputs give the same result, and "start again" puts it back on the start spot, standing still

   Those are BUGS: the test (tools/test/fuzz.test.mjs) fails on any of them. Two more things are only NOTES for the
   workshop's design – "weird is allowed", so they don't fail by themselves: a part that overlaps its parent (none
   should: a part that would sink in sits on a spacer, src/parts/seat.js) and a cable that runs through the robot (cables
   are routed round the parts; the test only limits how many still pass through on their way – one that runs into a
   part covering its port can't be helped).

     npm run fuzz                        → 40 robots from seed 1, a table of what was found
     npm run fuzz -- --count=500 --seed=7
     npm run fuzz -- --case=7:123        → replay one robot: prints its data and everything found

   Every robot comes from its own seed "<seed>:<number>", so one case replays exactly, alone.
   New rule: add a function to CHECKS (it gets the built robot) or a trick to TRICKS (it breaks the data). */
import { Box3, Matrix4, Quaternion, Vector3 } from 'three/webgpu';
import { fileURLToPath } from 'node:url';
import { PARTS } from '../src/parts/index.js';
import { cleanRobot, MAX_PARTS, STRIPES } from '../src/parts/robot.js';
import { buildRobot, partMeshes } from '../src/parts/build.js';
import { fitOnSocket, spacerShape, OVERLAP } from '../src/parts/seat.js';
import { GEMS, METALS } from '../src/gfx/paint.js';
import { createRng } from '../src/core/rng.js';
import { createWorld, GRAVITY } from '../src/sim/world.js';
import { addRobot, clearSpot, lowPoint } from '../src/sim/robot.js';
import { createBoosters } from '../src/sim/boost.js';
import { needsPower, createPower, poweredParts, POWER } from '../src/sim/power.js';
import { driveSides, fillSides, plugsOf, linksOf } from '../src/parts/drive.js';
import { wireRoutes } from '../src/parts/wires.js';
import { LAYOUT } from '../src/scenes/hall.js';
import { addToys } from '../src/sim/toys.js';
import { TOL, cableFindings } from './validate.mjs';

const SECONDS = 4;                   // how long each robot is driven
const STEPS = SECONDS * 60;
// What counts as broken physics. Servos have a strength limit (B-002), so a servo told to swing a long, heavy chain
// can't whip it round any more: measured over seeds 1–7 (300 robots each) pieces move at most about 130 units/s (it
// was about 220). Joints still stretch when a 30-part robot lands hard: up to about 2.2 units (5:105 a servo disk,
// 7:140 the claw fingers under it; the solver's 4 iterations – 8 would halve it); pieces press up to 0.8 into the floor.
const LIMITS = {
  sink: 1,                           // a physics shape this far under the floor (the floor is 1 thick) has gone through it
  joint: 1,                          // a moving piece this far from its pivot (the width of a small wheel) …
  jointSteps: 10,                    // … for this many steps in a row has come off
  torn: 2,                           // this far off even once is torn off
  speed: 200,                        // faster than this (20 m/s; a robot drives 1.4 m/s) means something shot off
  thrown: 1.5,                       // a robot left alone moves no faster than the tip of a falling pole as long as it is, times this
};

const GEM_KEYS = Object.keys(GEMS), METAL_KEYS = Object.keys(METALS);

/** A random valid paint, or sometimes none (the part's own colours). */
function randomPaint(rng) {
  if (rng.chance(0.15)) return undefined;
  return {
    main: rng.chance(0.8) ? rng.pick(GEM_KEYS) : rng.pick(METAL_KEYS), metal: rng.pick(METAL_KEYS),
    stripe: rng.chance(0.4) ? { pattern: rng.pick(STRIPES), color: rng.pick(GEM_KEYS) } : null,
  };
}

/**
 * A random robot that follows every rule: a root (mostly a chassis, sometimes anything), then parts on random
 * free sockets – bushy, or as one long chain (each part on the newest one) – with random turns and paints, and a
 * wire to most parts that need power. Returns saved-robot data.
 */
function validRobot(rng) {
  const defs = PARTS.all(), chassis = defs.filter(d => d.family === 'chassis'), carriers = defs.filter(d => d.sockets.length);
  const root = rng.chance(0.6) ? rng.pick(chassis) : rng.pick(defs);
  const robot = { id: 'fuzz', v: 1, name: '', parts: [{ n: 1, part: root.id, paint: randomPaint(rng) }], wires: [] };
  const free = root.sockets.map(s => [1, s.id]);
  const want = rng.pick([1, 2, 3, 4, 6, 6, 8, 10, 14, 20, MAX_PARTS, MAX_PARTS + 6]), chain = rng.chance(0.35);
  for (let n = 2; n <= want && free.length; n++) {
    const on = free.splice(chain ? free.length - 1 : rng.int(0, free.length - 1), 1)[0];
    const def = chain && rng.chance(0.8) ? rng.pick(carriers) : rng.pick(defs);
    robot.parts.push({ n, part: def.id, on, turn: rng.int(0, 3), paint: randomPaint(rng) });
    free.push(...def.sockets.map(s => [n, s.id]));
  }
  /** The definition of a part of the robot. */
  const kind = p => PARTS.get(p.part);
  const sources = robot.parts.filter(p => kind(p).power === 'source');
  if (sources.length) for (const p of robot.parts) if (needsPower(kind(p)) && rng.chance(0.7)) robot.wires.push({ from: rng.pick(sources).n, to: p.n });
  return robot;
}

/** The robot's real parts (a trick before may have put junk in the list). */
const realParts = robot => robot.parts.filter(p => PARTS.get(p?.part) && Number.isInteger(p.n));

/** A random real part of the robot. */
const anyPart = (robot, rng) => rng.pick(realParts(robot));

/** The next unused part number. */
const nextN = robot => Math.max(...realParts(robot).map(p => p.n)) + 1;

/** A random part id from the catalogue. */
const anyId = rng => rng.pick(PARTS.all()).id;

/**
 * The tricks: each breaks the saved data in one way a damaged save, a renamed id or a newer game version could,
 * and returns the RA-S06 details it may cause (an empty list when the game must take it silently).
 */
export const TRICKS = {
  /** A part id that doesn't exist (renamed or from a newer version), with a child that must fall off with it. */
  gonePart(robot, rng) {
    const n = nextN(robot), on = anyPart(robot, rng);
    robot.parts.push({ n, part: 'wheel-gone', on: [on.n, PARTS.get(on.part).sockets[0]?.id ?? 'top'], turn: 0 }, { n: n + 1, part: 'brain', on: [n, 'top'], turn: 1 });
    return ['part:wheel-gone'];
  },
  /** A socket id its parent doesn't have. */
  goneSocket(robot, rng) {
    const on = anyPart(robot, rng);
    robot.parts.push({ n: nextN(robot), part: anyId(rng), on: [on.n, 'nowhere'], turn: 2 });
    return [`socket:${on.part}.nowhere`];
  },
  /** Colour keys that don't exist, also names every JavaScript object has. */
  goneColour(robot, rng) {
    const key = rng.pick(['plaid', 'constructor', '__proto__', 'toString', '']);
    anyPart(robot, rng).paint = rng.pick([{ main: key }, { metal: key }, { main: 'ruby', metal: 'steel', stripe: { pattern: 'racing', color: key } }]);
    return [`colour:${key}`];
  },
  /** A stripe pattern that doesn't exist (renamed, or from a newer version). */
  gonePattern(robot, rng) {
    anyPart(robot, rng).paint = { main: 'ruby', metal: 'steel', stripe: { pattern: 'tartan', color: 'amber' } };
    return ['stripe:tartan'];
  },
  /** Paint that isn't a paint at all. */
  junkPaint(robot, rng) {
    anyPart(robot, rng).paint = rng.pick(['ruby', 7, [], null, true, { stripe: 'racing' }, { stripe: [] }, { main: 5, metal: null }]);
    return ['colour:5', 'colour:null'];
  },
  /** A turn that isn't 0–3. */
  oddTurn(robot, rng) { anyPart(robot, rng).turn = rng.pick([7, -1, 1.5, '2', null, {}]); return []; },
  /** A second part on a socket that is taken. */
  doubleSocket(robot, rng) {
    const p = anyPart(robot, rng);
    if (!Array.isArray(p.on)) return [];
    robot.parts.push({ n: nextN(robot), part: anyId(rng), on: [...p.on], turn: 0 });
    const parent = realParts(robot).find(q => q.n === p.on[0]);
    return parent ? [`socket:${parent.part}.${p.on[1]}`] : [];      // (the part we doubled may itself sit on a broken socket)
  },
  /** Two parts that sit on each other, and one that sits on itself (none has a way down to the root). */
  loop(robot) {
    const n = nextN(robot);
    robot.parts.push({ n, part: 'brain', on: [n + 1, 'top'] }, { n: n + 1, part: 'brain', on: [n, 'top'] }, { n: n + 2, part: 'brain', on: [n + 2, 'top'] });
    return [];
  },
  /** Part numbers that aren't whole numbers above 0, or are used twice; parents that can't be read. */
  oddNumbers(robot, rng) {
    const id = anyId(rng), n = nextN(robot), on = anyPart(robot, rng);
    robot.parts.push({ n: 0, part: id, on: [on.n, 'top'] }, { n: -3, part: id, on: [on.n, 'top'] }, { n: 2.5, part: id, on: [on.n, 'top'] }, { n: '4', part: id, on: [on.n, 'top'] },
      { n: on.n, part: id, on: [on.n, 'top'] }, { n, part: id, on: [] }, { n: n + 1, part: id, on: [null, null] }, { n: n + 2, part: id, on: [on.n] });
    return [`socket:${on.part}.undefined`];
  },
  /** Things in the parts list that aren't parts, and a second root. */
  junkParts(robot, rng) {
    robot.parts.push(null, 5, 'claw', [], { n: nextN(robot), part: anyId(rng) });
    return [];
  },
  /** A part without a part id. */
  noPartId(robot, rng) { robot.parts.push({ n: nextN(robot), on: [anyPart(robot, rng).n, 'top'] }); return ['part:undefined']; },
  /** The parts in any order (a child may come before its parent). */
  shuffle(robot, rng) {
    for (let i = robot.parts.length - 1; i > 0; i--) { const j = rng.int(0, i); [robot.parts[i], robot.parts[j]] = [robot.parts[j], robot.parts[i]]; }
    return [];
  },
  /** Wires that make no sense: to itself, from a part that gives no power, to nothing, twice, not a wire at all. */
  oddWires(robot, rng) {
    if (!Array.isArray(robot.wires)) return [];
    const a = anyPart(robot, rng).n, b = anyPart(robot, rng).n;
    robot.wires.push({ from: a, to: a }, { from: a, to: b }, { from: b, to: a }, { from: 99, to: a }, { from: a }, null, 7, 'wire', [], ...robot.wires.slice(0, 2));
    return [];
  },
  /** Odd names and ids, and a wire list that isn't a list. */
  oddHeader(robot, rng) {
    Object.assign(robot, rng.pick([{ name: 'x'.repeat(500) }, { name: 7, id: 12 }, { id: null, v: 99 }, { wires: 'none' }, { wires: null, name: null }]));
    return [];
  },
};

/**
 * One fuzz case from its seed: a valid random robot, and for about a third of them one to three tricks on top.
 * Returns { data, tricks: [names], allowed: [the RA-S06 details the tricks may cause] }.
 */
export function randomRobot(seed) {
  const rng = createRng(`robot:${seed}`), data = validRobot(rng), tricks = [], allowed = [];
  if (rng.chance(0.35)) {
    for (let i = rng.int(1, 3); i > 0; i--) {
      const name = rng.pick(Object.keys(TRICKS));
      tricks.push(name);
      allowed.push(...TRICKS[name](data, rng));
    }
  }
  return { data, tricks, allowed };
}

/** Problems with a cleaned robot: the rules cleanRobot promises (see src/parts/robot.js). */
export function cleanFindings(robot) {
  const out = [], seen = new Map(), spots = new Set();
  if (robot.parts.length > MAX_PARTS) out.push(`clean: ${robot.parts.length} parts, more than ${MAX_PARTS}`);
  robot.parts.forEach((p, i) => {
    const def = PARTS.get(p.part), parent = p.on && seen.get(p.on[0]);
    if (!def) out.push(`clean: part ${p.n} has the unknown id ${p.part}`);
    if (!Number.isInteger(p.n) || p.n < 1 || seen.has(p.n)) out.push(`clean: part number ${p.n} is not a new whole number`);
    if ((i === 0) !== !p.on) out.push(`clean: part ${p.n} ${p.on ? 'is the first but has a parent' : 'has no parent but is not the first'}`);
    if (p.on && !parent?.sockets.some(s => s.id === p.on[1])) out.push(`clean: part ${p.n} sits on ${p.on}, which is not a socket of an earlier part`);
    if (p.on && spots.has(p.on.join())) out.push(`clean: two parts on socket ${p.on}`);
    if (p.on && ![0, 1, 2, 3].includes(p.turn)) out.push(`clean: part ${p.n} has turn ${p.turn}`);
    const { main, metal, stripe } = p.paint ?? {};
    if (!(Object.hasOwn(GEMS, main) || Object.hasOwn(METALS, main)) || !Object.hasOwn(METALS, metal) || (stripe && !(STRIPES.includes(stripe.pattern) && Object.hasOwn(GEMS, stripe.color)))) {
      out.push(`clean: part ${p.n} has the paint ${JSON.stringify(p.paint)}`);
    }
    if (p.on) spots.add(p.on.join());
    seen.set(p.n, def);
  });
  for (const w of robot.wires) {
    if (seen.get(w.from)?.power !== 'source' || !seen.get(w.to) || !needsPower(seen.get(w.to))) out.push(`clean: wire ${w.from}→${w.to} does not run from a source to a part that uses power`);
  }
  const again = [], twice = cleanRobot(robot, (code, detail) => again.push(`${code} ${detail}`));
  if (JSON.stringify(twice) !== JSON.stringify(robot) || again.length) out.push(`clean: cleaning a clean robot changed it or reported ${again}`);
  return out;
}

/** "1.23, 4.56, 7.89" for a vector. */
const show = v => [v.x, v.y, v.z].map(n => n.toFixed(2)).join(', ');

/** The biggest difference between two boxes, over all six sides. */
const boxGap = (a, b) => Math.max(...['x', 'y', 'z'].flatMap(k => [Math.abs(a.min[k] - b.min[k]), Math.abs(a.max[k] - b.max[k])]));

/**
 * The checks on a built robot at rest. Each gets the result of buildRobot and returns findings (bugs) as plain
 * sentences that start with the kind of finding and a colon.
 */
export const CHECKS = {
  /** Every part's meshes (also its moving pieces, which live in other bodies' nodes) are drawn where the part was placed. */
  drawn(built) {
    const out = [];
    built.group.updateMatrixWorld(true);
    for (const p of built.parts) {
      const mesh = partMeshes(p), is = new Box3();
      for (const name of Object.keys(p.def.links)) {         // a moving piece sits turned to how it starts (a fork hangs plumb)
        mesh.getObjectByName(name)?.applyMatrix4(p.matrix.clone().invert().multiply(built.bodies.find(b => b.key === `${p.n}:${name}`).rest).multiply(p.matrix));
      }
      mesh.applyMatrix4(p.matrix);
      mesh.updateMatrixWorld(true);
      const should = new Box3().setFromObject(mesh, true);
      built.group.traverse(o => { if (o.userData.n === p.n) is.expandByObject(o, true); });
      if (is.isEmpty() || boxGap(is, should) > 1e-3) out.push(`drawn: part ${p.n} (${p.def.id}) is drawn at ${show(is.min)} → ${show(is.max)}, placed at ${show(should.min)} → ${show(should.max)}`);
      for (const name of Object.keys(p.def.links)) {
        const node = built.bodies.find(b => b.key === `${p.n}:${name}`)?.node;
        if (!node?.children.some(c => c.name === name && c.userData.n === p.n)) out.push(`drawn: part ${p.n} (${p.def.id}): its moving piece ${name} is not in its own body`);
      }
    }
    return out;
  },

  /** Every part touches its socket, or the spacer it sits on: no gap and not sunk in (along the socket's own normal). */
  seated(built) {
    const byN = new Map(built.robot.parts.map(p => [p.n, p]));
    return built.robot.parts.filter(p => p.on).flatMap(p => {
      const parent = PARTS.get(byN.get(p.on[0]).part), { lift } = fitOnSocket(parent, p.on[1], PARTS.get(p.part), p.turn);
      return Math.abs(lift) > TOL ? [`seated: part ${p.n} (${p.part}) ${lift > 0 ? 'floats' : 'is sunk'} ${Math.abs(lift).toFixed(2)} ${lift > 0 ? 'above' : 'into'} socket ${p.on[1]} of ${parent.id}`] : [];
    });
  },

  /** Every physics shape of every part sits where the part was placed, in the body of the piece it belongs to. */
  solid(built) {
    const out = [], at = new Vector3(), is = new Vector3();
    /** True when body `key` has a shape like s with its middle at the robot-space point `at`. */
    const has = (key, s) => built.bodies.find(b => b.key === key)?.colliders
      .some(c => c.type === s.type && is.setFromMatrixPosition(c.matrix).applyMatrix4(built.bodies.find(b => b.key === key).frame).distanceTo(at) < 1e-6);
    for (const p of built.parts) {
      const pieces = [[p.group, [0, 0, 0], p.def.collider], ...Object.entries(p.def.links).map(([name, link]) => [`${p.n}:${name}`, link.pos, link.collider])];
      for (const [key, pivot, shapes] of pieces) {
        for (const s of shapes) {
          at.set(...(s.pos ?? [0, 0, 0])).add(is.set(...pivot)).applyMatrix4(p.matrix).applyMatrix4(built.bodies.find(b => b.key === key).rest);
          if (!has(key, s)) out.push(`solid: part ${p.n} (${p.def.id}): no ${s.type} at ${show(at)} in body ${key}`);
        }
      }
      if (p.spacer) {                                  // the spacer: under the part, in the body of the socket it stands on
        const s = spacerShape(p.spacer);
        at.set(...s.pos).add(is.set(0, -p.spacer.height, 0)).applyMatrix4(p.matrix);
        if (!has(p.group, s)) out.push(`solid: part ${p.n} (${p.def.id}): its spacer has no ${s.type} at ${show(at)} in body ${p.group}`);
      }
    }
    return out;
  },

  /**
   * A side of wheels is one plug: in the power model its wheels have power together or not at all; fillSides keeps
   * every wire (the same, in the same place) and changes nothing that has power.
   */
  sides(built) {
    const robot = built.robot, power = createPower(robot), fed = new Map(power.users.map(u => [u.n, u.from.length > 0])), out = [];
    for (const g of driveSides(robot)) if (new Set(g.members.map(n => fed.get(n))).size > 1) out.push(`sides: the ${g.side} wheels ${g.members} don't all have power`);
    const filled = fillSides(robot), was = [...poweredParts(robot)].sort().join();
    if (robot.wires.some((w, i) => filled.wires[i] !== w)) out.push('sides: writing the sides down took a wire away');
    if ([...poweredParts(filled)].sort().join() !== was) out.push('sides: writing the sides down changed what has power');
    return out;
  },

  /**
   * Every cable has a route – one per plug (a side of wheels is one, whatever wires it stands for: every wire is in
   * exactly one) and one per Y-cable link – through bodies that exist, made of real numbers.
   */
  wires(built) {
    const routes = wireRoutes(built), keys = new Set(built.bodies.map(b => b.key)), out = [];
    const want = plugsOf(built.robot).length + linksOf(built.robot).length, saved = routes.flatMap(r => r.wires).sort((a, b) => a - b);
    if (routes.length !== want) out.push(`wires: ${want} plugs and links but ${routes.length} routes`);
    if (saved.join() !== built.robot.wires.map((_, i) => i).join()) out.push(`wires: the plugs stand for wires ${saved}, not each of the ${built.robot.wires.length} once`);
    for (const r of routes) {
      for (const seg of r.segments) {
        if (!keys.has(seg.key)) out.push(`wires: wire ${r.from}→${r.to} runs through the body ${seg.key}, which does not exist`);
        if ([...seg.points, ...seg.clips.map(c => c.pos)].some(p => !Number.isFinite(p.x + p.y + p.z))) out.push(`wires: wire ${r.from}→${r.to} has a point that is not a number`);
      }
    }
    return out;
  },
};

/**
 * Notes on a built robot (not bugs): parts that overlap their parent, cables that pass through the robot on their way
 * ('cable') or only right at a port that another part covers ('covered').
 */
function notesOf(built) {
  const byN = new Map(built.robot.parts.map(p => [p.n, p])), out = [];
  for (const p of built.robot.parts.filter(q => q.on)) {
    const parent = byN.get(p.on[0]).part, { depth } = fitOnSocket(PARTS.get(parent), p.on[1], PARTS.get(p.part), p.turn);
    if (depth > OVERLAP) out.push(`overlap: ${p.part} on ${parent}.${p.on[1]} (turn ${p.turn}) reaches ${depth.toFixed(2)} into it`);
  }
  return [...out, ...cableFindings(built).map(f => (f.includes('next to its port') ? `covered: ${f}` : `cable: ${f}`))];
}

/**
 * What happens to a robot during its drive, decided ahead from the seed so the very same drive can be played twice:
 * a list of { at (step), kind, … } – drive (forward, turn), aim (a servo or finger to an angle), power (which wires
 * are plugged in), reset ("start again") and, for a robot with boosters, boost (the boost button held or let go).
 * Mostly what the drive buttons do, sometimes what a wild program might: angles far past a servo's limits, speeds
 * above full, values that are not numbers.
 */
function randomScript(rng, built) {
  const joints = built.bodies.filter(b => ['servo', 'finger'].includes(b.joint?.link.joint)).map(b => b.key), script = [];
  const jets = built.parts.some(p => p.def.jet);
  for (let at = 0; at < STEPS; at += rng.int(1, 40)) {
    const roll = rng.next();
    if (jets && rng.chance(0.4)) script.push({ at, kind: 'boost', held: rng.chance(0.7) });
    if (roll < 0.45) script.push({ at, kind: 'drive', forward: rng.pick([-1, 0, 1, 1, 5, NaN, rng.range(-1, 1)]), turn: rng.pick([-1, 0, 0, 1, NaN, rng.range(-1, 1)]) });
    else if (roll < 0.8 && joints.length) script.push({ at, kind: 'aim', key: rng.pick(joints), angle: rng.pick([0, 1.5, -0.1, 0.6, rng.range(-2, 2), rng.range(-40, 40), NaN, Infinity]) });
    else if (roll < 0.93) script.push({ at, kind: 'power', wires: rng.chance(0.3) ? null : built.robot.wires.filter(() => rng.chance(0.6)) });
    else if (roll < 0.96) script.push({ at, kind: 'reset' });
  }
  return script;
}

/**
 * Drive a robot in the test hall's physics (its floor, walls, ramps and toys – the same setup the game uses) by a script. Returns
 * { findings, stats: { sink, joint, speed }, end } – end is every body's final pose as text, to compare two plays.
 */
async function play(data, script) {
  const w = await createWorld(), findings = new Set(), stats = { sink: 0, joint: 0, speed: 0 };
  w.addStatics(LAYOUT.statics);
  addToys(w, LAYOUT.toys, LAYOUT.goal, () => {});
  const built = buildRobot(data, () => {});
  const spawn = { pos: clearSpot(built, { ...LAYOUT.spawn, pos: [LAYOUT.spawn.pos[0], 0.05, LAYOUT.spawn.pos[2]] }, LAYOUT.statics), yaw: LAYOUT.spawn.yaw };
  const bot = addRobot(w, built, spawn), boosters = createBoosters(bot, built, w.world.timestep);
  // its power, as in the game (src/sim/power.js): parts work on what their sources give; a source that rests or sleeps
  // must come back by itself – `out` counts each one's steps in a row without giving power
  const power = createPower(built.robot), out = power.sources.map(() => 0), driving = { forward: 0, turn: 0 };
  bot.power(power.gains);
  let boost = false;                                                     // the boost button
  const frames = new Map(built.bodies.map(b => [b.key, new Vector3().setFromMatrixPosition(b.frame)]));
  const first = new Map(built.bodies.map(b => [b.key, new Vector3().copy(bot.body(b.key).translation())]));   // where each body starts
  const off = new Map(built.bodies.map(b => [b.key, 0]));                // per body: steps in a row away from its pivot
  const pose = new Matrix4(), at = new Vector3(), turn = new Quaternion(), one = new Vector3(1, 1, 1), anchor = new Vector3(), m = new Matrix4();
  /** Read body `key`'s position and turn into `at` and `turn`; returns the body. */
  const read = key => { const b = bot.body(key), p = b.translation(), r = b.rotation(); at.set(p.x, p.y, p.z); turn.set(r.x, r.y, r.z, r.w); return b; };

  /** Look at every body after a step: lowest point, speed, and how far each moving piece is from its pivot. */
  function look(step) {
    for (const b of built.bodies) {
      const v = read(b.key).linvel(), speed = Math.hypot(v.x, v.y, v.z);
      stats.speed = Math.max(stats.speed, speed);
      if (speed > LIMITS.speed) findings.add(`speed: body ${b.key} moved at ${speed.toFixed(0)} units/s at step ${step}`);
      pose.compose(at, turn, one);
      const sink = -Math.min(0, ...b.colliders.map(c => lowPoint(c, m.multiplyMatrices(pose, c.matrix))));
      stats.sink = Math.max(stats.sink, sink);
      if (sink > LIMITS.sink) findings.add(`floor: body ${b.key} went ${sink.toFixed(2)} under the floor at step ${step}`);
      if (!b.joint) continue;
      const here = at.clone();
      read(b.parent);
      const gap = anchor.copy(frames.get(b.key)).sub(frames.get(b.parent)).applyQuaternion(turn).add(at).distanceTo(here);
      off.set(b.key, gap > LIMITS.joint ? off.get(b.key) + 1 : 0);
      stats.joint = Math.max(stats.joint, gap);
      if (gap > LIMITS.torn || off.get(b.key) >= LIMITS.jointSteps) findings.add(`joint: body ${b.key} came ${gap.toFixed(2)} off its pivot at step ${step}`);
    }
  }

  for (let step = 0, next = 0; step < STEPS; step++) {
    for (; next < script.length && script[next].at <= step; next++) {
      const e = script[next];
      if (e.kind === 'drive') Object.assign(driving, { forward: e.forward, turn: e.turn });
      else if (e.kind === 'aim') bot.aim(e.key, e.angle);
      else if (e.kind === 'power') power.plug(e.wires ?? built.robot.wires);
      else if (e.kind === 'boost') boost = e.held;
      else { bot.reset(spawn.pos, spawn.yaw); boosters.reset(); power.reset(); for (const key of off.keys()) off.set(key, 0); }
    }
    bot.drive(driving.forward, driving.turn);              // every step, as the buttons do: the wheels follow their power
    boosters.step(boost);
    if (power.step(bot.work)) bot.power(power.gains);
    power.sources.forEach((src, i) => {
      out[i] = src.live ? 0 : out[i] + 1;
      // the longest a source may be away: its fuse's rest (an empty one stays live: tired, its parts crawl)
      if (out[i] > POWER.rest + 2) findings.add(`power: source ${src.n} gave no power for ${out[i]} steps at step ${step} (stuck)`);
    });
    w.step();
    bot.remember();
    if (bot.isWild()) { findings.add(`wild: the physics went wild at step ${step} (broken numbers or flown off)`); break; }
    if (!findings.size) look(step);
  }
  const end = built.bodies.map(b => { read(b.key); return [...at.toArray(), ...turn.toArray()].join(); }).join(';');

  // "start again": every body back where it started, standing still, every source giving power; left alone
  // for a second nothing throws it (it may fall over – physics decides – but never faster than falling from its own height)
  bot.drive(0, 0);
  bot.reset(spawn.pos, spawn.yaw);
  power.reset();
  power.step(bot.work);
  for (const src of power.sources) if (!src.live) findings.add(`reset: after "start again" source ${src.n} gives no power`);
  for (const b of built.bodies) {
    const body = read(b.key), v = body.linvel(), a = body.angvel();
    const away = at.distanceTo(first.get(b.key)), still = Math.hypot(v.x, v.y, v.z, a.x, a.y, a.z);
    if (!(away < 1e-4 && still === 0)) findings.add(`reset: after "start again" body ${b.key} is ${away.toFixed(3)} from its place, moving at ${still.toFixed(2)}`);
  }
  const reach = new Box3().setFromObject(built.group).getSize(at).length(), fall = Math.sqrt(3 * GRAVITY * reach) * LIMITS.thrown;
  let fastest = 0;
  for (let i = 0; i < 60 && !bot.isWild(); i++) {
    w.step();
    for (const b of built.bodies) { const v = bot.body(b.key).linvel(); fastest = Math.max(fastest, Math.hypot(v.x, v.y, v.z)); }
  }
  if (bot.isWild() || fastest > fall) findings.add(`reset: left alone after "start again" the robot ${bot.isWild() ? 'went wild' : `was thrown: a piece moved at ${fastest.toFixed(0)} units/s (falling over gives at most ${fall.toFixed(0)} for its size ${reach.toFixed(0)})`}`);
  bot.remove();
  w.dispose();
  return { findings: [...findings], stats, end };
}

/**
 * Check one fuzz case (from randomRobot). Returns { findings (bugs), notes, parts (how many were built), stats
 * (from the drive) }. replay = true also plays the drive a second time: the same inputs must give the same result.
 */
export async function checkRobot({ data, allowed }, seed, replay = false) {
  const findings = [], reports = [], before = JSON.stringify(data);
  let built;
  try { built = buildRobot(data, (code, detail) => reports.push(`${code} ${detail}`)); }
  catch (e) { return { findings: [`throw: building threw "${e.message}" at ${e.stack.split('\n')[1]?.trim()}`], notes: [], parts: 0, stats: {} }; }
  if (JSON.stringify(data) !== before) findings.push('data: building changed the saved robot');
  const odd = reports.filter(r => !allowed.some(d => r === `RA-S06 ${d}`));
  if (odd.length) findings.push(`codes: reported ${[...new Set(odd)].join(' | ')}`);
  findings.push(...cleanFindings(built.robot));
  let notes = [], drive = { findings: [], stats: {}, end: '' };
  try {
    for (const check of Object.values(CHECKS)) findings.push(...check(built));
    notes = notesOf(built);
    const script = randomScript(createRng(`drive:${seed}`), built);
    drive = await play(data, script);
    if (replay && (await play(data, script)).end !== drive.end) findings.push('replay: the same drive played twice ended differently');
  } catch (e) { findings.push(`throw: "${e.message}" at ${e.stack.split('\n')[1]?.trim()}`); }
  return { findings: [...findings, ...drive.findings], notes, parts: built.robot.parts.length, stats: drive.stats };
}

/**
 * Run `count` cases from a seed. Returns { cases: [{ seed, tricks, parts, findings, notes, stats }], text } – text
 * is the compact table: the robots with a finding (their seed, size and tricks, then each finding), then the totals.
 */
export async function runFuzz(seed, count) {
  const cases = [];
  for (let i = 0; i < count; i++) {
    const id = `${seed}:${i}`, robot = randomRobot(id);
    cases.push({ seed: id, tricks: robot.tricks, ...await checkRobot(robot, id, i % 4 === 0) });
  }
  const bad = cases.filter(c => c.findings.length);
  /** The worst value of one drive measure over all cases. */
  const worst = key => Math.max(0, ...cases.map(c => c.stats[key] ?? 0)).toFixed(2);
  /** How many notes of one kind there were. */
  const notes = kind => cases.reduce((n, c) => n + c.notes.filter(x => x.startsWith(kind)).length, 0);
  const lines = bad.flatMap(c => [`  case ${c.seed}  ${c.parts} parts  ${c.tricks.join('+') || 'valid'}`, ...c.findings.map(f => `      ${f}`)]);
  lines.push(`fuzz seed ${seed}: ${count} robots (up to ${Math.max(...cases.map(c => c.parts))} parts, ${cases.filter(c => c.tricks.length).length} with broken data), ${bad.length} with findings`
    + ` | worst: ${worst('sink')} under the floor, ${worst('joint')} off a pivot, ${worst('speed')} units/s`
    + ` | notes: ${notes('overlap')} overlaps, ${notes('cable')} cables through the robot, ${notes('covered')} into a part covering their port`);
  return { cases, text: lines.join('\n') };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  /** The value of --name=value on the command line. */
  const arg = (name, fallback) => (process.argv.find(a => a.startsWith(`--${name}=`)) || '').slice(name.length + 3) || fallback;
  const one = arg('case');
  if (one) {
    const robot = randomRobot(one), result = await checkRobot(robot, one, true);
    console.log(JSON.stringify(robot.data));
    console.log(`case ${one}: tricks ${robot.tricks.join('+') || 'none'}, ${result.parts} parts built`, result.stats);
    for (const line of [...result.findings, ...result.notes.map(n => `(note) ${n}`)]) console.log('  ' + line);
    process.exit(result.findings.length ? 1 : 0);
  }
  const result = await runFuzz(arg('seed', '1'), Number(arg('count', 40)));
  console.log(result.text);
  process.exit(result.cases.some(c => c.findings.length) ? 1 : 0);
}
