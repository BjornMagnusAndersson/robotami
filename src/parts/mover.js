/* ---------------------------------------------------------------
   Mover family (Hreyfing): motors, wheels, servo disks, joints.
   --------------------------------------------------------------- */
import { Group } from 'three/webgpu';
import { at, box, roundBox, cylinder, roundCylinder, tube, piston, bolts, lathe, ball, tyre, rod } from '../gfx/shapes.js';
import { bakePiece } from '../gfx/merge.js';
import { stripes } from '../gfx/stripes.js';
import { glow, metal, rubber } from '../gfx/paint.js';
import { PARTS, linkGroup } from './registry.js';
import { wheelShapes } from './wheel-look.js';

const QUARTER = Math.PI / 2;
const SWING = Math.PI * 0.75;              // a servo turns this far either way from how it was built (135°)
const CYAN = 0x3fd8ff;                     // power glows cyan (the HUD's cyan)

/*
 * Servó (servo with a turning disk), an actuator: an armoured servo body on a bolted metal flange, a cable gland on
 * each side (twinPorts: the cable plugs into the one facing up or back, so it never leaves straight down into what the
 * servo sits on), cooling fins round one of them, two pistons on the back and a glowing cyan bearing under a metal disk that turns to an angle (±135°:
 * an arm built pointing up reaches past level, down to the floor; D-062) and holds it. The disk has a gold face with a candy cap, and a chunky horn sticks out of it: a part on the horn
 * socket swings round as the disk turns (an arm on a servo on the robot's side lifts up and down), a part on the
 * disk socket spins on the spot. Paint: main = body, disk cap and the plate on the horn; metal = flange, fins,
 * pistons, disk, horn and bolts; stripe = up the front and back of the body (bands go round it).
 */
const BODY = { size: [1.15, 0.86, 1.15], bevel: 0.22, run: 'y', face: 'z', loop: true };

/** The servo body's fixed shapes. */
function bodyShapes(paint) {
  const g = new Group();
  g.add(at(roundBox(1.6, 0.14, 0.9, paint.metal, 0.06, 1), 0, 0.07, 0));                // flange
  g.add(at(roundBox(...BODY.size, paint.main, BODY.bevel, 2), 0, 0.55, 0));              // body
  for (const y of [0.35, 0.52, 0.69]) for (const z of [0.325, -0.325]) g.add(at(box(0.16, 0.07, 0.21, paint.metal), 0.64, y, z));   // cooling fins, either side of a gland
  for (const x of [0.3, -0.3]) g.add(piston([x, 0.14, -0.62], [x, 0.92, -0.62], 0.07, paint.metal, metal('chrome')));
  g.add(at(cylinder(0.5, 0.04, glow(CYAN, 3), 20), 0, 1.0, 0));                         // glowing bearing
  for (const x of [-0.64, 0.64]) g.add(at(cylinder(0.14, 0.22, paint.metal, 12), x, 0.5, 0, 0, 0, QUARTER));   // cable glands (power in), on both sides
  g.add(bolts([[0.66, 0.14, 0.26], [-0.66, 0.14, 0.26], [0.66, 0.14, -0.26], [-0.66, 0.14, -0.26]], paint.metal, 0.1));
  return g;
}

/** The turning disk's shapes, round its pivot: disk, gold face, candy cap, horn with a candy plate, bolts. */
function diskShapes(paint) {
  const g = new Group();
  g.add(at(roundCylinder(0.6, 0.26, paint.metal, 0.08, 16), 0, 0.15, 0));
  g.add(at(cylinder(0.46, 0.02, metal('gold'), 16), 0, 0.285, 0));                      // gold face
  g.add(at(cylinder(0.2, 0.03, paint.main, 16), 0, 0.29, 0));                           // centre cap
  g.add(at(roundBox(0.62, 0.26, 1.05, paint.metal, 0.12, 1), 0, 0.15, 0.53));           // horn
  g.add(at(box(0.46, 0.05, 0.5, paint.main), 0, 0.29, 0.72));                           // the plate on the horn
  g.add(bolts([[0.36, 0.28, -0.2], [-0.36, 0.28, -0.2], [0, 0.28, -0.4]], paint.metal, 0.08));
  return g;
}

