/* ---------------------------------------------------------------
   The test hall's toys, as pictures (their places and physics are in
   LAYOUT in hall.js and src/sim/toys.js):
   - loose toys – bowling pins, dominoes, crates, the big ball, the heavy
     bowling ball (a prize: drawn at no size until it is in the hall), the
     throwing balls (candy colours with a white seam that shows them spin), the
     seesaw's plank (a steel deck on blue sides, its seats as rows of glowing
     dots, striped ends, steel weights on its heavy end) – are
     drawn as instanced meshes: one draw call per kind of piece however
     many toys there are. Colours come per toy (instance colours over
     a pearl gem coat), so a rainbow of dominoes is still one draw.
   - the goal: posts and crossbar with glowing strips that flash when
     the ball goes in, a see-through net, and a burst of sparks;
   - the Geysir pad: a steel grate over glowing hot water that steams
     a little all the time and erupts in a tall column of steam.
   Everything is made once when the hall is built.
   --------------------------------------------------------------- */
import { Group, InstancedMesh, Matrix4, Color, Mesh, PlaneGeometry, CircleGeometry, MeshPhysicalNodeMaterial, MeshStandardNodeMaterial, DoubleSide, Vector3, Vector2, Shape, ExtrudeGeometry } from 'three/webgpu';
import { positionGeometry, positionWorld, normalWorld, uniform, float, vec2, vec3, abs, mix, smoothstep, step, fract, fwidth, color, time, sin, atan, length, max, dot, normalize } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { roundBox, lathe, ball, ring, at, merged } from '../gfx/shapes.js';
import { gem, metal, GEMS, METALS, GLOWS } from '../gfx/paint.js';
import { createBurst } from '../gfx/burst.js';

// a bowling pin's side profile ([radius, height] from its base to its top; its middle is at height 0, 3 units tall)
const PIN = [[0, -1.5], [0.3, -1.5], [0.4, -1.3], [0.52, -0.85], [0.56, -0.45], [0.5, -0.02], [0.36, 0.45], [0.25, 0.78],
  [0.23, 0.95], [0.28, 1.15], [0.3, 1.3], [0.25, 1.45], [0.13, 1.52], [0, 1.54]];
const PIN_BANDS = [0.5, 0.62, 0.74, 0.86];        // two red bands round the neck: [from, to, from, to] heights

// a traffic cone's side profile ([radius, height] from its base to its tip; its middle is at height 0, 1.6 tall): a flat
// foot, a steep cone, a small round tip – and the white reflective band round it
const CONE = [[0, -0.8], [0.78, -0.8], [0.78, -0.68], [0.64, -0.6], [0.2, 0.7], [0.12, 0.8], [0, 0.82]];
const CONE_BAND = [-0.02, 0.34];

/** A cone's radius at height y (read off the slanting side), for its band to hug it. */
const coneRadius = y => 0.64 + (0.2 - 0.64) * (y + 0.6) / 1.3;

/** The band round a cone from CONE_BAND's low to its high, a hair outside the cone. */
function coneBand() {
  const [y0, y1] = CONE_BAND, steps = 4, profile = [];
  for (let i = 0; i <= steps; i++) {
    const y = y0 + (y1 - y0) * i / steps;
    profile.push([coneRadius(y) + 0.025, y]);
  }
  return lathe(profile, gem('pearl'), 32).geometry;
}

/** A pin's radius at height y (read off the profile), for the red bands that hug its neck. */
function pinRadius(y) {
  const k = PIN.findIndex(p => p[1] >= y);
  const [r0, y0] = PIN[k - 1], [r1, y1] = PIN[k];
  return r0 + (r1 - r0) * (y - y0) / (y1 - y0);
}

/** One band round the pin's neck from height y0 to y1, a hair outside the pin, with rounded edges. */
function pinBand(y0, y1) {
  const steps = 4, out = 0.025, profile = [];
  for (let i = 0; i <= steps; i++) {
    const y = y0 + (y1 - y0) * i / steps, bulge = Math.sin(Math.PI * i / steps) * 0.012;
    profile.push([pinRadius(y) + out + bulge, y]);
  }
  return lathe(profile, gem('ruby'), 24).geometry;
}

