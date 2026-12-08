/* ---------------------------------------------------------------
   Hi-tech surfaces for the assembly bay, all drawn by the GPU (TSL),
   no picture files and no text:
     pad        the ring round the turntable: dial ticks, light rings,
                a slow radar sweep and a pulse running outwards
     deck       the turntable's own top: grooves and glowing marks
                that turn with the robot
     screens    the status screens: a robot scan, bars, graphs, a
                radar, a grid of status blocks (one material for all)
     holo       the same readouts as see-through holograms
     beam       a projector's light cone, with scan lines rising
     scanRing   the ring of light that sweeps up over the robot
     hologram   a robot part drawn as a blueprint of light
     ghostly    the same hologram for a bright place: the test hall's
                ghost of the last run
     socketGlow the rings on free sockets while he places a part
     motionLine / motionFan  the motion arrow round a joint's axis
                (src/workshop/motion.js): its arc, heads and axis, and
                the swept fan inside the arc
     weightFill the weight view's shapes of light on the pad
                (src/workshop/weight.js)
     hazard     yellow and black warning stripes
   Everything that moves runs on one clock (bay time) that the shop
   moves on each frame – slower when reduced motion is on – instead of
   the wall clock, so the whole bay calms down together.
   Each material is made once and shared, so every screen in the bay
   is one draw call, every hologram another.
   --------------------------------------------------------------- */
import { MeshStandardNodeMaterial, MeshBasicNodeMaterial, AdditiveBlending, DoubleSide, Color } from 'three/webgpu';
import {
  uniform, uv, positionWorld, positionLocal, normalLocal, normalView, positionViewDirection, vec2, float, floor, fract,
  abs, max, min, mix, step, smoothstep, saturate, length, atan, sin, exp, select, hash, color, mx_noise_float, attribute,
} from 'three/tsl';
import { circle, segment, box } from './blueprint.js';
import { ink, toLine } from './lines.js';
import { glow } from './paint.js';

const TAU = Math.PI * 2;
const CYAN = 0x3fd8ff, AMBER = 0xffa526, GREEN = 0x4dff9a;

/** Bay time in seconds: drives every animation in this file and the bay floor's markings (see advance()). */
export const clock = uniform(0);

/** Move bay time on by dt seconds (the shop calls this each frame; slower when calm). */
export function advance(dt) { clock.value += dt; }


/** 1 where lo ≤ x ≤ hi, else 0. */
const between = (x, lo, hi) => step(lo, x).mul(step(x, hi));

/** Turn round the y axis at a flat point p (vec2 x, z): 0 … 1 once round. */
const turnOf = p => atan(p.y, p.x).div(TAU).add(0.5);

const cache = new Map();

/** One material per key, made the first time it is asked for. */
function cached(key, make) {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key);
}

/** A glowing see-through material (adds its light, writes no depth): holograms, beams, the scan ring. */
function additive(glowNode) {
  const m = new MeshBasicNodeMaterial({ color: 0x000000, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide });
  m.emissiveNode = glowNode;
  return m;
}

/**
 * A glowing mark laid over what is behind it in its own colour `tint` (a colour node), `strength` (a node, 0–1 and up)
 * strong: how much of it covers what is behind, and how much it glows. On a bright floor added light turns white; this
 * stays its colour (the test hall's aim marks, src/gfx/aim.js).
 */
export function overlay(tint, strength) {
  const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  m.colorNode = tint;
  m.opacityNode = strength.clamp(0, 1);
  m.emissiveNode = tint.mul(strength).mul(0.6);
  return m;
}

/**
 * The assembly pad round the turntable (a flat ring, centred on the robot): dark glossy glass with light rings, dial
 * ticks, four amber alignment brackets, a radar sweep going round and a pulse running outwards every few seconds.
 */
export const pad = () => cached('pad', () => {
  const p = positionWorld.xz, r = length(p), turn = turnOf(p);
  const rings = max(max(ink(r.sub(3.72), 0.025), ink(r.sub(5.15), 0.035)), ink(r.sub(4.45), 0.012).mul(0.6));
  /** A thin mark (half-width w) every 1/n of the way round. */
  const tick = (n, w) => ink(fract(turn.mul(n)).sub(0.5).mul(r.mul(TAU / n)), w);
  const ticks = max(tick(90, 0.018).mul(between(r, 4.8, 5.0)), tick(12, 0.04).mul(between(r, 4.62, 5.05)));
  const brackets = between(fract(turn.mul(4).add(0.125)), 0.42, 0.58).mul(between(r, 4.12, 4.28));
  const behind = fract(clock.mul(0.09).sub(turn));                                     // 0 just behind the sweep … 1 all round
  const sweep = float(1).sub(behind).pow(10).mul(between(r, 3.72, 5.15));
  const wave = fract(clock.div(3.2)), pulse = ink(r.sub(wave.mul(1.45).add(3.72)), 0.05).mul(wave.oneMinus());
  const m = new MeshStandardNodeMaterial({ color: 0x080b10, metalness: 0.5, roughness: 0.25 });
  m.emissiveNode = color(CYAN).mul(rings.mul(2.2).add(ticks.mul(1.6)).add(sweep.mul(0.9)).add(pulse.mul(2.5))).add(color(AMBER).mul(brackets.mul(2.4)));
  return m;
});

