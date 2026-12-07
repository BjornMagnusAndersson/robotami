// @ts-check
/* ---------------------------------------------------------------
   The crowd in the ring's stands (src/scenes/ring.js, D-149): rows
   of little robot fans – a chunky body in a gem colour, a round head
   with a glowing visor and an antenna with a glowing tip – who bob to
   their own beat and jump when the crowd cheers. Some of them hold
   up glowing signs: blue on the sides by his corner, red on the
   other robot's, most with a picture (a star, a heart, a robot face)
   and the rest with stripes; on a big moment (raise) the signs shoot
   up and wave.
   The old iPad first (D-149): every kind of piece – bodies, heads,
   visors, antenna tips, signs – is one instanced mesh, so the whole
   crowd is five draw calls, and all its moves are worked out on the
   graphics chip from the clock and each fan's number. The quality
   tier picks how many fans show (level): a sparse crowd with signs
   that glow without flicker or wave on the low tiers, every other
   seat on the middle one, a full house on the high ones. The fans
   are ordered so that the first ones are spread evenly over every
   row: a level only changes how many are drawn – nothing is built
   again, nothing new for the graphics chip to learn.
   Purely a picture.
   --------------------------------------------------------------- */
import { Group, InstancedMesh, Object3D, Color, BoxGeometry, MeshStandardNodeMaterial } from 'three/webgpu';
import {
  positionLocal, positionGeometry, float, vec2, vec3, abs, max, mix, step, fract, length, color, time, sin, cos,
  atan, uniform, instanceIndex, instanceColor, hash, uv, select,
} from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { roundBox, ball, box } from '../gfx/shapes.js';
import { ink } from '../gfx/lines.js';
import { GEMS } from '../gfx/paint.js';

const PER_ROW = 20;                       // seats along each side of each tier (a full house)
const SHARE = [1 / 3, 2 / 3, 1];          // the share of seats filled at each level (0 low, 1 middle, 2 high)
const FAN = { body: [1.2, 1.1, 0.95], head: [1.0, 0.78, 0.82], up: 0.75 };   // a fan's body and head (units); its body's middle this high over its seat
// a sign: its board, its stick; where it is held (beside its fan, a little in front), and how high – down and up
const SIGN = { w: 1.7, h: 1.05, stick: 1.3, side: 0.85, ahead: 0.25, low: -0.95, high: 1.5 };
const BLUE = 0x2f8cff, RED = 0xff3b3b, CYAN = 0x6fe6ff;
const COLOURS = ['ruby', 'sapphire', 'emerald', 'citrine', 'amethyst', 'turquoise', 'topaz', 'rose-quartz', 'peridot', 'pearl'];

/**
 * A sign's board on its stick, in one shape: the board's front (+Z) faces the ring, the stick's foot at 0, 0, 0.
 * @returns {import('three/webgpu').BufferGeometry}
 */
function signShape() {
  const board = new BoxGeometry(SIGN.w, SIGN.h, 0.08).translate(0, SIGN.stick + SIGN.h / 2, 0);
  const stick = new BoxGeometry(0.09, SIGN.stick + 0.2, 0.09).translate(0, (SIGN.stick + 0.2) / 2, -0.06);
  return mergeGeometries([board, stick]);
}

/**
 * The sign's glowing face, from its front's uv: kind 0 stripes, 1 a star, 2 a heart, 3 a robot face – inside a bright
 * rim. Returns { rim, icon }: how much each point of its rim and of its picture glows (0–1).
 */