/**
 * The beach ball's paint: six candy-coloured slices round it and pearl caps on the two poles, under a glossy clear
 * coat. Drawn from the ball's own shape (positionGeometry), so the slices turn with the ball.
 */
function beachBall() {
  const p = positionGeometry, slices = [GEMS.ruby, GEMS.pearl, GEMS.sapphire, GEMS.citrine, GEMS.emerald, GEMS.pearl];
  const slice = fract(atan(p.z, p.x).div(Math.PI * 2).add(0.5)).mul(slices.length);
  let c = color(slices[0]);
  for (let k = 1; k < slices.length; k++) c = mix(c, color(slices[k]), smoothstep(k - 0.02, k + 0.02, slice));
  const cap = smoothstep(0.86, 0.88, abs(p.y).div(length(p)));
  const m = new MeshPhysicalNodeMaterial({ metalness: 0.1, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.05 });
  m.colorNode = mix(c, color(GEMS.pearl), cap);
  return m;
}

// the heavy bowling ball's three finger holes: which way each points from its middle (round its top), how wide (radians)
const HOLES = { at: [[0.34, 0.94, 0], [-0.17, 0.94, 0.29], [-0.17, 0.94, -0.29]], r: 0.15 };

/**
 * The heavy bowling ball's paint: deep space-blue marbled with amethyst swirls and a fleck of glitter, under a mirror
 * clear coat, and three finger holes – dark wells, each with a gold rim. Drawn from the ball's own shape, so it turns
 * with the ball.
 */
function bowlingBall() {
  const p = positionGeometry, n = normalize(p);
  const swirl = sin(p.x.mul(2.3).add(sin(p.y.mul(3.4).add(p.z)).mul(1.7)).add(p.z.mul(1.2))).mul(0.5).add(0.5);
  const glitter = smoothstep(0.985, 1, fract(sin(dot(p.mul(31).floor(), vec3(12.9898, 78.233, 37.719))).mul(43758.5453)));
  let c = mix(color(GEMS.stardust), color(GEMS.amethyst), smoothstep(0.45, 0.8, swirl)).add(color(0xc9d6ff).mul(glitter.mul(0.6)));
  const rim = Math.cos(HOLES.r), well = Math.cos(HOLES.r * 0.78);
  for (const at of HOLES.at) {
    const d = dot(n, normalize(vec3(...at)));
    c = mix(c, color(METALS.gold[0]), smoothstep(rim - 0.004, rim + 0.002, d));
    c = mix(c, color(0x07080c), smoothstep(well - 0.002, well + 0.004, d));
  }
  const m = new MeshPhysicalNodeMaterial({ metalness: 0.25, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.03 });
  m.colorNode = c;
  return m;
}

// the seesaw's seats: how far apart a seat's dots are across the deck, and their radius
const SEAT = { gap: 0.6, dot: 0.17 };

/** 1 on the yellow stripes of yellow-black hazard stripes, one pair every `period` units of `along`. */
const hazardStripes = (along, period) => smoothstep(0.23, 0.27, abs(fract(along.div(period)).sub(0.5)));

/**
 * The seesaw plank's paint (plank = { length, width, thick, toe, tilt, seats } – the toy's `plank`, src/scenes/hall.js):
 * candy blue sides, a light steel deck with grooves across it and a ruby band along each edge, a glowing cyan line over
 * the middle, and on each half the seats – seat k (counted from the middle) a row of k glowing gold dots in dark sockets
 * across the deck, so he can count them; yellow-black stripes on the tapered ends, where a robot drives on. The geometry
 * is drawn tipped (as it rests), so the paint first turns each point back to the level plank (u along it from the
 * middle, v up from its middle).
 */
