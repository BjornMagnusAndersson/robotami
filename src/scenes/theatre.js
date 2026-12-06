// @ts-check
/* ---------------------------------------------------------------
   Leikhúsið – the robot theatre (D-053): an old-school stage behind
   Tæknistofan, where his robots play their programs for an audience.
   Seen from the stalls:
     the stage     raised, of warm varnished floorboards, with gold
                   tape squares – the lab's grid – where the two robots stand
     the curtains  heavy red velvet in deep folds, on a track: they
                   slide apart and bunch up at the sides (curtains(k)),
                   under a swagged valance with a gold fringe
     the frame     a gilded proscenium: fluted pillars, an arch and a
                   crest (a gold cog with a star – our own)
     footlights    a row of brass-hooded lamps along the stage's front
                   edge (their warm light from below is a real light)
     follow spots  two spotlights high over the stalls, each with a
                   cone of light you can see in the haze, specks of
                   dust glittering inside it, and a sharp shadow
     behind        a painted night sky with stars, a moon and dark
                   mountains, black drapes at the sides and top
     the house     burgundy walls with gold trim, wall lamps that dim
                   when the show begins, two rows of velvet seats
   The show (src/scenes/showrun.js) moves the curtains, the spots, the
   footlights and the house lights; this file only draws them.
   LAYOUT is the part without pictures (tests and physics use it).
   Units: 1 = 10 cm; the stalls' floor is y = 0, the stage's top is
   y = STAGE.h; the audience looks towards −Z.
   --------------------------------------------------------------- */
import {
  Scene, Group, Mesh, PlaneGeometry, BufferGeometry, BufferAttribute, DirectionalLight, HemisphereLight, SpotLight, Vector3, Color, Quaternion,
  MeshStandardNodeMaterial, MeshPhysicalNodeMaterial, MeshBasicNodeMaterial, Sprite, SpriteNodeMaterial, AdditiveBlending, DoubleSide, Shape, ExtrudeGeometry,
} from 'three/webgpu';
import {
  positionWorld, normalView, positionViewDirection, attribute, uv, float, vec2, vec3, abs, max, min, mix, step, smoothstep, fract, floor, color, sin,
  uniform, hash, range, instanceIndex, dot, normalize, mx_noise_float, mx_fractal_noise_float,
} from 'three/tsl';
import { roundBox, box, cylinder, ball, ring, tube, merged, at } from '../gfx/shapes.js';
import { ink, toLine } from '../gfx/lines.js';
import { metal, glow } from '../gfx/paint.js';
import { captureRoom } from '../gfx/line.js';
import { LAYOUT as LAB } from './lab.js';
import { SQUARE } from '../logic/run.js';

export const STAGE = { h: 2, half: 15, front: 6, back: -20 };   // the stage's top, half its width, its front and back edges (z)
const OPENING = { half: 13, top: 15.5 };            // the proscenium's opening: half its width, the top of it
const CURTAIN = { z: 3, half: 13.6, top: 16.4, gather: 3.1, folds: 9, flat: 0.28, deep: 1.05 };   // the curtain line, how wide a half is, its top; bunched width; folds; fold depth closed and open
const FOOT = { z: 5.45, count: 13, lip: 0.55 };     // the footlights' row, how many lamps, the trough's height over the stage
const SPOT = { angle: 0.115, penumbra: 0.45, power: 22, lamps: [[-14, 22, 16], [14, 22, 16]] };   // the follow spots: cone half-angle, soft edge, brightness, where the lamps hang
const HOUSE = { half: 26, back: 44, height: 28, wall: CURTAIN.z + 1.9 };   // the auditorium: half its width, its back wall (z), its ceiling, the proscenium wall (z)
// What the show's light costs, by quality tier (gfx/quality.js): the size of each follow spot's shadow picture (0 = no
// shadow) and the share of the dust specks that are there. Tiers not named here get the full show.
const TIER_LOOK = { low: { shadows: [1024, 0], dust: 0.5 }, floor: { shadows: [512, 0], dust: 0.25 } };
const FULL_LOOK = { shadows: [1024, 1024], dust: 1 };
const WARM = 0xffcf8a, SPOT_WHITE = 0xfff0d8, RED = 0x8c0f1c, GOLD = 0xffc247;
// The stage floor is the lab's grid (Tæknistofan, src/scenes/lab.js): the same 9 × 9 squares of the same size, so a row of
// blocks plays on the stage exactly as it drove in the lab. Its front edge lies just behind the curtain line (the curtains
// close in front of the robots, never on them); a low rim runs round it, as in the lab (a strip of plain floor between it and the grid at the sides and back). The robots start on the lab's start
// row (the second from the back) and face the audience, so the lab's picture turned half way round.
const GRID = { edge: LAB.edge, front: CURTAIN.z - 0.8, rim: { h: 0.8, t: 0.5, side: 1, back: SQUARE } };   // the rim stands this far outside the grid's sides (room for a wide robot on a side square) and back (room to turn on the start row, as in the lab), and at its front edge
GRID.mid = GRID.front - GRID.edge;                  // the middle of the grid (z)
GRID.back = GRID.front - 2 * GRID.edge;             // its back edge (z)
const MARK = { x: 3 * SQUARE, z: GRID.mid - (LAB.grid - 1) * SQUARE };   // the robots' start squares: three squares left and right of the middle, on the lab's start row

