/* ---------------------------------------------------------------
   Dust motes: hundreds of tiny specks drifting slowly through the room.
   They glow and twinkle where the sunbeam from the window hits them
   and are nearly invisible in the shade – exactly like real dust.
   All of it runs on the GPU: one instanced sprite, positions made from
   time and a random seed per speck, no work for the CPU per frame.
   --------------------------------------------------------------- */
import { Sprite, SpriteNodeMaterial, AdditiveBlending, Vector3 } from 'three/webgpu';
import { range, time, vec3, float, uniform, sin, cos, uv, step, color, mix } from 'three/tsl';

/**
 * Make the dust. box: { min, max } (Vector3) where dust can float.
 * win: the window the sun comes through, on a wall at x = win.x: { x, y0, y1, z0, z1 }.
 * sunDir: direction the sunlight travels (from the sun into the room; it must cross the window wall, so x ≠ 0).
 */
export function createDust({ count = 900, box, win, sunDir, tint = 0xffe2b0 }) {
  const base = range(box.min, box.max);                         // a random spot per speck
  const phase = range(new Vector3(0, 0, 0), new Vector3(6.28, 6.28, 6.28));
  const speed = range(0.05, 0.18);
  const size = range(0.035, 0.08);
  const t = time.mul(speed);

  // slow drift: each speck wanders in a small loop and sinks very slightly, then wraps around
  const drift = vec3(sin(t.add(phase.x)).mul(0.6), sin(t.mul(0.7).add(phase.y)).mul(0.4).sub(t.mul(0.15).mod(1).mul(0.3)), cos(t.add(phase.z)).mul(0.6));
  const pos = base.add(drift);

  // is the speck inside the sunbeam? Follow the light backwards to the window wall and check the opening
  const dir = uniform(sunDir.clone().normalize());
  const back = pos.x.sub(win.x).div(dir.x);                      // how far back along the beam to the wall
  const hit = pos.sub(dir.mul(back));
  const inside = step(win.y0, hit.y).mul(step(hit.y, win.y1)).mul(step(win.z0, hit.z)).mul(step(hit.z, win.z1));
  const twinkle = sin(time.mul(3).add(phase.x.mul(10))).mul(0.35).add(0.65);
  const bright = mix(float(0.05), float(1), inside).mul(twinkle);

  const m = new SpriteNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending });
  m.positionNode = pos;
  m.scaleNode = size;
  const soft = float(1).sub(uv().sub(0.5).length().mul(2)).clamp().pow(2);   // a soft round speck
  m.colorNode = color(tint).mul(bright.mul(1.6));
  m.opacityNode = soft.mul(bright);
  m.emissiveNode = color(tint).mul(bright.mul(soft).mul(2.5));   // the brightest ones bloom a little

  const dust = new Sprite(m);
  dust.count = count;
  dust.frustumCulled = false;
  return dust;
}