function plankPaint({ length: l, width: w, thick, toe, tilt, seats }) {
  const p = positionGeometry, c = Math.cos(tilt), s = Math.sin(tilt);
  const u = p.x.mul(c).add(p.y.mul(s)), v = p.y.mul(c).sub(p.x.mul(s)), au = abs(u);
  const deck = smoothstep(thick / 2 - 0.04, thick / 2 - 0.01, v);                       // 1 on the top face
  const ends = smoothstep(l / 2 - toe - 0.03, l / 2 - toe + 0.03, au);                 // the tapered ends
  const grooves = smoothstep(0.06, 0.02, abs(fract(u.div(0.5)).sub(0.5)).mul(0.5));
  // the seats: dot j (0 … k − 1) of seat k sits at u = ±k, the row across the deck (z) every SEAT.gap, centred
  const k = au.add(0.5).floor(), half = k.sub(1).mul(0.5), j = p.z.div(SEAT.gap).add(half).add(0.5).floor();
  const dz = p.z.sub(j.sub(half).mul(SEAT.gap)), du = au.sub(k);
  const seat = step(1, k).mul(step(k, seats)).mul(step(0, j)).mul(step(j, k.sub(1))).mul(deck), r = length(vec2(du, dz));
  const dots = smoothstep(SEAT.dot, SEAT.dot - 0.04, r).mul(seat), sockets = smoothstep(SEAT.dot + 0.1, SEAT.dot + 0.06, r).mul(seat);
  const middle = smoothstep(0.09, 0.05, au).mul(deck);
  const band = smoothstep(w / 2 - 0.5, w / 2 - 0.46, abs(p.z)).mul(deck);
  const stripes = hazardStripes(u.add(p.z), 0.9);
  let col = mix(color(GEMS.sapphire), mix(color(0x7d8897), color(0x4c5663), grooves), deck);
  col = mix(mix(col, color(GEMS.ruby), band), mix(color(0x15171a), color(0xf2b020), stripes), ends.mul(deck));
  col = mix(mix(col, color(0x14181f), sockets), color(0xffd27a), dots);
  const m = new MeshPhysicalNodeMaterial({ clearcoatRoughness: 0.06 });
  m.colorNode = mix(col, color(0x9ff0ff), middle);
  m.roughnessNode = mix(float(0.3), float(0.42).add(grooves.mul(0.2)), deck.mul(float(1).sub(band)));
  m.metalnessNode = mix(float(0.15), float(0.6), deck.mul(float(1).sub(band)));
  m.clearcoatNode = mix(float(1), float(0.2), deck.mul(float(1).sub(band)));
  m.emissiveNode = color(GLOWS.gold).mul(dots.mul(2.4)).add(color(GLOWS.cyan).mul(middle.mul(1.6)));
  return m;
}

/** The seesaw's plank, level, along x: its side profile (the top shorter than the bottom by the toes) pushed across its width, its edges rounded a little. */
function plankShape({ length: l, width: w, thick: t, toe }) {
  const b = 0.05, top = l / 2 - toe;
  const shape = new Shape([[-l / 2, -t / 2], [l / 2, -t / 2], [top, t / 2], [-top, t / 2]].map(([x, y]) => new Vector2(x, y)));
  const g = new ExtrudeGeometry(shape, { depth: w - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 2 });
  return g.translate(0, 0, -w / 2 + b);
}

/** The steel weights bolted to both sides of the plank's heavy end (+x), as one shape, level. */
function plankWeights({ length: l, width: w, thick: t }) {
  const plate = roundBox(1.4, t + 0.1, 0.24, null, 0.06, 2).geometry;
  return mergeGeometries([-1, 1].map(s => plate.clone().translate(l / 2 - 1.1, 0, s * (w / 2 + 0.12))));
}

