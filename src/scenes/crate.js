/* ---------------------------------------------------------------
   The delivery crate: a chunky armoured box with glowing seams that
   stands on the workbench while a gift is waiting (src/rewards/gifts.js;
   src/ui/delivery.js decides when and what). This file only draws it
   and plays its little show:
     waiting   it stands there, its seams breathe, now and then it hops
     opening   it rattles, the lid pops open, light bursts out, sparkles
               fly, and the gift (a "token": a ball of the new paint, a
               nut of the new metal, the new part itself in its new
               paint, or a whole new robot) rises out of it and spins
     shown     the token turns slowly over the open crate (the card is up)
     closing   the token shrinks away and the lid shuts; then the crate
               waits again, or shrinks away when nothing is left in it
   With calm motion (reduced motion) nothing rattles, flashes or spins:
   the lid opens gently and the token simply appears.
   A Christmas gift (D-088) comes wrapped: a glossy red ribbon round
   the box both ways and a chunky bow on the lid. The cross and the bow
   ride on the lid, so they open with it; nothing else is festive.
   Its glow, light beam and sparkles are maths on the GPU; the frame
   loop only moves a few numbers. Nothing is made while it plays.

   Units: 1 = 10 cm; the crate is about 30 cm wide.
   --------------------------------------------------------------- */
import {
  Group, Mesh, Sprite, Box3, Sphere, Vector3, CylinderGeometry, MeshBasicNodeMaterial, SpriteNodeMaterial, AdditiveBlending, DoubleSide, Color,
} from 'three/webgpu';
import { instanceIndex, hash, uniform, uv, vec3, float, sin, cos } from 'three/tsl';
import { motionTime } from '../gfx/motion.js';
import { roundBox, cylinder, roundCylinder, capsule, ball, ring, bolts, at, release } from '../gfx/shapes.js';
import { gem, metal, glow, pulse, rubber, glass, lookOf, GLOWS } from '../gfx/paint.js';
import { PARTS } from '../parts/index.js';
import { READY } from '../parts/ready.js';
import { cleanRobot, placeParts } from '../parts/robot.js';
import { partMeshes } from '../parts/build.js';
import { giftRobot, giftPart } from '../rewards/gifts.js';
import { isLooseWheel } from '../parts/registry.js';
import { stripes } from '../gfx/stripes.js';
import { bake } from '../gfx/merge.js';
import { blazeOf } from '../gfx/burst.js';
import { span, easeOut, pop } from '../core/ease.js';

const W = 2.9, H = 1.75, D = 2.3;        // the box under the lid: width, height, depth
const FEET = 0.12, LID = 0.5;            // how high the feet lift it; the lid's thickness
const TOP = FEET + H;                    // the height of the box's rim (where the lid sits)
const CYAN = 0x3fd8ff, GOLD = 0xffc247;  // the seams' glow: cyan, or gold for a special gift
const QUARTER = Math.PI / 2;
const LID_OPEN = -1.95;                  // how far the lid swings back (radians)
const RISE = 2.2;                        // how high over the rim the token floats
const PART_FIT = 1.7;                     // a part as a token is made this big (the radius of the ball round it)
const ROBOT_FIT = 2.6;                    // a whole robot as a token: a little bigger
const SPARKS = 120;

// the opening show, in seconds from the tap: when the lid pops, how long the lid and the token take, when the token
// is up, when it is over – and the same for the calm version
const SHOW = { pop: 0.45, lid: [0.45, 0.9], token: [0.6, 1.7], up: 1.7, end: 2.5 };
const SHOW_CALM = { pop: 0, lid: [0, 0.5], token: [0.3, 0.8], up: 0.8, end: 0.9 };
const CUES = ['pop', 'up'];              // the moments of the show the caller is told about (for sounds), in order


