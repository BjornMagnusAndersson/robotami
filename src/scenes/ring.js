// @ts-check
/* ---------------------------------------------------------------
   Hringurinn – the ring (D-020): where his robot fights.
   A high-tech boxing ring in a dark arena: a raised platform with a
   navy canvas (a glowing emblem in the middle, a blue corner for his
   robot and a red one for the other), corner posts in the corner
   colours, ropes of light (no physics: a robot pushed out goes
   through them, and they flash), soft crash mats below, three tiers of
   little robot fans all round who bob, jump up and raise glowing signs
   on the big moments (src/scenes/crowd.js), and a lighting rig
   overhead with a screen cube – the sun shines down through it, so
   the light falls in shafts. Its sizes come from
   src/arena/ring.js, the same numbers the physics uses.
   Effects (purely a picture, src/gfx/burst.js): sparks where the
   robots crash or scrape, confetti for the winner (cannons on the
   corner posts shoot slips in the gems' colours that tumble down over
   the ring, src/gfx/confetti.js; a little pop of it where a robot
   goes out through the ropes), a beam of light where the loser comes
   back whole; at an entrance a low fog rolling
   out over the corner and two spark fountains by its post; dizzy
   stars over a robot that went over (src/gfx/dizzy.js).
   The quality tier says how much of the show there is room for
   (level: 0 the low tiers, 1 the middle, 2 the high – the old iPad
   first, D-149): the crowd's size and its signs' flicker, the fog's
   and the fountains' sprites, the confetti's slips, the sweeping
   beams over the fans.
   --------------------------------------------------------------- */
import {
  Scene, Group, Mesh, PlaneGeometry, CylinderGeometry, DirectionalLight, HemisphereLight, Vector3, Color, Object3D,
  MeshStandardNodeMaterial, MeshBasicNodeMaterial, AdditiveBlending, DoubleSide, SpotLight,
} from 'three/webgpu';
import {
  positionWorld, positionLocal, float, vec3, abs, max, mix, step, smoothstep, fract, length, color, time, sin, atan,
  mx_fractal_noise_float, uniform, uv, normalView, positionViewDirection, dot,
} from 'three/tsl';
import { roundBox, box, cylinder, roundCylinder, ball, flatRing, ring as torus, merged, at } from '../gfx/shapes.js';
import { ink, toLine } from '../gfx/lines.js';
import { gem, metal, glow, rubber } from '../gfx/paint.js';
import { captureRoom } from '../gfx/line.js';
import { createBurst } from '../gfx/burst.js';
import { createConfetti } from '../gfx/confetti.js';
import { createDizzy } from '../gfx/dizzy.js';
import { createCrowd } from './crowd.js';
import { oilCan, SPOUT } from './oilcan.js';
import { smooth } from '../core/ease.js';
import { HALF, TOP, ROPES, POST, MAT, RING } from '../arena/ring.js';

const ROOM = { half: 46, height: 34 };                 // the arena hall round the ring
const TIERS = [{ d: 21, y: 0.8 }, { d: 24.5, y: 2.2 }, { d: 28, y: 3.6 }];   // the stands: distance from the middle, top height
const RIG = { y: 25, half: 14 };                      // the lighting rig over the ring: its height, half its size
const SCREEN = { y: 19.5, w: 8, h: 4.2 };              // the screen cube under the rig
const SPOT = { r: 3.2, light: 2600 };                 // the entrance's followspot: its pool's radius on the canvas, its light (candela)
const DIM = { sun: 0.78, sky: 0.65, room: 0.7 };      // how much of the sun, the sky light and the room's reflections the dimmed hall loses
const BLUE = 0x2f8cff, RED = 0xff3b3b, CYAN = 0x6fe6ff, GOLD = 0xffc247;
const SUN_DIR = new Vector3(-8, -42, -12).normalize();  // nearly straight down: shadows under the robots, shafts through the rig
// an entrance's show, by quality level (0 low, 1 middle, 2 high): the fog's puffs, each spark fountain's sparks
const ENTRANCE_FX = { fog: [14, 28, 48], sparks: [60, 110, 160] };
// the end of a bout, by quality level: the confetti slips the four post cannons shoot, the gold sparkles over the
// winner; a ring-out's little pop of confetti
const END_FX = { rain: [90, 240, 520], gold: [40, 60, 90], pop: [24, 40, 64] };
// the spark fountains: on the crash mats beside the corner, this far out from the middle across and along the side
const FOUNTAIN = { out: HALF + 1.4, along: HALF - 2.6 };
const SIGNS_UP = 2.6;                                       // seconds the fans hold their signs up on a big moment
const REFEREE = { hover: 2.8, lamp: 0xff4a2e };            // the referee's crane over a robot being counted: this high over it; its lamp
// the crane with the oil can (src/scenes/swig.js): it swings in over the ropes from this far out in `come` seconds and
// back up in `go`; the can tips this far (radians) to pour, and swings this much (radians) as it comes in
const OIL = { reach: 6, come: 0.6, go: 0.5, tip: 1.05, sway: 0.35 };
export const PODIUM = { h: 1.05, r: 2.3 };                  // the winner's podium in the middle of the ring: its height and radius

/**
 * The canvas on the platform: deep navy with a faint weave, a white line round the edge, the corners' colours (his
 * blue corner at −x +z, the red one at +x −z), a start line before each corner, and the emblem in the middle – a gold
 * cog ring round two glowing cyan rings. Drawn from the world position (sharp at any distance, no textures).
 */
