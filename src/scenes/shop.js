/* ---------------------------------------------------------------
   Vélaverkstæðið – the mechanics shop.
   A busy robot workshop: polished concrete floor, a pegboard wall
   with tools, a window with Icelandic mountains, a workbench with a
   turntable, a desk lamp, and the showcase robot. Afternoon sun comes
   through the window: real shadows, light shafts and dust in the beam.
   The rest of the dressing (tool chests, racks of parts, soldering
   station, charging dock, blueprints) is in shop-props.js, the helper
   arms on their ceiling rail in helper-arms.js.
   Everything that stands still is baked into one mesh per material.
   The room is captured into an environment map once, so the robot's
   paint and metal reflect the actual room (the window, the lamp …).

   Units: 1 = 10 cm. The bench top is y = 0; the floor is y = -9.
   --------------------------------------------------------------- */
import {
  Scene, Group, Mesh, PlaneGeometry, DirectionalLight, PointLight, HemisphereLight, RectAreaLight, RectAreaLightNode, Vector3, PMREMGenerator,
  MeshStandardNodeMaterial, MeshBasicNodeMaterial, DoubleSide, Color,
} from 'three/webgpu';
import {
  positionWorld, uv, vec3, float, mix, step, smoothstep, fract, length, color, mx_fractal_noise_float, mx_noise_float, uniform,
} from 'three/tsl';
import { RectAreaLightTexturesLib } from 'three/addons/lights/RectAreaLightTexturesLib.js';
import { roundBox, cylinder, ball, tyre, rod, lathe } from '../gfx/shapes.js';
import { gem, metal, glow, rubber } from '../gfx/paint.js';
import { bake } from '../gfx/merge.js';
import { drawBlueprints } from '../gfx/blueprint.js';
import { createDust } from '../gfx/dust.js';
import { createSmoke } from '../gfx/smoke.js';
import { buildRobot, disposeRobot } from '../parts/build.js';
import '../parts/index.js';
import { shopProps, screwdriver } from './shop-props.js';
import { helperArms } from './helper-arms.js';

const ROOM = { x0: -19, x1: 24, z0: -7, z1: 30, y0: -9, y1: 20 };
const WIN = { x: ROOM.x0, y0: 2, y1: 12, z0: -3.5, z1: 5.5 };       // the window opening in the left wall
const HANG = 14;                                                      // height of the ceiling tube lights
const SUN_DIR = new Vector3(40, -24, -10).normalize();               // afternoon sun travelling into the room

/** Polished concrete: mottled grey, with patches of different shine so reflections look real. */
function concrete() {
  const p = positionWorld.xz.mul(0.08);
  const mottle = mx_fractal_noise_float(vec3(p, 0), 4);
  const m = new MeshStandardNodeMaterial({ metalness: 0 });
  m.colorNode = mix(color(0x55585c), color(0x7b7d80), mottle.mul(0.5).add(0.5));
  m.roughnessNode = mx_fractal_noise_float(vec3(p.mul(2.5), 3), 3).mul(0.25).add(0.42);
  return m;
}

/** Pegboard: warm brown board with a grid of dark holes every 1 unit (10 cm). */
function pegboard() {
  const cell = fract(positionWorld.xy.div(1.0)).sub(0.5);
  const hole = float(1).sub(smoothstep(0.07, 0.1, length(cell)));
  const grain = mx_noise_float(positionWorld.mul(vec3(0.6, 6, 0.6))).mul(0.06);
  const m = new MeshStandardNodeMaterial({ roughness: 0.75 });
  m.colorNode = mix(color(0x8a6a4e).add(grain), color(0x1b120c), hole);
  return m;
}

/** Painted plaster walls: a soft blue-grey with a faint uneven surface. */
function plaster(hex) {
  const m = new MeshStandardNodeMaterial({ roughness: 0.9 });
  m.colorNode = color(hex).mul(mx_noise_float(positionWorld.mul(0.7)).mul(0.05).add(0.97));
  return m;
}

/** Workbench top: oiled wood with long grain lines. */
function wood() {
  const grain = mx_fractal_noise_float(positionWorld.mul(vec3(0.15, 2, 3)), 3);
  const m = new MeshStandardNodeMaterial({ roughness: 0.55 });
  m.colorNode = mix(color(0x6b4426), color(0xa8743f), grain.mul(0.5).add(0.5));
  return m;
}

/**
 * The view outside: an Icelandic afternoon – pale sky, warm near the horizon, snow-capped blue mountains.
 * It is not lit (it IS the light), and its brightness is above 1 so it glows in the window and reflections.
 */
