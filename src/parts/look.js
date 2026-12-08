// @ts-check
/* ---------------------------------------------------------------
   Look family (Skraut): parts that are for show – lights, a horn, an
   antenna, a flag, a screen with eyes, capes, masks and other fun. They
   carry nothing and move nothing; some use power. What they do in the
   test hall (wobble, honk, look about, swing) is only a picture:
   src/gfx/gadgets.js (a cape's cloth: src/gfx/drape.js).
   --------------------------------------------------------------- */
import { Group, Vector2, Vector3 } from 'three/webgpu';
import { at, roundBox, box, cylinder, roundCylinder, ball, tyre, ring, rod, capsule, lathe, sheet, bolts, cog, cutout, drapeSheet } from '../gfx/shapes.js';
import { bakePiece } from '../gfx/merge.js';
import { stripes } from '../gfx/stripes.js';
import { glow, chase, gem, glass, rubber, eyes, waving, swinging } from '../gfx/paint.js';
import { capeOf } from '../gfx/drape.js';
import { PARTS } from './registry.js';

const QUARTER = Math.PI / 2;
const CYAN = 0x3fd8ff;                     // power glows cyan (the HUD's cyan)

/*
 * Ljósaborði (light bar, a gift part): a candy bar on a bolted metal rail with five fat round lamps in metal collars
 * along its top, metal end caps and a glossy black strip down its front. The lamps glow in the robot's light colour
 * (look.glow), and a wave of light chases along them (the chase material, src/gfx/paint.js). They are the robot's own
 * lights, like the brain's eyes (src/gfx/eyeglow.js): a program's lights block recolours them, and in the test hall
 * they are dark without power. A cable gland at the back and one out of each end cap (its front is the glossy
 * strip): the cable takes the one facing up or back (twinPorts). Paint: main = the bar; metal = rail, collars, end caps,
 * glands and bolts; glow = the lamps.
 */
const LAMPS = [-0.8, -0.4, 0, 0.4, 0.8];   // where the lamps sit along the bar

/** The light bar's fixed shapes: rail, bar, collars, end caps, the glossy strip, glands, bolts. */
function barShapes(paint) {
  const g = new Group();
  g.add(at(roundBox(2.4, 0.14, 0.62, paint.metal, 0.05, 1), 0, 0.07, 0));                // rail
  g.add(at(roundBox(2.16, 0.38, 0.5, paint.main, 0.14, 2), 0, 0.31, 0));                 // bar
  g.add(at(roundBox(1.9, 0.14, 0.06, glass(), 0.03, 1), 0, 0.3, 0.25));                  // glossy strip
  for (const x of LAMPS) g.add(at(cylinder(0.21, 0.1, paint.metal, 12), x, 0.52, 0));   // collars
  for (const s of [1, -1]) g.add(at(roundBox(0.16, 0.46, 0.58, paint.metal, 0.06, 1), s * 1.12, 0.3, 0));   // end caps
  g.add(at(cylinder(0.09, 0.16, paint.metal, 6), 0, 0.26, -0.3, QUARTER, 0, 0));         // cable gland (power in; six-sided, for the triangle budget)
  for (const s of [1, -1]) g.add(at(cylinder(0.09, 0.16, paint.metal, 6), s * 1.28, 0.26, 0, 0, 0, QUARTER));   // its twins, out of the end caps
  g.add(bolts([[1.0, 0.14, 0.22], [-1.0, 0.14, 0.22], [1.0, 0.14, -0.22], [-1.0, 0.14, -0.22]], paint.metal, 0.07));
  return g;
}

/** The five lamps, in `paint.main` (the bar's build gives the chase light in the robot's light colour as that paint). */
function lampShapes(paint) {
  const g = new Group();
  for (const x of LAMPS) g.add(at(ball(0.17, paint.main, 12), x, 0.56, 0));
  return g;
}

PARTS.add({
  id: 'light-bar', family: 'look', mass: 0.15, power: 'light', level: 1, draw: 0.5,
  paint: { main: 'amethyst', metal: 'steel', stripe: null },
  size: [2.75, 0.75, 0.75],
  sockets: [],
  collider: [{ type: 'box', size: [2.4, 0.6, 0.62], pos: [0, 0.3, 0] }],
  port: [0, 0.26, -0.38], portDir: [0, 0, -1], twinPorts: [{ pos: [-1.36, 0.26, 0], dir: [-1, 0, 0] }, { pos: [1.36, 0.26, 0], dir: [1, 0, 0] }],
  sparkPoint: [0.6, 0.6, 0], smokePoint: [-0.6, 0.6, 0],
  /** The light bar's meshes (no moving pieces); the lamps are the child named 'lightBar', in the chase light. */
  build(look) {
    const g = bakePiece('light-bar', barShapes, look);
    const lamps = bakePiece('light-bar:lamps', lampShapes, { main: chase(look.glow) });
    lamps.name = 'lightBar';                                                             // the robot's own lights (eyeglow.js)
    return g.add(lamps);
  },
});

/*
 * Sápukúlublásari (bubble blower, a gift part): a candy drum of soapy water on a bolted flange with a glowing
 * window, a little fan housing on top and a fat metal wand ring over it with a shimmering film of soap across – it
 * blows soap bubbles out through the ring (along the part's +Y) that drift up, wobble and pop. The bubbles are only a
 * picture (src/gfx/puffs.js): they touch nothing. It blows while it has power. A cable gland at the back and one at the
 * front: the cable takes the one facing up or back (twinPorts). Paint: main = the drum and the fan housing; metal =
 * flange, band, posts, wand ring, glands and bolts.
 */
const WAND = 1.3;                          // the middle of the wand ring, above the socket

