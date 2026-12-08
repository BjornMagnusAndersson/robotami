// @ts-check
/* ---------------------------------------------------------------
   Setting a lesson's stage (LEARNING §2, D-077: the game does the
   fiddly parts):
   - the robot: a copy of his own, the starter, or one of Hannes's
     ready robots (EXAMPLES) – always lent to the workbench
     (src/workshop/bench.js lend) and never saved; a lesson that needs a
     tool on an arm uses the starter robot when his own has none;
   - the toys: a lesson moves a few of the hall's own toys (the last of
     their kind, so the bowling pins stay a triangle) to where the
     lesson needs them – under the robot's claw, a few squares ahead of
     it, a little in front of its nose, or a spot in the hall. "Where
     the claw comes down" is worked out from the robot itself
     (toolSpot), so a crate is in reach of whatever arm he built;
   - the stopwatch's line, when the lesson asks for a paced one
     (pacedCourse): where his own robot needs 1, 2 or 3 seconds – on
     the speed switch's hare, or its snail (a 3-second try).
   - in the lab: the lesson's crates, each on a square of the grid
     (labCrates) – the hall's own crate, so it is pushed the same.
   Plain data and sums: tested in Node.
   --------------------------------------------------------------- */
import { Matrix4, Quaternion, Vector3 } from 'three/webgpu';
import { starterRobot, cartRobot } from '../parts/starter.js';
import { hanging, upAndDown } from '../sim/limbs.js';
import { toolsOf } from '../sim/grab.js';
import { reachBelow } from '../sim/robot.js';
import { frontOf, trialRun, paceLine } from '../sim/measure.js';
import { courseAt, LAYOUT } from '../scenes/hall.js';
import { SQUARE } from '../logic/run.js';
import { SLOW } from '../ui/drive.js';

const CRATE_PAINTS = ['ruby', 'citrine', 'sapphire', 'emerald'];   // the lab's crates, in turn (the lab draws as many: src/scenes/lab.js)
export const MOST_CRATES = CRATE_PAINTS.length;

/**
 * Hannes's tower car (chapter 3, Sterkur grunnur): a build plate on four Hjól – or, `wide`, each Hjól out on a short arm
 * – with Heili on the plate's front half, the battery box on its back half wired to the wheels, and two Lóð stacked on
 * Heili's head: heavy and up high. The narrow one tips on the tilt table at about 60°, the wide one hangs on to the
 * top (70°); with the Lóð moved low it hangs on too (tools/test/lessons.test.mjs). `tall`: a third Lóð on the stack, in
 * another colour (a tower that is plainly another car: chapter 3's wide-or-narrow lesson).
 * @param {string} id
 * @param {boolean} wide
 * @param {boolean} [tall]
 * @returns {SavedRobot}
 */
function tower(id, wide, tall = false) {
  const sides = ['left', 'right', 'left-front', 'right-front'];
  /** A part numbered n of kind `part` on socket `socket` of part `on`. @returns {SavedPart} */
  const put = (n, part, on, socket) => ({ n, part, on: [on, socket], turn: 0 });
  const feet = wide
    ? sides.flatMap((on, i) => [put(2 + i, 'arm-short', 1, on), put(10 + i, 'mover-wheel', 2 + i, 'end')])
    : sides.map((on, i) => put(2 + i, 'mover-wheel', 1, on));
  const wheels = feet.filter(p => p.part === 'mover-wheel').map(p => p.n);
  return {
    id: `lesson-${id}`, v: 1, name: '',
    parts: [
      { n: 1, part: 'chassis-plate', paint: { main: tall ? 'ruby' : 'topaz', metal: 'gunmetal', stripe: { pattern: 'racing', color: 'onyx' } } },
      ...feet,
      put(6, 'brain', 1, 'top-front'), put(7, 'power-aa', 1, 'top-back'), put(8, 'ballast', 6, 'top'), put(9, 'ballast', 8, 'top'),
      ...(tall ? [put(14, 'ballast', 9, 'top')] : []),
    ],
    wires: wheels.map(to => ({ from: 7, to })),
  };
}

/**
 * Hannes's big car (chapter 9, too many at once): the car base with Heili on top, a battery box on its back and two
 * Stórhjól on its side sockets, all wired to the battery (2 + 1 + 1 = 4 bolts of its 5). `more`: with the two Hjól he
 * puts on its top front corners (6 bolts: it sags) and a second battery box on its front – not wired yet.
 * @param {string} id
 * @param {boolean} more
 * @returns {SavedRobot}
 */
