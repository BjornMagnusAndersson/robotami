// @ts-check
/* ---------------------------------------------------------------
   Blueprints: CAD-style drawings of robot parts on blue paper, for the
   workshop walls. Everything is drawn by the GPU from shapes and lines
   (signed distances) – no picture files, no text: little strokes stand
   in for the numbers on the dimension lines.

   The line work is drawn once, at start-up, into a texture (an "atlas"
   with every drawing stacked on top of each other): drawing it fresh
   for every pixel of every frame would be slow on an iPad, and the
   texture also gets smooth, shimmer-free lines far away (mipmaps).
   The sheets on the walls then only add the paper: blue, blotchy,
   darker edges, fold lines.

   One material draws every sheet, so all the posters in a room are one
   draw call. Which drawing a sheet shows is stored in its texture
   coordinates: u runs from n to n + 1 on drawing n. Masking tape uses
   the same material (u below 0) so it is free too.

   Drawing space: 14 × 10 units, (0, 0) at the bottom left.
   --------------------------------------------------------------- */
import {
  Mesh, PlaneGeometry, BoxGeometry, MeshStandardNodeMaterial, MeshBasicNodeMaterial, QuadMesh, RenderTarget, LinearMipmapLinearFilter, RGFormat,
} from 'three/webgpu';
import {
  uv, vec2, vec3, float, floor, fract, abs, max, min, length, atan, cos, sin, clamp, mix, smoothstep, step, fwidth, dot, color, texture,
  mx_fractal_noise_float,
} from 'three/tsl';
import { settle } from './line.js';

const W = 14, H = 10;                    // drawing area of every sheet (the sheet's shape: 1.4 wide for 1 high)
export const SHEET_ASPECT = W / H;
const PEN = 0.11, THIN = 0.055;          // line widths: outlines, and helper lines (centre lines, dimensions)
const TAU = Math.PI * 2;

/* --- small 2D vector maths on plain arrays, for the fixed points of a drawing --- */
/** a + b * s for 2D arrays. */
const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s];
/** The unit vector from a towards b. */
const towards = (a, b) => { const d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...d); return [d[0] / l, d[1] / l]; };
/** The vector turned a quarter to the right. */
const right = d => [d[1], -d[0]];

/* --- signed distances (negative inside a shape), all as GPU nodes; the bay's screens draw with them too (gfx/holo.js) --- */
/** Distance from q to a circle's edge. */
export const circle = (q, c, r) => length(q.sub(vec2(...c))).sub(r);
/** Distance from q to the line segment a–b. */
export function segment(q, a, b) {
  const ba = [b[0] - a[0], b[1] - a[1]], pa = q.sub(vec2(...a));
  const h = clamp(dot(pa, vec2(...ba)).div(ba[0] ** 2 + ba[1] ** 2), 0, 1);
  return length(pa.sub(vec2(...ba).mul(h)));
}
/** Distance from q to a rounded rectangle: centre c, half sizes hw × hh, corner radius r. */
export function box(q, c, hw, hh, r = 0) {
  const d = abs(q.sub(vec2(...c))).sub(vec2(hw - r, hh - r));
  return length(max(d, 0)).add(min(max(d.x, d.y), 0)).sub(r);
}
/** x wrapped into 0…y (also for negative x). */
const wrap = (x, y) => x.sub(floor(x.div(y)).mul(y));
/** Fold q around centre c into one of n equal pie slices (the one along +x): draw a shape once, get it n times. */
function polar(q, c, n) {
  const d = q.sub(vec2(...c)), s = TAU / n;
  const a = wrap(atan(d.y, d.x).add(s / 2), s).sub(s / 2);
  return vec2(cos(a), sin(a)).mul(length(d));
}

/**
 * A pen that draws with soft-edged lines of a given width onto the sheet at point p.
 * px = the size of one pixel of the picture being drawn, in drawing units, so line edges are smooth.
 */