const SERVO = {
  disk: {
    pos: [0, 1, 0], axis: [0, 1, 0], joint: 'servo', mass: 0.12, limits: [-SWING, SWING],
    collider: [{ type: 'cylinder', r: 0.6, h: 0.26, pos: [0, 0.15, 0] }, { type: 'box', size: [0.62, 0.26, 1.05], pos: [0, 0.15, 0.53] }],
  },
};
PARTS.add({
  id: 'servo-disk', family: 'mover', tab: 'arm', mass: 0.35, power: 'servo', level: 1, draw: 1,
  paint: { main: 'onyx', metal: 'steel', stripe: null },
  stripeZones: ['band'],
  size: [1.6, 1.35, 2.2],
  sockets: [
    { id: 'disk', pos: [0, 1.3, 0], normal: [0, 1, 0], size: 's', link: 'disk' },
    { id: 'horn', pos: [0, 1.15, 1.055], normal: [0, 0, 1], size: 's', link: 'disk' },
  ],
  collider: [{ type: 'box', size: [1.15, 0.98, 1.15], pos: [0, 0.49, 0] }, { type: 'box', size: [1.6, 0.14, 0.9], pos: [0, 0.07, 0] }],
  links: SERVO,
  port: [-0.75, 0.5, 0], portDir: [-1, 0, 0], twinPorts: [{ pos: [0.75, 0.5, 0], dir: [1, 0, 0] }],
  sparkPoint: [0, 0.9, 0.5], smokePoint: [0, 1.1, -0.4],
  /** The servo's meshes; the disk and horn go in the child named 'disk'. */
  build(look) {
    const g = bakePiece('servo-disk', bodyShapes, look);
    if (look.stripe) g.add(at(stripes(look.pattern, look.stripe, BODY), 0, 0.55, 0));
    g.add(linkGroup('disk', SERVO.disk).add(bakePiece('servo-disk:disk', diskShapes, look)));
    return g;
  },
});

/*
 * Kraftservó (the strong servo, a gift part): the Servó's big brother – twice as strong (its disk's `strength`: it
 * lifts what makes a Servó strain, D-078), a little heavier, and it wants ⚡2: on the battery box (⚡1) it runs weak,
 * on the Hleðslupakki at full speed (src/sim/power.js). The same family look, beefed up: a wider body with armour
 * cheeks on both sides, a cable gland on each (twinPorts, like the Servó's; eight-sided nuts, so the part stays within
 * its triangle budget), a deeper stack of cooling fins round one of them, two fat pistons on the back, a deep glowing bearing, a
 * wider flange; the disk is bigger with six bolts round its gold face, and the horn is longer and thicker with
 * a rib on top. Its rings sit where a Servó's do (disk on top, horn out in front), a little higher and further out.
 * Paint: main = body, disk cap and the plates on the horn; metal = flange, cheeks, fins, pistons, disk, horn, rib and
 * bolts; stripe = up the front of the body and over its top.
 */
const STRONG = { size: [1.4, 1.0, 1.4], bevel: 0.26, run: 'y', face: 'z', loop: false };   // the cheeks cover its sides
const STRONG_PIVOT = 1.26;                 // the disk turns on top of the body and its glowing bearing, this high

/** The strong servo's fixed shapes. */
function strongBodyShapes(paint) {
  const g = new Group();
  g.add(at(roundBox(1.9, 0.18, 1.2, paint.metal, 0.07, 1), 0, 0.09, 0));                 // flange
  g.add(at(roundBox(...STRONG.size, paint.main, STRONG.bevel, 2), 0, 0.64, 0));          // body
  for (const x of [0.62, -0.62]) g.add(at(roundBox(0.2, 0.84, 1.06, paint.metal, 0.08, 1), x, 0.62, 0));   // armour cheeks
  for (const y of [0.25, 0.37, 0.83, 0.95]) g.add(at(box(0.14, 0.08, 0.9, paint.metal), 0.78, y, 0));   // cooling fins, two under a gland and two over it
  for (const x of [0.32, -0.32]) g.add(piston([x, 0.18, -0.76], [x, 1.04, -0.76], 0.095, paint.metal, metal('chrome')));
  g.add(at(cylinder(0.6, 0.11, glow(CYAN, 3), 16), 0, 1.195, 0));                       // a deep glowing bearing
  for (const x of [-0.79, 0.79]) g.add(at(cylinder(0.15, 0.22, paint.metal, 8), x, 0.6, 0, 0, 0, QUARTER));   // cable glands (power in), on both sides: eight-sided nuts
  g.add(bolts([[0.8, 0.18, 0.4], [-0.8, 0.18, 0.4], [0.8, 0.18, -0.4], [-0.8, 0.18, -0.4]], paint.metal, 0.11));
  return g;
}