/**
 * The turntable's top (it turns with the robot, so the marks follow the mesh, not the room): dark brushed metal with
 * fine grooves, a glowing ring near the rim, six dashes round it; its edge is a dashed band of light.
 */
export const deck = () => cached('deck', () => {
  const p = positionLocal.xz, r = length(p), turn = turnOf(p);
  const grooves = fract(r.mul(6)).mul(0.08).add(0.92);
  const top = max(ink(r.sub(3.18), 0.03), ink(fract(turn.mul(6)).sub(0.5), 0.035).mul(between(r, 2.55, 2.95)).mul(0.8));
  const edge = step(fract(turn.mul(36)), 0.62).mul(between(positionLocal.y, -0.06, 0.06));
  const isTop = step(0.5, normalLocal.y);
  const m = new MeshStandardNodeMaterial({ metalness: 0.85, roughness: 0.3 });
  m.colorNode = color(0x2a3038).mul(grooves);
  m.emissiveNode = color(CYAN).mul(mix(edge.mul(1.6), top.mul(1.8), isTop));
  return m;
});

/* ---------------- readouts: the pictures on screens and holograms ---------------- */
// Drawing space for every readout: x 0 … 16, y 0 … 9 (a 16:9 screen). Each returns how bright its cyan and amber
// ink is at point q, as vec2(cyan, amber).

/** A robot's outline being scanned: a scan line moves down it, meters at the side, a gauge filling up. */
function robotScan(q) {
  const body = min(min(box(q, [8, 6.75], 1.15, 0.85, 0.35), box(q, [8, 4.35], 1.7, 1.25, 0.4)),
    min(min(circle(q, [6.45, 2.55], 0.78), circle(q, [9.55, 2.55], 0.78)), min(segment(q, [9.6, 5.0], [11.3, 6.3]).sub(0.24), segment(q, [8, 7.6], [8, 8.25]).sub(0.06))));
  const scanY = float(8.6).sub(fract(clock.mul(0.22)).mul(7.4));
  const scanned = smoothstep(scanY.add(1.5), scanY, q.y).mul(step(scanY, q.y)).mul(step(body, 0)).mul(0.5);
  const scanLine = ink(q.y.sub(scanY), 0.03).mul(between(q.x, 4.8, 11.8));
  const outline = ink(body, 0.05);
  const meters = between(q.x, 1, 3.4).mul(step(fract(q.y.mul(0.9)), 0.42)).mul(between(q.y, 1.2, 7.8))
    .mul(step(q.x, float(1.4).add(hash(floor(q.y.mul(0.9))).mul(1.6).add(sin(clock.add(q.y)).mul(0.3)))));
  const gauge = ink(circle(q, [13.8, 6.4], 1.05), 0.09).mul(step(fract(atan(q.y.sub(6.4), q.x.sub(13.8)).div(TAU).add(0.5)), fract(clock.mul(0.12))));
  return vec2(max(max(outline, scanned), max(scanLine, ink(circle(q, [13.8, 6.4], 1.05), 0.02).mul(0.5))).add(meters.mul(0.6)), gauge);
}

/** Ten bars going up and down, cyan with amber tops, over a faint baseline. */
function bars(q) {
  const i = floor(q.x.sub(1).div(1.4)), inBar = between(fract(q.x.sub(1).div(1.4)), 0.15, 0.85).mul(between(i, 0, 9));
  const h = sin(clock.mul(i.mul(0.13).add(0.7)).add(i.mul(1.7))).mul(0.5).add(0.5).mul(5.5).add(0.8);
  const fill = inBar.mul(between(q.y, 1.2, h.add(1.2)));
  const top = fill.mul(step(h.add(0.75), q.y));
  return vec2(fill.sub(top).mul(0.85).add(ink(q.y.sub(1.05), 0.03).mul(0.6)), top);
}

