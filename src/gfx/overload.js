// @ts-check
/* ---------------------------------------------------------------
   Too much power, shown (src/sim/power.js says when): a flash, a spray
   of gold-white sparks and a puff of dark smoke, at any point in a place
   – a part's sparkPoint and smokePoint. One spray and one puff are
   made with the place and moved to where they are needed (two things
   seldom overload in the same second; the later one wins).
   Purely a picture, on the GPU (src/gfx/burst.js): nothing here
   touches the physics.
   --------------------------------------------------------------- */
import { Group, Vector3 } from 'three/webgpu';
import { createBurst } from './burst.js';

const ORIGIN = new Vector3();

/**
 * Make the sparks and the smoke. Returns { group, sparks(point), puff(point), update(dt) }: add group to the scene (it
 * is hidden until something overloads, so the place makes it ready on the GPU ahead: `hidden` in src/scenes/hall.js).
 */
export function createOverload() {
  const spray = createBurst({
    at: ORIGIN, count: 70, life: 1.1, stagger: 0.3, speed: 12, spread: 0.85, drag: 0.8, gravity: 14, size: [0.75, 0.2],
    colours: [0xffc247, 0xfff3d6], glow: true,
  });
  const flash = createBurst({ at: ORIGIN, count: 2, life: 0.35, speed: 0, size: [1.5, 5], colours: [0xfff3d6, 0x9ff0ff], glow: true });
  const smoke = createBurst({
    at: ORIGIN, count: 26, life: 2.4, stagger: 0.6, speed: 5.5, spread: 0.3, drag: 0.7, gravity: -2.5, size: [1.1, 3.6],
    colours: [0x2a2d33, 0x5a5f66], opacity: 1,
  });
  const group = new Group().add(spray.sprite, flash.sprite, smoke.sprite);
  return {
    group,
    /** A flash, and sparks fly from this point (a Vector3 in the place). */
    sparks(point) { for (const b of [spray, flash]) { b.sprite.position.copy(point); b.fire(); } },
    /** A puff of smoke rises from this point. */
    puff(point) { smoke.sprite.position.copy(point); smoke.fire(); },
    /** Every frame (dt = seconds since the last one): the sparks fall, the smoke rises. */
    update(dt) { spray.update(dt); flash.update(dt); smoke.update(dt); },
  };
}
