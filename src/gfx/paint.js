/* ---------------------------------------------------------------
   Paint: the gem colours and metals (keys are saved in robots – never
   rename one; see PARTS.md "Paint" in the notes) and the shared
   materials made from them. Every part asks for its materials here,
   so each colour exists once on the GPU however many parts use it.
   --------------------------------------------------------------- */
import { MeshPhysicalNodeMaterial, MeshStandardNodeMaterial } from 'three/webgpu';
import { normalView, normalViewGeometry, positionLocal, hash, vec3, float, floor, dot, color, time, mx_noise_float } from 'three/tsl';

/** Gem colours: candy paint over metal. */
export const GEMS = {
  emerald: 0x11a66a, peridot: 0x9ccb2d, amber: 0xffaa00, citrine: 0xf2c200, topaz: 0xf08a24,
  ruby: 0xd3123f, garnet: 0x8e1b2e, 'rose-quartz': 0xf06a9e, amethyst: 0x8a4fd8, sapphire: 0x1f4fd1,
  aquamarine: 0x3fc6e0, turquoise: 0x1fb5a8, onyx: 0x17171c, pearl: 0xf2eee6,
};

/** Metals: [colour, roughness]. Chrome and gold are earned later. */
export const METALS = {
  steel: [0xc8cdd3, 0.32], gunmetal: [0x4a5058, 0.4], titanium: [0x9aa3ae, 0.28], chrome: [0xe8ebee, 0.06],
  brass: [0xc9a13b, 0.3], copper: [0xc46a3a, 0.3], bronze: [0x8c6a3b, 0.4], gold: [0xffc247, 0.22],
};

const cache = new Map();

/** One material per key, made the first time it is asked for. */
function cached(key, make) {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key);
}

/**
 * Metal flake: every tiny cell of the surface gets its own slightly tilted normal, so the
 * paint under the clear coat sparkles as the robot turns. The clear coat itself stays smooth.
 */
const flakeNormal = (size, strength) => {
  const cell = floor(positionLocal.mul(size));
  const n = dot(cell, vec3(1, 57, 113));
  const tilt = vec3(hash(n), hash(n.add(1)), hash(n.add(2))).sub(0.5).mul(strength);
  return normalView.add(tilt).normalize();
};

/** The gem coat: tinted metallic base with sparkling flakes under a glossy clear coat (car paint). */
export const gem = key => cached('gem:' + key, () => {
  const m = new MeshPhysicalNodeMaterial({
    color: GEMS[key] ?? GEMS.emerald, metalness: 0.35, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.03,
  });
  m.normalNode = flakeNormal(160, 0.12);
  m.clearcoatNormalNode = normalViewGeometry;
  return m;
});

/** A metal: steel, brass … with a faint brushed roughness variation so highlights aren't flat. */
export const metal = key => cached('metal:' + key, () => {
  const [color, rough] = METALS[key] ?? METALS.steel;
  const m = new MeshStandardNodeMaterial({ color, metalness: 1, roughness: rough });
  m.roughnessNode = float(rough).add(mx_noise_float(positionLocal.mul(vec3(40, 2, 40))).mul(0.06));
  return m;
});

/** Glowing parts (eyes, lights, the tip of an antenna). Strength > 1 makes them bloom. */
export const glow = (hex, strength = 4) => cached(`glow:${hex}:${strength}`, () =>
  new MeshStandardNodeMaterial({ color: 0x000000, emissive: hex, emissiveIntensity: strength, roughness: 0.4 }));

/** A glow that breathes: brighter and dimmer about every 1.5 seconds (the marker round a chosen part). */
export const pulse = hex => cached('pulse:' + hex, () => {
  const m = new MeshStandardNodeMaterial({ color: 0x000000, roughness: 0.4 });
  m.emissiveNode = color(hex).mul(time.mul(4).sin().mul(1.5).add(4));
  return m;
});

/** Black rubber for tyres. */
export const rubber = () => cached('rubber', () => new MeshStandardNodeMaterial({ color: 0x141416, roughness: 0.85 }));

/** Glossy black glass (visors, screens). */
export const glass = () => cached('glass', () =>
  new MeshPhysicalNodeMaterial({ color: 0x05070a, metalness: 0, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.02 }));