function canvasMaterial() {
  const p = positionWorld.xz;
  const weave = mx_fractal_noise_float(vec3(p.mul(1.7), 0), 2).mul(0.5).add(0.5);
  const r = length(p);
  const edge = max(abs(p.x), abs(p.y));
  const border = ink(abs(edge.sub(HALF - 0.55)), 0.09);
  // the corners: a soft triangle of colour in each start corner
  const blueCorner = smoothstep(-6, -12, p.x.sub(p.y));                 // near (−10, 10)
  const redCorner = smoothstep(-6, -12, p.y.sub(p.x));                  // near (10, −10)
  // start lines: a short bar across the diagonal in front of each corner
  /** A start line across the diagonal, its middle at (c, −c). */
  const startLine = c => ink(abs(p.x.sub(p.y).mul(0.7071).add(c * 1.4142)), 0.12).mul(step(abs(p.x.add(p.y).mul(0.7071)), 1.6));
  const lines = max(startLine(4), startLine(-4));
  // the emblem: two cyan rings and a gold cog ring (teeth round it)
  const angle = atan(p.y, p.x);
  const teeth = step(0.5, fract(angle.mul(16 / (2 * Math.PI))));
  const cog = ink(abs(r.sub(3.4)), 0.22).add(step(abs(r.sub(3.85)), 0.25).mul(teeth)).min(1);
  const rings = max(ink(abs(r.sub(2.4)), 0.07), ink(abs(r.sub(1.2)), 0.1));
  const navy = mix(color(0x16213a), color(0x1d2b4a), weave);
  let c = mix(navy, color(0x1f4f9e), blueCorner.mul(0.7));
  c = mix(c, color(0x9e2330), redCorner.mul(0.7));
  c = mix(mix(c, color(0xc89b3a), cog.mul(0.9)), color(0xe9eef5), max(border, lines));
  const m = new MeshStandardNodeMaterial();
  m.colorNode = c;
  m.roughnessNode = mix(float(0.62), float(0.3), max(cog, border));
  m.metalnessNode = cog.mul(0.6);
  const breathe = sin(time.mul(1.6)).mul(0.25).add(0.75);
  m.emissiveNode = color(CYAN).mul(rings.mul(breathe).mul(2.2)).add(color(GOLD).mul(cog.mul(0.25)))
    .add(color(BLUE).mul(blueCorner.mul(0.12))).add(color(RED).mul(redCorner.mul(0.12)));
  return m;
}

/** The arena floor: dark and glossy, a faint hex-free grid of squares, and a glowing cyan circle round the ring. */
function floorMaterial() {
  const p = positionWorld.xz, r = length(p);
  const mottle = mx_fractal_noise_float(vec3(p.mul(0.08), 0), 3).mul(0.5).add(0.5);
  const grid = max(ink(toLine(p.x, 4, 2), 0.04), ink(toLine(p.y, 4, 2), 0.04)).mul(smoothstep(40, 18, r));
  const halo = ink(abs(r.sub(18)), 0.18).add(ink(abs(r.sub(18.8)), 0.05).mul(0.6));
  const m = new MeshStandardNodeMaterial();
  m.colorNode = mix(mix(color(0x090c12), color(0x121824), mottle), color(0x23324a), grid);
  m.roughnessNode = float(0.22).add(mottle.mul(0.1));
  m.metalnessNode = float(0.35);
  m.emissiveNode = color(CYAN).mul(halo.mul(1.6));
  return m;
}

/** The platform's sides: dark steel panels with a glowing band and hazard stripes along the foot. */
function apronMaterial() {
  const y = positionWorld.y, along = positionWorld.x.add(positionWorld.z);
  const panel = ink(toLine(along, 4, 0), 0.04);
  const stripes = mix(color(0x15171a), color(0xf2b020), ink(abs(fract(along.add(y).div(1.2)).sub(0.5)), 0.25));
  const foot = step(y, 0.45);
  const m = new MeshStandardNodeMaterial();
  m.colorNode = mix(mix(color(0x262c36), color(0x161a20), panel), stripes, foot);
  m.roughnessNode = float(0.35);
  m.metalnessNode = mix(float(0.7), float(0.2), foot);
  m.emissiveNode = color(CYAN).mul(ink(abs(y.sub(TOP - 0.35)), 0.06).mul(3));
  return m;
}

/** The platform: the canvas on top, the apron round it, a gold edge on the canvas and a glowing strip under it. */
function platform() {
  const g = new Group();
  g.add(at(roundBox(2 * HALF, TOP, 2 * HALF, apronMaterial(), 0.12, 2), 0, TOP / 2, 0));
  const canvas = new Mesh(new PlaneGeometry(2 * HALF - 0.1, 2 * HALF - 0.1), canvasMaterial());
  canvas.rotation.x = -Math.PI / 2;
  canvas.position.y = TOP + 0.005;
  canvas.receiveShadow = true;
  g.add(canvas);
  for (const s of [-1, 1]) {
    g.add(at(roundBox(2 * HALF + 0.3, 0.18, 0.3, metal('brass'), 0.06, 2), 0, TOP + 0.02, s * (HALF + 0.05)));
    g.add(at(roundBox(0.3, 0.18, 2 * HALF + 0.3, metal('brass'), 0.06, 2), s * (HALF + 0.05), TOP + 0.02, 0));
  }
  return g;
}

/** The crash mats round the platform: thick soft blocks in deep blue with amber seams (they are in the physics too). */
function mats() {
  const g = new Group(), foam = rubber(0x1c2c4a), seam = rubber(0xc98a1c);
  for (const s of [-1, 1]) {
    g.add(at(roundBox(2 * (HALF + MAT.width), MAT.h, MAT.width - 0.1, foam, 0.2, 2), 0, MAT.h / 2, s * (HALF + MAT.width / 2)));
    g.add(at(roundBox(MAT.width - 0.1, MAT.h, 2 * HALF, foam, 0.2, 2), s * (HALF + MAT.width / 2), MAT.h / 2, 0));
    for (let k = -HALF; k <= HALF; k += 5) {
      g.add(at(box(0.08, 0.05, MAT.width - 0.4, seam), k, MAT.h + 0.01, s * (HALF + MAT.width / 2)));
      g.add(at(box(MAT.width - 0.4, 0.05, 0.08, seam), s * (HALF + MAT.width / 2), MAT.h + 0.01, k));
    }
  }
  return g;
}

