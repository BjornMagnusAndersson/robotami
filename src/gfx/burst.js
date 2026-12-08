// @ts-check
/* ---------------------------------------------------------------
   Bursts: many little sprites flying out of one point, worked out
   entirely on the GPU from a clock and each sprite's number – so a
   burst costs one draw call and no work for the CPU per frame.
   - glowing sparks (the goal): bright, they bloom, fall and fade
   - soft puffs (the Geysir's steam): see-through, they grow and rise
   A burst plays once when fire() is called; with loop it never stops
   (each sprite starts again when its life is over), and strength
   (0–1) turns it up and down: the Geysir's quiet steam.
   Also here: blazeOf, one soft round light that faces the eye.
   Purely a picture: nothing here touches the physics.
   --------------------------------------------------------------- */
import { Sprite, SpriteNodeMaterial, AdditiveBlending } from 'three/webgpu';
import { instanceIndex, hash, uniform, float, vec3, uv, color, mix, smoothstep, sin, cos, fract, time, max, mx_noise_float } from 'three/tsl';

/**
 * Make a burst. at: where it comes from (Vector3); count: how many sprites; life: seconds a sprite lives (each
 * gets 60–100 % of it); stagger: seconds over which they set off; speed: units/s they set off with (each 50–100 %);
 * spread: 0 = all straight up … 1 = out to the sides (low: they set off at least this far out from straight up, 0 … 1 –
 * a fog rolling out flat along the floor); drag: how quickly they slow down; gravity: units/s² down
 * (negative = they rise, like steam); size: [at the start, at the end] in units; colours: [a, b] – each sprite
 * gets a mix; glow: true = bright sparks that bloom, false = soft see-through puffs; opacity: how solid the puffs
 * are; cloud: each puff is a lumpy wisp of cloud, not a smooth round one (fog); loop: never stops (then strength, 0–1, turns it up and down).
 * Returns { sprite, strength, fire(), update(dt) }: add sprite to the scene, call update every frame.
 */
export function createBurst({
  at, count, life, stagger = 0, speed, spread = 0.3, low = 0, drag = 0, gravity = 0, size: [size0, size1],
  colours: [ca, cb], glow = false, opacity = 1, cloud = false, loop = false,
}) {
  const i = float(instanceIndex);
  const h1 = hash(i), h2 = hash(i.add(17.3)), h3 = hash(i.add(41.7)), h4 = hash(i.add(73.1));
  const age = uniform(1e3), strength = uniform(loop ? 0 : 1);
  const span = float(life).mul(h3.mul(0.4).add(0.6));                           // this sprite's own life
  const t = loop ? fract(time.div(life).add(i.div(count))).mul(span)            // looping: always somewhere in its life
    : age.sub(h4.mul(stagger));                                                 // once: from its own start
  const f = t.div(span);                                                        // 0 = born … 1 = gone

  // the way it flies: round the up axis by a random angle, tilted out by `low` to `spread` of a right angle
  const turn = h1.mul(Math.PI * 2), tilt = h2.mul(spread - low).add(low).mul(Math.PI / 2);
  const dir = vec3(sin(tilt).mul(cos(turn)), cos(tilt), sin(tilt).mul(sin(turn)));
  const travel = t.div(t.mul(drag).add(1)).mul(h3.mul(0.5).add(0.5).mul(speed));   // slows down with drag
  const fall = t.mul(t).mul(gravity / 2);

  const m = new SpriteNodeMaterial({ transparent: true, depthWrite: false });
  if (glow) m.blending = AdditiveBlending;
  m.positionNode = vec3(at.x, at.y, at.z).add(dir.mul(travel)).sub(vec3(0, fall, 0));
  m.scaleNode = mix(float(size0), float(size1), f).mul(h2.mul(0.5).add(0.75));
  let soft = max(float(1).sub(uv().sub(0.5).length().mul(2)), 0).pow(glow ? 2.5 : 1.4);   // a soft round dot …
  if (cloud) soft = soft.mul(mx_noise_float(vec3(uv().mul(2.6), h1.mul(37))).mul(0.8).add(0.55).clamp());   // … or a lumpy wisp
  const alive = smoothstep(0, 0.08, f).mul(float(1).sub(f).max(0).pow(1.5)).mul(t.greaterThan(0).select(1, 0));
  const tint = mix(color(ca), color(cb), h4);
  m.colorNode = glow ? tint.mul(3) : tint;                                      // sparks are brighter than white: they bloom
  m.opacityNode = soft.mul(alive).mul(strength).mul(opacity);

  const sprite = new Sprite(m);
  sprite.count = count;
  sprite.frustumCulled = false;
  sprite.visible = loop;
  const end = life + stagger;
  return {
    sprite, strength,
    /** Start the burst (again) from the beginning. */
    fire() { age.value = 0; sprite.visible = true; },
    /** Move the burst's clock on by dt seconds; a finished burst is hidden (it costs nothing then). */
    update(dt) {
      if (loop || !sprite.visible) return;
      age.value += dt;
      if (age.value > end) sprite.visible = false;
    },
  };
}

/**
 * A soft round blaze of light that always faces the eye (the crate's flash and halo, the glow round a flying part, a
 * part running hot). `power` (a uniform, 0–1) is its brightness; it is `size` units wide, and `swell` more at full
 * power; `white` = how far its colour `tint` is washed towards white (0 = the tint itself, 1 = white).
 */
export function blazeOf(power, tint, size, swell = 0, white = 0.5) {
  const m = new SpriteNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending });
  const soft = float(1).sub(uv().sub(0.5).length().mul(2)).clamp().pow(2);
  m.colorNode = tint.mul(1 - white).add(white).mul(4);
  m.opacityNode = soft.mul(power);
  m.scaleNode = power.mul(swell).add(size);
  return new Sprite(m);
}
