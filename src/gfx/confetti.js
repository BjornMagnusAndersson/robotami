// @ts-check
/* ---------------------------------------------------------------
   Confetti: little paper slips in the gems' colours, shot up from
   cannons, that tumble and flutter down (the end of a bout in the
   ring: one cannon on each corner post, D-149; a small pop where a
   robot goes out through the ropes).
   Worked out entirely on the GPU from a clock and each slip's number,
   like the bursts (src/gfx/burst.js): one draw call, nothing for the
   CPU per frame. Each slip flies up out of its cannon, air slows it
   to a gentle fall, and as it falls it sways from side to side, spins
   and tumbles – it turns edge-on and back, glinting as it faces the
   light – then lies on the floor a moment and shrinks away. A slip
   fills its whole little square, so it is drawn solid: no see-through
   sorting, cheap on an old iPad.
   How many slips fly is the caller's (the quality tier's: a few on
   the old iPad, a rich rain on a laptop).
   Purely a picture: nothing here touches the physics.
   --------------------------------------------------------------- */
import { Sprite, SpriteNodeMaterial, Vector3, Color } from 'three/webgpu';
import { instanceIndex, hash, uniform, uniformArray, float, vec2, vec3, sin, cos, exp, abs, max, min, smoothstep, mix, int, cameraPosition } from 'three/tsl';
import { GEMS, METALS } from './paint.js';

// the slips' colours: the brightest gems and gold
const COLOURS = ['ruby', 'citrine', 'emerald', 'sapphire', 'rose-quartz', 'aquamarine', 'amethyst', 'topaz'].map(k => GEMS[k]).concat(METALS.gold[0]);
const CANNONS = 4;                       // a fire shoots from up to this many cannons (the slips are shared out between them)

/**
 * Make a confetti cannon set: up to `count` slips (the most any fire uses), each living `life` seconds (70–100 % of it)
 * and setting off over `stagger` seconds; air slows them by `drag` (per second) towards a fall of `fall` units/s; each
 * slip is `size` units across. Returns { sprite, fire(from, to, { count, up, out, floor }), update(dt) }: add sprite to
 * the scene, call update every frame.
 * @param {{ count: number, life: number, stagger?: number, drag?: number, fall?: number, size?: number }} options
 */
export function createConfetti({ count, life, stagger = 0.3, drag = 1.3, fall = 2.4, size = 0.34 }) {
  const i = float(instanceIndex);
  const h1 = hash(i), h2 = hash(i.add(17.3)), h3 = hash(i.add(41.7)), h4 = hash(i.add(73.1)), h5 = hash(i.add(91.9));
  const age = uniform(1e3), up = uniform(18), out = uniform(10), spread = uniform(3), floor = uniform(0), aim = uniform(new Vector3());
  const mouths = /** @type {any} */ (uniformArray(Array.from({ length: CANNONS }, () => new Vector3()), 'vec3'));
  const palette = /** @type {any} */ (uniformArray(COLOURS.map(c => new Color(c)), 'color'));

  const span = float(life).mul(h3.mul(0.3).add(0.7));                      // this slip's own life
  const t = max(age.sub(h4.mul(stagger)), 0), f = t.div(span);              // seconds since it set off; 0 = born … 1 = gone
  const mouth = mouths.element(int(instanceIndex).mod(CANNONS));            // the cannon it comes out of
  // how it sets off: up, towards the aim (across the ring) and a little to any side
  const toAim = aim.sub(mouth).mul(vec3(1, 0, 1)), far = max(toAim.length(), 0.001);
  const side = h1.mul(Math.PI * 2);
  const v0 = toAim.div(far).mul(min(out, far).mul(h2.mul(0.6).add(0.7)))
    .add(vec3(cos(side), 0, sin(side)).mul(spread.mul(h5)))
    .add(vec3(0, up.mul(h3.mul(0.5).add(0.75)), 0));
  // air slows it towards a gentle fall: p = p0 + vt t + (v0 − vt)(1 − e^(−k t)) / k
  const vt = vec3(0, -fall, 0).mul(h4.mul(0.5).add(0.75));
  const slowed = float(1).sub(exp(t.mul(-drag))).div(drag);
  const sway = vec3(sin(t.mul(h1.mul(2).add(2)).add(h2.mul(6.3))), 0, cos(t.mul(h2.mul(2).add(1.6)).add(h5.mul(6.3)))).mul(smoothstep(0.3, 1.2, t).mul(0.6));
  const p = mouth.add(vt.mul(t)).add(v0.sub(vt).mul(slowed)).add(sway);
  const landed = p.y.lessThan(floor);

  const m = new SpriteNodeMaterial({ transparent: false });
  m.positionNode = vec3(p.x, max(p.y, floor), p.z);
  // it tumbles: turns edge-on and back (narrow), spins in its own plane, and lies flat once it has landed
  const flip = abs(cos(t.mul(h5.mul(7).add(4)).add(h1.mul(9))));
  const wide = landed.select(float(1), max(flip, 0.12));
  const gone = smoothstep(0.82, 1, f).oneMinus().mul(t.greaterThan(0).select(1, 0)).mul(f.lessThan(1).select(1, 0));
  const near = smoothstep(1.5, 4, p.distance(cameraPosition));             // (a slip flying right past the camera melts away: no big blots)
  m.scaleNode = vec2(wide.mul(size), float(size * 0.62)).mul(gone).mul(near).mul(h2.mul(0.5).add(0.75));
  m.rotationNode = t.mul(h3.mul(4).sub(2)).add(h4.mul(6.3));
  // its colour from the palette; brighter as it faces the light (a glint that blooms), a little darker edge-on
  const tint = vec3(palette.element(int(h1.mul(COLOURS.length).floor())));
  m.colorNode = mix(tint.mul(0.55), tint.mul(1.25), flip).add(smoothstep(0.94, 1, flip).mul(0.9));

  const sprite = new Sprite(m);
  sprite.count = count;
  sprite.frustumCulled = false;
  sprite.visible = false;
  const end = life + stagger;
  return {
    sprite,
    /**
     * Fire: `count` slips (at most the set's) out of the cannons at `from` (one to four points; the slips are shared out
     * between them) towards `to`: `up` units/s up, at most `out` units/s across towards `to`, plus up to `spread` to any
     * side; a slip that falls to height `floor` lies there.
     * @param {{ x: number, y: number, z: number }[]} from
     * @param {{ x: number, y: number, z: number }} to
     * @param {{ count: number, up?: number, out?: number, spread?: number, floor?: number }} how
     */
    fire(from, to, how) {
      for (let k = 0; k < CANNONS; k++) {
        const c = from[k % from.length];
        mouths.array[k].set(c.x, c.y, c.z);
      }
      aim.value.set(to.x, to.y, to.z);
      up.value = how.up ?? 18;
      out.value = how.out ?? 10;
      spread.value = how.spread ?? 3;
      floor.value = how.floor ?? 0;
      sprite.count = Math.min(count, how.count);
      age.value = 0;
      sprite.visible = sprite.count > 0;
    },
    /** Move the clock on by dt seconds; once every slip is gone the confetti is hidden (it costs nothing then). */
    update(dt) {
      if (!sprite.visible) return;
      age.value += dt;
      if (age.value > end) sprite.visible = false;
    },
  };
}
