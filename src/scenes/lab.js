// @ts-check
/* ---------------------------------------------------------------
   Tæknistofan – the lab (D-106): where he programs his robot.
   A dark navy room with cyan light and gold accents. In its middle a
   glossy floor with a grid of 9 × 9 glowing squares (reitir, 2 units
   each, the same squares as the test hall's), a low glowing rim round
   it (a strip of plain floor wide of the grid behind the start square,
   so a big robot can turn there), and the start square: a gold frame with an arrow, in the middle
   of the second row from the camera, so the robot starts looking away
   from him – his left is the robot's left.
   Round it: hologram desks with screens on both sides, a big screen
   on the back wall with a row of floating code blocks in front of it,
   a ring of light over the grid and pillars with light strips. Light
   from above (the only shadow) and the room's own glows, captured once
   so the robot's paint and metal reflect them.
   What the lab shows while he plays (the lab session moves them,
   src/scenes/labrun.js):
     trail      where the robot drives now – a gold ribbon of light
     before     the last run's trail, faint cyan, to compare with
     flag       his guess: a gold flag that drops onto a square
     miss       a dashed line from his flag to where the robot stopped
     ink        what a pen arm draws on the grid (src/gfx/ink.js): it
                stays until the robot goes back to the start square
     sparks     a burst of gold sparks when the robot stops on his flag
     star       a lesson's goal: a gold star spinning over a square, a
                ring of light under it
     crates     a lesson's crates (the hall's crates, drawn the same)
     numbers    a lesson's number strip: big gold numbers 0, 1, 2 … on
                the squares beside the robot's way ahead (LAYOUT.strip)
   While he chooses a square for the flag, every square breathes and
   the one under his finger lights gold (choosing, hover).
   LAYOUT is the part without pictures (tests and physics use it).
   Units: 1 = 10 cm, the floor is y = 0, the grid's middle square has
   its middle at the origin (square lines at odd numbers).
   --------------------------------------------------------------- */
import { Scene, Group, Mesh, PlaneGeometry, DirectionalLight, HemisphereLight, Vector3, Vector2, Color, Plane, Raycaster, MeshStandardNodeMaterial, MeshBasicNodeMaterial, AdditiveBlending, Shape, ExtrudeGeometry, CanvasTexture, SRGBColorSpace, Matrix4 } from 'three/webgpu';
import { positionWorld, float, vec2, vec3, abs, max, mix, step, smoothstep, fract, floor, color, sin, uniform, mx_fractal_noise_float } from 'three/tsl';
import { roundBox, ball, ring, flatRing, cylinder, merged, at } from '../gfx/shapes.js';
import { ink, toLine } from '../gfx/lines.js';
import { metal, glow } from '../gfx/paint.js';
import { screens, holo, beacon, clock, advance, CYAN, AMBER } from '../gfx/holo.js';
import { createTrail } from '../gfx/trail.js';
import { createInk } from '../gfx/ink.js';
import { createBurst } from '../gfx/burst.js';
import { captureRoom } from '../gfx/line.js';
import { sheet } from './bay-props.js';
import { createToyLooks } from './hall-toys.js';
import { labCrates, MOST_CRATES } from '../learn/stage.js';
import { SQUARE } from '../logic/run.js';

const GRID = 4;                                     // squares from the middle square to the edge: a 9 × 9 grid
const EDGE = (GRID + 0.5) * SQUARE;                 // the grid's edge (units from the middle)
const RIM = { h: 0.7, t: 0.6 };                     // the low glowing rim round the grid: height, thickness
const BACK = SQUARE;                                // the rim stands this far behind the grid's back edge: room for any robot to turn on the start square (B-068)
const RIM_Z = { front: -EDGE, back: EDGE + BACK };  // the rim's front and back walls: where the floor ends along the room (the sides stand at ±EDGE)
const ROOM = { half: 30, height: 30 };              // the lab room round it (room for the camera to stand back)
const GOLD = 0xffc247, VIOLET = 0xa06bff, PINK = 0xff5fc8;
const SUN_DIR = new Vector3(-14, -40, -18).normalize();   // the main light: from high up, a little from the front left
const FLAG = { pole: 4.8, drop: 0.35 };             // the guess flag: its pole (taller than a robot: it shows behind one), how long (s) it takes to drop in
const STAR = { r: 0.95, hover: 3.6, spin: 1.2 };     // a lesson's gold star: its size, how high it floats (over a robot), turns a second
const NUMBERS = 8;                                  // the number strip's numbers: 0 … 7 (to the grid's far edge)

