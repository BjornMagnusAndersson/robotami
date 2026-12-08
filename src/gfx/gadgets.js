// @ts-check
/* ---------------------------------------------------------------
   What a robot's gadgets do in the test hall, as a picture:
     - the puffs of air from its boosters while they push
       (src/sim/boost.js says when), and the soap bubbles from its
       bubble blowers while they have power. Both are puffs
       (src/gfx/puffs.js) let go at the nozzle where the robot is drawn
       right now, and left behind in the hall as it drives
     - its antennas (parts that say `sways`) wobble on their springs:
       each leans back as the robot speeds up, forward as it brakes,
       out of a turn – and swings to rest. A spring of its own per
       antenna, fed by how the antenna's foot moves on the screen
     - its capes (src/gfx/drape.js) trail behind as it drives, swing
       as it starts, stops and turns, flutter the more the faster it
       goes, and settle when it stands: a spring of their own too, fed
       the same way by how the collar moves
     - its eye screens look the way the robot turns (and up or down
       as it climbs or falls), or glance at a point (a plug it is after
       in a fight): their meshes' userData.gaze, which the eyes
       material reads (eyes() in src/gfx/paint.js)
     - its horns (parts that say `honks`) jump when honk() is called
   Purely a picture, with its own random numbers: it reads only where
   the robot is drawn, never touches the physics, and the physics
   never waits for it.
   The two kinds of puff are made once for the whole game and used
   again by every test drive (nothing is built or freed per robot).
   --------------------------------------------------------------- */
import { Euler, Group, Quaternion, Vector3 } from 'three/webgpu';
import { createRng } from '../core/rng.js';
import { release } from './shapes.js';
import { nozzleOn, pieceOf } from '../parts/build.js';
import { createAir, createBubbles } from './puffs.js';
import { CAPE, setDrape } from './drape.js';

// puffs a second from one nozzle, how fast they set off (units/s) and how much each strays from the nozzle's way
const AIR = { rate: 80, speed: 17, stray: 3 };
const SOAP = { rate: 5, speed: 2.6, stray: 1.3 };
// an antenna's spring: how stiff and how damped it is (it swings about twice a second and rests after a second or so),
// how much the foot's speeding up leans it (radians per unit/s²), the most that counts (a jump back to the start pad
// is no push) and the most it leans
const SWAY = { stiff: 130, damp: 5, lean: 1.4, push: 60, most: 0.5 };
// a cape's spring: how stiff and how damped it is (it swings about once a second and settles in two), how far it trails
// for each unit/s the robot goes, how much a change of speed swings it (per unit/s²), the most it is pushed, the speed
// (units/s) at which it flutters fully and how quickly its flutter follows (per second)
const SWISH = { stiff: 40, damp: 7, trail: 0.09, lean: 0.1, most: 1.6, fast: 10, follow: 3 };
// an eye screen's eyes: turning this fast (radians/s) or climbing this fast (units/s) they look all the way to the
// side or up; how quickly they follow (per second)
// a glance at a point: how long the eyes stay on it (s), and the angle (radians) at which they are all the way to the side or up
const GAZE = { turn: 1.6, climb: 5, follow: 8, glance: 1.5, side: 0.9, up: 0.5 };
const HONK = { time: 0.32, wide: 0.14, flat: 0.1, long: 0.22 };   // a honk's jump: how long (s), and how much the horn swells sideways, squashes and lunges
const STEP = 1 / 20;                                     // a frame longer than this (a hitch) moves the springs no further
let air = null, soap = null;                             // the two kinds of puff (made the first time a robot needs them)

/**
 * The gadgets of a built robot. jets = its boosters (createBoosters().jets: nozzles with a `firing` flag).
 * Returns { group, horns, honk(), glance(point), update(dt, gains), dispose() }: add group (the puffs) to the scene; update every
 * frame, after the robot is drawn where it is (gains = how well each part works on its power: a Map of part number →
 * gain, or null for all fully); horns = how many horns it has, honk() makes them jump.
 * @param {Built} built
 * @param {(ReturnType<typeof nozzleOn> & { firing: boolean })[]} jets
 */