/** The strong servo's disk round its pivot: a big disk, gold face with six bolts, candy cap, a heavy horn with a rib. */
function strongDiskShapes(paint) {
  const g = new Group(), spots = [];
  g.add(at(roundCylinder(0.72, 0.32, paint.metal, 0.1, 16), 0, 0.18, 0));
  g.add(at(cylinder(0.56, 0.02, metal('gold'), 12), 0, 0.345, 0));                      // gold face
  g.add(at(cylinder(0.22, 0.04, paint.main, 12), 0, 0.35, 0));                           // centre cap
  g.add(at(roundBox(0.8, 0.32, 1.25, paint.metal, 0.14, 1), 0, 0.18, 0.625));            // horn
  g.add(at(box(0.24, 0.1, 0.8, paint.metal), 0, 0.37, 0.72));                           // the rib along it
  for (const x of [0.25, -0.25]) g.add(at(box(0.2, 0.05, 0.62, paint.main), x, 0.345, 0.82));   // the plates beside the rib
  for (let i = 0; i < 6; i++) {
    const t = Math.PI / 2 + ((i + 0.5) / 6) * Math.PI * 2;
    spots.push([Math.cos(t) * 0.44, 0.35, Math.sin(t) * 0.44]);
  }
  g.add(bolts(spots, paint.metal, 0.075));
  return g;
}

const STRONG_LINKS = {
  disk: {
    pos: [0, STRONG_PIVOT, 0], axis: [0, 1, 0], joint: 'servo', mass: 0.18, limits: [-SWING, SWING], strength: 2,
    collider: [{ type: 'cylinder', r: 0.72, h: 0.32, pos: [0, 0.18, 0] }, { type: 'box', size: [0.8, 0.32, 1.25], pos: [0, 0.18, 0.625] }],
  },
};
PARTS.add({
  id: 'servo-strong', family: 'mover', tab: 'arm', mass: 0.5, power: 'servo', level: 2, draw: 2,
  paint: { main: 'garnet', metal: 'steel', stripe: null },
  stripeZones: ['band'],
  size: [1.9, 1.7, 2.6],
  sockets: [
    { id: 'disk', pos: [0, STRONG_PIVOT + 0.36, 0], normal: [0, 1, 0], size: 's', link: 'disk' },
    { id: 'horn', pos: [0, STRONG_PIVOT + 0.18, 1.25], normal: [0, 0, 1], size: 's', link: 'disk' },
  ],
  collider: [{ type: 'box', size: [1.4, 1.14, 1.4], pos: [0, 0.57, 0] }, { type: 'box', size: [1.9, 0.18, 1.2], pos: [0, 0.09, 0] }],
  links: STRONG_LINKS,
  port: [-0.9, 0.6, 0], portDir: [-1, 0, 0], twinPorts: [{ pos: [0.9, 0.6, 0], dir: [1, 0, 0] }],
  sparkPoint: [0, 1.05, 0.6], smokePoint: [0, 1.25, -0.5],
  /** The strong servo's meshes; the disk and horn go in the child named 'disk'. */
  build(look) {
    const g = bakePiece('servo-strong', strongBodyShapes, look);
    if (look.stripe) g.add(at(stripes(look.pattern, look.stripe, STRONG), 0, 0.64, 0));
    g.add(linkGroup('disk', STRONG_LINKS.disk).add(bakePiece('servo-strong:disk', strongDiskShapes, look)));
    return g;
  },
});

