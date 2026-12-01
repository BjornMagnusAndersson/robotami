/* ---------------------------------------------------------------
   Stripes: painted lines laid over a part's rounded box.

   A stripe is a thin raised ribbon that hugs the box – over its flat
   faces and round its bevelled edges – like a line of thick paint. It
   is drawn with the shared gem material of its colour, so a stripe
   never needs a new material or shader, only one small mesh per part.

   A part tells where its stripes go with a zone:
     { size: [w, h, d], bevel   the rounded box they lie on (the same numbers as its roundBox)
       run: 'z'                 the way racing stripes run (and chevrons point)
       face: 'y'                the side of the box that shows them best (they start in its middle)
       loop: false }            true = all the way round the box; false = over the face and down both sides
   Patterns (their keys are saved in robots – never rename one):
     racing  one wide stripe along `run`        twin  two stripes        pin  two thin lines near the edges
     bands   three stripes across `run`         chevron  three arrows pointing along `run`
   --------------------------------------------------------------- */
import { BufferGeometry, Float32BufferAttribute, Mesh } from 'three/webgpu';

const LIFT = 0.025;           // how far a stripe stands above the paint
const SINK = 0.03;            // its edges dip this far under the surface, so no gap shows from the side
const CHAMFER = 0.035;        // the width of its sloped edge
const THINNEST = 0.06;        // no stripe is thinner than this (small parts still show their pinstripes)
const ARC = 3;                // steps round each bevelled corner (stripes are small: a few flat steps don't show)
const AXIS = { x: 0, y: 1, z: 2 };

// lines: [middle, width] as fractions of the box's size across the stripes; cross = the lines go across `run`;
// drop = how far an arrow's arms fall back, as a fraction of the box's length
const PATTERNS = {
  racing: { lines: [[0, 0.26]] },
  twin: { lines: [[-0.15, 0.12], [0.15, 0.12]] },
  pin: { lines: [[-0.3, 0.045], [0.3, 0.045]] },
  bands: { cross: true, lines: [[-0.27, 0.1], [0, 0.1], [0.27, 0.1]] },
  chevron: { cross: true, drop: 0.27, lines: [[-0.13, 0.08], [0.13, 0.08], [0.39, 0.08]] },
};

const geometries = new Map();

/**
 * Half of a stripe's path round the box's cross-section, from the middle of the face outwards: the flat top,
 * the rounded corner, down the side and (for a loop) round the lower corner to the middle of the far face.
 * iu, jf = half the flat lengths of the face and of the side; r = the bevel. Each point is
 * { s: distance along the path, u, f: the centre of the bevel there, nu, nf: the way the surface faces, end }.
 */
function halfPath(iu, jf, r, loop) {
  const points = [];
  /** Add a point, unless it sits on the one before (a box with no flat part). */
  const add = (s, u, f, angle) => {
    if (!points.length || s > points.at(-1).s + 1e-6) points.push({ s, u, f, nu: Math.sin(angle), nf: Math.cos(angle), end: false });
  };
  const quarter = Math.PI / 2, side = iu + r * quarter;
  add(0, 0, jf, 0);
  add(iu, iu, jf, 0);
  for (let i = 1; i <= ARC; i++) add(iu + r * quarter * (i / ARC), iu, jf, quarter * (i / ARC));
  if (!loop && jf > 0) add(side + 2 * jf - Math.min(0.05, jf), iu, -jf + Math.min(0.05, jf), quarter);
  add(side + 2 * jf, iu, -jf, quarter);
  if (!loop) { points.at(-1).end = true; return points; }
  for (let i = 1; i <= ARC; i++) add(side + 2 * jf + r * quarter * (i / ARC), iu, -jf, quarter * (1 + i / ARC));
  add(side + 2 * jf + r * quarter + iu, 0, -jf, Math.PI);
  return points;
}

/**
 * Add one ribbon to the lists of positions and triangles. half = the box's half sizes, r = its bevel;
 * K = the axis the ribbon goes round, U = the axis it runs along on the face, F = the face's axis;
 * path = halfPath(); middle and width place the ribbon along K; slope bends it into an arrow (0 = straight).
 */
function ribbon(positions, index, half, r, K, U, F, path, middle, width, slope) {
  const whole = [...path.slice(1).reverse().map(p => ({ ...p, s: -p.s, u: -p.u, nu: -p.nu })), ...path];
  const edge = 1 - Math.min(CHAMFER, width / 4) / (width / 2);
  const first = positions.length / 3, flat = half[K] - r;
  // across the ribbon: its two sloped edges – and a middle line where it lies on the box's rounded end, to bend with it
  const reach = Math.max(Math.abs(middle + width / 2), Math.abs(middle - width / 2 - slope * path.at(-1).s));
  const across = reach > flat ? [-1, -edge, 0, edge, 1] : [-1, -edge, edge, 1];
  const point = [0, 0, 0];
  for (const p of whole) {
    across.forEach((q, j) => {
      const k = Math.max(-half[K] + 0.01, Math.min(half[K] - 0.01, middle - slope * Math.abs(p.s) + q * width / 2));
      // past the flat part the box curves away along K too: the surface is a ball of radius r round the corner
      const over = Math.max(0, Math.abs(k) - flat), round = Math.sqrt(r * r - over * over) / r;
      const out = r + (p.end || j === 0 || j === across.length - 1 ? -SINK : LIFT);
      point[U] = p.u + p.nu * round * out;
      point[F] = p.f + p.nf * round * out;
      point[K] = Math.sign(k) * (Math.min(Math.abs(k), flat) + (over / r) * out);
      positions.push(...point);
    });
  }
  const outward = (K - U + 3) % 3 === 1;      // which way round a triangle must go to face out of the box
  for (let i = 0; i < whole.length - 1; i++) {
    for (let j = 0; j < across.length - 1; j++) {
      const a = first + i * across.length + j, b = a + across.length;
      index.push(...(outward ? [a, b, a + 1, a + 1, b, b + 1] : [a, a + 1, b, a + 1, b + 1, b]));
    }
  }
}

/** The geometry of every line of a pattern on a zone (see the top of this file). */
function stripeGeometry(pattern, { size, bevel, run, face, loop = false }) {
  const half = size.map(v => v / 2), r = Math.min(bevel, ...half);
  const R = AXIS[run], F = AXIS[face], A = 3 - R - F;
  const { lines, cross = false, drop = 0 } = PATTERNS[pattern] ?? PATTERNS.racing;
  const K = cross ? R : A, U = cross ? A : R;
  const path = halfPath(half[U] - r, half[F] - r, r, loop);
  const positions = [], index = [];
  for (const [middle, width] of lines) {
    ribbon(positions, index, half, r, K, U, F, path, middle * size[K], Math.max(THINNEST, width * size[K]), (drop * size[K]) / path.at(-1).s);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(positions, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/**
 * The stripes of a pattern on a zone, as one mesh in the given (shared) material, centred like the zone's box.
 * A pattern that isn't drawn yet (checker) shows as a racing stripe. Geometries are shared, like all shapes.
 */
export function stripes(pattern, material, zone) {
  const key = [pattern, zone.size, zone.bevel, zone.run, zone.face, !!zone.loop].join(':');
  if (!geometries.has(key)) geometries.set(key, stripeGeometry(pattern, zone));
  const m = new Mesh(geometries.get(key), material);
  m.castShadow = m.receiveShadow = true;
  return m;
}