export function createGadgets(built, jets) {
  const blowers = built.parts.filter(p => p.def.blower).map(p => nozzleOn(built, p, p.def.blower));
  const group = new Group(), rng = createRng('gadgets'), at = new Vector3(), push = new Vector3();
  const due = new Map([...jets, ...blowers].map(nozzle => [nozzle, 0]));      // per nozzle: puffs it owes (a fraction)
  if (jets.length) group.add((air ??= createAir()).sprite);
  if (blowers.length) group.add((soap ??= createBubbles()).sprite);
  for (const puffs of [air, soap]) puffs?.clear();

  // the antennas: each one's drawn piece, how it sits at rest, where its foot was and how fast it went, and its spring
  // (how far its tip leans along its own x and z, and how fast)
  const whips = built.parts.filter(p => p.def.sways).map(p => {
    const piece = pieceOf(built, p);
    return { piece, rest: piece.quaternion.clone(), was: new Vector3(), speed: new Vector3(), x: 0, z: 0, vx: 0, vz: 0, fresh: true };
  });
  // the capes: each one's cloth group, where its collar was and how fast it went, and its spring (how far it is pushed,
  // and how fast) and flutter
  const capes = [];
  built.group.traverse(o => {
    if (o.name === CAPE) capes.push({ cloth: o, was: new Vector3(), speed: new Vector3(), at: new Vector3(), v: new Vector3(), flutter: 0, fresh: true });
  });
  const horns = built.parts.filter(p => p.def.honks).map(p => pieceOf(built, p));
  const screens = built.lights.filter(mesh => mesh.name === 'eyeScreen'), main = built.bodies[0].node;
  const foot = new Vector3(), shove = new Vector3(), ahead = new Vector3(), turn = new Quaternion(), lean = new Euler();
  let honking = 0;                                       // seconds of the honk's jump left
  let heading = 0, height = 0, watching = false;         // where the robot faced and how high it was a frame ago (once watched)
  const gaze = { x: 0, y: 0 };                           // where the eye screens look now
  const glanceAt = new Vector3();                        // the point they were told to glance at, and for how many more seconds
  let glancing = 0;

  /**
   * How a spring's foot (an antenna's, a cape's collar) moved this frame, now that it is at `foot`: its speed (kept in
   * thing.speed) and, into `shove`, how much that changed per second (none on its first frame). Returns false on its
   * first frame (there is no speed yet).
   */
  function felt(thing, dt) {
    const fresh = thing.fresh;
    if (!fresh) {
      shove.copy(foot).sub(thing.was).divideScalar(dt).sub(thing.speed);               // the change of speed this frame
      thing.speed.add(shove);
      shove.divideScalar(dt).clampLength(0, SWAY.push);
    }
    thing.was.copy(foot);
    thing.fresh = false;
    return !fresh;
  }

  /**
   * One frame of an antenna's spring: its foot's change of speed pushes its tip the other way, the spring pulls it
   * back, and the drawn piece leans that much about its foot.
   */
  function sway(whip, dt) {
    const { piece } = whip;
    piece.parent.updateWorldMatrix(true, false);
    foot.copy(piece.position).applyMatrix4(piece.parent.matrixWorld);
    if (felt(whip, dt)) {
      // …as the antenna itself feels it: along its own x and z as it sits at rest
      shove.applyQuaternion(piece.parent.getWorldQuaternion(turn).multiply(whip.rest).invert());
      whip.vx += (-SWAY.stiff * whip.x - SWAY.damp * whip.vx - SWAY.lean * shove.x) * dt;
      whip.vz += (-SWAY.stiff * whip.z - SWAY.damp * whip.vz - SWAY.lean * shove.z) * dt;
      whip.x = Math.max(-SWAY.most, Math.min(SWAY.most, whip.x + whip.vx * dt));
      whip.z = Math.max(-SWAY.most, Math.min(SWAY.most, whip.z + whip.vz * dt));
      piece.quaternion.copy(whip.rest).multiply(turn.setFromEuler(lean.set(whip.z, 0, -whip.x)));
    }
  }

  /**
   * One frame of a cape's spring: it is pulled towards trailing behind the way its collar goes, a change of speed swings
   * it the other way, and its flutter follows how fast it goes – all in the cloth's own space, for its paint to bend by.
   */
  function swish(cape, dt) {
    const { cloth, at, v } = cape;
    cloth.updateWorldMatrix(true, false);
    foot.setFromMatrixPosition(cloth.matrixWorld);
    if (felt(cape, dt)) {
      cloth.getWorldQuaternion(turn).invert();
      shove.applyQuaternion(turn);
      ahead.copy(cape.speed).applyQuaternion(turn).multiplyScalar(-SWISH.trail).clampLength(0, SWISH.most);   // where it trails to
      v.addScaledVector(ahead.sub(at), SWISH.stiff * dt).addScaledVector(v, -SWISH.damp * dt).addScaledVector(shove, -SWISH.lean * dt);
      at.addScaledVector(v, dt).clampLength(0, SWISH.most);
      cape.flutter += (Math.min(1, cape.speed.length() / SWISH.fast) - cape.flutter) * Math.min(1, SWISH.follow * dt);
      setDrape(cloth, cloth.userData.pushes, at, cape.flutter);
    }
  }

  /** One frame of the eye screens: they look at the point they glance at, else into the turn the robot makes and up or down as it climbs or falls. */
  function look(dt) {
    ahead.set(0, 0, 1).applyQuaternion(main.quaternion);
    const now = Math.atan2(ahead.x, ahead.z), turned = watching ? Math.atan2(Math.sin(now - heading), Math.cos(now - heading)) / dt : 0;
    const climbed = watching ? (main.position.y - height) / dt : 0, k = Math.min(1, GAZE.follow * dt);
    heading = now; height = main.position.y; watching = true;
    let x = turned / GAZE.turn, y = climbed / GAZE.climb;
    if (glancing > 0) {                                  // (the point as the robot sees it: to its side is x, up is y, ahead is z)
      glancing -= dt;
      main.worldToLocal(shove.copy(glanceAt));
      x = Math.atan2(shove.x, shove.z) / GAZE.side;
      y = Math.atan2(shove.y, Math.hypot(shove.x, shove.z)) / GAZE.up;
    }
    gaze.x += (Math.max(-1, Math.min(1, x)) - gaze.x) * k;
    gaze.y += (Math.max(-1, Math.min(1, y)) - gaze.y) * k;
    for (const screen of screens) screen.userData.gaze.set(gaze.x, gaze.y);
  }

  /** One frame of a honk's jump: the horns swell, squash and lunge forward, and settle again. */
  function jump(dt) {
    honking = Math.max(0, honking - dt);
    const k = Math.sin((honking / HONK.time) * Math.PI) * (honking / HONK.time);
    for (const horn of horns) horn.scale.set(1 + HONK.wide * k, 1 - HONK.flat * k, 1 + HONK.long * k);
  }

  /** Let go the puffs a nozzle owes after dt more seconds of blowing: each from its mouth, on its way with a little stray. */
  function blow(puffs, nozzle, { rate, speed, stray }, dt) {
    let owed = due.get(nozzle) + rate * dt;
    if (owed >= 1) {
      nozzle.node.updateWorldMatrix(true, false);
      at.copy(nozzle.at).applyMatrix4(nozzle.node.matrixWorld);
    }
    for (; owed >= 1; owed--) {
      push.copy(nozzle.dir).transformDirection(nozzle.node.matrixWorld).multiplyScalar(speed);
      push.x += rng.range(-stray, stray); push.y += rng.range(-stray, stray); push.z += rng.range(-stray, stray);
      puffs.emit(at, push, rng.next());
    }
    due.set(nozzle, owed);
  }

  return {
    group,
    horns: horns.length,
    /** Glance: the eye screens look at this point in the world for a moment (and go back to following the robot's turns). */
    glance(point) { glanceAt.copy(point); glancing = GAZE.glance; },
    /** Honk: the robot's horns jump (the sound is the caller's). */
    honk() { honking = HONK.time; },
    /**
     * Every frame: the boosters that push blow air, the blowers with power blow bubbles, and all puffs live on; the
     * antennas sway, the capes swing, the eye screens look about and a honking horn jumps.
     */
    update(dt, gains) {
      const step = Math.min(dt, STEP);
      if (step > 0) {
        for (const whip of whips) sway(whip, step);
        for (const cape of capes) swish(cape, step);
        if (screens.length) look(step);
        if (honking > 0) jump(step);
      }
      for (const jet of jets) if (jet.firing) blow(air, jet, AIR, dt);
      for (const blower of blowers) if (!gains || gains.get(blower.n) > 0) blow(soap, blower, SOAP, dt);
      if (jets.length) air.update(dt);
      if (blowers.length) soap.update(dt);
    },
    /** The test drive is over: the puffs leave the scene (they are kept for the next robot). */
    dispose() {
      group.removeFromParent();
      release(group);
      group.clear();
    },
  };
}
