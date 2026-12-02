/* ---------------------------------------------------------------
   The assembly show: the bay puts a robot together, part by part.
   Before a part arrives, a hologram of it glows where it will sit.
   Then, for each part in turn (about a second and a half):
     fly     it shoots out of a slot in the parts racks, small and
             spinning, along a high arc, growing and turning into its
             final direction, and stops just off its place; the arm
             with the hand swings in over it
     lock    it slides onto its socket with a snap (a little too far
             and back), light flashes over its seams, sparks fly
     bolts   the arm with the screwdriver spins two bolts in, with
             sparks and a ratchet sound
   When the last part is on, the ring of light scans the robot once.
   With calm motion (reduced motion) there are no arcs, arms, flashes
   or sparks: each part settles gently into its hologram.
   Taking parts off plays the same show backwards (B-020): the bolts
   spin out, the part slides off its socket and flies back into its
   rack slot, the last part added first (no holograms, no scan); calm,
   it lifts off gently and is gone.

   The parts that move are the robot's own meshes (nothing is built
   again); the holograms are copies that share their shapes; sparks,
   bolts and the glow are made once and used again. Where everything
   is at a moment is worked out from the show's own clock alone –
   update(dt) moves that clock – so the same show always plays the
   same, and a skip simply puts every part home.

   The robot must be as buildRobot() made it (its body nodes not yet
   turned by physics) and stand in the scene (in the shop: on the
   turntable).
   --------------------------------------------------------------- */
import { Group, Vector3, Quaternion, Matrix4, Box3, Color } from 'three/webgpu';
import { uniform } from 'three/tsl';
import { cylinder, release } from '../gfx/shapes.js';
import { metal } from '../gfx/paint.js';
import { hologram, CYAN } from '../gfx/holo.js';
import { createBurst, blazeOf } from '../gfx/burst.js';
import { partBox } from '../workshop/select.js';
import { createRng } from '../core/rng.js';
import { span, smooth, easeOut, pop } from '../core/ease.js';
import { play } from '../core/sound.js';
import { feel } from '../core/feel.js';

/** The show's timing, in seconds. Everything but `gap` and the scan counts from the moment a part sets off. */
export const SHOW = {
  gap: 1.0,                // from one part setting off to the next
  fly: 0.7,                // the flight from the rack is over: the part hangs just off its place
  lock: 0.9,               // it has slid on and locked
  bolts: [0.93, 1.17],     // when each of the two bolts starts to spin in
  bolt: 0.16,              // how long one bolt takes
  flash: 0.3,              // how long the light on the seams lasts after the lock
  scanFrom: 0.9,           // the scan starts this long after the last part set off …
  scan: 1.0,               // … and takes this long; then the show is over (the arms are back at rest by then)
};
/** The calm version's timing: from one part to the next, and how long a part takes to settle. */
export const CALM = { gap: 0.4, settle: 0.5 };

const HOVER = 1.4;         // how far off its place a part hangs before it slides on (units)
const ARC = 5;             // how high the flight's arc rises over the straight line
const SPINS = 1.25;        // how many times a part turns over on its way
const SMALL = 0.45;        // a part's size as it leaves its slot (the slots are small)
const DROP = 0.5;          // calm: how far off its place a part appears
const HAND = { lean: 0.5, in: [0.2, 0.6], above: 0.3 };            // the hand arm: when it swings in, how far over the part it stays
const DRIVER = { lean: 0.4, in: [0.5, 0.85], spin: 34 };           // the screwdriver arm: when it swings in, how fast its bit spins (radians a second)
const BOLT = { r: 0.2, h: 0.45, rise: 0.7, turns: 14 };            // a bolt: its size, how far out it starts, how far it turns (radians)
const SPARKS = { count: 36, life: 0.6, stagger: 0.08, speed: 7, drag: 1.4, gravity: 13, size: [0.55, 0.12], colours: [0xffd27a, 0x9ff0ff], glow: true };
const UP = new Vector3(0, 1, 0);

/**
 * The moments of one part that make a sound or sparks: [what, seconds after it set off, which bolt]. Played
 * backwards (taking off) each sounds where its movement starts: the bolt spinning out, the slide off, the flight.
 */
