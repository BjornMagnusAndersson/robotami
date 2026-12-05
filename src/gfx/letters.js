// @ts-check
/* ---------------------------------------------------------------
   The letter hunt's 3D pictures (the hunt itself: src/rewards/egg.js).
   - glyph(char): a chunky toy letter (M, A, G, N, U, S) as a solid
     shape with rounded edges – drawn from our own outlines (straight
     lines and arcs, a unit tall), no font file.
   - createLetter(): one hidden letter: the glyph in glowing candy
     paint with a light wave running up it, turning slowly and
     bobbing, a soft halo behind it, a few sparkles drifting up round
     it, and now and then a glint – a four-pointed flash, as if light
     caught it (that is what catches the eye from afar). pop() bursts
     it into sparks and shrinks it away.
   - createFireworks(): six shells of sparks, one in each letter's
     colour, bursting one after the other round what the camera sees.
   All sparks are GPU bursts (src/gfx/burst.js): one draw call each,
   nothing for the processor per frame. With calm motion the letter
   stands still and nothing sparkles. Purely a picture.
   --------------------------------------------------------------- */
import { Group, Mesh, Sprite, Shape, Path, Vector2, Vector3, ExtrudeGeometry, MeshPhysicalNodeMaterial, SpriteNodeMaterial, AdditiveBlending } from 'three/webgpu';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { color, positionLocal, uniform, normalView, positionViewDirection, float, uv, fract, smoothstep } from 'three/tsl';
import { createBurst, blazeOf } from './burst.js';
import { motionTime } from './motion.js';

/** Points along an arc round (cx, cy) of radius r, from angle a0 to a1 (degrees; either way round), n steps. */
function arc(cx, cy, r, a0, a1, n = 16) {
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = ((a0 + (a1 - a0) * (i / n)) * Math.PI) / 180;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  });
}

/**
 * A thick line along a path of points (a centre line): its two sides `half` away on either side, as one outline (the
 * S, whose curves bend both ways).
 */
function stroke(points, half) {
  const left = [], right = [];
  points.forEach(([x, y], i) => {
    const [ax, ay] = points[Math.max(0, i - 1)], [bx, by] = points[Math.min(points.length - 1, i + 1)];
    const len = Math.hypot(bx - ax, by - ay), nx = -(by - ay) / len, ny = (bx - ax) / len;
    left.push([x + nx * half, y + ny * half]);
    right.push([x - nx * half, y - ny * half]);
  });
  return [...left, ...right.reverse()];
}

// each letter's outline, a unit tall from y = 0 (and its holes): lists of [x, y] points
const OUTLINES = {
  M: { outline: [[0, 0], [0.22, 0], [0.22, 0.6], [0.475, 0.28], [0.73, 0.6], [0.73, 0], [0.95, 0], [0.95, 1], [0.74, 1], [0.475, 0.64], [0.21, 1], [0, 1]] },
  A: {
    outline: [[0, 0], [0.23, 0], [0.305, 0.22], [0.595, 0.22], [0.67, 0], [0.9, 0], [0.56, 1], [0.34, 1]],
    holes: [[[0.373, 0.42], [0.527, 0.42], [0.45, 0.647]]],
  },
  G: { outline: [...arc(0.5, 0.5, 0.5, 50, 360, 28), [1, 0.58], [0.56, 0.58], [0.56, 0.4], ...arc(0.5, 0.5, 0.28, -20.9, -310, 26)] },
  N: { outline: [[0, 0], [0.22, 0], [0.22, 0.58], [0.62, 0], [0.84, 0], [0.84, 1], [0.62, 1], [0.62, 0.42], [0.22, 1], [0, 1]] },
  U: { outline: [[0, 1], ...arc(0.42, 0.42, 0.42, 180, 360, 18), [0.84, 1], [0.62, 1], ...arc(0.42, 0.42, 0.2, 360, 180, 14), [0.22, 1]] },
  S: { outline: stroke([...arc(0.4, 0.7, 0.2, 20, 270, 22), ...arc(0.4, 0.3, 0.2, 90, -160, 22).slice(1)], 0.1) },
};

const glyphs = new Map();

/**
 * The shape of a letter (one of OUTLINES) as a solid a unit tall, with rounded edges, its middle at the origin and its
 * face towards +z. Made once per letter.
 * @param {string} char
 */