/** The bubble blower's shapes: flange, drum with its window, band, fan housing, posts, wand ring with its film, glands, bolts. */
function blowerShapes(paint) {
  const g = new Group();
  g.add(at(roundBox(1.0, 0.12, 1.0, paint.metal, 0.05, 1), 0, 0.06, 0));                 // flange
  g.add(at(roundCylinder(0.46, 0.6, paint.main, 0.14, 20), 0, 0.42, 0));                 // soap drum
  g.add(at(roundCylinder(0.49, 0.1, paint.metal, 0.03, 20), 0, 0.42, 0));                // band
  g.add(at(capsule(0.09, 0.22, glow(0xff7ad9, 2), 8), 0, 0.42, 0.47, 0, 0, QUARTER));    // the window: pink soap glows in it
  g.add(at(roundCylinder(0.3, 0.2, paint.main, 0.06, 16), 0, 0.8, 0));                   // fan housing
  g.add(at(cylinder(0.33, 0.04, glow(CYAN, 3), 16), 0, 0.74, 0));                        // its light ring
  for (const x of [0.34, -0.34]) g.add(rod([x * 0.7, 0.85, 0], [x, WAND, 0], 0.06, paint.metal, 8));   // posts
  g.add(at(tyre(0.5, 0.16, paint.metal, 20), 0, WAND, 0));                               // wand ring
  g.add(at(cylinder(0.33, 0.02, gem('opal'), 16), 0, WAND, 0));                          // the film of soap across it
  for (const z of [-0.5, 0.5]) g.add(at(cylinder(0.09, 0.16, paint.metal, 8), 0, 0.2, z, QUARTER, 0, 0));   // cable glands (power in), back and front (under the window)
  g.add(bolts([[0.38, 0.12, 0.38], [-0.38, 0.12, 0.38], [0.38, 0.12, -0.38], [-0.38, 0.12, -0.38]], paint.metal, 0.07));
  return g;
}

PARTS.add({
  id: 'bubbles', family: 'look', mass: 0.2, power: 'tool', level: 1, draw: 0.5,
  paint: { main: 'rose-quartz', metal: 'steel', stripe: null },
  size: [1.05, 1.4, 1.2],
  sockets: [],
  collider: [{ type: 'cylinder', r: 0.5, h: WAND + 0.08, pos: [0, (WAND + 0.08) / 2, 0] }],
  blower: { pos: [0, WAND + 0.15, 0], dir: [0, 1, 0] },
  keepClear: [{ type: 'cylinder', r: 0.6, h: 1.4, pos: [0, WAND + 0.8, 0] }],            // where the bubbles come out
  port: [0, 0.2, -0.58], portDir: [0, 0, -1], twinPorts: [{ pos: [0, 0.2, 0.58], dir: [0, 0, 1] }],
  sparkPoint: [0, 0.8, 0.3], smokePoint: [0, 0.9, -0.3],
  /** The bubble blower's meshes (no moving pieces). */
  build: look => bakePiece('bubbles', blowerShapes, look),
});

/** The four bolts of a part's flange: at its corners (x, z) either side of the middle, at height y. */
const flangeBolts = (x, z, y, metal) => bolts([[x, y, z], [-x, y, z], [x, y, -z], [-x, y, -z]], metal, 0.07);

/*
 * Ljós (a lamp): a fat dome of light in a candy drum on a bolted flange, under a cage of two metal hoops with a cap
 * where they cross – a workshop lamp made into a toy. The dome glows in the robot's light colour (look.glow) and is
 * one of the robot's own lights (the mesh named 'lamp', src/gfx/eyeglow.js): a program's lights block recolours it,
 * and in the test hall it is dark without power. A cable gland at the back and one at the front: the cable takes the
 * one facing up or back (twinPorts). Paint: main = the drum; metal = flange, collar, hoops, cap, glands and bolts;
 * glow = the dome.
 */
/** The lamp's fixed shapes: flange, drum, collar, the two hoops and their cap, glands, bolts. */
function lampCage(paint) {
  const g = new Group();
  g.add(at(roundBox(0.9, 0.12, 0.9, paint.metal, 0.05, 1), 0, 0.06, 0));                 // flange
  g.add(at(roundCylinder(0.4, 0.36, paint.main, 0.1, 16), 0, 0.3, 0));                   // drum
  g.add(at(roundCylinder(0.45, 0.1, paint.metal, 0.03, 16), 0, 0.5, 0));                 // collar
  g.add(at(ring(0.4, 0.045, paint.metal, 14), 0, 0.55, 0, QUARTER, 0, 0));               // hoop, left to right
  g.add(at(ring(0.4, 0.045, paint.metal, 14), 0, 0.55, 0, 0, 0, QUARTER));               // hoop, front to back
  g.add(at(roundCylinder(0.13, 0.1, paint.metal, 0.03, 12), 0, 0.98, 0));                // cap where they cross
  for (const z of [-0.46, 0.46]) g.add(at(cylinder(0.09, 0.16, paint.metal, 8), 0, 0.26, z, QUARTER, 0, 0));   // cable glands (power in), back and front
  g.add(flangeBolts(0.34, 0.34, 0.12, paint.metal));
  return g;
}