/*
 * Loose driven wheels (Hjól, Stórhjól): a wheel with its motor in the hub, to put on any socket. On the side of a
 * body (the socket faces ±X) it rolls the robot forward; on top it just spins like a turntable – weird is allowed.
 * The fixed piece is a bolted metal flange with a short candy motor drum, a glowing cyan ring round it and a cable
 * gland at the back and one at the front (the power port: the cable takes the one facing up or back, so a wheel turned
 * any way on a side never has its cable leave down to the floor); the wheel turns about the part's +Y, out beyond the
 * drum, and the glands stay put on the hub between the drum and the tyre. Its look is the ready cars' wheel
 * (src/parts/wheel-look.js). Paint: main = motor drum, wheel rim and the monster wheel's rim ring; metal =
 * flange, gland, hub, cap, bolts and the big wheel's spokes.
 * Frjálst hjól (the free wheel) is a Hjól with no motor – a cart's or trailer's wheel: the same tyre at the same axle
 * height, turning freely on a slim metal axle stub with a bearing collar where a Hjól has its candy motor drum, glow and
 * cable gland, and a plain grey hub where a driven wheel glows. No power, no wire; it rolls when the robot is pushed,
 * towed or rolls downhill, and never brakes (src/sim/robot.js). Paint: main = wheel rim; metal = everything else.
 */
const HUB = 0.3;                           // the flange and motor drum: the wheel starts this far out from the socket
const AXLE_STUB = 0.3;                     // a free wheel's axle stub: from the flange into the wheel's hub

/**
 * The fixed piece of a loose wheel: flange, motor drum with its light ring (an open band: its rims hide in the drum,
 * which keeps the Stórhjól within its triangle budget), a cable gland at the back and its twin at the front, bolts.
 */
function hubShapes(paint) {
  const g = new Group();
  g.add(at(roundCylinder(0.52, 0.1, paint.metal, 0.04, 16), 0, 0.05, 0));                // flange
  g.add(at(roundCylinder(0.4, 0.2, paint.main, 0.06, 16), 0, 0.18, 0));                  // motor drum
  g.add(at(tube(0.43, 0.43, 0.04, glow(CYAN, 3), 16), 0, 0.16, 0));                     // its light ring
  for (const z of [-0.44, 0.44]) g.add(at(cylinder(0.09, 0.16, paint.metal, 8), 0, 0.17, z, QUARTER, 0, 0));   // cable glands (power in), back and front
  g.add(bolts([[0.36, 0.1, 0.36], [-0.36, 0.1, 0.36], [0.36, 0.1, -0.36], [-0.36, 0.1, -0.36]], paint.metal, 0.08));
  return g;
}

/** The fixed piece of a free wheel: the flange, a slim axle stub reaching into the wheel's hub, its bearing collar, bolts. */
function axleShapes(paint) {
  const g = new Group();
  g.add(at(roundCylinder(0.52, 0.1, paint.metal, 0.04, 16), 0, 0.05, 0));                // flange
  g.add(at(cylinder(0.15, AXLE_STUB, paint.metal, 12), 0, 0.1 + AXLE_STUB / 2, 0));      // axle stub
  g.add(at(roundCylinder(0.26, 0.09, paint.metal, 0.03, 16), 0, 0.15, 0));               // bearing collar
  g.add(bolts([[0.36, 0.1, 0.36], [-0.36, 0.1, 0.36], [0.36, 0.1, -0.36], [-0.36, 0.1, -0.36]], paint.metal, 0.08));
  return g;
}

/**
 * The big wheel's spokes: five fat metal spokes over its candy rim, between the hub ring and the tyre, on the
 * outside face (r = the tyre's radius, out = how far out from the pivot the spokes sit).
 */
function spokeShapes(paint, r, out) {
  const g = new Group();
  for (let i = 0; i < 5; i++) {
    const t = (i / 5) * Math.PI * 2;
    g.add(at(roundBox(0.34, 0.1, 0.24, paint.metal, 0.04, 1), Math.cos(t) * r * 0.58, out, Math.sin(t) * r * 0.58, 0, -t, 0));
  }
  return g;
}