class Pen {
  /** p: the drawing-space point being coloured; px: size of a screen pixel there. */
  constructor(p, px) { this.p = p; this.px = px; }
  /** How much ink a line of width w covers at distance d from it: a shape's outline when d is its signed distance. */
  ink(d, w = PEN) { return clamp(float(w / 2).sub(abs(d)).div(this.px).add(0.5), 0, 1).mul(clamp(float(w).div(this.px), 0, 1)); }
  /** A straight line a–b. */
  line(a, b, w = PEN) { return this.ink(segment(this.p, a, b), w); }
  /** A dashed line a–b (hidden edges, projection lines). */
  dashed(a, b, w = THIN, dash = 0.45) {
    const dir = towards(a, b), t = dot(this.p.sub(vec2(...a)), vec2(...dir));
    return this.line(a, b, w).mul(step(wrap(t, dash), dash * 0.6));
  }
  /** A dash-dot centre line a–b. */
  centre(a, b) {
    const dir = towards(a, b), t = wrap(dot(this.p.sub(vec2(...a)), vec2(...dir)), 1);
    return this.line(a, b, THIN).mul(step(t, 0.6).add(step(0.75, t).mul(step(t, 0.85))));
  }
  /** Centre lines crossing at c, reaching out r + a bit. */
  cross(c, r) { return max(this.centre([c[0] - r, c[1]], [c[0] + r, c[1]]), this.centre([c[0], c[1] - r], [c[0], c[1] + r])); }
  /** An arrow head at tip, pointing along dir. */
  arrow(tip, dir) {
    const back = add(tip, dir, -0.38), side = right(dir);
    return max(this.line(tip, add(back, side, 0.13), THIN), this.line(tip, add(back, side, -0.13), THIN));
  }
  /** A pretend number: a few short strokes centred at c, along dir. */
  number(c, dir, count = 3) {
    const up = right(dir).map(v => -v), parts = [];
    for (let i = 0; i < count; i++) {
      const m = add(c, dir, (i - (count - 1) / 2) * 0.24), h = i % 2 ? 0.13 : 0.18;
      parts.push(this.line(add(m, up, -h), add(m, up, h), THIN * 1.2));
    }
    return parts.reduce((x, y) => max(x, y));
  }
  /**
   * A dimension: the distance from a to b, shown off to one side (off > 0: to the right of a→b): extension lines,
   * the dimension line with an arrow head at both ends, and a pretend number in the middle.
   */
  dim(a, b, off, count = 3) {
    const dir = towards(a, b), n = right(dir), s = Math.sign(off);
    const A = add(a, n, off), B = add(b, n, off), mid = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2];
    return [
      this.line(add(a, n, 0.15 * s), add(A, n, 0.25 * s), THIN), this.line(add(b, n, 0.15 * s), add(B, n, 0.25 * s), THIN),
      this.line(A, B, THIN), this.arrow(A, dir.map(v => -v)), this.arrow(B, dir),
      this.number(add(mid, n, 0.32 * s), dir, count),
    ].reduce((x, y) => max(x, y));
  }
}

/** The biggest of a list of ink amounts (lines drawn over each other). */
const all = list => list.reduce((x, y) => max(x, y));

/** Drawing 0 – a wheel: side view with tread, rim and bolt holes, front view, and their sizes. */
function wheel(pen) {
  const { p } = pen, c = [4.6, 5.6], f = [11.0, 5.6], q = polar(p, c, 5), t = polar(p, c, 18);
  return all([
    pen.ink(circle(p, c, 3.2)), pen.ink(circle(p, c, 2.3)), pen.ink(circle(p, c, 2.0), THIN), pen.ink(circle(p, c, 0.75)),
    pen.ink(circle(p, c, 0.3), THIN), pen.ink(circle(q, [1.4, 0], 0.2), THIN), pen.ink(segment(t, [2.75, 0], [3.2, 0])),
    pen.cross(c, 3.8),
    pen.ink(box(p, f, 0.95, 3.2, 0.55)), pen.ink(box(p, f, 1.45, 0.3, 0.05), THIN),
    pen.line([f[0] - 0.95, f[1] + 2.3], [f[0] + 0.95, f[1] + 2.3], THIN), pen.line([f[0] - 0.95, f[1] - 2.3], [f[0] + 0.95, f[1] - 2.3], THIN),
    pen.dashed([c[0], 8.8], [f[0] - 0.6, 8.8]), pen.dashed([c[0], 2.4], [f[0] - 0.6, 2.4]),
    pen.dim([c[0] - 3.2, c[1]], [c[0] + 3.2, c[1]], -3.9), pen.dim([f[0] - 0.95, 8.8], [f[0] + 0.95, 8.8], -0.6, 2),
    pen.dim([f[0] + 0.95, 2.4], [f[0] + 0.95, 8.8], 1.0),
  ]);
}