PARTS.add({
  id: 'light', family: 'look', mass: 0.15, power: 'light', level: 1, draw: 0.5,
  paint: { main: 'citrine', metal: 'steel', stripe: null },
  size: [0.95, 1.1, 1.15],
  sockets: [],
  collider: [{ type: 'cylinder', r: 0.45, h: 1.0, pos: [0, 0.5, 0] }],
  port: [0, 0.26, -0.54], portDir: [0, 0, -1], twinPorts: [{ pos: [0, 0.26, 0.54], dir: [0, 0, 1] }],
  sparkPoint: [0, 0.95, 0], smokePoint: [0, 1.0, 0],
  /** The lamp's meshes (no moving pieces); the dome is the mesh named 'lamp', in the robot's light colour. */
  build(look) {
    const dome = at(ball(0.34, glow(look.glow, 6), 16), 0, 0.55, 0);
    dome.name = 'lamp';                                                                  // one of the robot's own lights (eyeglow.js)
    return bakePiece('light', lampCage, look).add(dome);
  },
});

/*
 * Flauta (a horn): a squeeze horn on a candy post – a fat black rubber bulb behind, a metal throat and a big flared
 * bell in front (along the part's +Z), metal outside and candy inside. It needs no power: the test hall's horn
 * button squeezes it (honks: true – a honk, and the whole horn jumps: src/gfx/gadgets.js). Paint: main = the post
 * and the inside of the bell; metal = flange, throat, collar, the bell's outside and bolts.
 */
const HORN_Y = 0.72;                       // the height of the horn's middle line
// the bell's side profiles ([radius, how far along]): the outside flaring out to the lip, the inside back in to the throat
const BELL_OUT = [[0.16, 0], [0.18, 0.2], [0.26, 0.4], [0.4, 0.56], [0.56, 0.66], [0.6, 0.7]];
const BELL_IN = [[0.6, 0.7], [0.53, 0.69], [0.38, 0.57], [0.24, 0.41], [0.14, 0.2], [0, 0.18]];

/** The horn's shapes: flange, post, throat, collar, the bell (outside and inside), the rubber bulb, bolts. */
function hornShapes(paint) {
  const g = new Group();
  g.add(at(roundBox(0.8, 0.12, 0.8, paint.metal, 0.05, 1), 0, 0.06, 0));                 // flange
  g.add(at(roundBox(0.42, 0.5, 0.42, paint.main, 0.12, 2), 0, 0.36, 0));                 // post
  g.add(at(roundCylinder(0.2, 0.52, paint.metal, 0.05, 14), 0, HORN_Y, -0.04, QUARTER, 0, 0));   // throat
  g.add(at(roundCylinder(0.25, 0.12, paint.metal, 0.04, 14), 0, HORN_Y, -0.3, QUARTER, 0, 0));   // collar round the bulb's neck
  g.add(at(lathe(BELL_OUT, paint.metal, 24), 0, HORN_Y, 0.15, QUARTER, 0, 0));           // the bell's outside
  g.add(at(lathe(BELL_IN, paint.main, 24), 0, HORN_Y, 0.15, QUARTER, 0, 0));             // …and its inside
  g.add(at(ball(0.34, rubber(), 16), 0, HORN_Y, -0.56));                                 // the rubber bulb
  g.add(flangeBolts(0.3, 0.3, 0.12, paint.metal));
  return g;
}

PARTS.add({
  id: 'horn', family: 'look', mass: 0.2, power: 'none',
  paint: { main: 'ruby', metal: 'brass', stripe: null },
  size: [1.25, 1.4, 1.85],
  sockets: [],
  collider: [{ type: 'box', size: [1.0, 1.3, 1.7], pos: [0, 0.66, -0.02] }],
  honks: true,
  keepClear: [{ type: 'cylinder', r: 0.6, h: 0.9, pos: [0, HORN_Y, 1.3], rot: [QUARTER, 0, 0] }],   // in front of the bell
  /** The horn's meshes (no moving pieces). */
  build: look => bakePiece('horn', hornShapes, look),
});

/*
 * Loftnet (an antenna): a tall springy whip on a coil spring, with two candy beads on it and a glowing ball on its
 * tip in the robot's light colour (the mesh named 'antennaTip', one of the robot's own lights). It needs no power.
 * In the test hall it wobbles as the robot starts, stops and turns (sways: true – only the picture leans,
 * src/gfx/gadgets.js; in the physics it is a stiff rod). Paint: main = the beads; metal = foot, spring and whip;
 * glow = the tip.
 */
const WHIP = 2.25;                         // the height of the middle of the antenna's tip

/** The antenna's fixed shapes: foot, the spring's four coils, the whip and its two beads. */
function whipShapes(paint) {
  const g = new Group();
  g.add(at(roundCylinder(0.3, 0.12, paint.metal, 0.04, 14), 0, 0.06, 0));                // foot
  for (let i = 0; i < 4; i++) g.add(at(ring(0.15, 0.045, paint.metal, 12), 0, 0.17 + i * 0.1, 0));   // the spring's coils
  g.add(rod([0, 0.1, 0], [0, WHIP, 0], 0.06, paint.metal, 8));                           // whip
  g.add(at(ball(0.14, paint.main, 12), 0, 0.95, 0), at(ball(0.11, paint.main, 12), 0, 1.55, 0));   // beads
  return g;
}

PARTS.add({
  id: 'antenna', family: 'look', mass: 0.06, power: 'none',
  paint: { main: 'topaz', metal: 'steel', stripe: null },
  size: [0.65, 2.5, 0.65],
  sockets: [],
  collider: [{ type: 'capsule', r: 0.14, h: 2.0, pos: [0, 1.2, 0] }],
  sways: true,
  /** The antenna's meshes (no moving pieces); its tip is the mesh named 'antennaTip', in the robot's light colour. */
  build(look) {
    const tip = at(ball(0.17, glow(look.glow, 3), 12), 0, WHIP, 0);
    tip.name = 'antennaTip';                                                             // one of the robot's own lights (eyeglow.js)
    return bakePiece('antenna', whipShapes, look).add(tip);
  },
});