/**
 * The monster wheel's rim ring: a broad candy ring bolted onto the tyre's outside face, round the glowing hub, with
 * eight fat metal bolts (r = the tyre's radius, out = how far out from the pivot the tyre's face is).
 */
function rimRingShapes(paint, r, out) {
  const g = new Group(), spots = [];
  g.add(at(tyre(r * 0.7, 0.16, paint.main, 20), 0, out - 0.04, 0));
  for (let i = 0; i < 8; i++) {
    const t = (i / 8) * Math.PI * 2;
    spots.push([Math.cos(t) * r * 0.57, out + 0.04, Math.sin(t) * r * 0.57]);
  }
  g.add(bolts(spots, paint.metal, 0.1));
  return g;
}

/**
 * Register one loose wheel. r, w = its tyre's radius and width (the physics shape; the drawn tyre's tread blocks
 * reach r), mass = the hub's mass and wheelMass the wheel's, treads = tread blocks round the tyre and lug = how tall
 * they are (1 = plain), strength = its hub motor's torque (× a Hjól's, default 1), spoked = draw the big wheel's
 * spokes, ringed = draw the monster wheel's bolted rim ring, free = no motor at all (the free wheel: level and draw
 * unused). The tyre's size does the rest, as in real life (see src/sim/robot.js): the same motor makes a bigger wheel
 * faster and its push weaker.
 */
function looseWheel({ id, mass, wheelMass, level, draw, paint, r, w, treads, lug, strength, spoked, ringed, free = false }) {
  const pivot = HUB + w / 2 + 0.02;
  const links = {
    wheel: { pos: [0, pivot, 0], axis: [0, 1, 0], joint: free ? 'free' : 'motor', mass: wheelMass, strength, collider: [{ type: 'cylinder', r, h: w }] },
  };
  // a driven wheel's power: its motor's numbers, the cable gland at the back and where sparks and smoke come out
  // the front gland is its twin: a wheel turned so its back faces the floor takes its cable in the front one, then on top
  const motor = {
    power: 'motor', level, draw, port: [0, 0.17, -0.52], portDir: [0, 0, -1], twinPorts: [{ pos: [0, 0.17, 0.52], dir: [0, 0, 1] }],
    sparkPoint: [0, 0.2, 0.45], smokePoint: [0, 0.25, -0.45],
  };
  // in wheel-look.js the cap reaches 0.9 / 0.85 of the tyre's width out from the middle, the rim's face 0.76 / 0.85
  const out = pivot + (w * 0.9) / 1.7, rimFace = (w * 0.76) / 1.7;
  PARTS.add({
    id, family: 'mover', mass, paint,
    size: [2 * r + 0.1, out + 0.05, 2 * r + 0.1].map(v => +v.toFixed(2)),
    sockets: [],
    collider: free
      ? [{ type: 'cylinder', r: 0.52, h: 0.1, pos: [0, 0.05, 0] }, { type: 'cylinder', r: 0.26, h: AXLE_STUB, pos: [0, 0.1 + AXLE_STUB / 2, 0] }]
      : [{ type: 'cylinder', r: 0.5, h: HUB, pos: [0, HUB / 2, 0] }],
    links,
    ...(free ? { power: 'none' } : motor),
    /** The wheel's meshes: the hub (or a free wheel's axle) stays on its socket, the wheel goes in the child named 'wheel'. */
    build(look) {
      const g = free ? bakePiece('mover-axle', axleShapes, look) : bakePiece('mover-hub', hubShapes, look);
      /** The turning wheel's shapes (round its pivot): tyre, rim, hub, glow and cap, and the big wheels' spokes and ring. */
      const wheelOf = p => {
        const wheel = wheelShapes(p, { r: r * 0.93, w, sides: 24, treads, lug, powered: !free });
        if (spoked) wheel.add(spokeShapes(p, r * 0.93, rimFace));
        if (ringed) wheel.add(rimRingShapes(p, r * 0.93, w / 2));
        return wheel;
      };
      g.add(linkGroup('wheel', links.wheel).add(bakePiece(`${id}:wheel`, wheelOf, look)));
      return g;
    },
  });
}

