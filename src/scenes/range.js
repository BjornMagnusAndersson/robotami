// @ts-check
/* ---------------------------------------------------------------
   The throwing corner in the test hall, as pictures (its places are
   LAYOUT.throwing in src/scenes/hall.js; what a hit is: src/sim/
   throw.js):
   - the ball rack: a candy cabinet with a sloped metal trough on top
     between two candy rails with glowing strips, rubber bumpers at its
     ends, and a beacon on a pole at its front end – a glowing ball you
     can see from across the hall: the balls are here;
   - the bins: round candy tubs with a fat metal rim and a glowing ring
     round it;
   - the target rings on the floor: a glowing gold band, a cyan ring
     inside it and a gold spot in the middle.
   A hit (hit(kind, i)) makes that ring or bin flash and throws up a
   fountain of gold and cyan sparkles (and the test drive chimes).
   Everything is made once when the hall is built; the cabinet, rails
   and bins are glued into a few meshes by material (merged).
   --------------------------------------------------------------- */
import { Group, Vector3 } from 'three/webgpu';
import { uniform } from 'three/tsl';
import { roundBox, roundCylinder, cylinder, lathe, ball, flatRing, ring, at, merged } from '../gfx/shapes.js';
import { gem, metal, rubber, glow } from '../gfx/paint.js';
import { createBurst } from '../gfx/burst.js';
import { flashGlow } from './hall-toys.js';

const GOLD = 0xffc247, CYAN = 0x3fd8ff;
const BIN_COATS = ['emerald', 'amethyst'];          // the bins' candy coats, in order
const FADE = 1.2;                                   // a flash fades in this many seconds
const POLE = 3.2;                                   // the rack's beacon pole: how tall

/**
 * A bin's tub, a side profile ([radius, height]) from the middle of its underside out and up the outside, over the
 * rolled rim and down the inside to its floor (so both walls face out of the candy), for a bin `r` wide and `h` high.
 */
const tubProfile = (r, h) => [[0, 0], [r - 0.08, 0], [r, h - 0.2], [r + 0.06, h - 0.04], [r, h + 0.02], [r - 0.12, h + 0.02], [r - 0.2, h - 0.1], [r - 0.22, 0.06], [0, 0.06]];

/** The ball rack's fixed pieces (rack = LAYOUT.throwing.rack): cabinet, trough, rails with glowing strips, bumpers, the beacon's pole. */
function rackPieces(rack) {
  const g = new Group(), { x, z: [front, back], width, floor, slope, rail } = rack, len = front - back, mid = (front + back) / 2;
  const along = len / Math.cos(slope), y = floor + (front - mid) * Math.tan(slope), coat = gem('sapphire'), trim = metal('steel');
  g.add(at(roundBox(width, floor - 0.2, len, coat, 0.2, 2), x, (floor - 0.2) / 2, mid));               // the cabinet
  g.add(at(roundBox(width + 0.3, 0.25, len + 0.3, metal('gunmetal'), 0.1, 2), x, 0.125, mid));        // its plinth
  g.add(at(roundBox(width - 0.3, 0.2, along, trim, 0.06, 1), x, y - 0.1, mid, slope, 0, 0));           // the trough's floor
  for (const s of [-1, 1]) {
    g.add(at(roundBox(0.2, rail + 0.2, along, gem('topaz'), 0.08, 2), x + s * (width - 0.2) / 2, y + rail / 2 - 0.1, mid, slope, 0, 0));   // rail
    g.add(at(roundBox(0.08, 0.06, along - 0.3, glow(CYAN, 3), 0.03, 1), x + s * (width - 0.2) / 2, y + rail + 0.03, mid, slope, 0, 0));   // its glowing strip
  }
  for (const [z, h] of [[front - 0.1, floor], [back + 0.1, floor + len * Math.tan(slope)]]) {
    g.add(at(roundBox(width, rail + 0.4, 0.2, trim, 0.08, 1), x, h + rail / 2 - 0.2, z));               // an end stop …
    g.add(at(roundBox(width - 0.5, 0.3, 0.12, rubber(), 0.05, 1), x, h + 0.25, z - Math.sign(z - mid) * 0.15));   // … and its rubber bumper
  }
  g.add(at(roundCylinder(0.12, POLE, trim, 0.04, 12), x - width / 2 - 0.3, POLE / 2, front + 0.2));   // the beacon's pole
  g.add(at(roundCylinder(0.3, 0.1, metal('gunmetal'), 0.04, 16), x - width / 2 - 0.3, 0.05, front + 0.2));
  return g;
}