function signPicture(kind) {
  const p = uv().sub(0.5).mul(vec2(SIGN.w / SIGN.h, 1));            // the face's middle at 0, 0, one unit = its height
  const rim = ink(abs(max(abs(p.x).sub(SIGN.w / SIGN.h / 2 - 0.08), abs(p.y).sub(0.42))), 0.035);
  // a five-pointed star: its radius swings between the dips and the points as it goes round
  const a = atan(p.y, p.x).sub(Math.PI / 2), r = length(p);
  const points = abs(fract(a.div(2 * Math.PI / 5)).sub(0.5)).mul(2);   // 1 at a point, 0 at a dip
  const star = step(r, mix(float(0.15), float(0.38), points.pow(2)));
  // a heart: the classic curve (x² + y² − 1)³ − x²y³ ≤ 0
  const h = p.mul(2.9).add(vec2(0, 0.1)), hx2 = h.x.mul(h.x), q = hx2.add(h.y.mul(h.y)).sub(1);
  const heart = step(q.mul(q).mul(q).sub(hx2.mul(h.y).mul(h.y).mul(h.y)), 0);
  // a robot face: a rounded square's outline, two round eyes and a grin
  const box2 = max(abs(p.x).sub(0.28), abs(p.y).sub(0.3));
  const face = max(max(ink(abs(box2), 0.035), step(length(vec2(abs(p.x).sub(0.12), p.y.sub(0.07))), 0.07)),
    ink(abs(length(p.add(vec2(0, 0.02))).sub(0.17)), 0.03).mul(step(p.y, -0.08)));
  const stripes = ink(abs(fract(p.x.add(p.y).mul(3.2)).sub(0.5)), 0.12).mul(0.6);
  const icon = select(kind.lessThan(1), stripes, select(kind.lessThan(2), star, select(kind.lessThan(3), heart, face)));
  return { rim, icon };
}

/**
 * Make the crowd for stands `tiers` ([{ d: distance from the middle, y: the step's top }]). Returns { group, cheer,
 * raise, level(n) }: cheer and raise are uniforms 0–1 (the fans bob and jump; the signs go up and wave), level(n) =
 * how full the stands are (0 low, 1 middle, 2 high – see the top of this file).
 * @param {{ d: number, y: number }[]} tiers
 */
