/* ---------------------------------------------------------------
   Prófunarsalur – the test hall: where he drives his robot.
   A big, bright, clean hall. The driving floor is marked in squares
   (reitir, 2 units each – the unit for counting and distance), with
   a start pad, a taped line loop (for line-following later), a gentle
   ramp hill and low walls all round. Glowing light panels in the
   ceiling and light strips on the walls give the even light and – just
   as important – bright shapes for the robots' paint and metal to
   reflect.
   Physics toys for instant fun (looks in hall-toys.js, physics in
   src/sim/toys.js), seen from the start pad (the robot looks to −Z):
     ahead, right of the line loop  a bowling lane with ten pins
     back left                      a big ball and a goal
     left wall                      the Geysir pad (throws the robot up)
     right wall                     a jump ramp with a long run-up
     left of the pad                a tower of four crates
     behind the pad, right          a domino hook
     behind the pad, left           the garden: grass and flowers to mow
                                    (src/sim/garden.js, its picture garden.js)
     left of the pad, straight on   the stopwatch's course: its start beside
                                    the crate tower, glowing arrows over the
                                    taped loop, the finish line past it (only
                                    while the stopwatch is out: src/scenes/measure.js)
     left, between the pad and the wall the tilt table (Hallaborð, only while it
                                    is out: src/sim/tilt.js, its picture
                                    src/scenes/tilt.js), hinged on its side
                                    towards the pad: a robot tips off it onto
                                    the open floor
     front left corner              the scale (Vogin, only while it is out:
                                    src/sim/scale.js, its picture
                                    src/scenes/scale.js), its dial towards
                                    the pad
     left wall, past the Geysir     the drop tower (Fallturn, only while it is
                                    out: src/sim/drop.js, its picture
                                    src/scenes/drop.js), its two tubes facing
                                    the hall
     ahead of the pad, across the hall  the braking straight (Hemlunin, only in
                                    its lesson: src/sim/brake.js): from beside
                                    the ramp hill to the left wall, a let-go
                                    line across it (its picture
                                    src/scenes/measure.js)
     the braking straight's middle  the shade (Skugginn, only in the solar
                                    cell's lesson: src/sim/shade.js): a dark
                                    sail on four posts; no light under it
                                    (its picture src/scenes/shade.js)
     back, beside the ramp hill     the throwing corner (the Kastari's,
                                    src/sim/throw.js; its picture
                                    src/scenes/range.js): the ball rack, a
                                    bin either side of the crate by the back
                                    wall, and target rings on the floor –
                                    behind the lane's end, straight ahead of
                                    the pad and in the taped loop
     the ramp hill's back slope     the rolling marks (Hæðarmerki, only while
                                    they are out: src/sim/roll.js, their
                                    picture src/scenes/hill.js): three glowing
                                    marks up the slope and the sand run-out
                                    behind its foot, to the back wall
     behind the pad, left of the garden  the seesaw (Vegasalt): a wide plank on a
                                    stand, its low end towards the garden, the
                                    high end towards the corner (physics: a toy
                                    on a hinge; picture hall-toys.js; its stand
                                    src/scenes/playground.js), a rubber mat
                                    where its high end comes down
     back left corner               an ice strip: slide and spin
     the taped loop's open floor    the lesson seesaw (Vegasaltið, only in its
                                    lesson: src/sim/seesaw.js, its picture
                                    src/scenes/seesaw.js): a plank across the
                                    hall on a pivot, numbered seats, crates
   The pad and the way ahead of it stay free.
   Brautasmiðja (D-155, src/sim/arrange.js): the crate tower, the two lone
   crates, the pins, the domino hook, the beach ball and the jump ramp
   are his to move, turn and take away (LAYOUT.arrange: what each is
   made of, and the floor they keep clear of); the floor's pin spots and
   run-up arrows go with their props. The layout here is the hall as
   built – the hall every lesson uses.

   Units: 1 = 10 cm, the floor is y = 0, the middle of the hall is the
   middle of a square (square lines are at odd numbers).
   The same layout gives the pictures and the physics shapes (statics).
   --------------------------------------------------------------- */
import {
  Scene, Group, Mesh, PlaneGeometry, ExtrudeGeometry, Shape, DirectionalLight, HemisphereLight, Vector3, Vector2,
  MeshStandardNodeMaterial, MeshPhysicalNodeMaterial, Color,
} from 'three/webgpu';
import {
  positionWorld, positionLocal, normalLocal, float, vec2, vec3, abs, max, min, mix, step, smoothstep, fract, fwidth, length, color, time, sin,
  uniform, mx_fractal_noise_float, mx_noise_float,
} from 'three/tsl';
import { roundBox, ball, merged } from '../gfx/shapes.js';
import { ink, toLine } from '../gfx/lines.js';
import { createToyLooks, createGoal, createGeysirPad } from './hall-toys.js';
import { createBurst } from '../gfx/burst.js';
import { createOverload } from '../gfx/overload.js';
import { createGardenLooks } from './garden.js';
import { createRangeLooks } from './range.js';
import { createPlaygroundLooks } from './playground.js';
import { createInk } from '../gfx/ink.js';
import { createGarden } from '../sim/garden.js';
import { gem, metal, glow, glass, GEMS } from '../gfx/paint.js';
import { captureRoom } from '../gfx/line.js';
import { propTable, placeOf, homeProps } from '../sim/arrange.js';