/** The box: armoured plates, glossy panels, corner posts with bolts, feet, handles and latches (everything but the seams). */
function boxParts() {
  const g = new Group(), plate = metal('gunmetal'), post = metal('titanium'), mid = FEET + H / 2;
  g.add(at(roundBox(W, H, D, plate, 0.16, 2), 0, mid, 0));
  for (const side of [1, -1]) {
    g.add(at(roundBox(W - 1.1, H - 0.62, 0.1, gem('onyx'), 0.04, 1), 0, mid, side * (D / 2)));          // glossy panels front and back
    g.add(at(roundBox(0.1, H - 0.62, D - 1.1, gem('onyx'), 0.04, 1), side * (W / 2), mid, 0));          // … and on the sides
    g.add(at(capsule(0.09, 0.7, metal('chrome'), 8), side * (W / 2 + 0.16), mid + 0.1, 0, QUARTER, 0, 0));   // a handle on each side
    g.add(at(roundBox(0.34, 0.4, 0.12, metal('brass'), 0.05, 1), side * 0.62, TOP - 0.16, D / 2 + 0.05));  // two latches
  }
  const spots = [];
  for (const sx of [1, -1]) {
    for (const sz of [1, -1]) {
      const x = sx * (W / 2 - 0.14), z = sz * (D / 2 - 0.14);
      g.add(at(roundBox(0.5, H + 0.04, 0.5, post, 0.13, 2), x, mid, z));                                // corner posts
      g.add(at(cylinder(0.24, FEET + 0.04, rubber(), 16), x, FEET / 2, z));                              // feet
      for (const y of [FEET + 0.3, TOP - 0.3]) spots.push([x, y, z + sz * 0.26, 'z'], [x + sx * 0.26, y, z, 'x']);
    }
  }
  g.add(bolts(spots, metal('brass'), 0.07));
  return g;
}

/** The box's glowing seams: a band under the lid and a line down the middle of every side. */
function boxSeams(material) {
  const g = new Group(), mid = FEET + H / 2;
  g.add(at(roundBox(W + 0.05, 0.09, D + 0.05, material, 0.03, 1), 0, TOP - 0.02, 0));
  for (const side of [1, -1]) {
    g.add(at(roundBox(0.1, H - 0.8, 0.06, material, 0.02, 1), 0, mid - 0.06, side * (D / 2 + 0.05)));
    g.add(at(roundBox(0.06, H - 0.8, 0.1, material, 0.02, 1), side * (W / 2 + 0.05), mid - 0.06, 0));
  }
  return g;
}

/** The lid (its hinge is the origin: the back edge of the box's rim): a thick plate with corner caps and a glossy top. */
function lidParts() {
  const g = new Group(), z = D / 2;
  g.add(at(roundBox(W + 0.12, LID, D + 0.12, metal('gunmetal'), 0.16, 2), 0, LID / 2 + 0.03, z));
  g.add(at(roundBox(W - 1.0, 0.08, D - 1.0, gem('onyx'), 0.03, 1), 0, LID + 0.03, z));
  g.add(at(cylinder(0.3, 0.1, gem('onyx'), 6), 0, LID + 0.07, z));                     // the middle of the glowing badge
  for (const sx of [1, -1]) for (const sz of [1, -1]) g.add(at(roundBox(0.56, LID + 0.06, 0.56, metal('titanium'), 0.13, 2), sx * (W / 2 - 0.16), LID / 2 + 0.03, z + sz * (D / 2 - 0.16)));
  return g;
}

/** The lid's glow: a six-sided badge in the middle of its top and a line along its front edge. */
function lidSeams(material) {
  const g = new Group(), z = D / 2;
  g.add(at(cylinder(0.46, 0.07, material, 6), 0, LID + 0.07, z));
  g.add(at(roundBox(W - 1.3, 0.07, 0.06, material, 0.02, 1), 0, LID / 2 + 0.03, z + D / 2 + 0.07));
  return g;
}

// a wrapped crate's ribbon: its width, thickness and how far out it sits from the box; how high its bow stands over the lid
const RIBBON = { w: 0.5, t: 0.06, out: 0.075, bow: 0.9 };

