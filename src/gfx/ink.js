// @ts-check
/* ---------------------------------------------------------------
   Ink: the glowing lines the pen arms draw on the floor (the
   Pennaarmur; where a nib touches comes from src/sim/pen.js). A place
   (the test hall, the lab) has one, and its lines stay until it is
   cleared (start again) – also from one visit to the next.

   One mesh for every line: a strip of flat quads lying on the ground,
   one quad per piece of line, written into buffers made once (MOST
   pieces). When they are full the newest piece goes where the oldest
   was – and the oldest pieces have faded out by then (the last quarter
   of the room fades), so a long drawing never ends and never costs
   more. Only the pieces just written are sent to the GPU. Each pen
   draws its own line (an id), in its own colour; lifting a pen ends
   its line, and the next touch starts a new one. A piece just drawn
   glows brighter (wet ink) and settles in a moment.
   Nothing new is made while it draws. Purely a picture.
   --------------------------------------------------------------- */
import { BufferGeometry, BufferAttribute, Mesh, MeshBasicNodeMaterial, DoubleSide } from 'three/webgpu';
import { uv, uniform, attribute, float, smoothstep, abs, fract, mix, vec3 } from 'three/tsl';
import { clock } from './holo.js';

const MOST = 3000;                 // pieces of line the place keeps (≈ 360 units at GAP: about 180 squares of line)
const GAP = 0.12;                  // a new piece only once the nib is this far (units) from where the last one ended
const JUMP = 1.5;                  // a nib that moved further than this in one go was carried (a reset): a new line
const WIDTH = 0.34;                // how wide a line is (units)
const LIFT = 0.035;                // above the ground (it never flickers into it)
const PENS = 8;                    // lines drawn at once (one per pen arm on a robot)
const WET = 45;                    // pieces that still glow wet behind the nib

/** A colour channel (0–255) as the GPU's linear light (colours on screen are sRGB). */
const linear = c => {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};

/**
 * Make a place's ink. Returns { mesh, add(pen, x, y, z, hex), lift(pen), clear(), pieces }: add = pen number `pen`
 * (0, 1 …) touches the ground at (x, y, z) and draws in colour `hex`; lift(pen) ends its line (no pen: every line);
 * pieces = how many pieces are drawn now (at most MOST).
 */
