/* ---------------------------------------------------------------
   The build screen's holograms in the bay:
     rings    a glowing ring on every free socket while he places a
              part (a pad of light inside, a ping spreading out); the
              one the part will snap onto turns gold
     ghost    a hologram of the part he is placing: it floats with his
              finger, slides onto a ring when it snaps (showing exactly
              how the part will sit), or drifts back to the tray and
              fades when he lets go somewhere else
     lift     parts he takes off rise away as holograms and fade out
   Rings and the ghost ride on the robot (its group's own space), so
   they turn with the turntable; a lift rides on the turntable beside
   it (the robot is built again without those parts at once).
   Rings share their shapes and materials; the holograms share the
   parts' shapes. Every material is made once, here, and `samples`
   holds one mesh of each so they can be made ready on the GPU before
   they are first needed (no stutter on the first drag).
   --------------------------------------------------------------- */
import { Group, Matrix4, Mesh, Quaternion, Vector3, BoxGeometry, Box3 } from 'three/webgpu';
import { uniform } from 'three/tsl';
import { ring, flatRing, release } from '../gfx/shapes.js';
import { hologram, socketGlow, CYAN } from '../gfx/holo.js';
import { lookOf, disposeRobot } from '../parts/build.js';
import { easeOut } from '../core/ease.js';

const GOLD = 0xffc247;
const FLOATING = 0.7;                // the ghost's size while it floats with the finger (1 = its real size)
const GLIDE = 24;                    // how quickly the ghost slides to where it should be (per second; higher = snappier)
const LIGHT = { floating: 2.6, snapped: 4.2 };     // how brightly the ghost glows while it floats, and once it has snapped
const BACK = 0.35;                   // seconds the ghost takes to drift back to the tray and fade
const PING = 1.3;                    // seconds between two pings of the rings
const LIFT = { time: 0.9, rise: 1.8 };              // a part taken off: how long it takes to fade away, how far it rises (units)
const UP = new Vector3(0, 1, 0);

