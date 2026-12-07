/* ---------------------------------------------------------------
   The build screen's holograms in the bay:
     rings    a glowing ring on every free socket while he places a
              part (a pad of light inside, a ping spreading out); the
              one the part will snap onto turns gold, and the places
              a lesson says are best glow green. A ring off a
              joint's axis – what goes on it swings, like an arm on a
              servo's horn – wears two small curved arrows along the
              way it swings (swingMark in motion.js)
     ghost    a hologram of the part he is placing: it floats with his
              finger, slides onto a ring when it snaps (showing exactly
              how the part will sit, on a spacer where it would sink
              in), or drifts back to the tray and
              fades when he lets go somewhere else
   (Parts he takes off leave with the assembly show played backwards:
   scenes/assembly.js.) Rings and the ghost ride on the robot (its
   group's own space), so they turn with the turntable.
   Rings share their shapes and materials; the holograms share the
   parts' shapes. Every material is made once, here, and `samples`
   holds one mesh of each so they can be made ready on the GPU before
   they are first needed (no stutter on the first drag).
   --------------------------------------------------------------- */
import { Group, Mesh, Quaternion, Vector3, BoxGeometry, Box3 } from 'three/webgpu';
import { uniform } from 'three/tsl';
import { ring, flatRing, release } from '../gfx/shapes.js';
import { hologram, socketGlow, CYAN, GREEN } from '../gfx/holo.js';
import { disposeRobot } from '../parts/build.js';
import { lookOf } from '../gfx/paint.js';
import { spacerLook } from '../parts/seat.js';
import { swingMark } from './motion.js';

const GOLD = 0xffc247;
const FLOATING = 0.7;                // the ghost's size while it floats with the finger (1 = its real size)
const GLIDE = 24;                    // how quickly the ghost slides to where it should be (per second; higher = snappier)
const LIGHT = { floating: 2.6, snapped: 4.2 };     // how brightly the ghost glows while it floats, and once it has snapped
const BACK = 0.35;                   // seconds the ghost takes to drift back to the tray and fade
const BEST_SIZE = 1.35;              // the rings a lesson calls best are this much bigger (and green: they stand out even on a green robot)
const PING = 1.3;                   // seconds between two pings of the rings
const UP = new Vector3(0, 1, 0);

