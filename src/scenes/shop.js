// @ts-check
/* ---------------------------------------------------------------
   Vélaverkstæðið – the robot assembly bay (the "shop").
   A hi-tech bay with a touch of home: the robot stands on a glowing
   assembly pad on a stepped pedestal, Hannes's two robot arms wait on
   a steel gantry behind it, parts racks with glowing slots fill the
   back corners, status screens and holograms show readouts, a ring of
   light scans up over the robot now and then (and at the end of an
   assembly show, see assembly.js), and the floor is marked
   with hazard stripes, a light ring and delivery lanes. The window
   with the mountains stays: afternoon sun comes through it (real
   shadows, light shafts, dust in the beam), warm against the cool
   bay lights. The engineer's corner with the workbench and soldering
   station is along the right wall.
   The dressing is in bay-props.js (hi-tech) and shop-props.js
   (workshop), the gantry and arms in helper-arms.js, the glowing
   materials in gfx/holo.js.
   Everything that stands still is baked into one mesh per material.
   The bay is captured into an environment map once, so the robot's
   paint and metal reflect the real bay (the halo, light bars, window).

   Units: 1 = 10 cm. The pad's top is y = 0; the floor is y = -9.
   --------------------------------------------------------------- */
import {
  Scene, Group, Mesh, PlaneGeometry, DirectionalLight, SpotLight, HemisphereLight, RectAreaLight, RectAreaLightNode, Vector3,
  MeshStandardNodeMaterial, MeshBasicNodeMaterial, Color,
} from 'three/webgpu';
import {
  positionWorld, normalWorld, uv, vec2, vec3, float, abs, max, mix, step, smoothstep, fract, floor, length, atan, dot, hash, color, uniform,
  mx_fractal_noise_float, mx_noise_float,
} from 'three/tsl';
import { RectAreaLightTexturesLib } from 'three/addons/lights/RectAreaLightTexturesLib.js';
import { roundBox, cylinder, tube, at } from '../gfx/shapes.js';
import { metal } from '../gfx/paint.js';
import { deck, scanRing, hazard, cyan, clock, advance, CYAN, AMBER } from '../gfx/holo.js';
import { ink, toLine } from '../gfx/lines.js';
import { bake } from '../gfx/merge.js';
import { captureRoom } from '../gfx/line.js';
import { drawBlueprints } from '../gfx/blueprint.js';
import { createDust } from '../gfx/dust.js';
import { createSmoke } from '../gfx/smoke.js';
import { buildRobot, disposeRobot } from '../parts/build.js';
import { createRobotLights } from '../gfx/eyeglow.js';
import { createCharacter } from '../gfx/character.js';
import { characterOf } from '../parts/personality.js';
import { allow } from '../learn/allow.js';
import { hasBattery } from '../sim/power.js';
import { reachBelow } from '../sim/robot.js';
import '../parts/index.js';
import { shopProps, noShadow } from './shop-props.js';
import { bayProps, pedestal, PAD, KEY_LAMP, HALO_Y } from './bay-props.js';
import { helperArms } from './helper-arms.js';
import { createAssembly } from './assembly.js';

const ROOM = { x0: -23, x1: 23, z0: -16, z1: 28, y0: -9, y1: 24 };
// the delivery crate lands on the pad's outer ring, right of the robot: in the picture in landscape and portrait, beside the robot rather than in front of it
const CRATE_PLACE = new Vector3(4.5, 0, 0.9);
const WIN = { x: ROOM.x0, y0: 1, y1: 16, z0: -10, z1: 0 };            // the window opening in the left wall
const SUN_DIR = new Vector3(40, -15, 12).normalize();                // low afternoon sun: through the window onto the robot
const FACE = -0.5;                                                   // the turntable's turn that shows the robot's front to the camera
const LANE = { from: [15.2, -10.2], to: [8.4, -4.8], half: 0.85 };    // a delivery lane from the right rack to the pad (mirrored for the left)

/**
 * The bay floor: dark polished resin in big square plates (it reflects the pad and the screens), with a hazard-striped
 * ring round the pedestal, a thin light ring inside it, a dashed ring turning slowly outside it, yellow walkway lines,
 * and two delivery lanes from the parts racks to the pad where amber arrows run towards the robot.
 */