/** A static box for the physics world: { type: 'box', size: [w, h, d], pos: [x, y, z] }. */
const box = (size, pos) => ({ type: 'box', size, pos });

/** The lab's layout for the game, also usable without drawing anything (tests, physics). */
export const LAYOUT = {
  grid: GRID, edge: EDGE,
  // the floor, and the rim round the grid: a robot driving off the grid stops at it (behind the start square a strip of
  // plain floor lies between the grid and the rim)
  statics: [
    box([2 * ROOM.half, 1, 2 * ROOM.half], [0, -0.5, 0]),
    box([2 * EDGE + 2 * RIM.t, RIM.h, RIM.t], [0, RIM.h / 2, RIM_Z.front - RIM.t / 2]),
    box([2 * EDGE + 2 * RIM.t, RIM.h, RIM.t], [0, RIM.h / 2, RIM_Z.back + RIM.t / 2]),
    ...[-1, 1].map(s => box([RIM.t, RIM.h, RIM_Z.back - RIM_Z.front], [s * (EDGE + RIM.t / 2), RIM.h / 2, (RIM_Z.back + RIM_Z.front) / 2])),
  ],
  // the start square: the middle of the second row from the camera (a row behind it for a long robot), looking away from
  // the camera (−Z), so his left is the robot's left; it stands on it with the middle of its wheels (standOn, src/sim/robot.js)
  spawn: { pos: [0, 0.05, (GRID - 1) * SQUARE], yaw: Math.PI, area: EDGE - 1 },
  // a lesson's number strip (Talnalínan): the squares straight ahead of the start square are numbered 0 (the start
  // square's row), 1, 2 … – drawn on the column beside them (`beside`), so the robot never covers a number
  strip: { c: 0, zero: GRID - 1, beside: -1 },
};

/** True when square (c, r) is on the grid. */
export const onGrid = ({ c, r }) => Math.abs(c) <= GRID && Math.abs(r) <= GRID;

/** The number strip's number on square (c, r) – the squares straight ahead of the start square – or −1 off it. */
export const numberAt = ({ c, r }) => (c === LAYOUT.strip.c && r <= LAYOUT.strip.zero && onGrid({ c, r }) ? LAYOUT.strip.zero - r : -1);

/**
 * The floor: dark navy resin, glossy on the grid (the robot is mirrored in it). The grid's squares are drawn with
 * glowing cyan lines, each square a little brighter towards its edges; a bright border all round; the start square a
 * gold frame with an arrow pointing the robot's way. While he chooses a square (choosing: 0–1) every square breathes in
 * a wave, and the one under his finger (hover: column, row) lights gold. Outside the grid a darker floor with a faint
 * wide grid. All drawn by the shader from the world position: no textures, sharp at any distance.
 */