/** Make the holograms. Returns { samples, rings: { show, hot, hide }, ghost: { hold, float, snap, back, drop }, follow, update }. */
export function createHolograms() {
  const ping = uniform(0), ghostLight = uniform(1);
  const look = {
    cyan: { ring: socketGlow(CYAN, 2.4), pad: socketGlow(CYAN, 0.2), ping: socketGlow(CYAN, ping) },
    gold: { ring: socketGlow(GOLD, 3.4), pad: socketGlow(GOLD, 0.4), ping: socketGlow(GOLD, ping) },
    green: { ring: socketGlow(GREEN, 6), pad: socketGlow(GREEN, 1.4), ping: socketGlow(GREEN, ping) },
  };
  const off = uniform(new Vector3()), none = uniform(0);
  const ghostLook = hologram(none, off, none, ghostLight);

  const rings = new Group(), shown = [];             // the rings on the robot, and per socket { at, ring, pad, ping, mark, best }
  let group = null;                                  // the robot's group the rings and the ghost ride on
  let clock = 0;                                     // seconds, for the pings
  let ghost = null;                                  // the part being placed: { holder, inner, middle, look, spacer, want: { pos, turn, size, offset }, back }
  const scratch = new Vector3();                     // the size a socket's matrix carries (always 1; not used)

  /** Put the rings and the ghost on the robot's (new) group. */
  function follow(built) {
    group = built.group;
    group.add(rings);
    if (ghost) group.add(ghost.holder);
  }

  /** Take the rings away (a swing mark's shape was made for its ring alone: freed). */
  function hide() {
    for (const s of shown) {
      release(s.at);
      if (s.mark) { release(s.mark); s.mark.geometry.dispose(); }
    }
    rings.clear();
    shown.length = 0;
  }

  /** Paint ring i in cyan – green where a lesson says it is the best place – or gold when it is the one the part will snap onto (hot = its index, or -1 for none). */
  function hot(index) {
    shown.forEach((s, i) => {
      const colours = look[i === index ? 'gold' : s.best ? 'green' : 'cyan'];
      s.ring.material = colours.ring; s.pad.material = colours.pad; s.ping.material = colours.ping;
      if (s.mark) s.mark.material = colours.ring;
    });
  }

  /**
   * Show a ring on each socket spot (from socketSpots() in place.js), standing a hair off the surface; a spot that
   * swings also gets its mark. best: the indexes of the spots a lesson says are the best place (their rings glow green).
   */
  function show(spots, best = []) {
    hide();
    spots.forEach((spot, i) => {
      const at = new Group();
      at.position.copy(spot.pos).addScaledVector(spot.normal, 0.04);
      at.quaternion.setFromUnitVectors(UP, spot.normal);
      if (best.includes(i)) at.scale.setScalar(BEST_SIZE);
      const mark = spot.swing ? new Mesh(swingMark(spot, spot.turns), look.cyan.ring) : null;
      const s = { at, ring: ring(spot.radius, 0.06, look.cyan.ring, 48), pad: flatRing(0, spot.radius, look.cyan.pad, 48), ping: flatRing(spot.radius * 0.9, spot.radius, look.cyan.ping, 48), mark, best: best.includes(i) };
      for (const m of [s.ring, s.pad, s.ping, mark]) if (m) { m.castShadow = m.receiveShadow = false; m.raycast = () => {}; }
      at.add(s.ring, s.pad, s.ping);
      rings.add(at);
      if (mark) rings.add(mark);
      shown.push(s);
    });
    hot(-1);
  }

  /** Take the ghost away at once. */
  function drop() {
    if (!ghost) return;
    disposeRobot(ghost.holder);
    ghost = null;
  }

  /** Make every mesh of a part's shapes part of the hologram (its look, no shadows, never under a finger). */
  function holo(mesh) {
    mesh.traverse(o => { if (o.isMesh) { o.material = ghostLook; o.castShadow = o.receiveShadow = false; o.raycast = () => {}; } });
    return mesh;
  }

  /** Start placing part `def`: its hologram appears (floating, small) at `at`, a point in the robot's space. */
  function hold(def, at) {
    drop();
    const look = lookOf(def.paint), mesh = holo(def.build(look)), holder = new Group(), inner = new Group();
    const box = new Box3().setFromObject(mesh), middle = box.getCenter(new Vector3()).negate();
    inner.add(mesh);
    holder.add(inner);
    ghost = { holder, inner, middle, look, spacer: null, want: { pos: at.clone(), turn: new Quaternion(), size: FLOATING, offset: middle.clone() }, back: 0 };
    inner.position.copy(middle);
    holder.position.copy(at);
    holder.scale.setScalar(0.2);
    ghostLight.value = LIGHT.floating;
    group?.add(holder);
  }

  /** Show the spacer the part would sit on under the hologram (seat.spacer from place.js seatOn), or none. */
  function spacerUnder(spacer) {
    const key = spacer ? `${spacer.size}:${spacer.height}` : null;
    if ((ghost.spacer?.name ?? null) === key) return;
    if (ghost.spacer) { release(ghost.spacer); ghost.spacer.removeFromParent(); ghost.spacer = null; }
    if (!spacer) return;
    ghost.spacer = holo(spacerLook(spacer, ghost.look)).translateY(-spacer.height);
    ghost.spacer.name = key;
    ghost.inner.add(ghost.spacer);
  }

  /** The ghost floats (upright, small, its middle at `at`: a point in the robot's space). */
  function float(at) {
    if (!ghost || ghost.back) return;
    spacerUnder(null);
    ghost.want.size = FLOATING;
    ghost.want.pos.copy(at);
    ghost.want.turn.identity();
    ghost.want.offset.copy(ghost.middle);
    ghostLight.value = LIGHT.floating;
  }

  /**
   * The ghost sits exactly where the part would go: seat = { matrix, spacer } from seatOn() in place.js (on its
   * spacer, which shows too, where it would sink in).
   */
  function snap(seat) {
    if (!ghost || ghost.back) return;
    seat.matrix.decompose(ghost.want.pos, ghost.want.turn, scratch);
    spacerUnder(seat.spacer);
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

  // one mesh with each material, so they can be made ready before they are first drawn
  const samples = new Group();
  const tiny = new BoxGeometry(0.01, 0.01, 0.01);
  for (const m of [...Object.values(look.cyan), ...Object.values(look.gold), ghostLook]) samples.add(new Mesh(tiny, m));

  return {
    samples,
    rings: { show, hot, hide },
    ghost: { hold, float, snap, back, drop },
    follow,
    /** True while a ghost drifts back (the picture is then drawn at full speed). */
    get busy() { return !!ghost?.back; },
    /** Every frame: the rings ping, the ghost glides to where it should be (or fades on its way back). */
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
    },
  };
}