function outside() {
  const u = uv();
  const sky = mix(mix(color(0xffe6c4), color(0x9cc8ee), smoothstep(0.38, 0.6, u.y)), color(0x4f8fd6), smoothstep(0.6, 1, u.y)).mul(2.4);
  const ridgeFar = mx_fractal_noise_float(vec3(u.x.mul(5), 0, 1), 5).mul(0.12).add(0.46);
  const ridgeNear = mx_fractal_noise_float(vec3(u.x.mul(9), 3, 2), 4).mul(0.05).add(0.36);
  const far = step(u.y, ridgeFar), near = step(u.y, ridgeNear);
  const snow = smoothstep(ridgeFar.sub(0.06), ridgeFar.sub(0.025), u.y);          // snow caps near the ridge line
  const mountain = mix(color(0x4a6488), color(0xf2f7fd), snow).mul(1.6);
  const hills = mix(color(0x2f4a33), color(0x6b7f4a), u.y.sub(0.25).mul(6).clamp()).mul(1.2);   // moss-green near hills
  const m = new MeshBasicNodeMaterial();
  m.colorNode = mix(mix(sky, mountain, far), hills, near);
  return m;
}

/** A wall panel (box) that casts shadows: the walls are what keeps the sun out except through the window. */
function wall(w, h, d, material, x, y, z) {
  const m = roundBox(w, h, d, material, 0.02);
  m.position.set(x, y, z);
  return m;
}

/** The room: floor, ceiling, walls with the window opening, the window frame and the view outside. */
function room() {
  const g = new Group();
  const { x0, x1, z0, z1, y0, y1 } = ROOM, T = 0.6, W = x1 - x0, D = z1 - z0, H = y1 - y0;
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, cy = (y0 + y1) / 2;
  const floor = new Mesh(new PlaneGeometry(W, D), concrete());
  floor.rotation.x = -Math.PI / 2; floor.position.set(cx, y0, cz); floor.receiveShadow = true;
  g.add(floor);
  g.add(wall(W, T, D, plaster(0x2b2f36), cx, y1 + T / 2, cz));                       // ceiling
  g.add(wall(W, H, T, pegboard(), cx, cy, z0 - T / 2));                              // back wall: pegboard
  g.add(wall(T, H, D, plaster(0x9db0c0), x1 + T / 2, cy, cz));                       // right wall
  g.add(wall(W, H, T, plaster(0x9db0c0), cx, cy, z1 + T / 2));                       // front wall (behind the camera)
  // left wall in four pieces around the window opening
  const side = plaster(0x9db0c0), lx = x0 - T / 2;
  g.add(wall(T, WIN.y0 - y0, D, side, lx, (y0 + WIN.y0) / 2, cz));                  // under the window
  g.add(wall(T, y1 - WIN.y1, D, side, lx, (WIN.y1 + y1) / 2, cz));                  // above
  g.add(wall(T, WIN.y1 - WIN.y0, WIN.z0 - z0, side, lx, (WIN.y0 + WIN.y1) / 2, (z0 + WIN.z0) / 2));   // back of it
  g.add(wall(T, WIN.y1 - WIN.y0, z1 - WIN.z1, side, lx, (WIN.y0 + WIN.y1) / 2, (WIN.z1 + z1) / 2));   // front of it
  // window frame: white-painted steel with a cross of mullions and a deep sill
  const frame = gem('pearl'), wy = (WIN.y0 + WIN.y1) / 2, wz = (WIN.z0 + WIN.z1) / 2;
  g.add(wall(0.9, 0.35, WIN.z1 - WIN.z0 + 0.6, frame, x0 + 0.1, WIN.y0, wz));
  g.add(wall(0.5, 0.3, WIN.z1 - WIN.z0, frame, x0 - 0.2, WIN.y1 - 0.1, wz));
  g.add(wall(0.3, WIN.y1 - WIN.y0, 0.25, frame, x0 - 0.2, wy, wz));
  g.add(wall(0.3, 0.22, WIN.z1 - WIN.z0, frame, x0 - 0.2, wy + 1, wz));
  // the view outside, far enough that the window shows a wide landscape
  const view = new Mesh(new PlaneGeometry(120, 60), outside());
  view.rotation.y = Math.PI / 2; view.position.set(x0 - 40, 4, wz);
  g.add(view);
  return g;
}

/**
 * Two fluorescent tube fixtures on the ceiling. They light the robot softly from above (area lights) and,
 * just as important, their bright tubes show up as long highlights in the paint and metal – that is what makes
 * things look shiny.
 */