function bigCar(id, more) {
  /** A part numbered n of kind `part` on socket `socket` of the car base. @returns {SavedPart} */
  const put = (n, part, socket) => ({ n, part, on: [1, socket], turn: 0 });
  const parts = [
    { n: 1, part: 'chassis-car3', paint: { main: 'ruby', metal: 'chrome', stripe: { pattern: 'twin', color: 'pearl' } } },
    put(2, 'brain', 'top'), put(3, 'power-aa', 'back'), put(4, 'mover-wheel-big', 'left'), put(5, 'mover-wheel-big', 'right'),
  ];
  if (more) parts.push(put(6, 'mover-wheel', 'top-front-left'), put(7, 'mover-wheel', 'top-front-right'), put(8, 'power-aa', 'front'));
  return { id: `lesson-${id}`, v: 1, name: '', parts, wires: [1, 4, 5].map(to => ({ from: 3, to })) };   // (a side's Y-cable feeds its top Hjól too)
}

/** A copy of the starter robot changed by fn(data), under a lesson robot's id (never saved: lent, see the top). */
function fromStarter(id, fn) {
  const data = starterRobot();
  data.id = `lesson-${id}`;
  fn(data);
  return data;
}

/**
 * Hannes's wheel cars (chapter 8, Hjól og gírar): a build plate with its brain on the front, a battery box on the back
 * wired to every wheel and – `caster` – two wheels and a Kúluhjól under its nose, else four wheels. `left` and `right`
 * are the wheel parts of each side (a lopsided car has two different ones).
 * @param {string} id
 * @param {string} left
 * @param {string} right
 * @param {boolean} [caster]
 * @returns {SavedRobot}
 */
function wheelCar(id, left, right, caster = false) {
  /** A part numbered n of kind `part` on socket `socket` of the plate. @returns {SavedPart} */
  const put = (n, part, socket) => ({ n, part, on: [1, socket], turn: 0 });
  const feet = [put(2, left, 'left'), put(3, right, 'right'), ...(caster ? [put(4, 'mover-caster', 'bottom-front')] : [put(4, left, 'left-front'), put(5, right, 'right-front')])];
  const wheels = feet.filter(p => p.part.startsWith('mover-wheel')).map(p => p.n), next = 2 + feet.length;
  return {
    id: `lesson-${id}`, v: 1, name: '',
    parts: [
      { n: 1, part: 'chassis-plate', paint: { main: 'peridot', metal: 'gunmetal', stripe: { pattern: 'racing', color: 'onyx' } } },
      ...feet, put(next, 'brain', 'top-front'), put(next + 1, 'power-aa', 'top-back'),
    ],
    wires: wheels.map(to => ({ from: next + 1, to })),
  };
}

/**
 * The lab's crates for a lesson's squares ([column, row] each, src/scenes/lab.js): the hall's crate (its shape, weight and
 * grip) standing in the middle of each square, a colour each – at most MOST_CRATES.
 * @param {number[][]} squares
 * @returns {{ kind: string, shape: any, mass: number, friction: number, paint: string, pos: number[] }[]}
 */
export function labCrates(squares) {
  const crate = LAYOUT.toys.find(t => t.kind === 'crate');
  return squares.slice(0, MOST_CRATES).map(([c, r], i) => ({ ...crate, paint: CRATE_PAINTS[i], pos: [c * SQUARE, crate.shape.size[1] / 2, r * SQUARE] }));
}

/**
 * How many battery boxes the ready robot `key` ('example:hannesHeavy') carries (what a lesson's cards draw as its weight).
 * @param {string} key
 */
export const powerBoxes = key => EXAMPLES[key.slice(8)]().parts.filter(p => p.part === 'power-aa').length;

/**
 * Hannes's ready robots for lessons (plain saved-robot data, a fresh copy each time). The key is used by the lesson
 * records ('example:<key>'); nothing of them is saved.
 */
