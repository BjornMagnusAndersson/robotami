// @ts-check
/* ---------------------------------------------------------------
   Power ports, drawn: a glowing ring with a bright pin and a soft halo
   at the port of every part that gives or takes power – gold where
   power comes out (a power source), cyan where a part takes it in.
   A part that needs power but has no wire blinks slowly from cyan to
   amber at its port: in the workshop always (so he notices it), in
   wiring mode too. The other markers show only in wiring mode
   (see src/ui/wires.js).
   A side of wheels takes power through one plug (its Y-cable joins the
   rest, src/parts/drive.js): the marker of its plug wheel is the side's,
   and its other wheels get a small one – linked, never plugged by hand.
   Each marker hangs in the node of the body its part moves with, so it
   goes wherever the part goes, and is freed with the robot.
   In wiring mode the markers are drawn last, over everything (the
   robot, its cables, the bay), so no camera angle hides one; a marker
   whose port points away from the camera (round the back of the robot)
   is dimmer, so front and back still read. Outside it (only the blinking
   ones show) the robot hides them like any other part of it (D-089):
   one switch on the shared materials, the depth test. With calm motion
   the no-wire blink holds on amber.
   --------------------------------------------------------------- */
import { Group, Sprite, SpriteNodeMaterial, MeshStandardNodeMaterial, AdditiveBlending, Vector3 } from 'three/webgpu';
import { color, float, uv, sin, mix, smoothstep, vec4, modelWorldMatrix, cameraPosition, positionWorld } from 'three/tsl';
import { lathe, roundCylinder } from './shapes.js';
import { motionTime, lively } from './motion.js';
import { needsPower } from '../sim/power.js';
import { driveSides } from '../parts/drive.js';

export const GOLD = 0xffc247, CYAN = 0x3fd8ff, AMBER = 0xffa526;
const UP = new Vector3(0, 1, 0);
const BEHIND = 0.4;                    // how bright a marker round the back of the robot is (1 = facing the camera)
const ON_TOP = 10;                     // markers are drawn after everything else (renderOrder)
const LINKED = 0.55;                   // a side's other wheels' markers are this big (they have no plug of their own)
// 0 … 1 and back about every three seconds; with calm motion it holds at 1 (amber)
const blinking = mix(float(1), sin(motionTime.mul(2.2)).mul(0.5).add(0.5).pow(2), lively);
// 1 where the marker's port points towards the camera, down to BEHIND where it points away (its +Y is out of the port)
const facing = mix(float(BEHIND), float(1),
  smoothstep(-0.2, 0.2, modelWorldMatrix.mul(vec4(0, 1, 0, 0)).xyz.normalize().dot(cameraPosition.sub(positionWorld).normalize())));
// a marker's materials: see-through, never hiding what is behind them; the depth test is switched by through()
const GLASS = { transparent: true, depthWrite: false };

const materials = new Map();
let over = false;                      // the markers are drawn over everything (wiring mode), not hidden by the robot
/** One material per key, made the first time it is asked for (drawn over everything or not, as the markers are now). */
const cached = (key, make) => materials.get(key) ?? materials.set(key, Object.assign(make(), { depthTest: !over })).get(key);

/** Draw every marker over everything (on = true: wiring mode) or hidden behind the robot like the rest of it. */
function through(on) {
  if (on === over) return;
  over = on;
  for (const m of materials.values()) { m.depthTest = !on; m.needsUpdate = true; }
}

/** A port's colour: steady gold or cyan, or – a part without power – cyan that blinks to amber and back. */
const tint = hex => (hex === AMBER ? mix(color(CYAN), color(AMBER), blinking) : color(hex));

/** The ring and pin of a marker, glowing in the port's colour. */
const lit = hex => cached('lit:' + hex, () => {
  const m = new MeshStandardNodeMaterial({ color: 0x000000, roughness: 0.4, ...GLASS });
  m.emissiveNode = tint(hex).mul(hex === AMBER ? blinking.mul(2).add(3) : 3).mul(facing);
  return m;
});

/** A soft round glow round a port that always faces the eye. */
const halo = hex => cached('halo:' + hex, () => {
  const m = new SpriteNodeMaterial({ ...GLASS, blending: AdditiveBlending });
  m.colorNode = tint(hex).mul(3);
  m.opacityNode = float(1).sub(uv().sub(0.5).length().mul(2)).clamp().pow(2).mul(hex === AMBER ? blinking.mul(0.5).add(0.4) : 0.55).mul(facing);
  return m;
});