function floorMaterial(choosing, hover) {
  const p = positionWorld.xz;
  const inside = step(abs(p.x), EDGE).mul(step(abs(p.y), EDGE));
  const mottle = mx_fractal_noise_float(vec3(p.mul(0.08), 0), 3).mul(0.5).add(0.5);
  const d = toLine(p, SQUARE, SQUARE / 2);                                    // to the square lines (at odd numbers)
  const lines = max(ink(d.x, 0.035), ink(d.y, 0.035)).mul(inside);
  const crosses = ink(d.x, 0.09).mul(ink(d.y, 0.3)).max(ink(d.y, 0.09).mul(ink(d.x, 0.3))).mul(inside);   // a bright plus at every corner
  const border = ink(max(abs(p.x), abs(p.y)).sub(EDGE), 0.08);
  const local = fract(p.div(SQUARE).add(0.5)).sub(0.5).mul(2);                // where in its square (−1 … 1)
  const square = floor(p.div(SQUARE).add(0.5));                               // which square: column, row
  const edgeOfSquare = max(abs(local.x), abs(local.y));
  const tile = smoothstep(0.5, 1, edgeOfSquare).mul(inside);

  // the start square: a gold frame and an arrow head pointing the robot's way (−Z)
  const [sx, , sz] = LAYOUT.spawn.pos, s = p.sub(vec2(sx, sz));
  const frame = ink(max(abs(s.x), abs(s.y)).sub(0.8), 0.05);
  const arrow = ink(abs(s.y.add(0.3).sub(abs(s.x).mul(0.9))), 0.07).mul(step(abs(s.x), 0.5));

  // choosing a square: a wave of light over the squares, the one under the finger gold
  const wave = sin(clock.mul(4).sub(square.x.add(square.y).mul(0.8))).mul(0.5).add(0.5);
  const under = step(max(abs(square.x.sub(hover.x)), abs(square.y.sub(hover.y))), 0.5).mul(inside).mul(choosing);
  const breathe = choosing.mul(wave.mul(0.5).add(0.25)).mul(tile).mul(inside);

  const wide = max(ink(toLine(p.x, 6), 0.03), ink(toLine(p.y, 6), 0.03)).mul(0.5);
  const outside = mix(color(0x05080e), color(0x08101b), mottle).add(color(0x0d2a44).mul(wide));
  const grid = mix(color(0x0a1626), color(0x0e1e33), mottle);
  const m = new MeshStandardNodeMaterial();
  m.colorNode = mix(outside, grid, inside);
  m.roughnessNode = mix(float(0.42), mottle.mul(0.08).add(0.12), inside);
  m.metalnessNode = float(0.35);
  m.emissiveNode = /** @type {any} */ (color(CYAN)).mul(lines.mul(0.38).add(crosses.mul(0.85)).add(tile.mul(0.07)).add(border.mul(1.8)).add(breathe))
    .add(/** @type {any} */ (color(GOLD)).mul(frame.mul(1.6).add(arrow.mul(1.3)).add(under.mul(smoothstep(0.55, 0.95, edgeOfSquare).mul(2.4).add(0.35)))));
  return m;
}

/**
 * The walls: deep navy panels with dark seams and a faint grid, a gold band at hand height and a thin cyan line
 * above it; darker at the top.
 */
function wallMaterial() {
  const y = positionWorld.y, along = positionWorld.x.add(positionWorld.z);
  const seams = max(ink(toLine(along, 6, 0), 0.04), ink(toLine(y, 4.5, 2), 0.04));
  const fine = max(ink(toLine(along, 1.5, 0), 0.01), ink(toLine(y, 1.5, 0), 0.01)).mul(0.25);
  const panelId = mx_fractal_noise_float(vec3(along.div(6).floor(), y.sub(2).div(4.5).floor(), 0.5), 1).mul(0.5).add(0.5);
  const gold = step(1.7, y).mul(step(y, 2.0));
  const line = ink(y.sub(2.4), 0.04);
  const m = new MeshStandardNodeMaterial();
  m.colorNode = mix(mix(color(0x0b1830), color(0x0f2040), panelId).mul(float(1).sub(seams.mul(0.6))), color(0x8a6516), gold).mul(mix(float(1), float(0.5), smoothstep(10, 17, y)));
  m.roughnessNode = mix(float(0.5), float(0.25), gold);
  m.metalnessNode = mix(float(0.25), float(0.9), gold);
  m.emissiveNode = color(CYAN).mul(line.mul(1.6).add(fine.mul(0.15)));
  return m;
}

/** The low rim round the grid and the strip behind it: gunmetal blocks with a cyan light strip along their top, gold posts with lamps at the corners. */
function rim() {
  const g = new Group(), L = 2 * EDGE + 2 * RIM.t, mid = EDGE + RIM.t / 2, long = RIM_Z.back - RIM_Z.front, middle = (RIM_Z.back + RIM_Z.front) / 2;
  for (const z of [RIM_Z.front - RIM.t / 2, RIM_Z.back + RIM.t / 2]) {
    g.add(at(roundBox(L, RIM.h, RIM.t, metal('gunmetal'), 0.15, 2), 0, RIM.h / 2, z));
    g.add(at(roundBox(L - 1.4, 0.1, 0.16, glow(CYAN, 3), 0.04, 1), 0, RIM.h + 0.02, z));
  }
  for (const s of [-1, 1]) {
    g.add(at(roundBox(RIM.t, RIM.h, long, metal('gunmetal'), 0.15, 2), s * mid, RIM.h / 2, middle));
    g.add(at(roundBox(0.16, 0.1, long - 1.4, glow(CYAN, 3), 0.04, 1), s * mid, RIM.h + 0.02, middle));
    for (const z of [RIM_Z.front - RIM.t / 2, RIM_Z.back + RIM.t / 2]) {
      g.add(at(roundBox(1.2, 1.3, 1.2, metal('gold'), 0.2, 2), s * mid, 0.65, z));
      g.add(at(ball(0.3, beacon(AMBER), 16), s * mid, 1.5, z));
    }
  }
  return g;
}

