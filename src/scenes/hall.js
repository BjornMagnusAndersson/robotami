/* ---------------------------------------------------------------
   Prófunarsalur – the test hall: where he drives his robot.
   A big, bright, clean hall. The driving floor is marked in squares
   (reitir, 2 units each – the unit for counting and distance), with
   a start pad, a taped line loop (for line-following later), a gentle
   ramp hill, crates to push, and low walls all round. Glowing light
   panels in the ceiling and light strips on the walls give the even
   light and – just as important – bright shapes for the robots' paint
   and metal to reflect.

   Units: 1 = 10 cm, the floor is y = 0, the middle of the hall is the
   middle of a square (square lines are at odd numbers).
   The same layout gives the pictures and the physics shapes (statics).
   --------------------------------------------------------------- */
import {
  Scene, Group, Mesh, PlaneGeometry, ExtrudeGeometry, Shape, DirectionalLight, HemisphereLight, Vector3, PMREMGenerator,
  MeshStandardNodeMaterial, MeshPhysicalNodeMaterial, Color,
} from 'three/webgpu';
import {
  positionWorld, normalWorld, float, vec2, vec3, abs, max, min, mix, step, smoothstep, fract, fwidth, length, color, time, sin,
  mx_fractal_noise_float, mx_noise_float,
} from 'three/tsl';
import { roundBox, ball, merged } from '../gfx/shapes.js';
import { gem, metal, glow, glass } from '../gfx/paint.js';

const HALF = 25;                                   // the driving area: 25 × 25 squares, x and z from -25 to 25
const ROOM = { half: 38, height: 30 };              // the hall itself (a walkway runs between the low walls and the hall walls)
const WALL = { h: 1.6, t: 1, every: 10 };          // the low walls: height, thickness, a post every 5 squares
const RAMP = { x: 13, width: 8, rise: 2, profile: [[9, 0], [-1, 2], [-7, 2], [-17, 0]] };   // a hill: up, flat top, down ([z, y])
const TAPE = { centre: [-10, -8], half: [8, 7], round: 4, width: 0.8 };   // the taped line: a rounded rectangle loop
const PAD = { centre: [0, 10], half: 3 };           // the start pad: 3 × 3 squares
const DOOR = { w: 16, h: 13 };                      // the roller door in the back wall (−Z)
const WINDOW = { w: 22 };                           // the control room window in the front wall (+Z)
const CRATES = [                                   // crates to push: [x, z, gem colour]; each fills one square, 2 units high
  [-10, 12, 'ruby'], [-14, 12, 'sapphire'], [-12, 8, 'citrine'], [6, -14, 'amethyst'], [-4, -20, 'emerald'],
];
const SUN_DIR = new Vector3(30, -42, -16).normalize();   // the main light: from up high on the left, so shadows fall clearly

/** A static box for the physics world: { type: 'box', size: [w, h, d], pos: [x, y, z], rot: [x, y, z] (radians) }. */
const box = (size, pos, rot = [0, 0, 0]) => ({ type: 'box', size, pos, rot });

/**
 * One slope of the ramp as a physics box: its top face runs from `low` (on the floor) to `high` ([z, y] points),
 * the whole ramp width. It reaches 1 unit further down under the floor, so a wheel rolls onto it without a lip.
 */
function slope(low, high, thick = 1, under = 1) {
  const len = Math.hypot(high[0] - low[0], high[1] - low[1]);
  const uz = (high[0] - low[0]) / len, uy = (high[1] - low[1]) / len;     // along the slope, upwards
  const nz = -uy * Math.sign(uz), ny = Math.abs(uz);                      // the slope's face direction (up and out)
  const cz = (low[0] - uz * under + high[0]) / 2 - nz * thick / 2;
  const cy = (low[1] - uy * under + high[1]) / 2 - ny * thick / 2;
  return box([RAMP.width, thick, len + under], [RAMP.x, cy, cz], [Math.atan2(nz, ny), 0, 0]);
}