/**
 * A bin's pieces (bin = { at: [x, z], r, h }, its candy coat): the tub and its fat metal rim (its glowing ring is apart: it
 * flashes).
 * @param {{ at: number[], r: number, h: number }} bin
 * @param {string} coat
 */
function binPieces({ at: [bx, bz], r, h }, coat) {
  const g = new Group();
  g.add(at(lathe(tubProfile(r, h), gem(coat), 40), bx, 0, bz));
  g.add(at(ring(r - 0.05, 0.11, metal('steel'), 48), bx, h, bz));
  g.add(at(cylinder(r - 0.24, 0.02, rubber(0x1c2026), 40), bx, 0.07, bz));                            // its dark floor
  return g;
}

/**
 * The throwing corner's pictures. layout = LAYOUT.throwing. Returns { group, hit(kind, i), update(dt) }: hit makes
 * floor ring i ('ring') or bin i ('bin') flash with a fountain of sparkles; update(dt) every frame (dt in seconds).
 * @param {{ rack: any, rings: { at: number[], r: number }[], bins: { at: number[], r: number, h: number }[] }} layout
 */
export function createRangeLooks({ rack, rings, bins }) {
  const group = new Group(), still = new Group();
  still.add(rackPieces(rack), ...bins.map((b, i) => binPieces(b, BIN_COATS[i % BIN_COATS.length])));
  group.add(merged(still));
  const beacon = at(ball(0.42, glow(GOLD, 5), 20), rack.x - rack.width / 2 - 0.3, POLE + 0.3, rack.z[0] + 0.2);
  group.add(beacon);

  /** A target that lights up: its flash (0–1) and a fountain of sparkles out of `from`. */
  const target = from => {
    const flash = uniform(0);
    const sparks = createBurst({ at: from, count: 70, life: 1.4, stagger: 0.15, speed: 11, spread: 0.55, drag: 0.6, gravity: 14, size: [0.6, 0.12], colours: [GOLD, CYAN], glow: true });
    group.add(sparks.sprite);
    return { flash, sparks };
  };
  const ringTargets = rings.map(({ at: [x, z], r }) => {
    const t = target(new Vector3(x, 0.2, z)), gold = flashGlow(GOLD, 1.6, t.flash), cyan = flashGlow(CYAN, 1.4, t.flash);
    for (const [rIn, rOut, m] of [[r - 0.28, r, gold], [r * 0.55 - 0.14, r * 0.55, cyan], [0, 0.32, gold]]) {
      const band = at(flatRing(rIn, rOut, m, 64), x, 0.012, z);
      band.castShadow = band.receiveShadow = false;
      group.add(band);
    }
    return t;
  });
  const binTargets = bins.map(({ at: [x, z], r, h }) => {
    const t = target(new Vector3(x, h, z));
    group.add(at(ring(r - 0.05, 0.05, flashGlow(CYAN, 2, t.flash), 48), x, h + 0.1, z));
    return t;
  });
  const all = { ring: ringTargets, bin: binTargets }, targets = [...ringTargets, ...binTargets];

  return {
    group,
    /** A hit on floor ring i ('ring') or bin i ('bin'): it flashes and sparkles fly out of it. @param {'ring' | 'bin'} kind @param {number} i */
    hit(kind, i) {
      const t = all[kind][i];
      t.flash.value = 1;
      t.sparks.fire();
    },
    /** Every frame: the flashes fade, the sparkles fly. @param {number} dt */
    update(dt) {
      for (const t of targets) {
        if (t.flash.value > 0) t.flash.value = Math.max(0, t.flash.value - dt / FADE);
        t.sparks.update(dt);
      }
    },
  };
}