/** A static box for the physics world: { type: 'box', size: [w, h, d], pos: [x, y, z] }. */
const solid = (size, pos) => ({ type: 'box', size, pos });

/**
 * The rim round the grid as boxes [size, centre]: the front one at the grid's front edge, the back and the two sides a
 * little outside it. The physics has them as they are, the stage draws them (gridRim).
 */
function rimBoxes() {
  const { edge, front, back, rim } = GRID, y = STAGE.h + rim.h / 2, side = edge + rim.side + rim.t / 2, across = 2 * side + rim.t;
  return [
    [[across, rim.h, rim.t], [0, y, front + rim.t / 2]],
    [[across, rim.h, rim.t], [0, y, back - rim.back - rim.t / 2]],
    ...[-1, 1].map(s => [[rim.t, rim.h, front - back + rim.back + rim.t], [s * side, y, (front + back - rim.back) / 2]]),
  ];
}

/** The theatre's layout for the game, also usable without drawing anything (tests, physics). */
export const LAYOUT = {
  stage: STAGE,
  // the stalls' floor, the stage, the footlights' trough along its front edge (a robot that drives forward stops at it),
  // the wings' walls at its sides, the back wall, and the proscenium's sides
  statics: [
    solid([2 * HOUSE.half, 1, 120], [0, -0.5, 0]),
    solid([2 * STAGE.half, STAGE.h, STAGE.front - STAGE.back], [0, STAGE.h / 2, (STAGE.front + STAGE.back) / 2]),
    solid([2 * OPENING.half, FOOT.lip, 0.7], [0, STAGE.h + FOOT.lip / 2, FOOT.z + 0.15]),
    // the rim round the grid: a robot that drives off the grid stops at it
    ...rimBoxes().map(([size, pos]) => solid(size, pos)),
    ...[-1, 1].map(s => solid([1, 8, STAGE.front - STAGE.back], [s * (STAGE.half - 0.5), STAGE.h + 4, (STAGE.front + STAGE.back) / 2])),
    solid([2 * STAGE.half, 8, 1], [0, STAGE.h + 4, STAGE.back + 0.5]),
    ...[-1, 1].map(s => solid([2.4, 14, 1.4], [s * (OPENING.half + 1.2), STAGE.h + 7, CURTAIN.z + 0.9])),
  ],
  // the lab's grid on the stage: its middle (z), its half width, and how far the rim's outer face lies outside it (at most)
  grid: { mid: GRID.mid, edge: GRID.edge, out: GRID.rim.back + GRID.rim.t },
  // where the two robots stand (as a place's spawn; area: a robot too wide for its square is moved to the nearest clear spot on the stage): on start squares left and right of the middle, facing the audience (+Z)
  marks: [-1, 1].map(s => ({ pos: [s * MARK.x, STAGE.h + 0.05, MARK.z], yaw: 0, area: 18 })),
};

/**
 * The stage floor: warm oak boards running up and down the stage, each a slightly different tone, with grain, thin
 * dark seams and staggered ends, under a satin varnish (a little glossy: the spots shine in it). The lab's
 * 9 × 9 grid is laid on it in gold tape, with the two start squares framed. Drawn by the shader from the world position.
 */
function boardsMaterial() {
  const p = positionWorld.xz, W = 0.9;                                        // a board's width
  const lane = floor(p.x.div(W));
  const run = p.y.add(hash(lane).mul(7)).div(7);                              // staggered ends: every board 7 units long, shifted
  const board = vec2(lane, floor(run));
  const tone = hash(board.x.mul(17.3).add(board.y.mul(3.1)));
  const grain = mx_fractal_noise_float(vec3(p.x.mul(9), p.y.mul(0.35), tone.mul(10)), 3).mul(0.5).add(0.5);
  const seams = ink(toLine(p.x, W, 0), 0.025), ends = ink(min(fract(run), float(1).sub(fract(run))).mul(7), 0.025);
  const wood = mix(color(0x6a3d1c), color(0xa8703a), tone.mul(0.55).add(grain.mul(0.45)));
  // the lab's grid in gold tape (square lines at odd numbers from the grid's middle, a border all round), and a gold
  // frame with an arrow – the way the robot faces, towards the audience – on each start square
  const q = vec2(p.x, p.y.sub(GRID.mid)), d = toLine(q, SQUARE, SQUARE / 2);
  const inside = step(abs(q.x), GRID.edge).mul(step(abs(q.y), GRID.edge));
  const lines = max(ink(d.x, 0.07), ink(d.y, 0.07)).mul(inside).max(ink(max(abs(q.x), abs(q.y)).sub(GRID.edge), 0.12));
  const frames = LAYOUT.marks.map(mark => {
    const s = p.sub(vec2(mark.pos[0], mark.pos[2]));
    return max(ink(max(abs(s.x), abs(s.y)).sub(0.8), 0.08), ink(abs(s.y.negate().add(0.3).sub(abs(s.x).mul(0.9))), 0.1).mul(step(abs(s.x), 0.5)));
  }).reduce((a, b) => max(a, b));
  const tape = max(lines.mul(0.8), frames);
  const m = new MeshStandardNodeMaterial();
  m.colorNode = mix(wood.mul(float(1).sub(max(seams, ends).mul(0.75))), color(GOLD).mul(0.8), tape);
  m.roughnessNode = mix(float(0.42), float(0.26), grain).add(max(seams, ends).mul(0.3)).add(tape.mul(0.2));
  m.metalnessNode = tape.mul(0.6);
  m.emissiveNode = /** @type {any} */ (color(GOLD)).mul(tape.mul(0.35));          // the tape glows a little, so the grid reads in the dim house
  return m;
}