/** Every fixed physics shape of the hall: floor, hall walls, low walls, and the ramp (two slopes and the flat top). */
function staticShapes() {
  const R = ROOM.half, H = HALF + WALL.t / 2, L = 2 * HALF + 2 * WALL.t;
  const [up, top0, top1, down] = RAMP.profile;
  return [
    box([2 * R, 1, 2 * R], [0, -0.5, 0]),                                                    // floor (top at y = 0)
    box([2 * R, ROOM.height, 1], [0, ROOM.height / 2, -R - 0.5]), box([2 * R, ROOM.height, 1], [0, ROOM.height / 2, R + 0.5]),
    box([1, ROOM.height, 2 * R], [-R - 0.5, ROOM.height / 2, 0]), box([1, ROOM.height, 2 * R], [R + 0.5, ROOM.height / 2, 0]),
    box([L, WALL.h, WALL.t], [0, WALL.h / 2, -H]), box([L, WALL.h, WALL.t], [0, WALL.h / 2, H]),
    box([WALL.t, WALL.h, L], [-H, WALL.h / 2, 0]), box([WALL.t, WALL.h, L], [H, WALL.h / 2, 0]),
    slope(up, top0),
    box([RAMP.width, RAMP.rise, top0[0] - top1[0]], [RAMP.x, RAMP.rise / 2, (top0[0] + top1[0]) / 2]),
    slope(down, top1),
  ];
}

/** The hall's layout for the game, also usable without drawing anything (tests, physics). */
export const LAYOUT = {
  statics: staticShapes(),
  spawn: { pos: [PAD.centre[0], 0, PAD.centre[1]], yaw: Math.PI },        // on the start pad, facing into the hall (−Z)
  crates: CRATES.map(([x, z, paint]) => ({ size: [2, 2, 2], pos: [x, 1, z], mass: 2, paint })),
};

/** 1 where `d` (a distance in units) is less than `w`, 0 outside, with a soft edge one pixel wide (no jaggies). */
const within = (d, w) => {
  const fw = fwidth(d);
  return float(1).sub(smoothstep(float(w).sub(fw), float(w).add(fw), d));
};

/** Distance (units) from p to the nearest line of a grid with lines every `period` units, starting at `offset`. */
const toLine = (p, period, offset) => abs(fract(p.sub(offset).div(period).add(0.5)).sub(0.5)).mul(period);

/** Put a mesh at (x, y, z) and return it, so a piece reads as one line. */
const at = (m, x, y, z) => { m.position.set(x, y, z); return m; };

/** A rounded box for the hall's big, far-away parts (walls, ceiling, door …): one-step rounding, few triangles. */
const far = (w, h, d, material, bevel) => roundBox(w, h, d, material, bevel, 1);

/** Yellow-black hazard stripes: one stripe pair every `period` units of `along` (a coordinate across the stripes). */
const hazard = (along, period) => mix(color(0x15171a), color(0xf2b020), within(abs(fract(along.div(period)).sub(0.5)), 0.25));

/** Signed distance from p to a rounded rectangle (negative inside): centre c, half size b, corner radius r. */
const roundRect = (p, c, b, r) => {
  const q = abs(p.sub(vec2(...c))).sub(vec2(...b)).add(r);
  return length(max(q, 0)).add(min(max(q.x, q.y), 0)).sub(r);
};

/**
 * The floor: a light, glossy resin floor with crisp square lines (thicker blue ones every 5 squares), the black
 * taped line loop, and the glowing start pad with arrows; outside the low walls a dark walkway with a hazard band.
 * All drawn by the shader from the world position: no textures, sharp at any distance.
 */