export const EXAMPLES = {
  /** Chapter 2: Hannes's own little robot for the lab – the starter in his colours (it does exactly what the blocks say). */
  hannes: () => fromStarter('hannes', d => {
    for (const p of d.parts) if (p.paint) p.paint = { ...p.paint, main: p.part === 'servo-disk' ? 'onyx' : p.part === 'power-aa' ? 'citrine' : 'aquamarine' };
  }),
  /**
   * Chapter 1, Sanngjörn prófun: Hannes's robot with two more battery boxes, one on each side of the car – weight and
   * nothing else (they are wired to nothing, so it drives exactly as before: the same speed, only heavier).
   */
  hannesHeavy: () => {
    const d = EXAMPLES.hannes();
    d.id = 'lesson-hannes-heavy';
    d.parts.push({ n: 7, part: 'power-aa', on: [1, 'left'], turn: 0 }, { n: 8, part: 'power-aa', on: [1, 'right'], turn: 0 });
    return d;
  },
  /** Chapter 9: Hannes's robot with a lightning pack (⚡3) in its battery box's place – far too strong for its ⚡1 parts. */
  lightning: () => {
    const d = EXAMPLES.hannes();
    d.id = 'lesson-lightning';
    Object.assign(d.parts[2], { part: 'power-lightning', paint: { main: 'amethyst', metal: 'gunmetal', stripe: null } });
    return d;
  },
  /** Chapter 9: Hannes's big car – the car base with two Stórhjól on its sides, all on one battery box (4 bolts of its 5). */
  bigCar: () => bigCar('big-car', false),
  /** Chapter 9: the big car with two more Hjól on its top front corners (6 of its 5: it sags) and a second battery box on its front, not wired yet. */
  bigCarBox: () => bigCar('big-car-box', true),
  /** Chapter 9: Hannes's cart – a build plate on four Frjáls hjól with Heili on top: no motor, no battery, no wire. It rolls when pushed or let go on a slope. */
  cart: () => ({ ...cartRobot(), id: 'lesson-cart' }),
  /** Chapter 9: Hannes's solar car – the car base and Heili on a solar cell, nothing else. */
  solar: () => ({
    id: 'lesson-solar', v: 1, name: '',
    parts: [
      { n: 1, part: 'chassis-car3', paint: { main: 'citrine', metal: 'steel', stripe: { pattern: 'racing', color: 'onyx' } } },
      { n: 2, part: 'brain', on: [1, 'top'], turn: 0, paint: { main: 'citrine', metal: 'steel', stripe: null } },
      { n: 3, part: 'power-solar', on: [1, 'back'], turn: 0 },
    ],
    wires: [{ from: 3, to: 1 }],
  }),
  /** Chapter 6: Hannes's throwing robot – his robot with a Kastari on Heili's head, wired to the battery box. */
  thrower: () => {
    const d = EXAMPLES.hannes();
    d.id = 'lesson-thrower';
    d.parts.push({ n: 7, part: 'thrower', on: [2, 'top'], turn: 0 });
    d.wires.push({ from: 3, to: 7 });
    return d;
  },
  /** Chapter 6: the throwing robot with a lightning pack (⚡3) in its battery box's place – a turbo throw. */
  throwerLightning: () => {
    const d = EXAMPLES.thrower();
    d.id = 'lesson-thrower-lightning';
    Object.assign(d.parts[2], { part: 'power-lightning', paint: { main: 'amethyst', metal: 'gunmetal', stripe: null } });
    return d;
  },
  /**
   * Chapter 4: Hannes's drawing robot – his robot with a Pennaarmur on the car's front, wired to the battery box: its lime
   * pen draws where it drives (lab or hall).
   */
  pen: () => {
    const d = EXAMPLES.hannes();
    d.id = 'lesson-pen';
    d.parts.push({ n: 7, part: 'pen-arm', on: [1, 'front'], turn: 0, paint: { main: 'peridot', metal: 'steel', stripe: null } });
    d.wires.push({ from: 3, to: 7 });
    return d;
  },
  /**
   * Chapter 4: Teiknarinn, Hannes's drawing robot – the drawing cart (its wheels in its middle) with Heili on its front,
   * the battery box on its back and a Pennaarmur in its pen well, both wired: the pen draws right between the wheels, so
   * a square program draws a square.
   */
  drawer: () => {
    const paint = { main: 'aquamarine', metal: 'steel', stripe: { pattern: 'racing', color: 'citrine' } };
    return {
      id: 'lesson-drawer', v: 1, name: '',
      parts: [
        { n: 1, part: 'chassis-draw', paint },
        { n: 2, part: 'brain', on: [1, 'top'], turn: 0, paint },
        { n: 3, part: 'power-aa', on: [1, 'back'], turn: 0, paint: { main: 'citrine', metal: 'steel', stripe: null } },
        { n: 4, part: 'pen-arm', on: [1, 'pen'], turn: 0, paint: { main: 'peridot', metal: 'steel', stripe: null } },
      ],
      wires: [{ from: 3, to: 1 }, { from: 3, to: 4 }],
    };
  },
  /**
   * Chapter 4: Teiknarinn with a second, pink Pennaarmur on its front: one program, two lines – the middle pen draws the
   * path, the front one swings round every turn.
   */
  twoPens: () => {
    const d = EXAMPLES.drawer();
    d.id = 'lesson-two-pens';
    d.parts.push({ n: 5, part: 'pen-arm', on: [1, 'front'], turn: 0, paint: { main: 'rose-quartz', metal: 'steel', stripe: null } });
    d.wires.push({ from: 3, to: 5 });
    return d;
  },
  /** Chapter 10: Hannes's forklift – his robot with the Lyftigaffall on its arm's end in the claw's place (it needs no wire). */
  forklift: () => {
    const d = EXAMPLES.hannes();
    d.id = 'lesson-forklift';
    d.parts[5] = { n: 6, part: 'lifter-fork', on: [5, 'end'], turn: 1 };
    d.wires = d.wires.filter(w => w.to !== 6);
    return d;
  },
  /** Chapter 5: Hannes's crane – his robot with a Gripur in the claw's place, turned to close across a crate. */
  crane: () => {
    const d = EXAMPLES.hannes();
    d.id = 'lesson-crane';
    Object.assign(d.parts[5], { part: 'gripper', turn: 1 });
    return d;
  },
  /** Chapter 5: the same crane on a long arm – a crate held far out tips it over onto its nose. */
  craneLong: () => {
    const d = EXAMPLES.crane();
    d.id = 'lesson-crane-long';
    d.parts[4].part = 'arm-long';
    return d;
  },
  /**
   * Chapter 5: Kraninn, Hannes's crane robot – the forklift in topaz and onyx, with a Lóð on Heili's back to weigh
   * against the load (it scoops a crate, carries it and stacks it on another: tools/test/lessons.test.mjs).
   */
  kraninn: () => {
    const d = EXAMPLES.forklift();
    d.id = 'lesson-kraninn';
    const topaz = { main: 'topaz', metal: 'gunmetal', stripe: { pattern: 'racing', color: 'onyx' } };
    for (const p of d.parts) if ([1, 2, 5].includes(p.n)) p.paint = topaz;
    d.parts.push({ n: 7, part: 'ballast', on: [2, 'back'], turn: 0 });
    return d;
  },
  /** S2: the starter without its claw, its arm on the servo's top ring – it pokes straight out and only twists round itself. */
  diskArm: () => fromStarter('disk-arm', d => {
    d.parts = d.parts.filter(p => p.n !== 6);
    d.parts[4].on = [4, 'disk'];
    d.wires = d.wires.filter(w => w.to !== 6);
  }),
  /** S4: the starter with the servo's wire missing – the arm can't move. */
  noWire: () => fromStarter('no-wire', d => { d.wires = d.wires.filter(w => w.to !== 4); }),
  /** S4 at band 3: the starter with neither the servo's nor the claw's wire – the arm and the claw can't move. */
  noWires: () => fromStarter('no-wires', d => { d.wires = d.wires.filter(w => w.to === 1); }),
  /** S5: the starter with a long arm and a gripper turned to close across a crate – it tips over when it lifts one. */
  longReach: () => fromStarter('long-reach', d => {
    d.parts[4].part = 'arm-long';
    Object.assign(d.parts[5], { part: 'gripper', turn: 1 });
  }),
  /** Chapter 3: the tower car – heavy up high on narrow wheels (tower above). */
  tower: () => tower('tower', false),
  /** Chapter 3: the same tower car with its wheels out wide on short arms. */
  towerWide: () => tower('tower-wide', true),
  /** Chapter 3: a taller tower car (three Lóð on its head, another colour) – the wide-or-narrow lesson's, so it isn't the same tipping car again. */
  towerTall: () => tower('tower-tall', false, true),
  /** Chapter 3: the taller tower car with its wheels out wide on short arms. */
  towerTallWide: () => tower('tower-tall-wide', true, true),
  /** Chapter 8: Hannes's wheel car – four Hjól on a build plate (the one turn of a wheel, the race, the stopwatch lessons). */
  racer: () => wheelCar('racer', 'mover-wheel', 'mover-wheel'),
  /** Chapter 8: the same car on four Stórhjól (the swap of the race, the slow lessons). */
  racerBig: () => wheelCar('racer-big', 'mover-wheel-big', 'mover-wheel-big'),
  /**
   * Chapter 8: Hannes's lopsided car – a Stórhjól on its left, a Hjól on its right, a Kúluhjól under its nose and a Lóð on its
   * top (it keeps the car steady: without it the way it first leans decides which side it veers to): it curves right.
   */
  lopsided: () => {
    const d = wheelCar('lopsided', 'mover-wheel-big', 'mover-wheel', true);
    d.parts.push({ n: 7, part: 'ballast', on: [1, 'top'], turn: 0 });
    return d;
  },
  /** Chapter 8: Hannes's little car – two Hjól and a Kúluhjól: too weak for the hill (its Lokaverk). */
  littleCar: () => wheelCar('little-car', 'mover-wheel', 'mover-wheel', true),
  /**
   * Chapter 8: Hannes's gear car (Gírarnir) – his little car with the two front Hjól and a Lóð over them that fix it for the hill:
   * four Hjól, a Kúluhjól and a weight. It races plain in the next lane and pushes crates up the hill; he gives its wheels a gear.
   */
  gearCar: () => {
    const d = wheelCar('gear-car', 'mover-wheel', 'mover-wheel', true), battery = d.wires[0].from;
    d.parts.push({ n: 7, part: 'mover-wheel', on: [1, 'left-front'], turn: 0 }, { n: 8, part: 'mover-wheel', on: [1, 'right-front'], turn: 0 }, { n: 9, part: 'ballast', on: [1, 'top-front-left'], turn: 0 });
    d.wires.push({ from: battery, to: 7 }, { from: battery, to: 8 });
    return d;
  },
  /** Chapter 3: a build plate on two Hjól, Heili and the battery box on top, no Kúluhjól – it falls on its nose. */
  twoWheels: () => ({
    id: 'lesson-two-wheels', v: 1, name: '',
    parts: [
      { n: 1, part: 'chassis-plate', paint: { main: 'aquamarine', metal: 'steel', stripe: { pattern: 'twin', color: 'pearl' } } },
      { n: 2, part: 'mover-wheel', on: [1, 'left'], turn: 0 }, { n: 3, part: 'mover-wheel', on: [1, 'right'], turn: 0 },
      { n: 4, part: 'brain', on: [1, 'top-front'], turn: 0 }, { n: 5, part: 'power-aa', on: [1, 'top-back'], turn: 0 },
    ],
    wires: [{ from: 5, to: 2 }, { from: 5, to: 3 }],
  }),
  /** Chapter 3: Hannes's weird robot – the starter with a wheel spinning on its head, a second arm and a horn. */
  weird: () => fromStarter('weird', d => {
    d.parts.push(
      { n: 7, part: 'mover-wheel', on: [2, 'top'], turn: 0, paint: { main: 'amethyst', metal: 'gold', stripe: null } },
      { n: 8, part: 'servo-disk', on: [2, 'right'], turn: 1, paint: { main: 'onyx', metal: 'steel', stripe: null } },
      { n: 9, part: 'arm-short', on: [8, 'horn'], turn: 0, paint: { main: 'amethyst', metal: 'steel', stripe: null } },
      { n: 10, part: 'claw', on: [9, 'end'], turn: 1, paint: { main: 'amethyst', metal: 'steel', stripe: null } },
      { n: 11, part: 'horn', on: [2, 'front'], turn: 0 },
    );
    d.wires.push({ from: 3, to: 7 }, { from: 3, to: 8 });
  }),
};

