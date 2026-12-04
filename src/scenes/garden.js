// @ts-check
/* ---------------------------------------------------------------
   The garden in the test hall, as a picture (what it does is in
   src/sim/garden.js; where it lies is LAYOUT.garden in hall.js): a bed
   of dark soil in a chunky pearl frame, shiny toy grass, and a few big
   toy flowers with faces.
   - The grass is ONE instanced mesh, a tuft per square of the garden's
     grid: each tuft has a number (cut: 0 or 1) the GPU reads, so a cut
     tuft shrinks to pale stubble without any object of its own. It
     sways a little (not with calm motion).
   - The flowers: a stem with two leaves, and a head of candy petals
     round a face. Four instanced meshes (stem, leaves, petals, face),
     one draw each however many flowers. The face is drawn by the GPU
     from two numbers per flower: how shocked it is and how wide its
     mouth is open (singing). A happy flower smiles and sways; one the
     blade went over looks shocked, droops and goes pale – until it
     grows back with a pop. When a star is earned the standing flowers
     sing: they bob and open their mouths in time.
   - Grass clippings fly out of a mower's chute while it cuts (puffs).
   Purely a picture: nothing here touches the physics, and its little
   randomness (where a tuft stands, how it leans) comes from its own
   seeded random numbers.
   --------------------------------------------------------------- */
import {
  Group, Mesh, InstancedMesh, InstancedBufferAttribute, PlaneGeometry, CircleGeometry, CylinderGeometry, SphereGeometry, BufferGeometry,
  Float32BufferAttribute, MeshStandardNodeMaterial, DoubleSide, Matrix4, Quaternion, Vector3, Euler, Color,
} from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  positionLocal, positionWorld, instancedBufferAttribute, instancedDynamicBufferAttribute, instanceIndex, hash, uv, float, vec2, vec3,
  mix, smoothstep, sin, color, length, abs, max, mx_fractal_noise_float,
} from 'three/tsl';
import { roundBox, at, merged } from '../gfx/shapes.js';
import { gem } from '../gfx/paint.js';
import { motionTime } from '../gfx/motion.js';
import { createClippings } from '../gfx/puffs.js';
import { createRng } from '../core/rng.js';
import { GARDEN } from '../sim/garden.js';
import { tint } from './hall-toys.js';

const PETALS = ['ruby', 'citrine', 'amethyst', 'rose-quartz', 'sapphire', 'topaz'];   // each flower's colour, in turn
const STEM = 1.15;                                   // the stem's top, where the head sits (units)
const HEAD_TILT = 0.3;                               // the head looks up a little (radians)
const DROOP = { lean: 0.75, hang: 1.0, speed: 2.5 }; // a hit flower leans over this far, its head hangs this far more; how fast (per second)
const SHOCK = 1.4;                                   // seconds a hit flower looks shocked before it just looks sad
const SING = { seconds: 2.4, beat: 4.4 };            // a song lasts this long; mouths open and close this many times a second
const POP = 0.5;                                     // seconds of the bounce when a flower stands up again
const UP = new Vector3(0, 1, 0);

/**
 * One tuft of toy grass, standing on its origin: five blades round it, each a narrow leaf bending outwards (a base
 * quad and a pointed tip), leaning its own way. Made once, from its own random numbers.
 */
