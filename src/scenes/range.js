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
   - the trail (chapter 6, LEARNING's "trail behind a thrown ball"):
     where the last ball he threw flew, as a row of glowing gold dots
     – one every other physics step, like a strobe photo: far apart
     where it flies fast, close where it slows at the top – and a
     gold ring where it came down. The throw before stays beside it,
     faint and cyan, so two throws can be compared (further, shorter,
     nearer the ring); the one before that goes.
   Everything is made once when the hall is built; the cabinet, rails
   and bins are glued into a few meshes by material (merged).
   --------------------------------------------------------------- */
import { Color, Group, InstancedMesh, Matrix4, SphereGeometry, Vector3 } from 'three/webgpu';
import { uniform } from 'three/tsl';
import { overlay } from '../gfx/holo.js';
import { roundBox, roundCylinder, cylinder, lathe, ball, flatRing, ring, at, merged } from '../gfx/shapes.js';
import { gem, metal, rubber, glow } from '../gfx/paint.js';
import { createBurst } from '../gfx/burst.js';
import { flashGlow } from './hall-toys.js';

const GOLD = 0xffc247, CYAN = 0x3fd8ff;
const BIN_COATS = ['emerald', 'amethyst', 'citrine'];          // the bins' candy coats, in order
const FADE = 1.2;                                   // a flash fades in this many seconds
const POLE = 3.2;                                   // the rack's beacon pole: how tall
// the trail: at most this many dots a throw, each this big; how strongly the last throw's and the one before glow; the
// landing mark's inner and outer radius
const TRAIL = { dots: 120, r: 0.26, bright: 1, faint: 0.4, mark: [0.45, 0.75] };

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
 * The trail of the last two throws (see the top): two sets of dots and landing marks that take turns – the newest gold
 * and bright, the one before cyan and faint. Returns { group, meshes, start(), add(x, y, z), land(x, z), clear() }: start() =
 * a new throw (the last becomes the one before, the one before that goes); add() a dot where its ball is now; land()
 * its mark where it came down; clear() = no trail at all. Its meshes are hidden until the first throw (made ready
 * ahead: hall.hidden).
 */
function createTrail() {
  const group = new Group(), dot = new SphereGeometry(TRAIL.r, 12, 8), m = new Matrix4();
  const slots = [0, 1].map(() => {
    const tint = uniform(new Color(GOLD)), power = uniform(0), look = overlay(tint, power);
    const dots = new InstancedMesh(dot, look, TRAIL.dots), mark = flatRing(TRAIL.mark[0], TRAIL.mark[1], look, 40);
    dots.count = 1;                                  // (one dot, hidden: made ready ahead with the hall, as it is drawn)
    dots.frustumCulled = false;                      // (its dots are spread over the hall: the box of none is no guide)
    dots.visible = mark.visible = false;
    for (const mesh of [dots, mark]) { mesh.castShadow = mesh.receiveShadow = false; mesh.raycast = () => {}; }
    group.add(dots, mark);
    return { tint, power, dots, mark };
  });
  let newest = 0;
  return {
    group,
    meshes: slots.flatMap(s => [s.dots, s.mark]),
    /** A new throw: its dots start afresh, gold; the last throw's turn faint and cyan; the one before that goes. */
    start() {
      newest = 1 - newest;
      const now = slots[newest], before = slots[1 - newest];
      before.tint.value.set(CYAN);
      before.power.value = TRAIL.faint;
      now.tint.value.set(GOLD);
      now.power.value = TRAIL.bright;
      now.dots.count = 0;
      now.dots.visible = true;
      now.mark.visible = false;
    },
    /** A dot of the newest throw where its ball is now. @param {number} x @param {number} y @param {number} z */
    add(x, y, z) {
      const { dots } = slots[newest];
      if (dots.count >= TRAIL.dots) return;
      dots.setMatrixAt(dots.count++, m.makeTranslation(x, y, z));
      dots.instanceMatrix.needsUpdate = true;
    },
    /** The newest throw's ball came down at (x, z): its mark there. @param {number} x @param {number} z */
    land(x, z) {
      const { mark } = slots[newest];
      mark.position.set(x, 0.02, z);
      mark.visible = true;
    },
    /** No trail at all. */
    clear() { for (const s of slots) s.dots.visible = s.mark.visible = false; },
  };
}

/**
 * The throwing corner's pictures. layout = LAYOUT.throwing. Returns { group, hit(kind, i), spare(entry), trail, update(dt) }:
 * hit makes floor ring i ('ring') or bin i ('bin') flash with a fountain of sparkles; spare(entry) makes the picture of a
 * bin or ring he may add in Brautasmiðja (a table entry of src/sim/arrange.js: its kind and target) and returns it – a
 * group with its middle at its own origin, for the hall to put on a square – and gives it the next number of its kind
 * (call them in the table's order: the same numbers as src/sim/arrange.js throwingFor); trail = the last throws' trail
 * (createTrail); update(dt) every frame (dt in seconds).
 * @param {{ rack: any, rings: { at: number[], r: number }[], bins: { at: number[], r: number, h: number }[] }} layout
 */
export function createRangeLooks({ rack, rings, bins }) {
  const group = new Group(), still = new Group();
  still.add(rackPieces(rack), ...bins.map((b, i) => binPieces(b, BIN_COATS[i % BIN_COATS.length])));
  group.add(merged(still));
  const beacon = at(ball(0.42, glow(GOLD, 5), 20), rack.x - rack.width / 2 - 0.3, POLE + 0.3, rack.z[0] + 0.2);
  group.add(beacon);

  /** A target that lights up: its flash (0–1) and a fountain of sparkles out of `from`, added to `into`. */
  const target = (from, into = group) => {
    const flash = uniform(0);
    const sparks = createBurst({ at: from, count: 70, life: 1.4, stagger: 0.15, speed: 11, spread: 0.55, drag: 0.6, gravity: 14, size: [0.6, 0.12], colours: [GOLD, CYAN], glow: true });
    into.add(sparks.sprite);
    return { flash, sparks };
  };
  /** A floor ring round (x, z) of `into`, r wide: its three glowing bands, lit by `flash` (the target's). */
  const ringBands = (into, x, z, r, flash) => {
    const gold = flashGlow(GOLD, 1.6, flash), cyan = flashGlow(CYAN, 1.4, flash);
    for (const [rIn, rOut, m] of [[r - 0.28, r, gold], [r * 0.55 - 0.14, r * 0.55, cyan], [0, 0.32, gold]]) {
      const band = at(flatRing(rIn, rOut, m, 64), x, 0.012, z);
      band.castShadow = band.receiveShadow = false;
      into.add(band);
    }
  };
  /** A bin's glowing rim ring round (x, z) of `into`, lit by `flash`. */
  const binGlow = (into, x, z, { r, h }, flash) => into.add(at(ring(r - 0.05, 0.05, flashGlow(CYAN, 2, flash), 48), x, h + 0.1, z));
  const ringTargets = rings.map(({ at: [x, z], r }) => {
    const t = target(new Vector3(x, 0.2, z));
    ringBands(group, x, z, r, t.flash);
    return t;
  });
  const binTargets = bins.map(({ at: [x, z], r, h }) => {
    const t = target(new Vector3(x, h, z));
    binGlow(group, x, z, { r, h }, t.flash);
    return t;
  });
  const all = { ring: ringTargets, bin: binTargets }, targets = [...ringTargets, ...binTargets];
  const trail = createTrail();
  group.add(trail.group);

  return {
    group,
    trail,
    /** The picture of a bin or ring he may add (see the top): made once, hidden until the hall puts it on a square. @param {{ kind: string, target: { r: number, h?: number } }} entry */
    spare({ kind, target: size }) {
      const look = new Group(), list = all[/** @type {'bin' | 'ring'} */ (kind)], { r, h = 0 } = size;
      const t = target(new Vector3(0, kind === 'bin' ? h : 0.2, 0), look);
      if (kind === 'ring') ringBands(look, 0, 0, r, t.flash);
      else {
        look.add(merged(binPieces({ at: [0, 0], r, h }, BIN_COATS[list.length % BIN_COATS.length])));
        binGlow(look, 0, 0, { r, h }, t.flash);
      }
      list.push(t);
      targets.push(t);
      look.visible = false;
      return look;
    },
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