/*
 * Fáni (a flag): a metal pole on a round foot with a candy sleeve, a ball on top, and a thick cloth flag tied to it
 * with two rings, flying backwards (along the part's −Z). The cloth wears the part's main paint, and its stripe
 * colour as a band along its middle; it waves by itself (the group named 'cloth' stays out of the glued robot, and
 * its material sways it: waving() in src/gfx/paint.js – only the picture moves). It needs no power. Paint: main = the
 * sleeve and the cloth; metal = foot, pole, ball and rings; stripe = the band on the cloth.
 */
const CLOTH = { h: 0.8, length: 1.2, y: 1.82 };   // the cloth: its height and length, and the height of its middle

/** The flag's fixed shapes: foot, sleeve, pole, the ball on top and the two rings that hold the cloth. */
function poleShapes(paint) {
  const g = new Group();
  g.add(at(roundCylinder(0.3, 0.12, paint.metal, 0.04, 14), 0, 0.06, 0));                // foot
  g.add(at(roundCylinder(0.15, 0.34, paint.main, 0.05, 12), 0, 0.28, 0));                // sleeve
  g.add(rod([0, 0.1, 0], [0, 2.3, 0], 0.06, paint.metal, 8));                            // pole
  g.add(at(ball(0.14, paint.metal, 12), 0, 2.36, 0));                                    // the ball on top
  for (const y of [CLOTH.y - 0.3, CLOTH.y + 0.3]) g.add(at(ring(0.09, 0.035, paint.metal, 10), 0, y, 0));   // rings
  return g;
}

PARTS.add({
  id: 'flag', family: 'look', mass: 0.1, power: 'none',
  paint: { main: 'ruby', metal: 'steel', stripe: { pattern: 'racing', color: 'pearl' } },
  stripeZones: ['face'],
  size: [0.65, 2.55, 2.65],
  sockets: [],
  collider: [
    { type: 'capsule', r: 0.12, h: 2.1, pos: [0, 1.25, 0] },
    { type: 'box', size: [0.1, CLOTH.h, CLOTH.length], pos: [0, CLOTH.y, -0.06 - CLOTH.length / 2] },
  ],
  /** The flag's meshes (no moving pieces); the cloth (and its band) is the group named 'cloth', which waves. */
  build(look) {
    const cloth = at(new Group(), 0, CLOTH.y, -0.06 - CLOTH.length / 2);
    cloth.name = 'cloth';                                                                // stays a mesh of its own (build.js)
    cloth.add(sheet(0.06, CLOTH.h, CLOTH.length, waving(look.keys.main, CLOTH.length)));
    if (look.keys.stripe) cloth.add(sheet(0.075, 0.26, CLOTH.length, waving(look.keys.stripe, CLOTH.length)));
    return bakePiece('flag', poleShapes, look).add(cloth);
  },
});

/*
 * Augnaskjár (an eye screen): a chunky little monitor on a neck – a candy case with metal ear knobs, a glossy black
 * glass front and, on it, two big round eyes of light that blink, wander and look the way the robot turns (the mesh
 * named 'eyeScreen', one of the robot's own lights, in the robot's light colour: eyes() in src/gfx/paint.js; where
 * they look is set by src/gfx/gadgets.js – only a picture). In the test hall the screen is dark without power.
 * A cable gland on the back plate and one out of each ear knob (its front is the face): the cable takes the one
 * facing up or back (twinPorts). Paint: main = the case; metal = flange, neck, ear knobs, back plate, glands and bolts;
 * glow = the eyes.
 */
const FACE = { w: 1.16, h: 0.66, y: 0.92 };   // the eyes' picture: its width and height, and the height of its middle

/** The eye screen's fixed shapes: flange, neck, case, glass, ear knobs, back plate, glands, bolts. */
function monitorShapes(paint) {
  const g = new Group();
  g.add(at(roundBox(0.9, 0.12, 0.7, paint.metal, 0.05, 1), 0, 0.06, 0));                 // flange
  g.add(at(roundCylinder(0.17, 0.34, paint.metal, 0.04, 12), 0, 0.27, 0));               // neck
  g.add(at(roundBox(1.5, 1.0, 0.5, paint.main, 0.16, 3), 0, FACE.y, 0));                 // case
  g.add(at(roundBox(1.26, 0.76, 0.08, glass(), 0.04, 1), 0, FACE.y, 0.23));              // glass
  for (const s of [1, -1]) g.add(at(roundCylinder(0.17, 0.12, paint.metal, 0.04, 12), s * 0.78, FACE.y, 0, 0, 0, QUARTER));   // ear knobs
  g.add(at(roundBox(0.8, 0.5, 0.1, paint.metal, 0.04, 1), 0, FACE.y, -0.27));            // back plate
  g.add(at(cylinder(0.09, 0.16, paint.metal, 8), 0, FACE.y, -0.36, QUARTER, 0, 0));      // cable gland (power in)
  for (const s of [1, -1]) g.add(at(cylinder(0.09, 0.16, paint.metal, 8), s * 0.92, FACE.y, 0, 0, 0, QUARTER));   // its twins, out of the ear knobs
  g.add(flangeBolts(0.34, 0.24, 0.12, paint.metal));
  return g;
}