/**
 * A hologram desk beside the grid at x (on the left: −, on the right: +), turned to face it: a dark steel desk with a
 * gold edge, two tilted screens on it and a floating hologram over it.
 */
function desk(x) {
  const g = new Group(), face = -Math.sign(x);
  g.add(at(roundBox(3.4, 1.8, 9, metal('gunmetal'), 0.3), 0, 0.9, 0));
  g.add(at(roundBox(3.5, 0.12, 9.1, metal('gold'), 0.05, 1), 0, 1.82, 0));
  g.add(at(roundBox(0.12, 0.6, 8, glow(CYAN, 2), 0.05, 1), face * 1.72, 1.1, 0));
  for (const [z, n] of [[-2.3, 1], [2.3, 3]]) {
    const screen = at(sheet(3.6, n, screens()), face * 0.4, 3.2, z);
    screen.rotation.set(0, face * Math.PI / 2, 0);
    screen.rotateX(-0.35);
    g.add(screen, at(roundBox(0.3, 1.6, 0.3, metal('steel'), 0.1, 1), face * -0.2, 2.5, z));
  }
  const ghost = at(sheet(4.2, 2, holo()), face * 0.2, 6.2, 0);
  ghost.rotation.set(0, face * Math.PI / 2, 0);
  g.add(ghost, at(cylinder(0.5, 0.3, glow(CYAN, 2.5), 24), face * 0.2, 1.95, 0));
  g.position.x = x;
  return g;
}

/** A tall pillar in a corner of the room: gunmetal with two cyan light strips and a gold foot. */
function pillar(x, z) {
  const g = new Group();
  g.add(at(roundBox(1.8, ROOM.height, 1.8, metal('gunmetal'), 0.25, 2), 0, ROOM.height / 2, 0));
  g.add(at(roundBox(2.2, 0.8, 2.2, metal('gold'), 0.2, 2), 0, 0.4, 0));
  for (const s of [-1, 1]) g.add(at(roundBox(0.14, ROOM.height - 3, 0.14, glow(CYAN, 2.5), 0.05, 1), s * 0.6, ROOM.height / 2 + 0.5, 0.92));
  g.position.set(x, 0, z);
  g.lookAt(0, 0, 0);
  return g;
}

/**
 * The room: four walls, a dark ceiling with a ring of light over the grid and four light bars, a big screen on the
 * back wall (behind the grid, seen past the robot) and a pillar in every corner. None of it casts shadows.
 */
function room() {
  const g = new Group(), R = ROOM.half, H = ROOM.height, wall = wallMaterial();
  for (const s of [-1, 1]) {
    g.add(at(roundBox(2 * R + 2, H, 1, wall, 0.1, 1), 0, H / 2, s * (R + 0.5)));
    g.add(at(roundBox(1, H, 2 * R + 2, wall, 0.1, 1), s * (R + 0.5), H / 2, 0));
    g.add(at(roundBox(2 * R, 0.3, 0.3, glow(CYAN, 2.5), 0.1, 1), 0, H - 1.2, s * (R - 0.2)));
    g.add(at(roundBox(0.3, 0.3, 2 * R, glow(CYAN, 2.5), 0.1, 1), s * (R - 0.2), H - 1.2, 0));
  }
  g.add(at(roundBox(2 * R + 2, 1, 2 * R + 2, metal('gunmetal'), 0.1, 1), 0, H + 0.5, 0));
  g.add(at(ring(9, 0.22, glow(0xeaf6ff, 3.5), 128), 0, H - 0.5, 0), at(ring(10, 0.1, glow(GOLD, 2.5), 128), 0, H - 0.5, 0));
  for (const [x, z] of [[-15, 0], [15, 0], [0, -15], [0, 15]]) {
    g.add(at(roundBox(x ? 1.2 : 12, 0.3, z ? 1.2 : 12, glow(0xeaf6ff, 3), 0.1, 1), x, H - 0.4, z));
  }
  // the back wall: a big screen in a bezel, a gold frame and two smaller screens beside it
  const back = -R + 0.05;
  g.add(at(roundBox(17.6, 10.4, 0.6, metal('gunmetal'), 0.2, 2), 0, 8.4, back + 0.3));
  g.add(at(roundBox(18.2, 0.25, 0.7, metal('gold'), 0.1, 1), 0, 3.15, back + 0.35));
  g.add(at(sheet(16.4, 2, screens()), 0, 8.4, back + 0.62));
  for (const s of [-1, 1]) g.add(at(sheet(5, s < 0 ? 0 : 4, screens()), s * 13.5, 9, back + 0.1));
  for (const x of [-1, 1]) for (const z of [-1, 1]) g.add(pillar(x * (R - 3), z * (R - 3)));
  return merged(g, false);
}