function bayFloor() {
  const p = positionWorld.xz, r = length(p), turn = atan(p.y, p.x).div(Math.PI * 2).add(0.5);
  const mottle = mx_fractal_noise_float(vec3(p.mul(0.07), 0), 4).mul(0.5).add(0.5);
  const seams = max(ink(toLine(p.x, 6), 0.035), ink(toLine(p.y, 6), 0.035));
  const stripes = smoothstep(8.5, 8.56, r).mul(smoothstep(9.36, 9.3, r));
  const yellowRing = stripes.mul(step(0.5, fract(turn.mul(60).add(r.mul(0.4)))));
  const walk = max(ink(abs(p.x).sub(13.5), 0.12).mul(step(p.y, 21)).mul(step(-12, p.y)), ink(p.y.add(12), 0.12).mul(step(abs(p.x), 13.5)));
  // the lane, in its own frame: a = distance along it from the rack, b = distance across it (both lanes at once by mirroring x)
  const [fx, fz] = LANE.from, [tx, tz] = LANE.to, len = Math.hypot(tx - fx, tz - fz), dx = (tx - fx) / len, dz = (tz - fz) / len;
  const q = vec2(abs(p.x), p.y).sub(vec2(fx, fz)), a = dot(q, vec2(dx, dz)), b = dot(q, vec2(-dz, dx));
  const inLane = step(abs(b), LANE.half).mul(step(0, a)).mul(step(a, len));
  const edges = ink(abs(b).sub(LANE.half), 0.07).mul(step(0, a)).mul(step(a, len));
  const arrows = step(fract(a.sub(abs(b).mul(0.9)).div(1.5).sub(clock.mul(0.45))), 0.3).mul(inLane).mul(step(abs(b), LANE.half - 0.2));
  const paint = max(max(yellowRing, walk), edges);
  const m = new MeshStandardNodeMaterial();
  const resin = mix(color(0x1a1f26), color(0x2a313b), mottle).mul(float(1).sub(seams.mul(0.55)));
  m.colorNode = mix(mix(resin, color(0x101216), stripes.sub(yellowRing)), color(0xe8a81e), paint);
  m.metalnessNode = mix(float(0.45), float(0.05), max(paint, stripes));
  m.roughnessNode = mx_fractal_noise_float(vec3(p.mul(0.2), 3), 3).mul(0.12).add(0.2).add(seams.mul(0.3)).add(max(paint, stripes).mul(0.25));
  const lightRing = ink(r.sub(8.3), 0.045);
  const dashes = ink(r.sub(11.4), 0.06).mul(step(fract(turn.mul(48).sub(clock.mul(0.05))), 0.55));
  m.emissiveNode = color(CYAN).mul(lightRing.mul(2.4).add(dashes.mul(0.9))).add(color(AMBER).mul(arrows.mul(1.1)));
  return m;
}

/**
 * Wall plating: steel panels 6 × 4 units with dark seams, each panel a slightly different shade, a faint brushed
 * roughness. Works on walls facing x or z and on the ceiling. hex = the base colour.
 */
