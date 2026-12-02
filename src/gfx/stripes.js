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
     checker a chequered flag: three rows of squares along `run`      zigzag  one bold zigzag along `run`
   --------------------------------------------------------------- */
import { BufferGeometry, Float32BufferAttribute, Mesh } from 'three/webgpu';

const LIFT = 0.025;           // how far a stripe stands above the paint
const SINK = 0.03;            // its edges dip this far under the surface, so no gap shows from the side
const CHAMFER = 0.035;        // the width of its sloped edge
const THINNEST = 0.06;        // no stripe is thinner than this (small parts still show their pinstripes)
const ARC = 3;                // steps round each bevelled corner (stripes are small: a few flat steps don't show)
const AXIS = { x: 0, y: 1, z: 2 };

// lines: [middle, width] as fractions of the box's size across the stripes; cross = the lines go across `run`;
// drop = how far an arrow's arms fall back, as a fraction of the box's length; squares = each line is cut into
// squares and every other one is left out; zig = how far a zigzag swings to each side, as a fraction of the box's size
const PATTERNS = {
  racing: { lines: [[0, 0.26]] },
  twin: { lines: [[-0.15, 0.12], [0.15, 0.12]] },
  pin: { lines: [[-0.3, 0.045], [0.3, 0.045]] },
  bands: { cross: true, lines: [[-0.27, 0.1], [0, 0.1], [0.27, 0.1]] },
  chevron: { cross: true, drop: 0.27, lines: [[-0.13, 0.08], [0.13, 0.08], [0.39, 0.08]] },
  checker: { squares: true, lines: [[-0.11, 0.22], [0.11, 0.22]] },
  zigzag: { zig: 0.09, lines: [[0, 0.13]] },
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

/** A whole path: halfPath() and its mirror image on the other side of the face's middle, so s runs from −end to +end. */
const wholePath = half => [...half.slice(1).reverse().map(p => ({ ...p, s: -p.s, u: -p.u, nu: -p.nu })), ...half];

/** The point of a whole path at distance s along it: a blend of the two path points it lies between. */
function pointAt(whole, s) {
  const i = Math.max(1, whole.findIndex(p => p.s >= s)), a = whole[i - 1], b = whole[i], t = (s - a.s) / (b.s - a.s);
  const nu = a.nu + (b.nu - a.nu) * t, nf = a.nf + (b.nf - a.nf) * t, length = Math.hypot(nu, nf);
  return { s, u: a.u + (b.u - a.u) * t, f: a.f + (b.f - a.f) * t, nu: nu / length, nf: nf / length, end: false };
}

/**
 * Add one ribbon to the lists of positions and triangles. half = the box's half sizes, r = its bevel;
 * K = the axis the ribbon goes round, U = the axis it runs along on the face, F = the face's axis;
 * whole = wholePath(). The line: middle and width place the ribbon along K; bend(s) moves it sideways along its
 * way (arrows, zigzags); from … to makes it a short piece of the path with sunk ends (a square of a chequered
 * flag) instead of the whole way; stops = extra places where it needs a corner (the points of a zigzag).
 */
function ribbon(positions, index, half, r, K, U, F, whole, { middle, width, bend = () => 0, from, to, stops = [] }) {
  const lip = 0.04;
  /** True when s lies between a and b, and not right at either. */
  const inside = (s, a, b) => s > a + lip + 1e-4 && s < b - lip - 1e-4;
  const corners = stops.filter(s => inside(s, from ?? whole[0].s, to ?? whole.at(-1).s)).map(s => pointAt(whole, s));
  const rows = (from === undefined ? [...whole, ...corners] : [
    { ...pointAt(whole, from), end: true }, pointAt(whole, from + lip),
    ...whole.filter(p => inside(p.s, from, to)), ...corners,
    pointAt(whole, to - lip), { ...pointAt(whole, to), end: true },
  ]).sort((a, b) => a.s - b.s).filter((p, i, list) => i === 0 || p.s - list[i - 1].s > 1e-4);
  const edge = 1 - Math.min(CHAMFER, width / 4) / (width / 2);
  const first = positions.length / 3, flat = half[K] - r;
  // across the ribbon: its two sloped edges – and a middle line where it lies on the box's rounded end, to bend with it
  const reach = Math.max(...rows.map(p => Math.abs(middle + bend(p.s)))) + width / 2;
  const across = reach > flat ? [-1, -edge, 0, edge, 1] : [-1, -edge, edge, 1];
  const point = [0, 0, 0];
  for (const p of rows) {
    across.forEach((q, j) => {
      const k = Math.max(-half[K] + 0.01, Math.min(half[K] - 0.01, middle + bend(p.s) + q * width / 2));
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
  for (let i = 0; i < rows.length - 1; i++) {
    for (let j = 0; j < across.length - 1; j++) {
      const a = first + i * across.length + j, b = a + across.length;
      index.push(...(outward ? [a, b, a + 1, a + 1, b, b + 1] : [a, a + 1, b, a + 1, b + 1, b]));
    }
  }
}

/**
 * The ribbons (see ribbon()) that draw one line of a pattern. size = the box's size across the stripes, end = the
 * path's length from the middle of the face to its end, faceEnd = to the far side of the face's rounded edge. A plain
 * line is one ribbon; a line of squares is every other square along the way (column = which line of the pattern it
 * is, so neighbours alternate); a zigzag is one ribbon with a corner every `step`, swinging to one side and the
 * other; an arrow's arms fall back over the face (where it is seen) and run straight down the sides.
 */
function ribbonsOf({ drop = 0, squares = false, zig = 0 }, [middle, width], column, size, end, faceEnd) {
  const line = { middle: middle * size, width: Math.max(THINNEST, width * size) };
  if (squares) {
    const count = Math.max(2, Math.round((2 * end) / line.width)), length = (2 * end) / count;
    return Array.from({ length: count }, (_, i) => ({ ...line, from: -end + i * length, to: -end + (i + 1) * length }))
      .filter((_, i) => (i + column) % 2 === 0);
  }
  if (zig) {
    const swing = zig * size, step = swing * 2, stops = [];
    for (let s = Math.ceil(-end / step) * step; s < end; s += step) stops.push(s);
    /** A triangle wave: −swing at every even stop, +swing at every odd one, straight in between. */
    const bend = s => swing * (1 - 2 * Math.abs((((s / step) % 2) + 2) % 2 - 1));
    return [{ ...line, bend, stops }];
  }
  return [{ ...line, bend: s => (-drop * size / faceEnd) * Math.min(Math.abs(s), faceEnd) }];
}

/** The geometry of every line of a pattern on a zone (see the top of this file). */
function stripeGeometry(pattern, { size, bevel, run, face, loop = false }) {
  const half = size.map(v => v / 2), r = Math.min(bevel, ...half);
  const R = AXIS[run], F = AXIS[face], A = 3 - R - F;
  const shape = PATTERNS[pattern] ?? PATTERNS.racing;
  const K = shape.cross ? R : A, U = shape.cross ? A : R;
  const whole = wholePath(halfPath(half[U] - r, half[F] - r, r, loop)), faceEnd = half[U] - r + r * Math.PI / 2;
  const positions = [], index = [];
  shape.lines.forEach((line, column) => {
    for (const piece of ribbonsOf(shape, line, column, size[K], whole.at(-1).s, faceEnd)) ribbon(positions, index, half, r, K, U, F, whole, piece);
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(positions, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/**
 * The stripes of a pattern on a zone, as one mesh in the given (shared) material, centred like the zone's box.
 * Geometries are shared, like all shapes.
 */
export function stripes(pattern, material, zone) {
  const key = [pattern, zone.size, zone.bevel, zone.run, zone.face, !!zone.loop].join(':');
  if (!geometries.has(key)) geometries.set(key, stripeGeometry(pattern, zone));
  const m = new Mesh(geometries.get(key), material);
  m.castShadow = m.receiveShadow = true;
  return m;
}