PARTS.add({
  id: 'eye-screen', family: 'look', mass: 0.2, power: 'light', level: 1, draw: 0.5,
  paint: { main: 'sapphire', metal: 'steel', stripe: null },
  size: [2.05, 1.5, 0.95],
  sockets: [],
  collider: [
    { type: 'box', size: [1.5, 1.0, 0.5], pos: [0, FACE.y, 0] },
    { type: 'cylinder', r: 0.3, h: 0.44, pos: [0, 0.22, 0] },
  ],
  keepClear: [{ type: 'box', size: [1.4, 0.9, 1.2], pos: [0, FACE.y, 0.9] }],            // its face, and the space in front of it
  port: [0, FACE.y, -0.44], portDir: [0, 0, -1], twinPorts: [{ pos: [-1.0, FACE.y, 0], dir: [-1, 0, 0] }, { pos: [1.0, FACE.y, 0], dir: [1, 0, 0] }],
  sparkPoint: [0.5, 1.4, 0], smokePoint: [-0.5, 1.4, 0],
  /** The eye screen's meshes (no moving pieces); the eyes are the mesh named 'eyeScreen', in the robot's light colour. */
  build(look) {
    const face = at(box(FACE.w, FACE.h, 0.02, eyes(look.glow, FACE.w, FACE.h)), 0, FACE.y, 0.275);
    face.name = 'eyeScreen';                                                             // one of the robot's own lights (eyeglow.js)
    face.userData.gaze = new Vector2();                                                  // where its eyes look (gadgets.js)
    face.userData.face = new Vector3(1, 0, 0);                                           // its face: lids, happy arcs, a wink (character.js)
    return bakePiece('eye-screen', monitorShapes, look).add(face);
  },
});

/*
 * Axlagaddar (shoulder spikes, a gift part): three round-tipped toy spikes in a row on a candy dome, on a riveted
 * metal pad – the big one in the middle, the two smaller ones leaning out. Soft and round at the tips: nothing sharp
 * (they are for looks, not for hitting). On a servo's disk they turn with the arm, like a shoulder. Paint: main = the
 * dome and the spikes; metal = the pad, the spikes' collars and the rivets.
 */
const SPIKES = [{ x: 0, h: 0.75, lean: 0 }, { x: 0.32, h: 0.55, lean: -0.42 }, { x: -0.32, h: 0.55, lean: 0.42 }];   // place, height, lean out
const SPIKE_BASE = 0.27;                   // the spikes stand on the dome this high

/** One spike, h tall from its foot, standing up: a fat, bulging cone with a big round tip – a toy's, not a blade's. */
function spike(paint, h) {
  const g = new Group(), tip = 0.1;
  g.add(lathe([[0.2, 0], [0.21, 0.15 * h], [0.17, 0.45 * h], [0.12, 0.75 * h], [0.085, h - tip]], paint.main, 12));
  g.add(at(ball(tip, paint.main, 10), 0, h - tip, 0));                                   // its round tip
  g.add(at(roundCylinder(0.23, 0.09, paint.metal, 0.03, 12), 0, 0.03, 0));               // its collar
  return g;
}

/** The spikes' shapes: pad, dome, spikes, rivets. */
function spikeShapes(paint) {
  const g = new Group();
  g.add(at(roundCylinder(0.56, 0.14, paint.metal, 0.05, 20), 0, 0.07, 0));               // pad
  g.add(lathe([[0.48, 0.12], [0.46, 0.2], [0.36, 0.27], [0.12, 0.3]], paint.main, 20)); // dome
  for (const { x, h, lean } of SPIKES) g.add(at(spike(paint, h), x, SPIKE_BASE - Math.abs(x) * 0.25, 0, 0, 0, lean));
  g.add(bolts([0, 1, 2, 3, 4, 5].map(i => [Math.cos((i + 0.5) * Math.PI / 3) * 0.47, 0.14, Math.sin((i + 0.5) * Math.PI / 3) * 0.47]), paint.metal, 0.06));
  return g;
}

PARTS.add({
  id: 'shoulder-spikes', family: 'look', mass: 0.15, power: 'none',
  paint: { main: 'onyx', metal: 'steel', stripe: null },
  size: [1.25, 1.05, 1.15],
  sockets: [],
  collider: [{ type: 'cylinder', r: 0.56, h: 0.3, pos: [0, 0.15, 0] }, { type: 'box', size: [1.1, 0.75, 0.4], pos: [0, 0.65, 0] }],
  /** The spikes' meshes (no moving pieces). */
  build: look => bakePiece('shoulder-spikes', spikeShapes, look),
});

/*
 * Hnoðplata (riveted plate, a gift part): a square candy armour plate with a raised panel in its middle, held on by
 * a row of fat metal rivets round its edge. For a robot's sides, front or top; it has a socket in its middle, so
 * spikes or a light can go on it. Paint: main = the plate and its panel; metal = the rivets; stripe = over the plate.
 */
const PLATE = { size: /** @type {Vec3} */ ([1.4, 0.2, 1.4]), bevel: 0.08, run: 'z', face: 'y' };    // the plate (and its stripes' zone)
const PANEL = 0.1;                        // how far the middle panel stands up from the plate

/** The plate's shapes: plate, raised panel, rivets round the edge. */
function plateShapes(paint) {
  const g = new Group(), [w, h] = PLATE.size, edge = w / 2 - 0.15, spots = [];
  g.add(at(roundBox(...PLATE.size, paint.main, PLATE.bevel, 2), 0, h / 2, 0));           // plate
  g.add(at(roundBox(0.8, PANEL + 0.06, 0.8, paint.main, 0.06, 2), 0, h + PANEL / 2 - 0.03, 0));    // raised panel
  for (const t of [-1, -0.5, 0, 0.5, 1]) {
    for (const [x, z] of [[t * edge, edge], [t * edge, -edge], [edge, t * edge], [-edge, t * edge]]) {
      if (!spots.some(p => p[0] === x && p[2] === z)) spots.push([x, h, z]);
    }
  }
  g.add(bolts(spots, paint.metal, 0.1));
  return g;
}