/** The four corner posts: chunky pillars in the corner colours (his blue, the other's red, two steel), with glowing tops and pads. */
function posts() {
  const g = new Group(), c = HALF - POST.inset;
  const corners = [[-c, c, gem('sapphire'), BLUE], [c, -c, gem('ruby'), RED], [c, c, metal('steel'), CYAN], [-c, -c, metal('steel'), CYAN]];
  for (const [x, z, paint, light] of corners) {
    g.add(at(cylinder(0.55, 0.5, metal('gunmetal'), 20), x, TOP + 0.25, z));
    g.add(at(roundBox(0.8, POST.h, 0.8, paint, 0.2, 2), x, TOP + POST.h / 2, z));
    for (const y of ROPES) g.add(at(roundBox(1.0, 0.7, 1.0, paint, 0.25, 2), x, TOP + y, z));
    g.add(at(ball(0.5, glow(light, 6), 16), x, TOP + POST.h + 0.3, z));
  }
  return g;
}

/**
 * The spark fountains' nozzles: a squat dark canister with a glowing gold mouth on the crash mats beside each start
 * corner, two a corner (where src/scenes/ring.js effects() fires the fountains).
 */
function nozzles() {
  const g = new Group(), mouth = glow(GOLD, 3), can = metal('gunmetal');
  for (const { pos: [x, , z] } of RING.corners) {
    const sx = Math.sign(x), sz = Math.sign(z);
    for (const [nx, nz] of [[sx * FOUNTAIN.out, sz * FOUNTAIN.along], [sx * FOUNTAIN.along, sz * FOUNTAIN.out]]) {
      g.add(at(cylinder(0.42, 0.5, can, 20), nx, MAT.h + 0.25, nz));
      g.add(at(cylinder(0.3, 0.04, mouth, 20), nx, MAT.h + 0.51, nz));
    }
  }
  return g;
}

/**
 * The ropes of light: three on each side, each side with its own flash (a uniform 0–1: a robot went through there).
 * Returns { group, flash: the four sides' uniforms (−z, +z, −x, +x) }.
 */
function ropes() {
  const g = new Group(), c = HALF - POST.inset, len = 2 * c;
  const flash = [0, 1, 2, 3].map(() => uniform(0));
  const sides = [[0, -c, true], [0, c, true], [-c, 0, false], [c, 0, false]];
  sides.forEach(([x, z, alongX], i) => {
    const m = new MeshStandardNodeMaterial({ color: 0x000000, roughness: 0.35 });
    m.emissiveNode = mix(color(CYAN), color(GOLD), flash[i]).mul(flash[i].mul(6).add(0.7));
    for (const y of ROPES) {
      const rope = cylinder(0.06, len, m, 10);
      rope.castShadow = false;
      g.add(at(rope, x, TOP + y, z, alongX ? 0 : Math.PI / 2, 0, alongX ? Math.PI / 2 : 0));
    }
  });
  return { group: g, flash };
}

/** The stands: three tiers of dark steel steps on every side, each with a glowing edge. */
function stands() {
  const g = new Group(), edge = glow(CYAN, 2.5), steel = metal('gunmetal');
  for (const { d, y } of TIERS) {
    const w = 2 * d + 3;
    for (const s of [-1, 1]) {
      g.add(at(roundBox(w, y, 3.2, steel, 0.15, 1), 0, y / 2, s * (d + 1.4)));
      g.add(at(roundBox(3.2, y, w, steel, 0.15, 1), s * (d + 1.4), y / 2, 0));
      g.add(at(box(w, 0.08, 0.1, edge), 0, y + 0.02, s * (d - 0.2)));
      g.add(at(box(0.1, 0.08, w, edge), s * (d - 0.2), y + 0.02, 0));
    }
  }
  return g;
}

/** The screen cube's picture: an animated bar meter in blue (left half) and red (right half), with scan lines. */
function screenMaterial() {
  const m = new MeshStandardNodeMaterial({ color: 0x000000, roughness: 0.3 });
  const u = positionLocal.x.div(SCREEN.w).add(0.5).add(positionLocal.z.div(SCREEN.w)), v = positionLocal.y.div(SCREEN.h).add(0.5);
  const bar = fract(u.mul(12)), col = u.mul(12).floor();
  const level = sin(time.mul(2.3).add(col.mul(1.7))).mul(0.3).add(0.5);
  const lit = step(v, level).mul(step(0.15, bar)).mul(step(bar, 0.85));
  const scan = sin(v.mul(160)).mul(0.15).add(0.85);
  const side = step(0.5, fract(u));
  m.emissiveNode = mix(color(BLUE), color(RED), side).mul(lit.mul(3).add(0.25)).mul(scan);
  return m;
}

/** The lighting rig over the ring: a square truss with lamps shining down, and the screen cube hanging from it. */
function rig() {
  const g = new Group(), steel = metal('gunmetal'), lamp = glow(0xfff4e0, 7), h = RIG.half;
  for (const s of [-1, 1]) {
    g.add(at(roundBox(2 * h, 0.8, 0.8, steel, 0.1, 1), 0, RIG.y, s * h));
    g.add(at(roundBox(0.8, 0.8, 2 * h, steel, 0.1, 1), s * h, RIG.y, 0));
    for (const k of [-0.6, 0, 0.6]) {
      g.add(at(cylinder(0.7, 0.9, steel, 16), k * h, RIG.y - 0.85, s * h));
      g.add(at(cylinder(0.55, 0.05, lamp, 16), k * h, RIG.y - 1.32, s * h));
      if (k) {
        g.add(at(cylinder(0.7, 0.9, steel, 16), s * h, RIG.y - 0.85, k * h));
        g.add(at(cylinder(0.55, 0.05, lamp, 16), s * h, RIG.y - 1.32, k * h));
      }
    }
  }
  for (const s of [-1, 1]) g.add(at(roundBox(0.35, RIG.y - SCREEN.y - 2, 0.35, steel, 0.08, 1), s * 2, (RIG.y + SCREEN.y + 2) / 2, 0));
  g.add(at(roundBox(SCREEN.w + 0.4, SCREEN.h + 0.4, SCREEN.w + 0.4, metal('steel'), 0.2, 2), 0, SCREEN.y, 0));
  const picture = screenMaterial();
  for (let k = 0; k < 4; k++) {
    const face = box(SCREEN.w - 0.3, SCREEN.h - 0.3, 0.05, picture);
    face.castShadow = false;
    const a = (k * Math.PI) / 2;
    g.add(at(face, Math.sin(a) * (SCREEN.w / 2 + 0.22), SCREEN.y, Math.cos(a) * (SCREEN.w / 2 + 0.22), 0, a, 0));
  }
  g.add(at(cylinder(SCREEN.w * 0.62, 0.15, glow(CYAN, 4), 32), 0, SCREEN.y - SCREEN.h / 2 - 0.4, 0));
  return g;
}