/**
 * Velvet: deep red (or black) pile with a soft sheen that glows where light grazes it, darker in the depths of the
 * folds (the shade each point of a drape carries: drape() writes it), with a faint warm glow near the floor where the
 * footlights shine up into it (footlight: their brightness, a uniform).
 */
function velvet(hex, footlight) {
  const m = new MeshPhysicalNodeMaterial({ roughness: 0.82, metalness: 0, sheen: 1, sheenRoughness: 0.38, side: DoubleSide });
  m.sheenColor = new Color(hex).lerp(new Color(0xffffff), 0.35);
  const pile = mx_noise_float(positionWorld.mul(vec3(14, 0.8, 14))).mul(0.06).add(0.97);
  const shade = attribute('shade', 'float');
  m.colorNode = color(hex).mul(pile).mul(mix(float(1), float(0.28), shade));
  const low = smoothstep(STAGE.h + 4.5, STAGE.h, positionWorld.y).mul(smoothstep(FOOT.z + 1, CURTAIN.z - 1, positionWorld.z));
  m.emissiveNode = /** @type {any} */ (color(0xff6a3a)).mul(low.mul(footlight).mul(0.08)).mul(float(1).sub(shade.mul(0.7)));
  return m;
}

/**
 * A drape of cloth hanging in folds: a grid of segX × segY pieces whose points set(…) moves. Returns { mesh, set }:
 * set({ lead, side, bottom, height, deep, folds, swing, z, hem }) lays it out – from x = lead (the free edge, u = 0) to
 * x = side (the edge on its track, u = 1), from y = bottom up `height`, folded `deep` units in and out round the line
 * z, `folds` times; swing (units) pulls its lower part towards the free edge's side as it moves (the cloth lags behind
 * its track); hem(u) lifts the bottom edge (a valance's swags). The normals are worked out exactly (no smoothing pass),
 * and each point's shade – how deep in a fold it lies – goes to the velvet's colour.
 */
function drape(material, segX, segY) {
  const n = (segX + 1) * (segY + 1);
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uvs = new Float32Array(n * 2), shade = new Float32Array(n);
  const index = [];
  for (let y = 0; y < segY; y++) {
    for (let x = 0; x < segX; x++) {
      const a = y * (segX + 1) + x, b = a + 1, c = a + segX + 1, d = c + 1;
      index.push(a, b, d, a, d, c);
    }
  }
  for (let y = 0; y <= segY; y++) for (let x = 0; x <= segX; x++) uvs.set([x / segX, y / segY], 2 * (y * (segX + 1) + x));
  const g = new BufferGeometry();
  g.setIndex(index);
  for (const [name, data, size] of [['position', pos, 3], ['normal', nor, 3], ['uv', uvs, 2], ['shade', shade, 1]]) {
    g.setAttribute(/** @type {string} */ (name), new BufferAttribute(/** @type {Float32Array} */ (data), /** @type {number} */ (size)));
  }
  const mesh = new Mesh(g, material);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;                         // (it moves: its bounds would have to be measured anew every time)
  const TAU = Math.PI * 2;
  return {
    mesh,
    /** Lay the drape out (see drape). */
    set({ lead, side, bottom, height, deep, folds, swing = 0, z = 0, hem = null }) {
      const span = side - lead, w = folds * TAU;
      for (let iy = 0; iy <= segY; iy++) {
        const v = iy / segY;
        for (let ix = 0; ix <= segX; ix++) {
          const u = ix / segX, i = iy * (segX + 1) + ix, phase = u * w;
          const fall = (1 - v) * (1 - v), lag = swing * fall * (1 - u);
          const lift = hem ? hem(u) * (1 - v) : 0;
          const depth = deep * Math.min(1, u * 6);    // the free edge hangs flat (a hem)
          pos[3 * i] = lead + span * u - lag;
          pos[3 * i + 1] = bottom + lift + v * (height - lift);
          pos[3 * i + 2] = z + depth * Math.sin(phase);
          // the slopes along u and v, and the normal across them (facing the audience, +Z)
          const ax = span + swing * fall, az = depth * w * Math.cos(phase), bx = 2 * swing * (1 - v) * (1 - u), by = height - lift;
          const nx = -az * by, ny = az * bx, nz = ax * by;
          const l = Math.hypot(nx, ny, nz) || 1;      // (a drape laid out leftwards faces away by its winding: three.js turns its normal round)
          nor[3 * i] = nx / l; nor[3 * i + 1] = ny / l; nor[3 * i + 2] = nz / l;
          shade[i] = (1 - Math.sin(phase)) / 2 * Math.min(1, depth / CURTAIN.deep) * 0.9;
        }
      }
      for (const name of ['position', 'normal', 'shade']) g.getAttribute(name).needsUpdate = true;
    },
  };
}