/** Two wavy lines scrolling past, over a grid. */
function graph(q) {
  const grid = max(ink(fract(q.x).sub(0.5), 0.01), ink(fract(q.y).sub(0.5), 0.01)).mul(0.25);
  const a = sin(q.x.mul(0.9).add(clock)).mul(1.4).add(sin(q.x.mul(2.3).sub(clock.mul(1.7))).mul(0.5)).add(5.2);
  const b = sin(q.x.mul(0.6).sub(clock.mul(0.8))).mul(1.1).add(2.8);
  return vec2(max(grid, ink(q.y.sub(a), 0.07)).add(step(q.y, a).mul(0.12)), ink(q.y.sub(b), 0.06));
}

/** A radar: rings, a cross, a sweep going round and blips that light up as it passes. */
function radar(q) {
  const d = q.sub(vec2(8, 4.5)), r = length(d), turn = turnOf(d);
  const rings = max(max(ink(r.sub(1.4), 0.02), ink(r.sub(2.8), 0.02)), ink(r.sub(4.1), 0.035));
  const cross = max(ink(d.x, 0.015), ink(d.y, 0.015)).mul(step(r, 4.1)).mul(0.5);
  const sweep = float(1).sub(fract(clock.mul(0.25).sub(turn))).pow(8).mul(step(r, 4.1));
  let blips = float(0);
  for (const [x, y] of [[9.6, 6.1], [6.2, 3.0], [10.4, 3.2]]) blips = max(blips, step(circle(q, [x, y], 0.16), 0));
  return vec2(max(rings, cross).add(sweep.mul(0.55)), blips.mul(sweep.mul(4).add(0.25)));
}

/** A grid of status blocks, each now and then switching between off, cyan and amber. */
function statusGrid(q) {
  const cell = floor(q.sub(vec2(1, 1)).div(vec2(1.75, 1.85))), inside = between(cell.x, 0, 7).mul(between(cell.y, 0, 3));
  const f = fract(q.sub(vec2(1, 1)).div(vec2(1.75, 1.85))), block = between(f.x, 0.1, 0.9).mul(between(f.y, 0.12, 0.88)).mul(inside);
  const roll = hash(cell.x.add(cell.y.mul(8)).add(floor(clock.mul(0.6).add(hash(cell.x.mul(3).add(cell.y))))));
  return vec2(block.mul(step(0.45, roll)).mul(0.9), block.mul(step(roll, 0.18)));
}

const READOUTS = [robotScan, bars, graph, radar, statusGrid];

/**
 * The readout picked by a sheet's texture coordinates: u runs from n to n + 1 on readout n (as on the blueprints).
 * Returns { q: the point in drawing space, ink: vec2(cyan, amber) }.
 */
function readout() {
  const id = floor(uv().x), q = vec2(fract(uv().x).mul(16), uv().y.mul(9));
  let out = READOUTS.at(-1)(q);
  for (let i = READOUTS.length - 2; i >= 0; i--) out = select(id.equal(i), READOUTS[i](q), out);
  return { q, ink: out };
}

/** The colour of a readout's ink. */
const tint = ink2 => color(CYAN).mul(ink2.x).add(color(AMBER).mul(ink2.y));

/**
 * Every status screen in the bay: black glass (it reflects the room) lit from inside by its readout, on a deep blue
 * background with a faint grid, fine scan lines and darker edges.
 */
export const screens = () => cached('screens', () => {
  const { q, ink: lit } = readout();
  const grid = max(ink(fract(q.x.mul(0.5)).sub(0.5), 0.02), ink(fract(q.y.mul(0.5)).sub(0.5), 0.02)).mul(0.04);
  const edge = smoothstep(0, 0.6, min(min(q.x, q.y), min(float(16).sub(q.x), float(9).sub(q.y))));
  const lines = fract(q.y.mul(14).sub(clock.mul(0.5))).mul(0.25).add(0.75);
  const m = new MeshStandardNodeMaterial({ color: 0x020407, metalness: 0.2, roughness: 0.08 });
  m.emissiveNode = color(0x0a2440).mul(edge.mul(0.5).add(grid.mul(6)).add(0.15)).add(tint(lit).mul(2.2)).mul(lines);
  return m;
});