export function glyph(char) {
  if (!glyphs.has(char)) {
    const { outline, holes = [] } = OUTLINES[char];
    const shape = new Shape(outline.map(([x, y]) => new Vector2(x, y)));
    for (const hole of holes) shape.holes.push(new Path(hole.map(([x, y]) => new Vector2(x, y))));
    const g = toCreasedNormals(new ExtrudeGeometry(shape, { depth: 0.18, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.035, bevelSegments: 3, curveSegments: 4 }), 0.7);
    g.center();
    glyphs.set(char, g);   // (smooth over the rounded edges and the curves, sharp where the sides meet the face)
  }
  return glyphs.get(char);
}

/**
 * Glowing candy paint in a letter's colour: lit from inside a little, its edges glowing brighter (they bloom, so the
 * letter shows as a glint from afar) and a slow wave of light running up it (stands still with calm motion).
 */
function candy(hex) {
  const m = new MeshPhysicalNodeMaterial({ color: hex, metalness: 0.3, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.04 });
  const wave = positionLocal.y.mul(5).sub(motionTime.mul(3)).sin().mul(0.5).add(0.5).pow(4);
  const rim = float(1).sub(normalView.dot(positionViewDirection).clamp()).pow(2);
  m.emissiveNode = color(hex).mul(wave.mul(1.1).add(rim.mul(2.6)).add(0.22));
  return m;
}

/**
 * A glint: a four-pointed star of light, tinted with colour `hex`, that flashes for a moment every few seconds (each
 * letter at its own moment: phase, 0–1) and stands still, unlit, with calm motion.
 */
function glint(hex, phase) {
  const m = new SpriteNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending });
  const p = uv().sub(0.5).abs();
  /** A thin ray of light along one axis (across: distance from its middle line, along: distance from the middle). */
  const ray = (across, along) => float(1).sub(smoothstep(0, 0.025, across)).mul(float(1).sub(smoothstep(0, 0.5, along)).pow(2));
  const beat = fract(motionTime.div(3.8).add(phase));
  const flash = smoothstep(0, 0.04, beat).mul(float(1).sub(smoothstep(0.04, 0.22, beat)));
  m.colorNode = color(hex).mul(0.35).add(0.65).mul(4);
  m.opacityNode = ray(p.x, p.y).add(ray(p.y, p.x)).add(float(1).sub(p.length().mul(5)).clamp().pow(2)).mul(flash);
  m.rotationNode = motionTime.mul(0.6);
  return new Sprite(m);
}

/**
 * One hidden letter at `spot` ([x, y, z]), `size` units tall, glowing in colour `hex`. Returns { group (add it to the
 * place's scene), at (where it is: its middle), later (what shows only later: made ready ahead), busy (true while it
 * bursts), pop(), update(dt, calm) } – pop() bursts it into sparks and shrinks it away (then it stays hidden).
 * @param {string} char
 * @param {number} hex
 * @param {[number, number, number]} spot
 * @param {number} size
 */
export function createLetter(char, hex, spot, size) {
  const group = new Group(), body = new Group();
  group.position.set(...spot);
  const shape = new Mesh(glyph(char), candy(hex));
  shape.scale.setScalar(size);
  const halo = blazeOf(uniform(0.32), color(hex), size * 2.2, 0, 0.25);
  const twinkle = createBurst({
    at: new Vector3(), count: 16, life: 2, speed: size * 0.55, spread: 1.6, drag: 0.4, gravity: -size * 0.3,
    size: [size * 0.24, size * 0.03], colours: [hex, 0xffffff], glow: true, loop: true,
  });
  twinkle.strength.value = 1;
  const burst = createBurst({
    at: new Vector3(), count: 70, life: 1.1, speed: size * 4, spread: 2, drag: 2.2, gravity: size * 1.5,
    size: [size * 0.24, size * 0.03], colours: [hex, 0xffffff], glow: true,
  });
  const flare = glint(hex, (((spot[0] * 0.37 + spot[2] * 0.11) % 1) + 1) % 1);   // (each letter glints at its own moment)
  flare.scale.setScalar(size * 2.2);
  flare.position.set(size * 0.32, size * 0.36, size * 0.2);
  body.add(shape, flare);
  group.add(halo, body, twinkle.sprite, burst.sprite);
  let t = spot[0] + spot[2], gone = -1;       // its own place in the bob (each letter its own); gone: seconds since pop(), −1 = not popped
  const at = new Vector3(...spot);
  return {
    group, at, later: [burst.sprite],
    /** True while it bursts into sparks. */
    get busy() { return gone >= 0 && group.visible; },
    /** Burst into sparks and shrink away (calm motion: just gone). */
    pop() { gone = 0; burst.fire(); twinkle.strength.value = 0; },
    /** Every frame: turn and bob (still with calm motion), shrink away after pop(). */
    update(dt, calm) {
      burst.update(dt);
      if (gone >= 0) {
        gone += dt;
        const k = calm ? 0 : Math.max(0, 1 - gone / 0.25);
        body.scale.setScalar(k);
        halo.visible = k > 0;
        if (!burst.sprite.visible && k === 0) group.visible = false;
        return;
      }
      twinkle.strength.value = calm ? 0 : 1;
      if (calm) return;
      t += dt;
      body.rotation.y = Math.sin(t * 0.7) * 0.9;
      body.position.y = Math.sin(t * 1.7) * size * 0.07;
    },
  };
}

