// @ts-check
/* ---------------------------------------------------------------
   Puffs: little sprites that are let go one by one from a moving
   point and then live their own life in the room – the air out of a
   booster's nozzle, the soap bubbles out of a bubble blower. (A burst,
   src/gfx/burst.js, flies out of one fixed point; these are left
   behind in the room as the robot drives on.)
   Each puff is two rows of numbers for the GPU: where and when it was
   born, and how it set off (with its own random number). From those
   and one clock the GPU works out where it is, how big, and what it
   looks like – so a puff costs the CPU one small write when it is
   born and nothing afterwards, and all puffs of a kind are one draw.
   The puffs are kept in a ring: the newest takes the place of the
   oldest. Purely a picture: nothing here touches the physics.
   --------------------------------------------------------------- */
import { Sprite, SpriteNodeMaterial, InstancedBufferAttribute } from 'three/webgpu';
import { instancedDynamicBufferAttribute, uniform, float, vec2, vec3, uv, sin, cos, atan, mix, smoothstep, color } from 'three/tsl';
import { rainbow } from './paint.js';
import { lively } from './motion.js';

/**
 * Make a kind of puff. count = how many can be in the air at once; life = the longest a puff lives (seconds);
 * look(material, puff) gives the material its place, size and looks from a puff's numbers: puff.from (where it was
 * born), puff.push (how it set off: a speed, units/s), puff.seed (its own random number, 0–1) and puff.age (seconds
 * since it was born). A puff must be see-through at the end of its life: the ones not in the air are very old.
 * Returns { sprite, emit(at, push, seed), update(dt), clear() }: add sprite to the scene, call update every frame.
 * @param {number} count
 * @param {number} life
 * @param {(material: SpriteNodeMaterial, puff: Record<string, any>) => void} look
 */
function createPuffs(count, life, look) {
  const born = new InstancedBufferAttribute(new Float32Array(count * 4), 4);     // x, y, z and the time it was born
  const went = new InstancedBufferAttribute(new Float32Array(count * 4), 4);     // its push (x, y, z) and its seed
  const now = uniform(0);                                                        // the puffs' own clock (seconds)
  /** A row of four numbers per puff, as the GPU reads it. @returns {any} */
  const row = attribute => instancedDynamicBufferAttribute(attribute, 'vec4');
  const b = row(born), w = row(went);
  const material = new SpriteNodeMaterial({ transparent: true, depthWrite: false });
  look(material, { from: b.xyz, push: w.xyz, seed: w.w, age: now.sub(b.w) });
  const sprite = new Sprite(material);
  sprite.count = count;
  sprite.frustumCulled = false;
  let next = 0, last = -Infinity;                        // the place in the ring the next puff takes; when the last was born

  /** Take every puff out of the air. */
  function clear() {
    for (let i = 0; i < count; i++) born.array[i * 4 + 3] = -1e4;
    born.needsUpdate = true;
    last = -Infinity;
    sprite.visible = false;
  }
  clear();

  return {
    sprite,
    clear,
    /**
     * Let a puff go: at = where (a Vector3 in the scene), push = how it sets off (a Vector3, units/s), seed = its own
     * random number from 0 to 1 (from the caller's picture-only RNG).
     */
    emit(at, push, seed) {
      born.array.set([at.x, at.y, at.z, now.value], next * 4);
      went.array.set([push.x, push.y, push.z, seed], next * 4);
      born.needsUpdate = went.needsUpdate = true;
      next = (next + 1) % count;
      last = now.value;
      sprite.visible = true;
    },
    /** Move the puffs' clock on by dt seconds; when the last one is gone they are hidden (and cost nothing). */
    update(dt) {
      now.value += dt;
      if (sprite.visible && now.value - last > life) sprite.visible = false;
    },
  };
}

/** A soft round dot on a sprite: 1 in the middle, 0 at the edge. */
const softDot = () => float(1).sub(uv().sub(0.5).length().mul(2)).clamp();

/**
 * Puffs of air out of a nozzle: white (bright and a little blue at the nozzle), see-through; they rush out, slow down
 * at once, swell and are gone in half a second.
 */