/**
 * The proscenium: two fluted gold pillars with plinths and capitals, an arched gold header with a crest – a gold cog
 * with a glowing star (our own) – and the burgundy wall round it with a gold rail. Static: merged by material.
 */
function proscenium(wall) {
  const g = new Group(), gold = metal('gold'), z = CURTAIN.z + 1.2, top = OPENING.top;
  for (const s of [-1, 1]) {
    const x = s * (OPENING.half + 1.2);
    g.add(at(roundBox(3.2, 2.2, 2, gold, 0.2, 2), x, 1.1, z));                          // plinth
    g.add(at(roundBox(2.4, top - 2.2, 1.4, metal('brass'), 0.12, 2), x, 2.2 + (top - 2.2) / 2, z));
    for (let f = -2; f <= 2; f++) g.add(at(roundBox(0.26, top - 3.4, 0.3, gold, 0.12, 2), x + f * 0.44, 2.8 + (top - 3.4) / 2, z + 0.65));   // flutes
    g.add(at(roundBox(3.2, 0.9, 2, gold, 0.25, 2), x, top - 0.2, z));                     // capital
    g.add(at(roundBox(2.8, 0.35, 1.8, gold, 0.12, 2), x, top - 0.85, z));
  }
  // the header and its arch: gold blocks along a flat curve over the opening
  g.add(at(roundBox(2 * OPENING.half + 6, 3, 1.6, metal('brass'), 0.2, 2), 0, top + 1.8, z));
  const pieces = 28;
  for (let i = 0; i < pieces; i++) {
    const u = (i + 0.5) / pieces * 2 - 1, x = u * OPENING.half, y = top + 0.15 - 0.9 * u * u;
    const piece = at(roundBox(2 * OPENING.half / pieces + 0.12, 0.5, 1.9, gold, 0.18, 2), x, y + 0.1, z + 0.15);
    piece.rotation.z = Math.atan(1.8 * u * 0.9 / OPENING.half);
    g.add(piece);
  }
  g.add(at(roundBox(2 * OPENING.half + 6.6, 0.45, 2, gold, 0.18, 2), 0, top + 3.4, z + 0.1));
  // the crest: a cog ring with teeth round a star
  const crest = new Group();
  crest.add(at(ring(1.25, 0.28, gold, 64), 0, 0, 0));
  for (let t = 0; t < 12; t++) {
    const a = t / 12 * Math.PI * 2, tooth = at(roundBox(0.5, 0.5, 0.45, gold, 0.1, 1), Math.cos(a) * 1.65, Math.sin(a) * 1.65, 0);
    tooth.rotation.z = a;
    crest.add(tooth);
  }
  crest.position.set(0, top + 2.1, z + 1);
  g.add(crest);
  // the wall round the opening (z = HOUSE.wall), with a gold rail at the stage's height
  const w = HOUSE.half - OPENING.half - 2.4, H = HOUSE.height;
  for (const s of [-1, 1]) g.add(at(box(w, H, 0.6, wall), s * (HOUSE.half - w / 2), H / 2, HOUSE.wall));
  g.add(at(box(2 * HOUSE.half, H - top - 3.6, 0.6, wall), 0, top + 3.6 + (H - top - 3.6) / 2, HOUSE.wall));
  for (const s of [-1, 1]) g.add(at(roundBox(w, 0.3, 0.5, gold, 0.1, 1), s * (HOUSE.half - w / 2), STAGE.h + 1.2, HOUSE.wall + 0.4));
  return g;
}

/** The star in the crest: a thick bevelled five-pointed star that glows warm gold. */
function crestStar() {
  const shape = new Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2, r = i % 2 ? 0.38 : 0.85;
    if (i) shape.lineTo(Math.sin(a) * r, Math.cos(a) * r); else shape.moveTo(0, r);
  }
  const star = new Mesh(new ExtrudeGeometry(shape, { depth: 0.2, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 2 }).center(), glow(GOLD, 3.5));
  star.position.set(0, OPENING.top + 2.1, CURTAIN.z + 2.3);
  return star;
}

/**
 * The burgundy wall: deep red panels with a faint damask diamond in dark gold, darker towards the ceiling.
 */
