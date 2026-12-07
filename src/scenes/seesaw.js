// @ts-check
/* ---------------------------------------------------------------
   The lesson seesaw (Vegasaltið) in the test hall – only in its
   lesson (LEARNING 35). Our own chunky lab prop, like the hall's
   seesaw: a wide steel plank with a cyan line down its middle and
   ruby edges, on two sapphire uprights round a chrome axle with gold
   hubs. Down its front half the seats, each a dark tile with its
   number big in glowing gold (1–6, from the middle out); the crates
   stand on its back half, gold blocks with a gunmetal band, a stack
   a seat. Two gunmetal supports under its ends hold it level; they
   sink away when the supports go out and come back up as the beam is
   lifted level again. Rubber stops on the floor where the ends come
   down. A burst of gold and white sparks when it holds level.
   The physics is src/sim/seesaw.js; this file only shows it: the test
   drive tells it the beam's tilt, its crates and the supports' phase
   every frame. The crates are two instanced meshes (a stack of 4
   seats × 12 costs two draw calls). Drawing only.
   --------------------------------------------------------------- */
import {
  Group, Mesh, InstancedMesh, Matrix4, MeshBasicNodeMaterial, MeshPhysicalNodeMaterial, CanvasTexture, PlaneGeometry, ExtrudeGeometry, Shape,
  Vector2, Vector3, Color, SRGBColorSpace,
} from 'three/webgpu';
import { positionGeometry, float, abs, mix, smoothstep, color, fract } from 'three/tsl';
import { roundBox, roundCylinder, cylinder, at, release } from '../gfx/shapes.js';
import { gem, metal, glow, rubber, GEMS, GLOWS } from '../gfx/paint.js';
import { createBurst } from '../gfx/burst.js';
import { SEESAW, halfLength, seatX } from '../sim/seesaw.js';

const RAD = Math.PI / 180;
const TILE = { w: 1.3, d: 1.5, z: 0.8 };            // a seat's tile on the plank's front half: its width, depth and middle (towards the front)
const FOOT = 0.3;                                    // how far the uprights' feet reach past the plank's width, to each side
const CELL = 128;                                    // the seat numbers' texture: one cell each, 1 … 6 in a row
const SEATS = 6;                                     // the most seats a side has

let numbers = null;                                  // the seat numbers: one texture and one material, made once for the whole game
const planks = new Map();                            // the plank's paint, one for each length (made once for the whole game)

/** The seat numbers 1 … 6, each in a cell of one texture, glowing gold (it blooms): { material, plane(n) – a flat plane showing number n }. */
function numbersOnce() {
  if (numbers) return numbers;
  const canvas = document.createElement('canvas'), pen = canvas.getContext('2d');
  canvas.width = CELL * SEATS;
  canvas.height = CELL;
  pen.font = `700 ${CELL * 0.86}px Oxanium, system-ui, sans-serif`;
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  pen.fillStyle = '#ffffff';
  for (let n = 1; n <= SEATS; n++) pen.fillText(String(n), (n - 0.5) * CELL, CELL * 0.54);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  const material = new MeshBasicNodeMaterial({ map, transparent: true, depthWrite: false, color: new Color(GLOWS.gold).multiplyScalar(2.4) });
  const planes = new Map();
  numbers = {
    material,
    /** A flat plane lying on the plank (its top towards the back) showing number n. @param {number} n */
    plane(n) {
      if (!planes.has(n)) {
        const g = new PlaneGeometry(TILE.w * 0.9, TILE.d * 0.95), uv = g.attributes.uv;
        for (let i = 0; i < uv.count; i++) uv.setX(i, (n - 1 + uv.getX(i)) / SEATS);
        planes.set(n, g.rotateX(-Math.PI / 2));
      }
      return planes.get(n);
    },
  };
  return numbers;
}

/**
 * The plank's paint, level, as its box is drawn (x along it from the middle, z across, y up): candy sapphire sides, a light steel deck
 * with grooves across it and a ruby band along each edge, a glowing cyan line over the middle, yellow-black stripes at the ends.
 * @param {number} half
 */
function plankPaint(half) {
  if (planks.has(half)) return planks.get(half);
  const p = positionGeometry, deck = smoothstep(SEESAW.thick / 2 - 0.04, SEESAW.thick / 2 - 0.01, p.y), ax = abs(p.x);
  const grooves = smoothstep(0.06, 0.02, abs(fract(p.x.div(0.5)).sub(0.5)).mul(0.5));
  const band = smoothstep(SEESAW.depth / 2 - 0.35, SEESAW.depth / 2 - 0.31, abs(p.z)).mul(deck);
  const middle = smoothstep(0.09, 0.05, ax).mul(deck);
  const ends = smoothstep(half - 1.2, half - 1.15, ax).mul(deck);
  const stripes = smoothstep(0.23, 0.27, abs(fract(p.x.add(p.z).div(0.9)).sub(0.5)));
  let col = mix(color(GEMS.sapphire), mix(color(0x7d8897), color(0x4c5663), grooves), deck);
  col = mix(mix(col, color(GEMS.ruby), band), mix(color(0x15171a), color(0xf2b020), stripes), ends);
  const m = new MeshPhysicalNodeMaterial({ clearcoatRoughness: 0.06 });
  m.colorNode = mix(col, color(0x9ff0ff), middle);
  m.roughnessNode = mix(float(0.3), float(0.42).add(grooves.mul(0.2)), deck.mul(float(1).sub(band)));
  m.metalnessNode = mix(float(0.15), float(0.6), deck.mul(float(1).sub(band)));
  m.clearcoatNode = mix(float(1), float(0.2), deck.mul(float(1).sub(band)));
  m.emissiveNode = color(GLOWS.cyan).mul(middle.mul(1.6));
  planks.set(half, m);
  return m;
}