function floorMaterial() {
  const p = positionWorld.xz;
  const mottle = mx_fractal_noise_float(vec3(p.mul(0.06), 0), 3).mul(0.5).add(0.5);
  const inside = step(abs(p.x), HALF).mul(step(abs(p.z), HALF));

  // the squares: thin dark lines at odd numbers, a thicker blue line every 5 squares (at ±5, ±15, ±25)
  const minor = toLine(p, 2, 1), major = toLine(p, 10, 5);
  const fade = smoothstep(0.6, 0.15, max(fwidth(p.x), fwidth(p.y)));            // far away the thin lines fade (no flicker)
  const thin = max(within(minor.x, 0.045), within(minor.y, 0.045)).mul(fade.mul(0.75).add(0.25));
  const thick = max(within(major.x, 0.09), within(major.y, 0.09));

  const tape = within(abs(roundRect(p, TAPE.centre, TAPE.half, TAPE.round)), TAPE.width / 2);

  // start pad: a glowing cyan frame and two arrows pointing the way the robot starts (−Z)
  const local = p.sub(vec2(...PAD.centre));
  const frame = within(abs(roundRect(p, PAD.centre, [PAD.half, PAD.half], 0.4)), 0.11);
  /** One arrow head (a V pointing to −Z) with its tip at z0 from the pad's middle. */
  const chevron = z0 => within(abs(local.y.sub(z0).sub(abs(local.x))), 0.18).mul(step(abs(local.x), 1.4));
  const arrows = max(chevron(-2.2), chevron(-1.0));
  const padArea = step(abs(local.x), PAD.half).mul(step(abs(local.y), PAD.half));

  // outside: dark walkway with yellow-black hazard stripes along the low walls
  const edge = max(abs(p.x), abs(p.y)).sub(HALF);
  const hazardBand = step(WALL.t + 0.4, edge).mul(step(edge, WALL.t + 1.6));

  const resin = mix(color(0xaab1ba), color(0xbec5cc), mottle);
  const lines = mix(resin, color(0x3a4553), thin);
  const grid = mix(mix(lines, color(0x2672b4), thick), color(0x16304a), padArea.mul(0.12));
  const driving = mix(mix(grid, color(0x0d0f12), tape), color(0x35d6ff), max(frame, arrows.mul(0.8)));
  const walkway = mix(mix(color(0x2a2e34), color(0x353a41), mottle), hazard(p.x.add(p.y), 2.4), hazardBand);

  const m = new MeshStandardNodeMaterial();
  m.colorNode = mix(walkway, driving, inside);
  m.roughnessNode = mix(float(0.55), mix(mottle.mul(0.08).add(0.16), float(0.6), max(tape, thin.mul(0.5))), inside);
  m.metalnessNode = inside.mul(float(0.2).sub(tape.mul(0.2)));                   // a faint metallic sheen: the floor reflects (SSR)
  const pulse = sin(time.mul(2)).mul(0.25).add(0.75);                            // the start pad breathes gently
  m.emissiveNode = color(0x2fc8ff).mul(max(frame, arrows.mul(0.6)).mul(inside).mul(pulse).mul(1.4));
  return m;
}

/**
 * The hall walls: a dark steel skirting, an amber measuring band with a tick every square, big light-grey panels
 * with thin seams, and a dark band at the top.
 */
function wallMaterial() {
  const y = positionWorld.y, along = positionWorld.x.add(positionWorld.z);
  const seams = max(within(toLine(along, 8, 0), 0.05), within(toLine(y, 6.5, 4), 0.05));
  const panelId = mx_noise_float(vec3(along.div(8).floor(), y.sub(4).div(6.5).floor(), 0.5));
  const panels = mix(color(0xd2d7dd), color(0xe3e7ec), panelId.mul(0.5).add(0.5));
  const tick = within(toLine(along, 2, 0), 0.06).mul(step(y, 3.55)).max(within(toLine(along, 10, 0), 0.08));
  const ruler = mix(color(0xf2b232), color(0x15171a), tick);
  let c = mix(panels.mul(float(1).sub(seams.mul(0.55))), ruler, step(3, y).mul(step(y, 4)));
  c = mix(c, color(0x2b3037), step(y, 3));
  c = mix(c, color(0x23272d), step(24.6, y));
  const m = new MeshStandardNodeMaterial();
  m.colorNode = c;
  m.roughnessNode = mix(float(0.45), float(0.3), step(y, 3));
  m.metalnessNode = mix(float(0.1), float(0.6), step(y, 3));
  return m;
}