looseWheel({ id: 'mover-wheel', mass: 0.2, wheelMass: 0.3, level: 1, draw: 1, r: 0.9, w: 0.7, treads: 10,
  paint: { main: 'amber', metal: 'gunmetal', stripe: null } });
// the big wheel: the same motor turning a bigger wheel – faster at the top, but it pushes weaker and speeds up gently;
// the same motor asks for the same power as a Hjól (draw 1, D-104)
looseWheel({ id: 'mover-wheel-big', mass: 0.3, wheelMass: 0.6, level: 1, draw: 1, r: 1.3, w: 0.9, treads: 14,
  spoked: true, paint: { main: 'ruby', metal: 'steel', stripe: null } });
// Tröllahjól (the monster wheel, a gift part): huge and knobbly with a stronger motor (1.5 × the torque, so it asks for
// 1.5 × the power) – the fastest of the loose wheels (its size), it pushes more than a Stórhjól but less than a Hjól,
// and climbs over a step a plain wheel stops at
looseWheel({ id: 'mover-wheel-monster', mass: 0.4, wheelMass: 0.9, level: 1, draw: 1.5, r: 1.6, w: 1.3, treads: 14, lug: 2.2,
  strength: 1.5, ringed: true, paint: { main: 'citrine', metal: 'gunmetal', stripe: null } });
// Frjálst hjól (the free wheel): a Hjól's tyre with no motor, on a light axle
looseWheel({ id: 'mover-wheel-free', mass: 0.1, wheelMass: 0.3, r: 0.9, w: 0.7, treads: 10, free: true,
  paint: { main: 'peridot', metal: 'steel', stripe: null } });

/*
 * Kúluhjól (ball caster), a slider with no motor: a bolted metal plate, a candy dome on a plain metal ring (no glow:
 * glow means power, and it has none – KID-REVIEW #14), and a
 * big polished ball under it that slides on the floor (low friction), so a robot on two wheels and a caster turns
 * on the spot. It is exactly as tall as a loose wheel reaches below a body's side socket (PARTS.md "Wheels"), so a
 * plate or box on two Hjól and a Kúluhjól stands level. Paint: main = dome; metal = plate, ball and bolts.
 */
const CASTER_H = 0.6;                      // socket to the bottom of the ball: a Hjól's radius less the axle height (0.9 − 0.3)
const BALL = 0.27;

/** The caster's shapes: plate, dome, metal ring, ball, bolts. */
function casterShapes(paint) {
  const g = new Group();
  g.add(at(roundBox(0.9, 0.1, 0.9, paint.metal, 0.04, 1), 0, 0.05, 0));                  // plate
  g.add(lathe([[0.4, 0.1], [0.42, 0.16], [0.4, 0.24], [0.33, 0.3], [0.2, 0.33]], paint.main, 16));   // dome
  g.add(at(cylinder(0.43, 0.03, paint.metal, 16), 0, 0.13, 0));                         // metal ring
  g.add(at(ball(BALL, paint.metal, 14), 0, CASTER_H - BALL, 0));                        // the ball
  g.add(bolts([[0.33, 0.1, 0.33], [-0.33, 0.1, 0.33], [0.33, 0.1, -0.33], [-0.33, 0.1, -0.33]], paint.metal, 0.08));
  return g;
}

PARTS.add({
  id: 'mover-caster', family: 'mover', mass: 0.15, power: 'none',
  paint: { main: 'onyx', metal: 'steel', stripe: null },
  size: [0.95, CASTER_H, 0.95],
  sockets: [],
  collider: [
    { type: 'box', size: [0.9, 0.3, 0.9], pos: [0, 0.15, 0] },
    { type: 'ball', r: BALL, pos: [0, CASTER_H - BALL, 0], friction: 0.05 },          // the ball slides
  ],
  /** The caster's meshes (no moving pieces: the ball slides, it doesn't roll). */
  build: look => bakePiece('mover-caster', casterShapes, look),
});