PARTS.add({
  id: 'plate-riveted', family: 'look', mass: 0.3, power: 'none',
  paint: { main: 'emerald', metal: 'steel', stripe: null },
  stripeZones: ['top'],
  size: [1.4, 0.35, 1.4],                    // the plate, its raised panel and its rivets' heads
  sockets: [{ id: 'face', pos: [0, PLATE.size[1] + PANEL, 0], normal: [0, 1, 0], size: 's' }],
  collider: [{ type: 'box', size: PLATE.size, pos: [0, PLATE.size[1] / 2, 0] }, { type: 'box', size: [0.8, PANEL, 0.8], pos: [0, PLATE.size[1] + PANEL / 2, 0] }],
  /** The plate's meshes (no moving pieces); its stripes lie over the plate. */
  build(look) {
    const g = bakePiece('plate-riveted', plateShapes, look);
    if (look.stripe) g.add(at(stripes(look.pattern, look.stripe, PLATE), 0, PLATE.size[1] / 2, 0));
    return g;
  },
});

/*
 * Capes (Skikkja, Herðaslá): a cloth on a chunky collar. The cloth hangs from the collar along the part's −Z (down,
 * on a back socket: made for Heili's back), and swings and flutters as the robot drives – the group named CAPE
 * (src/gfx/drape.js, only a picture: the cloth has no physics shape, so it never stops a wheel or tips the robot; it
 * hangs straight down on any socket). Paint: main = the cape's outside; metal = the collar and its bolts; stripe = the
 * lining and the stripes on the cape: down it for racing, twin and pin, across it near the hem for the others.
 */
const STRIPES = { racing: [[0.42, 0.58]], twin: [[0.28, 0.36], [0.64, 0.72]], pin: [[0.475, 0.525]] };   // stripes down a cape (across it: 0–1)
const BANDS = [[0.6, 0.66], [0.8, 0.86]];                                                // stripes across a cape (down it: 0–1)

/** A cape's cloth group (capeOf): the cloth (outside in main, lining in the stripe colour) and its stripes. */
function capeCloth(look, cloth) {
  const { main, stripe } = look.keys, paint = swinging(main, cloth.length);
  const meshes = [drapeSheet(cloth, [paint, swinging(stripe ?? main, cloth.length)])];
  if (stripe) {
    const band = swinging(stripe, cloth.length), down = STRIPES[look.pattern];
    for (const across of down ?? []) meshes.push(drapeSheet(cloth, band, { across, lift: 0.03 }));
    if (!down) for (const span of BANDS) meshes.push(drapeSheet(cloth, band, { down: span, lift: 0.03 }));
  }
  return capeOf(meshes, cloth);
}

/*
 * Skikkja (a cape): a long show cape that flares out towards its hem, on a fat metal collar bar with a candy clasp at
 * each end (a metal cup holding a candy ball).
 */
const LONG = { length: 2.6, top: 2.0, hem: 2.9, thick: 0.09, wrap: 0.3 };

/** The long cape's collar: the bar, its two clasps and bolts. */
function collarShapes(paint) {
  const g = new Group();
  g.add(at(roundBox(2.3, 0.26, 0.34, paint.metal, 0.11, 2), 0, 0.13, 0));                 // collar bar
  for (const s of [1, -1]) {
    g.add(at(roundCylinder(0.27, 0.12, paint.metal, 0.04, 10), s * 1.02, 0.3, 0));        // clasp cup
    g.add(at(ball(0.2, paint.main, 12), s * 1.02, 0.38, 0));                             // its candy ball
  }
  g.add(bolts([[0.55, 0.26, 0], [-0.55, 0.26, 0], [0, 0.26, 0]], paint.metal, 0.07));
  return g;
}

PARTS.add({
  id: 'cape', family: 'look', mass: 0.12, power: 'none',
  paint: { main: 'ruby', metal: 'brass', stripe: { pattern: 'bands', color: 'citrine' } },
  stripeZones: ['face'],
  size: [3.05, 0.6, 5.5],
  sockets: [],
  collider: [{ type: 'box', size: [2.3, 0.3, 0.34], pos: [0, 0.15, 0] }],              // the collar only: the cloth is a picture
  /** The cape's meshes (no moving pieces); the cloth is the group named CAPE, which hangs and swings. */
  build(look) {
    return bakePiece('cape', collarShapes, look).add(at(capeCloth(look, LONG), 0, 0.12, -0.1));
  },
});

/*
 * Herðaslá (a shoulder cape): a short, wide cape with a hem of four round tongues, under a tall stand-up collar in
 * candy with a metal roll along its top, on a metal bar with a candy button at each shoulder.
 */
const SHORT = { length: 1.35, top: 2.3, hem: 3.3, thick: 0.1, wrap: 0.45, tongues: 4, cut: 0.3 };
const RUFF = { tilt: -0.35, h: 0.72 };     // the stand-up collar: how far it leans out, how tall it is

/** The shoulder cape's collar: the bar, the stand-up collar and its roll, the buttons, bolts. */
function ruffShapes(paint) {
  const g = new Group(), up = RUFF.h / 2, y = 0.2 - up * Math.sin(RUFF.tilt), z = 0.04 + up * Math.cos(RUFF.tilt);
  g.add(at(roundBox(2.5, 0.24, 0.3, paint.metal, 0.1, 2), 0, 0.12, 0));                  // bar
  g.add(at(roundBox(2.4, 0.16, RUFF.h, paint.main, 0.07, 2), 0, 0.2 - (up * Math.sin(RUFF.tilt)) / 2, z, RUFF.tilt, 0, 0));   // stand-up collar
  g.add(at(roundCylinder(0.1, 2.5, paint.metal, 0.04, 12), 0, y + 0.02, 0.04 + RUFF.h * Math.cos(RUFF.tilt), 0, 0, QUARTER));   // the roll along its top
  for (const s of [1, -1]) g.add(at(roundCylinder(0.22, 0.14, paint.main, 0.05, 12), s * 1.2, 0.3, -0.02));   // buttons
  g.add(bolts([[0.6, 0.24, -0.06], [-0.6, 0.24, -0.06]], paint.metal, 0.07));
  return g;
}