/**
 * A row of big floating code blocks over the back of the grid, as holograms: glowing see-through blocks in the
 * blocks' colours (go, turn, say), each with an arrow of light. They bob gently (update).
 */
function codeRow() {
  const g = new Group(), colours = [CYAN, CYAN, VIOLET, PINK, GOLD];
  colours.forEach((hex, i) => {
    const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending });
    const p = positionWorld.y.mul(3).sub(clock.mul(1.4));
    m.colorNode = color(hex).mul(fract(p).pow(6).mul(0.6).add(0.35));
    const block = at(roundBox(1.9, 1.9, 0.5, m, 0.35, 3), (i - 2) * 2.3, 0, 0);
    block.add(at(roundBox(0.9, 0.18, 0.1, glow(0xffffff, 2), 0.05, 1), 0, 0, 0.3));
    g.add(block);
  });
  g.position.set(0, 6, -EDGE - 6);
  g.traverse(o => { o.castShadow = false; });           // (light, not things: no shadows on the grid)
  return g;
}

/**
 * The guess flag: a gold flag on a steel pole, on a small disc with a ring of light round it (the ring lies on the
 * square he chose). Hidden until he plants it.
 */
function flagProp() {
  const g = new Group();
  g.add(at(cylinder(0.75, 0.12, metal('gunmetal'), 32), 0, 0.06, 0));
  g.add(at(flatRing(0.78, 0.92, glow(GOLD, 4)), 0, 0.03, 0));
  g.add(at(cylinder(0.07, FLAG.pole, metal('chrome'), 12), 0, FLAG.pole / 2, 0));
  g.add(at(ball(0.16, glow(GOLD, 4), 16), 0, FLAG.pole + 0.1, 0));
  g.add(at(roundBox(1.7, 1.05, 0.1, glow(GOLD, 2.2), 0.08, 2), 0.9, FLAG.pole - 0.6, 0));
  for (const o of g.children) o.castShadow = true;
  g.visible = false;
  return g;
}

/**
 * A lesson's goal: a gold star (five points, thick, bevelled) floating over its square, a gold ring of light on the floor
 * under it. Hidden until a lesson puts it on a square; it spins and bobs (update).
 */
function starProp() {
  const g = new Group(), shape = new Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2, r = i % 2 ? STAR.r * 0.45 : STAR.r;
    if (i) shape.lineTo(Math.sin(a) * r, Math.cos(a) * r); else shape.moveTo(0, r);
  }
  const geometry = new ExtrudeGeometry(shape, { depth: 0.22, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 2 }).center();
  const star = new Mesh(geometry, glow(GOLD, 3.2));
  star.position.y = STAR.hover;
  g.add(star, at(flatRing(0.85, 0.98, glow(GOLD, 3)), 0, 0.03, 0), at(cylinder(0.08, STAR.hover - 0.6, glow(GOLD, 1.2), 8), 0, (STAR.hover - 0.6) / 2, 0));
  g.visible = false;
  return { group: g, star };
}

/**
 * A lesson's number strip: the numbers 0 … NUMBERS − 1 drawn big in gold on the squares beside the robot's way ahead
 * (LAYOUT.strip), lying on the floor and read from the camera's side – 0 by the start square. Drawn once into a texture.
 */