const HALF = 25;                                   // the driving area: 25 × 25 squares, x and z from -25 to 25
const ROOM = { half: 38, height: 30 };              // the hall itself (a walkway runs between the low walls and the hall walls)
const WALL = { h: 1.6, t: 1, every: 10 };          // the low walls: height, thickness, a post every 5 squares
const RAMP = { x: 13, width: 8, profile: [[9, 0], [-1, 2], [-7, 2], [-17, 0]], side: 0xff9a00 };   // a hill: up, flat top, down ([z, y])
const TAPE = { centre: [-10, -8], half: [8, 7], round: 4, width: 0.8 };   // the taped line: a rounded rectangle loop
const PAD = { centre: [0, 10], half: 3 };           // the start pad: 3 × 3 squares
const DOOR = { w: 16, h: 13 };                      // the roller door in the back wall (−Z)
const WINDOW = { w: 22 };                           // the control room window in the front wall (+Z)
// the jump ramp (D-104): up to a lip 1.5 high, a short flat top (a slow robot rolls over it instead of hanging on a
// sharp crest), a steep drop the ground falls away along (so a robot at full speed has real air under every piece: the
// slow-motion "Vá!" on Earth too) and a long low tail to land on (a long 4-wheeler doesn't wedge between drop and floor);
// ruby sides and glowing arrows on its way up
const KICKER = { x: 21, width: 7, profile: [[5.5, 0], [0.4, 1.5], [-0.4, 1.5], [-1.1, 0.3], [-4, 0]], side: 0xd3123f, arrows: 0xffb020 };
const RUNUP = { x: KICKER.x, from: 8, to: 20 };      // arrows on the floor before the jump ramp (z from … to): a long run-up
const LANE = { x: 3.5, half: 3.5, from: 5, to: -10.5 };   // the bowling lane: middle line x, half its width, z from … to
const PINS = { head: [LANE.x, -3], gap: 1.9, rows: 4, height: 3 };   // ten pins in a triangle; gap = from pin to pin
const GOAL = { x: -10, line: -21, half: 4, height: 4, depth: 3.5, bar: 0.4 };   // the goal's mouth on z = line, the net behind it
const BALL = [GOAL.x, -17.5];                        // the ball's spot, in front of the goal
const BOWL = [LANE.x, LANE.from + 3.5];              // the heavy bowling ball's spot (once he has it): beside the pad's front, at the lane's mouth (clear of the braking straight)
const GEYSIR = { centre: [-22, -6], r: 2.2 };        // the Geysir pad by the left wall
const DOMINOES = { centre: [12.5, 19.5], r: 4.5, from: -Math.PI / 2, to: Math.PI, count: 14 };   // a hook: ¾ of a circle
const CRATES = [                                   // crates: [x, y, z, gem colour], 2 units each way; the first four are a tower
  [-12, 1, 12, 'ruby'], [-12, 3, 12, 'sapphire'], [-12, 5, 12, 'citrine'], [-12, 7, 12, 'emerald'],
  [-23.6, 1, 23.6, 'turquoise'], [2, 1, -20, 'amethyst'],
];
/** A cone's corner points for its physics lump: a ring at its base and a small one at its tip (its middle at height 0, 1.6 tall). */
function coneCorners() {
  return [[0.74, -0.8], [0.1, 0.8]].flatMap(([r, y]) => Array.from({ length: 10 }, (_, k) => [Math.cos(k * Math.PI / 5) * r, y, Math.sin(k * Math.PI / 5) * r]));
}
const RAINBOW = ['ruby', 'topaz', 'citrine', 'peridot', 'emerald', 'turquoise', 'aquamarine', 'sapphire', 'amethyst', 'rose-quartz'];
// how each kind of toy behaves (see addLoose in src/sim/world.js): light, so even a small robot knocks them about
const TOY = {
  // a pin is a slim post with a round belly, standing on the post's narrow base (its rim a little rounded, so a pin that
  // rocks back onto its base settles instead of rolling round on the rim): the post grips the floor, so a hit pin topples
  // rather than slides; its smooth belly slips off the ball and the other pins, so a knocked pin falls on into the next
  // ones instead of wedging between them; a little bounce, so they scatter (the numbers: tools/test/bowling.test.mjs). It
  // settles (src/sim/toys.js): lying on its side it rolls out soon, and pins rocking against each other are put to rest.
  // grab: where a claw may hold a toy (src/sim/grab.js) – a pin anywhere along its line from the belly to the neck, a
  // crate up to half a unit from its middle (tall jaws round its top half hold it), the others by their middle
  pin: { shape: [{ type: 'cylinder', r: 0.3, h: PINS.height, round: 0.05 }, { type: 'ball', r: 0.52, at: [0, -0.5, 0], grip: 0.4 }],
    mass: 0.4, friction: 0.9, bounce: 0.4, damping: 1, settles: true, grab: { line: [[0, -0.9, 0], [0, 1.2, 0]] } },
  domino: { shape: { type: 'box', size: [1.6, 2.8, 0.45] }, mass: 0.3, friction: 0.5 },   // thin along its row (local z)
  crate: { shape: { type: 'box', size: [2, 2, 2] }, mass: 0.8, friction: 0.6, grab: { round: 0.5 } },
  ball: { shape: { type: 'ball', r: 1.4 }, mass: 0.5, friction: 0.7, bounce: 0.55, damping: 0.6 },   // the beach ball: light and bouncy
  // the heavy bowling ball (chapter 1's prize, src/learn/lessons/keiluhollin.js): as heavy as seven or eight pins, and
  // polished (slick: it rolls on off a pin it hits instead of pressing it into the floor), so it ploughs on through
  // them. A prize is in the hall only once he has won it, or while a lesson sets it out (src/sim/toys.js)
  heavyBall: { shape: { type: 'ball', r: 1.1 }, mass: 3, friction: 0.1, slick: true, bounce: 0.1, damping: 0.3, prize: true },
  // a throwing ball (the Kastari's, src/sim/throw.js): small, a little heavier than a pin is for its size, bouncy; fast =
  // it is never lost through a thin thing when it flies (the physics looks between its steps)
  throwBall: { shape: { type: 'ball', r: 0.4 }, mass: 0.25, friction: 0.6, bounce: 0.45, damping: 0.3, fast: true },
  // a traffic cone (one he adds in Brautasmiðja): a lump from a wide base to a narrow tip, light, it tips over and rolls a
  // little on its side, then settles like a pin
  cone: { shape: { type: 'hull', points: coneCorners() }, mass: 0.3, friction: 0.7, bounce: 0.25, damping: 1, settles: true },
};
// the garden behind the pad: a bed of grass (centre, half its size) with flowers in it ([x, z] from the bed's middle);
// the robot starts in front of it on the pad's left, looking in (+z), the camera behind it; driving straight in mows a
// lane between the flowers (the first try goes well – the flowers wait to the sides)
const BED = { centre: [-2, 19.75], half: [7, 3.75], flowers: [[-4.6, -1.4], [-2.4, 1.6], [1.6, -1.6], [4.7, 1.0], [-5.8, 2.3]] };
// the stopwatch's course (Skeiðklukka, src/scenes/measure.js): its own start spot left of the pad (clear of the crate
// tower and the garden bed behind it), straight on over the taped loop to the finish line – about two seconds for the
// starter robot at full speed at z −15 (the way ahead of the pad is only a second long: the pins are in the way). A
// lesson may lay the line anywhere from `near` to `far` (courseAt): `far` is the last spot before the ball and the goal
// mouth (a robot crossing it bumps into them after the line), the stopwatch's stand there clear of the crate by the back
// wall. The stopwatch stands at the line's right end (the camera looks from the right: Hannes's message is top left).
const FINISH = { z: -15, x: [-10.6, -1.4], clock: -0.2, start: [-6, 12], near: 4, far: -19.5 };
// the tilt table (Hallaborð): its hinge – the middle of its low edge, on the floor – the plate reaching from there to the
// far edge by the left wall (width, along −X) and along the hinge (depth), how thick, and its stop lip ([w, h]) along
// the hinge; clear of the taped loop (it ends at z −1) and the crate tower
const TABLE = { hinge: [-13, 4], width: 11, depth: 9, thick: 0.5, lip: [0.5, 0.7] };
// the drop tower (Fallturn): the middle of its base by the left wall, between the Geysir and the goal; from one ball's
// tube to the other's (along Z); the base [w, h, d]; where a robot starts in front of it, facing it (−X)
const TOWER = { at: [-22, -14], lanes: 3, base: [4, 0.4, 7], start: [-14, -14] };
// the scale (Vogin): the plate's middle in the front left corner (between the tilt table's place and the crate by the
// wall, left of the crate tower), its size (a wide robot fits), its top over the floor; the dial on a post off its
// front right corner, towards the camera
const SCALE = { at: [-19, 13], size: [7, 6], high: 0.25, dial: [-15, 9.6] };
// the braking straight (Hemlunin): the robot's start beside the ramp hill's side, looking at the left wall (−X), between
// the start pad and the taped loop; the let-go line across its way (x, from z to z) 12 units on – the starter is at full
// speed there even on Mars – leaving room for the longest slide (Mars, about 10 units) before the wall. It crosses the
// tilt table's place: the table is never out with it
const BRAKE = { start: [6, 3], line: { x: -8, z: [0, 6] } };
// the shade (Skugginn, only in the solar cell's lesson: src/sim/shade.js): a dark sail on four posts over the braking
// straight – its lesson's robot starts where the braking lesson's does and drives through it towards the left wall. The
// floor under the sail (x from … to, z from … to) has no light; the posts stand just outside it, `high` tall, so a robot
// driving through the middle passes between them. 10 units long: the solar car crawls through it in about 3 s, and
// has 10 units to stop past it before the wall. Like the let-go line, it shares its place with the tilt table, never
// out with it
const SHADE = { x: [-15, -5], z: [-1, 7], post: 0.6, high: 6 };
// the throwing corner (src/sim/throw.js): the ball rack by the ramp hill's side at the back of the hall, a little past
// the lane's end (knocked pins roll out before it) – a trough on a cabinet (its middle line x, from z … to z: the low
// front end towards the hall's middle, the high end at the back), how wide, its floor's height at the front, how steeply it rises to the back (radians), how
// high its rails stand over its floor, and the balls in it (they roll down to the front); three bins (their middles [x, z]) in a row
// against the back wall, the right one in front of the crate there and the left one beside the goal's net – how wide (from
// the middle to the outside of the wall), high and thick their walls are; the rings on the floor ([x, z, radius]): behind the lane's end, where a throw from beside the
// rack lands, straight ahead of the start pad, where his very first throw lands (the ring lights at once), and further
// in the taped loop. Nothing of it stands in a lane, a ramp's way down or a lesson's place (the rings are only light on
// the floor)
const RACK = { x: 7.9, z: [-12.6, -18.2], width: 1.4, floor: 1.2, slope: 0.08, rail: 0.5, balls: 6 };
const BINS = [[-4.2, -22.6], [-0.5, -22.6], [3.2, -22.6]];
const BIN = { r: 1.5, h: 2.3, wall: 0.2 };
// where the sharing lesson starts (src/learn/lessons/vinnur.js c10-share): a throw from the bins, a little turned to
// the middle one (so his first throw lands in it), left of the bowling pins – the robot's tail is clear of the pin at x 0.7; its balls lie in a heap behind it – the balls that miss
// come home to the heap, not to the rack – and `extra` more balls than the rack's six come out for it
const SHARING = { at: [-2.3, -9.3], yaw: Math.PI - 0.13, heap: [-2.3, -3.9], extra: 6 };
const RINGS = [[3.5, -16, 2.6], [-1, -4.4, 2.2], [-11, -10, 2.6]];
// where the throwing lessons start (chapter 6, src/learn/lessons/kastvelin.js): in line with the ring in the taped loop,
// facing it, a little more than one throw away – the first throw comes down short of it; clear of the crate tower
const AIMING = [-11, 8];
// the rolling marks (src/sim/roll.js): three marks up the ramp hill's back slope (z, low to high), a robot set on one
// lies along the slope facing down it, `lift` over it; the sand behind the slope's foot (to the back wall, the hill's
// width) slows what rolls on it by `slow` units/s each second – a free cart from the three marks comes to a stop 3, 5
// and 6 units past the foot (1, 2 and 3 squares), and a long robot still stops before the wall. The back slope is
// the roll's way: the front one runs into the domino hook; nothing of the throwing corner stands on it
const ROLL = { marks: [-15, -12, -9], lift: 0.1, slow: 25, end: -24.5 };
// the lesson seesaw (Vegasaltið, src/sim/seesaw.js, only in its lesson): its pivot stands in the taped loop's open floor, the plank lying
// across the hall (X); the robot waits out of the way, behind the camera
const BALANCE = { at: [-8, 0], pivot: 2.6, start: { pos: [-3, 0, 17], yaw: Math.PI } };
// the seesaw (Vegasalt): a wide plank (the starter is 6 across: room to drive on a little crooked) on a stand behind the pad, left of the garden, along the
// front wall – its middle [x, z], how long, wide and thick, how high its middle turns on the stand, how far its ends
// taper to a thin edge (toe: a robot's caster slides up onto the low end instead of bumping into it), how heavy, the
// seats along each half (one a unit; seat 1 nearest the middle) – and a weight under its low end (towards the garden,
// +X): with nobody on it that end always comes back down, so he can always drive on from the garden side; past the
// middle the robot outweighs it and the plank tips. The high end looks at the corner, with room to roll off
const SEESAW = { at: [-14, 20], length: 8, width: 9, thick: 0.3, high: 0.65, toe: 2, mass: 2, seats: 4, weight: 1.5 };
// the floor strips, 0.06 high (a wheel rolls straight on): ice in the back left corner (a robot driving in slides and
// spins), and a rubber mat where the seesaw's high end comes down (a robot rolling off it grips) – x and z from … to, and
// its grip, what it multiplies a tyre's grip by: ice slippery but still drivable (a robot let go slides about three
// times as far), rubber grippier than the floor. Clear of the goal's side, the scale's place and the corner's crate
const STRIPS = [
  { kind: 'ice', x: [-24.6, -15.4], z: [-24.6, -18.6], grip: 0.15 },
  { kind: 'rubber', x: [-24.6, -18.6], z: [16.2, 22.2], grip: 1.5 },
];
const STRIP_HIGH = 0.06;
// an ice strip laid over the braking straight's far end (chapter 8, Grip – only in its lesson, tools.grip): x and z from … to,
// its grip. Hannes lets the robot go (ICE_LET_GO: its front just on the ice, the same speed as at the floor's line) and it
// glides about three times as far as the floor's slide (2.8 units, let go at the let-go line x −8: it ends at x −10.8,
// clear of the ice) – 8 units, a good way short of the wall
const ICE_LANE = { kind: 'ice', x: [-25, -12.5], z: BRAKE.line.z, grip: 0.1 };
const ICE_LET_GO = ICE_LANE.x[1] - 0.8;
const SUN_DIR = new Vector3(30, -42, -16).normalize();   // the main light: from up high on the left, so shadows fall clearly