/** The servo-type joints of a built robot, as the grab help reads them (without physics): key, part n, whether it lifts. */
const armsOf = built => built.bodies.filter(b => b.joint?.link.joint === 'servo')
  .map(b => ({ key: b.key, n: b.joint.n, lifts: upAndDown(built, b).lifts }));
/** The fingers of a built robot, as the grab help reads them. */
const fingersOf = built => built.bodies.filter(b => b.joint?.link.joint === 'finger').map(b => ({ key: b.key, n: b.joint.n }));

/** True when a built robot has a tool (claw or gripper) on an arm that lifts: it can pick things up. @param {Built} built */
export const canLift = built => toolsOf(built, { joints: { arm: armsOf(built), claw: fingersOf(built) } }).some(t => t.armed);

/**
 * The robot a lesson's stage asks for, to lend to the workbench (a copy: nothing of it is saved): 'his' (a copy of his
 * robot as it is – or, when the stage `needs: 'lift'` and his robot can't pick anything up, the starter), 'starter',
 * or 'example:<key>' (EXAMPLES).
 * @param {{ robot: string, needs?: string }} stage
 * @param {SavedRobot} his
 * @param {(robot: SavedRobot) => Built} build
 * @returns {SavedRobot}
 */
export function lessonRobot(stage, his, build) {
  if (stage.robot.startsWith('example:')) return EXAMPLES[stage.robot.slice(8)]();
  if (stage.robot === 'starter' || (stage.needs === 'lift' && !canLift(build(his)))) return fromStarter('starter', () => {});
  return structuredClone(his);
}