function wallMaterial() {
  const p = vec2(positionWorld.x.add(positionWorld.z), positionWorld.y);
  const d = abs(fract(p.div(vec2(2.4, 3.2))).sub(0.5));
  const diamond = ink(d.x.add(d.y).sub(0.42), 0.02);
  const m = new MeshStandardNodeMaterial({ roughness: 0.75 });
  m.colorNode = mix(color(0x2a060e), color(0x5a3a14), diamond.mul(0.5)).mul(mix(float(1), float(0.45), smoothstep(10, 26, positionWorld.y)));
  return m;
}

/**
 * The front of the stage below its edge: dark wood panels with gold trim, and the footlights' trough on top – a row of
 * brass hoods turned towards the stage, each over a warm bulb (bulb: the bulbs' material, so they can dim).
 */
function stageFront(bulb) {
  const g = new Group(), wood = new MeshStandardNodeMaterial({ color: 0x1c0c06, roughness: 0.55 }), panel = new MeshStandardNodeMaterial({ color: 0x2e140a, roughness: 0.4 });
  g.add(at(box(2 * STAGE.half, STAGE.h, 0.3, wood), 0, STAGE.h / 2, STAGE.front + 0.15));
  for (let i = -6; i <= 6; i++) g.add(at(roundBox(2, STAGE.h - 0.7, 0.12, panel, 0.05, 1), i * 2.3, STAGE.h / 2, STAGE.front + 0.32));
  g.add(at(roundBox(2 * STAGE.half + 0.3, 0.22, 0.5, metal('gold'), 0.08, 1), 0, STAGE.h + 0.02, STAGE.front + 0.15));
  g.add(at(roundBox(2 * OPENING.half, FOOT.lip, 0.7, metal('gunmetal'), 0.1, 1), 0, STAGE.h + FOOT.lip / 2, FOOT.z + 0.15));
  for (let i = 0; i < FOOT.count; i++) {
    const x = (i - (FOOT.count - 1) / 2) * (2 * OPENING.half - 2) / (FOOT.count - 1);
    g.add(at(roundBox(1.1, 0.4, 0.45, metal('bronze'), 0.16, 2), x, STAGE.h + FOOT.lip + 0.12, FOOT.z + 0.35));
    g.add(at(ball(0.2, bulb, 16), x, STAGE.h + FOOT.lip + 0.1, FOOT.z));
  }
  return g;
}

/** The low rim round the grid (the one the robots' physics has, rimBoxes): bronze, with a gold line along its top. */
function gridRim() {
  const g = new Group(), bronze = metal('bronze'), gold = metal('gold');
  for (const [[w, h, d], [x, y, z]] of rimBoxes()) {
    g.add(at(roundBox(w, h, d, bronze, 0.12, 1), x, y, z));
    g.add(at(roundBox(w > d ? w : 0.14, 0.08, w > d ? 0.14 : d, gold, 0.03, 1), x, y + h / 2, z));
  }
  return g;
}

/** Two rows of red velvet seats in the stalls, seen from behind (the audience's own seats). */
function seats(plush) {
  const g = new Group(), frame = metal('bronze');
  for (const [z, shift] of [[12, 0], [15.5, 0.8]]) {
    for (let i = -8; i <= 8; i++) {
      const x = i * 1.6 + shift;
      g.add(at(roundBox(1.35, 1.9, 0.35, plush, 0.16, 2), x, 1.6, z));
      g.add(at(roundBox(1.3, 0.35, 1.1, plush, 0.15, 2), x, 0.9, z - 0.55));
      g.add(at(roundBox(0.16, 1.1, 1.2, frame, 0.06, 1), x + 0.76, 0.75, z - 0.4));
    }
  }
  return g;
}

/**
 * The painted backdrop at the back of the stage: a night sky from deep indigo to a violet glow at the horizon, stars
 * that twinkle (time: a uniform), a pale moon and a ridge of dark mountains. It glows a little by itself (a lit cloth).
 */
function backdropMaterial(time) {
  const p = uv().mul(vec2(3, 1));
  const sky = mix(color(0x3a2a78), color(0x070a24), smoothstep(0.15, 0.95, uv().y));
  const cell = floor(p.mul(60)), inCell = fract(p.mul(60)).sub(0.5);
  const lucky = step(0.93, hash(cell.x.mul(91.7).add(cell.y.mul(13.1))));
  const twinkle = sin(time.mul(2.2).add(hash(cell.y.add(cell.x.mul(7))).mul(40))).mul(0.4).add(0.6);
  const stars = lucky.mul(smoothstep(0.22, 0.02, inCell.length())).mul(twinkle).mul(step(0.35, uv().y));
  const moon = smoothstep(0.075, 0.068, p.sub(vec2(2.25, 0.78)).mul(vec2(1, 3)).length());
  const ridge = mx_fractal_noise_float(vec3(p.x.mul(1.6), 0, 0), 4).mul(0.12).add(0.3);
  const land = step(uv().y, ridge);
  const m = new MeshStandardNodeMaterial({ roughness: 1 });
  m.colorNode = mix(sky, color(0x05040c), land).mul(0.25);
  m.emissiveNode = mix(sky.mul(0.55).add(color(0xfff4d6).mul(stars.mul(2.4))).add(color(0xfff1c8).mul(moon.mul(1.6))), color(0x020208), land);
  return m;
}