/*
 * Kassafætur (square feet, a gift part): a pair of chunky block feet on a metal crossbar – a bolted flange in the
 * middle, and at each end of the bar a short metal ankle with a glowing ring, a candy block with a metal toe cap and
 * a polished metal sole. They are exactly as tall as a Kúluhjól (a loose wheel's reach below a body's side socket), so
 * a body on two Hjól and Kassafætur stands level, on four points like a car. The soles are smooth metal: they glide
 * over the floor like a sledge's runners, so the wheels beside them still drive and turn the robot – and a robot on
 * feet alone stands still, but slides down a steep slope. No motor (a walking leg is a later part). The weight view
 * counts them as feet. Paint: main = the blocks; metal = flange, crossbar, ankles, toe caps, soles and bolts.
 */
const FEET = { x: 0.9, w: 0.8, d: 1.2, sole: 0.08 };    // each foot's middle (± x), the blocks' width and length, the soles' thickness

/** The feet's shapes: flange, crossbar, and for each foot an ankle with its light ring, block, toe cap and sole; bolts. */
function feetShapes(paint) {
  const g = new Group(), ring = glow(CYAN, 3), y = CASTER_H - FEET.sole;   // y: the soles' top
  g.add(at(roundBox(0.8, 0.1, 0.8, paint.metal, 0.04, 1), 0, 0.05, 0));                    // flange
  g.add(at(roundBox(2 * FEET.x + 0.3, 0.16, 0.36, paint.metal, 0.06, 1), 0, 0.17, 0));     // crossbar
  for (const s of [1, -1]) {
    const x = s * FEET.x;
    g.add(at(roundCylinder(0.2, 0.2, paint.metal, 0.05, 10), x, 0.28, 0));                 // ankle
    g.add(at(cylinder(0.22, 0.04, ring, 10), x, 0.3, 0));                                  // its light ring
    g.add(at(roundBox(FEET.w, 0.2, FEET.d, paint.main, 0.09, 2), x, y - 0.1, 0));          // block
    g.add(at(roundBox(FEET.w - 0.08, 0.16, 0.18, paint.metal, 0.06, 1), x, y - 0.1, FEET.d / 2 - 0.04));   // toe cap
    g.add(at(box(FEET.w - 0.3, 0.04, 0.03, ring), x, y - 0.1, FEET.d / 2 + 0.055));       // a light slit across the toe
    g.add(at(roundBox(FEET.w + 0.04, FEET.sole, FEET.d + 0.04, paint.metal, 0.03, 1), x, CASTER_H - FEET.sole / 2, 0));   // sole
  }
  const spots = [[0.27, 0.1, 0.27], [-0.27, 0.1, 0.27], [0.27, 0.1, -0.27], [-0.27, 0.1, -0.27]];
  for (const x of [FEET.x, -FEET.x]) for (const dx of [0.26, -0.26]) for (const z of [0.4, -0.4]) spots.push([x + dx, y - 0.2, z]);   // on the blocks
  g.add(bolts(spots, paint.metal, 0.07));
  return g;
}

PARTS.add({
  id: 'mover-feet', family: 'mover', mass: 0.5, power: 'none',
  paint: { main: 'onyx', metal: 'steel', stripe: null },
  size: [2.7, CASTER_H, 1.35],                          // both feet, the toes' light slits a little out in front
  sockets: [],
  // the bar, and each foot as one block from its ankle to its sole: smooth metal, it glides (so the weight view counts
  // it as a foot)
  collider: [
    { type: 'box', size: [2 * FEET.x + 0.3, 0.26, 0.4], pos: [0, 0.13, 0] },
    ...[1, -1].map(s => ({ type: 'box', size: [FEET.w + 0.04, CASTER_H - 0.18, FEET.d + 0.04], pos: [s * FEET.x, (CASTER_H + 0.18) / 2, 0], friction: 0.1 })),
  ],
  /** The feet's meshes (no moving pieces). */
  build: look => bakePiece('mover-feet', feetShapes, look),
});