function plating(hex) {
  const n = abs(normalWorld), across = mix(mix(positionWorld.zy, positionWorld.xy, n.z), positionWorld.xz, n.y);
  const seam = max(ink(toLine(across.x, 6), 0.04), ink(toLine(across.y, 4), 0.04));
  const shade = hash(floor(across.x.div(6)).add(floor(across.y.div(4)).mul(17))).mul(0.14).add(0.9);
  const m = new MeshStandardNodeMaterial({ metalness: 0.5 });
  m.colorNode = color(hex).mul(shade).mul(float(1).sub(seam.mul(0.6)));
  m.roughnessNode = mx_noise_float(positionWorld.mul(vec3(0.3, 3, 0.3))).mul(0.08).add(0.48).add(seam.mul(0.3));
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

/** A box that casts shadows (walls keep the sun out except through the window), with simple 1-step rounding. */
function slab(w, h, d, material, x, y, z) {
  return at(roundBox(w, h, d, material, 0.02, 1), x, y, z);
}

/**
 * The bay's shell: the floor, the plated walls and ceiling, the window opening with its frame and the view outside,
 * and the trim along the walls – hazard-striped kick plates, a cyan light line and steel ribs.
 */
function room() {
  const g = new Group();
  const { x0, x1, z0, z1, y0, y1 } = ROOM, T = 0.6, W = x1 - x0, D = z1 - z0, H = y1 - y0;
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, cy = (y0 + y1) / 2;
  const floorMesh = new Mesh(new PlaneGeometry(W, D), bayFloor());
  floorMesh.rotation.x = -Math.PI / 2; floorMesh.position.set(cx, y0, cz); floorMesh.receiveShadow = true;
  g.add(floorMesh);
  const wall = plating(0x3a424d), ceiling = plating(0x1c2128);
  g.add(slab(W, T, D, ceiling, cx, y1 + T / 2, cz));                                   // ceiling
  g.add(slab(W, H, T, wall, cx, cy, z0 - T / 2), slab(W, H, T, wall, cx, cy, z1 + T / 2));   // back and front walls
  g.add(slab(T, H, D, wall, x1 + T / 2, cy, cz));                                      // right wall
  // left wall in four pieces around the window opening
  const lx = x0 - T / 2;
  g.add(slab(T, WIN.y0 - y0, D, wall, lx, (y0 + WIN.y0) / 2, cz), slab(T, y1 - WIN.y1, D, wall, lx, (WIN.y1 + y1) / 2, cz));
  g.add(slab(T, WIN.y1 - WIN.y0, WIN.z0 - z0, wall, lx, (WIN.y0 + WIN.y1) / 2, (z0 + WIN.z0) / 2));
  g.add(slab(T, WIN.y1 - WIN.y0, z1 - WIN.z1, wall, lx, (WIN.y0 + WIN.y1) / 2, (WIN.z1 + z1) / 2));
  // window frame: heavy dark steel with a cross of mullions and a deep sill
  const frame = metal('gunmetal'), wy = (WIN.y0 + WIN.y1) / 2, wz = (WIN.z0 + WIN.z1) / 2, wd = WIN.z1 - WIN.z0;
  g.add(slab(1.2, 0.5, wd + 1.2, frame, x0 + 0.2, WIN.y0, wz), slab(0.8, 0.5, wd + 1.2, frame, x0, WIN.y1, wz));
  for (const z of [WIN.z0, WIN.z1]) g.add(slab(0.8, WIN.y1 - WIN.y0, 0.5, frame, x0, wy, z));
  g.add(slab(0.35, WIN.y1 - WIN.y0, 0.25, frame, x0 - 0.25, wy, wz), slab(0.35, 0.22, wd, frame, x0 - 0.25, wy + 1.5, wz));
  const view = new Mesh(new PlaneGeometry(120, 60), outside());
  view.rotation.y = Math.PI / 2; view.position.set(x0 - 40, 4, wz);
  g.add(view);
  // trim: kick plates, the light line and ribs, on the back and both side walls
  const kick = hazard(), line = cyan(), rib = metal('gunmetal');
  g.add(slab(W, 1.2, 0.3, kick, cx, y0 + 0.6, z0 + 0.15), slab(0.3, 1.2, D, kick, x0 + 0.15, y0 + 0.6, cz), slab(0.3, 1.2, D, kick, x1 - 0.15, y0 + 0.6, cz));
  g.add(noShadow(slab(W, 0.14, 0.14, line, cx, -5.6, z0 + 0.1)), noShadow(slab(0.14, 0.14, D, line, x0 + 0.1, -5.6, cz)), noShadow(slab(0.14, 0.14, D, line, x1 - 0.1, -5.6, cz)));
  for (const x of [-13.5, -8.5, 8.5, 13.5]) g.add(slab(0.9, H, 0.5, rib, x, cy, z0 + 0.25));
  for (const z of [-10, 12, 20]) g.add(slab(0.5, H, 0.9, rib, x0 + 0.25, cy, z), slab(0.5, H, 0.9, rib, x1 - 0.25, cy, z));
  return g;
}

/**
 * Build the shop (in turn, see gfx/line.js). Needs the started renderer (to capture the bay into the environment map).
 * Returns the scene, the sun (for the light shafts), the camera's view, `hidden` (things hidden now that show later),
 * showRobot(data), assemble(built, opts) (the assembly show, see assembly.js), assembling (true while it plays),
 * turn(on) (the turntable), where the delivery crate stands, update(t, dt, reduced) for the small animations and
 * relight(renderer) (draws again what only the graphics chip keeps: after the graphics were lost). onStep(k) tells how far the capture of the bay has come (0–1: the slow part, the first time on an iPad).
 */
export async function createShop(renderer, onStep = undefined) {
  RectAreaLightNode.setLTC(RectAreaLightTexturesLib.init());       // lookup tables the area lights need
  const scene = new Scene();
  scene.background = new Color(0x0b0e12);
  const calm = uniform(0);                                        // 0 = lively, 1 = reduced motion (eased, not switched)
  const { props, ironTip } = shopProps(ROOM, calm);
  const bay = bayProps(ROOM);
  const helpers = helperArms(ROOM.y0);
  // everything that never moves, baked into one mesh per material (a few dozen draw calls instead of hundreds)
  const still = new Group();
  still.add(room(), pedestal(ROOM.y0), bay.props, props, helpers.gantry);
  scene.add(bake(still));

  // light: the robot is lit like on a stage – a key spotlight from the front right (its lamp hangs from the ceiling,
  // see bay-props.js), the low afternoon sun through the window behind it on the left as a warm rim (the only shadow
  // caster), a soft sky fill, and the halo over the pad as two area lights (soft light from above, long highlights)
  const sun = new DirectionalLight(0xfff0dc, 7);
  sun.position.copy(SUN_DIR).multiplyScalar(-45);
  sun.target.position.set(0, 0, 0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 3;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  sun.shadow.autoUpdate = false;                  // drawn again only when main.js says so (src/core/pace.js)
  Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 1, far: 130 });   // covers the whole bay
  scene.add(sun, sun.target);
  const key = new SpotLight(0xfff2e2, 2400, 0, 0.36, 0.65, 2);
  key.position.copy(KEY_LAMP);
  key.target.position.set(0, 3, 0);
  scene.add(key, key.target, new HemisphereLight(0x9fc0ff, 0x2a2622, 0.7));
  for (const z of [2.6, -2.6]) {
    const light = new RectAreaLight(0xe6f6ff, 6, 9, 1.2);
    light.position.set(0, HALO_Y - 0.4, z);
    light.lookAt(0, ROOM.y0, z);
    scene.add(light);
  }

  // capture the bay (without the robot, the scan ring and the dust) so shiny things reflect the real halo and window
  const bayAlone = { far: 130, position: new Vector3(0, 4, 0), room: [...scene.children] };
  /**
   * Draw what only the graphics chip keeps for the shop – the blueprints' drawings and the bay's reflections (its
   * environment map) – with `renderer`: when the shop is built, and again after the graphics were lost (main.js). In
   * turn (gfx/line.js). onStep(k) tells how far the capture has come (0–1).
   */
  async function relight(renderer, onStep = undefined) {
    await drawBlueprints(renderer);
    scene.environment?.dispose();
    scene.environment = await captureRoom(renderer, scene, bayAlone, onStep);
  }
  await relight(renderer, onStep);
  scene.environmentIntensity = 1;

  const turntable = new Group();
  turntable.rotation.y = FACE;
  turntable.add(at(cylinder(PAD.turntable, 0.3, deck(), 96), 0, 0.15, 0));
  let tips = [];                                     // the robot's antenna tips (Ofurheili has two)
  let lights = null;                                 // its own lights (src/gfx/eyeglow.js)
  /** @type {ReturnType<typeof createCharacter> | null} */
  let character = null;                              // its personality as a picture: its face and small moves (src/gfx/character.js)

  /**
   * Put a robot (saved robot data) on the turntable, replacing the one there (an assembly show still playing is
   * ended first); problems go to the error log. A robot that reaches below its base (an arm pointing down past the
   * wheels) is lifted by that much, so it stands on the turntable instead of sinking into it. A robot with no battery
   * at all shows it with its lights almost dark (D-104). Its personality shows in its face and, while nobody touches
   * anything, in small moves (src/gfx/character.js).
   * Returns what buildRobot() made: { robot (the cleaned data), group, parts, bodies }.
   */
  function showRobot(data) {
    stage.finish();
    for (const old of turntable.children.slice(1)) disposeRobot(old);
    lights?.dispose();
    const built = buildRobot(data, RA.report);
    lights = createRobotLights(built);
    if (!hasBattery(built.robot)) lights.out();
    built.group.position.y = 0.3 + reachBelow(built);  // the turntable's top
    turntable.add(built.group);
    character = createCharacter(built, characterOf(built.robot));
    tips = [];
    built.group.traverse(o => { if (o.name === 'antennaTip') tips.push(o); });
    return built;
  }
  // the scan ring sweeps by itself every seven seconds of bay time – and once when an assembly show asks for it
  const sweep = uniform(0);
  const scan = tube(4.4, 4.4, 10, scanRing(calm.oneMinus(), 0.3, 9.6, sweep), 96);
  scan.position.y = 5.3;
  const stage = createAssembly({ helpers, slots: bay.slots });
  scene.add(turntable, helpers.arms, scan, stage.group);

  scene.add(createDust({
    box: { min: new Vector3(ROOM.x0 + 1, -8, -10), max: new Vector3(6, 12, 8) }, count: 1400,
    win: WIN, sunDir: SUN_DIR,
  }), createSmoke({ at: ironTip, calm }));

  let turning = true;                                // false while he builds or wires: the turntable stops, turned to face him
  let stirring = true;                               // the turntable turned or the arms swayed in the last update
  return /** @satisfies {Sealed} */ ({
    scene, sun, showRobot, assemble: stage.assemble, relight,
    hidden: stage.hidden,                              // hidden things that show later (made ready ahead: main.js)
    /** True while something that casts a shadow moves by itself (the turntable, the arms' slow sway): see core/pace.js. */
    stirs: () => stirring,
    /** True while an assembly show plays (the picture is then drawn at full speed). */
    get assembling() { return stage.busy; },
    /** The robot on the pad's character (src/gfx/character.js: set(key) when he picks one, play(move) for its bow). */
    get character() { return character; },
    /** Let the turntable turn slowly (true), or stop it with the robot's front towards the camera (false: while he builds or
     *  wires – the parts and ports stay where his finger expects them). */
    turn(on) { turning = on; },
    cratePlace: CRATE_PLACE,                           // where the delivery crate stands (src/scenes/crate.js)
    // the camera: aims at the robot, starts a little to the right, stays in the bay, swings at most ~95° to either
    // side; `close` is the close look from the left that the title and the opening show start from
    view: {
      target: new Vector3(0, 4.2, 0), eye: new Vector3(6.5, 9, 22), close: new Vector3(-5, 6.4, 15), arc: 1.65, far: 28,
      // the camera keeps clear of the engineer's corner on the right: its shelf stands out to x 20.7, and a camera
      // inside it saw the shelf edge-on as a thin bright line across the picture
      bounds: { min: new Vector3(ROOM.x0, ROOM.y0, ROOM.z0), max: new Vector3(ROOM.x1 - 4, ROOM.y1, ROOM.z1) },
      phone: { far: 30 },                              // on a phone he may back away a little further (B-049; higher up, the lamp and the ceiling)
    },
    /**
     * Small life: bay time runs on (screens, pad, holograms; slower when calm), the turntable turns slowly (or holds
     * still facing the camera while he builds), the robot shows its character – its face, its eyes blinking now and
     * then, and its small idle moves while the turntable turns, no assembly show plays and no lesson needs his eyes
     * elsewhere – the helper arms breathe (or work, while an assembly show plays), the scan ring sweeps, the soldering
     * smoke curls – all calmer when reduced motion is on.
     * t = seconds; eye = the camera's place (the shy robot turns away from it).
     * @param {number} t
     * @param {number} dt
     * @param {boolean} reduced
     * @param {Vector3} eye
     */
    update(t, dt, reduced, eye) {
      calm.value += ((reduced ? 1 : 0) - calm.value) * Math.min(1, dt * 2);
      advance(dt * (1 - calm.value * 0.8));
      helpers.update(t, reduced);
      stage.update(dt);
      sweep.value = stage.scan ?? (clock.value / 7) % 1;
      const was = turntable.rotation.y;
      if (!turning) {                                   // glide round to the nearest turn where it faces the camera
        const face = FACE + Math.round((turntable.rotation.y - FACE) / (Math.PI * 2)) * Math.PI * 2;
        turntable.rotation.y += (face - turntable.rotation.y) * Math.min(1, dt * 3);
      } else if (!reduced) turntable.rotation.y += dt * 0.12;
      stirring = !reduced || Math.abs(turntable.rotation.y - was) > 1e-6;   // the arms sway unless motion is reduced
      character?.update(dt, turning && !stage.busy && !allow.held, reduced, eye);
      for (const tip of tips) tip.scale.setScalar(1 + Math.sin(t * 2.4) * 0.08);
    },
  });
}