export const createAir = () => createPuffs(96, 0.75, (m, { from, push, seed, age }) => {
  const f = age.div(seed.mul(0.3).add(0.4)).clamp();                           // 0 = born … 1 = gone (0.4–0.7 s)
  m.positionNode = from.add(push.mul(age.div(age.mul(4).add(1))));
  m.scaleNode = mix(0.6, 2.8, f).mul(seed.mul(0.5).add(0.75));
  m.colorNode = mix(color(0xffffff), color(0x8fd8ff), seed.mul(f.oneMinus())).mul(f.oneMinus().mul(1.2).add(1));   // bright and cool at the nozzle
  m.opacityNode = softDot().mul(smoothstep(0, 0.06, f)).mul(f.oneMinus()).mul(0.95);
});

/**
 * Soap bubbles: each is blown out, then drifts up slowly and sways, wobbling; after three or four seconds it swells
 * a little and pops. A bubble is a thin ring in rainbow colours that wander round it, almost clear inside, with a
 * bright glint of the lamps up on one side and a small one down on the other. With calm motion a bubble still rises
 * and pops, but doesn't sway, wobble or change its colours.
 */
export const createBubbles = () => createPuffs(80, 4.4, (m, { from, push, seed, age }) => {
  const f = age.div(seed.mul(1.6).add(2.6)).clamp();                           // 0 = born … 1 = popped (2.6–4.2 s)
  const wave = age.mul(lively);                                                // the clock of its sway, wobble and colours
  const sway = vec3(sin(wave.mul(1.7).add(seed.mul(40))), 0, cos(wave.mul(1.3).add(seed.mul(23)))).mul(wave.min(1.5)).mul(0.3);
  m.positionNode = from.add(push.mul(age.div(age.mul(1.6).add(1)))).add(vec3(0, age.mul(0.8), 0)).add(sway);
  const pop = smoothstep(0.96, 1, f);
  m.scaleNode = seed.mul(seed).mul(0.75).add(0.35).mul(smoothstep(0, 0.1, f)).mul(pop.mul(0.6).add(1))
    .mul(sin(wave.mul(8).add(seed.mul(60))).mul(0.05).add(1));
  const p = uv().sub(0.5).mul(2), d = p.length();
  const round = float(1).sub(smoothstep(0.93, 1, d)), rim = smoothstep(0.68, 0.92, d).mul(round);
  const film = mix(rainbow(atan(p.y, p.x).div(Math.PI * 2).add(d.mul(0.7)).add(seed.mul(5)).add(wave.mul(0.12))), vec3(1), 0.3);
  const glint = float(1).sub(smoothstep(0.02, 0.24, p.sub(vec2(-0.4, 0.42)).length()));
  const glint2 = float(1).sub(smoothstep(0.02, 0.13, p.sub(vec2(0.4, -0.44)).length())).mul(0.6);
  m.colorNode = film.mul(rim.mul(1.2).add(0.5)).add(glint.add(glint2).mul(2.5));
  m.opacityNode = round.mul(rim.mul(0.75).add(0.08)).add(glint).add(glint2).clamp().mul(pop.oneMinus());
});

/**
 * Grass clippings out of a mower's chute: little green flakes thrown out sideways and up, falling back to the floor
 * (where they lie a moment) and fading after about a second. Each its own shade of fresh-cut green.
 */
export const createClippings = () => createPuffs(120, 1.4, (m, { from, push, seed, age }) => {
  const f = age.div(seed.mul(0.5).add(0.9)).clamp();                             // 0 = cut … 1 = gone (0.9–1.4 s)
  const flight = from.add(push.mul(age)).sub(vec3(0, age.mul(age).mul(30), 0));    // thrown out, then falls
  m.positionNode = vec3(flight.x, flight.y.max(0.04), flight.z);
  m.scaleNode = seed.mul(0.1).add(0.12);
  m.colorNode = mix(color(0x4fc435), color(0xc8e05a), seed);
  m.opacityNode = softDot().mul(smoothstep(0.7, 1, f).oneMinus()).mul(1.5).clamp();
});
