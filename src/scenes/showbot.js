/* ---------------------------------------------------------------
   The showcase robot for the M0 beauty test: a chunky emerald
   3-wheeler with steel joints, brass caps, an amber racing stripe and
   glowing eyes. From M1 on, robots are built from real parts; this
   one shows what those parts should look like.
   Origin = the floor under the robot, +Z = the way it faces.
   --------------------------------------------------------------- */
import { Group } from 'three/webgpu';
import { roundBox, cylinder, ball, capsule, tyre, bolts, rod } from '../gfx/shapes.js';
import { gem, metal, glow, rubber, glass } from '../gfx/paint.js';

const QUARTER = Math.PI / 2;

/** Put a mesh at a position (and optional rotation) and return it, so parts read as one line each. */
const at = (m, x, y, z, rx = 0, ry = 0, rz = 0) => { m.position.set(x, y, z); m.rotation.set(rx, ry, rz); return m; };

/** A wheel on the robot's side: rubber tyre, steel hub, brass cap. side = -1 left, 1 right. */
function wheel(side) {
  const g = new Group();
  g.add(at(tyre(1, 0.85, rubber()), 0, 0, 0, 0, 0, QUARTER));
  g.add(at(cylinder(0.58, 0.8, metal('steel')), 0, 0, 0, 0, 0, QUARTER));
  g.add(at(cylinder(0.26, 0.9, metal('brass')), 0, 0, 0, 0, 0, QUARTER));
  g.add(bolts([0, 1, 2, 3, 4].map(i => {
    const a = (i / 5) * Math.PI * 2;
    return [side * 0.42, Math.cos(a) * 0.4, Math.sin(a) * 0.4, 'x'];
  }), metal('chrome'), 0.07));
  return g;
}

/** An arm hanging from a shoulder servo disk. raise = how far it is lifted (radians). */
function arm(side, raise) {
  const shoulder = new Group();
  shoulder.add(at(cylinder(0.62, 0.36, metal('steel')), 0, 0, 0, 0, 0, QUARTER));
  shoulder.add(at(cylinder(0.24, 0.42, metal('brass')), 0, 0, 0, 0, 0, QUARTER));
  const limb = new Group();
  limb.add(at(roundBox(0.72, 1.5, 0.72, gem('emerald'), 0.26), side * 0.42, -0.75, 0));
  limb.add(at(cylinder(0.3, 0.8, metal('gunmetal')), side * 0.42, -1.55, 0, 0, 0, QUARTER));   // wrist
  limb.add(at(roundBox(0.22, 0.62, 0.42, metal('steel'), 0.09), side * 0.42 - 0.2, -1.95, 0));  // claw fingers
  limb.add(at(roundBox(0.22, 0.62, 0.42, metal('steel'), 0.09), side * 0.42 + 0.2, -1.95, 0));
  limb.rotation.z = side * raise;                  // lift the arm out to the side (a wave, not a punch)
  shoulder.add(limb);
  shoulder.position.set(side * 1.68, 3.25, 0);
  return shoulder;
}

/** The whole robot. Returns a Group, plus `eyes` and `antennaTip` so the scene can animate them. */
export function showbot() {
  const bot = new Group();
  // chassis and wheels (two driven wheels at the back, a ball caster in front)
  bot.add(at(roundBox(3.4, 0.9, 4, metal('gunmetal'), 0.3), 0, 1.05, 0));
  bot.add(at(wheel(-1), -2.15, 1, -0.8), at(wheel(1), 2.15, 1, -0.8));
  bot.add(at(cylinder(0.32, 0.5, metal('steel')), 0, 0.8, 1.55), at(ball(0.42, metal('chrome')), 0, 0.42, 1.55));

  // body with an amber racing stripe, a steel grille and chrome bolts
  bot.add(at(roundBox(3, 2.4, 2.8, gem('emerald'), 0.4), 0, 2.7, 0));
  bot.add(at(roundBox(0.8, 0.1, 2.84, gem('amber'), 0.04), 0, 3.9, 0));
  bot.add(at(roundBox(0.8, 2.0, 0.1, gem('amber'), 0.04), 0, 2.75, 1.4));
  for (let i = 0; i < 4; i++) bot.add(at(roundBox(1.9, 0.14, 0.14, metal('steel'), 0.06), 0, 2.15 + i * 0.32, 1.47));
  bot.add(bolts([[-1.2, 3.6, 1.42, 'z'], [1.2, 3.6, 1.42, 'z'], [-1.2, 1.85, 1.42, 'z'], [1.2, 1.85, 1.42, 'z'],
    [-1.52, 3.4, 0.9, 'x'], [-1.52, 3.4, -0.9, 'x'], [1.52, 3.4, 0.9, 'x'], [1.52, 3.4, -0.9, 'x']], metal('chrome')));

  // power pack on the back with a blue glowing strip (power is blue)
  bot.add(at(roundBox(1.7, 1.3, 0.6, gem('sapphire'), 0.2), 0, 2.8, -1.6));
  bot.add(at(roundBox(1.2, 0.14, 0.1, glow(0x3fd8ff, 6), 0.05), 0, 2.8, -1.92));

  // arms: the right one waves
  bot.add(arm(-1, 0.15), arm(1, 2.1));

  // neck, head, visor and glowing eyes
  bot.add(at(cylinder(0.45, 0.45, metal('gunmetal')), 0, 4.1, 0));
  bot.add(at(roundBox(2.4, 1.7, 2, gem('emerald'), 0.45), 0, 5.1, 0));
  bot.add(at(roundBox(1.9, 0.8, 0.34, glass(), 0.14), 0, 5.2, 1.0));
  const eyes = new Group();                        // centred on the eyes, so blinking squashes them in place
  eyes.add(at(capsule(0.13, 0.32, glow(0x3fd8ff, 8)), -0.45, 0, 0, 0, 0, QUARTER));
  eyes.add(at(capsule(0.13, 0.32, glow(0x3fd8ff, 8)), 0.45, 0, 0, 0, 0, QUARTER));
  bot.add(at(eyes, 0, 5.2, 1.17));
  for (const s of [-1, 1]) {                       // ear servo disks with brass caps
    bot.add(at(cylinder(0.48, 0.3, metal('steel')), s * 1.3, 5.1, 0, 0, 0, QUARTER));
    bot.add(at(cylinder(0.2, 0.36, metal('brass')), s * 1.36, 5.1, 0, 0, 0, QUARTER));
  }

  // antenna with a glowing amber tip
  bot.add(rod([0.45, 5.9, -0.3], [0.62, 7.0, -0.3], 0.06, metal('steel')));
  const antennaTip = at(ball(0.17, glow(0xffaa00, 10)), 0.63, 7.08, -0.3);
  bot.add(antennaTip);

  return { bot, eyes, antennaTip };
}