const MOMENTS = {
  on: [['fly', 0], ['lock', SHOW.lock], ...SHOW.bolts.map((b, bolt) => ['bolt', b, bolt])],
  off: [['fly', SHOW.fly], ['lock', SHOW.lock], ...SHOW.bolts.map((b, bolt) => ['bolt', b + SHOW.bolt, bolt])],
  calm: [['settle', CALM.settle]],
};

/**
 * The plan of a show: which parts, in which order, when each sets off, from which rack slot, and the moments that
 * make a sound. parts = a built robot's parts (parents come before their children there, so a part never arrives
 * before the one it sits on); only = the part numbers to add (left out: all of them); calm = the calm version;
 * slots = how many rack slots there are (the left rack's first, then the right rack's); reverse = the parts are taken
 * off: the show is played backwards (its clock runs from the end back to 0: the steps keep their times from adding,
 * the cues are the backward show's own), without the scan.
 * Returns { steps: [{ n, at, slot, spin: [x, y, z] }], cues: [{ at, what, step, bolt }], scanAt, end, reverse }.
 */
export function planAssembly(parts, { only = null, calm = false, slots = 2, reverse = false } = {}) {
  const gap = calm ? CALM.gap : SHOW.gap, perRack = slots >> 1, low = Math.floor(perRack * 0.4);
  const steps = parts.filter(p => !only || only.includes(p.n)).map((p, i) => {
    // the same part always comes the same way (its own little stream of random numbers); the racks take turns,
    // and the parts come from the upper shelves, where the camera sees them leave
    const rng = createRng(`assembly:${p.n}`);
    const spin = [rng.range(-1, 1), rng.range(0.4, 1), rng.range(-1, 1)], length = Math.hypot(...spin);
    return { n: p.n, at: i * gap, slot: (i % 2) * perRack + rng.int(low, perRack - 1), spin: spin.map(v => v / length) };
  });
  const last = steps.length ? steps.at(-1).at : 0, cues = [];
  const end = steps.length ? last + (calm ? CALM.settle : SHOW.scanFrom + SHOW.scan) : 0;
  steps.forEach((s, step) => {
    for (const [what, u, bolt] of MOMENTS[calm ? 'calm' : reverse ? 'off' : 'on']) cues.push({ at: reverse ? end - s.at - u : s.at + u, what, step, bolt });
  });
  const scanAt = calm || reverse ? Infinity : last + SHOW.scanFrom;
  if (scanAt < Infinity && steps.length) cues.push({ at: scanAt, what: 'scan', step: steps.length - 1 });
  cues.sort((a, b) => a.at - b.at);
  return { steps, cues, scanAt, end, reverse };
}

/**
 * Make the bay's assembly stage. helpers = the helper arms (scenes/helper-arms.js: guide()); slots = the rack
 * slots' middles in the room ([x, y, z]; the left rack's first, then the right rack's).
 * Returns { group (add to the scene), hidden (things hidden now that a show will show), assemble(built, opts), finish(),
 * update(dt), busy, scan }.
 */