function tuftGeometry() {
  const rng = createRng('grass-tuft'), pos = [], idx = [];
  for (let b = 0; b < 5; b++) {
    const a = b / 5 * Math.PI * 2 + rng.range(-0.3, 0.3), lean = rng.range(0.12, 0.3), h = rng.range(0.75, 1) * GARDEN.grass, w = 0.045;
    const out = [Math.cos(a), Math.sin(a)], side = [-out[1], out[0]], foot = [out[0] * 0.04, out[1] * 0.04];
    /** A point of the blade: across = −1…1 over its width, up = 0…1 of its height (it bends out as it rises). */
    const p = (across, up) => {
      const bend = lean * up * up, width = w * (1 - up * 0.85);
      pos.push(foot[0] + out[0] * bend + side[0] * across * width, h * up, foot[1] + out[1] * bend + side[1] * across * width);
    };
    const i = pos.length / 3;
    p(-1, 0); p(1, 0); p(-1, 0.5); p(1, 0.5); p(0, 1);
    idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2, i + 2, i + 3, i + 4);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/**
 * The grass's material: glossy toy-green blades, darker at the foot and bright at the tips, each tuft its own shade;
 * a cut tuft (its `cut` number 1) is short pale stubble. Standing tufts sway a little, each in its own time.
 */
function grassMaterial(cutNode) {
  const seed = hash(instanceIndex), up = positionLocal.y.div(GARDEN.grass);
  const tall = float(1).sub(cutNode.mul(0.78));                                // a cut tuft keeps a fifth of its height
  const sway = sin(motionTime.mul(1.7).add(seed.mul(30))).mul(0.06).mul(up.mul(up)).mul(float(1).sub(cutNode));
  const m = new MeshStandardNodeMaterial({ side: DoubleSide, roughness: 0.38, metalness: 0.05 });
  m.positionNode = vec3(positionLocal.x.add(sway), positionLocal.y.mul(tall), positionLocal.z.add(sway.mul(0.6)));
  const green = mix(color(0x1f7a2a), mix(color(0x58d23c), color(0x9bea4a), seed), up);
  m.colorNode = mix(green, mix(color(0x8fb43a), color(0xd4dd78), up), cutNode);
  return m;
}

/**
 * The bed's soil under the grass: dark, crumbly-looking earth (a gentle noise), a bit darker in a ring round each
 * flower, where no grass grows.
 */
function soilMaterial(flowers) {
  const p = positionWorld.xz, crumbs = mx_fractal_noise_float(vec3(p.mul(2.2), 0), 3).mul(0.5).add(0.5);
  const ring = flowers.map(f => smoothstep(GARDEN.flower.soil + 0.1, GARDEN.flower.soil - 0.2, length(p.sub(vec2(f.x, f.z))))).reduce((a, b) => max(a, b));
  const m = new MeshStandardNodeMaterial({ roughness: 0.85 });
  m.colorNode = mix(mix(color(0x3a2416), color(0x5a3a22), crumbs), color(0x2a1a10), ring.mul(0.6));
  return m;
}

/**
 * A flower's face, drawn on its round disc from two numbers per flower (mood: x = how shocked, y = how wide its mouth is
 * open): two eyes and a smile with pink cheeks – or big round eyes and an O-shaped mouth – on a warm yellow face.
 */
function faceMaterial(moodNode) {
  const p = uv().sub(0.5), shock = moodNode.x, open = moodNode.y;
  /** 1 inside the ellipse round c with radii r (soft edge), else 0. */
  const blob = (c, r) => smoothstep(1.08, 0.92, length(p.sub(c).div(r)));
  const eyeR = mix(0.05, 0.075, shock), eyeY = mix(0.07, 0.1, shock);
  const eyes = max(blob(vec2(-0.13, eyeY), vec2(eyeR, eyeR.mul(1.2))), blob(vec2(0.13, eyeY), vec2(eyeR, eyeR.mul(1.2))));
  const shine = max(blob(vec2(-0.115, eyeY.add(0.025)), vec2(0.02, 0.02)), blob(vec2(0.145, eyeY.add(0.025)), vec2(0.02, 0.02)));
  // the smile: a thick arc under the eyes – opening into a round singing mouth
  const arc = smoothstep(0.035, 0.02, abs(length(p.sub(vec2(0, 0.08))).sub(0.2))).mul(smoothstep(-0.02, -0.06, p.y));
  const sing = blob(vec2(0, -0.12), vec2(0.09, open.mul(0.09).add(0.001))).mul(smoothstep(0.02, 0.1, open));
  const ooh = blob(vec2(0, -0.13), vec2(0.065, 0.085));
  const mouth = mix(max(arc, sing), ooh, shock);
  const cheeks = max(blob(vec2(-0.25, -0.05), vec2(0.06, 0.04)), blob(vec2(0.25, -0.05), vec2(0.06, 0.04))).mul(float(1).sub(shock));
  const m = new MeshStandardNodeMaterial({ roughness: 0.3, metalness: 0.1 });
  const skin = mix(mix(color(0xffd23a), color(0xff8fb0), cheeks.mul(0.8)), color(0x2a1408), max(eyes, mouth));
  m.colorNode = mix(skin, color(0xffffff), shine);
  return m;
}

/** A flower's leaves: two fat candy-green ovals, low on its stem, pointing out to each side. */
function leafGeometry() {
  return mergeGeometries([1, -1].map((s, i) => new SphereGeometry(1, 14, 8)
    .applyMatrix4(new Matrix4().compose(new Vector3(s * 0.24, 0.35 + i * 0.18, 0), new Quaternion().setFromEuler(new Euler(0, 0, s * 0.45)), new Vector3(0.28, 0.06, 0.13)))));
}

/** The head's petals: eight round petals in a ring round the face, in the head's plane (it faces −z), lifted and tilted. */
function petalGeometry() {
  const head = headMatrix();
  return mergeGeometries(Array.from({ length: 8 }, (_, i) => {
    const a = i / 8 * Math.PI * 2;
    return new SphereGeometry(1, 12, 8).applyMatrix4(new Matrix4().compose(new Vector3(Math.cos(a) * 0.43, Math.sin(a) * 0.43, 0.03),
      new Quaternion().setFromEuler(new Euler(0, 0, a)), new Vector3(0.22, 0.15, 0.07))).applyMatrix4(head);
  }));
}

/** The face disc, in the head's plane just in front of the petals, facing −z (towards the robot coming in). */
const faceGeometry = () => new CircleGeometry(0.31, 28).rotateY(Math.PI).translate(0, 0, -0.05).applyMatrix4(headMatrix());

/** Where the head sits on the stem: at its top, looking up a little. */
const headMatrix = () => new Matrix4().compose(new Vector3(0, STEM + 0.12, 0), new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), HEAD_TILT), new Vector3(1, 1, 1));