/** The signed distance of a gear: a root circle with n square-ish teeth. */
function gearShape(p, c, root, n) {
  return min(circle(p, c, root), box(polar(p, c, n), [root + 0.3, 0], 0.36, 0.26, 0.08));
}

/** Drawing 1 – two meshing gears: teeth, bore with keyway, lightening holes, pitch circle, sizes. */
function gears(pen) {
  const { p } = pen, c = [4.8, 5.4], c2 = [8.8, 7.3], ring = length(p.sub(vec2(...c)));
  const pitch = pen.ink(ring.sub(2.8), THIN).mul(step(wrap(atan(p.y.sub(c[1]), p.x.sub(c[0])).mul(2.8), 0.5), 0.3));
  return all([
    pen.ink(gearShape(p, c, 2.5, 14)), pen.ink(gearShape(p, c2, 1.2, 8)), pitch,
    pen.ink(min(circle(p, c, 0.7), box(p, [c[0], c[1] + 0.7], 0.18, 0.22))), pen.ink(circle(p, c2, 0.35), THIN),
    pen.ink(circle(polar(p, c, 4), [1.55, 0], 0.4), THIN),
    pen.cross(c, 3.6), pen.cross(c2, 2.2),
    pen.dim([c[0] - 3.15, c[1]], [c[0] + 3.15, c[1]], -3.8), pen.dim([10.65, 5.45], [10.65, 9.15], 1.0, 2),
  ]);
}

/** Drawing 2 – a robot arm: two links with joint bosses, centre line, a slot, link lengths and the elbow angle. */
function arm(pen) {
  const { p } = pen, j1 = [2.4, 3.0], j2 = [7.6, 6.8], j3 = [11.6, 4.4];
  const body = min(min(segment(p, j1, j2).sub(0.75), segment(p, j2, j3).sub(0.55)),
    min(min(circle(p, j1, 1.0), circle(p, j2, 0.85)), circle(p, j3, 0.65)));
  const d = p.sub(vec2(...j2)), a = atan(d.y, d.x), a1 = Math.atan2(j1[1] - j2[1], j1[0] - j2[0]), a3 = Math.atan2(j3[1] - j2[1], j3[0] - j2[0]);
  const arc = pen.ink(length(d).sub(1.9), THIN).mul(step(a1, a)).mul(step(a, a3));
  const end1 = add(j2, [Math.cos(a1), Math.sin(a1)], 1.9), end3 = add(j2, [Math.cos(a3), Math.sin(a3)], 1.9);
  const mid = (a1 + a3) / 2;
  return all([
    pen.ink(body), pen.ink(circle(p, j1, 0.4), THIN), pen.ink(circle(p, j2, 0.35), THIN), pen.ink(circle(p, j3, 0.25), THIN),
    pen.ink(segment(p, add(j1, towards(j1, j2), 1.9), add(j1, towards(j1, j2), 4.4)).sub(0.28), THIN),
    pen.centre(j1, j2), pen.centre(j2, j3),
    arc, pen.arrow(end1, [Math.sin(a1), -Math.cos(a1)]), pen.arrow(end3, [-Math.sin(a3), Math.cos(a3)]),
    pen.number(add(j2, [Math.cos(mid), Math.sin(mid)], 2.45), [1, 0], 2),
    pen.dim(j1, j2, -1.7), pen.dim(j2, j3, -1.4, 2),
  ]);
}

