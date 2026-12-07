// @ts-check
/* ---------------------------------------------------------------
   The lesson seesaw (Vegasaltið) in the test drive: its glue. The
   beam's physics (src/sim/seesaw.js), its picture (seesaw.js) and its
   buttons (src/ui/seesaw.js) as one thing the test drive asks to
   - teach(spec): a lesson's seesaw is out for this visit (or none:
     null) – the picture and the buttons are made for its number of
     seats;
   - sync(w): the beam is in the physics world `w` exactly while a
     lesson wants it (a new world – "start again" – puts it back with
     Hannes's crates; forget() says the old world is gone);
   - step(): after every physics step – the beam's own sums, a clunk as
     it comes to rest at its stop, sparkles as it holds level;
   - frame(dt): the picture follows the physics, the buttons follow the
     picture on the screen.
   A tap on a seat or on "Stoðir burt!" only counts while the lesson
   gate has it awake (src/learn/allow.js).
   --------------------------------------------------------------- */
import { Vector3 } from 'three/webgpu';
import { addSeesaw, SEESAW } from '../sim/seesaw.js';
import { createSeesawLooks } from './seesaw.js';
import { createSeesawUI } from '../ui/seesaw.js';
import { allow } from '../learn/allow.js';
import { play } from '../core/sound.js';
import { feel } from '../core/feel.js';

/**
 * Make the seesaw's glue for the hall. hall = the hall (its scene, LAYOUT.balance), root = the hall's button layer,
 * toScreen(point, out) = the screen spot of a world point (or null: behind the camera).
 * @param {{ hall: any, root: HTMLElement, toScreen: (p: Vector3, out: { x: number, y: number }) => ({ x: number, y: number } | null) }} options
 */
export function createSeesawRun({ hall, root, toScreen }) {
  /** @type {LessonSeesaw | null} */
  let spec = null;
  /** @type {ReturnType<typeof addSeesaw> | null} */
  let sim = null;
  /** @type {ReturnType<typeof createSeesawLooks> | null} */
  let looks = null;
  /** @type {Record<string, SeatSpot>} */
  let spots = {};
  const sides = /** @type {const} */ (['left', 'right']);
  const p = new Vector3(), q = new Vector3(), a = { x: 0, y: 0 }, b = { x: 0, y: 0 };
  const SIDEWAYS = 0.75;                 // a crate's height on the screen, as much of its height over the floor as the camera looks down on it

  const ui = createSeesawUI(root, {
    /** A tap on a seat's tile (a crate goes on) or its crates (one comes off), if the gate has the seats awake. */
    onSeat(side, seat, put) {
      if (!sim || !allow.button('seats')) return;
      if (put ? sim.add(side, seat) : sim.take(side, seat)) { play(put ? 'pop' : 'blip'); feel('snap'); }
    },
    /** A tap on "Stoðir burt!", if the gate has it awake. */
    onOut() {
      if (!sim || !allow.button('supports')) return;
      if (sim.out()) { play('clunk'); feel('snap'); }
    },
  });

  /** Take the picture away (the visit changed or ended). */
  function clear() {
    if (looks) { hall.scene.remove(looks.group); looks.dispose(); }
    looks = null;
    ui.hide();
  }

  return {
    /** The beam's physics now (null when none is out). */
    get sim() { return sim; },
    /** The picture's meshes (made ready with the hall). */
    get meshes() { return looks?.meshes ?? []; },

    /** This visit's lesson seesaw (`null`: none): its picture and buttons are made. @param {LessonSeesaw | null} next */
    teach(next) {
      clear();
      spec = next;
      if (!spec) return;
      looks = createSeesawLooks(hall.balance, spec);
      hall.scene.add(looks.group);
      looks.show(true);
      ui.show(spec.seats);
      ui.seats(spec.free);
      spots = {};
      for (const side of sides) for (let seat = 1; seat <= spec.seats; seat++) spots[ui.key(side, seat)] = { on: false, x: 0, y: 0, w: 0, crates: { on: false, h: 0 } };
    },

    /** The beam is in physics world `w` while a lesson wants it, and only then. @param {{ RAPIER: any, world: any }} w */
    sync(w) {
      if (spec && !sim) sim = addSeesaw(w, hall.balance, spec);
      else if (!spec && sim) { sim.remove(); sim = null; }
    },

    /** The physics world was made again (the old one with the beam is gone). */
    forget() { sim = null; },

    /** After every physics step: the beam's sums, a clunk as it comes to rest at its stop, sparkles as it holds level. */
    step() {
      if (!sim || !looks) return;
      sim.step();
      if (sim.rest === 1) { play('clunk', 1); feel('bump'); }
      if (sim.level === SEESAW.seconds) looks.celebrate();                 // (the lesson's own done sound plays too)
    },

    /** Every frame: the picture follows the physics, the buttons follow the picture. @param {number} dt */
    frame(dt) {
      if (!sim || !looks || !spec) return;
      looks.set(sim, dt);
      looks.update(dt);
      ui.ready(sim.phase === 'held');
      // how wide a seat is on the screen, and so how tall a crate (seat 1 to seat 2 on the right side)
      const one = toScreen(looks.seat('right', 1, p), a), two = spec.seats > 1 ? toScreen(looks.seat('right', 2, q), b) : null;
      const step = one && two ? Math.hypot(one.x - two.x, one.y - two.y) : 60, px = step / SEESAW.step;
      for (const side of sides) for (let seat = 1; seat <= spec.seats; seat++) {
        const k = ui.key(side, seat), spot = spots[k], n = sim.crates[side][seat];
        const tile = toScreen(looks.seat(side, seat, p), a);
        spot.on = !!tile;
        if (tile) Object.assign(spot, { x: tile.x, y: tile.y, w: step });
        Object.assign(spot.crates, { on: n > 0, h: n * SEESAW.crate[1] * px * SIDEWAYS + 16 });
      }
      ui.place(spots);
    },

    /** Take the picture and the buttons away for good. */
    dispose() {
      clear();
      ui.remove();
    },
  };
}