/** The ribbon round the box, both ways: a band down the middle of the front and back, and of each side (under the handles). */
function boxRibbon() {
  const g = new Group(), red = gem('ruby'), h = H - 0.04, mid = FEET + 0.04 + h / 2;
  for (const side of [1, -1]) {
    g.add(at(roundBox(RIBBON.w, h, RIBBON.t, red, 0.025, 1), 0, mid, side * (D / 2 + RIBBON.out)));
    g.add(at(roundBox(RIBBON.t, h, RIBBON.w, red, 0.025, 1), side * (W / 2 + RIBBON.out), mid, 0));
  }
  return g;
}

/**
 * The ribbon on the lid (round its hinge, like lidParts): a cross over its top, down its four edges to meet the box's
 * bands, and the bow – a fat knot with a loop on each side and two tails lying forward on the lid.
 */
function lidRibbon() {
  const g = new Group(), red = gem('ruby'), z = D / 2, top = LID + 0.04, edge = 0.06 + RIBBON.t / 2;
  g.add(at(roundBox(W + 0.24, 0.1, RIBBON.w, red, 0.04, 1), 0, top, z));
  g.add(at(roundBox(RIBBON.w, 0.1, D + 0.24, red, 0.04, 1), 0, top, z));
  for (const side of [1, -1]) {
    g.add(at(roundBox(RIBBON.t, LID, RIBBON.w, red, 0.025, 1), side * (W / 2 + edge), LID / 2 + 0.05, z));
    g.add(at(roundBox(RIBBON.w, LID, RIBBON.t, red, 0.025, 1), 0, LID / 2 + 0.05, z + side * (D / 2 + edge)));
    const loop = at(ring(0.36, 0.12, red, 28), side * 0.4, top + 0.38, z, QUARTER, side * 0.35, side * 0.5);
    loop.scale.set(1, 1, 0.8);
    g.add(loop);
    g.add(at(roundBox(0.26, 0.05, 0.85, red, 0.02, 1), side * 0.32, top + 0.07, z + 0.5, 0, side * 0.45, 0));
  }
  g.add(at(roundBox(0.44, 0.34, 0.44, red, 0.13, 2), 0, top + 0.2, z));
  return g;
}

/**
 * The light that pours out of the open crate: a see-through cone that fades upwards. `power` (a uniform, 0–1) is
 * its brightness, `tint` (a uniform colour) its colour.
 */
function lightBeam(power, tint) {
  const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide });
  const fade = float(1).sub(uv().y).pow(1.6), streaks = sin(uv().x.mul(60).add(motionTime.mul(1.5))).mul(0.2).add(0.8);
  m.colorNode = tint.mul(3);
  m.opacityNode = fade.mul(streaks).mul(power).mul(0.55);
  const beam = new Mesh(new CylinderGeometry(1.35, 0.95, RISE + 0.6, 28, 1, true), m);
  beam.position.y = TOP + (RISE + 0.6) / 2;
  return beam;
}

/**
 * A burst of sparkles: little stars that fly up and out of the crate and fall, each on its own path worked out
 * from its number. `age` (a uniform) = seconds since the burst (a big number = none to see).
 */
function sparksOf(age, tint) {
  const a = hash(instanceIndex), b = hash(instanceIndex.add(SPARKS)), c = hash(instanceIndex.add(SPARKS * 2));
  const angle = a.mul(Math.PI * 2), out = c.mul(1.9).add(0.5), up = b.mul(4.2).add(2.4), life = c.mul(0.7).add(0.8);
  const k = age.div(life).clamp();
  const m = new SpriteNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending });
  m.positionNode = vec3(cos(angle).mul(out).mul(age), up.mul(age).sub(age.mul(age).mul(3.4)), sin(angle).mul(out).mul(age));
  // a four-pointed star: bright along the middle lines of its square, fading towards the edges
  const p = uv().sub(0.5).abs(), star = float(1).sub(p.x.mul(p.y).mul(60)).clamp().mul(float(1).sub(p.x.max(p.y).mul(2)).clamp());
  m.colorNode = tint.mul(0.6).add(0.4).mul(5);
  m.opacityNode = star.mul(k.oneMinus());
  m.scaleNode = b.mul(0.45).add(0.3).mul(k.oneMinus().add(0.3)).mul(sin(age.mul(18).add(a.mul(40))).mul(0.3).add(0.8));
  const sparks = new Sprite(m);
  sparks.count = SPARKS;
  sparks.frustumCulled = false;
  sparks.position.y = TOP;
  return sparks;
}