function numbersProp() {
  const cell = 128, canvas = document.createElement('canvas'), pen = canvas.getContext('2d');
  canvas.width = cell;
  canvas.height = cell * NUMBERS;
  pen.font = `700 ${cell * 0.72}px Oxanium, system-ui, sans-serif`;
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  pen.lineWidth = 6;
  pen.strokeStyle = 'rgba(3, 8, 14, .9)';
  pen.fillStyle = '#ffffff';
  for (let n = 0; n < NUMBERS; n++) {                // the far end (the highest number) at the texture's top
    const y = (NUMBERS - 1 - n + 0.5) * cell;
    pen.strokeText(String(n), cell / 2, y);
    pen.fillText(String(n), cell / 2, y);
  }
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  const material = new MeshBasicNodeMaterial({ map, transparent: true, depthWrite: false, color: new Color(GOLD).multiplyScalar(2.2) });
  const { c, zero, beside } = LAYOUT.strip;
  const mesh = new Mesh(new PlaneGeometry(SQUARE * 0.9, SQUARE * NUMBERS), material);
  mesh.rotation.x = -Math.PI / 2;                    // flat on the floor, its top towards the far wall
  mesh.position.set((c + beside) * SQUARE, 0.04, (zero - (NUMBERS - 1) / 2) * SQUARE);
  mesh.visible = false;
  return mesh;
}

/**
 * Build the lab (in turn, see gfx/line.js). Needs the started renderer (to capture the room into the environment map).
 * Returns { scene, sun, view, update, statics, spawn, grid, edge, trail, before, miss, ink, flag, sparks, star(square), starred(),
 * numbers(on), crate(i, matrix), flush(), choosing(on), hover(square), squareAt(x, y, camera), relight }:
 * trail/before/miss are trails (src/gfx/trail.js), ink the pens' lines (src/gfx/ink.js); flag.at(square) plants the guess flag on a square (it drops in),
 * flag.hide(); sparks.fire() at the flag; star, starred, numbers and crate show a lesson's things; squareAt(x, y,
 * camera) = the square under screen point (x, y) – { c, r } – or null off the grid; relight(renderer) captures the room
 * again.
 */