/**
 * Beams of light from the rig's corner lamps down onto the ring: soft see-through cones, brightest at the lamp and
 * fading out towards the canvas (they add light: a dark arena with the ring in a pool of light). One shared shape.
 * lit = a uniform 0–1: how much they shine (they go out while the hall is dimmed for an entrance).
 */
function beams(lit) {
  const g = new Group(), h = RIG.y - 1.4 - TOP, shape = new CylinderGeometry(0.6, 4.2, h, 24, 1, true);
  const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide });
  m.colorNode = color(0xfff1d8);
  m.opacityNode = uv().y.pow(1.8).mul(0.07).mul(lit);                  // (uv y = 1 at the top, at the lamp)
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const top = new Vector3(x * RIG.half * 0.6, RIG.y - 1.4, z * RIG.half), foot = new Vector3(x * 3.5, TOP, z * 3.5);
    const cone = new Mesh(shape, m);
    cone.position.copy(top).add(foot).multiplyScalar(0.5);
    cone.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), top.clone().sub(foot).normalize());
    g.add(cone);
  }
  return g;
}

/** The arena hall: dark walls with tall light strips (bright shapes for the robots' paint to reflect) and a glowing band. */
function hall() {
  const g = new Group(), R = ROOM.half, Y = ROOM.height, wall = metal('gunmetal');
  for (const s of [-1, 1]) {
    g.add(at(roundBox(2 * R, Y, 1, wall, 0.1, 1), 0, Y / 2, s * (R + 0.5)));
    g.add(at(roundBox(1, Y, 2 * R, wall, 0.1, 1), s * (R + 0.5), Y / 2, 0));
    for (let i = -R + 8; i <= R - 8; i += 12) {
      g.add(at(box(1.2, 16, 0.3, glow(0xdfeeff, 3)), i, 14, s * (R - 0.1)));
      g.add(at(box(0.3, 16, 1.2, glow(0xdfeeff, 3)), s * (R - 0.1), 14, i));
    }
    g.add(at(box(2 * R, 0.5, 0.4, glow(BLUE, 3)), 0, 26, s * (R - 0.2)));
    g.add(at(box(0.4, 0.5, 2 * R, glow(RED, 3)), s * (R - 0.2), 26, 0));
  }
  g.add(at(roundBox(2 * R + 2, 1, 2 * R + 2, wall, 0.1, 1), 0, Y + 0.5, 0));
  return g;
}

/**
 * The effects: sparks (a few of each kind, used in turn, so crashes close together each get their own), confetti (a rain
 * from the four corner posts' cannons over the winner, a little pop where a robot goes out), the beam where a robot
 * comes back, and an entrance's fog and spark fountains (made for the high level; a lower one draws fewer of their
 * sprites). Returns { group, hit(point, hard), confetti(point, level), pop(point, level), beam(point), fog(corner,
 * level), fountains(corner, level), drip(point), steam(point), update(dt) }.
 */