const ROUND = 2 * Math.PI, LOOK = 0.01;   // toolSpot: how far round a servo may be looked, and radians per look

/**
 * Where a built robot's first tool on a lifting arm comes down to `height` over the floor as its arm is lowered (the
 * robot standing as addRobot puts it, facing +Z): { x, z } in the robot's own frame, or null when it has no such
 * tool or the arm never gets that low. Worked out by turning what the servo carries round its axis, from up towards
 * down, in small steps – no physics.
 * @param {Built} built
 * @param {number} height
 */
export function toolSpot(built, height) {
  const arms = armsOf(built), tool = toolsOf(built, { joints: { arm: arms, claw: fingersOf(built) } }).find(t => t.armed);
  if (!tool) return null;
  const arm = arms.find(a => a.lifts && hanging(built, a.key).some(b => b.key === tool.palm));
  const body = built.bodies.find(b => b.key === arm.key), { up, down } = upAndDown(built, body);
  const pivot = new Vector3().setFromMatrixPosition(body.frame), axis = body.joint.axis.clone().normalize();
  const grip = tool.grip.clone().applyMatrix4(built.bodies.find(b => b.key === tool.palm).frame).sub(pivot);
  const lift = reachBelow(built), q = new Quaternion(), at = new Vector3();
  const dir = down < up ? -1 : 1;
  for (let turned = 0; turned <= Math.min(ROUND, Math.abs(down - up)); turned += LOOK) {
    at.copy(grip).applyQuaternion(q.setFromAxisAngle(axis, up + dir * turned)).add(pivot);
    if (at.y + lift <= height) return { x: at.x, z: at.z };
  }
  return null;
}