export function createInk() {
  const positions = new Float32Array(MOST * 12), across = new Float32Array(MOST * 8), colors = new Float32Array(MOST * 12);
  const born = new Float32Array(MOST * 4), index = new Uint16Array(MOST * 6);
  for (let i = 0; i < MOST; i++) index.set([4 * i, 4 * i + 1, 4 * i + 2, 4 * i + 1, 4 * i + 3, 4 * i + 2], i * 6);
  const geometry = new BufferGeometry();
  const attrs = {
    position: new BufferAttribute(positions, 3), uv: new BufferAttribute(across, 2),
    inkColor: new BufferAttribute(colors, 3), born: new BufferAttribute(born, 1),
  };
  for (const [name, a] of Object.entries(attrs)) geometry.setAttribute(name, a);
  // each attribute with how many numbers one piece has in it (what send() sends)
  const sizes = /** @type {[BufferAttribute, number][]} */ ([[attrs.position, 12], [attrs.uv, 8], [attrs.inkColor, 12], [attrs.born, 4]]);
  geometry.setIndex(new BufferAttribute(index, 1));
  geometry.setDrawRange(0, 0);

  const newest = uniform(0);                                            // the number of the last piece drawn
  const age = newest.sub(attribute('born', 'float'));                   // pieces drawn since this one
  const side = abs(uv().x.sub(0.5)).mul(2);                             // 0 in the middle of the line, 1 at its edges
  const soft = float(1).sub(smoothstep(0.6, 1, side));                  // a soft edge
  const core = float(1).sub(smoothstep(0, 0.4, side));                  // a bright middle
  const fade = float(1).sub(smoothstep(MOST * 0.75, MOST, age));        // the oldest quarter fades out
  const wet = float(1).sub(smoothstep(0, WET, age));                    // just drawn: brighter
  const glint = fract(uv().y.mul(0.25).sub(clock.mul(0.6))).pow(8);     // a glint running along the line now and then
  const ink = attribute('inkColor', 'vec3');
  const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: DoubleSide });
  m.colorNode = mix(ink, vec3(1, 1, 1), core.mul(0.35).add(wet.mul(0.25))).mul(core.mul(0.9).add(1.1).add(wet.mul(1.2)).add(glint.mul(0.8)));
  m.opacityNode = soft.mul(fade);
  const mesh = new Mesh(geometry, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  mesh.visible = false;

  // each pen's line: does it have a last point, the last point, the edges its last piece ended with, its length so far
  const has = new Uint8Array(PENS), last = new Float32Array(PENS * 3), edge = new Float32Array(PENS * 6), length = new Float32Array(PENS);
  const hue = new Float32Array(PENS * 3), hexes = new Int32Array(PENS).fill(-1);   // each pen's colour (linear) and its hex
  let count = 0;                                                        // pieces drawn so far (all time: the next one's number)

  /** Send piece `slot`'s new numbers to the GPU (only them). */
  function send(slot) {
    for (const [a, size] of sizes) {
      a.addUpdateRange(slot * size, size);
      a.needsUpdate = true;
    }
  }

  /** Write one piece of pen p's line, from its last edges to the ground point (x, y, z), going the way (dx, dz) (a unit), d long. */
  function piece(p, x, y, z, dx, dz, d) {
    const slot = count % MOST, o = p * 6, sx = -dz * WIDTH / 2, sz = dx * WIDTH / 2, along = length[p];
    let k = slot * 12;
    positions[k] = edge[o]; positions[k + 1] = edge[o + 1]; positions[k + 2] = edge[o + 2];
    positions[k + 3] = edge[o + 3]; positions[k + 4] = edge[o + 4]; positions[k + 5] = edge[o + 5];
    positions[k + 6] = x + sx; positions[k + 7] = y + LIFT; positions[k + 8] = z + sz;
    positions[k + 9] = x - sx; positions[k + 10] = y + LIFT; positions[k + 11] = z - sz;
    for (let v = 0; v < 4; v++, k += 3) { colors[k] = hue[p * 3]; colors[k + 1] = hue[p * 3 + 1]; colors[k + 2] = hue[p * 3 + 2]; }
    k = slot * 8;
    across[k] = 0; across[k + 1] = along; across[k + 2] = 1; across[k + 3] = along;
    across[k + 4] = 0; across[k + 5] = along + d; across[k + 6] = 1; across[k + 7] = along + d;
    born.fill(count, slot * 4, slot * 4 + 4);
    edge[o] = positions[slot * 12 + 6]; edge[o + 1] = positions[slot * 12 + 7]; edge[o + 2] = positions[slot * 12 + 8];
    edge[o + 3] = positions[slot * 12 + 9]; edge[o + 4] = positions[slot * 12 + 10]; edge[o + 5] = positions[slot * 12 + 11];
    length[p] = along + d;
    send(slot);
    newest.value = count++;
    geometry.setDrawRange(0, Math.min(count, MOST) * 6);
    mesh.visible = true;
  }

  return {
    mesh,

    /** How many pieces of line are drawn now. */
    get pieces() { return Math.min(count, MOST); },

    /**
     * Pen `pen`'s nib touches the ground at (x, y, z), drawing in colour `hex`: its line goes on to there – if that is
     * far enough from its last point – or starts there.
     */
    add(pen, x, y, z, hex) {
      if (pen < 0 || pen >= PENS) return;
      if (hexes[pen] !== hex) {
        hexes[pen] = hex;
        hue[pen * 3] = linear((hex >> 16) & 255); hue[pen * 3 + 1] = linear((hex >> 8) & 255); hue[pen * 3 + 2] = linear(hex & 255);
      }
      const o = pen * 3, dx = x - last[o], dz = z - last[o + 2], d = Math.hypot(dx, dz);
      if (has[pen] && d < GAP) return;
      if (!has[pen] || d > JUMP) {                       // a new line starts here: its first edges, across nothing yet
        has[pen] = 1; length[pen] = 0;
        last[o] = x; last[o + 1] = y; last[o + 2] = z;
        edge.fill(0, pen * 6, pen * 6 + 6);
        edge[pen * 6] = edge[pen * 6 + 3] = x; edge[pen * 6 + 1] = edge[pen * 6 + 4] = y + LIFT; edge[pen * 6 + 2] = edge[pen * 6 + 5] = z;
        return;
      }
      if (length[pen] === 0) {                           // the line's first piece: its start edges face the way it goes
        const sx = -dz / d * WIDTH / 2, sz = dx / d * WIDTH / 2, e = pen * 6;
        edge[e] = last[o] + sx; edge[e + 2] = last[o + 2] + sz; edge[e + 3] = last[o] - sx; edge[e + 5] = last[o + 2] - sz;
      }
      piece(pen, x, y, z, dx / d, dz / d, d);
      last[o] = x; last[o + 1] = y; last[o + 2] = z;
    },

    /** Pen `pen` lifts: its line ends (the next touch starts a new one). No pen: every line ends. @param {number} [pen] */
    lift(pen) {
      if (pen === undefined) has.fill(0);
      else if (pen >= 0 && pen < PENS) has[pen] = 0;
    },

    /** Take every line away. */
    clear() {
      count = 0;
      has.fill(0);
      newest.value = 0;
      geometry.setDrawRange(0, 0);
      mesh.visible = false;
    },
  };
}