function ceilingLights() {
  const g = new Group();
  for (const z of [3, -3]) {
    const housing = roundBox(11, 0.5, 1.4, metal('gunmetal'), 0.12); housing.position.set(0, HANG, z);
    const tube = roundBox(10.2, 0.3, 0.7, glow(0xeef6ff, 3), 0.14); tube.position.set(0, HANG - 0.32, z);
    const light = new RectAreaLight(0xeef6ff, 5, 10, 0.7);
    light.position.set(0, HANG - 0.5, z);
    light.lookAt(0, ROOM.y0, z);
    g.add(housing, tube, light);
    for (const x of [-4.5, 4.5]) g.add(rod([x, HANG, z], [x, ROOM.y1, z], 0.05, metal('steel')));   // hanging rods
  }
  return g;
}

/** Where the lamp's bulb is (world position): the warm light sits here. */
const BULB = new Vector3(6.3, 5.3, -4.5);

/** Desk lamp: heavy onyx base, two steel arms with brass joints, a ruby bell shade with a warm bulb inside. */
function deskLamp() {
  const g = new Group(), base = [9.5, 0, -4.5], elbow = [10.3, 4.6, -4.5], head = [7.0, 6.4, -4.5];
  const foot = cylinder(1.2, 0.4, gem('onyx')); foot.position.set(base[0], 0.2, base[2]); g.add(foot);
  g.add(rod([base[0], 0.4, base[2]], elbow, 0.13, metal('steel')), rod(elbow, head, 0.13, metal('steel')));
  for (const p of [elbow, head]) { const j = ball(0.26, metal('brass')); j.position.set(...p); g.add(j); }
  const shade = lathe([[1.35, -0.75], [1.2, -0.45], [0.85, 0.05], [0.45, 0.4], [0.25, 0.55]], gem('ruby'));
  shade.material = shade.material.clone(); shade.material.side = DoubleSide;    // the inside of the shade shows
  shade.position.set(BULB.x + 0.35, BULB.y + 0.55, BULB.z);
  shade.rotation.z = 0.55;                                                      // tilted to shine at the robot
  g.add(shade);
  const bulb = ball(0.42, glow(0xffd6a0, 14)); bulb.position.copy(BULB); g.add(bulb);
  return g;
}

/** The workbench with drawers, the turntable, a desk lamp, a shelf with oil cans, tools on the pegboard. */
function furniture() {
  const g = new Group();
  const top = roundBox(22, 0.7, 8.5, wood(), 0.12); top.position.set(1, -0.35, -2.4); g.add(top);
  for (const [x, z] of [[-9.5, -6], [11.5, -6], [-9.5, 1.2], [11.5, 1.2]]) {
    const leg = roundBox(0.8, 8.3, 0.8, metal('gunmetal'), 0.1); leg.position.set(x, -4.85, z); g.add(leg);
  }
  const drawers = roundBox(7, 4.5, 6.5, gem('garnet'), 0.25); drawers.position.set(7.5, -3.1, -2.6); g.add(drawers);
  for (let i = 0; i < 3; i++) {
    const handle = roundBox(2, 0.25, 0.25, metal('chrome'), 0.1); handle.position.set(7.5, -1.6 - i * 1.45, 0.75); g.add(handle);
  }
  // turntable the robot stands on
  const plate = cylinder(3.4, 0.3, metal('steel'), 64); plate.position.y = 0.15; g.add(plate);
  const rim = cylinder(3.5, 0.18, metal('brass'), 64); rim.position.y = 0.09; g.add(rim);
  g.add(deskLamp());
  // shelf with oil cans and a spare tyre
  const shelf = roundBox(10, 0.35, 2.2, wood(), 0.06); shelf.position.set(-3, 8, ROOM.z0 + 1.1); g.add(shelf);
  [['sapphire', -6.5], ['amber', -4.8], ['emerald', -3.2]].forEach(([k, x], i) => {
    const can = cylinder(0.65, 1.6 + i * 0.2, gem(k), 32); can.position.set(x, 9 + i * 0.1, ROOM.z0 + 1.1); g.add(can);
  });
  const spare = tyre(1, 0.8, rubber()); spare.rotation.x = Math.PI / 2; spare.position.set(0.5, 9.2, ROOM.z0 + 1); g.add(spare);
  const pegs = ROOM.z0 + 0.4;
  g.add(screwdriver('ruby', -7.5, 5, pegs), screwdriver('sapphire', -6.2, 4.8, pegs), screwdriver('citrine', -4.9, 5.1, pegs));
  const hammerHead = roundBox(1.8, 0.7, 0.7, metal('steel'), 0.15); hammerHead.position.set(-2, 5.6, ROOM.z0 + 0.45); g.add(hammerHead);
  const handle = roundBox(0.4, 3.2, 0.4, gem('topaz'), 0.15); handle.position.set(-2, 3.8, ROOM.z0 + 0.45); g.add(handle);
  return g;
}