PARTS.add({
  id: 'cape-short', family: 'look', mass: 0.12, power: 'none',
  paint: { main: 'amethyst', metal: 'brass', stripe: { pattern: 'twin', color: 'citrine' } },
  stripeZones: ['face'],
  size: [3.4, 0.7, 2.9],
  sockets: [],
  collider: [{ type: 'box', size: [2.5, 0.4, 1.0], pos: [0, 0.2, 0.35] }],             // the collars only: the cloth is a picture
  /** The shoulder cape's meshes (no moving pieces); the cloth is the group named CAPE, which hangs and swings. */
  build(look) {
    return bakePiece('cape-short', ruffShapes, look).add(at(capeCloth(look, SHORT), 0, 0.14, -0.12));
  },
});

/*
 * Masks (Augngríma, Glímugríma, Skyggni): a chunky face for the robot, made for a front socket (Heili's front, at its
 * mouth): the face looks out along the part's +Y with its top towards −Z, so it covers Heili's visor. Behind the eye
 * holes (or on the glass) are two big eyes of light – an eye screen's eyes (the mesh named 'eyeScreen', in the robot's
 * light colour, eyes() in src/gfx/paint.js): they blink, look the way the robot turns and make its personality's faces.
 */
const MASK_EYES = { y: 0.68, w: 1.16, h: 0.44, scale: 1.3 };   // the eyes' picture: its middle's height on the face, its size (scaled up by `scale`)

/**
 * A mask's eyes of light, `y` out from its socket (facing +Y, the picture's top towards −Z). Set just behind the front of
 * a mask's plate, inside it: they show only through its eye holes, near the front (not down a deep tunnel).
 */
function maskEyes(look, y) {
  const face = at(box(MASK_EYES.w, MASK_EYES.h, 0.02, eyes(look.glow, MASK_EYES.w, MASK_EYES.h)), 0, y, -MASK_EYES.y, -QUARTER, 0, 0);
  face.scale.setScalar(MASK_EYES.scale);
  face.name = 'eyeScreen';                                                             // one of the robot's own lights (eyeglow.js)
  face.userData.gaze = new Vector2();                                                  // where its eyes look (gadgets.js)
  face.userData.face = new Vector3(1, 0, 0);                                           // its face: lids, happy arcs, a wink (character.js)
  return face;
}

/** Points [x, up] round a shape that is the same on both sides, from its right half (from the top middle round to the bottom middle). */
const mirrored = half => [...half, ...half.slice(1, -1).reverse().map(([x, up]) => [-x, up])];

/** The eye holes of a mask: [x, up, r] each. */
const EYE_HOLES = [[0.38, MASK_EYES.y, 0.3], [-0.38, MASK_EYES.y, 0.3]];

/*
 * Augngríma (an eye mask): a band across the eyes, swept up at its tips, with metal rims round the eye holes and a fat
 * metal knot on its side, where two tails hang down and flutter as the robot drives (the group named CAPE, like a
 * cape's cloth). Paint: main = the band and the tails; metal = the rims and the knot.
 */
const BAND = mirrored([[0, 1.04], [0.45, 1.1], [1.0, 1.1], [1.42, 1.02], [1.48, 0.8], [1.32, 0.42], [0.85, 0.28], [0.35, 0.3], [0, 0.32]]);
const TAIL = { length: 1.05, top: 0.26, hem: 0.34, thick: 0.07, tongues: 1, cut: 0.14 };
const KNOT = [1.45, 0.2, 0.72];             // the knot: x, out, up

/** The eye mask's shapes: the band, the eye rims, the knot. */
function bandShapes(paint) {
  const g = new Group();
  g.add(at(cutout(BAND, EYE_HOLES, 0.2, paint.main, 0.07), 0, 0.06, 0));
  for (const [x, up] of EYE_HOLES) g.add(at(ring(0.3, 0.045, paint.metal, 14), x, 0.26, -up));
  g.add(at(ball(0.19, paint.metal, 14), KNOT[0], KNOT[1], -KNOT[2]));
  return g;
}

PARTS.add({
  id: 'mask-band', family: 'look', mass: 0.1, power: 'none', face: true,
  paint: { main: 'onyx', metal: 'steel', stripe: null },
  size: [3.55, 0.45, 2.6],
  sockets: [],
  collider: [{ type: 'box', size: [3.0, 0.3, 0.84], pos: [0, 0.15, -0.69] }],
  /** The eye mask's meshes (no moving pieces): its eyes (the mesh named 'eyeScreen') and its tails (the group named CAPE). */
  build(look) {
    const paint = swinging(look.keys.main, TAIL.length);
    const tails = capeOf([at(drapeSheet(TAIL, paint), 0.14, 0, 0), at(drapeSheet(TAIL, paint), -0.14, 0, -0.06)], TAIL);
    return bakePiece('mask-band', bandShapes, look).add(maskEyes(look, 0.215), at(tails, KNOT[0], KNOT[1] - 0.05, -KNOT[2] + 0.1, 0, Math.PI, 0));
  },
});