/** A static box for the physics world: { type: 'box', size: [w, h, d], pos: [x, y, z], rot: [x, y, z] (radians) }. */
const box = (size, pos, rot = [0, 0, 0]) => ({ type: 'box', size, pos, rot });

/**
 * The goal's fixed shapes: two posts and the crossbar at its mouth, and the net behind (back, sides and roof), so a
 * ball inside stays inside.
 */
function goalShapes() {
  const { x, line, half, height: h, depth, bar } = GOAL, back = line - depth, mid = line - depth / 2;
  return [
    ...[-1, 1].map(s => box([bar, h, bar], [x + s * half, h / 2, line])),
    box([2 * half + bar, bar, bar], [x, h + bar / 2, line]),
    box([2 * half, h, 0.2], [x, h / 2, back]),
    ...[-1, 1].map(s => box([0.2, h, depth], [x + s * half, h / 2, mid])),
    box([2 * half, 0.2, depth], [x, h, mid]),
  ];
}

/**
 * A static convex lump for the physics world: the smallest shape round the points ([x, y, z]), with the box round them
 * (size, pos) for the places that only ask where it stands in the way (clearSpot).
 */
function hull(points) {
  const lo = [0, 1, 2].map(k => Math.min(...points.map(p => p[k]))), hi = [0, 1, 2].map(k => Math.max(...points.map(p => p[k])));
  return { type: 'hull', points, size: hi.map((h, k) => h - lo[k]), pos: hi.map((h, k) => (h + lo[k]) / 2), rot: [0, 0, 0] };
}

/**
 * Cut a ramp's side profile ([z, y] points from the high-z foot to the low-z foot) into its convex runs: a run goes on
 * while the top only ever bends down (a hill, a lip), and a new one starts where the ground bends up again (a tail
 * below a steep drop). Neighbouring runs share the vertex where they meet.
 */
function convexRuns(profile) {
  const runs = [[profile[0], profile[1]]];
  for (let i = 2; i < profile.length; i++) {
    const [a, b, c] = profile.slice(i - 2, i + 1);
    const bendsDown = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) >= 0;
    if (bendsDown) runs[runs.length - 1].push(c); else runs.push([b, c]);
  }
  return runs;
}

/**
 * A ramp's physics shapes: each convex run of its profile as ONE solid lump across the ramp's width, from its top
 * face down to 1 unit under the floor. One piece, so a wheel crossing the crest never meets a seam where the next
 * piece's edge could catch it (B-083). A run that ends on the floor carries its top face on 1 unit further, under the
 * floor, so a wheel rolls onto it without a lip; a run that starts where another ends reaches back under that one, so
 * the two overlap and the join has no edge on top.
 */
function rampShapes(ramp) {
  const half = ramp.width / 2, under = 1;
  return convexRuns(ramp.profile).map((run, k, runs) => {
    const line = [...run], first = run[0], last = run.at(-1);
    if (first[1] === 0) line.unshift(carriedOn(run[1], first, under));
    else if (k > 0) line.unshift([(first[0] + runs[k - 1].at(-2)[0]) / 2, -under]);
    if (last[1] === 0) line.push(carriedOn(run.at(-2), last, under));
    const bottom = [line[0], line.at(-1)].map(([z]) => [z, -under]);
    return hull([...line, ...bottom].flatMap(([z, y]) => [[ramp.x - half, y, z], [ramp.x + half, y, z]]));
  });
}

/** The point `far` units further on than `to`, in the direction from `from` to `to` ([z, y] points). */
function carriedOn(from, to, far) {
  const len = Math.hypot(to[0] - from[0], to[1] - from[1]);
  return [to[0] + (to[0] - from[0]) / len * far, to[1] + (to[1] - from[1]) / len * far];
}

/** How high the ball rack's trough floor is at z (it rises from its front end to the back). */
const rackFloor = z => RACK.floor + (RACK.z[0] - z) * Math.tan(RACK.slope);

/**
 * The ball rack's fixed shapes: the cabinet, the sloped trough floor on it, a rail along each side, a stop at each end.
 */
function rackShapes() {
  const { x, z: [front, back], width, floor, slope, rail } = RACK, len = front - back, mid = (front + back) / 2, along = len / Math.cos(slope);
  const y = rackFloor(mid);
  return [
    box([width, floor - 0.2, len], [x, (floor - 0.2) / 2, mid]),
    box([width, 0.2, along], [x, y - 0.1, mid], [slope, 0, 0]),
    ...[-1, 1].map(s => box([0.2, rail + 0.2, along], [x + s * (width - 0.2) / 2, y + rail / 2 - 0.1, mid], [slope, 0, 0])),
    ...[[front - 0.1, floor], [back + 0.1, rackFloor(back)]].map(([z, h]) => box([width, rail + 0.4, 0.2], [x, h + rail / 2 - 0.2, z])),
  ];
}

/** A bin's fixed shapes: eight walls round its middle [x, z] (an octagon; the hall's floor is its floor). */
function binShapes([bx, bz]) {
  const { r, h, wall } = BIN, side = 2 * r * Math.tan(Math.PI / 8) + wall / 2;
  return Array.from({ length: 8 }, (_, k) => {
    const a = k * Math.PI / 4;
    return box([side, h, wall], [bx + Math.sin(a) * (r - wall / 2), h / 2, bz + Math.cos(a) * (r - wall / 2)], [0, a, 0]);
  });
}

/**
 * The throwing balls lying in the rack's trough, one touching the next up the slope from the front stop: each one's
 * middle stands its radius out from the trough's floor (along the floor's way up, tipped by the slope).
 */
function rackBalls() {
  const { r } = TOY.throwBall.shape, { slope } = RACK, z0 = RACK.z[0] - 0.2 - r;
  return Array.from({ length: RACK.balls }, (_, i) => {
    const z = z0 - i * 2 * r * Math.cos(slope), touch = z - r * Math.sin(slope);
    return toy('throwBall', [RACK.x, rackFloor(touch) + r * Math.cos(slope), z], 0, RAINBOW[(i * 3) % RAINBOW.length]);
  });
}

/**
 * Six more throwing balls for the sharing lesson (src/learn/lessons/vinnur.js): away from the hall like a prize (hidden,
 * out of the physics) until a lesson sets them out beside the robot – they go home to the rack's top end like the others.
 */
function shareBalls() {
  const at = rackBalls()[0].pos;   // (hidden, they wait on the rack's first ball's spot)
  return Array.from({ length: SHARING.extra }, (_, i) => ({ ...toy('throwBall', at, 0, RAINBOW[(i * 3 + 1) % RAINBOW.length]), prize: true }));
}

/**
 * How far the seesaw's plank is tipped when it rests on its low end (radians round the z axis; negative: the +X end
 * down): the low end's bottom corner (half a length out, half a thickness under its middle) touches the floor.
 */