/**
 * Build the shop. Needs the started renderer (to capture the room into the environment map).
 * Returns the scene, the sun (for the light shafts), the camera target, the helper arms' joints
 * (arms[0] / arms[1], see helper-arms.js) and update(t) for small animations.
 */
export async function createShop(renderer) {
  RectAreaLightNode.setLTC(RectAreaLightTexturesLib.init());       // lookup tables the area lights need
  const scene = new Scene();
  scene.background = new Color(0x101317);
  const calm = uniform(0);                                        // 0 = lively, 1 = reduced motion (eased, not switched)
  const { props, ironTip } = shopProps(ROOM, calm);
  const helpers = helperArms();
  // everything that never moves, baked into one mesh per material (a few dozen draw calls instead of hundreds)
  const still = new Group();
  still.add(room(), furniture(), ceilingLights(), props, helpers.rail);
  scene.add(bake(still));

  // light: afternoon sun through the window (the only shadow caster), a warm desk lamp, a cool sky fill
  const sun = new DirectionalLight(0xfff0dc, 7);
  sun.position.copy(SUN_DIR).multiplyScalar(-45);
  sun.target.position.set(0, 0, 0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 3;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -36, right: 36, top: 36, bottom: -36, near: 1, far: 120 });   // covers the whole room
  scene.add(sun, sun.target);
  const lampLight = new PointLight(0xffc890, 35, 0, 2);
  lampLight.position.copy(BULB).add(new Vector3(-0.3, -0.4, 0));
  scene.add(lampLight, new HemisphereLight(0xa8c8ff, 0x2a2420, 0.6));

  // capture the room (without the robot and the dust) so shiny things reflect the real window and lamp
  drawBlueprints(renderer);
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(scene, 0.02, 0.1, 120, { position: new Vector3(0, 4, 0), size: 256 }).texture;
  scene.environmentIntensity = 0.8;
  pmrem.dispose();

  const turntable = new Group();
  turntable.rotation.y = -0.5;
  let eyes = null, antennaTip = null;                // the robot's eyes and antenna tip, if it has a brain

  /**
   * Put a robot (saved robot data) on the turntable, replacing the one there; problems go to the error log.
   * Returns what buildRobot() made: { robot (the cleaned data), group, parts, bodies }.
   */
  function showRobot(data) {
    for (const old of [...turntable.children]) disposeRobot(old);
    const built = buildRobot(data, RA.report);
    built.group.position.y = 0.3;                     // the turntable's top
    turntable.add(built.group);
    eyes = built.group.getObjectByName('eyes') ?? null;
    antennaTip = built.group.getObjectByName('antennaTip') ?? null;
    return built;
  }
  scene.add(turntable, helpers.arms);

  scene.add(createDust({
    box: { min: new Vector3(ROOM.x0 + 1, -4, -5), max: new Vector3(6, 11, 8) }, count: 1400,
    win: WIN, sunDir: SUN_DIR,
  }), createSmoke({ at: ironTip, calm }));

  let blinkAt = 3;
  return {
    scene, sun, arms: helpers.joints, showRobot,
    cratePlace: new Vector3(6.1, 0, -1.7),             // where the delivery crate stands on the bench (src/scenes/crate.js)
    // the camera: aims at the robot, stays in the room, swings at most ~95° to either side of straight ahead
    view: { target: new Vector3(0, 3.6, 0), arc: 1.65, bounds: { min: new Vector3(ROOM.x0, ROOM.y0, ROOM.z0), max: new Vector3(ROOM.x1, ROOM.y1, ROOM.z1) } },
    /**
     * Small life: the turntable turns slowly, the eyes blink now and then, the helper arms sway, the soldering
     * smoke curls and the dock's LEDs fill up – all calmer when reduced motion is on. t = seconds.
     */
    update(t, dt, reduced) {
      calm.value += ((reduced ? 1 : 0) - calm.value) * Math.min(1, dt * 2);
      helpers.update(t, reduced);
      if (!reduced) turntable.rotation.y += dt * 0.12;
      const blink = t > blinkAt && t < blinkAt + 0.14;
      if (eyes) eyes.scale.y = blink ? 0.15 : 1;
      if (t > blinkAt + 0.14) blinkAt = t + 2.5 + (Math.sin(t * 12.9898) * 0.5 + 0.5) * 3;
      antennaTip?.scale.setScalar(1 + Math.sin(t * 2.4) * 0.08);
    },
  };
}