/** The readouts as floating holograms: see-through, with drifting scan lines, a slight flicker and soft edges. */
export const holo = () => cached('holo', () => {
  const { q, ink: lit } = readout();
  const edge = smoothstep(0, 0.9, min(min(q.x, q.y), min(float(16).sub(q.x), float(9).sub(q.y))));
  const frame = ink(min(min(q.x, q.y), min(float(16).sub(q.x), float(9).sub(q.y))).sub(0.15), 0.04);
  const lines = fract(q.y.mul(9).sub(clock.mul(1.2))).mul(0.5).add(0.5);
  const flicker = sin(clock.mul(23)).mul(sin(clock.mul(7.3))).mul(0.06).add(0.94);
  return additive(tint(lit).mul(1.6).mul(lines).add(color(CYAN).mul(frame.mul(0.9).add(0.05))).mul(edge).mul(flicker));
});

/** A projector's beam (an open cone or fan, the lens at the bottom): faint, brightest near the lens, with scan lines rising. */
export const beam = () => cached('beam', () => {
  const lines = fract(positionWorld.y.mul(1.6).sub(clock.mul(0.9))).pow(6).mul(0.6).add(0.4);
  return additive(color(CYAN).mul(mix(float(0.35), float(0.06), uv().y)).mul(lines));
});

/**
 * The scan ring: an open tube round the robot whose band of light climbs from the pad to above the robot's head,
 * leaving a fading glow below it. `on` = 0–1 uniform (0 hides it). bottom / height: where the tube starts and how
 * tall it is (units). cycle = where the sweep is, a 0–1 uniform: the band climbs while it goes from 0.05 to 0.5 and
 * has faded by 0.58 (the rest of the way nothing shows).
 */
export function scanRing(on, bottom, height, cycle) {
  const y = positionWorld.y.sub(bottom);
  const at = smoothstep(0.05, 0.5, cycle).mul(height), fade = smoothstep(0.03, 0.08, cycle).mul(float(1).sub(smoothstep(0.45, 0.58, cycle)));
  const off = y.sub(at).div(0.07), band = exp(off.mul(off).negate()), trail = exp(at.sub(y).mul(-1.4)).mul(step(y, at)).mul(0.12);
  const side = float(1).sub(abs(normalView.dot(positionViewDirection))).mul(0.6).add(0.4);
  return additive(color(CYAN).mul(band.mul(2.2).add(trail)).mul(side).mul(fade).mul(on));
}

/**
 * A hologram's light on a surface: its rim (0–1: bright where the surface turns away from the eye, so every edge and
 * outline glows) and the fine lines of light climbing it (0–1, on bay time).
 */
function holoLight() {
  // (saturate first: a normal a hair longer than 1 makes the base under 0, its power NaN, and one NaN pixel blacks out the picture)
  const rim = saturate(float(1).sub(abs(normalView.dot(positionViewDirection)))).pow(3);
  const lines = fract(positionWorld.y.mul(4).sub(clock.mul(1.6))).pow(4);
  return { rim, lines };
}

/**
 * A part as a hologram (the assembly show's blueprint of a part that is on its way, the part he is placing on the
 * build screen, the whole robot while wiring): glowing cyan edges, see-through faces and fine lines of light climbing
 * it. flash (0–1 uniform) lights up everything within `reach` units (uniform) of the world point `at` (uniform) – the
 * flash that runs over a part's seams when it locks into place. `strength` (a number or a uniform) dims or brightens
 * the steady glow (not the flash): a whole robot as a hologram (wiring) is fainter, so its ports stand out.
 */
export function hologram(flash, at, reach, strength = 1) {
  const { rim, lines } = holoLight();
  const near = float(1).sub(smoothstep(reach.mul(0.8), reach.mul(1.25), positionWorld.sub(at).length()));
  const m = new MeshBasicNodeMaterial({ color: 0x000000, transparent: true, depthWrite: false, blending: AdditiveBlending });
  m.emissiveNode = color(CYAN).mul(rim.mul(0.9).add(lines.mul(0.2)).add(0.025).mul(strength).add(near.mul(flash).mul(rim.mul(3).add(1.3))));
  return m;
}

/**
 * The hologram for a bright place (the test hall's ghost of the last run, src/gfx/ghost.js): the same glowing edges and
 * climbing lines, laid over what is behind it in their colour (overlay) – on the hall's white floor added light would
 * turn white and be gone. Faces are a faint glass, so the robot's shape reads by its outlines.
 */
export const ghostly = () => cached('ghostly', () => {
  const { rim, lines } = holoLight();
  return overlay(mix(color(0x0d7fd6), color(CYAN), rim), rim.mul(1.2).add(lines.mul(0.55)).add(0.3));
});