/** Which way power goes at a part's port (def: its definition): 'out' (a power source), 'in' (it uses power) or null (none). */
export const portKind = def => (!def.port ? null : def.power === 'source' ? 'out' : needsPower(def) ? 'in' : null);

/**
 * Draw a marker at every power port of a built robot (from buildRobot). Returns { list, point(n, out),
 * set(wiring, unwired, awake), show(on) } – list and point(): the ports and where they are (list: [{ n, kind,
 * members }], members: the parts a plug in it feeds – a side's plug wheel: the whole side; a side's other wheels are
 * left out, their small marker only shows they are linked); set() says what shows –
 * wiring = true: every awake port (awake(n, kind): the lesson gate, src/learn/allow.js), false: only the ports that
 * blink; unwired: a Set of the numbers of parts that need power and have no wire (they blink amber); show() hides or
 * shows them all (during a show).
 * @param {Built} built
 */
export function createPorts(built) {
  const bodies = new Map(built.bodies.map(b => [b.key, b]));
  const sides = new Map(driveSides(built.robot).flatMap(g => g.members.map(n => [n, g])));
  const markers = built.parts.filter(p => portKind(p.def)).map(p => {
    const kind = portKind(p.def), body = bodies.get(p.group), side = sides.get(p.n);
    const group = new Group();
    const ring = lathe([[0.24, 0], [0.38, 0], [0.38, 0.05], [0.24, 0.05], [0.24, 0]], lit(CYAN), 24);
    const pin = roundCylinder(0.09, 0.24, lit(CYAN), 0.04, 16);
    pin.position.y = 0.12;
    const glowing = new Sprite(halo(CYAN));
    glowing.scale.setScalar(1.8);
    glowing.position.y = 0.2;
    group.add(ring, pin, glowing);
    // never what a finger points at; drawn last (over everything in wiring mode), and never left out for being near the edge of the view
    group.traverse(o => { o.raycast = () => {}; o.castShadow = false; o.renderOrder = ON_TOP; o.frustumCulled = false; });
    // the port in the body's own frame (body frames are plain shifts), turned so +Y points out of it
    group.position.set(...p.def.port).applyMatrix4(p.matrix).sub(new Vector3().setFromMatrixPosition(body.frame));
    group.quaternion.setFromUnitVectors(UP, new Vector3(...p.def.portDir).transformDirection(p.matrix));
    if (side && side.plug !== p.n) group.scale.setScalar(LINKED);
    body.node.add(group);
    return { n: p.n, kind, group, ring, pin, glowing, members: side?.plug === p.n ? side.members : side ? null : [p.n] };
  });
  let shown = true, wiring = false, unwired = new Set(), awake = (_n, _kind) => true;

  /** Give every marker its colour and say whether it can be seen. */
  function paint() {
    for (const m of markers) {
      const hex = m.kind === 'out' ? GOLD : unwired.has(m.n) ? AMBER : CYAN;
      m.ring.material = m.pin.material = lit(hex);
      m.glowing.material = halo(hex);
      m.group.visible = shown && (wiring ? awake(m.n, m.kind) : unwired.has(m.n));
    }
  }

  return {
    /** The markers (to make ready on the GPU ahead: main.js). */
    objects: markers.map(m => m.group),
    /** The ports a plug goes into, as [{ n (the part's number), kind ('out' or 'in'), members (the parts it feeds) }]. */
    list: markers.filter(m => m.members).map(({ n, kind, members }) => ({ n, kind, members })),
    /** Where part n's port is in the world now (written into out, a Vector3, and returned). */
    point: (n, out) => markers.find(m => m.n === n).group.getWorldPosition(out),
    /**
     * wiring: every awake port shows, over everything (true), or only those that blink, behind the robot (false);
     * unwired: the parts without power (a Set); awake(n, kind): whether a port is awake (all, without a lesson).
     * @param {boolean} on
     * @param {Set<number>} parts
     * @param {(n: number, kind: 'in' | 'out') => boolean} [isAwake]
     */
    set(on, parts, isAwake = () => true) { wiring = on; unwired = parts; awake = isAwake; through(on); paint(); },
    /** Show the markers (on = true) or hide them all. */
    show(on) { shown = on; paint(); },
  };
}