/**
 * A cone of light from a follow spot through the haze: an open cone with its tip at the lamp (the group's origin) and
 * its foot one unit down its −Y axis (scaled to the spot's length and width). It glows more where the eye looks
 * through more of it (its middle) and in drifting patches of haze; level (0–1, a uniform) fades it.
 */
function beamMaterial(level, time) {
  const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide });
  const through = abs(dot(normalView, positionViewDirection)).pow(1.6);
  const along = smoothstep(0, 0.3, uv().y).mul(uv().y.mul(0.6).add(0.4));
  const haze = mx_noise_float(positionWorld.mul(0.35).add(vec3(time.mul(0.15), time.mul(-0.1), 0))).mul(0.5).add(0.5);
  m.colorNode = /** @type {any} */ (color(SPOT_WHITE)).mul(through.mul(along).mul(mix(float(0.45), float(1.1), haze)).mul(level).mul(0.4));
  return m;
}

/**
 * Specks of dust in the air over the stage that light up inside the follow spots' cones (and are almost invisible
 * outside them): GPU sprites, each drifting slowly on its own loop. cones = [{ apex, axis, level }] as uniforms; keep (a
 * uniform, 0–1) is the share of the specks that are there (the quality tier: fewer on an old iPad).
 */
function beamDust(cones, time, keep) {
  const base = range(new Vector3(-12, STAGE.h, -15), new Vector3(12, STAGE.h + 16, 4));
  const phase = range(new Vector3(0, 0, 0), new Vector3(6.28, 6.28, 6.28)), speed = range(0.05, 0.16);
  const t = time.mul(speed);
  const pos = base.add(vec3(sin(t.add(phase.x)).mul(0.7), sin(t.mul(0.7).add(phase.y)).mul(0.5), sin(t.mul(1.1).add(phase.z)).mul(0.7)));
  const lit = cones.map(c => smoothstep(Math.cos(SPOT.angle * 1.05), Math.cos(SPOT.angle * 0.7), dot(normalize(pos.sub(c.apex)), c.axis)).mul(c.level))
    .reduce((a, b) => max(a, b));
  const twinkle = sin(time.mul(3).add(phase.x.mul(10))).mul(0.35).add(0.65);
  const bright = mix(float(0.02), float(1), lit).mul(twinkle);
  const m = new SpriteNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending });
  m.positionNode = pos;
  m.scaleNode = range(0.04, 0.09).mul(step(hash(instanceIndex), keep));
  const soft = float(1).sub(uv().sub(0.5).length().mul(2)).clamp().pow(2);
  m.colorNode = color(0xfff2da).mul(bright.mul(1.8));
  m.opacityNode = soft.mul(bright);
  const dust = new Sprite(m);
  dust.count = 700;
  dust.frustumCulled = false;
  return dust;
}

/**
 * Build the theatre (in turn, see gfx/line.js). Needs the started renderer (to capture the room into the environment
 * map). Returns { scene, sun, view, wide, relight, statics, marks, grid, hidden, setTier(tier), curtains(k, swing), house(level),
 * footlights(level), spot(i, x, z, level), update, stirs }: curtains(k, swing) opens them k of the way (0 = shut, 1 =
 * open; swing = how far their lower part lags as they move), house(level) the house lights (1 = on, 0 = dark for the
 * show), footlights(level) the footlights, spot(i, x, z, level) points follow spot i at floor point (x, z) at
 * brightness level (0 = off), wide = the camera's far look for the start of a show (eye and target).
 */
