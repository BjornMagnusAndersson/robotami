// @ts-check
/* ---------------------------------------------------------------
   A thin curl of smoke (from the hot soldering iron): a few dozen soft
   see-through puffs that rise along one wavy path, so together they
   look like a single curling wisp. It all runs on the GPU from time
   and the puff number – no work for the CPU per frame.
   --------------------------------------------------------------- */
import { Sprite, SpriteNodeMaterial } from 'three/webgpu';
import { instanceIndex, hash, time, vec3, float, sin, cos, fract, uv, color, mix, smoothstep } from 'three/tsl';

/**
 * Make the smoke. at: where it starts (Vector3). calm: a 0–1 uniform; when calm (reduced motion)
 * the smoke fades to a faint, gentle wisp. life: seconds a puff lives; rise: how high it gets (units).
 */
export function createSmoke({ at, calm, count = 40, life = 6, rise = 5.5 }) {
  const seed = hash(instanceIndex);                                   // a fixed random number per puff
  const age = fract(time.div(life).add(float(instanceIndex).div(count)));   // 0 = just born … 1 = gone
  const t = time.mul(0.5);

  // the path: straight up at first, then curling more and more as it rises, swaying slowly over time
  const curl = age.mul(age).mul(1.4).add(0.04);
  const pos = vec3(at.x, at.y, at.z).add(vec3(
    sin(age.mul(6).add(t)).mul(curl).add(seed.sub(0.5).mul(0.25).mul(age)),
    age.pow(0.85).mul(rise),
    cos(age.mul(4.5).add(t.mul(0.8))).mul(curl.mul(0.7)),
  ));

  const m = new SpriteNodeMaterial({ transparent: true, depthWrite: false });
  m.positionNode = pos;
  m.scaleNode = mix(0.1, 1.1, age).mul(seed.mul(0.4).add(0.8));
  const soft = float(1).sub(uv().sub(0.5).length().mul(2)).clamp().pow(1.6);         // a soft round puff
  const fade = smoothstep(0, 0.1, age).mul(age.oneMinus().pow(1.5));                 // fades in, then away
  m.colorNode = mix(color(0xffb27a), color(0xa9adb4), smoothstep(0, 0.2, age));      // warm near the hot tip
  m.opacityNode = soft.mul(fade).mul(0.32).mul(mix(1, 0.3, calm));

  const smoke = new Sprite(m);
  smoke.count = count;
  smoke.frustumCulled = false;
  return smoke;
}
