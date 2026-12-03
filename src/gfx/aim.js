// @ts-check
/* ---------------------------------------------------------------
   Aiming a claw in the test hall, as a picture (src/sim/grab.js does
   the catching and holding):
   - a ring of light on the ground under each tool's middle, as big as
     the space a toy must be in to be caught, with a thin plumb line of
     light from the tool down to it: where the fingers will close;
   - the toy in reach (one at a time) glows: a shell of light round it,
     with lines of light climbing it.
   The colour says what closing the fingers would do now: cyan = he
   is aiming (a toy is in reach), green = close now and it is caught,
   gold = it is held. The ring flashes when a toy is caught.
   Drawing only: nothing here touches the physics. The ring, the line
   and the shell are one small mesh each (their shapes made once for
   the whole game), each laid over the picture in its own colour (so
   it stays cyan on the white floor) and glowing a little; no extra
   pass. Their animation runs on the motion clock (src/gfx/motion.js),
   so it stands still with calm motion.
   --------------------------------------------------------------- */
import { Color, CylinderGeometry, Group, Mesh, MeshBasicNodeMaterial, PlaneGeometry, Quaternion, Vector3 } from 'three/webgpu';
import { uniform, uv, positionLocal, normalLocal, normalView, positionViewDirection, positionWorld, float, abs, max, fract, step, length, atan, smoothstep, saturate } from 'three/tsl';
import { ink } from './lines.js';
import { motionTime } from './motion.js';
import { release } from './shapes.js';
import { overlay, CYAN, GREEN, AMBER } from './holo.js';
import { GRAB } from '../sim/grab.js';

// what each state looks like: its colour and how bright the ring (and the shell) glow
const LOOKS = {
  idle: { color: new Color(CYAN), power: 0.3 },        // nothing in reach: a faint ring
  reach: { color: new Color(CYAN), power: 0.75 },      // a toy is in reach (it glows)
  ready: { color: new Color(GREEN), power: 1.15 },     // closing now would catch it
  held: { color: new Color(AMBER), power: 0.6 },       // the tool holds a toy
};
const EASE = 12;                                       // how quickly a ring's look follows its state (per second)
const FLASH = 5;                                       // how quickly a catch's flash fades (per second)
const LIFT = 0.03;                                     // units: the ring floats this far over the ground (no flicker in it)
const SHELL = 0.06;                                    // units: the shell stands this far out from the toy
const UP = new Vector3(0, 1, 0);

let shapes = null;

/** The ring's square (lying flat, as wide as the catching space) and the plumb line (1 unit tall, standing on its foot). */
function shapesOnce() {
  if (shapes) return shapes;
  const ring = new PlaneGeometry(2 * GRAB.snap, 2 * GRAB.snap).rotateX(-Math.PI / 2);
  const line = new CylinderGeometry(0.035, 0.035, 1, 8, 1, true).translate(0, 0.5, 0);
  shapes = { ring, line };
  return shapes;
}

/**
 * The ring's glow: a bright rim at the edge of the catching space, a dashed inner circle turning slowly, a small
 * cross in the middle, a soft fill and a pulse running outwards; `flash` lights the whole ring up.
 */
function ringLook(tint, power, flash) {
  // (the turn is measured a hair off the middle: atan(0, 0) is NaN on some GPUs, and one NaN pixel blacks out the picture)
  const c = uv().sub(0.5).mul(2), r = length(c), turn = atan(c.y, c.x.add(1e-4)).div(Math.PI * 2);
  const rim = ink(r.sub(0.9), 0.045);
  const dashes = ink(r.sub(0.68), 0.022).mul(step(0.5, fract(turn.mul(16).add(motionTime.mul(0.15)))));
  const cross = max(ink(c.x, 0.018), ink(c.y, 0.018)).mul(smoothstep(0.1, 0.14, r)).mul(float(1).sub(smoothstep(0.3, 0.34, r)));
  const fill = saturate(float(1).sub(r)).pow(2).mul(0.16);          // (saturate first: a power of a number under 0 is NaN on a GPU)
  const wave = fract(motionTime.mul(0.6)), pulse = ink(r.sub(wave), 0.035).mul(float(1).sub(wave)).mul(0.5);
  const inside = float(1).sub(step(1, r));
  return overlay(tint, rim.mul(1.8).add(dashes).add(cross.mul(0.9)).add(fill).add(pulse).add(fill.add(rim).mul(flash.mul(4)))
    .mul(power).mul(inside));
}