// the pieces each kind of toy is drawn with: [geometry, material, coloured per toy?]; toy = the first toy of the kind
const PIECES = {
  seesaw: ({ plank }) => [
    [plankShape(plank).rotateZ(plank.tilt), plankPaint(plank)],
    [plankWeights(plank).rotateZ(plank.tilt), metal('gunmetal')],
  ],
  pin: () => [[lathe(PIN, gem('pearl'), 24).geometry, gem('pearl')], ...[0, 2].map(k => [pinBand(PIN_BANDS[k], PIN_BANDS[k + 1]), gem('ruby')])],
  domino: () => [[roundBox(1.6, 2.8, 0.45, gem('pearl'), 0.14, 3).geometry, gem('pearl'), true]],
  crate: () => [[roundBox(2, 2, 2, gem('pearl'), 0.3, 3).geometry, gem('pearl'), true], [roundBox(2.08, 0.5, 2.08, metal('gunmetal'), 0.12, 2).geometry, metal('gunmetal')]],
  ball: () => [[ball(1.4, null, 40).geometry, beachBall()]],
  heavyBall: () => [[ball(1.1, null, 48).geometry, bowlingBall()]],
  cone: () => [[lathe(CONE, gem('topaz'), 32).geometry, gem('topaz')], [coneBand(), gem('pearl')]],
  throwBall: () => [[ball(0.4, null, 24).geometry, gem('pearl'), true], [ring(0.39, 0.045, null, 32).geometry, gem('pearl')]],
};

const HIDDEN = new Matrix4().makeScale(0, 0, 0);   // how a toy that is away is drawn: at no size

/**
 * A gem colour as an instance colour over the pearl coat: the colour divided by pearl's, so pearl × it gives the
 * gem colour itself (the same paint as gem(key)).
 */
export function tint(key) {
  const pearl = new Color(GEMS.pearl), c = new Color(GEMS[key] ?? GEMS.pearl);
  return c.setRGB(c.r / pearl.r, c.g / pearl.g, c.b / pearl.b);
}

/**
 * The loose toys' pictures. toys = LAYOUT.toys (kind, paint …), in order. Returns { group, put(i, matrix), flush(),
 * shape(i) }: put(i, matrix) places toy i (a Matrix4: its pose); flush() sends the changed places to the GPU (once a
 * frame); shape(i) is the shape of toy i's main piece (its body, without bands or rims),
 * size is how many toys there are, hideFrom(i) draws every toy from i on at no size (the toys he may add in Brautasmiðja, until he adds them).
 */
export function createToyLooks(toys) {
  const group = new Group(), slots = [], kinds = new Map();
  for (const t of toys) {
    if (!kinds.has(t.kind)) kinds.set(t.kind, { toys: [], meshes: [], dirty: false });
    const kind = kinds.get(t.kind);
    slots.push({ kind, k: kind.toys.length });
    kind.toys.push(t);
  }
  for (const [name, kind] of kinds) {
    for (const [geometry, material, coloured] of PIECES[name](kind.toys[0])) {
      const mesh = new InstancedMesh(geometry, material, kind.toys.length);
      if (kind.meshes.length) mesh.instanceMatrix = kind.meshes[0].instanceMatrix;   // all pieces of a toy share its place
      if (coloured) kind.toys.forEach((t, k) => mesh.setColorAt(k, tint(t.paint)));
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;                    // the toys move about: their bounds would go stale
      kind.meshes.push(mesh);
      group.add(mesh);
    }
  }
  return {
    group,
    /** Place toy i at a pose (a Matrix4). */
    put(i, matrix) {
      const { kind, k } = slots[i];
      kind.meshes[0].setMatrixAt(k, matrix);
      kind.dirty = true;
    },
    /** How many toys there are. */
    size: slots.length,
    /** Draw every toy from i on at no size. @param {number} from */
    hideFrom(from) {
      for (let i = from; i < slots.length; i++) this.put(i, HIDDEN);
      this.flush();
    },
    /** The shape of toy i's main piece. */
    shape: i => slots[i].kind.meshes[0].geometry,
    /** Send the places changed since the last flush to the GPU. */
    flush() {
      for (const kind of kinds.values()) {
        if (!kind.dirty) continue;
        kind.meshes[0].instanceMatrix.needsUpdate = true;
        kind.dirty = false;
      }
    },
  };
}

