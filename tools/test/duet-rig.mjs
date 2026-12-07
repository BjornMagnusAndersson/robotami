/* Plays Hannes's duet (src/logic/duet.js) on the theatre's stage in real physics with two robots, and measures what the
   proof needs (tools/test/duet.test.mjs, and the shots): the guard's calls, every touch between a robot and the rim or a
   wall, every touch between the two robots (which pieces, when), how close each came to the rim and to the other robot,
   how upright each stayed, where each stood at the end. Notes, lights and speech go into lists. Plain Node: no browser. */
import '../../src/parts/index.js';
import { buildRobot } from '../../src/parts/build.js';
import { createWorld, STEP } from '../../src/sim/world.js';
import { createShowStage } from '../../src/sim/show.js';
import { LAYOUT } from '../../src/scenes/theatre.js';
import { SQUARE } from '../../src/logic/run.js';

const RIM = [3, 4, 5, 6];                         // the places of the rim's four boxes in LAYOUT.statics: a touch of these (or anything after them: walls, curtains' posts) is a bump
const NEAR = 4;                                   // how far apart (units) two things may be and still be measured
const GAP_EVERY = 6;                              // steps between two measurements of how close the robots are

/** True for a piece of a robot that is its body or a wheel (the arms and hands are the rest: they may meet in the high five). */
const isBody = key => key === 'main' || key.includes('wheel');

/** The distance between two colliders (units; 0 when they touch), looking no further than `reach` units: Infinity when they are further apart. */
const between = (x, y, reach) => Math.max(0, x.contactCollider(y, reach)?.distance ?? Infinity);

/**
 * Play the duet's two programs (acts = duetActs(…): [the left mark's acts, the right mark's acts]) with robots a and b (saved-robot
 * data) in one whole show on the stage. Returns what happened: { guards: [[robot, reason, part]], reports, lights, said,
 * touches: [{ at: seconds into playing, point }] (what the stage called a touch: the high five's clink),
 * rimTouches: [[robot, step]], meets: [{ keys: [piece of robot 0, piece of robot 1], at: seconds into playing, blocks: [block of 0, block of 1] }],
 * rim: how near (units) any piece of a robot came to the rim's inner faces, gap: how near the robots came to each other
 * (units, arms and hands against each other not counted: the high five), up: the least upright each stood (1 = straight), end: where each ended
 * ({ x, z } in squares from the grid's middle, and heading in degrees), playing: seconds the programs played, wild }.
 * @param {SavedRobot} a
 * @param {SavedRobot} b
 * @param {Block[][][]} acts
 */
export async function playDuet(a, b, acts) {
  const w = await createWorld();
  const floor = w.addStatics(LAYOUT.statics);
  const bump = new Set(RIM.map(k => floor.collider(k).handle));
  for (let k = RIM.at(-1) + 1; k < floor.numColliders(); k++) bump.add(floor.collider(k).handle);
  const out = { guards: [], reports: [], lights: [], said: [], touches: [], rimTouches: [], meets: [], rim: Infinity, gap: Infinity, up: [1, 1], end: [], playing: 0, wild: false };
  const stage = createShowStage({
    w, STEP, grid: LAYOUT.grid, statics: LAYOUT.statics, marks: LAYOUT.marks,
    players: [a, b].map((r, i) => ({ built: buildRobot(r, () => {}), blocks: acts[i][0], then: acts[i].slice(1) })),
    hooks: {
      lights: (i, c) => out.lights.push([i, c]) > 0,
      say: (i, line) => out.said.push([i, line]) > 0,
      guard: (i, reason) => out.guards.push([i, reason, stage.clock.part]),
      touch: point => out.touches.push({ at: (n - began) * STEP, point: { ...point } }),
    },
    report: (code, detail) => out.reports.push(`${code} ${detail}`),
  });
  /** Every piece of each robot as it is now: [{ key, body }] (a robot's bodies are made again whenever it is reset). */
  const piecesNow = () => stage.players.map(p => p.built.bodies.map(bd => ({ key: bd.key, body: p.bot.body(bd.key) })));
  const at = { x: 0, z: 0 }, mid = LAYOUT.grid.mid;
  let began = 0, n = 0;
  const met = new Set();
  while (stage.clock.part !== 'over' && n++ < 90 / STEP) {
    stage.step();
    if (stage.clock.part === 'bowing' && !out.playing) out.playing = (n - began) * STEP;
    if (stage.clock.part !== 'playing') continue;
    began ||= n;
    stage.players.forEach((p, i) => {
      const r = p.bot.main.rotation();
      out.up[i] = Math.min(out.up[i], 1 - 2 * (r.x * r.x + r.z * r.z));
      out.wild ||= p.bot.isWild();
    });
    const bodies = piecesNow(), owner = new Map();            // owner: body handle → [robot, piece]
    bodies.forEach((list, i) => list.forEach(({ key, body }) => owner.set(body.handle, [i, key])));
    bodies.forEach((list, i) => {
      for (const { body } of list) for (let c = 0; c < body.numColliders(); c++) {
        const col = body.collider(c);
        w.world.contactPairsWith(col, other => w.world.contactPair(col, other, m => {
          if (!m.numSolverContacts()) return;
          if (bump.has(other.handle)) out.rimTouches.push([i, n]);
          else if (i === 0 && owner.get(other.parent()?.handle)?.[0] === 1) {
            const key = [list.find(e => e.body === body).key, owner.get(other.parent().handle)[1]], tag = key.join('|');
            if (!met.has(tag)) { met.add(tag); out.meets.push({ keys: key, at: (n - began) * STEP, blocks: stage.players.map(p => p.runner.block?.b ?? '-') }); }
          }
        }));
      }
    });
    if (n % GAP_EVERY === 0) {
      const pieces = bodies.map(list => list.flatMap(({ key, body }) => Array.from({ length: body.numColliders() }, (_, c) => ({ key, col: body.collider(c) }))));
      for (const list of pieces) for (const { col } of list) for (const k of RIM) out.rim = Math.min(out.rim, between(col, floor.collider(k), NEAR));
      for (const p of pieces[0]) for (const q of pieces[1]) if (isBody(p.key) || isBody(q.key)) out.gap = Math.min(out.gap, between(p.col, q.col, NEAR));
    }
  }
  for (let k = 0; k < 1 / STEP; k++) stage.step();
  out.end = stage.players.map(p => {
    p.bot.standing(at);
    const r = p.bot.main.rotation();
    return { x: at.x / SQUARE, z: (at.z - mid) / SQUARE, heading: Math.atan2(2 * (r.x * r.z + r.w * r.y), 1 - 2 * (r.x * r.x + r.y * r.y)) * 180 / Math.PI };
  });
  w.dispose();
  return out;
}