/**
 * The glow of a free socket on the build screen (its ring, its pad, its ping): colour hex, breathing gently on bay
 * time, times `strength` (a number, or a 0–1 uniform for a ping that fades as it spreads). Colour and strength are
 * uniforms, not written into the shader: every socket glow – cyan or gold, ring, pad or ping – is one GPU program.
 */
export const socketGlow = (hex, strength) =>
  additive(uniform(new Color(hex)).mul(sin(clock.mul(4.5)).mul(0.3).add(1)).mul(strength.isNode ? strength : uniform(strength)));

/*
 * The motion arrow's geometry carries what its glow needs (src/workshop/motion.js): a vertex colour, and `motion` =
 * (angle from where the piece is now, the distance along the arc from there in units, how far to the arc's end on its
 * side 0–1, and a fourth number: 1 on the arc where light runs along it / how far out on the fan 0–1).
 * fade (0–1 uniform) shows and hides it all; reveal (uniform) draws it out from the middle: what is further out on
 * its side than reveal is not shown yet.
 */

/** The motion arrow's arc, heads, mark and axis: their colour glowing, with pulses of light running out along the arc. */
export function motionLine(fade, reveal) {
  const m = attribute('motion', 'vec4');
  const pulse = fract(m.y.mul(1.6).sub(clock.mul(1.5))).pow(4).mul(m.w);
  return additive(attribute('color', 'vec3').mul(pulse.mul(2.6).add(1.7)).mul(step(m.z, reveal)).mul(fade));
}

/**
 * The fan the moving piece sweeps through, inside the arc: faint, brighter towards the rim, fine dial ticks along the
 * rim, and a band of light sweeping out from the middle to both ends.
 */
export function motionFan(fade, reveal) {
  const m = attribute('motion', 'vec4');
  const ticks = ink(toLine(m.y, 0.3), 0.014).mul(smoothstep(0.78, 0.86, m.w));
  const off = m.z.sub(fract(clock.mul(0.45))).mul(7), sweep = exp(off.mul(off).negate()).mul(m.w);
  return additive(color(CYAN).mul(m.w.pow(6).mul(0.2).add(0.012).add(ticks.mul(0.7)).add(sweep.mul(0.14))).mul(step(m.z, reveal)).mul(fade));
}

/**
 * The weight view's shapes of light on the pad (src/workshop/weight.js: the support shape, the plumb point's disc), in
 * their vertex colour: faint in the middle and brighter towards the rim (the geometry's fourth `motion` number: 0 in
 * the middle … 1 at the rim), with fine lines across, breathing gently on bay time. fade (0–1 uniform) shows and hides it.
 */
export function weightFill(fade) {
  const rim = attribute('motion', 'vec4').w, hatch = ink(toLine(positionLocal.x.add(positionLocal.z), 0.5), 0.03);
  const breath = sin(clock.mul(2.2)).mul(0.15).add(1);
  return additive(attribute('color', 'vec3').mul(rim.pow(4).mul(0.22).add(0.045).add(hatch.mul(0.07))).mul(breath).mul(fade));
}

/** Yellow and black warning stripes, diagonal on every face, with a little wear. */
export const hazard = () => cached('hazard', () => {
  const s = step(0.5, fract(positionWorld.x.add(positionWorld.y).add(positionWorld.z).mul(0.42)));
  const wear = mx_noise_float(positionWorld.mul(2.2)).mul(0.08).add(0.95);
  const m = new MeshStandardNodeMaterial({ metalness: 0.2 });
  m.colorNode = mix(color(0x15161a), color(0xf0a81c), s).mul(wear);
  m.roughnessNode = mix(float(0.5), float(0.38), s);
  return m;
});

/**
 * A softly breathing light (status lamps, beacons): brightness swings slowly between low and full, on bay time. Each
 * lamp gets its own rhythm from where it is in the room, so one material serves every lamp of a colour.
 */
export const beacon = hex => cached('beacon:' + hex, () => {
  const seed = hash(floor(positionWorld.x.mul(2)).add(floor(positionWorld.y.mul(2)).mul(7)).add(floor(positionWorld.z.mul(2)).mul(13)));
  const m = new MeshStandardNodeMaterial({ color: 0x000000, roughness: 0.35 });
  m.emissiveNode = color(hex).mul(sin(clock.mul(seed.mul(1.6).add(1.4)).add(seed.mul(TAU))).mul(1.6).add(2.6));
  return m;
});

/** The bay's cyan light strips and lamps: soft (strips, slits, lines) or bright (rings, lenses, the arms' lights). */
export const cyan = (bright = false) => glow(CYAN, bright ? 2.5 : 1.6);

export { CYAN, AMBER, GREEN };