/**
 * The ramp's material: amber candy paint on the sides; on top a dark steel deck with grip grooves across it and
 * hazard-stripe edges, so it is easy to see where the ramp is and where it ends.
 */
function rampMaterial() {
  const top = smoothstep(0.6, 0.8, normalWorld.y);
  const grooves = within(toLine(positionWorld.z, 0.8, 0), 0.09);
  const edge = step(RAMP.width / 2 - 0.9, abs(positionWorld.x.sub(RAMP.x)));
  const deck = mix(mix(color(0x4a5159), color(0x23272c), grooves), hazard(positionWorld.x.add(positionWorld.z), 1.6), edge);
  const m = new MeshPhysicalNodeMaterial({ clearcoatRoughness: 0.05 });
  m.colorNode = mix(color(0xff9a00), deck, top);
  m.metalnessNode = mix(float(0.35), float(0.7).sub(edge.mul(0.4)), top);
  m.roughnessNode = mix(float(0.3), float(0.38).add(grooves.mul(0.3)), top);
  m.clearcoatNode = mix(float(1), float(0.15), top);
  return m;
}

/** The ramp hill as one chunky bevelled block: the side profile (RAMP.profile) pushed out across the ramp's width. */
function ramp() {
  const bevel = 0.25, [p0, p1, p2, p3] = RAMP.profile;
  /** The slope from `top` down through `foot`, continued to 1 unit under the floor (the floor hides that part). */
  const under = (foot, top) => [foot[0] + (foot[0] - top[0]) / (top[1] - foot[1]), -1];
  const outline = [under(p0, p1), ...RAMP.profile, under(p3, p2)];
  const shape = new Shape(outline.map(([z, y]) => ({ x: -z, y })));              // shape x = −world z (see rotateY below)
  const geometry = new ExtrudeGeometry(shape, {
    depth: RAMP.width - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 4,
  });
  geometry.rotateY(Math.PI / 2);                                                // the push direction becomes world x
  geometry.translate(RAMP.x - RAMP.width / 2 + bevel, 0, 0);
  const m = new Mesh(geometry, rampMaterial());
  m.castShadow = m.receiveShadow = true;
  return m;
}

/** The low walls round the driving area: sapphire barriers on a steel plinth, cyan light strips, steel posts with amber lights. */
function lowWalls() {
  const g = new Group(), H = HALF + WALL.t / 2, post = 1.4, seg = WALL.every - post;
  const plinth = 2 * HALF + 2 * post;
  for (const s of [-1, 1]) {
    for (const [w, d, x, z] of [[plinth, 1.5, 0, s * (HALF + 0.75)], [1.5, plinth, s * (HALF + 0.75), 0]]) {
      g.add(at(roundBox(w, 0.4, d, metal('gunmetal'), 0.15, 2), x, 0.2, z));
    }
    for (let i = -HALF + WALL.every / 2; i < HALF; i += WALL.every) {
      for (const [x, z, alongX] of [[i, s * H, true], [s * H, i, false]]) {
        const [w, d] = alongX ? [seg, WALL.t] : [WALL.t, seg], inward = s * WALL.t / 2;
        g.add(at(roundBox(w, WALL.h - 0.4, d, gem('sapphire'), 0.3), x, 0.4 + (WALL.h - 0.4) / 2, z));
        g.add(at(roundBox(alongX ? seg - 1 : 0.14, 0.16, alongX ? 0.14 : seg - 1, glow(0x3fd8ff, 5), 0.06, 2),
          alongX ? x : x - inward, WALL.h - 0.32, alongX ? z - inward : z));
      }
    }
  }
  // posts every 5 squares, flush with the inside of the wall (so a robot rubs along a straight face)
  const spots = new Set();
  for (let i = -HALF; i <= HALF; i += WALL.every) for (const s of [-HALF, HALF]) spots.add(`${i},${s}`).add(`${s},${i}`);
  const out = v => Math.abs(v) === HALF ? v + Math.sign(v) * post / 2 : v;          // pushed outwards on the wall lines
  for (const [x, z] of [...spots].map(k => k.split(',').map(Number))) {
    g.add(at(roundBox(post, WALL.h + 0.5, post, metal('gunmetal'), 0.2, 2), out(x), (WALL.h + 0.5) / 2, out(z)));
    g.add(at(ball(0.32, glow(0xffaa00, 6)), out(x), WALL.h + 0.55, out(z)));
  }
  return g;
}