/*
 * Loftþota (air-jet booster, a gift part): a fat candy tank of squeezed air between two metal bands on a bolted
 * flange, a pressure dial on its front, a pipe up each side and a chunky metal nozzle ring on top with a glowing
 * throat. While its button is held it blows a puff of air out of the nozzle (along the part's +Y, away from the
 * robot) and that pushes the robot the other way: on the back of a car it is a short burst of speed (the push and its
 * tank: src/sim/boost.js; the puffs: src/gfx/puffs.js). Air only: nothing burns. A cable gland at the back and one
 * at the front, under the dial: the cable takes the one facing up or back (twinPorts). Paint: main = the tank; metal =
 * flange, bands, pipes, nozzle, glands and bolts.
 */
const JET = 1.5;                           // the nozzle's mouth, above the socket

/** The booster's shapes: flange, tank with bands, dial, pipes, nozzle ring with its throat, gland, bolts. */
function boosterShapes(paint) {
  const g = new Group();
  g.add(at(roundBox(1.1, 0.12, 1.1, paint.metal, 0.05, 1), 0, 0.06, 0));                 // flange
  g.add(at(roundCylinder(0.5, 0.86, paint.main, 0.16, 20), 0, 0.55, 0));                 // air tank
  for (const y of [0.3, 0.8]) g.add(at(cylinder(0.53, 0.1, paint.metal, 20), 0, y, 0));  // bands
  g.add(at(cylinder(0.2, 0.08, paint.metal, 12), 0, 0.55, 0.5, QUARTER, 0, 0));          // pressure dial
  g.add(at(cylinder(0.15, 0.03, glow(CYAN, 3), 12), 0, 0.55, 0.54, QUARTER, 0, 0));      // its glowing face
  for (const x of [0.5, -0.5]) g.add(rod([x, 0.2, -0.22], [x * 0.84, 1.16, -0.22], 0.07, paint.metal, 8));   // pipes
  g.add(at(roundCylinder(0.36, 0.22, paint.metal, 0.06, 16), 0, 1.07, 0));               // neck
  g.add(at(cylinder(0.39, 0.04, glow(CYAN, 3), 16), 0, 1.16, 0));                        // its light ring
  g.add(at(tyre(0.52, 0.36, paint.metal, 20), 0, JET - 0.18, 0));                        // nozzle ring
  g.add(at(cylinder(0.36, 0.3, rubber(), 16), 0, JET - 0.2, 0));                         // dark throat
  g.add(at(cylinder(0.13, 0.04, glow(CYAN, 3), 12), 0, JET - 0.05, 0));                  // the glow in its middle
  for (let i = 0; i < 3; i++) g.add(at(box(0.36, 0.05, 0.09, paint.metal), 0, JET - 0.04, 0, 0, (i / 3) * Math.PI, 0));   // vanes across it
  for (const z of [-0.55, 0.55]) g.add(at(cylinder(0.09, 0.16, paint.metal, 8), 0, 0.2, z, QUARTER, 0, 0));   // cable glands (power in), back and front (under the dial)
  g.add(bolts([[0.42, 0.12, 0.42], [-0.42, 0.12, 0.42], [0.42, 0.12, -0.42], [-0.42, 0.12, -0.42]], paint.metal, 0.08));
  return g;
}

PARTS.add({
  id: 'booster', family: 'mover', mass: 0.5, power: 'tool', level: 1, draw: 3,
  paint: { main: 'aquamarine', metal: 'steel', stripe: null },
  size: [1.15, JET, 1.3],
  sockets: [],
  collider: [{ type: 'cylinder', r: 0.52, h: JET, pos: [0, JET / 2, 0] }],
  jet: { pos: [0, JET, 0], dir: [0, 1, 0] },
  keepClear: [{ type: 'cylinder', r: 0.6, h: 1.6, pos: [0, JET + 0.8, 0] }],             // the air it blows out
  port: [0, 0.2, -0.63], portDir: [0, 0, -1], twinPorts: [{ pos: [0, 0.2, 0.63], dir: [0, 0, 1] }],
  sparkPoint: [0, 1.1, 0.4], smokePoint: [0, 1.2, -0.4],
  /** The booster's meshes (no moving pieces: it pushes with air). */
  build: look => bakePiece('booster', boosterShapes, look),
});
