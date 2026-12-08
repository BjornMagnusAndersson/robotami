// @ts-check
/* ---------------------------------------------------------------
   A swig of oil in the ring's corner (IDEAS "A swig of oil in the
   corner"): before a fight's first round (at the end of the entrance,
   or after "Aftur!") and in every corner break, Hannes's crane swings
   the oil can in over the ropes to his robot (src/scenes/ring.js
   stage.oil, src/scenes/oilcan.js). The robot tips its head back and
   drinks in its own way (its personality's swig move,
   src/gfx/character.js MOVES: gulp, sneak, chug, sip) – glug, glug, a
   stream of gold drops at every swallow – and its lights glow gold
   (its core ring, its eyes, an eye screen), its eyes happy; then its
   little flourish: Kátur burps a puff of steam, Feiminn peeks back,
   Montinn flexes, Syfjaður nods off and wakes with a start. About
   three seconds; a tap skips it with the break.
   The can pours onto the robot's head (its highest eyes: a brain's or
   an eye screen's); with something on its head (a wheel on the head!)
   onto that, right over its eyes; a robot with no eyes at all gets it
   poured over the top of its main body.
   Purely a picture: it moves the drawn robot (its character) and the
   can, colours its own lights and plays sounds. It never touches the
   physics, so a fight plays the same with or without it
   (tools/test/swig.test.mjs).
   --------------------------------------------------------------- */
import { Box3, Raycaster, Vector3 } from 'three/webgpu';
import { play } from '../core/sound.js';
import { MOVES } from '../gfx/character.js';
import { span, smooth } from '../core/ease.js';

// the swig (seconds): the can comes in this long before the robot starts drinking (its move's t = 0); the can tips
// over `tip` before its move's pour starts and back over `untip` after it, and goes back up `leave` after that; the
// gold glow (it is all gold half way through the pouring) fades over `fade` after the move; its colour (a gem of
// src/gfx/paint.js); a new stream of drops falls from the spout every `drops` seconds while it pours
export const SWIG = { come: 0.6, tip: 0.15, untip: 0.2, leave: 0.1, fade: 0.8, colour: 'amber', drops: 0.2 };
// where the can pours: this high over the robot's head (or what is on it, or its body's top)
const POUR = { over: 1.5 };
const UP = new Vector3(0, 1, 0), DOWN = new Vector3(0, -1, 0);

/**
 * The swig of a robot in the ring: ring = the ring (its stage's oil can, its drip and steam), robot = { built, character,
 * who } (a fighter of src/scenes/fight.js: its personality's swig move), lights = its own lights (src/gfx/eyeglow.js),
 * calm() = motion is calm (no moves: only the can, the glow and the face). Returns { start(eye), stop(), update(dt),
 * where(out), playing } – update every frame; start with the camera's place (the can is seen from the side).
 * @param {{ ring: any, robot: { built: Built, character: any, who: any }, lights: ReturnType<typeof import('../gfx/eyeglow.js').createRobotLights>, calm: () => boolean }} options
 */