function seesawTilt() {
  const { length: l, thick: t, high } = SEESAW;
  return Math.atan2(t, l) - Math.asin(high / Math.hypot(l / 2, t / 2));
}

/** A point [x, y, z] of the level plank (from its middle), turned by the plank's resting tilt. */
function tipped([x, y, z]) {
  const a = seesawTilt();
  return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), z];
}

/**
 * The seesaw's plank as a toy on a hinge (src/sim/world.js addLoose): its shape is a slab whose top is shorter than its
 * bottom (the ends taper to a thin edge), drawn in the pose it rests in – tipped onto its low end – so putting it back
 * in its place (yaw 0) puts it back resting; it turns round the z axis through its middle, and the weight hangs under
 * its low end. `plank` tells the picture its size (src/scenes/hall-toys.js).
 */
function seesaw() {
  const { at: [x, z], length: l, width: w, thick: t, toe, high, mass, weight } = SEESAW;
  const corners = [[l / 2, -t / 2], [l / 2 - toe, t / 2]];
  const points = corners.flatMap(([cx, cy]) => [-1, 1].flatMap(sx => [-1, 1].map(sz => tipped([sx * cx, cy, sz * w / 2]))));
  return {
    kind: 'seesaw', shape: { type: 'hull', points }, pos: [x, high, z], yaw: 0, paint: 'sapphire', mass, friction: 0.9, damping: 0.4,
    hinge: { axis: [0, 0, 1], weight, at: tipped([l / 2 - 1, -t / 2, 0]) },
    plank: { length: l, width: w, thick: t, toe, tilt: seesawTilt(), seats: SEESAW.seats },
  };
}

/**
 * The seesaw's stand, as a fixed shape (its picture: src/scenes/playground.js): a block under the plank's middle, a
 * little lower than the plank's underside even when it is fully tipped (a robot under the plank bumps it).
 */
function seesawStand() {
  const { at: [x, z], width, thick, high } = SEESAW, h = high - thick / 2 - 0.1;
  return box([0.7, h, width - 0.8], [x, h / 2, z]);
}

/** A floor strip as a fixed shape with its own grip: a slab STRIP_HIGH over the floor (and as deep under it). */
const stripShape = ({ x, z, grip }) => ({ ...box([x[1] - x[0], 2 * STRIP_HIGH, z[1] - z[0]], [(x[0] + x[1]) / 2, 0, (z[0] + z[1]) / 2]), grip });
/** The playground's floor strips as fixed shapes. */
const stripShapes = () => STRIPS.map(stripShape);

/** Every fixed physics shape of the hall: floor, hall walls, low walls, the ramp hill, the jump ramp, the goal, the ball rack and the bins, the seesaw's stand and the floor strips. */
function staticShapes() {
  const R = ROOM.half, H = HALF + WALL.t / 2, L = 2 * HALF + 2 * WALL.t;
  return [
    box([2 * R, 1, 2 * R], [0, -0.5, 0]),                                                    // floor (top at y = 0)
    box([2 * R, ROOM.height, 1], [0, ROOM.height / 2, -R - 0.5]), box([2 * R, ROOM.height, 1], [0, ROOM.height / 2, R + 0.5]),
    box([1, ROOM.height, 2 * R], [-R - 0.5, ROOM.height / 2, 0]), box([1, ROOM.height, 2 * R], [R + 0.5, ROOM.height / 2, 0]),
    box([L, WALL.h, WALL.t], [0, WALL.h / 2, -H]), box([L, WALL.h, WALL.t], [0, WALL.h / 2, H]),
    box([WALL.t, WALL.h, L], [-H, WALL.h / 2, 0]), box([WALL.t, WALL.h, L], [H, WALL.h / 2, 0]),
    ...goalShapes(), ...rackShapes(), ...BINS.flatMap(binShapes), seesawStand(), ...stripShapes(), ...rampShapes(RAMP), ...rampShapes(KICKER),
  ];
}

/** One toy of a kind (see TOY) with its middle at (x, y, z), turned by yaw, in a gem colour. */
const toy = (kind, [x, y, z], yaw = 0, paint = 'pearl') => ({ kind, ...TOY[kind], pos: [x, y, z], yaw, paint });

/** The bowling pins: a triangle of rows (1, 2, 3, 4 pins) pointing at the start pad, each pin standing on its base. */
function pins() {
  const out = [], [hx, hz] = PINS.head, h = PINS.height;
  for (let row = 0; row < PINS.rows; row++) {
    for (let k = 0; k <= row; k++) out.push(toy('pin', [hx + (k - row / 2) * PINS.gap, h / 2, hz - row * PINS.gap * 0.866]));
  }
  return out;
}

/** The dominoes, evenly spaced along an arc, each turned so it falls along the row; rainbow colours. */
function dominoes() {
  const { centre: [cx, cz], r, from, to, count } = DOMINOES, h = TOY.domino.shape.size[1];
  return Array.from({ length: count }, (_, i) => {
    const a = from + (to - from) * i / (count - 1);
    return toy('domino', [cx + r * Math.cos(a), h / 2, cz + r * Math.sin(a)], -a, RAINBOW[i % RAINBOW.length]);
  });
}

/**
 * The stopwatch's course with its finish line across the hall at `z`: { z, x: [from, to] – the line's ends, clock: [x, z]
 * – the stopwatch's stand at its right end, statics – the stand's physics box (there only while the stopwatch is out:
 * src/scenes/testdrive.js), start – where the robot starts while the stopwatch is out, near – a line lies at least this
 * far (units) ahead of the robot's front, far – and no further on than this z }.
 * @param {number} z
 */
export function courseAt(z) {
  return {
    z, x: FINISH.x, clock: [FINISH.clock, z], statics: [box([2.4, 5.2, 1.4], [FINISH.clock, 2.6, z])],
    start: { pos: [FINISH.start[0], 0, FINISH.start[1]], yaw: Math.PI }, near: FINISH.near, far: FINISH.far,
  };
}

/**
 * The shade's corner posts: [x, z] each, half a post outside the dark floor's corners (a robot driving through the
 * middle passes between them).
 * @returns {[number, number][]}
 */
const shadePosts = () => SHADE.x.flatMap(x => SHADE.z.map(z => /** @type {[number, number]} */ ([
  x + Math.sign(x - (SHADE.x[0] + SHADE.x[1]) / 2) * SHADE.post, z + Math.sign(z - (SHADE.z[0] + SHADE.z[1]) / 2) * SHADE.post])));

/** The rolling marks' layout (see ROLL): where the marks stand on the hill's back slope, the foot and the sand behind it. */
function rollLayout() {
  const [[top, high], [foot, low]] = [RAMP.profile[2], RAMP.profile[3]], rise = (high - low) / (top - foot);   // (the back slope: z and height at its top and its foot)
  return {
    x: RAMP.x, yaw: Math.PI, pitch: Math.atan(rise), lift: ROLL.lift, foot, slow: ROLL.slow,
    marks: ROLL.marks.map(z => ({ z, y: low + (z - foot) * rise })),
    sand: { x: [RAMP.x - RAMP.width / 2, RAMP.x + RAMP.width / 2], z: [foot, ROLL.end] },
  };
}

// the loose toys, in a fixed order (their pictures follow the same order)
const TOYS = [
  ...pins(), ...dominoes(), ...CRATES.map(([x, y, z, paint]) => toy('crate', [x, y, z], 0, paint)),
  toy('ball', [BALL[0], TOY.ball.shape.r, BALL[1]]),
  toy('heavyBall', [BOWL[0], TOY.heavyBall.shape.r, BOWL[1]]),   // (new toys go after the ones before, so those keep their places)
  ...rackBalls(),
  seesaw(),
  ...shareBalls(),
];
const STATICS = staticShapes();