/** The middle of a built robot's nose on the floor, { x, z } in its own frame (src/sim/measure.js frontOf). @param {Built} built */
function noseOf(built) {
  const main = built.bodies[0].frame.elements;
  return { x: main[12], z: main[14] + frontOf(built).ahead };
}

const SPREAD = 3;                        // a flag's guess: its three choices this many squares apart (a square off still counts: engine.js NEAR)
const MOST_SQUARES = 12;                 // …and none further than the card's floor picture shows (src/ui/guesses.js lane)

/**
 * The flag Hannes plants for one play of a lesson whose guess is its distance (predict.flag: [fewest, most] squares
 * ahead): its squares – seeded by `rng` (src/core/rng.js), never `last` (the play before) when there is another – and
 * the three choices on the card: the truth among two others SPREAD apart, in order ('f3', 'f6', 'f9'), the truth in a
 * seeded place among them (all between 1 and MOST_SQUARES), so the floor's squares must be counted.
 * @param {number[]} range
 * @param {ReturnType<typeof import('../core/rng.js').createRng>} rng
 * @param {number} [last]
 * @returns {{ squares: number, choose: string[] }}
 */
export function flagOut([fewest, most], rng, last = 0) {
  const spots = Array.from({ length: most - fewest + 1 }, (_, i) => fewest + i), fresh = spots.filter(n => n !== last);
  const squares = rng.pick(fresh.length ? fresh : spots);
  const lows = [squares - 2 * SPREAD, squares - SPREAD, squares].filter(low => low >= 1 && low + 2 * SPREAD <= MOST_SQUARES);
  const low = rng.pick(lows);
  return { squares, choose: [0, 1, 2].map(i => `f${low + i * SPREAD}`) };
}

