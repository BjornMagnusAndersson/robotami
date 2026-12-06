/* The contact sheet page for `npm run parts` (tools/parts.mjs bundles it into tools/out/parts/; it never ships).
   Draws every part of the catalogue (or one family) and the starter robot in rows: front, side and 3/4 views in
   each part's own paint, then the same three in ruby + dark steel with an amber racing stripe. Lit like the game:
   the shop's environment map (its window, lamp and tube lights in every reflection), a key light with shadows,
   and bloom on the glowing bits. Address: ?only=<family> (or one part's id), ?only=robot (the starter robot alone, bigger), ?only=stripes (the starter robot in
   every stripe pattern, in two colour combinations), ?only=builds (the example robots of tools/builds.mjs) or ?only=cables (robots
   with their cables, from the front, the side and the back: the starter, the example builds and a few weird fuzz robots that
   tools/parts.mjs writes into robots.json), ?only=spacers (parts that would sink into their parent, on the spacers they
   get: src/parts/seat.js); &px=<pixels per cell> draws bigger cells. */
import { Scene, Group, OrthographicCamera, DirectionalLight, HemisphereLight, Box3, Vector3, Color, MeshStandardNodeMaterial, RenderPipeline } from 'three/webgpu';
import { pass, mrt, output, emissive, vec4 } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { startRenderer } from '../src/gfx/renderer.js';
import { cylinder } from '../src/gfx/shapes.js';
import { createShop } from '../src/scenes/shop.js';
import { PARTS } from '../src/parts/index.js';
import { buildRobot } from '../src/parts/build.js';
import { lookOf } from '../src/gfx/paint.js';
import { starterRobot } from '../src/parts/starter.js';
import { BUILDS } from './builds.mjs';
import { createWires } from '../src/gfx/cable.js';
import { T } from '../src/text/is.js';

globalThis.RA = { report: (...a) => console.error(...a) };          // the renderer logs a lost device here

const ASK = new URLSearchParams(location.search);
const ONLY = ASK.get('only');
const TILT = 0.36;                                                    // how far the camera looks down (radians)
const VIEWS = ONLY === 'cables' ? [0.7, -Math.PI / 2, Math.PI, 2.3]   // 3/4 front, left side, back, 3/4 back (the robot's turn)
  : [0, -Math.PI / 2, -0.7];                                          // front, left side, 3/4 (the part's turn)
const STRIPED = { main: 'ruby', metal: 'gunmetal', stripe: { pattern: 'racing', color: 'amber' } };
const CELL = 10;                                                      // world units per cell
const PX = Number(ASK.get('px')) || (ONLY === 'robot' ? 520 : 250);   // pixels per cell (?px= to look closer)
// the stripe sheet: every pattern that is drawn, in these two combinations
const PATTERNS = ['racing', 'twin', 'pin', 'bands', 'chevron'];
const COMBOS = [{ main: 'sapphire', metal: 'brass', color: 'pearl' }, { main: 'onyx', metal: 'copper', color: 'rose-quartz' }];

// the spacer sheet: robots with parts that would sink into their parent, so they sit on spacers
const SPACED = {
  "a wheel and a claw on the 3-wheeler's sides": [{ n: 1, part: 'chassis-car3' }, { n: 2, part: 'brain', on: [1, 'top'], turn: 0 },
    { n: 3, part: 'mover-wheel', on: [1, 'left'], turn: 0 }, { n: 4, part: 'claw', on: [1, 'right'], turn: 0 }],
  "a battery and a spinner on the 4-wheeler's corners": [{ n: 1, part: 'chassis-car4' }, { n: 2, part: 'brain', on: [1, 'top'], turn: 0 },
    { n: 3, part: 'power-aa', on: [1, 'top-front-left'], turn: 0 }, { n: 4, part: 'spinner', on: [1, 'top-back-right'], turn: 0 }],
  "a box on the brain's top": [{ n: 1, part: 'chassis-plate' }, { n: 2, part: 'brain', on: [1, 'top'], turn: 0 }, { n: 3, part: 'chassis-box', on: [2, 'top'], turn: 0 }],
  'a plate on the 3-wheeler, the brain on it': [{ n: 1, part: 'chassis-car3' }, { n: 2, part: 'chassis-plate', on: [1, 'top'], turn: 0 }, { n: 3, part: 'brain', on: [2, 'top'], turn: 0 }],
};

/** The starter robot with every part painted the same (or in its own paints when paint is null). */
const paintedRobot = paint => ({ ...starterRobot(), parts: starterRobot().parts.map(p => ({ ...p, paint: paint ?? p.paint })) });

/** A built robot's group with its cables drawn on it. */
function wired(data) {
  const built = buildRobot(data, console.error);
  createWires(built);
  return built.group;
}