// what he can add to the hall in Brautasmiðja (src/sim/arrange.js): crates, pins, beach balls and cones are spare loose toys
// that wait out of the physics (how many of each: the most he can have – the hall's load decides how many it holds at
// his quality tier), a small ramp and a low wall are fixed shapes made when he adds one, and a bin (with the throwing corner's walls) or a floor ring
// are throwing targets that count the balls that land in them like the corner's own. A spare lies in the table of
// props after the hall's own, each one a prop of its own (new-crate-1 …)
const SPARE_TOYS_OF = { crate: 20, pin: 20, ball: 8, cone: 20 };
const SPARE_FIXED_OF = { ramp: 6, wall: 8, bin: 4, ring: 6 };
const SPARE_RING = { r: 2 };                       // the floor ring he adds: as wide as two squares across (the hall's own are 2.2–2.6 in radius)
const WEDGE = { x: 0, width: 4, profile: [[3, 0], [-1.2, 1.2], [-1.8, 0]], side: 0x2a8cff, arrows: 0xffb020 };   // the small ramp he adds: a gentle way up, a short drop
const LOW_WALL = [6, 1.2, 0.8];                    // the low wall he adds: long, low enough to drive over with big wheels, never over a robot's head
const SPARE_HEIGHT = { crate: 1, pin: PINS.height / 2, ball: TOY.ball.shape.r, cone: 0.8 };   // how high each kind's middle stands on the floor
const SPARE_TOYS = Object.entries(SPARE_TOYS_OF).flatMap(([kind, count]) => Array.from({ length: count }, (_, k) => toy(kind, [0, SPARE_HEIGHT[kind], 0], 0, kind === 'crate' ? RAINBOW[k % RAINBOW.length] : 'pearl')));
/** The spare props he can add: each a spare loose toy (its place in SPARE_TOYS, after the hall's own toys) or fixed shapes. */
function spareProps() {
  let next = TOYS.length;
  const toys = Object.entries(SPARE_TOYS_OF).flatMap(([kind, count]) => Array.from({ length: count }, (_, k) => ({ id: `new-${kind}-${k + 1}`, kind, toys: [next++] })));
  // (a bin has the corner's walls and counts its balls; a ring is a mark on the floor with no body: the two are throwing targets)
  const made = {
    ramp: { shapes: rampShapes(WEDGE) }, wall: { shapes: [box(LOW_WALL, [0, LOW_WALL[1] / 2, 0])] },
    bin: { shapes: binShapes([0, 0]), target: { r: BIN.r, h: BIN.h, wall: BIN.wall } }, ring: { target: SPARE_RING },
  };
  return [...toys, ...Object.entries(SPARE_FIXED_OF).flatMap(([kind, count]) => Array.from({ length: count }, (_, k) => ({ id: `new-${kind}-${k + 1}`, kind, ...made[kind] })))];
}

/** The places in TOYS of the toys of a kind. */
const toysOf = kind => TOYS.flatMap((t, i) => (t.kind === kind ? [i] : []));

/**
 * Brautasmiðja (D-155, src/sim/arrange.js): the props he may move, turn and take away – each the toys (their places in
 * TOYS) and fixed shapes (in STATICS: the jump ramp's, the last ones) it is made of – and the floor they keep clear of
 * ({ x: [from, to], z: [from, to] } each): the start pad, the heavy ball's spot, the garden, the seesaw and the floor
 * strips, the goal, the Geysir, the ramp hill, the ball rack and the bins, and the measuring tools' places (the tilt
 * table, the scale and its dial, the drop tower, the stopwatch's stand: he may put them out in free play). The lessons'
 * own places (the braking straight, the shade) are free: a lesson sets out the hall as built.
 */
function arrangeLayout() {
  const crates = toysOf('crate'), jump = rampShapes(KICKER).length;
  /** A floor box from its middle [x, z] and half size [x, z]. */
  const around = ([x, z], [hx, hz]) => ({ x: [x - hx, x + hx], z: [z - hz, z + hz] });
  const rack = { x: [RACK.x - RACK.width / 2 - 0.5, RACK.x + RACK.width / 2 + 0.5], z: [RACK.z[1] - 0.5, RACK.z[0] + 0.5] };
  return {
    props: [
      { id: 'tower', kind: 'tower', toys: crates.slice(0, 4) },
      { id: 'crate-corner', kind: 'crate', toys: [crates[4]] },
      { id: 'crate-back', kind: 'crate', toys: [crates[5]] },
      { id: 'pins', kind: 'pins', toys: toysOf('pin') },
      { id: 'dominoes', kind: 'dominoes', toys: toysOf('domino') },
      { id: 'ball', kind: 'ball', toys: toysOf('ball') },
      { id: 'jump', kind: 'jump', statics: Array.from({ length: jump }, (_, k) => STATICS.length - jump + k) },
    ],
    blocked: [
      around(PAD.centre, [PAD.half, PAD.half]),
      around(BOWL, [TOY.heavyBall.shape.r, TOY.heavyBall.shape.r]),
      around(BED.centre, BED.half),
      around(SEESAW.at, [SEESAW.length / 2, SEESAW.width / 2]),
      ...STRIPS.map(({ x, z }) => ({ x, z })),
      { x: [GOAL.x - GOAL.half - GOAL.bar, GOAL.x + GOAL.half + GOAL.bar], z: [GOAL.line - GOAL.depth, GOAL.line + GOAL.bar] },
      around(GEYSIR.centre, [GEYSIR.r, GEYSIR.r]),
      { x: [RAMP.x - RAMP.width / 2, RAMP.x + RAMP.width / 2], z: [RAMP.profile.at(-1)[0], RAMP.profile[0][0]] },
      rack,
      ...BINS.map(at => around(at, [BIN.r, BIN.r])),
      { x: [TABLE.hinge[0] - TABLE.width, TABLE.hinge[0]], z: [TABLE.hinge[1] - TABLE.depth / 2, TABLE.hinge[1] + TABLE.depth / 2] },
      around(SCALE.at, [SCALE.size[0] / 2, SCALE.size[1] / 2]), around(SCALE.dial, [0.5, 0.5]),
      around(TOWER.at, [TOWER.base[0] / 2, TOWER.base[2] / 2]),
      around([FINISH.clock, FINISH.z], [1.2, 0.7]),
    ],
    spares: spareProps(),
  };
}

/** The hall's layout for the game, also usable without drawing anything (tests, physics). */
export const LAYOUT = {
  statics: STATICS,
  // on the start pad, facing into the hall (−Z); a robot too big for it starts on the nearest clear spot within the area
  spawn: { pos: [PAD.centre[0], 0, PAD.centre[1]], yaw: Math.PI, area: HALF },
  toys: TOYS,                // the loose toys, in a fixed order (their pictures follow the same order)
  spares: SPARE_TOYS,        // the toys he can add in Brautasmiðja: their pictures follow the toys' (src/sim/arrange.js)
  arrange: arrangeLayout(),  // what he may move in Brautasmiðja, and the floor it keeps clear of (src/sim/arrange.js)
  // the space inside the net: the ball's middle in here is a goal
  goal: { min: [GOAL.x - GOAL.half, 0, GOAL.line - GOAL.depth], max: [GOAL.x + GOAL.half, GOAL.height, GOAL.line - 0.6] },
  geysir: GEYSIR,
  tape: TAPE,                // the taped line on the floor (a lesson's crate is delivered onto it: src/learn/checks.js)
  // the stopwatch's course: its finish line (see courseAt) at z −15 – a lesson may lay it elsewhere (courseAt)
  finish: courseAt(FINISH.z),
  // the bowling lane: where a bowling lesson's robot starts (Keiluhöllin, src/learn/lessons/keiluhollin.js) – at the head of
  // the lane, just right of the pad, looking straight down it at the head pin
  lane: { start: { pos: [LANE.x, 0, PAD.centre[1]], yaw: Math.PI } },
  // the sharing lesson's start, and where the heap of its balls lies (the height balls dropped there fall from)
  sharing: { start: { pos: [SHARING.at[0], 0, SHARING.at[1]], yaw: SHARING.yaw }, heap: [SHARING.heap[0], 2.6, SHARING.heap[1]] },
  garden: {
    centre: BED.centre, half: BED.half,
    flowers: BED.flowers.map(([x, z]) => /** @type {[number, number]} */ ([BED.centre[0] + x, BED.centre[1] + z])),
    start: { pos: [BED.centre[0], 0, 11], yaw: 0 },
  },
  // the tilt table (src/sim/tilt.js): while it is out the robot starts on it (tableSpot), and "start again" puts it there
  table: TABLE,
  // the drop tower (src/sim/drop.js) and the scale (src/sim/scale.js): while one is out the robot starts by the tower
  // (facing it) or on the scale (scaleSpot)
  drop: { ...TOWER, start: { pos: [TOWER.start[0], 0, TOWER.start[1]], yaw: -Math.PI / 2 } },
  scale: SCALE,
  // the jump ramp: where a jumping lesson's robot starts (Tunglstökk) – at the far end of the amber arrows, looking
  // straight up the ramp – and its lip, the far edge of its flat top (a line across the hall at z, y high, from x to x),
  // where the jump tape measures from (src/sim/jump.js)
  kicker: {
    start: { pos: [KICKER.x, 0, RUNUP.to], yaw: Math.PI },
    lip: { z: KICKER.profile[2][0], y: KICKER.profile[2][1], x: [KICKER.x - KICKER.width / 2, KICKER.x + KICKER.width / 2] },
  },
  // the braking straight: where its lesson's robot starts (beside the ramp hill, looking along it to the left wall) and the
  // let-go line across it (src/sim/brake.js)
  brake: { start: { pos: [BRAKE.start[0], 0, BRAKE.start[1]], yaw: -Math.PI / 2 }, line: BRAKE.line },
  // the ice over the braking straight (src/sim/brake.js lets a robot go there; src/scenes/testdrive.js adds its shape while the
  // grip tool is out): the strip as the playground has them, how high it stands, and where Hannes lets the ice lesson's
  // robot go (x)
  gripLane: { strips: [ICE_LANE], high: STRIP_HIGH, letGo: ICE_LET_GO, statics: [stripShape(ICE_LANE)] },
  // the hill's foot, where the hill lesson's robot starts (chapter 8, Brekkan): in front of the ramp hill's middle, looking up
  // its front slope, clear of the domino hook; the crates it pushes stand on the floor in front of it
  climb: { start: { pos: [RAMP.x, 0, 12.4], yaw: Math.PI } },
  // the shade (src/sim/shade.js): where its lesson's robot starts (the braking straight's start), the dark floor under
  // the sail (x and z from … to), its four posts ([x, z]), their height and their physics boxes (there only while the
  // shade is out: src/scenes/testdrive.js)
  shade: {
    start: { pos: [BRAKE.start[0], 0, BRAKE.start[1]], yaw: -Math.PI / 2 }, x: SHADE.x, z: SHADE.z, posts: shadePosts(), high: SHADE.high,
    statics: shadePosts().map(([x, z]) => box([SHADE.post, SHADE.high, SHADE.post], [x, SHADE.high / 2, z])),
  },
  // the flat top of the ramp hill ([x, z] corners) and how high it is; the start pad (middle [x, z], half its width):
  // where the hall sees a robot up on the hill, or a crate pushed onto the pad (src/sim/feats.js)
  hill: { min: [RAMP.x - RAMP.width / 2, RAMP.profile[2][0]], max: [RAMP.x + RAMP.width / 2, RAMP.profile[1][0]], height: RAMP.profile[1][1] },
  pad: PAD,
  // the rolling marks (src/sim/roll.js): the hill's middle line x, the way a robot set on a mark faces (down the back
  // slope) and how far it is tipped (the slope's angle), the marks (z, and the slope's height there), how far over the
  // slope a robot is set, the slope's foot (where the tape starts), the sand (x and z from … to) and how fast it slows
  roll: rollLayout(),
  // the throwing corner (src/sim/throw.js; its picture src/scenes/range.js): the ball rack – where a ball comes home (over
  // its high end, it rolls down behind the others), its floor space (x and z from … to), its shape (RACK) – the floor
  // rings and the bins, and where a throwing lesson's robot starts (AIMING)
  throwing: {
    rack: {
      ...RACK, home: [RACK.x, rackFloor(RACK.z[1]) + 1.4, RACK.z[1] + 0.6],
      min: [RACK.x - RACK.width / 2 - 0.5, RACK.z[1] - 0.5], max: [RACK.x + RACK.width / 2 + 0.5, RACK.z[0] + 0.5],
    },
    rings: RINGS.map(([x, z, r]) => ({ at: [x, z], r })),
    bins: BINS.map(at => ({ at, ...BIN })),
    start: { pos: [AIMING[0], 0, AIMING[1]], yaw: Math.PI },
  },
  // the lesson seesaw (src/sim/seesaw.js): where its pivot stands and how high, and where its lesson's robot starts
  balance: BALANCE,
  // the playground: the seesaw (its stand's middle [x, z], its size and how high it turns; where a robot drives on from
  // the garden side, facing the plank's low end) and the floor strips ({ kind, x, z, grip } each, how high they are)
  playground: {
    seesaw: { ...SEESAW, start: { pos: [SEESAW.at[0] + SEESAW.length / 2 + 5, 0, SEESAW.at[1]], yaw: -Math.PI / 2 } },
    strips: STRIPS, high: STRIP_HIGH,
  },
};