// where each shell bursts, in turn: share of the view's half width and height (round the middle, where the card stands)
const SHELLS = [[-0.72, 0.5], [0.7, 0.42], [-0.5, -0.1], [0.55, 0.0], [-0.82, 0.12], [0.8, -0.18],
  [-0.6, 0.62], [0.62, 0.6], [-0.78, -0.35], [0.75, 0.22], [-0.45, 0.3], [0.5, -0.4]];
const GAP = 0.32;                            // seconds between one shell and the next
const DEPTH = 16;                            // how far in front of the camera they burst (units)

/**
 * Fireworks: two shells of sparks for each colour in `colours` (twelve in all), and a spray of gold glitter with each. Returns
 * { group (add it to the place's scene), later (what shows only later), busy (true while any shell waits or bursts),
 * fire(camera), update(dt) } – fire() bursts them one after the other round what the camera sees now.
 * @param {number[]} colours
 */
export function createFireworks(colours) {
  const group = new Group(), shells = [...colours, ...colours].map(hex => ({
    sparks: createBurst({
      at: new Vector3(), count: 150, life: 2, speed: 8.5, spread: 2, drag: 1.5, gravity: 2.4,
      size: [0.42, 0.07], colours: [hex, 0xffffff], glow: true,
    }),
    glitter: createBurst({
      at: new Vector3(), count: 50, life: 1.4, stagger: 0.5, speed: 3.5, spread: 2, drag: 1, gravity: 1.6,
      size: [0.16, 0.03], colours: [0xffe9a8, 0xffffff], glow: true,
    }),
    wait: -1,                               // seconds until it bursts (−1: not waiting)
  }));
  for (const s of shells) group.add(s.sparks.sprite, s.glitter.sprite);
  const point = new Vector3();
  return {
    group, later: shells.flatMap(s => [s.sparks.sprite, s.glitter.sprite]),
    /** True while a shell waits for its turn or still bursts. */
    get busy() { return shells.some(s => s.wait >= 0 || s.sparks.sprite.visible || s.glitter.sprite.visible); },
    /**
     * Burst the shells one after the other round the camera's view (to its sides and top, around the middle where a card
     * may stand). @param {import('three/webgpu').PerspectiveCamera} camera
     */
    fire(camera) {
      const halfH = Math.tan((camera.fov * Math.PI) / 360) * DEPTH, halfW = halfH * camera.aspect;
      shells.forEach((s, i) => {
        const [fx, fy] = SHELLS[i % SHELLS.length];
        camera.localToWorld(point.set(fx * halfW, fy * halfH, -DEPTH));
        s.sparks.sprite.position.copy(point);
        s.glitter.sprite.position.copy(point);
        s.wait = i * GAP;
      });
    },
    /** Every frame: shells waiting for their turn burst when it comes; bursts move on. */
    update(dt) {
      for (const s of shells) {
        if (s.wait >= 0 && (s.wait -= dt) < 0) { s.sparks.fire(); s.glitter.fire(); }
        s.sparks.update(dt);
        s.glitter.update(dt);
      }
    },
  };
}