/** A material with yellow-black hazard stripes (door frames). */
function hazardPaint() {
  const m = new MeshStandardNodeMaterial({ roughness: 0.4 });
  m.colorNode = hazard(positionWorld.x.add(positionWorld.y), 1.6);
  return m;
}

/** A big steel roller door in the back wall, in a hazard-striped frame with a warning lamp above. */
function rollerDoor() {
  const g = new Group(), z = -ROOM.half, frame = hazardPaint();
  const slats = new MeshStandardNodeMaterial({ metalness: 0.7 });
  const groove = within(toLine(positionWorld.y, 0.9, 0), 0.08);
  slats.colorNode = mix(color(0x9aa2ab), color(0x3b4148), groove);
  slats.roughnessNode = float(0.32).add(groove.mul(0.3));
  g.add(at(far(DOOR.w, DOOR.h, 0.5, slats, 0.1), 0, DOOR.h / 2, z + 0.25));
  for (const s of [-1, 1]) {
    g.add(at(far(1.2, DOOR.h + 1.2, 1, frame, 0.2), s * (DOOR.w / 2 + 0.6), (DOOR.h + 1.2) / 2, z + 0.5));
  }
  g.add(at(far(DOOR.w + 2.4, 1.2, 1, frame, 0.2), 0, DOOR.h + 0.6, z + 0.5));
  g.add(at(ball(0.6, glow(0xffaa00, 6)), 0, DOOR.h + 2, z + 0.4));
  return g;
}

/** The control room window high in the front wall: dark glass in a steel frame, with glowing screens behind it. */
function controlWindow() {
  const g = new Group(), z = ROOM.half, y = 13;
  g.add(at(far(WINDOW.w + 1.4, 7, 0.8, metal('steel'), 0.3), 0, y, z - 0.4));
  g.add(at(far(WINDOW.w, 5.6, 0.4, glass(), 0.15), 0, y, z - 0.75));
  for (const x of [-7, 0, 7]) {
    g.add(at(far(4.4, 2.6, 0.1, glow(0x3fd8ff, 2.2), 0.08), x, y + 0.6, z - 0.98));
    g.add(at(far(3, 0.3, 0.1, glow(0xffc247, 2.5), 0.05), x, y - 1.7, z - 0.98));
  }
  return g;
}

/**
 * The hall: walls with light strips, the roller door and the control window, a ceiling with light panels and steel
 * beams. None of it casts shadows (the main light shines in from above it).
 */