function effects() {
  const ORIGIN = new Vector3();
  const big = [0, 1].map(() => createBurst({
    at: ORIGIN, count: 60, life: 0.9, stagger: 0.08, speed: 13, spread: 0.95, drag: 1.2, gravity: 22, size: [0.55, 0.12],
    colours: [0xffc247, 0xfff3d6], glow: true,
  }));
  const flashes = [0, 1].map(() => createBurst({ at: ORIGIN, count: 2, life: 0.22, speed: 0, size: [2.6, 4.5], colours: [0xfff3d6, 0x9ff0ff], glow: true }));
  const small = [0, 1, 2].map(() => createBurst({
    at: ORIGIN, count: 12, life: 0.45, stagger: 0.05, speed: 6, spread: 0.9, drag: 1.5, gravity: 18, size: [0.32, 0.08],
    colours: [0xffa53a, 0xffe2a0], glow: true,
  }));
  const confetti = createConfetti({ count: END_FX.rain[2], life: 6.5, stagger: 0.9, fall: 3.2, drag: 1.4 });
  const pop = createConfetti({ count: END_FX.pop[2], life: 3.2, stagger: 0.1, size: 0.3 });
  const gold = createBurst({
    at: ORIGIN, count: END_FX.gold[2], life: 2.6, stagger: 0.5, speed: 14, spread: 0.5, drag: 1.4, gravity: 8, size: [0.3, 0.2],
    colours: [0xffc247, 0xfff3d6], glow: true,
  });
  // the confetti cannons: on top of the four corner posts
  const c = HALF - POST.inset, cannons = [[-c, c], [c, -c], [c, c], [-c, -c]].map(([x, z]) => new Vector3(x, TOP + POST.h + 0.6, z));
  const beam = createBurst({
    at: ORIGIN, count: 50, life: 1.1, stagger: 0.5, speed: 9, spread: 0.12, drag: 0.6, gravity: -4, size: [0.5, 0.1],
    colours: [0x6fe6ff, 0xffffff], glow: true,
  });
  const pillar = createBurst({ at: ORIGIN, count: 3, life: 0.6, speed: 0, size: [3, 7], colours: [0x6fe6ff, 0xbff6ff], glow: true });
  // an entrance's fog: soft puffs rolling out low over the canvas from the corner, tinted with the corner's colour
  const fogs = /** @type {[number, number][]} */ ([[0xe2ecff, 0x9cc0ff], [0xffe4e4, 0xffa8a8]]).map(colours => createBurst({
    at: ORIGIN, count: ENTRANCE_FX.fog[2], life: 4.2, stagger: 0.5, speed: 12, spread: 1, low: 0.9, drag: 0.55, gravity: -0.2, size: [3, 10],
    colours, opacity: 0.95, cloud: true,
  }));
  // the spark fountains: two by the corner post, each a jet of gold sparks that falls back in an arc – two of each, so
  // one can start on the next beat while the last one's sparks still fall
  const jets = [0, 1, 2, 3].map(() => createBurst({
    at: ORIGIN, count: ENTRANCE_FX.sparks[2], life: 1.4, stagger: 0.8, speed: 24, spread: 0.1, drag: 0.25, gravity: 24, size: [0.75, 0.15],
    colours: [0xffc247, 0xfff6e0], glow: true,
  }));
  // a swig of oil (src/scenes/swig.js): short streams of glowing gold drops falling from the can's spout, one after another
  // while it pours (four, used in turn: each stream still falls as the next starts), and Kátur's burp – a little puff of steam rising from its head
  const drips = [0, 1, 2, 3].map(() => createBurst({
    at: ORIGIN, count: 16, life: 0.45, stagger: 0.2, speed: 0.2, spread: 0.2, gravity: 14, size: [0.45, 0.22],
    colours: [0xffb020, 0xffe08a], glow: true,
  }));
  const steam = createBurst({
    at: ORIGIN, count: 16, life: 1.3, stagger: 0.15, speed: 3.2, spread: 0.45, drag: 1.2, gravity: -1.5, size: [0.8, 2.6],
    colours: [0xffffff, 0xdfe8f2], opacity: 0.8,
  });
  const all = [...big, ...flashes, ...small, confetti, pop, gold, beam, pillar, ...fogs, ...jets, ...drips, steam];
  let nextBig = 0, nextSmall = 0, nextJets = 0, nextDrip = 0;
  /** Fire burst b at point p (a Vector3 or { x, y, z }). */
  const fire = (b, p) => { b.sprite.position.set(p.x, p.y, p.z); b.fire(); };
  /** Fire burst b at p with only `count` of its sprites (a lower quality level draws fewer). */
  const fireSome = (b, p, count) => { b.sprite.count = count; fire(b, p); };
  return {
    group: new Group().add(...all.map(b => b.sprite)),
    /** Sparks where the robots crashed (hard) or scraped. */
    hit(p, hard) {
      if (hard) { fire(big[nextBig], p); fire(flashes[nextBig], p); nextBig = (nextBig + 1) % big.length; }
      else { fire(small[nextSmall], p); nextSmall = (nextSmall + 1) % small.length; }
    },
    /** The four post cannons shoot confetti over the ring towards the winner at p, and gold sparkles burst up over it. */
    confetti(p, level) {
      confetti.fire(cannons, p, { count: END_FX.rain[level], up: 11, out: 13, spread: 4, floor: TOP + 0.05 });
      fireSome(gold, { x: p.x, y: p.y + 3, z: p.z }, END_FX.gold[level]);
    },
    /** A little pop of confetti where a robot went out through the ropes (p: on the edge, at the ropes' height). */
    pop(p, level) {
      pop.fire([p], { x: p.x * 1.4, y: p.y, z: p.z * 1.4 }, { count: END_FX.pop[level], up: 9, out: 5, spread: 3, floor: MAT.h + 0.05 });
    },
    /** A column of light where a robot comes back. */
    beam(p) { fire(beam, p); fire(pillar, { x: p.x, y: p.y + 2, z: p.z }); },
    /** Fog rolls out over start corner c (0 his, 1 the other's) as its robot drops in. */
    fog(c, level) {
      const [x, , z] = RING.corners[c].pos;
      fireSome(fogs[c], { x: x * 1.1, y: TOP + 0.4, z: z * 1.1 }, ENTRANCE_FX.fog[level]);
    },
    /** The two spark fountains by start corner c's post shoot up (on a beat of its jingle). */
    fountains(c, level) {
      const [x, , z] = RING.corners[c].pos, sx = Math.sign(x), sz = Math.sign(z);
      fireSome(jets[nextJets], { x: sx * FOUNTAIN.out, y: MAT.h, z: sz * FOUNTAIN.along }, ENTRANCE_FX.sparks[level]);
      fireSome(jets[nextJets + 1], { x: sx * FOUNTAIN.along, y: MAT.h, z: sz * FOUNTAIN.out }, ENTRANCE_FX.sparks[level]);
      nextJets = (nextJets + 2) % jets.length;
    },
    /** A short stream of gold oil drops falling from point p (the can's spout). */
    drip(p) { fire(drips[nextDrip], p); nextDrip = (nextDrip + 1) % drips.length; },
    /** A little puff of steam rising from point p (a robot's head: Kátur's burp). */
    steam(p) { fire(steam, p); },
    /** Move every burst's clock on. */
    update(dt) { for (const b of all) b.update(dt); },
  };
}


/**
 * The winner's podium (D-149): a round step in the middle of the ring – a sapphire drum with a glowing cyan band, a gold
 * rim and a gold top – hidden inside the platform until a robot wins its first belt, then it rises out of the canvas.
 * Returns the group (baked: a few draws).
 */
function podium() {
  const g = new Group(), { h, r } = PODIUM;
  g.add(at(roundCylinder(r, 0.6, gem('sapphire'), 0.08, 40), 0, 0.3, 0));
  g.add(at(cylinder(r + 0.03, 0.1, glow(CYAN, 3), 40), 0, 0.32, 0));
  g.add(at(torus(r - 0.05, 0.09, metal('gold'), 40), 0, 0.6, 0));
  g.add(at(roundCylinder(r * 0.76, h - 0.6, metal('gold'), 0.08, 40), 0, 0.6 + (h - 0.6) / 2, 0));
  g.add(at(torus(r * 0.6, 0.05, glow(GOLD, 3), 40), 0, h + 0.01, 0));
  const baked = merged(g, false);                     // (no shadow: it stands in the spotlight, and the old iPad draws less)
  baked.visible = false;
  return baked;
}