/**
 * The bed's frame: a chunky pearl curb round the soil, low enough to drive over, with rounded corner posts. One mesh
 * per material once baked.
 */
function frame(bed) {
  const g = new Group(), [cx, cz] = bed.centre, [hx, hz] = bed.half, t = 0.36, h = 0.16;
  for (const s of [-1, 1]) {
    g.add(at(roundBox(2 * hx + 2 * t, h, t, gem('pearl'), 0.07, 2), cx, h / 2, cz + s * (hz + t / 2)));
    g.add(at(roundBox(t, h, 2 * hz, gem('pearl'), 0.07, 2), cx + s * (hx + t / 2), h / 2, cz));
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(at(roundBox(0.56, 0.26, 0.56, gem('emerald'), 0.12, 2), cx + sx * (hx + t / 2), 0.13, cz + sz * (hz + t / 2)));
  return merged(g);
}

/**
 * The garden's picture for a garden (src/sim/garden.js createGarden) on bed (LAYOUT.garden). Returns { group, meshes,
 * show(), hit(i), regrow(i), sing(), clip(at, push), update(dt, calm) }: show() draws every tuft as the garden has it now
 * (after cutting, or a new start), hit / regrow start a flower's show, sing() makes the standing flowers sing, clip()
 * lets a bit of grass fly out of a chute (from the caller's picture-only random numbers), update() moves the flowers.
 * meshes = the instanced meshes (for counting draws in tests).
 * @param {ReturnType<typeof import('../sim/garden.js').createGarden>} garden
 * @param {{ centre: [number, number], half: [number, number] }} bed
 */
export function createGardenLooks(garden, bed) {
  const group = new Group(), rng = createRng('garden-looks'), { cell } = GARDEN;
  const soil = new Mesh(new PlaneGeometry(2 * bed.half[0], 2 * bed.half[1]).rotateX(-Math.PI / 2), soilMaterial(garden.flowers));
  soil.position.set(bed.centre[0], 0.012, bed.centre[1]);
  soil.receiveShadow = true;

  // the grass: one tuft per growing square, turned and sized its own way; tuft k of the list grows on square cells[k]
  const cells = [...garden.grass.keys()].filter(k => garden.grass[k]);
  const cutAttr = new InstancedBufferAttribute(new Float32Array(cells.length), 1);
  const grass = new InstancedMesh(tuftGeometry(), grassMaterial(instancedBufferAttribute(cutAttr)), cells.length);
  const place = new Matrix4(), turn = new Quaternion(), spot = new Vector3(), size = new Vector3();
  cells.forEach((k, i) => {
    spot.set(garden.x0 + (k % garden.cols + 0.5 + rng.range(-0.3, 0.3)) * cell, 0, garden.z0 + (Math.floor(k / garden.cols) + 0.5 + rng.range(-0.3, 0.3)) * cell);
    const s = rng.range(0.8, 1.2);
    grass.setMatrixAt(i, place.compose(spot, turn.setFromAxisAngle(UP, rng.range(0, Math.PI * 2)), size.set(s, rng.range(0.85, 1.15), s)));
  });
  grass.receiveShadow = true;

  // the flowers: stem and leaves share one place per flower, petals and face (the head) another
  const n = garden.flowers.length;
  const moodAttr = new InstancedBufferAttribute(new Float32Array(n * 2), 2);
  const stems = new InstancedMesh(new CylinderGeometry(0.075, 0.09, STEM, 10).translate(0, STEM / 2, 0), gem('emerald'), n);
  const leaves = new InstancedMesh(leafGeometry(), gem('peridot'), n);
  const petals = new InstancedMesh(petalGeometry(), gem('pearl'), n);
  const faces = new InstancedMesh(faceGeometry(), faceMaterial(instancedDynamicBufferAttribute(moodAttr, 'vec2')), n);
  leaves.instanceMatrix = stems.instanceMatrix;
  faces.instanceMatrix = petals.instanceMatrix;
  const flowerMeshes = [stems, leaves, petals, faces];
  for (const m of flowerMeshes) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; }
  faces.castShadow = false;
  const colours = garden.flowers.map((_, i) => tint(PETALS[i % PETALS.length]));
  // each flower's show: droop (0 standing … 1 drooped), shocked (seconds left), pop (seconds left of standing up again),
  // its own sway's start, the colour it shows now
  const shows = garden.flowers.map(() => ({ droop: 0, shocked: 0, pop: 0, phase: rng.range(0, Math.PI * 2), pale: -1 }));
  let singing = 0, clock = 0;

  const clips = createClippings();
  group.add(soil, frame(bed), grass, ...flowerMeshes, clips.sprite);

  const base = new Matrix4(), head = new Matrix4(), bend = new Matrix4(), pivot = new Matrix4(), back = new Matrix4(), lean = new Euler();
  const pale = new Color(), faded = new Color(0.55, 0.5, 0.45);
  pivot.makeTranslation(0, STEM, 0); back.makeTranslation(0, -STEM, 0);
  /** Place flower i's pieces for its show now; calm = no swaying or bobbing. */
  function pose(i, calm) {
    const f = garden.flowers[i], s = shows[i], happy = 1 - s.droop;
    const sway = calm ? 0 : Math.sin(clock * 1.3 + s.phase) * 0.06 * happy;
    const bob = calm || !singing ? 0 : Math.abs(Math.sin(clock * Math.PI * SING.beat)) * 0.08 * happy;
    const grow = s.pop > 0 ? 1 + Math.sin((1 - s.pop / POP) * Math.PI) * 0.25 : 1;
    base.compose(spot.set(f.x, bob, f.z), turn.setFromEuler(lean.set(-s.droop * DROOP.lean, 0, sway)), size.set(grow, grow, grow));
    stems.setMatrixAt(i, base);
    head.copy(base).multiply(pivot).multiply(bend.makeRotationX(-s.droop * DROOP.hang)).multiply(back);
    petals.setMatrixAt(i, head);
    const shock = s.shocked > 0 ? 1 : s.droop > 0.5 ? 0.6 : 0;
    moodAttr.setXY(i, shock, singing && !s.droop ? Math.abs(Math.sin(clock * Math.PI * SING.beat)) : 0);
    const k = Math.round(s.droop * 10) / 10;                                     // pale as it droops (in tenths: few colour writes)
    if (k !== s.pale) { s.pale = k; petals.setColorAt(i, pale.copy(colours[i]).lerp(faded, k * 0.7)); petals.instanceColor.needsUpdate = true; }
  }

  for (let i = 0; i < n; i++) pose(i, true);

  return {
    group,
    meshes: [grass, ...flowerMeshes],
    /** Draw every tuft as the garden has it now: standing, or cut to stubble. */
    show() {
      for (let i = 0; i < cells.length; i++) cutAttr.array[i] = garden.cut[cells[i]];
      cutAttr.needsUpdate = true;
    },
    /** Flower i was hit: it looks shocked and droops. */
    hit(i) { shows[i].shocked = SHOCK; },
    /** Flower i grows back: it stands up again with a bounce. */
    regrow(i) { shows[i].pop = POP; shows[i].shocked = 0; },
    /** The standing flowers sing for a moment. */
    sing() { singing = SING.seconds; },
    /** A bit of grass flies out of a chute at `at` (a Vector3), pushed by push (a Vector3, units/s). */
    clip(at, push) { clips.emit(at, push, rng.next()); },
    /** Every frame (dt seconds): droop, stand up, sway, sing, and the clippings fly; calm = no swaying or bobbing. */
    update(dt, calm) {
      clock += dt;
      singing = Math.max(0, singing - dt);
      for (let i = 0; i < n; i++) {
        const s = shows[i], hurt = garden.flowers[i].hitAt >= 0;
        s.droop = Math.max(0, Math.min(1, s.droop + (hurt ? dt : -dt) * DROOP.speed));
        s.shocked = Math.max(0, s.shocked - dt);
        s.pop = Math.max(0, s.pop - dt);
        pose(i, calm);
      }
      stems.instanceMatrix.needsUpdate = petals.instanceMatrix.needsUpdate = moodAttr.needsUpdate = true;
      clips.update(dt);
    },
  };
}
