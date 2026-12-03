// @ts-check
/* ---------------------------------------------------------------
   The weight view: where the robot's weight is, and whether it will
   tip – drawn in light on the robot and the pad in the build screen,
   from the sums in balance.js. One idea: the dot inside the shape =
   it stands.
     - the support shape on the pad: round what the robot stands on
       (its wheels and caster), softly filled
     - the centre of weight: a glowing ball inside the robot (it shows
       through the parts), a line of light dropping from it to the pad
       – drops run down it – and the plumb point: a disc in a ring
     - where the weight goes when its servos swing the arms out the
       worst way: an arrow on the pad from the plumb point to where it
       ends up, light running along it
   Colours: green = stands with room to spare, amber = near the edge,
   red = it tips. The shape and the arrow wear the worst case's
   colour; the ball, the line and the plumb point the colour of the
   robot as built.
   It rides on the robot (the robot's own space) and is drawn again
   after every change, and it shows through the robot like an x-ray
   (the robot stands right on top of most of it). Its lines use the
   motion arrow's glow, its shapes weightFill (both in gfx/holo.js, on
   bay time: calm when the bay is). `samples` holds one mesh of each material, so they can be
   made ready on the GPU before the view first opens (no stutter).
   --------------------------------------------------------------- */
import { Group, Mesh, Vector3 } from 'three/webgpu';
import { uniform } from 'three/tsl';
import { motionLine, weightFill } from '../gfx/holo.js';
import { tube, geometry } from './motion.js';

const RGB = { green: [0.3, 1, 0.5], amber: [1, 0.68, 0.18], red: [1, 0.22, 0.16] };
const WHITE = [0.75, 0.95, 1];
const FADE = 0.3;                        // seconds to fade in or out
// sizes in units: how far over the pad it is drawn; the shape's edge; the ball; the plumb line and its dashes; the
// plumb point's disc and ring; the arrow: its line, its head's length at most, the shortest way it is drawn for
const LOOK = { lift: 0.05, edge: 0.05, ball: 0.24, line: 0.03, dash: 0.2, gap: 0.14, dot: 0.1, ring: 0.2, ringTube: 0.03, arrow: 0.055, head: 0.45, least: 0.1 };

/** Empty lists for a geometry (see geometry() in motion.js). */
const lists = () => ({ pos: [], color: [], motion: [], index: [] });

/**
 * Add a flat shape of colour rgb to `out`, lying at height y: a fan from `middle` ([x, z]) out to the corners `rim`
 * ([x, z] each, in order round it). Its fourth `motion` number is 0 in the middle and 1 at the rim (see weightFill).
 */
function fan(out, middle, rim, y, rgb) {
  const start = out.pos.length / 3;
  for (const [x, z, w] of [[...middle, 0], ...rim.map(p => [...p, 1])]) {
    out.pos.push(x, y, z);
    out.color.push(...rgb);
    out.motion.push(0, 0, 0, w);
  }
  for (let i = 0; i < rim.length; i++) out.index.push(start, start + 1 + i, start + 1 + ((i + 1) % rim.length));
}

/** The corners [x, z] of a circle of radius r round (x, z). */
const circle = (x, z, r, sides = 24) => Array.from({ length: sides }, (_, i) => [x + Math.cos((i / sides) * 2 * Math.PI) * r, z + Math.sin((i / sides) * 2 * Math.PI) * r]);

/**
 * Add a line of light to `out` through the floor points `path` ([x, z] each) at height y: a tube of radius r and colour
 * rgb, light running along it – closed into a loop if asked.
 */
function floorLine(out, path, y, r, rgb, closed = false) {
  const points = closed ? [...path, path[0]] : path, steps = [[...points[0], 0]];
  // a step every 0.15 units, each knowing how far along the line it is
  for (let i = 1, far = 0; i < points.length; i++) {
    const [ax, az] = points[i - 1], [bx, bz] = points[i], length = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(length / 0.15));
    for (let k = 1; k <= n; k++) steps.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n, far + (length * k) / n]);
    far += length;
  }
  /** A step of the line as a point of the pad. */
  const at = s => new Vector3(s[0], y, s[1]);
  tube(out, steps, at, s => [0, s[2], 0, 1], r, rgb);
}

/** Add a ball of radius r and colour rgb round `middle` (a Vector3) to `out`. */
function ball(out, middle, r, rgb) {
  const rows = 10, sides = 16, start = out.pos.length / 3;
  for (let i = 0; i <= rows; i++) {
    const tilt = (i / rows) * Math.PI;
    for (let k = 0; k < sides; k++) {
      const turn = (k / sides) * 2 * Math.PI;
      out.pos.push(middle.x + Math.sin(tilt) * Math.cos(turn) * r, middle.y + Math.cos(tilt) * r, middle.z + Math.sin(tilt) * Math.sin(turn) * r);
      out.color.push(...rgb);
      out.motion.push(0, 0, 0, 0);
    }
  }
  for (let i = 0; i < rows; i++) {
    for (let k = 0; k < sides; k++) {
      const a = start + i * sides + k, b = start + i * sides + ((k + 1) % sides);
      out.index.push(a, b, a + sides, b, b + sides, a + sides);
    }
  }
}

/**
 * The weight view's shapes for a robot's balance (balanceOf in balance.js), in the robot's space: `floor` (the shapes
 * of light on the pad), `line` (the lines on the pad) and `inside` (the ball and the plumb line) – three geometries.
 * @param {ReturnType<typeof import('./balance.js').balanceOf>} balance
 */
