// @ts-check
/* ---------------------------------------------------------------
   Too much power, shown (src/sim/power.js says when): a spray of
   gold-white sparks and a puff of grey smoke, at any point in a place
   – a part's sparkPoint and smokePoint. One spray and one puff are
   made with the place and moved to where they are needed (two things
   seldom overload in the same second; the later one wins).
   Purely a picture, on the GPU (src/gfx/burst.js): nothing here
   touches the physics.
   --------------------------------------------------------------- */
import { Group, Vector3 } from 'three/webgpu';
import { createBurst } from './burst.js';

const ORIGIN = new Vector3();

/** Make the sparks and the smoke. Returns { group, sparks(point), puff(point), update(dt) }: add group to the scene. */
export function createOverload() {
  const spray = createBurst({
    at: ORIGIN, count: 48, life: 0.9, stagger: 0.25, speed: 9, spread: 0.9, drag: 0.6, gravity: 16, size: [0.4, 0.1],
    colours: [0xffc247, 0xfff3d6], glow: true,
  });
  const smoke = createBurst({
    at: ORIGIN, count: 14, life: 2.2, stagger: 0.5, speed: 2.4, spread: 0.3, drag: 0.5, gravity: -1.2, size: [0.5, 2.2],
    colours: [0x9aa0a8, 0x4a4f57], opacity: 0.6,
  });
  const group = new Group().add(spray.sprite, smoke.sprite);
  return {
    group,
    /** Sparks fly from this point (a Vector3 in the place). */
    sparks(point) { spray.sprite.position.copy(point); spray.fire(); },
    /** A puff of smoke rises from this point. */
    puff(point) { smoke.sprite.position.copy(point); smoke.fire(); },
    /** Every frame (dt = seconds since the last one): the sparks fall, the smoke rises. */
    update(dt) { spray.update(dt); smoke.update(dt); },
  };
}