/** One thing a gift gives, as a small 3D model in the new paint itself (slot and key as in gifts.js). */
function tokenOf({ slot, key }) {
  if (slot === 'metal') {                       // a polished ball of the metal in a fat six-sided nut, tipped towards the eye
    const nut = new Group();
    nut.add(ball(0.78, metal(key), 40), roundCylinder(1.02, 0.5, metal(key), 0.2, 6));
    nut.rotation.set(0.55, 0, 0.3);
    return nut;
  }
  if (slot === 'stripe') {                      // a pearl block wearing the stripes in ruby
    const zone = { size: [1.5, 1.0, 1.5], bevel: 0.26, run: 'z', face: 'y' }, block = new Group();
    block.add(roundBox(...zone.size, gem('pearl'), zone.bevel, 3), stripes(key, gem('ruby'), zone));
    block.rotation.set(0.75, 0, 0.2);
    return block;
  }
  if (slot === 'glow') {                        // a visor with two eyes in the new light
    const visor = new Group(), eye = glow(GLOWS[key], 8);
    visor.add(roundBox(1.9, 0.95, 0.4, glass(), 0.16, 2));
    for (const x of [-0.45, 0.45]) visor.add(at(capsule(0.15, 0.34, eye, 12), x, 0, 0.16, 0, 0, QUARTER));
    return visor;
  }
  return ball(0.92, gem(key), 40);              // a coat: a big ball of the paint
}

/**
 * A part a gift gives, as a model: the real part (what its own build() makes) wearing the paints the same gift gives –
 * its new coat, metal or stripes (in the part's own stripe colour, or pearl) – made to fit over the crate and tipped
 * towards the eye (a loose wheel shows its face).
 */
function partToken(id, gives) {
  const def = PARTS.get(id), paint = { ...def.paint };
  for (const { slot, key } of gives) {
    if (slot === 'gem') paint.main = key;
    else if (slot === 'metal') paint.metal = key;
    else if (slot === 'stripe') paint.stripe = { pattern: key, color: paint.stripe?.color ?? 'pearl' };
  }
  const part = def.build(lookOf(paint)), round = new Box3().setFromObject(part).getBoundingSphere(new Sphere());
  part.position.copy(round.center).negate();
  const token = new Group().add(part), wheel = isLooseWheel(def);
  token.scale.setScalar(PART_FIT / round.radius);
  token.rotation.set(wheel ? QUARTER - 0.25 : 0.5, 0, wheel ? 0 : 0.2);
  return token;
}

/**
 * A ready robot a gift gives (a key of READY), as a model: each of its parts as its own build() makes it, in its own
 * paint, where it sits on the robot (no cables: they are made per robot) – made to fit over the crate and turned a
 * little towards the eye.
 */
function robotToken(key) {
  const robot = new Group();
  for (const p of placeParts(cleanRobot(READY[key](), () => {})).parts) {
    const mesh = partMeshes(p);
    p.matrix.decompose(mesh.position, mesh.quaternion, mesh.scale);
    robot.add(mesh);
  }
  const round = new Box3().setFromObject(robot).getBoundingSphere(new Sphere());
  robot.position.copy(round.center).negate();
  const token = new Group().add(robot);
  token.scale.setScalar(ROBOT_FIT / round.radius);
  token.rotation.set(0.25, -0.6, 0);
  return token;
}

/**
 * Everything a gift gives, as one model to rise out of the crate: one thing in the middle, or several (smaller)
 * side by side in a circle that faces the front, so all of them show even when nothing turns (calm motion). A gift
 * with a robot shows the robot alone; a gift with a part shows the part alone, in the gift's new paint.
 */
export function giftToken(gift) {
  const g = new Group(), robot = giftRobot(gift), part = giftPart(gift);
  const tokens = robot ? [robotToken(robot)] : part ? [partToken(part, gift.gives)] : gift.gives.map(tokenOf), n = tokens.length;
  tokens.forEach((token, i) => {
    const angle = Math.PI / 2 - Math.PI / n + (i / n) * Math.PI * 2;
    if (n > 1) { token.position.set(Math.cos(angle) * 0.85, Math.sin(angle) * 0.85, 0); token.scale.setScalar(n > 3 ? 0.6 : 0.72); }
    g.add(token);
  });
  g.traverse(o => { o.castShadow = false; });
  return g;
}