/** Drawing 3 – a claw: palm with servo disk, two curved fingers on pivots, a zoomed-in detail of a pivot. */
function claw(pen) {
  const { p } = pen, m = vec2(p.x, abs(p.y.sub(5)).add(5));            // fold: draw the top finger, get both
  const finger = max(max(circle(m, [6.0, 4.6], 3.0), circle(m, [6.6, 4.3], 2.4).negate()), max(float(5.0).sub(m.x), float(5.5).sub(m.y)));
  const detail = [11.7, 8.0];
  return all([
    pen.ink(box(p, [3.2, 5], 1.7, 2.0, 0.4)), pen.ink(box(p, [1.0, 5], 0.5, 1.3, 0.1)), pen.ink(circle(p, [3.2, 5], 0.9), THIN),
    pen.ink(circle(polar(p, [3.2, 5], 4), [0.6, 0], 0.12), THIN),
    pen.ink(finger), pen.ink(circle(m, [5.4, 6.5], 0.42), THIN), pen.ink(circle(m, [8.75, 5.65], 0.22), THIN),
    pen.cross([3.2, 5], 2.6),
    pen.ink(circle(p, [5.4, 6.5], 0.75), THIN).mul(step(wrap(atan(p.y.sub(6.5), p.x.sub(5.4)).mul(0.75), 0.3), 0.18)),
    pen.line([5.95, 7.0], [10.6, 7.7], THIN), pen.ink(circle(p, detail, 1.2)),
    pen.ink(circle(p, detail, 0.75)), pen.ink(circle(p, detail, 0.32), THIN), pen.cross(detail, 1.0),
    pen.dim([0.5, 3.7], [8.95, 3.7], -2.1), pen.dim([9.0, 4.35], [9.0, 5.65], 0.9, 2),
  ]);
}

/** Drawing 4 – a servo motor: top view with mounting ears and output disk, side view with hidden lines, a cable. */
function servo(pen) {
  const { p } = pen, c = [4.6, 5.2], disk = [3.0, 5.2], s = [11.2, 4.8];
  return all([
    pen.ink(min(box(p, c, 2.6, 1.4, 0.25), box(p, c, 3.6, 0.45, 0.12))),
    pen.ink(circle(p, [c[0] - 3.15, c[1]], 0.2), THIN), pen.ink(circle(p, [c[0] + 3.15, c[1]], 0.2), THIN),
    pen.ink(circle(p, disk, 1.25)), pen.ink(circle(p, disk, 0.35), THIN), pen.ink(circle(polar(p, disk, 4), [0.8, 0], 0.13), THIN),
    pen.cross(disk, 1.7),
    pen.ink(min(box(p, s, 1.3, 2.0, 0.2), box(p, [s[0], 6.0], 1.8, 0.2, 0.05))), pen.ink(box(p, [10.6, 7.1], 0.9, 0.25, 0.08)),
    pen.dashed([10.6, 3.1], [10.6, 6.9]), pen.dashed([10.25, 3.1], [10.25, 6.0]), pen.dashed([10.95, 3.1], [10.95, 6.0]),
    pen.line([c[0] + 2.6, 4.6], [8.6, 3.0], THIN), pen.line([c[0] + 2.6, 4.35], [8.6, 2.75], THIN), pen.ink(box(p, [8.95, 2.85], 0.35, 0.3, 0.05), THIN),
    pen.dim([c[0] - 2.6, 3.8], [c[0] + 2.6, 3.8], -1.9), pen.dim([c[0] - 3.6, 5.65], [c[0] + 3.6, 5.65], -1.6, 2),
    pen.dim([s[0] + 1.3, 2.8], [s[0] + 1.3, 6.8], 0.9),
  ]);
}

const DRAWINGS = [wheel, gears, arm, claw, servo];

/** Paper grid: distance (in drawing units) to the nearest grid line every `step` units. */
const gridDist = (p, s) => { const g = abs(p.div(s).sub(floor(p.div(s).add(0.5)))).mul(s); return min(g.x, g.y); };

/** The frame and title block every sheet has: a double border and a box of small strokes at the bottom right. */
function sheetFrame(pen) {
  const { p } = pen, rows = [];
  for (let i = 0; i < 3; i++) rows.push(pen.number([10.6 + (i % 2) * 0.4, 0.75 + i * 0.4], [1, 0], 5 - i));
  return all([
    pen.ink(box(p, [W / 2, H / 2], W / 2 - 0.25, H / 2 - 0.25), THIN), pen.ink(box(p, [W / 2, H / 2], W / 2 - 0.4, H / 2 - 0.4)),
    pen.ink(box(p, [11.6, 1.15], 2.0, 0.7), THIN), pen.line([9.6, 1.45], [13.6, 1.45], THIN), pen.line([12.4, 0.45], [12.4, 1.85], THIN),
    ...rows,
  ]);
}