/** Put a mesh at (x, y, z) and return it, so a piece reads as one line. */
const at = (m, x, y, z) => { m.position.set(x, y, z); return m; };

/** A rounded box for the hall's big, far-away parts (walls, ceiling, door …): one-step rounding, few triangles. */
const far = (w, h, d, material, bevel) => roundBox(w, h, d, material, bevel, 1);

/** Yellow-black hazard stripes: one stripe pair every `period` units of `along` (a coordinate across the stripes). */
const hazard = (along, period) => mix(color(0x15171a), color(0xf2b020), ink(abs(fract(along.div(period)).sub(0.5)), 0.25));

/** Signed distance from p to a rounded rectangle (negative inside): centre c, half size b, corner radius r. */
const roundRect = (p, c, b, r) => {
  const q = abs(p.sub(vec2(...c))).sub(vec2(...b)).add(r);
  return length(max(q, 0)).add(min(max(q.x, q.y), 0)).sub(r);
};

/**
 * What the floor draws of Brautasmiðja (src/sim/arrange.js), set from the game without a new shader: where the pins'
 * spots and the jump ramp's run-up arrows are (they go with their props – each prop's middle `at`, its turn as [cos, sin],
 * `shown` 0 when he took it away; `pivot` its middle at home), how much the squares glow while he arranges (grid, 0–1)
 * and the box marked on the floor round the prop he picked or drags (its middle, half its size, its colour, how much it
 * shows). table = the props (propTable).
 */
function floorUniforms(table) {
  /** Prop id's place on the floor, at home. */
  const prop = id => {
    const { pivot } = table.find(e => e.id === id);
    return { pivot, at: uniform(new Vector2(...pivot)), turn: uniform(new Vector2(1, 0)), shown: uniform(1) };
  };
  return {
    pins: prop('pins'), jump: prop('jump'), grid: uniform(0),
    mark: { at: uniform(new Vector2()), half: uniform(new Vector2(1, 1)), tint: uniform(new Color(0x3fd8ff)), shown: uniform(0) },
  };
}

/**
 * A floor point p (xz) as it lies from a prop he may have moved (u: its floor uniforms) – the point the same distance
 * from the prop's middle at home, turned back – so what the floor draws of it moves and turns with it.
 */
function fromProp(p, u) {
  const d = p.sub(u.at), c = u.turn.x, s = u.turn.y;
  return vec2(d.x.mul(c).sub(d.y.mul(s)), d.x.mul(s).add(d.y.mul(c))).add(vec2(...u.pivot));
}

/**
 * The floor: a light, glossy resin floor with crisp square lines (thicker blue ones every 5 squares), the black
 * taped line loop, the glowing start pad with arrows, the bowling lane (maple boards, aiming arrows, a spot under
 * every pin), amber arrows to the jump ramp and white lines in front of the goal; outside the low walls a dark
 * walkway with a hazard band. All drawn by the shader from the world position: no textures, sharp at any distance.
 * u = its Brautasmiðja uniforms (floorUniforms): the pins' spots and the run-up go with their props; while he arranges
 * the squares glow cyan and the prop he picked has a glowing box round it.
 */