/** The plumb line's glow: brightest at its foot, with short dashes running down it. */
function lineLook(tint, power) {
  const dashes = fract(positionWorld.y.mul(2.5).add(motionTime.mul(1.4))).pow(3).mul(0.7).add(0.3);
  return overlay(tint, float(1).sub(uv().y).mul(0.55).add(0.15).mul(dashes).mul(power));
}

/** The shell round the toy in reach: a glowing rim where it turns away, faint lines of light climbing it. */
function shellLook(tint, power) {
  const m = overlay(tint, saturate(float(1).sub(abs(normalView.dot(positionViewDirection)))).pow(2).mul(1.5)
    .add(fract(positionWorld.y.mul(3).sub(motionTime.mul(1.2))).pow(6).mul(0.4)).add(0.04).mul(power));
  m.positionNode = positionLocal.add(normalLocal.mul(SHELL));
  return m;
}

/** One glowing thing's look as it changes: its colour and brightness (uniforms) easing towards its state's. */
function easing() {
  const tint = uniform(new Color(CYAN)), power = uniform(0), flash = uniform(0);
  return {
    tint, power, flash,
    /** Ease towards look `to` (an entry of LOOKS; or dark) over dt seconds. */
    follow(to, dt) {
      const k = 1 - Math.exp(-EASE * dt);
      if (to) tint.value.lerp(to.color, k);
      power.value += ((to ? to.power : 0) - power.value) * k;
      flash.value *= Math.exp(-FLASH * dt);
    },
  };
}

/**
 * The aim pictures for `count` tools. Returns { group, meshes, place(i, at, ground, normal, state, dt), flash(i),
 * glow(geometry, pose, state, dt), dispose() }: add group to the scene; meshes = all of them (made ready with the
 * hall); place = tool i's middle is drawn at `at` with the ground at height `ground` under it (−Infinity: none) facing
 * `normal`, in state 'idle' | 'reach' | 'ready' | 'held'; flash = tool i caught something; glow = the toy in reach
 * (its shape and its drawn pose, an Object3D; null: none) in state 'reach' | 'ready'.
 * @param {number} count
 */
export function createAim(count) {
  const { ring, line } = shapesOnce(), group = new Group();
  const tools = Array.from({ length: count }, () => {
    const look = easing();
    const disc = new Mesh(ring, ringLook(look.tint, look.power, look.flash)), plumb = new Mesh(line, lineLook(look.tint, look.power));
    group.add(disc, plumb);
    return { look, disc, plumb };
  });
  const shell = easing(), halo = new Mesh(ring, shellLook(shell.tint, shell.power));
  halo.visible = false;
  group.add(halo);
  const meshes = /** @type {Mesh[]} */ ([...group.children]);
  for (const mesh of meshes) { mesh.castShadow = mesh.receiveShadow = false; mesh.raycast = () => {}; }
  const turn = new Quaternion();
  let shown = null;                                     // the shape the shell has now

  return {
    group,
    meshes,

    /**
     * Draw tool i's ring and plumb line: its middle at `at` (Vector3), the ground under it at height `ground` facing
     * `normal` (a ramp tilts the ring), in a state (see LOOKS) – easing to it over dt seconds.
     */
    place(i, at, ground, normal, state, dt) {
      const { look, disc, plumb } = tools[i], there = ground > -Infinity;
      look.follow(LOOKS[state], dt);
      disc.visible = plumb.visible = there;
      if (!there) return;
      disc.position.set(at.x, ground + LIFT, at.z);
      disc.quaternion.copy(turn.setFromUnitVectors(UP, normal));
      plumb.position.copy(disc.position);
      plumb.scale.set(1, Math.max(0.01, at.y - ground - LIFT), 1);
    },

    /** Tool i has just caught a toy: its ring flashes. */
    flash(i) { tools[i].look.flash.value = 1; },

    /**
     * The glowing shell round the toy in reach: `geometry` its shape (null: no toy in reach – the shell fades out),
     * `pose` where it is drawn (an Object3D), state 'reach' or 'ready'; it eases over dt seconds. A new toy's shell
     * starts dark and brightens.
     */
    glow(geometry, pose, state, dt) {
      if (geometry !== shown && geometry) { halo.geometry = geometry; shell.power.value = 0; }
      shown = geometry ?? shown;
      shell.follow(geometry ? LOOKS[state] : null, dt);
      halo.visible = shown !== null && shell.power.value > 0.01;
      if (geometry) { halo.position.copy(pose.position); halo.quaternion.copy(pose.quaternion); }
    },

    /** The test drive is over: the pictures leave the scene and their materials go (their shapes are kept for the next one). */
    dispose() {
      group.removeFromParent();
      release(group);
      for (const mesh of meshes) /** @type {MeshBasicNodeMaterial} */ (mesh.material).dispose();
    },
  };
}
