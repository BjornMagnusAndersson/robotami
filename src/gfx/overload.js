// @ts-check
/* ---------------------------------------------------------------
   Too much power, shown (src/sim/power.js says when):
   - a tripped fuse: a flash, a spray of gold-white sparks and a puff
     of dark smoke, at the source's sparkPoint and smokePoint;
   - a part on too strong a source: it glows orange while it warms up,
     runs hot with one small fizz of orange sparks and a little grey
     puff, and the glow fades while it cools down.
   Every effect is made once with the place and moved to where it is
   needed (two things seldom overload in the same second; the later
   one wins); at most HOT glows show at once (the hottest parts first
   in the robot's order).
   Purely a picture, on the GPU (src/gfx/burst.js): nothing here
   touches the physics.
   --------------------------------------------------------------- */
import { Color, Group, Vector3 } from 'three/webgpu';
import { uniform } from 'three/tsl';
import { createBurst, blazeOf } from './burst.js';

const ORIGIN = new Vector3();
const HOT = 3;                                       // glows ready for parts running hot at the same time
const GLOW = { tint: 0xff6a12, size: 1.1, swell: 1.3 };   // a hot part's glow: its colour, width (units) cold, and how much wider at its hottest

/**
 * Make the sparks, the smoke and the glows. Returns { group, sparks(point), puff(point), fizz(point), glow(i, point,
 * level), update(dt) }: add group to the scene (it is hidden until something overloads, so the place makes it ready on
 * the GPU ahead: `hidden` in src/scenes/hall.js).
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
  // running hot: a few short orange sparks and a small, light puff of hot air
  const sizzle = createBurst({
    at: ORIGIN, count: 14, life: 0.5, stagger: 0.12, speed: 5, spread: 0.7, drag: 1, gravity: 9, size: [0.4, 0.1],
    colours: [0xff7a1e, 0xffcf6e], glow: true,
  });
  const whiff = createBurst({
    at: ORIGIN, count: 9, life: 1.5, stagger: 0.3, speed: 2.4, spread: 0.35, drag: 0.8, gravity: -2, size: [0.6, 2],
    colours: [0x7d838b, 0xb9bdc2], opacity: 0.55,
  });
  const bursts = [spray, flash, smoke, sizzle, whiff];
  const tint = uniform(new Color(GLOW.tint));
  const glows = Array.from({ length: HOT }, () => {
    const power = uniform(0), sprite = blazeOf(power, tint, GLOW.size, GLOW.swell, 0);
    sprite.visible = false;
    return { power, sprite };
  });
  const group = new Group().add(...bursts.map(b => b.sprite), ...glows.map(g => g.sprite));
  return {
    group,
    /** A flash, and sparks fly from this point (a Vector3 in the place). */
    sparks(point) { for (const b of [spray, flash]) { b.sprite.position.copy(point); b.fire(); } },
    /** A puff of smoke rises from this point. */
    puff(point) { smoke.sprite.position.copy(point); smoke.fire(); },
    /** A part runs hot here: a small fizz of orange sparks and a little puff. */
    fizz(point) { for (const b of [sizzle, whiff]) { b.sprite.position.copy(point); b.fire(); } },
    /**
     * Glow i shows at point (a Vector3 in the place) as hot as level (0–1: warmer is brighter and wider); level 0 or no
     * point puts it out. Returns false when there is no glow i (more parts are hot than HOT).
     */
    glow(i, point, level) {
      const g = glows[i];
      if (!g) return false;
      g.sprite.visible = !!point && level > 0;
      if (g.sprite.visible) { g.sprite.position.copy(point); g.power.value = level * level; }
      return true;
    },
    /** Every frame (dt = seconds since the last one): the sparks fall, the smoke rises. */
    update(dt) { for (const b of bursts) b.update(dt); },
  };
}