function floorMaterial(u) {
  const p = positionWorld.xz, pinsAt = fromProp(p, u.pins), jumpAt = fromProp(p, u.jump);
  const mottle = mx_fractal_noise_float(vec3(p.mul(0.06), 0), 3).mul(0.5).add(0.5);
  const inside = step(abs(p.x), HALF).mul(step(abs(p.z), HALF));

  // the squares: thin dark lines at odd numbers, a thicker blue line every 5 squares (at ±5, ±15, ±25)
  const minor = toLine(p, 2, 1), major = toLine(p, 10, 5);
  const fade = smoothstep(0.6, 0.15, max(fwidth(p.x), fwidth(p.y)));            // far away the thin lines fade (no flicker)
  const thin = max(ink(minor.x, 0.045), ink(minor.y, 0.045)).mul(fade.mul(0.75).add(0.25));
  const thick = max(ink(major.x, 0.09), ink(major.y, 0.09));

  const tape = ink(abs(roundRect(p, TAPE.centre, TAPE.half, TAPE.round)), TAPE.width / 2);

  // start pad: a glowing cyan frame and two arrows pointing the way the robot starts (−Z)
  const local = p.sub(vec2(...PAD.centre));
  const frame = ink(abs(roundRect(p, PAD.centre, [PAD.half, PAD.half], 0.4)), 0.11);
  /** One arrow head (a V pointing to −Z) with its tip at z0 from the pad's middle. */
  const chevron = z0 => ink(abs(local.y.sub(z0).sub(abs(local.x))), 0.18).mul(step(abs(local.x), 1.4));
  const arrows = max(chevron(-2.2), chevron(-1.0));
  const padArea = step(abs(local.x), PAD.half).mul(step(abs(local.y), PAD.half));

  // the bowling lane: glossy maple boards between dark gutters, five red aiming arrows and a dark spot under every pin
  const lx = p.x.sub(LANE.x);
  const onLane = step(abs(lx), LANE.half).mul(step(LANE.to, p.y)).mul(step(p.y, LANE.from));
  const gutter = step(LANE.half - 0.45, abs(lx));
  const boards = ink(toLine(lx, 0.5, 0.25), 0.02);
  /** A small arrow head on the lane pointing to the pins, its tip at (lane x ox, z 0). */
  const aim = ox => step(0, p.y).mul(step(p.y, 1)).mul(step(abs(lx.sub(ox)), p.y.mul(0.3)));
  const arrowsOnLane = [-2, -1, 0, 1, 2].map(aim).reduce((a, b) => max(a, b));
  const spots = pins().map(({ pos: [x, , z] }) => ink(length(pinsAt.sub(vec2(x, z))), 0.3)).reduce((a, b) => max(a, b)).mul(u.pins.shown);
  const maple = mix(mix(mix(color(0xe3b06c), color(0xcf9550), mottle), color(0x9c6a35), boards.mul(0.5)), color(0x23272c), gutter);
  const laneTop = mix(maple, color(0xd3123f), arrowsOnLane);

  // the run-up to the jump ramp: three big amber arrow heads pointing at it
  const kx = abs(jumpAt.x.sub(KICKER.x));
  /** One arrow head (a V pointing to −Z) with its tip at z0 on the jump ramp's middle line. */
  const runArrow = z0 => ink(abs(jumpAt.y.sub(z0).sub(kx.mul(0.8))), 0.22).mul(step(kx, 2));
  const runUp = [0, 1, 2].map(i => runArrow(RUNUP.from + i * (RUNUP.to - RUNUP.from) / 2)).reduce((a, b) => max(a, b)).mul(u.jump.shown);

  // Brautasmiðja: the squares glow cyan, and the picked prop's box (a soft fill and a bright rim, rounded)
  const box = abs(p.sub(u.mark.at)).sub(u.mark.half).add(0.3), edgeOf = length(max(box, 0)).add(min(max(box.x, box.y), 0)).sub(0.3);
  const mark = max(ink(abs(edgeOf), 0.12), step(edgeOf, 0).mul(0.35)).mul(u.mark.shown);
  const glowGrid = max(thin, thick).mul(u.grid);

  // in front of the goal: a white box line from post to post and out towards the ball
  const goalBox = ink(abs(roundRect(p, [GOAL.x, GOAL.line + 2.5], [GOAL.half + 2, 2.5], 0.05)), 0.07);

  // outside: dark walkway with yellow-black hazard stripes along the low walls
  const edge = max(abs(p.x), abs(p.y)).sub(HALF);
  const hazardBand = step(WALL.t + 0.4, edge).mul(step(edge, WALL.t + 1.6));

  const resin = mix(color(0xaab1ba), color(0xbec5cc), mottle);
  const lines = mix(resin, color(0x3a4553), thin);
  const grid = mix(mix(lines, color(0x2672b4), thick), color(0x16304a), padArea.mul(0.12));
  let driving = mix(mix(grid, color(0x0d0f12), tape), laneTop, onLane);
  driving = mix(driving, color(0x5a3a1e), spots.mul(0.8));     // (the pins' spots go with the pins, on or off the lane)
  driving = mix(mix(driving, color(0xffb020), runUp), color(0xf2f4f6), goalBox);
  driving = mix(driving, color(0x35d6ff), max(frame, arrows.mul(0.8)));
  driving = mix(mix(driving, color(0x7fe8ff), glowGrid), u.mark.tint, mark);
  const walkway = mix(mix(color(0x2a2e34), color(0x353a41), mottle), hazard(p.x.add(p.y), 2.4), hazardBand);

  const m = new MeshStandardNodeMaterial();
  m.colorNode = mix(walkway, driving, inside);
  const resinRough = mix(mottle.mul(0.08).add(0.16), float(0.6), max(tape, thin.mul(0.5)));
  m.roughnessNode = mix(float(0.55), mix(resinRough, float(0.12), onLane), inside);   // the lane is polished
  m.metalnessNode = inside.mul(float(0.2).sub(max(tape, onLane).mul(0.2)));       // a faint metallic sheen: the floor reflects (SSR)
  const pulse = sin(time.mul(2)).mul(0.25).add(0.75);                            // the start pad breathes gently
  m.emissiveNode = color(0x2fc8ff).mul(max(frame, arrows.mul(0.6)).mul(inside).mul(pulse).mul(1.4))
    .add(color(0xff9a10).mul(runUp.mul(0.5)))
    .add(color(0x2fc8ff).mul(glowGrid.mul(inside).mul(0.9))).add(u.mark.tint.mul(mark.mul(pulse).mul(1.6)));
  return m;
}

/**
 * The hall walls: a dark steel skirting, an amber measuring band with a tick every square, big light-grey panels
 * with thin seams, and a dark band at the top.
 */