export function createCrowd(tiers) {
  // every seat: where, which side (0 −z, 1 +z, 2 −x, 3 +x), whether the fan holds a sign; the evenly spread ones first
  const seats = [];
  tiers.forEach(({ d, y }, t) => {
    [[0, -1], [0, 1], [-1, 0], [1, 0]].forEach(([sx, sz], side) => {
      for (let k = 0; k < PER_ROW; k++) {
        const along = (k - (PER_ROW - 1) / 2) * ((2 * d - 4) / PER_ROW) + (t % 2) * 0.5;
        seats.push({ x: sx ? sx * (d + 1.2) : along, y, z: sz ? sz * (d + 1.2) : along, side, sign: (k * 7 + t * 3 + side) % 5 < 2, spread: k % 3 });
      }
    });
  });
  seats.sort((a, b) => a.spread - b.spread);           // (stable: within a share the rows stay in order)

  const cheer = uniform(0), raise = uniform(0), twinkle = uniform(1);
  const i = float(instanceIndex), phase = hash(i).mul(6.283), beat = hash(i.add(7.1)).mul(2).add(3);
  const bob = abs(sin(time.mul(beat).add(phase))).mul(cheer.mul(1.4).add(0.12));   // how high a fan is off its seat now
  /**
   * A fan's material: moved up by its bob (and `more` on top: a head nods a little more).
   * @param {MeshStandardNodeMaterial} m
   * @param {any} [more]
   */
  const lifted = (m, more = float(0)) => { m.positionNode = positionLocal.add(vec3(0, bob.add(more), 0)); return m; };
  const nod = sin(time.mul(beat.mul(2)).add(phase)).mul(0.05).mul(cheer.add(0.3));

  const skin = lifted(new MeshStandardNodeMaterial({ roughness: 0.25, metalness: 0.4 }));
  const headSkin = lifted(new MeshStandardNodeMaterial({ roughness: 0.25, metalness: 0.4 }), nod);
  const visor = lifted(new MeshStandardNodeMaterial({ color: 0x000000, roughness: 0.3 }), nod);
  visor.emissiveNode = color(CYAN).mul(cheer.mul(4).add(2.5));
  const tip = lifted(new MeshStandardNodeMaterial({ color: 0x000000, roughness: 0.3 }), nod);
  tip.emissiveNode = instanceColor.mul(cheer.mul(3).add(2));

  // the signs: held low, shot up when raised (each a little in its own time) and waved from side to side – with the
  // tier's room for it (twinkle) they also flicker brighter now and then
  const sign = new MeshStandardNodeMaterial({ color: 0x0b0e14, roughness: 0.4, metalness: 0.2 });
  const up = raise.mul(hash(i.add(3.3)).mul(0.4).add(0.6));
  const wave = sin(time.mul(beat.mul(1.3)).add(phase)).mul(0.28).mul(up).mul(twinkle);
  const g = positionLocal, turned = vec3(g.x.mul(cos(wave)).sub(g.y.mul(sin(wave))), g.x.mul(sin(wave)).add(g.y.mul(cos(wave))), g.z);
  sign.positionNode = turned.add(vec3(0, bob.add(mix(float(SIGN.low), float(SIGN.high), up)), 0));
  const kind = hash(i.add(11.9)).mul(4).floor();
  const onBoard = step(SIGN.stick, positionGeometry.y).mul(step(0.039, positionGeometry.z));   // (only its front face glows)
  const flicker = sin(time.mul(9).add(phase.mul(3))).mul(0.5).add(0.5).mul(twinkle).mul(0.6);
  // a panel glowing in its colour, a brighter rim, and its picture nearly white on it
  const { rim, icon } = signPicture(kind), bright = up.mul(1.6).add(1).add(flicker).mul(onBoard);
  sign.emissiveNode = instanceColor.mul(rim.mul(2).add(0.45)).add(mix(instanceColor, vec3(1), 0.7).mul(icon.mul(2.2))).mul(bright);

  const [bw, bh, bd] = FAN.body, [hw, hh, hd] = FAN.head;
  const parts = [
    new InstancedMesh(roundBox(bw, bh, bd, skin, 0.32, 2).geometry, skin, seats.length),
    new InstancedMesh(roundBox(hw, hh, hd, headSkin, 0.3, 2).geometry.clone().translate(0, bh / 2 + hh / 2 + 0.04, 0), headSkin, seats.length),
    new InstancedMesh(box(hw * 0.78, 0.2, 0.08, visor).geometry.clone().translate(0, bh / 2 + hh / 2 + 0.08, hd / 2 + 0.01), visor, seats.length),
    new InstancedMesh(ball(0.11, tip, 10).geometry.clone().translate(0.25, bh / 2 + hh + 0.32, 0), tip, seats.length),
  ];
  const signs = new InstancedMesh(signShape(), sign, seats.length);
  const place = new Object3D(), tint = new Color(), none = new Object3D();
  none.scale.setScalar(0);
  none.updateMatrix();
  seats.forEach((s, n) => {
    place.position.set(s.x, s.y + FAN.up, s.z);
    place.rotation.set(0, Math.atan2(-s.x, -s.z), 0);
    place.updateMatrix();
    for (const p of parts) p.setMatrixAt(n, place.matrix);
    tint.setHex(GEMS[COLOURS[(n * 7) % COLOURS.length]]);
    for (const p of [parts[0], parts[1], parts[3]]) p.setColorAt(n, tint);
    // a sign is held at its fan's side, a little in front (fans without one get none: drawn at size 0)
    place.translateX(SIGN.side).translateZ(SIGN.ahead);
    place.updateMatrix();
    signs.setMatrixAt(n, s.sign ? place.matrix : none.matrix);
    signs.setColorAt(n, tint.setHex(s.side === 1 || s.side === 2 ? BLUE : RED));
  });
  const all = [...parts, signs];
  for (const p of all) { p.castShadow = false; p.receiveShadow = false; p.frustumCulled = false; }
  parts[0].receiveShadow = true;

  return {
    group: new Group().add(...all),
    cheer, raise,
    /** How full the stands are: 0 low (a third of the seats, signs that only glow), 1 middle (two thirds), 2 high (all). @param {number} n */
    level(n) {
      const count = Math.round(seats.length * SHARE[n]);
      for (const p of all) p.count = count;
      twinkle.value = n ? 1 : 0;
    },
  };
}