export async function createLab(renderer) {
  const scene = new Scene();
  scene.background = new Color(0x03060b);
  const choosing = uniform(0), hover = uniform(new Vector2(99, 99));
  const floorMesh = new Mesh(new PlaneGeometry(2 * ROOM.half, 2 * ROOM.half), floorMaterial(choosing, hover));
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.receiveShadow = true;
  const roomGroup = room(), deskGroup = merged(new Group().add(desk(-EDGE - 4.5), desk(EDGE + 4.5)));
  scene.add(floorMesh, roomGroup, deskGroup, merged(rim()));

  // light: one main light from high up (the only shadow), a cool fill from the room
  const sun = new DirectionalLight(0xf2f6ff, 4.2);
  sun.position.copy(SUN_DIR).multiplyScalar(-60);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 3;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  sun.shadow.autoUpdate = false;                  // drawn again only when main.js says so (src/core/pace.js)
  Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 20, far: 120 });   // the grid and the desks
  scene.add(sun, sun.target, new HemisphereLight(0x9fd8ff, 0x0b1424, 0.7));

  // capture the room (without the robot and what moves) so shiny things reflect its lights
  const alone = { far: 120, position: new Vector3(0, 6, 4), room: [...scene.children] };
  /** Capture the lab's reflections (its environment map) with `renderer`: when it is built, and again after the graphics were lost (main.js). In turn. */
  async function relight(renderer) {
    scene.environment?.dispose();
    scene.environment = await captureRoom(renderer, scene, alone);
  }
  await relight(renderer);
  scene.environmentIntensity = 0.9;

  // what moves: the code blocks, the trails, the flag and its sparks
  const blocks = codeRow();
  const trail = createTrail(GOLD, 0.55), before = createTrail(CYAN, 0.4), miss = createTrail(0xffffff, 0.22, true);
  before.strength.value = 0.35;
  const ink = createInk();
  const flag = flagProp(), sparks = createBurst({
    at: new Vector3(0, 1, 0), count: 140, life: 2, stagger: 0.3, speed: 16, spread: 0.55, drag: 0.6, gravity: 14, size: [1.1, 0.3], colours: [GOLD, 0xffffff], glow: true,
  });
  scene.add(blocks, trail.mesh, before.mesh, miss.mesh, ink.mesh, flag, sparks.sprite);
  let drop = 1;                                     // how far the flag has dropped in (0 → 1)

  // a lesson's things: its gold star, its crates (all hidden until a lesson sets them out: a crate drawn at no size), its numbers
  const star = starProp(), crateLooks = createToyLooks(labCrates(Array(MOST_CRATES).fill([0, 0]))), numbers = numbersProp(), none = new Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < MOST_CRATES; i++) crateLooks.put(i, none);
  crateLooks.flush();
  scene.add(star.group, crateLooks.group, numbers);

  const ray = new Raycaster(), plane = new Plane(new Vector3(0, 1, 0), 0), hit = new Vector3(), ndc = new Vector2();
  const target = new Vector3(0, 2, 0.5);                // (well inside the room: the camera is kept inside it, looking at this)
  return {
    ...LAYOUT, scene, sun, relight, trail, before, miss, ink, sparks,
    /** The things shown later (made ready with the lab's picture pipeline: src/main.js). */
    hidden: [flag, sparks.sprite, trail.mesh, before.mesh, miss.mesh, ink.mesh, star.group, crateLooks.group, numbers],
    flag: {
      /** Plant the flag on square { c, r }: it drops in from above. */
      at({ c, r }) {
        flag.position.set(c * SQUARE, 0, r * SQUARE);
        flag.visible = true;
        drop = 0;
        sparks.sprite.position.copy(flag.position);
      },
      /** Take the flag away. */
      hide() { flag.visible = false; },
      /** True while the flag stands on the grid. */
      get shown() { return flag.visible; },
      /** The square the flag stands on. */
      get square() { return { c: Math.round(flag.position.x / SQUARE), r: Math.round(flag.position.z / SQUARE) }; },
    },
    /** A lesson's gold star on square { c, r } (null: none), with the sparks ready over it. */
    star(square) {
      star.group.visible = !!square;
      if (square) star.group.position.set(square.c * SQUARE, 0, square.r * SQUARE);
    },
    /** Fire the sparks at the gold star (the robot stopped on it). */
    starred() {
      sparks.sprite.position.copy(star.group.position);
      sparks.fire();
    },
    /** Show a lesson's number strip (on) or not. */
    numbers(on) { numbers.visible = on; },
    /** A lesson's crate i drawn at a pose (a Matrix4), or not drawn (null); flush() after the last. */
    crate(i, matrix) { crateLooks.put(i, matrix ?? none); },
    /** Send the crates' new poses to the graphics chip (once a frame). */
    flush: () => crateLooks.flush(),
    /** While he chooses a square for his flag (on), the squares breathe and the one under his finger lights. */
    choosing(on) { choosing.value = on ? 1 : 0; if (!on) hover.value.set(99, 99); },
    /** Light square { c, r } as the one under his finger (null: none). */
    hover(square) { if (square) hover.value.set(square.c, square.r); else hover.value.set(99, 99); },
    /** The grid square under screen point (x, y) (CSS pixels), seen by `camera`, or null when it is off the grid. */
    squareAt(x, y, camera) {
      ndc.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2);
      ray.setFromCamera(ndc, camera);
      if (!ray.ray.intersectPlane(plane, hit)) return null;
      const square = { c: Math.round(hit.x / SQUARE), r: Math.round(hit.z / SQUARE) };
      return onGrid(square) ? square : null;
    },
    // the camera: from behind the start square, high enough to see the whole grid; it may swing round a good way but
    // not under the desks' height, and stays inside the room
    view: {
      target, eye: new Vector3(0, 23, 26), arc: 1.4, lowest: 1.3, far: 42,
      bounds: { min: new Vector3(-ROOM.half + 2, 0, -ROOM.half + 2), max: new Vector3(ROOM.half - 2, ROOM.height - 1.5, ROOM.half - 2) },
      phone: { far: 48, bounds: { min: new Vector3(-ROOM.half + 1, 0, -ROOM.half + 1), max: new Vector3(ROOM.half - 1, ROOM.height - 1, ROOM.half - 1) } },
    },
    /** Every frame (dt = seconds since the last one; calm = reduced motion): the room's lights and screens, the bobbing blocks, the flag dropping in, the sparks. */
    update(t, dt, calm) {
      advance(calm ? 0 : dt);
      blocks.children.forEach((b, i) => { b.position.y = calm ? 0 : Math.sin(t * 1.3 + i * 0.9) * 0.25; });
      if (star.group.visible && !calm) {
        star.star.rotation.y = t * STAR.spin;
        star.star.position.y = STAR.hover + Math.sin(t * 2) * 0.15;
      }
      if (drop < 1) {
        drop = Math.min(1, drop + dt / FLAG.drop);
        flag.position.y = (1 - drop) * (1 - drop) * 6;
      }
      sparks.update(dt);
    },
  };
}