function wallMaterial() {
  const y = positionWorld.y, along = positionWorld.x.add(positionWorld.z);
  const seams = max(ink(toLine(along, 8, 0), 0.05), ink(toLine(y, 6.5, 4), 0.05));
  const panelId = mx_noise_float(vec3(along.div(8).floor(), y.sub(4).div(6.5).floor(), 0.5));
  const panels = mix(color(0xd2d7dd), color(0xe3e7ec), panelId.mul(0.5).add(0.5));
  const tick = ink(toLine(along, 2, 0), 0.06).mul(step(y, 3.55)).max(ink(toLine(along, 10, 0), 0.08));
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
 * A ramp's material: candy paint on the sides (ramp.side); on top a dark steel deck with grip grooves across it and
 * hazard-stripe edges, so it is easy to see where the ramp is and where it ends. With ramp.arrows (a colour) glowing
 * arrow heads run up the side he drives up (towards −Z).
 */
function rampMaterial(ramp) {
  // (drawn from the ramp's own shape, which is made where it stands in the hall as built: the jump ramp he moves or turns
  // in Brautasmiðja keeps its look)
  const top = smoothstep(0.6, 0.8, normalLocal.y);
  const grooves = ink(toLine(positionLocal.z, 0.8, 0), 0.09);
  const edge = step(ramp.width / 2 - 0.9, abs(positionLocal.x.sub(ramp.x)));
  const deck = mix(mix(color(0x4a5159), color(0x23272c), grooves), hazard(positionLocal.x.add(positionLocal.z), 1.6), edge);
  const m = new MeshPhysicalNodeMaterial({ clearcoatRoughness: 0.05 });
  m.colorNode = mix(color(ramp.side), deck, top);
  m.metalnessNode = mix(float(0.35), float(0.7).sub(edge.mul(0.4)), top);
  m.roughnessNode = mix(float(0.3), float(0.38).add(grooves.mul(0.3)), top);
  m.clearcoatNode = mix(float(1), float(0.15), top);
  if (ramp.arrows) {
    const across = abs(positionLocal.x.sub(ramp.x));
    const v = abs(fract(positionLocal.z.sub(across.mul(0.7)).div(1.6)).sub(0.5)).mul(1.6);    // V shapes pointing to −Z
    const arrows = ink(v, 0.2).mul(step(across, ramp.width / 2 - 1.2)).mul(step(0.1, normalLocal.z)).mul(top);
    m.emissiveNode = color(ramp.arrows).mul(arrows.mul(1.8));
  }
  return m;
}

/** A ramp (the hill, the jump ramp) as one chunky bevelled block: its side profile pushed out across its width. */
function ramp(r) {
  const bevel = 0.25, { profile } = r, n = profile.length;
  /** The slope from `top` down through `foot`, continued to 1 unit under the floor (the floor hides that part). */
  const under = (foot, top) => [foot[0] + (foot[0] - top[0]) / (top[1] - foot[1]), -1];
  const outline = [under(profile[0], profile[1]), ...profile, under(profile[n - 1], profile[n - 2])];
  const shape = new Shape(outline.map(([z, y]) => ({ x: -z, y })));              // shape x = −world z (see rotateY below)
  const geometry = new ExtrudeGeometry(shape, {
    depth: r.width - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 4,
  });
  geometry.rotateY(Math.PI / 2);                                                // the push direction becomes world x
  geometry.translate(r.x - r.width / 2 + bevel, 0, 0);
  const m = new Mesh(geometry, rampMaterial(r));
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

/** The low wall he adds, standing on its middle: candy-blue sides, yellow-black hazard stripes along its top (so a robot sees how low it is). */
function lowWallLook() {
  const top = smoothstep(0.6, 0.8, normalLocal.y);
  const m = new MeshPhysicalNodeMaterial({ clearcoatRoughness: 0.05, clearcoat: 1, metalness: 0.3, roughness: 0.3 });
  m.colorNode = mix(color(GEMS.sapphire), hazard(positionLocal.x, 1.2), top);
  const wall = at(roundBox(...LOW_WALL, m, 0.25, 3), 0, LOW_WALL[1] / 2, 0), look = new Group();
  wall.castShadow = wall.receiveShadow = true;
  look.add(wall);
  return look;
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
  const groove = ink(toLine(positionWorld.y, 0.9, 0), 0.08);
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

/**
 * Build the test hall (in turn, see gfx/line.js). Needs the started renderer (to capture the hall into the environment map).
 * Returns { scene, sun, view, update, statics, spawn, toys, goal, geysir, garden, lawn, lawnLooks, toyLooks, fx, ink, hidden, relight, propLooks }:
 * lawn = the garden's grass and flowers as they are now (src/sim/garden.js; LAYOUT.garden is where the garden lies), lawnLooks
 * their picture (garden.js); statics, spawn, toys, goal
 * and geysir are LAYOUT's (the game puts the toys in the physics world); toyLooks draws the loose toys where their
 * bodies are (put(i, matrix), flush()); fx.goal() and fx.geysir() play the goal's light burst and the eruption,
 * fx.sparks(point) and fx.puff(point) the sparks and smoke of a tripped fuse, fx.fizz(point) and fx.glow(i, point, level)
 * a part running hot (src/gfx/overload.js), fx.prize() the sparkles where a prize he has won lands, fx.hit(kind, i) a
 * thrown ball's hit on a floor ring or a bin (it flashes and sparkles: src/scenes/range.js), fx.trail the last throws'
 * trail of dots (src/scenes/range.js); ink = what pen arms draw on the floor (src/gfx/ink.js: it stays until "start
 * again"); hidden = things hidden now that show later (made ready ahead: main.js);
 * relight(renderer) captures the hall again (after the graphics were lost); propLooks = what Brautasmiðja shows of the hall (see below).
 */
export async function createHall(renderer) {
  const scene = new Scene();
  scene.background = new Color(0x15181c);
  const table = propTable(LAYOUT), onFloor = floorUniforms(table);
  const floor = new Mesh(new PlaneGeometry(2 * ROOM.half, 2 * ROOM.half), floorMaterial(onFloor));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  // the jump ramp is a prop he may move and turn (Brautasmiðja): its shape is made where it stands at home, and it turns
  // round its middle there (the group stands on its middle; the shape inside is set back by as much)
  const jumpEntry = table.find(e => e.id === 'jump'), jump = new Group(), jumpRamp = ramp(KICKER);
  jumpRamp.position.set(-jumpEntry.pivot[0], 0, -jumpEntry.pivot[1]);
  jump.add(jumpRamp);
  jump.position.set(jumpEntry.pivot[0], 0, jumpEntry.pivot[1]);
  scene.add(floor, hallRoom(), merged(lowWalls()), ramp(RAMP), jump);
  // the ramps, low walls, bins and floor rings he can add (Brautasmiðja, part 2): a made-ready look for each one the table
  // has, hidden until he adds it (a ramp or wall shares one shape and one material, so a hidden one costs nothing to draw;
  // a bin or ring is the throwing corner's own look with its flash, src/scenes/range.js)
  const range = createRangeLooks(LAYOUT.throwing);   // the ball rack, the bins and the floor rings
  const solid = new Map([['jump', jump]]);
  const kindLook = { ramp: ramp(WEDGE), wall: lowWallLook() };
  for (const entry of table.filter(e => e.spare && !e.toys.length)) {
    let group;
    if (entry.target) group = range.spare(entry);
    else {
      group = new Group();
      const look = kindLook[entry.kind].clone();
      look.position.set(-entry.pivot[0], 0, -entry.pivot[1]);
      group.add(look);
      group.visible = false;
    }
    solid.set(entry.id, group);
    scene.add(group);
  }

  /**
   * Draw the pins' floor spots, the jump ramp or a ramp, wall, bin or ring he added (`id`; the other props are toys, drawn where the
   * game puts them) with the prop's middle at centre ([x, z]), turned `turn` quarter turns, lifted `lift` units
   * (dragged) – or gone (shown false).
   */
  function poseProp(id, centre, turn, shown = true, lift = 0) {
    const u = onFloor[id], group = solid.get(id);
    if (u) {
      u.at.value.set(centre[0], centre[1]);
      u.turn.value.set(Math.round(Math.cos(turn * Math.PI / 2)), Math.round(Math.sin(turn * Math.PI / 2)));
      u.shown.value = shown ? 1 : 0;
    }
    if (!group) return;
    group.visible = shown;
    group.position.set(centre[0], lift, centre[1]);
    group.rotation.y = turn * Math.PI / 2;
  }

  // light: one main light from high up (the only shadow), a soft fill from the bright ceiling and the floor
  const sun = new DirectionalLight(0xfff7ee, 5);
  sun.position.copy(SUN_DIR).multiplyScalar(-80);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 3;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  sun.shadow.autoUpdate = false;                  // drawn again only when main.js says so (src/core/pace.js)
  Object.assign(sun.shadow.camera, { left: -32, right: 32, top: 32, bottom: -32, near: 20, far: 160 });   // the driving area
  scene.add(sun, sun.target, new HemisphereLight(0xeef4ff, 0x8a9199, 0.5));

  // capture the hall (without toys and robots) so shiny things reflect the light panels and strips
  const hallAlone = { far: 200, position: new Vector3(0, 8, 0), room: [...scene.children] };
  /** Capture the hall's reflections (its environment map) with `renderer`: when it is built, and again after the graphics were lost (main.js). In turn. */
  async function relight(renderer) {
    scene.environment?.dispose();
    scene.environment = await captureRoom(renderer, scene, hallAlone);
  }
  await relight(renderer);
  scene.environmentIntensity = 0.8;

  const toyLooks = createToyLooks([...LAYOUT.toys, ...LAYOUT.spares]), goal = createGoal(GOAL), geysir = createGeysirPad(GEYSIR), overload = createOverload();
  toyLooks.hideFrom(LAYOUT.toys.length);            // (the toys he may add wait out of the hall until he adds them)
  // the garden: what it does (the test drive steps it) and its picture; it stays as he left it while he is away
  const lawn = createGarden(LAYOUT.garden), lawnLooks = createGardenLooks(lawn, LAYOUT.garden);
  // gold and white sparkles where a prize he has won lands (the heavy bowling ball at the lane's mouth)
  const prize = createBurst({
    at: new Vector3(BOWL[0], 0.4, BOWL[1]), count: 90, life: 1.6, stagger: 0.25, speed: 9, spread: 0.85, drag: 1.2, gravity: 6,
    size: [0.7, 0.15], colours: [0xffc247, 0xf4fbff], glow: true,
  });
  const ink = createInk();
  scene.add(toyLooks.group, goal.group, geysir.group, overload.group, lawnLooks.group, prize.sprite, range.group, createPlaygroundLooks(LAYOUT.playground), ink.mesh);

  const lift = 3;                                   // the camera looks at the robot's middle, above the low walls and crates
  const [sx, , sz] = LAYOUT.spawn.pos, reach = HALF + 3;
  return {
    ...LAYOUT, scene, sun, toyLooks, relight, lawn, lawnLooks, ink,
    /**
     * What Brautasmiðja shows of the hall (src/ui/arrange.js; the toys are drawn where the game puts them): table = the props
     * (src/sim/arrange.js propTable), show(props) – the pins' spots, the run-up and the jump ramp where his props have
     * them (null: the hall as built), pose(id, centre, turn, shown, lift) – one of them anywhere (while he drags it),
     * grid(k) – the squares glow (0–1), mark(rect, tint) – a glowing box on the floor ({ x: [from, to], z: [from, to] },
     * a colour; null: none).
     */
    propLooks: {
      table,
      /** @param {HallProp[] | null} props */
      show(props) {
        const placed = props ?? homeProps(table);   // the hall as built has no spares: they stay hidden until he adds one
        for (const entry of table) {
          const prop = placed.find(p => p.id === entry.id);
          const { centre, turn } = prop ? placeOf(entry, prop) : { centre: entry.pivot, turn: 0 };
          poseProp(entry.id, centre, turn, !!prop);
        }
      },
      pose: poseProp,
      /** @param {number} k */
      grid(k) { onFloor.grid.value = k; },
      /**
       * @param {{ x: number[], z: number[] } | null} rect
       * @param {number} [tint]
       */
      mark(rect, tint = 0x3fd8ff) {
        onFloor.mark.shown.value = rect ? 1 : 0;
        if (!rect) return;
        onFloor.mark.at.value.set((rect.x[0] + rect.x[1]) / 2, (rect.z[0] + rect.z[1]) / 2);
        onFloor.mark.half.value.set((rect.x[1] - rect.x[0]) / 2, (rect.z[1] - rect.z[0]) / 2);
        onFloor.mark.tint.value.set(tint);
      },
    },
    fx: {
      goal: goal.score, geysir: geysir.erupt, sparks: overload.sparks, puff: overload.puff, fizz: overload.fizz, glow: overload.glow, prize: prize.fire,
      hit: range.hit, trail: range.trail,
    },
    hidden: [overload.group, ...range.trail.meshes, ink.mesh],
    // the camera may go all the way round. It stays above where it looks – high enough to look down over the pins
    // and crates (lowest) – and at most just over the low walls (bounds, minus the camera's margin), so the walls
    // never come between it and the robot. On a phone (a small picture) he may back away further, out over the walkway
    // to the hall's own walls: from that high up the low walls stay below its line of sight (B-049)
    view: {
      target: new Vector3(sx, lift, sz), eye: new Vector3(sx + 6, lift + 8, sz + 15), arc: Infinity, lowest: 1.3, far: 37,
      bounds: { min: new Vector3(-reach, 0, -reach), max: new Vector3(reach, ROOM.height, reach) },
      phone: { far: 44, bounds: { min: new Vector3(-ROOM.half + 1, 0, -ROOM.half + 1), max: new Vector3(ROOM.half - 1, ROOM.height, ROOM.half - 1) } },
    },
    /**
     * Every frame (dt = seconds since the last one; calm = reduced motion): the goal's flash and sparks, the Geysir's
     * steam, an overload's sparks, smoke and fizz, the garden's flowers and clippings, the throwing corner's flashes.
     */
    update(t, dt, calm) { goal.update(dt); geysir.update(dt); overload.update(dt); prize.update(dt); lawnLooks.update(dt, calm); range.update(dt); },
  };
}