export function weightShapes(balance) {
  const floor = lists(), line = lists(), inside = lists();
  const { com, support, worst } = balance, y = balance.floor + LOOK.lift;
  const here = RGB[balance.verdict], tint = RGB[worst.verdict];
  // the support shape (a line, or a ring round a single spot, when the robot stands on less than three points)
  if (support.length > 2) {
    const middle = [0, 1].map(k => support.reduce((sum, p) => sum + p[k], 0) / support.length);
    fan(floor, middle, support, y, tint);
  }
  if (support.length > 1) floorLine(line, support, y, LOOK.edge, tint, support.length > 2);
  else if (support.length) floorLine(line, circle(support[0][0], support[0][1], LOOK.dot), y, LOOK.edge, tint, true);
  // the centre of weight, the line down from it (drops of light run down) and the plumb point
  ball(inside, com, LOOK.ball, here.map(c => c * 2.2));
  const drop = com.y - LOOK.ball - y;
  for (let h = 0; h < drop; h += LOOK.dash + LOOK.gap) {
    tube(inside, [h, Math.min(h + LOOK.dash, drop)], s => new Vector3(com.x, com.y - LOOK.ball - s, com.z), s => [0, s, 0, 1], LOOK.line, WHITE);
  }
  fan(floor, [com.x, com.z], circle(com.x, com.z, LOOK.dot), y + 0.01, here.map(c => c * 14));
  floorLine(line, circle(com.x, com.z, LOOK.ring), y + 0.01, LOOK.ringTube, here, true);
  // where the weight goes at the worst: an arrow from the plumb point's ring along the way there
  const tip = [worst.com.x, worst.com.z], far = Math.hypot(tip[0] - com.x, tip[1] - com.z);
  if (far > LOOK.ring + LOOK.least) {
    const head = Math.min(LOOK.head, (far - LOOK.ring) * 0.8), wide = head * 0.6, bright = tint.map(c => c * 3);
    /** The point this far from the plumb point, straight towards the tip. */
    const along = d => [com.x + ((tip[0] - com.x) * d) / far, com.z + ((tip[1] - com.z) * d) / far];
    const back = along(far - head);
    const way = balance.trail.map(p => [p.x, p.z]).filter(([x, z]) => Math.hypot(x - com.x, z - com.z) > LOOK.ring && Math.hypot(x - tip[0], z - tip[1]) > head);
    floorLine(line, [along(LOOK.ring), ...way, back], y + 0.01, LOOK.arrow, bright);
    const side = [((tip[1] - back[1]) / head) * wide, ((back[0] - tip[0]) / head) * wide];
    fan(floor, back, [tip, [back[0] + side[0], back[1] + side[1]], [back[0] - side[0], back[1] - side[1]]], y + 0.01, bright.map(c => c * 5));
  }
  return { floor: geometry(floor), line: geometry(line), inside: geometry(inside) };
}

/**
 * Make the weight view. Returns { samples, show(built, balance), hide(), clear(), update(dt), busy }.
 */
export function createWeightView() {
  const fade = uniform(0), whole = uniform(2);        // whole: the lines are drawn whole (the motion arrow draws itself out)
  const looks = { floor: weightFill(fade), line: motionLine(fade, whole), inside: motionLine(fade, whole) };
  for (const look of Object.values(looks)) look.depthTest = false;   // it all shows through the robot, like an x-ray
  /** @type {Mesh[]} */
  let meshes = [];                                     // the view's meshes, on the robot's group
  let on = false;                                      // true while it shows (false: fading out, or gone)

  /** Meshes of the view's three looks for these shapes, riding on `group` (never what a finger hits). */
  function meshesOf(shapes, group) {
    return ['floor', 'line', 'inside'].map((name, i) => {
      const mesh = new Mesh(shapes[name], looks[name]);
      mesh.castShadow = mesh.receiveShadow = false;
      mesh.raycast = () => {};
      mesh.renderOrder = 3 + i;
      group.add(mesh);
      return mesh;
    });
  }

  /** Take the view away at once and free its shapes (the robot it rode on is gone, or it has faded out). */
  function clear() {
    for (const mesh of meshes) { mesh.removeFromParent(); mesh.geometry.dispose(); }
    meshes = [];
    on = false;
    fade.value = 0;
  }

  // one mesh of each look, so they can be made ready on the GPU before the view first opens
  const samples = new Group();
  const spot = new Vector3(0, 1, 0), sample = { floor: 0, com: spot, support: [[-1, -1], [1, -1], [0, 1]], verdict: 'green', worst: { com: spot, verdict: 'green' }, trail: [spot] };
  meshesOf(weightShapes(/** @type {any} */ (sample)), samples);

  return /** @satisfies {Sealed} */ ({
    samples, clear,
    /**
     * Show the view on a built robot for its balance (balanceOf in balance.js) – or draw it again after a change.
     * @param {Built} built
     * @param {ReturnType<typeof import('./balance.js').balanceOf>} balance
     */
    show(built, balance) {
      const shown = on ? fade.value : 0;
      clear();
      meshes = meshesOf(weightShapes(balance), built.group);
      on = true;
      fade.value = shown;
    },
    /** Fade the view out (it goes when it has faded). */
    hide() { on = false; },
    /** Every frame: fade in or out. @param {number} dt */
    update(dt) {
      if (!meshes.length) return;
      fade.value = Math.max(0, Math.min(1, fade.value + (on ? dt : -dt) / FADE));
      if (!on && fade.value === 0) clear();
    },
    /** True while it fades in or out (the picture is then drawn at full speed). */
    get busy() { return meshes.length > 0 && fade.value !== (on ? 1 : 0); },
  });
}