/**
 * Where a flag `squares` ahead of a robot stands on the floor: from the middle of its nose at its start (`start`:
 * { pos, yaw }, as addRobot puts it), along the way it faces – { from, at } ({ x, z } each, in the hall).
 * @param {Built} built
 * @param {{ pos: number[], yaw: number }} start
 * @param {number} squares
 */
export function flagSpot(built, start, squares) {
  const nose = noseOf(built), sin = Math.sin(start.yaw), cos = Math.cos(start.yaw);
  const from = { x: start.pos[0] + nose.x * cos + nose.z * sin, z: start.pos[2] - nose.x * sin + nose.z * cos };
  return { from, at: { x: from.x + sin * squares * SQUARE, z: from.z + cos * squares * SQUARE } };
}

/**
 * Where a lesson's toys go in the hall: for each entry of the stage's `toys` – { kind, at: 'tool', height, ahead }
 * (where the robot's tool comes down to `height`, `ahead` units further forward), { kind, at: 'front', ahead, side }
 * (`ahead` units in front of the middle of the robot's nose, on the floor – and `side` units to its left: in line with
 * a fork on its arm) or { kind, at: [x, z] } (a spot in the hall); `up`: that many units over the floor (a crate on
 * other crates: the game stacks them for him) – the hall toy it moves (the last of that kind in `layout`, then the one
 * before …) and its place.
 * spawn = where the robot starts ({ pos, yaw }). An entry that can't be placed (no tool) is left out.
 * Returns [{ i, pos: [x, y, z], yaw }].
 * @param {LessonToy[]} toys
 * @param {Built} built
 * @param {{ pos: number[], yaw: number }} spawn
 * @param {{ kind: string, pos: number[] }[]} layout
 * @param {(toy: any) => number} standing  the height of a toy's middle when it stands (src/learn/look.js)
 */
export function stageToys(toys, built, spawn, layout, standing) {
  const used = new Set(), turn = new Matrix4().makeRotationY(spawn.yaw), out = [];
  for (const want of toys) {
    const i = layout.findLastIndex((t, k) => t.kind === want.kind && !used.has(k));
    if (i < 0) continue;
    let x, z;
    if (want.at === 'tool' || want.at === 'front') {
      const spot = want.at === 'tool' ? toolSpot(built, want.height ?? 2) : noseOf(built);
      if (!spot) continue;
      const p = new Vector3(spot.x + (want.side ?? 0), 0, spot.z + (want.ahead ?? 0)).applyMatrix4(turn);
      x = spawn.pos[0] + p.x; z = spawn.pos[2] + p.z;
    } else [x, z] = want.at;
    used.add(i);
    out.push({ i, pos: [x, standing(layout[i]) + (want.up ?? 0), z], yaw: spawn.yaw });
  }
  return out;
}

/**
 * The stopwatch's course for a visit whose lesson asks for a paced line (`watch.finish`: the seconds it may take and the
 * try's pick): robot `built` is test-driven on the speed switch's hare and on its snail (src/sim/measure.js trialRun)
 * and the line laid where it needs that many seconds from `start` ({ pos, yaw }: where it really starts, along the
 * course). Returns the course with its line there (courseAt in src/scenes/hall.js), the seconds it was laid for and
 * whether the try is driven on the snail (slow), or null: no paced line asked for, or none fits (the hall's own line).
 * A lesson with `line` (chapter 8: a race over so many squares) gets its line that many squares ahead of the robot's front
 * (never past the last spot the hall allows), seconds 0, driven by hand.
 * @param {LessonWatch | null} watch
 * @param {Built} built
 * @param {{ pos: number[], yaw: number }} start
 */
export async function pacedCourse(watch, built, start) {
  if (!watch?.finish && !watch?.line) return null;
  const { near, far } = LAYOUT.finish, way = Math.cos(start.yaw);   // (the course runs along z: way = +1 or −1)
  const front = start.pos[2] + way * frontOf(built).ahead;
  if (watch.line) return { ...courseAt(Math.max(far, front + way * watch.line * SQUARE)), seconds: 0, slow: false };
  const runs = { fast: await trialRun(built, 1), slow: await trialRun(built, SLOW) };
  const line = paceLine(runs, watch.finish.seconds, watch.finish.pick, { near, room: (far - front) / way });
  return line && { ...courseAt(front + way * line.ahead), seconds: line.seconds, slow: line.slow };
}