export function createSwig({ ring, robot, lights, calm }) {
  const { built, character } = robot;
  const box = new Box3(), at = new Vector3(), offset = new Vector3(), side = new Vector3(), pour = new Vector3(), down = new Vector3(), ray = new Raycaster();
  let anchor = built.bodies[0].node;                     // what the can pours onto (its head, or its main body)
  let eyes = anchor;                                     // what the camera looks at: its highest eyes, or its main body
  // its move, seconds into the swig (−1: none playing), how gold its lights are (0–1), what has happened, the can's way
  let move = MOVES[robot.who.swig], t = -1, glow = 0, done = new Set(), yaw = 0;
  let poured = -Infinity;                                // the move's second the last drops fell at

  /** The point the can's spout pours from now (into `pour`): over the robot's head, or over the top of its body. */
  function spout() {
    return anchor.getWorldPosition(pour).add(offset).addScaledVector(UP, POUR.over);
  }

  /** The part a drawn piece belongs to (its node, with its number in userData.n), or null. */
  function partOf(o) {
    while (o && !o.userData.n) o = o.parent;
    return o;
  }

  /** The first thing of the robot seen looking straight down onto point p from over it (a ray's hit), or undefined. */
  function topAt(p) {
    ray.set(down.set(p.x, box.max.y + 1, p.z), DOWN);
    return ray.intersectObject(built.group, true).find(h => partOf(h.object));
  }

  /**
   * Where it drinks: on the top of its head over its highest eyes – or, with something else sitting on the middle of its
   * head, on that – or, with no eyes, on the top of its main body. The can follows that spot as the robot moves (anchor +
   * offset).
   */
  function aim() {
    built.group.updateWorldMatrix(true, true);
    box.setFromObject(built.group);
    let head = null, y = -Infinity;
    built.group.traverse(o => {
      if (o.name !== 'eyes' && o.name !== 'eyeScreen') return;
      const h = o.getWorldPosition(at).y;
      if (h > y) { head = o; y = h; }
    });
    offset.set(0, 0, 0);
    eyes = head ?? built.bodies[0].node;
    if (head) {
      const part = partOf(head), on = topAt(part.getWorldPosition(at));
      if (on && partOf(on.object) !== part && on.point.y > at.y) {     // (a wheel on its head: onto the wheel)
        anchor = part;
        offset.y = on.point.y - at.y;
        return;
      }
      anchor = head;
      offset.y = Math.max(0, (topAt(head.getWorldPosition(at))?.point.y ?? at.y) - at.y);
      return;
    }
    anchor = built.bodies[0].node;
    box.setFromObject(anchor);                           // (its main body's own top)
    box.getCenter(offset).setY(box.max.y).sub(anchor.getWorldPosition(at));
  }

  /** Once, at second `when` of the swig: true the first time it is asked at or after then. */
  function once(key, when) {
    if (t < when || done.has(key)) return false;
    done.add(key);
    return true;
  }

  return /** @satisfies {Sealed} */ ({
    /** True while the swig plays (the can, the drinking, the flourish). */
    get playing() { return t >= 0; },
    /**
     * Where the can will pour on his robot as it stands now (into `out`): over its head (see aim) – the camera looks there.
     * @param {Vector3} out
     */
    where(out) {
      aim();
      return out.copy(spout());
    },
    /**
     * Where its face is (into `out`): its highest eyes, or the middle of its main body when it has none; the camera
     * looks between this and the can's spout (see where).
     * @param {Vector3} out
     */
    face(out) {
      aim();
      return eyes.getWorldPosition(out);
    },
    /**
     * Start the swig, with the camera at `eye`: the can swings in beside his robot's head, its spout towards it as seen
     * from the camera (the can on the side away from the ring's middle).
     * @param {Vector3} eye
     */
    start(eye) {
      move = MOVES[robot.who.swig];
      t = 0;
      done = new Set();
      poured = -Infinity;
      aim();
      const p = spout();
      side.set(p.x - eye.x, 0, p.z - eye.z);
      side.set(-side.z, 0, side.x).normalize();          // (across the view …)
      if (side.x * p.x + side.z * p.z > 0) side.negate(); // (… the can itself further out than the spout)
      yaw = Math.atan2(-side.z, side.x);
      ring.stage.oil(p, 0, yaw);
      play('whoosh', 0.35);
    },
    /** He tapped past it: the can goes back up, the robot stops drinking, the glow fades. */
    stop() {
      if (t < 0) return;
      t = -1;
      ring.stage.oil(null);
      character.stop();
    },
    /** Every frame (dt seconds): the can follows the head and pours, the glugs, the drops, the glow, the flourish. */
    update(dt) {
      if (t < 0) {
        if (glow > 0) lights.warm(SWIG.colour, smooth(glow = Math.max(0, glow - dt / SWIG.fade)));
        return;
      }
      t += dt;
      const m = t - SWIG.come, [from, to] = move.pour;
      if (once('drink', SWIG.come)) character.act(robot.who.swig, calm());
      const p = spout();
      if (m < to + SWIG.untip + SWIG.leave) ring.stage.oil(p, smooth(span(m, from - SWIG.tip, from)) * (1 - smooth(span(m, to, to + SWIG.untip))), yaw);
      else if (once('leave', SWIG.come + to + SWIG.untip + SWIG.leave)) ring.stage.oil(null);
      move.glugs.forEach((g, i) => { if (once(`glug${i}`, SWIG.come + g)) play('glug', 0.7); });
      if (m >= from && m < to && m >= poured + SWIG.drops) {   // (a stream of gold drops while it pours)
        poured = m;
        ring.fx.drip(p);
      }
      if (once('happy', SWIG.come + to)) character.mood('happy', 1.8);
      if (move.puff !== undefined && once('puff', SWIG.come + move.puff)) ring.fx.steam(at.copy(p).addScaledVector(UP, 0.6 - POUR.over));   // (out of the top of its head)
      glow = Math.max(glow, span(m, from, (from + to) / 2));
      lights.warm(SWIG.colour, smooth(glow));
      if (m >= move.len) t = -1;
    },
  });
}