/** A triangle upright (an A-frame side) from a wide foot up to the axle, thick across, its edges rounded a little. @param {number} foot @param {number} high */
function upright(foot, high) {
  const b = 0.05;
  const g = new ExtrudeGeometry(new Shape([[-foot / 2, 0], [foot / 2, 0], [0.7, high - 0.1], [-0.7, high - 0.1]].map(([x, y]) => new Vector2(x, y))), {
    depth: 0.5 - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 2,
  });
  return g.translate(0, 0, -0.25 + b);
}

/**
 * The lesson seesaw's looks for the hall (layout = LAYOUT.balance: at, pivot; spec = the lesson's seesaw: its seats), hidden until
 * shown. Returns { group, meshes, show(on), set(state, dt) – every frame: the beam's tilt, its crates, the supports –,
 * seat(side, seat, out) and stack(side, seat, out) – the world point of a seat's tile / of the top of its crates,
 * celebrate() – the sparkles, update(dt), dispose() }.
 * @param {{ at: number[], pivot: number }} layout
 * @param {{ seats: number }} spec
 */
export function createSeesawLooks(layout, spec) {
  const { seats } = spec, half = halfLength(seats), [cx, cz] = layout.at, { thick, depth } = SEESAW, N = numbersOnce();
  const group = new Group(), plank = new Group(), under = layout.pivot - thick / 2 - 0.01;
  group.position.set(cx, 0, cz);
  plank.position.y = layout.pivot;

  // the stand: a foot on the floor, an upright either side of the plank round the axle (chrome, gold hubs)
  const foot = 4.2, frame = upright(foot, layout.pivot);
  for (const s of [-1, 1]) {
    const post = new Mesh(frame, gem('sapphire'));
    post.position.z = s * (depth / 2 + FOOT);
    post.castShadow = post.receiveShadow = true;
    group.add(post);
    group.add(at(roundBox(foot + 0.8, 0.16, 0.9, metal('steel'), 0.06, 2), 0, 0.08, s * (depth / 2 + FOOT)));
    group.add(at(roundCylinder(0.62, 0.2, glow(GLOWS.gold, 3), 0.05, 24), 0, layout.pivot, s * (depth / 2 + FOOT + 0.3), Math.PI / 2, 0, 0));
  }
  group.add(at(cylinder(0.32, depth + 2 * FOOT + 0.6, metal('chrome'), 24), 0, layout.pivot, 0, Math.PI / 2, 0, 0));

  // the plank, its seats' tiles and numbers (both sides), the stops on the floor
  const beam = roundBox(2 * half, thick, depth, plankPaint(half), 0.1, 3);
  beam.castShadow = beam.receiveShadow = true;
  plank.add(beam);
  const tile = roundBox(TILE.w, 0.05, TILE.d, metal('gunmetal'), 0.03, 1);
  for (const side of [-1, 1]) for (let k = 1; k <= seats; k++) {
    const x = side * seatX(k);
    plank.add(at(tile.clone(), x, thick / 2 + 0.02, TILE.z));
    const digit = new Mesh(N.plane(k), N.material);
    digit.position.set(x, thick / 2 + 0.06, TILE.z);
    plank.add(digit);
  }
  const stopAt = layout.pivot - half * Math.sin(SEESAW.slant * RAD) - (thick / 2) * Math.cos(SEESAW.slant * RAD) - 0.02;
  for (const side of [-1, 1]) {
    group.add(at(roundBox(1.4, stopAt, depth, rubber(0x1b1e24), 0.1, 2), side * (half - 0.2), stopAt / 2, 0));
    group.add(at(roundBox(1.5, 0.2, depth + 0.1, gem('citrine'), 0.05, 2), side * (half - 0.2), stopAt, 0));
  }

  // the supports: under the plank's ends, a gold cap on each (they drop through the floor when the supports go out)
  const supports = [-1, 1].map(side => {
    const sup = new Group();
    sup.add(at(roundBox(1.2, under, depth, metal('gunmetal'), 0.1, 2), 0, under / 2, 0));
    sup.add(at(roundBox(1.3, 0.14, depth + 0.1, metal('gold'), 0.05, 2), 0, under - 0.07, 0));
    sup.position.x = side * (half - 1);
    group.add(sup);
    return sup;
  });

  // the crates: two instanced meshes (blocks and bands), every crate of every seat's stack, in the plank's own frame
  const [cw, ch] = SEESAW.crate, slots = 2 * seats * SEESAW.most;
  const blocks = new InstancedMesh(roundBox(cw, ch, cw, null, 0.2, 3).geometry, gem('citrine'), slots);
  const bands = new InstancedMesh(roundBox(cw + 0.08, 0.26, cw + 0.08, null, 0.08, 2).geometry, metal('gunmetal'), slots);
  for (const m of [blocks, bands]) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.count = 0; plank.add(m); }
  const shown = { key: '', pop: /** @type {Map<string, number>} */ (new Map()) };   // what the crates showed last, and the crates dropping in (per crate: the seconds since it was added)
  const matrix = new Matrix4();

  group.add(plank);
  const burst = createBurst({
    at: new Vector3(cx, layout.pivot + 2, cz), count: 110, life: 1.8, stagger: 0.2, speed: 18, spread: 0.9, drag: 1.2, gravity: 25,
    size: [0.8, 0.15], colours: [GLOWS.gold, 0xffffff], glow: true,
  });
  group.add(burst.sprite);
  group.visible = false;
  const meshes = [];
  group.traverse(o => { if (/** @type {any} */ (o).isMesh || /** @type {any} */ (o).isInstancedMesh) meshes.push(o); });

  /** Lay every crate in its place: the stacks as they are (counts: per side, the crates on each seat), a crate just added dropping in. @param {{ left: number[], right: number[] }} counts @param {number} dt */
  function lay(counts, dt) {
    const key = `${counts.left.join('')}|${counts.right.join('')}`;
    if (key === shown.key && !shown.pop.size) return;                  // (nothing changed, no crate is dropping in: the places are as they were)
    if (key !== shown.key) {
      const was = shown.key ? shown.key.split('|').map(counts => counts.split('').map(Number)) : [[], []];
      ['left', 'right'].forEach((side, i) => counts[side].forEach((n, seat) => {
        for (let k = (was[i][seat] ?? 0); k < n; k++) shown.pop.set(`${side}${seat}:${k}`, 0);          // a new crate: it drops in
      }));
      shown.key = key;
    }
    let i = 0;
    for (const [side, sign] of /** @type {const} */ ([['left', -1], ['right', 1]])) {
      counts[side].forEach((n, seat) => {
        for (let k = 0; k < n; k++) {
          const id = `${side}${seat}:${k}`, t = shown.pop.get(id);
          const fall = t === undefined ? 0 : Math.max(0, 1 - t / 0.18) ** 2 * 1.6;                          // (0.18 s, from 1.6 units up)
          if (t !== undefined) { if (t >= 0.18) shown.pop.delete(id); else shown.pop.set(id, t + dt); }
          matrix.makeTranslation(sign * seatX(seat), thick / 2 + ch / 2 + k * ch + fall, SEESAW.crateZ);
          blocks.setMatrixAt(i, matrix);
          bands.setMatrixAt(i, matrix);
          i++;
        }
      });
    }
    blocks.count = bands.count = i;
    blocks.instanceMatrix.needsUpdate = bands.instanceMatrix.needsUpdate = true;
  }

  return {
    group, meshes,
    /** Show the seesaw (it is out) or hide it. @param {boolean} on */
    show(on) { group.visible = on; },
    /**
     * Every frame: the plank tilted as the physics has it (`down`: degrees, + = the right side down), its crates, and the
     * supports – in place while the beam is held, sunk while it is free, rising as it is lifted (`raise`: 0 … 1 of the way).
     * @param {{ down: number, phase: string, raise: number, crates: { left: number[], right: number[] } }} sim
     * @param {number} dt
     */
    set(sim, dt) {
      plank.rotation.z = -sim.down * RAD;
      lay(sim.crates, dt);
      const height = sim.phase === 'held' ? 0 : sim.phase === 'lifting' ? 1 - sim.raise : 1;
      for (const s of supports) s.position.y = -height * (under + 0.4);
    },
    /** The world point of the middle of seat `seat`'s tile on `side` ('left' | 'right'), written into `out`. @param {'left' | 'right'} side @param {number} seat @param {Vector3} out */
    seat(side, seat, out) {
      plank.updateWorldMatrix(true, false);
      return out.set((side === 'left' ? -1 : 1) * seatX(seat), thick / 2, TILE.z).applyMatrix4(plank.matrixWorld);
    },
    /** The world point of the middle of seat `seat`'s crates (n of them), written into `out`. @param {'left' | 'right'} side @param {number} seat @param {number} n @param {Vector3} out */
    stack(side, seat, n, out) {
      plank.updateWorldMatrix(true, false);
      return out.set((side === 'left' ? -1 : 1) * seatX(seat), thick / 2 + (n * ch) / 2, SEESAW.crateZ).applyMatrix4(plank.matrixWorld);
    },
    /** Sparkles over the beam (it holds level). */
    celebrate() { burst.fire(); },
    /** Move the sparkles on by dt seconds. @param {number} dt */
    update(dt) { burst.update(dt); },
    /** Take the picture away for good: its meshes and the frame's own shape are freed. */
    dispose() {
      release(group);
      frame.dispose();
    },
  };
}