export function createAssembly({ helpers, slots }) {
  const world = new Group();             // effects in the room: sparks and bolts
  const local = new Group();             // effects that ride with the robot (they stand beside it in its parent)
  const ghosts = new Group();            // the holograms of the parts still to come
  const flash = uniform(0), flashAt = uniform(new Vector3()), flashReach = uniform(1), glow = uniform(0);
  const ghostly = hologram(flash, flashAt, flashReach);
  const trail = blazeOf(glow, uniform(new Color(CYAN)), 1.6, 3);        // the glow round a flying part
  local.add(ghosts, trail);
  // sparks: one burst for each bolt and one, flying out all round, for the lock
  const sparks = [0.5, 0.5, 1].map(spread => createBurst({ at: new Vector3(), spread, ...SPARKS }));
  const bolts = [0, 1].map(() => cylinder(BOLT.r, BOLT.h, metal('chrome'), 6));
  world.add(...sparks.map(b => b.sprite), ...bolts);

  let show = null;                       // the show that is on: { built, plan, steps, calm, onDone, t, cue, running }
  let scan = 0;                          // where the scan ring is in the show's sweep (see scanRing in gfx/holo.js; 0 = not to be seen)
  // scratch values, used again every frame
  const toRobot = new Matrix4(), from = new Vector3(), over = new Vector3(), mid = new Vector3(), where = new Vector3();
  const turn = new Quaternion(), point = new Vector3(), other = new Vector3();
  const work = [{ tip: [0, 0, 0], weight: 0, spin: 0 }, { tip: [0, 0, 0], weight: 0, spin: 0 }];   // what each arm is asked to do this frame

  /**
   * Everything the show needs to know about one part: its meshes with their places when home, the box round it, the
   * way it slides onto its socket, and its hologram. s = its step in the plan.
   */
  function stepOf(built, s) {
    const part = built.parts.find(p => p.n === s.n), box = partBox(built.group, s.n, new Box3());
    const centre = box.getCenter(new Vector3()), size = box.getSize(new Vector3());
    const ghost = new Group(), pieces = [];
    ghost.position.copy(centre);
    ghost.scale.setScalar(1.02);                       // a hair bigger than the part, so its light lies on the part's skin
    for (const node of built.group.children) {
      for (const mesh of node.children) {
        if (mesh.userData.n !== s.n) continue;
        const arm = mesh.position.clone().add(node.position).sub(centre);          // from the part's middle to this piece
        pieces.push({ mesh, node: node.position, home: mesh.position.clone(), turn: mesh.quaternion.clone(), size: mesh.scale.clone(), arm });
        const copy = mesh.clone();
        copy.position.copy(arm);
        // (a part's own meshes are hidden: the robot is drawn by its batches, src/parts/build.js)
        copy.traverse(o => { if (o.isMesh) { o.material = ghostly; o.castShadow = o.receiveShadow = false; o.visible = true; } });
        ghost.add(copy);
      }
    }
    const axis = UP.clone().transformDirection(part.matrix);                           // out of its socket (straight up for the first part)
    return {
      ...s, pieces, ghost, centre, slot: slots[s.slot], spin: new Vector3(...s.spin), axis,
      joint: new Vector3().setFromMatrixPosition(part.matrix).addScaledVector(axis, -(part.spacer?.height ?? 0)),   // where it (or its spacer) meets the part it sits on
      top: size.y / 2, width: Math.min(size.x, size.z) / 2, reach: size.length() / 2,
    };
  }

  /** Put a part exactly where the robot was built with it. */
  function home(s) {
    for (const p of s.pieces) {
      p.mesh.visible = true;
      p.mesh.position.copy(p.home);
      p.mesh.quaternion.copy(p.turn);
      p.mesh.scale.copy(p.size);
    }
  }

  /** Put a part's middle at `at` (the robot's space), turned by `by` round its middle, at `size` of its real size. */
  function place(s, at, by, size) {
    for (const p of s.pieces) {
      p.mesh.visible = true;
      p.mesh.position.copy(p.arm).multiplyScalar(size).applyQuaternion(by).add(at).sub(p.node);
      p.mesh.quaternion.copy(by).multiply(p.turn);
      p.mesh.scale.copy(p.size).multiplyScalar(size);
    }
  }

  /**
   * One part, u seconds after it set off: hidden before, then flying, sliding on, and home. Leaves its middle at
   * that moment in `where` (the robot's space).
   */
  function fly(s, u) {
    where.copy(s.centre);
    if (u <= 0) { for (const p of s.pieces) p.mesh.visible = false; return; }
    if (u >= SHOW.lock) { home(s); return; }
    over.copy(s.centre).addScaledVector(s.axis, HOVER);
    if (u >= SHOW.fly) {                                 // the snap: onto the socket, a little too far, and back
      where.copy(over).addScaledVector(s.axis, -HOVER * pop(span(u, SHOW.fly, SHOW.lock)));
      place(s, where, turn.identity(), 1);
      return;
    }
    // the flight: a curve from the rack slot, over a high point, to just off its place
    const k = smooth(u / SHOW.fly);
    from.fromArray(s.slot).applyMatrix4(toRobot);
    mid.addVectors(from, over).multiplyScalar(0.5);
    mid.y += ARC;
    where.copy(from).multiplyScalar((1 - k) ** 2).addScaledVector(mid, 2 * k * (1 - k)).addScaledVector(over, k * k);
    place(s, where, turn.setFromAxisAngle(s.spin, (1 - k) * SPINS * Math.PI * 2), SMALL + (1 - SMALL) * smooth(span(u, 0, SHOW.fly * 0.6)));
    trail.position.copy(where);
    glow.value = 0.4 * Math.sin(Math.PI * u / SHOW.fly);
  }

  /** The calm version of one part, u seconds after its turn came: it appears a little off its place and settles on. */
  function settle(s, u) {
    if (u <= 0) { for (const p of s.pieces) p.mesh.visible = false; return; }
    home(s);
    const off = DROP * (1 - easeOut(span(u, 0, CALM.settle)));
    for (const p of s.pieces) p.mesh.position.addScaledVector(s.axis, off);
  }

  /** Where bolt number `bolt` (0 or 1) of a part goes: on its top, towards the arms' rail. Returns `out` (the room's space). */
  function boltPlace(s, bolt, out) {
    out.copy(s.centre).applyMatrix4(show.built.group.matrixWorld);
    return out.set(out.x + (bolt ? 0.45 : -0.45) * s.width, out.y + s.top, out.z - 0.4 * s.width);
  }

  /** Ask an arm (0 the hand, 1 the screwdriver) to be at `at` (the room's space) with this weight, its tool turned `spin`. */
  function ask(n, at, weight, spin) {
    const w = work[n];
    w.tip[0] += at.x * weight; w.tip[1] += at.y * weight; w.tip[2] += at.z * weight;
    w.weight += weight;
    w.spin += spin * weight;
  }

  /**
   * What the arms and the bolts do for one part, u seconds after it set off (its middle now is in `where`). Each
   * arm swings in to this part and stays until the next part needs it (then it glides straight over to that one).
   */
  function tools(s, u) {
    const leave = SHOW.gap;
    const hand = smooth(span(u, ...HAND.in)) * (1 - smooth(span(u, leave + HAND.in[0], leave + HAND.in[1])));
    if (hand > 0) {
      point.copy(where).applyMatrix4(show.built.group.matrixWorld);
      point.y += s.top + HAND.above;
      ask(0, point, hand, 0);
    }
    const driver = smooth(span(u, ...DRIVER.in)) * (1 - smooth(span(u, leave + DRIVER.in[0], leave + DRIVER.in[1])));
    const [first, second] = SHOW.bolts, across = span(u, first + SHOW.bolt, second);
    if (driver > 0) {                                   // its bit rides the first bolt down, hops across, rides the second down
      boltPlace(s, 0, point).lerp(boltPlace(s, 1, other), smooth(across));
      point.y += BOLT.rise * (u < first + SHOW.bolt ? 1 - span(u, first, first + SHOW.bolt) : u < second ? across : 1 - span(u, second, second + SHOW.bolt));
      ask(1, point, driver, DRIVER.spin * Math.min(Math.max(0, u - first), second + SHOW.bolt - first));
    }
    SHOW.bolts.forEach((start, i) => {                  // a bolt spins down until its head is level with the part's top
      const k = (u - start) / SHOW.bolt;
      if (k < 0 || k >= 1) return;
      boltPlace(s, i, bolts[i].position).y += BOLT.rise * (1 - k) - BOLT.h / 2;
      bolts[i].rotation.y = k * BOLT.turns;
      bolts[i].visible = true;
    });
  }

  /**
   * Put everything where the show has it `clock` seconds in (played backwards: where the show adding these parts has
   * it with `clock` seconds of it left).
   */
  function pose(clock) {
    const { steps, calm, built, plan } = show, t = plan.reverse ? plan.end - clock : clock;
    built.group.updateWorldMatrix(true, false);
    toRobot.copy(built.group.matrixWorld).invert();
    flash.value = glow.value = 0;
    for (const b of bolts) b.visible = false;
    for (const w of work) { w.tip.fill(0); w.weight = w.spin = 0; }
    for (const s of steps) {
      const u = t - s.at;
      if (calm) { settle(s, u); s.ghost.visible = !plan.reverse && u < CALM.settle; continue; }
      fly(s, u);
      tools(s, u);
      const lit = u - SHOW.lock;
      s.ghost.visible = !plan.reverse && lit < SHOW.flash;
      if (lit >= 0 && lit < SHOW.flash) {                // the light on its seams, right after the lock
        flash.value = (1 - lit / SHOW.flash) ** 2;
        flashAt.value.copy(s.centre).applyMatrix4(built.group.matrixWorld);
        flashReach.value = s.reach;
      }
    }
    work.forEach((w, n) => {
      if (w.weight <= 0) return;
      for (let i = 0; i < 3; i++) w.tip[i] /= w.weight;
      helpers.guide(n, w.tip, (n ? DRIVER : HAND).lean, w.spin, Math.min(1, w.weight));
    });
    const k = (t - plan.scanAt) / SHOW.scan;
    scan = k > 0 && k < 1 ? 0.03 + 0.56 * k : 0;
  }

  /** Sparks from a point of the room. */
  function spark(burst, at) {
    burst.sprite.position.copy(at);
    burst.fire();
  }

  /** A moment of the show has come: its sound, its sparks. */
  function tell(cue) {
    const s = show.steps[cue.step];
    if (cue.what === 'fly') play('whirr', 0.6);
    else if (cue.what === 'lock') { feel('snap'); spark(sparks[2], point.copy(s.joint).applyMatrix4(show.built.group.matrixWorld)); }
    else if (cue.what === 'bolt') { if (!cue.bolt) play('ratchet', 0.8); spark(sparks[cue.bolt], boltPlace(s, cue.bolt, point)); }
    else if (cue.what === 'scan') play('sparkle', 0.7);
    else play('clunk', 0.5);                             // calm: a part has settled (or starts to lift off)
  }

  /**
   * End the show now, if one is on: every part exactly at its place (taken off: gone), the holograms gone.
   * skipped = it was cut short (told to onDone).
   */
  function finish(skipped = true) {
    if (!show) return;
    const { steps, onDone, plan } = show;
    show = null;
    for (const s of steps) if (plan.reverse) fly(s, 0); else home(s);
    release(ghosts);
    ghosts.clear();
    local.removeFromParent();
    for (const b of bolts) b.visible = false;
    flash.value = glow.value = 0;
    onDone?.(skipped);
  }

  return {
    group: world,
    hidden: [...bolts, ...sparks.map(b => b.sprite)],   // hidden until a show needs them: made ready ahead (main.js)
    /**
     * Put a built robot (from buildRobot(), standing in the scene) together with a show – all of it, or only the
     * parts just added – or take parts off it with the show played backwards. opts: parts = the numbers (n) of the
     * parts to add or take off (left out: every part); calm = the calm version (reduced motion); paused = wait for
     * play() (the holograms show meanwhile); reverse = take them off (they are hidden at the end: the caller builds
     * the robot again without them); onDone(skipped) = called when it is over (skipped: it was cut short). A show
     * still on is ended first.
     * Returns { play(), skip(), running, progress (0–1), end (its length in seconds) }.
     */
    assemble(built, { parts: only = null, calm = false, paused = false, reverse = false, onDone = null } = {}) {
      finish();
      const drawn = built.parts.filter(p => built.group.children.some(node => node.children.some(mesh => mesh.userData.n === p.n)));
      const plan = planAssembly(drawn, { only, calm, slots: slots.length, reverse });
      built.group.updateWorldMatrix(true, true);
      const mine = show = { built, plan, calm, onDone, steps: plan.steps.map(s => stepOf(built, s)), t: 0, cue: 0, running: !paused };
      for (const s of show.steps) ghosts.add(s.ghost);
      local.position.copy(built.group.position);
      local.quaternion.copy(built.group.quaternion);
      built.group.parent.add(local);
      pose(0);
      return {
        end: plan.end,
        /** Start a show that was made paused. */
        play() { mine.running = true; },
        /** Jump to the end: the finished robot (a tap during the show). */
        skip() { if (show === mine) finish(); },
        /** True until the show is over. */
        get running() { return show === mine; },
        /** How far along it is, 0–1. */
        get progress() { return show === mine ? (plan.end ? mine.t / plan.end : 1) : 1; },
      };
    },
    finish,
    /** True while a show plays or its last sparks fly (the picture is then drawn at full speed). */
    get busy() { return !!show?.running || sparks.some(b => b.sprite.visible); },
    /**
     * Where the bay's scan ring should be in its sweep right now (0–1; a playing show keeps the ring for its end),
     * or null when no show plays (the ring is then free to sweep by itself).
     */
    get scan() { return show?.running ? scan : null; },
    /** Every frame, after the helper arms' own update: move the show's clock on by dt seconds. */
    update(dt) {
      for (const b of sparks) b.update(dt);
      if (!show?.running) return;
      show.t = Math.min(show.plan.end, show.t + dt);
      pose(show.t);
      const { plan, t } = show;
      for (; show.cue < plan.cues.length && plan.cues[show.cue].at <= t; show.cue++) tell(plan.cues[show.cue]);
      if (t >= plan.end) finish(false);
    },
  };
}