function hallRoom() {
  const g = new Group(), R = ROOM.half, Y = ROOM.height, wall = wallMaterial();
  const clear = { [-1]: DOOR.w / 2 + 2, [1]: WINDOW.w / 2 + 2 };                // no light strips where the door and window are
  for (const s of [-1, 1]) {
    g.add(at(far(2 * R + 2, Y, 1, wall, 0.1), 0, Y / 2, s * (R + 0.5)));
    g.add(at(far(1, Y, 2 * R + 2, wall, 0.1), s * (R + 0.5), Y / 2, 0));
    // tall light strips on the walls, and a glowing cove line all round near the top
    for (let i = -R + 6; i <= R - 6; i += 12) {
      if (Math.abs(i) > clear[s]) g.add(at(far(0.7, 15, 0.3, glow(0xeaf4ff, 3), 0.12), i, 13, s * (R - 0.1)));
      g.add(at(far(0.3, 15, 0.7, glow(0xeaf4ff, 3), 0.12), s * (R - 0.1), 13, i));
    }
    g.add(at(far(2 * R, 0.4, 0.4, glow(0x9fe6ff, 3), 0.15), 0, 24.2, s * (R - 0.2)));
    g.add(at(far(0.4, 0.4, 2 * R, glow(0x9fe6ff, 3), 0.15), s * (R - 0.2), 24.2, 0));
  }
  g.add(at(far(2 * R + 2, 1, 2 * R + 2, metal('gunmetal'), 0.1), 0, Y + 0.5, 0));
  for (let z = -32; z <= 32; z += 16) {
    g.add(at(far(2 * R, 1.6, 0.9, metal('steel'), 0.2), 0, Y - 0.8, z));
  }
  for (const z of [-24, -8, 8, 24]) {
    for (const x of [-24, -8, 8, 24]) {
      g.add(at(far(11, 0.5, 4.2, metal('steel'), 0.15), x, Y - 0.35, z));
      g.add(at(far(10, 0.3, 3.4, glow(0xf2f7ff, 3.5), 0.12), x, Y - 0.6, z));
    }
  }
  g.add(rollerDoor(), controlWindow());
  return merged(g, false);
}

/** A crate to push: a gem-painted box with a dark steel band round its middle. Origin = its centre. */
function crate({ size: [w, h, d], paint }) {
  const g = new Group();
  g.add(roundBox(w, h, d, gem(paint), 0.3));
  g.add(roundBox(w + 0.08, 0.5, d + 0.08, metal('gunmetal'), 0.12));
  return g;
}

/**
 * Build the test hall. Needs the started renderer (to capture the hall into the environment map).
 * Returns { scene, sun, view, update, statics, spawn, crates }: statics are the fixed physics shapes (see box()),
 * spawn = { pos, yaw } is where the robot starts, crates = [{ size, pos, mass, mesh }] are the boxes he can push
 * (the game puts them in the physics world and moves each mesh with its body).
 */
export async function createHall(renderer) {
  const scene = new Scene();
  scene.background = new Color(0x15181c);
  const floor = new Mesh(new PlaneGeometry(2 * ROOM.half, 2 * ROOM.half), floorMaterial());
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor, hallRoom(), merged(lowWalls()), ramp());

  // light: one main light from high up (the only shadow), a soft fill from the bright ceiling and the floor
  const sun = new DirectionalLight(0xfff7ee, 5);
  sun.position.copy(SUN_DIR).multiplyScalar(-80);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 3;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -32, right: 32, top: 32, bottom: -32, near: 20, far: 160 });   // the driving area
  scene.add(sun, sun.target, new HemisphereLight(0xeef4ff, 0x8a9199, 0.5));

  // capture the hall (without crates and robots) so shiny things reflect the light panels and strips
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(scene, 0.02, 0.1, 200, { position: new Vector3(0, 8, 0), size: 256 }).texture;
  scene.environmentIntensity = 0.8;
  pmrem.dispose();

  const crates = LAYOUT.crates.map(c => {
    const mesh = crate(c);
    mesh.position.fromArray(c.pos);
    scene.add(mesh);
    return { ...c, mesh };
  });

  const lift = 3;                                   // the camera looks at the robot's middle, above the low walls and crates
  const [sx, , sz] = LAYOUT.spawn.pos, reach = HALF + 3;
  return {
    scene, sun, crates, statics: LAYOUT.statics, spawn: LAYOUT.spawn,
    // the camera may go all the way round. It stays above where it looks, and at most just over the low walls
    // (bounds, minus the camera's margin), so the walls never come between it and the robot
    view: {
      target: new Vector3(sx, lift, sz), eye: new Vector3(sx + 6, lift + 8, sz + 15), arc: Infinity,
      bounds: { min: new Vector3(-reach, 0, -reach), max: new Vector3(reach, ROOM.height, reach) },
    },
    /** Nothing in the hall moves by itself (the start pad's glow pulses on the graphics card). */
    update() {},
  };
}