/**
 * The entrance's stage (D-148, FIGHTS.md §10 "Tone"): the hall's lights go down and a followspot from the rig picks out
 * one corner – a real light (no shadow of its own: cheap on an old iPad), a see-through cone that glows (whiter at the
 * lamp, the corner's colour lower down) and a pool of light on the canvas with a bright rim. On the better quality
 * tiers two coloured beams also sweep over the fans. And the referee's crane (D-119): a striped hook on a cable from the
 * rig with a red lamp at each end. While a robot that went down is counted it hovers over it and its lamps flash with
 * every number; for a robot left on its back after the bout it comes down and takes it up onto its wheels. Before a
 * round it brings his robot its swig of oil (src/scenes/swig.js): the oil can hangs on its hook and swings in from over
 * the ropes, swaying, and tips to pour where it is asked. Nothing here is physics. Returns { group, light, sweep, can, dim(on),
 * spot(corner), crane(point), referee(point, count), oil(point, pour, yaw), update(dt, rich) }; the dimming itself is
 * done by the ring (update gives the level).
 */
function stage() {
  const group = new Group();
  const k = uniform(0), tint = uniform(new Color(BLUE)), sweepK = uniform(0);
  // the followspot's light: aimed at a target that moves with the pool
  const light = new SpotLight(0xfff1dc, 0, 80, 0.16, 0.5, 2);
  light.castShadow = false;
  const aim = new Object3D();
  light.target = aim;
  const coneShape = new CylinderGeometry(0.35, SPOT.r, 1, 32, 1, true).translate(0, -0.5, 0);   // (its top at 0: scaled to its length)
  const coneMat = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide });
  coneMat.colorNode = mix(tint, color(0xfff1dc), uv().y.pow(0.7));
  // (softer towards its sides as seen from the camera, like light in a haze: brightest through its middle)
  const through = abs(dot(normalView, positionViewDirection)).pow(1.5);
  coneMat.opacityNode = uv().y.pow(1.2).mul(0.36).add(0.06).mul(through).mul(k);
  const cone = new Mesh(coneShape, coneMat);
  const poolMat = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending });
  const r = length(uv().sub(0.5)).mul(2);
  poolMat.colorNode = mix(color(0xfff6e6), tint, smoothstep(0.4, 0.95, r));
  poolMat.opacityNode = smoothstep(1, 0.6, r).mul(0.2).add(ink(r.sub(0.93), 0.035).mul(0.9)).mul(k);
  const pool = flatRing(0, SPOT.r * 1.15, poolMat, 64);
  pool.castShadow = pool.receiveShadow = false;
  // the fans' sweeping beams (blue and red, from high in the hall's corners)
  const sweepShape = new CylinderGeometry(0.5, 4.5, 1, 24, 1, true).translate(0, -0.5, 0);
  const sweeps = [BLUE, RED].map(c => {
    const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide });
    m.colorNode = color(c).mul(1.4);
    m.opacityNode = uv().y.pow(1.2).mul(0.3).mul(abs(dot(normalView, positionViewDirection))).mul(sweepK);
    return new Mesh(sweepShape, m);
  });
  const sweep = new Group().add(...sweeps);
  // the referee's crane: a cable down from the rig and a striped block with a hook under it
  const crane = new Group(), steel = metal('chrome'), flash = uniform(0);
  const lamp = new MeshStandardNodeMaterial({ color: 0x000000, roughness: 0.3 });
  lamp.emissiveNode = color(REFEREE.lamp).mul(flash.mul(9).add(0.8));
  const cable = cylinder(0.07, 1, metal('gunmetal'), 8);
  cable.geometry = cable.geometry.clone().translate(0, 0.5, 0);
  const hook = new Group().add(
    at(roundBox(1.3, 0.6, 0.7, gem('citrine'), 0.12, 2), 0, 0.75, 0),
    at(roundBox(1.32, 0.16, 0.72, gem('onyx'), 0.05, 1), 0, 0.75, 0),
    at(torus(0.38, 0.1, steel, 24, Math.PI * 1.5), 0, 0.05, 0, Math.PI / 2, 0, 0),
    at(ball(0.26, lamp, 16), -0.78, 0.75, 0), at(ball(0.26, lamp, 16), 0.78, 0.75, 0),
  );
  // the oil can, hung on the bottom of the hook's ring (tipped about there to pour); only there while it brings a swig
  const can = new Group().add(oilCan());
  can.position.set(0, -0.33, 0);
  can.visible = false;
  hook.add(can);
  crane.add(cable, hook);
  for (const m of [cone, ...sweeps]) m.castShadow = m.receiveShadow = false;
  group.add(cone, pool, sweep, crane, aim);
  group.visible = false;
  crane.visible = false;

  const foot = new Vector3(), top = new Vector3(), want = new Vector3(), down = new Vector3(0, -1, 0), dir = new Vector3();
  const at3 = new Vector3();                         // where the crane's hook is (the robot's top), or where it rises from
  // the oil can: where its spout's tip should be, the tip as the can hangs now (from the hook), and the way out over the ropes
  const pourAt = new Vector3(), tip = new Vector3(), out = new Vector3(), UP = new Vector3(0, 1, 0);
  // … and how far it has come in (0 up in the rig … 1 there), whether it is wanted, how far it is tipped (0 … 1), which way
  // its spout faces (radians about up) and the seconds since it got there (it settles, swaying)
  const oil = { k: 0, on: 0, pour: 0, yaw: 0, since: 0 };
  const now = { dim: 0, k: 0, wantDim: 0, corner: -1, hook: 0, lift: 0, time: 0, count: 0 };
  /** Where spot c falls on the canvas (into out): a start corner (0, 1), or the podium's top in the middle (2). */
  const spotAt = (c, out) => (c === 2 ? out.set(0, TOP + PODIUM.h, 0) : out.set(RING.corners[c].pos[0], TOP, RING.corners[c].pos[2]));
  /** The followspot's lamp for corner point p (x, z): on the rig, nearly over it (a little further back). */
  const lampOver = (p, out) => out.set(p.x * 0.9, RIG.y - 1.4, p.z * 0.5 - 2);
  /** Point mesh m (hanging down from `from`) at `to`, stretched to reach it. */
  function hang(m, from, to) {
    dir.subVectors(to, from);
    m.position.copy(from);
    m.scale.set(1, dir.length(), 1);
    m.quaternion.setFromUnitVectors(down, dir.normalize());
  }

  return {
    group, light, sweep, can,
    get level() { return now.dim; },
    /** The hall's lights down (on) or back up. */
    dim(on) { now.wantDim = on ? 1 : 0; },
    /** The followspot on start corner c (0 his, 1 the other's: its pool slides over), on the podium in the middle (2), or off (−1). */
    spot(c) {
      if (c >= 0 && now.corner < 0) spotAt(c, foot);   // (it fades in where it is wanted)
      now.corner = c;
      if (c >= 0) tint.value.set([BLUE, RED, GOLD][c]);
    },
    /** The crane's hook at point p (a robot's top, while the crane holds it), or null: it rises back up into the rig. */
    crane(p) {
      if (p) { at3.copy(p); now.hook = 1; } else now.hook = 0;
    },
    /**
     * The referee counts a robot that went down, its top at point p: the crane hovers over it and its lamps flash at every
     * new number of `count` (1 …).
     * @param {Vector3} p
     * @param {number} count
     */
    referee(p, count) {
      at3.copy(p);
      at3.y += REFEREE.hover;
      now.hook = 1;
      if (count !== now.count) flash.value = 1;
      now.count = count;
    },
    /**
     * The oil can (a swig, src/scenes/swig.js): its spout's tip at point p (over a robot's head), tipped by `pour` (0
     * upright … 1 pouring), its spout facing `yaw` (radians about up from +X); or p null: it swings back up into the rig.
     * @param {Vector3 | null} p
     * @param {number} [pour]
     * @param {number} [yaw]
     */
    oil(p, pour = 0, yaw = 0) {
      oil.on = p ? 1 : 0;
      if (!p) return;
      pourAt.copy(p);
      oil.pour = pour;
      oil.yaw = yaw;
    },
    /** Every frame: the lights fade, the pool slides after its corner, the beams sweep, the hook and the oil can come and go. */
    update(dt, rich) {
      now.time += dt;
      now.dim += Math.sign(now.wantDim - now.dim) * Math.min(Math.abs(now.wantDim - now.dim), dt * 2.2);
      const wantK = now.corner >= 0 ? 1 : 0;
      now.k += Math.sign(wantK - now.k) * Math.min(Math.abs(wantK - now.k), dt * 3);
      k.value = now.k;
      sweepK.value = rich ? now.dim : 0;
      sweep.visible = rich && now.dim > 0;
      if (now.corner >= 0) foot.lerp(spotAt(now.corner, want), Math.min(1, dt * 5));
      lampOver(foot, top);
      hang(cone, top, foot);
      pool.position.set(foot.x, foot.y + 0.03, foot.z);
      light.position.copy(top);
      aim.position.copy(foot);
      light.intensity = SPOT.light * now.k;
      for (let i = 0; i < 2; i++) {                  // the sweeps swing slowly over the stands on each side
        const a = now.time * 0.7 + i * Math.PI, s = i ? 1 : -1;
        hang(sweeps[i], want.set(s * (ROOM.half - 4), ROOM.height - 3, -s * (ROOM.half - 4)), dir.set(Math.sin(a) * 24, 2, Math.cos(a * 0.8) * 24));
      }
      flash.value = Math.max(0, flash.value - dt * 2.5);
      if (!now.hook) now.count = 0;
      // the crane: down quickly onto the robot's top, then (let go) back up into the rig
      now.lift += Math.sign(now.hook - now.lift) * Math.min(Math.abs(now.hook - now.lift), dt * (now.hook ? 6 : 1.5));
      // the oil can: in from high over the ropes, swaying, then tipping to pour – the hook placed so the spout's tip is
      // where it is wanted; let go, it swings back up and out
      oil.k += Math.sign(oil.on - oil.k) * Math.min(Math.abs(oil.on - oil.k), dt / (oil.on ? OIL.come : OIL.go));
      oil.since = oil.k < 1 ? 0 : oil.since + dt;
      can.visible = oil.k > 0.001;
      crane.visible = now.lift > 0.001 || can.visible;
      if (can.visible) {
        const k = smooth(oil.k);
        can.rotation.z = -OIL.tip * oil.pour - OIL.sway * ((1 - k) * Math.sin(now.time * 7) + 0.3 * Math.exp(-3 * oil.since) * Math.sin(oil.since * 8) * k);
        hook.rotation.y = oil.yaw;
        tip.set(...SPOUT).applyEuler(can.rotation).add(can.position).applyAxisAngle(UP, oil.yaw);
        out.set(pourAt.x, 0, pourAt.z).normalize().multiplyScalar(OIL.reach * (1 - k));
        hook.position.copy(pourAt).sub(tip).add(out);
        hook.position.y += (1 - k) * (RIG.y - 2 - hook.position.y);
      } else if (crane.visible) {
        hook.rotation.y = 0;
        hook.position.set(at3.x, at3.y + (1 - now.lift) * (RIG.y - 2 - at3.y), at3.z);
      }
      if (crane.visible) {
        const y = hook.position.y;
        cable.position.set(hook.position.x, y + 1.05, hook.position.z);
        cable.scale.set(1, Math.max(0.01, RIG.y - 1 - (y + 1.05)), 1);
      }
      group.visible = now.k > 0.001 || sweep.visible || crane.visible;
      cone.visible = pool.visible = now.k > 0.001;
    },
  };
}
/**
 * Build the ring (in turn, see gfx/line.js). Needs the started renderer (to capture the arena into the environment
 * map). Returns { scene, sun, view, statics, corners, update, fx, hidden, relight }: statics and corners are RING's
 * (src/arena/ring.js); fx = { hit(point, hard), confetti(point), pop(point), beam(point), fog(corner), fountains(corner), drip(point), steam(point),
 * dizzy(i, point), rope(side), cheer(level, signs) } – rope(side) flashes one side's ropes (0 −z, 1 +z, 2 −x, 3 +x),
 * cheer(level, signs) makes the fans bob (0 calm … 1 jumping) and, on a big moment, raise their signs; stage = the
 * entrance's lights, the referee's crane (with the oil can) and level(n): how much of the show the quality tier has room for (0 low,
 * 1 middle, 2 high); hidden = things that show later (made ready ahead: main.js); relight(renderer) captures the arena
 * again.
 */