/** A glowing strip whose light jumps up by `flash` (a 0–1 uniform) – for the goal's lights. */
export function flashGlow(hex, strength, flash) {
  const m = new MeshStandardNodeMaterial({ color: 0x000000, roughness: 0.4 });
  m.emissiveNode = color(hex).mul(flash.mul(strength * 4).add(strength));
  return m;
}

/** 1 near the lines of a grid with lines every `period` units (soft, one pixel wide edges). */
function gridLines(u, v, period, width) {
  /** Distance to the nearest line, 1 on the line. */
  const line = a => {
    const d = abs(fract(a.div(period)).sub(0.5)).mul(period);
    return smoothstep(float(period / 2 - width).sub(fwidth(a)), float(period / 2 - width).add(fwidth(a)), d);
  };
  return max(line(u), line(v));
}

/**
 * The goal's net: thin pearl cord in a square mesh, see-through between the cords, glowing a little when it flashes.
 * The cords run along the net's own two directions, whichever way the piece faces.
 */
function netMaterial(flash) {
  const p = positionWorld, n = abs(normalWorld);
  const u = mix(p.x, p.z, n.x), v = mix(p.y, p.z, n.y);
  const cord = gridLines(u, v, 0.5, 0.05);
  const m = new MeshStandardNodeMaterial({ transparent: true, depthWrite: false, side: DoubleSide, roughness: 0.6 });
  m.colorNode = color(0xf2f4f6);
  m.emissiveNode = color(0x3fd8ff).mul(flash.mul(3));
  m.opacityNode = cord.mul(0.9);
  return m;
}

/**
 * The goal: chunky pearl posts and crossbar on a steel base, cyan light strips down the posts and along the bar
 * (they flash when he scores), the net behind. goal = { x, line (z of the mouth), half (half its width), height,
 * depth, bar (post thickness) }. Returns { group, score(), update(dt) }: score() plays the light burst.
 */
export function createGoal({ x, line, half, height, depth, bar }) {
  const flash = uniform(0), frame = new Group(), strip = flashGlow(0x3fd8ff, 3, flash), back = line - depth;
  for (const s of [-1, 1]) {
    frame.add(at(roundBox(bar, height, bar, gem('pearl'), 0.12), x + s * half, height / 2, line));
    frame.add(at(roundBox(0.1, height - 0.6, 0.12, strip, 0.04, 2), x + s * (half - bar / 2 - 0.02), height / 2, line + bar / 2));
    frame.add(at(roundBox(0.25, 0.25, depth, metal('gunmetal'), 0.08, 2), x + s * half, 0.125, line - depth / 2));
  }
  frame.add(at(roundBox(2 * half + bar, bar, bar, gem('pearl'), 0.12), x, height + bar / 2, line));
  frame.add(at(roundBox(2 * half - 0.6, 0.1, 0.12, strip, 0.04, 2), x, height, line + bar / 2));
  frame.add(at(roundBox(2 * half, 0.25, 0.25, metal('gunmetal'), 0.08, 2), x, 0.125, back));
  const group = new Group().add(merged(frame));

  const net = netMaterial(flash);
  /** One flat piece of net, w × h, at (px, py, pz), turned by ry round the up axis, then tipped by rx. */
  const sheet = (w, h, px, py, pz, ry = 0, rx = 0) => {
    const m = new Mesh(new PlaneGeometry(w, h), net);
    m.position.set(px, py, pz); m.rotation.set(rx, ry, 0, 'YXZ');
    return m;
  };
  group.add(sheet(2 * half, height, x, height / 2, back), sheet(2 * half, depth, x, height, line - depth / 2, 0, -Math.PI / 2),
    ...[-1, 1].map(s => sheet(depth, height, x + s * half, height / 2, line - depth / 2, Math.PI / 2)));

  const mouth = new Vector3(x, height * 0.6, line - depth / 2);
  const sparks = createBurst({
    at: mouth, count: 120, life: 2.2, stagger: 0.3, speed: 15, spread: 0.6, drag: 0.5, gravity: 12, size: [1, 0.3],
    colours: [0xffc247, 0x3fd8ff], glow: true,
  });
  const burst = createBurst({ at: mouth, count: 3, life: 0.8, speed: 0, size: [3, 12], colours: [0x9ff0ff, 0xffe2a0], glow: true });
  group.add(sparks.sprite, burst.sprite);
  return {
    group,
    /** He scored: a burst of light, the strips and the net flash and a fountain of sparks flies out of the goal. */
    score() { flash.value = 1; sparks.fire(); burst.fire(); },
    /** Every frame: the flash fades, the sparks fly. */
    update(dt) { flash.value = Math.max(0, flash.value - dt * 0.8); sparks.update(dt); burst.update(dt); },
  };
}