/** The rows of the sheet: { label, make(paint) → Object3D, paints: the paints shown side by side }. */
async function rows() {
  if (ONLY === 'cables') return (await (await fetch('robots.json')).json()).map(({ label, data }) => ({ label, make: () => wired(data), paints: [null] }));
  const robot = paints => ({ label: 'starterRobot()', make: paint => buildRobot(paintedRobot(paint), console.error).group, paints });
  if (ONLY === 'robot') return [robot([null]), robot([STRIPED])];
  if (ONLY === 'builds') {
    return Object.entries(BUILDS).map(([label, make]) => ({ label, make: () => buildRobot(make(), console.error).group, paints: [null] }));
  }
  if (ONLY === 'spacers') {
    return Object.entries(SPACED).map(([label, parts]) => ({ label, make: () => buildRobot({ id: label, parts, wires: [] }, console.error).group, paints: [null] }));
  }
  if (ONLY === 'stripes') {
    return PATTERNS.map(pattern => ({
      ...robot(COMBOS.map(({ main, metal, color }) => ({ main, metal, stripe: { pattern, color } }))), label: pattern,
    }));
  }
  const parts = PARTS.all().filter(p => !ONLY || p.family === ONLY || p.id === ONLY).map(def => ({
    label: `${T.parts[def.id]} · ${def.id} · ${def.size.join(' × ')}`,
    make: paint => def.build(lookOf({ ...def.paint, ...paint })),
    paints: [null, STRIPED],
  }));
  return ONLY ? parts : [...parts, robot([null, STRIPED])];
}

const down = new Vector3(0, -Math.sin(TILT), -Math.cos(TILT));       // the way the camera looks
const up = new Vector3(0, Math.cos(TILT), -Math.sin(TILT));           // the camera's up, across the sheet
const across = new Vector3(1, 0, 0);

/** One cell: the object scaled to fit, turned to its view, standing on a dark round plate. */
function cell(obj, scale, box, turn, plate) {
  const pivot = new Group(), inner = new Group();
  const c = box.getCenter(new Vector3());
  inner.add(obj);
  obj.position.set(-c.x, -box.min.y, -c.z);
  inner.scale.setScalar(scale);
  pivot.add(inner, plate.clone());
  pivot.rotation.y = turn;
  return pivot;
}

/** Build the sheet, draw it, and mark the page done (tools/parts.mjs waits for that, then takes the picture). */
async function main() {
  const list = await rows(), cols = VIEWS.length * list[0].paints.length, W = cols * PX, H = list.length * PX;
  const { renderer } = await startRenderer(document.getElementById('stage').appendChild(document.createElement('canvas')), () => {});
  renderer.setSize(W, H);
  const scene = new Scene();
  scene.background = new Color(0x0a121b);
  scene.environment = (await createShop(renderer)).scene.environment;
  scene.environmentIntensity = 1.2;

  const plate = cylinder(CELL * 0.4, 0.15, new MeshStandardNodeMaterial({ color: 0x1c2733, roughness: 0.55, metalness: 0.3 }), 64);
  plate.position.y = -0.075;
  plate.castShadow = false;
  list.forEach((row, r) => {
    const sample = row.make(row.paints[0]), box = new Box3().setFromObject(sample, true), size = box.getSize(new Vector3());
    const scale = (CELL * 0.78) / Math.max(Math.hypot(size.x, size.z), size.y * 1.15);
    const lift = (size.y * scale * Math.cos(TILT) - CELL * 0.4 * Math.sin(TILT)) / 2;   // centre object and plate in the cell
    row.paints.forEach((paint, p) => VIEWS.forEach((turn, v) => {
      const c = cell(p || v ? row.make(paint) : sample, scale, box, turn, plate);
      c.position.copy(across).multiplyScalar((p * VIEWS.length + v + 0.5) * CELL).addScaledVector(up, -(r + 0.5) * CELL - lift);
      scene.add(c);
    }));
    const label = document.createElement('div');
    label.textContent = row.label;
    label.style.top = `${r * PX + 6}px`;
    document.body.append(label);
  });

  const middle = across.clone().multiplyScalar((cols * CELL) / 2).addScaledVector(up, (-list.length * CELL) / 2);
  const camera = new OrthographicCamera((-cols * CELL) / 2, (cols * CELL) / 2, (list.length * CELL) / 2, (-list.length * CELL) / 2, 1, 400);
  camera.position.copy(middle).addScaledVector(down, -200);
  camera.up.copy(up);
  camera.lookAt(middle);

  const key = new DirectionalLight(0xfff2e2, 3.4);
  key.position.copy(middle).add(new Vector3(-60, 90, 80));
  key.target.position.copy(middle);
  key.castShadow = true;
  key.shadow.mapSize.set(4096, 4096);
  const span = Math.max(cols, list.length) * CELL;
  Object.assign(key.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 1, far: 400 });
  key.shadow.bias = -0.0005;
  const rim = new DirectionalLight(0xbfe0ff, 1.4);
  rim.position.copy(middle).add(new Vector3(40, 50, -90));
  rim.target.position.copy(middle);
  scene.add(key, key.target, rim, rim.target, new HemisphereLight(0xa8c8ff, 0x2a2420, 0.5));

  const pipeline = new RenderPipeline(renderer);
  const beauty = pass(scene, camera, { samples: 4 });
  beauty.setMRT(mrt({ output, emissive: vec4(emissive, output.a) }));
  pipeline.outputNode = beauty.getTextureNode('output').add(bloom(beauty.getTextureNode('emissive'), 0.7, 0.4));
  await renderer.compileAsync(scene, camera);
  for (let i = 0; i < 3; i++) { pipeline.render(); await new Promise(requestAnimationFrame); }
  document.body.dataset.done = '1';
}

main().catch(e => { console.error(e); document.body.dataset.done = 'failed'; });