export async function createTheatre(renderer) {
  const scene = new Scene();
  scene.background = new Color(0x020104);
  const time = uniform(0), footlight = uniform(1), houseLevel = uniform(1);

  // the house: stalls floor, walls, ceiling, seats
  const wall = wallMaterial(), plush = new MeshPhysicalNodeMaterial({ color: 0x7a0c18, roughness: 0.8, sheen: 1, sheenRoughness: 0.4, sheenColor: new Color(0xff8090) });
  const floorMesh = new Mesh(new PlaneGeometry(2 * HOUSE.half, HOUSE.back - STAGE.front), new MeshStandardNodeMaterial({ color: 0x1a0a0c, roughness: 0.9 }));
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.position.set(0, 0, (HOUSE.back + STAGE.front) / 2);
  floorMesh.receiveShadow = true;
  const house = new Group();
  for (const s of [-1, 1]) house.add(at(box(0.6, HOUSE.height, HOUSE.back - HOUSE.wall), s * HOUSE.half, HOUSE.height / 2, (HOUSE.back + HOUSE.wall) / 2, 0, 0, 0));
  for (const child of house.children) /** @type {Mesh} */ (child).material = wall;
  house.add(at(box(2 * HOUSE.half, 0.6, HOUSE.back - HOUSE.wall, new MeshStandardNodeMaterial({ color: 0x14060a, roughness: 0.9 })), 0, HOUSE.height, (HOUSE.back + HOUSE.wall) / 2));
  house.add(at(box(2 * HOUSE.half, HOUSE.height, 0.6, wall), 0, HOUSE.height / 2, HOUSE.back));
  // wall lamps on the proscenium wall and along the side walls: warm glass that dims when the show begins
  const sconce = new MeshStandardNodeMaterial({ color: 0x000000, roughness: 0.3 });
  sconce.emissiveNode = color(WARM).mul(houseLevel.mul(3.2).add(0.15));
  for (const s of [-1, 1]) {
    for (const [x, z] of [[s * 19.5, HOUSE.wall + 0.5], [s * (HOUSE.half - 0.5), 14], [s * (HOUSE.half - 0.5), 26]]) {
      house.add(at(roundBox(0.5, 1.1, 0.5, metal('gold'), 0.15, 1), x, 9, z));
      house.add(at(ball(0.42, sconce, 16), x, 10, z));
    }
  }
  scene.add(floorMesh, merged(house, false), merged(seats(plush)));

  // the stage, its front with the footlights, the proscenium, the crest's star
  const stageTop = new Mesh(new PlaneGeometry(2 * STAGE.half, STAGE.front - STAGE.back), boardsMaterial());
  stageTop.rotation.x = -Math.PI / 2;
  stageTop.position.set(0, STAGE.h, (STAGE.front + STAGE.back) / 2);
  stageTop.receiveShadow = true;
  const bulb = new MeshStandardNodeMaterial({ color: 0x000000, roughness: 0.3 });
  bulb.emissiveNode = color(WARM).mul(footlight.mul(6).add(0.2));
  scene.add(stageTop, merged(gridRim()), merged(stageFront(bulb)), merged(proscenium(wall)), crestStar());

  // behind the curtains: the painted sky, black drapes framing it (legs at the sides, borders across the top)
  const backdrop = new Mesh(new PlaneGeometry(2 * STAGE.half, 18), backdropMaterial(time));
  backdrop.position.set(0, STAGE.h + 9, STAGE.back + 1.2);
  const black = velvet(0x0c0a10, footlight), red = velvet(RED, footlight);
  const masking = new Group();
  for (const zz of [-8, -15]) {
    for (const s of [-1, 1]) {
      const leg = drape(black, 24, 2);
      leg.set({ lead: s * (OPENING.half - 2.6), side: s * (STAGE.half - 0.4), bottom: STAGE.h, height: 15, deep: 0.35, folds: 4, z: zz });
      masking.add(leg.mesh);
    }
    const border = drape(black, 80, 3);
    border.set({ lead: -STAGE.half, side: STAGE.half, bottom: OPENING.top - 3 - (zz === -15 ? 0.6 : 0), height: 5, deep: 0.3, folds: 14, z: zz });
    masking.add(border.mesh);
  }
  scene.add(backdrop, masking);

  // the main curtain: two halves on a track just behind the proscenium, and the swagged valance in front of them
  const halves = [-1, 1].map(s => ({ s, cloth: drape(red, 120, 14) }));
  for (const { cloth } of halves) scene.add(cloth.mesh);
  const valance = drape(red, 160, 6);
  valance.set({
    lead: -OPENING.half - 0.8, side: OPENING.half + 0.8, bottom: OPENING.top - 2.6, height: 3.4, deep: 0.32, folds: 26, z: CURTAIN.z + 0.55,
    hem: u => 0.9 * Math.abs(Math.sin(u * Math.PI * 5)),
  });
  const fringe = new Group(), gold = metal('gold');
  for (let i = 0; i <= 52; i++) {
    const u = i / 52, x = -OPENING.half - 0.8 + u * (2 * OPENING.half + 1.6), y = OPENING.top - 2.6 + 0.9 * Math.abs(Math.sin(u * Math.PI * 5));
    fringe.add(at(cylinder(0.07, 0.55, gold, 8), x, y - 0.15, CURTAIN.z + 0.9));
    if (i % 5 === 0) fringe.add(at(ball(0.16, gold, 12), x, y - 0.5, CURTAIN.z + 0.95));
  }
  scene.add(valance.mesh, merged(fringe));

  // light: the footlights (from low in front: the place's main light, no shadow), the house's soft fill, and two
  // follow spots high over the stalls (their shadows are the sharp ones under the robots)
  const sun = new DirectionalLight(0xffc48a, 1.4);
  sun.position.set(0, STAGE.h + 0.8, 30);
  sun.target.position.set(0, STAGE.h + 7, -10);
  sun.castShadow = false;
  const hemi = new HemisphereLight(0x8a6a9a, 0x1a0806, 0.55);
  scene.add(sun, sun.target, hemi);
  const level = [uniform(0), uniform(0)], beamTime = time;
  const spots = SPOT.lamps.map(([x, y, z], i) => {
    const light = new SpotLight(SPOT_WHITE, 0, 0, SPOT.angle, SPOT.penumbra, 0);
    light.position.set(x, y, z);
    light.castShadow = true;
    light.shadow.mapSize.set(1024, 1024);
    light.shadow.bias = -0.0003;
    light.shadow.normalBias = 0.02;
    light.visible = false;
    const cone = new Group(), mesh = tube(0.06, 1, 1, beamMaterial(level[i], beamTime), 40);
    mesh.position.y = -0.5;
    cone.add(mesh);
    cone.position.copy(light.position);
    cone.visible = false;
    scene.add(light, light.target, cone);
    return { light, cone, apex: uniform(light.position.clone()), axis: uniform(new Vector3(0, -1, 0)), level: level[i] };
  });
  const keep = uniform(1), dust = beamDust(spots, time, keep);
  dust.visible = false;
  scene.add(dust);

  // capture the house (with the curtains shut) so the gold, the robots' paint and metal reflect its lamps
  const room = [...scene.children];
  const alone = { far: 90, position: new Vector3(0, STAGE.h + 5, 8), room };
  /** Capture the theatre's reflections (its environment map) with `renderer`: when it is built, and again after the graphics were lost (main.js). In turn. */
  async function relight(renderer) {
    scene.environment?.dispose();
    scene.environment = await captureRoom(renderer, scene, alone);
  }
  let open = -1, swinging = 0;
  /** Lay the main curtain out k of the way open (0 = shut, 1 = open), its lower part lagging by swing (nothing to do when it is so already). */
  function curtains(k, swing = 0) {
    if (k === open && swing === swinging) return;
    const deep = CURTAIN.flat + (CURTAIN.deep - CURTAIN.flat) * k;
    for (const { s, cloth } of halves) {
      cloth.set({
        lead: s * (-0.2 + k * (CURTAIN.half - CURTAIN.gather + 0.2)), side: s * CURTAIN.half, bottom: STAGE.h, height: CURTAIN.top - STAGE.h,
        deep, folds: CURTAIN.folds, swing: s * swing, z: CURTAIN.z + (s > 0 ? 0.25 : 0),
      });
    }
    open = k;
    swinging = swing;
  }
  curtains(0);
  await relight(renderer);
  scene.environmentIntensity = 0.8;

  const toLamp = new Vector3(), down = new Vector3(0, -1, 0), turn = new Quaternion();
  return {
    ...LAYOUT, scene, sun, relight,
    /** The things shown later (made ready with the theatre's picture pipeline: src/main.js). */
    hidden: [dust, ...spots.map(s => s.cone)],
    curtains,
    /** Fit the show's light to the quality tier: the follow spots' shadows (one, or a smaller one, on a weak device) and the dust specks. */
    setTier({ name }) {
      const look = TIER_LOOK[name] ?? FULL_LOOK;
      spots.forEach(({ light }, i) => {
        const size = look.shadows[i];
        light.castShadow = size > 0;
        if (size > 0 && light.shadow.mapSize.x !== size) {
          light.shadow.map?.dispose();                    // (a picture of the old size is freed; the next frame draws a new one)
          light.shadow.map = null;
          light.shadow.mapSize.set(size, size);
        }
      });
      keep.value = look.dust;
    },
    /** True while the curtains move (the picture is not calm then). */
    stirs: () => swinging !== 0 || (open > 0 && open < 1),
    /** The house lights: 1 = on (before and after the show), 0 = dark (during it). */
    house(k) { houseLevel.value = k; hemi.intensity = 0.15 + 0.45 * k; },
    /** The footlights: 0 = out, 1 = full. */
    footlights(k) { footlight.value = k; sun.intensity = 0.25 + 0.85 * k; },
    /** Point follow spot i at floor point (x, z) on the stage at brightness `k` (0 = off: no light, no cone, no shadow). */
    spot(i, x, z, k) {
      const s = spots[i], on = k > 0.001;
      s.light.visible = s.cone.visible = on;
      s.level.value = k;
      s.light.intensity = SPOT.power * k;
      if (!on) return;
      s.light.target.position.set(x, STAGE.h, z);
      toLamp.set(x, STAGE.h, z).sub(s.light.position);
      const length = toLamp.length();
      s.axis.value.copy(toLamp).divideScalar(length);
      turn.setFromUnitVectors(down, s.axis.value);
      s.cone.quaternion.copy(turn);
      const r = Math.tan(SPOT.angle) * length;
      s.cone.scale.set(r, length, r);
      dust.visible = spots.some(p => p.light.visible);
    },
    // the camera: from the stalls, a little above the stage, looking at it; it may swing a little left and right, but
    // never onto the stage or out of the house. wide: where a show begins – far back, the whole proscenium in view.
    view: {
      target: new Vector3(0, STAGE.h + 1.2, GRID.mid + 1), eye: new Vector3(0, 17, 25), arc: 0.55, lowest: 1.42, far: 46,
      bounds: { min: new Vector3(-HOUSE.half + 2, 1, STAGE.back + 2), max: new Vector3(HOUSE.half - 2, HOUSE.height - 2, HOUSE.back - 2) },
      phone: { far: 46 },
    },
    wide: { eye: new Vector3(0, 12, 40), target: new Vector3(0, STAGE.h + 6, -3) },
    /** Every frame: the stars twinkle and the haze drifts (both stand still with calm motion). */
    update(_t, dt, calm) { if (!calm) time.value += dt; },
  };
}