/**
 * The Geysir pad: a round steel grate flush with the floor over glowing hot water, in a low steel rim with a
 * glowing ring. Steam curls up from it all the time; erupt() sends up a tall column of steam and makes the water
 * blaze. pad = { centre: [x, z], r }. Returns { group, erupt(), update(dt) }.
 */
export function createGeysirPad({ centre: [cx, cz], r }) {
  const surge = uniform(0), group = new Group();

  // the grate: rings and spokes of dark steel; between them the water glows, rippling, and blazes when it erupts
  const p = positionWorld.xz.sub(vec2(cx, cz)), d = length(p), a = atan(p.y, p.x);
  const rings = smoothstep(0.1, 0.06, abs(fract(d.div(0.36)).sub(0.5)).mul(0.36));
  const spokes = smoothstep(0.07, 0.04, abs(fract(a.div(Math.PI * 2).mul(12)).sub(0.5)).mul(d.mul(Math.PI * 2 / 12)));
  const bars = max(rings, spokes).max(smoothstep(0.35, 0.3, d));                  // a solid hub in the middle
  const ripple = sin(d.mul(6).sub(time.mul(3))).mul(0.25).add(0.75);
  const grate = new MeshStandardNodeMaterial({ metalness: 0.8, roughness: 0.35 });
  grate.colorNode = mix(color(0x0b2a33), color(0x59626c), bars);
  grate.emissiveNode = color(0x3fe8ff).mul(float(1).sub(bars)).mul(ripple.mul(0.9).add(surge.mul(6)));
  const disc = new Mesh(new CircleGeometry(r, 48), grate);
  disc.rotation.x = -Math.PI / 2;
  disc.position.set(cx, 0.015, cz);
  disc.receiveShadow = true;

  const rim = new Group();
  rim.add(at(lathe([[r - 0.05, 0], [r, 0.09], [r + 0.3, 0.1], [r + 0.55, 0.03], [r + 0.62, 0]], metal('gunmetal'), 56), cx, 0, cz));
  rim.add(at(lathe([[r - 0.02, 0.085], [r + 0.04, 0.1], [r + 0.1, 0.085]], flashGlow(0x3fe8ff, 2.5, surge), 56), cx, 0.005, cz));
  group.add(disc, merged(rim));

  const base = new Vector3(cx, 0.1, cz);
  const wisps = createBurst({ at: base, count: 18, life: 2.6, speed: 3.5, spread: 0.35, drag: 0.4, gravity: -1, size: [0.6, 2.6], colours: [0xf4fbff, 0xb9d6e0], opacity: 0.5, loop: true });
  wisps.strength.value = 1;
  const column = createBurst({
    at: base, count: 110, life: 2.6, stagger: 0.8, speed: 36, spread: 0.12, drag: 1.1, gravity: -3, size: [1.2, 5],
    colours: [0xffffff, 0xb9d6e0], opacity: 0.8,
  });
  group.add(wisps.sprite, column.sprite);
  return {
    group,
    /** It erupts: a column of steam shoots up and the water blazes. */
    erupt() { surge.value = 1; column.fire(); },
    /** Every frame: the blaze dies down, the steam rises. */
    update(dt) { surge.value = Math.max(0, surge.value - dt * 0.7); column.update(dt); },
  };
}