/** Make the holograms. Returns { samples, rings: { show, hot, hide }, ghost: { hold, float, snap, back, drop }, liftOff, follow, update }. */
export function createHolograms() {
  const ping = uniform(0), ghostLight = uniform(1), fade = uniform(1);
  const look = {
    cyan: { ring: socketGlow(CYAN, 2.4), pad: socketGlow(CYAN, 0.2), ping: socketGlow(CYAN, ping) },
    gold: { ring: socketGlow(GOLD, 3.4), pad: socketGlow(GOLD, 0.4), ping: socketGlow(GOLD, ping) },
  };
  const off = uniform(new Vector3()), none = uniform(0);
  const ghostLook = hologram(none, off, none, ghostLight), liftLook = hologram(none, off, none, fade);

  const rings = new Group(), shown = [];             // the rings on the robot, and per socket { mesh: { ring, pad, ping } }
  let group = null;                                  // the robot's group the rings and the ghost ride on
  let clock = 0;                                     // seconds, for the pings
  let ghost = null;                                  // the part being placed: { holder, inner, mesh, want: { pos, turn, size, offset }, back }
  let lift = null;                                   // parts taken off: { group, t }
  const scratch = new Vector3();                     // the size a socket's matrix carries (always 1; not used)

  /** Put the rings and the ghost on the robot's (new) group, and parts that were just taken off beside it. */
  function follow(built) {
    group = built.group;
    group.add(rings);
    if (ghost) group.add(ghost.holder);
    if (lift && !lift.group.parent) group.parent?.add(lift.group);
  }

  /** Take the rings away. */
  function hide() {
    for (const s of shown) release(s.at);
    rings.clear();
    shown.length = 0;
  }

  /** Paint ring i in cyan, or gold when it is the one the part will snap onto (hot = its index, or -1 for none). */
  function hot(index) {
    shown.forEach((s, i) => {
      const colours = look[i === index ? 'gold' : 'cyan'];
      s.ring.material = colours.ring; s.pad.material = colours.pad; s.ping.material = colours.ping;
    });
  }

  /** Show a ring on each socket spot (from socketSpots() in place.js), standing a hair off the surface. */
  function show(spots) {
    hide();
    for (const spot of spots) {
      const at = new Group();
      at.position.copy(spot.pos).addScaledVector(spot.normal, 0.04);
      at.quaternion.setFromUnitVectors(UP, spot.normal);
      const s = { at, ring: ring(spot.radius, 0.06, look.cyan.ring, 48), pad: flatRing(0, spot.radius, look.cyan.pad, 48), ping: flatRing(spot.radius * 0.9, spot.radius, look.cyan.ping, 48) };
      for (const m of [s.ring, s.pad, s.ping]) { m.castShadow = m.receiveShadow = false; m.raycast = () => {}; }
      at.add(s.ring, s.pad, s.ping);
      rings.add(at);
      shown.push(s);
    }
  }

  /** Take the ghost away at once. */
  function drop() {
    if (!ghost) return;
    disposeRobot(ghost.holder);
    ghost = null;
  }

  /** Start placing part `def`: its hologram appears (floating, small) at `at`, a point in the robot's space. */
  function hold(def, at) {
    drop();
    const mesh = def.build(lookOf(def.paint)), holder = new Group(), inner = new Group();
    mesh.traverse(o => { if (o.isMesh) { o.material = ghostLook; o.castShadow = o.receiveShadow = false; o.raycast = () => {}; } });
    const box = new Box3().setFromObject(mesh), middle = box.getCenter(new Vector3()).negate();
    inner.add(mesh);
    holder.add(inner);
    ghost = { holder, inner, middle, want: { pos: at.clone(), turn: new Quaternion(), size: FLOATING, offset: middle.clone() }, back: 0 };
    inner.position.copy(middle);
    holder.position.copy(at);
    holder.scale.setScalar(0.2);
    ghostLight.value = LIGHT.floating;
    group?.add(holder);
  }

  /** The ghost floats (upright, small, its middle at `at`: a point in the robot's space). */
  function float(at) {
    if (!ghost || ghost.back) return;
    ghost.want.size = FLOATING;
    ghost.want.pos.copy(at);
    ghost.want.turn.identity();
    ghost.want.offset.copy(ghost.middle);
    ghostLight.value = LIGHT.floating;
  }

  /** The ghost sits exactly where the part would go: `matrix` puts it on a socket (from socketSpots()). */
  function snap(matrix) {
    if (!ghost || ghost.back) return;
    matrix.decompose(ghost.want.pos, ghost.want.turn, scratch);
    ghost.want.size = 1;
    ghost.want.offset.set(0, 0, 0);
    ghostLight.value = LIGHT.snapped;
  }

  /** He let go somewhere else: the ghost drifts to `at` (a point in the robot's space: the tray), shrinks and fades. */
  function back(at) {
    if (!ghost) return;
    float(at);
    ghost.want.size = 0.15;
    ghost.back = BACK;
  }

  /**
   * The parts numbered `ns` of a built robot are being taken off: copies of them are made, which rise away as
   * holograms and fade once the robot has been built again without them (follow() puts them beside it).
   */
  function liftOff(built, ns) {
    endLift();
    const out = new Group(), node = new Matrix4();
    out.position.copy(built.group.position);
    out.quaternion.copy(built.group.quaternion);
    for (const body of built.group.children) {
      node.compose(body.position, body.quaternion, body.scale);
      for (const piece of body.children) {
        if (!ns.includes(piece.userData.n)) continue;
        const copy = piece.clone();
        new Matrix4().multiplyMatrices(node, piece.matrix).decompose(copy.position, copy.quaternion, copy.scale);
        // (a part's own meshes are hidden: the robot is drawn by its batches, src/parts/build.js)
        copy.traverse(o => { if (o.isMesh) { o.material = liftLook; o.castShadow = o.receiveShadow = false; o.raycast = () => {}; o.visible = true; } });
        out.add(copy);
      }
    }
    lift = { group: out, t: 0, base: out.position.y };
    fade.value = 1;
  }

  /** The lift is over (or a new one starts): its copies go. */
  function endLift() {
    if (!lift) return;
    disposeRobot(lift.group);
    lift = null;
  }

  // one mesh with each material, so they can be made ready before they are first drawn
  const samples = new Group();
  const tiny = new BoxGeometry(0.01, 0.01, 0.01);
  for (const m of [...Object.values(look.cyan), ...Object.values(look.gold), ghostLook, liftLook]) samples.add(new Mesh(tiny, m));

  return {
    samples,
    rings: { show, hot, hide },
    ghost: { hold, float, snap, back, drop },
    liftOff,
    follow,
    /** True while a ghost drifts back or parts lift away (the picture is then drawn at full speed). */
    get busy() { return !!lift || !!ghost?.back; },
    /** Every frame: the rings ping, the ghost glides to where it should be (or fades on its way back), lifted parts rise and fade. */
    update(dt) {
      clock += dt;
      const k = (clock % PING) / PING;
      ping.value = (1 - k) ** 2;
      for (const s of shown) s.ping.scale.setScalar(1 + k * 0.9);
      if (ghost) {
        const ease = 1 - Math.exp(-GLIDE * dt), { holder, inner, want } = ghost;
        holder.position.lerp(want.pos, ease);
        holder.quaternion.slerp(want.turn, ease);
        holder.scale.setScalar(holder.scale.x + (want.size - holder.scale.x) * ease);
        inner.position.lerp(want.offset, ease);
        if (ghost.back) {
          ghost.back = Math.max(0, ghost.back - dt);
          ghostLight.value = (LIGHT.floating * ghost.back) / BACK;
          if (!ghost.back) drop();
        }
      }
      if (lift) {
        lift.t += dt;
        const k = Math.min(1, lift.t / LIFT.time), up = easeOut(k);
        lift.group.position.y = lift.base + up * LIFT.rise;
        fade.value = (1 - k) ** 1.5 * 1.4;
        if (k >= 1) endLift();
      }
    },
  };
}