/*
 * Glímugríma (a show-wrestler's mask): a big shield-shaped face plate over the whole face with a raised ridge from its
 * chin to its crest, a bold flame-shaped patch round each eye hole sweeping up and out, a metal mouth grille, and on top
 * a metal cog crest with a candy gem in its middle – our own sign, no real wrestler's. Paint: main = the plate and the
 * gem; metal = the cog and the grille; stripe = the ridge and the eye flames (metal without stripes).
 */
const HOOD = mirrored([[0, 1.12], [0.7, 1.1], [1.12, 0.98], [1.28, 0.66], [1.22, 0.24], [0.95, -0.1], [0.5, -0.3], [0, -0.34]]);

// the flame round the right eye hole: [x, up] round it, from the inner corner over the top, out to its tip and back under
const FLAME = [[0.04, 0.74], [0.12, 0.96], [0.34, 1.04], [0.62, 1.02], [0.86, 0.98], [1.06, 1.08], [0.98, 0.8], [0.8, 0.5], [0.52, 0.34], [0.24, 0.36], [0.08, 0.52]];

/** The wrestler's mask's shapes: plate, grille, crest. */
function hoodShapes(paint) {
  const g = new Group();
  g.add(at(cutout(HOOD, EYE_HOLES, 0.22, paint.main, 0.08), 0, 0.03, 0));
  g.add(at(roundBox(0.78, 0.08, 0.26, paint.metal, 0.04, 1), 0, 0.29, 0.02));           // mouth grille …
  for (const x of [-0.24, 0, 0.24]) g.add(at(box(0.08, 0.06, 0.2, rubber()), x, 0.33, 0.02));   // … and its slots
  g.add(at(cog(0.4, 0.14, 8, paint.metal), 0, 0.27, -1.22));                             // the crest
  g.add(at(ball(0.16, paint.main, 14), 0, 0.36, -1.22));                                 // its gem
  return g;
}

/** The wrestler's mask's trim, all in paint.main (its build gives the stripe colour, or the metal, as that): ridge, brows, eye rims. */
function hoodTrim(paint) {
  const g = new Group();
  g.add(at(roundBox(0.14, 0.12, 1.4, paint.main, 0.05, 1), 0, 0.28, -0.5));               // the ridge, chin to crest (between the eyes)
  for (const s of [1, -1]) {                                                             // the eye flames, the left one the right's mirror
    g.add(at(cutout(FLAME.map(([x, up]) => [s * x, up]), [[s * EYE_HOLES[0][0], MASK_EYES.y, EYE_HOLES[0][2]]], 0.07, paint.main, 0.025), 0, 0.26, 0));
  }
  return g;
}

PARTS.add({
  id: 'mask-hood', family: 'look', mass: 0.1, power: 'none', face: true,
  paint: { main: 'sapphire', metal: 'steel', stripe: { pattern: 'racing', color: 'citrine' } },
  stripeZones: ['face'],
  size: [2.65, 0.55, 3.3],
  sockets: [],
  collider: [{ type: 'box', size: [2.56, 0.3, 1.5], pos: [0, 0.15, -0.39] }, { type: 'cylinder', r: 0.4, h: 0.2, pos: [0, 0.27, -1.22] }],
  /** The wrestler's mask's meshes (no moving pieces); its eyes are the mesh named 'eyeScreen'. */
  build(look) {
    const trim = bakePiece('mask-hood:trim', hoodTrim, { main: look.stripe ?? look.metal });
    return bakePiece('mask-hood', hoodShapes, look).add(trim, maskEyes(look, 0.205));
  },
});

/*
 * Skyggni (a visor): a racer's wrap-round visor of glossy black glass in a metal frame, its eyes of light on the glass,
 * with a fat candy pod at each end and a little fin swept back off each pod. Paint: main = the pods and fins; metal =
 * the frame and bolts; stripe = a line along the top of the frame.
 */
/** The visor's shapes: glass, frame, pods, fins, bolts. */
function visorShapes(paint) {
  const g = new Group(), y = MASK_EYES.y;
  g.add(at(roundBox(2.3, 0.2, 0.72, glass(), 0.08, 2), 0, 0.11, -y));                   // the glass
  for (const up of [y + 0.42, y - 0.42]) g.add(at(roundBox(2.5, 0.2, 0.16, paint.metal, 0.07, 2), 0, 0.12, -up));   // the frame, above and below
  for (const s of [1, -1]) {
    g.add(at(roundCylinder(0.34, 0.34, paint.main, 0.1, 12), s * 1.3, 0.36, -y, 0, 0, QUARTER));   // pod
    g.add(at(roundBox(0.14, 0.5, 0.55, paint.main, 0.06, 1), s * 1.36, 0.42, -y - 0.42, -0.5, 0, 0));   // its fin
  }
  g.add(bolts([[1.49, 0.36, -y, 'x'], [-1.49, 0.36, -y, 'x']], paint.metal, 0.1));
  return g;
}

PARTS.add({
  id: 'mask-visor', family: 'look', mass: 0.1, power: 'none', face: true,
  paint: { main: 'topaz', metal: 'gunmetal', stripe: null },
  stripeZones: ['face'],
  size: [3.15, 0.8, 2.95],
  sockets: [],
  collider: [{ type: 'box', size: [3.0, 0.7, 1.1], pos: [0, 0.35, -0.78] }],
  /** The visor's meshes (no moving pieces); its eyes (the mesh named 'eyeScreen') lie on the glass; its stripe on the frame. */
  build(look) {
    const g = bakePiece('mask-visor', visorShapes, look).add(maskEyes(look, 0.225));
    if (look.stripe) g.add(at(roundBox(2.1, 0.06, 0.08, look.stripe, 0.025, 1), 0, 0.235, -(MASK_EYES.y + 0.42)));
    return g;
  },
});