export async function createRing(renderer) {
  const scene = new Scene();
  scene.background = new Color(0x07090d);
  const floor = new Mesh(new PlaneGeometry(2 * ROOM.half, 2 * ROOM.half), floorMaterial());
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  const rope = ropes(), crowd = createCrowd(TIERS);
  scene.add(floor, merged(hall(), false), merged(stands(), false), merged(rig(), false), merged(platform()), merged(mats()), merged(posts()), merged(nozzles()), rope.group, crowd.group);
  const lit = uniform(1), light = beams(lit), show = stage();

  const sun = new DirectionalLight(0xfff3e6, 5.5);
  sun.position.copy(SUN_DIR).multiplyScalar(-70);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 3;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  sun.shadow.autoUpdate = false;                   // drawn again only when main.js says so (src/core/pace.js)
  Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 20, far: 120 });
  const sky = new HemisphereLight(0xbcd6ff, 0x1a1d24, 0.45);
  scene.add(sun, sun.target, sky);

  const arena = { far: 200, position: new Vector3(0, 9, 0), room: [...scene.children] };
  /** Capture the arena's reflections (its environment map) with `renderer`: when it is built, and again after the graphics were lost. In turn. */
  async function relight(renderer) {
    scene.environment?.dispose();
    scene.environment = await captureRoom(renderer, scene, arena);
  }
  await relight(renderer);
  scene.environmentIntensity = 0.9;
  scene.add(light, show.group, show.light);          // (after the capture: the beams and the stage are no light to reflect)
  const full = { sun: sun.intensity, sky: sky.intensity, room: scene.environmentIntensity };

  const fx = effects(), dizzy = createDizzy(2), step = podium();
  scene.add(fx.group, dizzy.mesh, step);
  const flashes = [0, 0, 0, 0];
  let cheer = 0, signs = 0, level = 2;            // how much the fans cheer (fading), seconds their signs stay up; the show's level
  const target = new Vector3(0, TOP + 1.5, 0);
  return {
    ...RING, scene, sun, relight, hidden: [fx.group, show.group, show.can, dizzy.mesh, step],
    fx: {
      hit: fx.hit, beam: fx.beam, drip: fx.drip, steam: fx.steam, dizzy: dizzy.set,
      /** Confetti rains over the ring from the corner posts towards the winner at p (as much as the show's level has room for). */
      confetti(p) { fx.confetti(p, level); },
      /** A little pop of confetti where a robot went out through the ropes. */
      pop(p) { fx.pop(p, level); },
      /** Fog rolls out over start corner c as its robot drops in (as much as the show's level has room for). */
      fog(c) { fx.fog(c, level); },
      /** Start corner c's spark fountains shoot up. */
      fountains(c) { fx.fountains(c, level); },
      /** One side's ropes flash (a robot went through them). */
      rope(side) { flashes[side] = 1; },
      /** The fans cheer this much (0 calm … 1 jumping; it fades by itself); with `up` (a big moment) they raise their signs. */
      cheer(amount, up = false) {
        cheer = Math.max(cheer, amount);
        if (up) signs = SIGNS_UP;
      },
    },
    /** The entrance's lights, the referee's crane and its oil can (see stage) and the podium: dim(on), spot(corner), crane(point), referee(point, count), oil(point, pour, yaw), podium(k). */
    stage: {
      dim: show.dim, spot: show.spot, crane: show.crane, referee: show.referee, oil: show.oil,
      /** The winner's podium: k = how far it has risen out of the canvas (0 hidden inside the platform … 1 up). @param {number} k */
      podium(k) {
        step.visible = k > 0;
        step.position.y = TOP - PODIUM.h * (1 - k);
      },
      /** How much of the show the quality tier has room for: 0 (low tiers), 1 (middle), 2 (high). @param {number} n */
      level(n) {
        if (n !== level) crowd.level(n);
        level = n;
      },
    },
    // the camera goes all the way round the ring, above the ropes; on a phone it may back away further
    view: {
      target, eye: new Vector3(0, TOP + 19, 29), arc: Infinity, lowest: 1.2, far: 42,
      bounds: { min: new Vector3(-ROOM.half + 2, 0, -ROOM.half + 2), max: new Vector3(ROOM.half - 2, ROOM.height - 2, ROOM.half - 2) },
      phone: { far: 50, bounds: { min: new Vector3(-ROOM.half + 2, 0, -ROOM.half + 2), max: new Vector3(ROOM.half - 2, ROOM.height - 2, ROOM.half - 2) } },
    },
    /** Every frame (dt = seconds since the last one; calm = reduced motion): the effects, the stage and the hall's lights, the ropes' flashes fading, the fans. */
    update(_, dt, calm) {
      fx.update(dt);
      dizzy.update(dt);
      show.update(dt, level > 0);
      const d = show.level;
      sun.intensity = full.sun * (1 - DIM.sun * d);
      sky.intensity = full.sky * (1 - DIM.sky * d);
      scene.environmentIntensity = full.room * (1 - DIM.room * d);
      lit.value = 1 - d;
      for (let i = 0; i < 4; i++) {
        flashes[i] = Math.max(0, flashes[i] - dt * 1.5);
        rope.flash[i].value = flashes[i];
      }
      cheer = Math.max(0, cheer - dt * 0.25);
      crowd.cheer.value = calm ? 0 : cheer;
      signs = Math.max(0, signs - dt);
      const up = signs > 0 && !calm ? 1 : 0;        // (the signs shoot up quickly and come down slowly)
      crowd.raise.value += Math.sign(up - crowd.raise.value) * Math.min(Math.abs(up - crowd.raise.value), dt * (up ? 5 : 1.5));
    },
  };
}