/**
 * Make the crate, standing at `place` (a Vector3 on the bench). Add `group` to the scene; call update(dt, reduced)
 * every frame. It starts hidden: show() makes it stand there.
 */
export function createCrate(place) {
  const group = new Group(), box = new Group(), lid = new Group(), holder = new Group();
  const seamGlow = { false: pulse(CYAN), true: pulse(GOLD) };          // by "is it a special gift?"
  const seams = [bake(boxSeams(seamGlow.false)).children[0], bake(lidSeams(seamGlow.false)).children[0]];
  const ribbons = [bake(boxRibbon()), bake(lidRibbon())];             // shown only for a Christmas gift (see show)
  for (const ribbon of ribbons) ribbon.visible = false;
  const power = uniform(0), blaze = uniform(0), age = uniform(99), tint = uniform(new Color(CYAN));
  lid.position.set(0, TOP, -D / 2);
  lid.add(bake(lidParts()), seams[1], ribbons[1]);
  // under the lid the box is full of warm light (the lid hides it until it opens)
  box.add(bake(boxParts()), seams[0], ribbons[0], lid, at(roundBox(W - 0.5, 0.1, D - 0.5, glow(0xfff1c4, 5), 0.04, 1), 0, TOP - 0.03, 0));
  holder.add(blazeOf(uniform(0.55), tint, 6.5));                        // a halo behind the gift, so its outline shows
  group.add(box, lightBeam(power, tint), at(blazeOf(blaze, tint, 1.5, 5), 0, TOP + 0.3, 0), sparksOf(age, tint), holder);
  group.position.copy(place);
  group.visible = false;
  const hit = new Box3();                                               // the box round it for taps (set by show: a bow is tapped too)
  /** How high the crate reaches over the bench: its lid, or the top of its bow when it wears one. */
  const height = () => TOP + LID + (ribbons[1].visible ? RIBBON.bow : 0);

  let state = 'hidden';          // hidden | waiting | opening | shown | closing | leaving
  let clock = 0;                 // seconds in this state
  let grow = 0;                  // 0–1: how much of its size the crate has (it pops in and shrinks away)
  let token = null, ready = false, calm = false, left = 0;
  let tell = null;               // the caller's function for the show's moments: 'pop', 'up' and 'shown'
  let cue = 0;                   // how many of CUES have been told in this show

  /** Put the pieces where the opening show has them `t` seconds in (or where its calm version has them). */
  function pose(t) {
    const show = calm ? SHOW_CALM : SHOW, lidK = span(t, ...show.lid), tokenK = span(t, ...show.token);
    const rattle = calm || t > SHOW.pop ? 0 : t / SHOW.pop;
    box.rotation.z = Math.sin(t * 48) * 0.035 * rattle;
    box.position.y = Math.abs(Math.sin(t * 24)) * 0.08 * rattle;
    lid.rotation.x = LID_OPEN * (calm ? easeOut(lidK) : pop(lidK));
    power.value = lidK * (1 - 0.6 * span(t, show.token[1], show.end));
    blaze.value = calm ? 0 : Math.sin(Math.PI * span(t, SHOW.pop, SHOW.pop + 0.5)) ** 2;
    holder.position.y = TOP - 0.6 + (RISE + 0.6) * (calm ? 1 : easeOut(tokenK));
    holder.scale.setScalar(Math.max(0.001, calm ? easeOut(tokenK) : pop(tokenK)));
  }

  /** Go to a state and start its clock. */
  function go(next) { state = next; clock = 0; }

  return {
    group,
    /** True while the crate can be tapped open. */
    get waiting() { return state === 'waiting'; },
    /** True while it is doing something that should be drawn at full speed (not at the calm 30 frames a second). */
    get busy() { return state !== 'hidden' && state !== 'waiting'; },
    hit,                           // the box round the crate where it stands (for taps)
    /** A point `above` units over the crate's lid – over its bow, when it wears one (for its number badge and the camera). Returns `out`. */
    over(out, above) { return out.set(place.x, place.y + height() + above, place.z); },
    /**
     * Make it stand there waiting. big = the next gift in it is a special one: its seams and its light are gold;
     * wrapped = it is a Christmas gift: the crate wears its red ribbon and bow (on the gold crate too).
     */
    show(big, wrapped) {
      for (const seam of seams) seam.material = seamGlow[big];
      for (const ribbon of ribbons) ribbon.visible = wrapped;
      hit.setFromCenterAndSize(new Vector3(place.x, place.y + (height() + 0.2) / 2, place.z), new Vector3(W + 0.5, height() + 0.2, D + 0.5));
      tint.value.set(big ? GOLD : CYAN);
      if (state === 'hidden' || state === 'leaving') { group.visible = true; go('waiting'); }
    },
    /** Take it away (nothing is waiting): it shrinks and is gone. */
    hide() { if (state === 'waiting') go('leaving'); },
    /**
     * Start the opening show with this token (from giftToken()). reduced = the calm version. The crate rattles
     * until release() says the token is ready to be drawn. on(moment) is called at the show's moments: 'pop' (the
     * lid opens), 'up' (the gift is out) and 'shown' (the show is over).
     */
    open(model, reduced, on) {
      token = model; calm = reduced; ready = false; tell = on; cue = 0;
      holder.add(token);
      holder.rotation.y = 0;
      go('opening');
      pose(0);
    },
    /** The token's materials are ready on the GPU: the lid may pop. */
    release() { ready = true; },
    /** A tap during the show: jump to its end. */
    skip() { if (state === 'opening' && ready) clock = (calm ? SHOW_CALM : SHOW).end; },
    /** The card was closed: the token goes away and the lid shuts; `more` = whether another gift is waiting in it. */
    close(more) { left = more ? 1 : 0; if (state === 'shown') go('closing'); },
    /** Every frame: dt = seconds since the last one, reduced = calm motion. */
    update(dt, reduced) {
      if (state === 'hidden') return;
      clock += dt;
      grow = Math.min(1, Math.max(0, grow + (state === 'leaving' ? -dt : dt) / 0.35));
      group.scale.setScalar(Math.max(0.001, state === 'leaving' ? grow : pop(grow)));
      age.value += dt;
      if (state === 'waiting') {
        // every five seconds a little hop, so he notices it (not with calm motion)
        const hop = reduced ? 1 : (clock % 5) / 0.4;
        box.position.y = hop < 1 ? Math.sin(hop * Math.PI) * 0.16 : 0;
        box.rotation.z = hop < 1 ? Math.sin(hop * Math.PI * 4) * 0.025 : 0;
      } else if (state === 'opening') {
        const show = calm ? SHOW_CALM : SHOW;
        if (!ready) clock = Math.min(clock, show.pop - 0.02);       // keep rattling until the token can be drawn
        for (; cue < CUES.length && clock >= show[CUES[cue]]; cue++) {
          if (!calm) age.value = 0;                                  // sparkles when the lid pops and when the gift is up
          tell(CUES[cue]);
        }
        pose(clock);
        if (!calm) holder.rotation.y += dt * (14 - 12.6 * span(clock, ...SHOW.token));
        if (clock >= show.end) { go('shown'); tell('shown'); }
      } else if (state === 'shown') {
        if (!calm) { holder.rotation.y += dt * 1.4; holder.position.y = TOP + RISE + Math.sin(clock * 2) * 0.12; }
      } else if (state === 'closing') {
        const k = span(clock, 0, 0.4);
        holder.scale.setScalar(Math.max(0.001, 1 - k));
        lid.rotation.x = LID_OPEN * (1 - easeOut(k));
        power.value *= 1 - k;
        if (k === 1) { token.removeFromParent(); release(token); token = null; go(left ? 'waiting' : 'leaving'); }
      } else if (state === 'leaving' && grow === 0) { group.visible = false; go('hidden'); }
    },
  };
}