// the atlas: every drawing's line work, one above the other (red = lines, green = the paper grid: two bytes a pixel,
// and no depth buffer – a flat drawing has nothing to sort)
const SLOT = { w: 640, h: Math.round(640 / SHEET_ASPECT) };
const atlas = new RenderTarget(SLOT.w, SLOT.h * DRAWINGS.length, { format: RGFormat, depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter });
atlas.texture.anisotropy = 8;                                  // stays sharp on the side walls, seen at a slant

/**
 * Draw every blueprint into the atlas. Call once, with the started renderer, before the room is first drawn
 * (and before the environment capture, so the drawings show in reflections too); in turn (gfx/line.js). Returns a promise.
 */
export async function drawBlueprints(renderer) {
  const n = DRAWINGS.length, id = floor(uv().y.mul(n));
  const p = vec2(uv().x.mul(W), fract(uv().y.mul(n)).mul(H));
  const pen = new Pen(p, max(fwidth(p.x), fwidth(p.y)));       // one texel, in drawing units: lines are anti-aliased
  let ink = sheetFrame(pen);
  DRAWINGS.forEach((draw, i) => { ink = max(ink, draw(pen).mul(step(abs(id.sub(i)), 0.5))); });
  const grid = max(pen.ink(gridDist(p, 0.5), 0.022).mul(0.5), pen.ink(gridDist(p, 2.5), 0.04));
  const ink2d = new MeshBasicNodeMaterial();
  ink2d.colorNode = vec3(ink, grid, 0);
  const quad = new QuadMesh(ink2d);
  await settle(renderer, () => {                                 // its program is built on the side (gfx/line.js)
    renderer.setRenderTarget(atlas);
    quad.render(renderer);
    renderer.setRenderTarget(null);
  });
  ink2d.dispose();
}

let material = null;

/** The one blueprint material (made the first time it's needed): blue paper with the drawing from the atlas, or tape. */
function blueprintMaterial() {
  if (material) return material;
  const id = floor(uv().x), u = uv().x.sub(id), v = uv().y;
  const lines = texture(atlas.texture, vec2(u, id.add(v).div(DRAWINGS.length)));

  // paper: deep blue, a little blotchy, darker towards the edges, with two soft fold lines
  const blotch = mx_fractal_noise_float(vec3(u.mul(5), v.mul(3.5), id.mul(7)), 3).mul(0.5).add(0.5);
  const edge = smoothstep(0, 0.07, min(min(u, u.oneMinus()), min(v, v.oneMinus())));
  const fold = float(1).add(smoothstep(0.012, 0, abs(u.sub(0.5))).mul(0.1)).add(smoothstep(0.015, 0, abs(v.sub(0.5))).mul(0.08));
  const paper = mix(color(0x123a75), color(0x1d5aa8), blotch).mul(mix(0.7, 1, edge)).mul(fold);
  const drawing = mix(paper, color(0xe4efff), clamp(max(lines.r, lines.g.mul(0.3)), 0, 1));

  const tape = step(uv().x, 0);                                            // u below 0: masking tape
  material = new MeshStandardNodeMaterial({ metalness: 0 });
  material.colorNode = mix(drawing, color(0xd9cfa0).mul(blotch.mul(0.15).add(0.9)), tape);
  material.roughnessNode = mix(float(0.78), float(0.5), tape);
  return material;
}

/** A blueprint sheet w units wide (its height follows the sheet shape), showing drawing n. Faces +Z. */
export function blueprint(w, n) {
  const g = new PlaneGeometry(w, w / SHEET_ASPECT);
  const uvs = g.attributes.uv;
  for (let i = 0; i < uvs.count; i++) uvs.setX(i, uvs.getX(i) + n);
  const sheet = new Mesh(g, blueprintMaterial());
  sheet.receiveShadow = true;
  return sheet;
}

/** A strip of masking tape (w × h), for pinning a sheet to the wall. */
export function tape(w, h) {
  const g = new BoxGeometry(w, h, 0.03);
  g.attributes.uv.array.fill(-0.5);
  const strip = new Mesh(g, blueprintMaterial());
  strip.receiveShadow = true;
  return strip;
}
