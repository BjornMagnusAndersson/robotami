// @ts-check
/* ---------------------------------------------------------------
   The workbench: his robot on the assembly pad, and the one way to
   change it. Every workshop screen (paint, build, wires) changes the
   robot through change(): it remembers the old robot for undo, writes
   the new one into the save, builds it on the pad again (playing the
   assembly show for parts that were just added; parts taken off first
   leave with the show played backwards, on the robot as it was) and
   tells everyone who listens (onChange), so markers and panels follow.
   His robot is the first in the save – or the ready starter robot
   until he has changed anything; the first change saves it under an
   id of its own. The garage (src/workshop/garage.js) brings another
   robot first in the save and calls bring() to put it on the pad.
   --------------------------------------------------------------- */
import { starterRobot } from '../parts/starter.js';
import { keepRobot } from './repaint.js';
import { createHistory } from './edit.js';
import { freshId } from './garage.js';
import { diary } from '../core/diary.js';

/**
 * Make the workbench. game: { state, persist() }; shop: the shop scene (showRobot, assemble); calm(): true when
 * motion should be calm. Returns the bench (see the comments on each member).
 * @param {{ game: Game, shop: Shop, calm: () => boolean }} options
 */
export function createBench({ game, shop, calm }) {
  const history = createHistory();
  /** @type {((built: Built, why: Rebuilt) => void)[]} */
  const listeners = [];                    // who wants to hear when the robot on the pad is built again (onChange)
  /** @type {SavedRobot} */
  let readyCar = null;                     // the starter robot's data, made once (the same object every time)
  /** @type {Built} */
  let built = null;                        // the robot on the pad, as buildRobot() made it
  let leaving = null;                      // the show taking parts off the robot on the pad: it is built again after it

  /** His robot as saved: the first in the save, or the ready car. The same robot is always the same object. */
  const robot = () => game.state.robots[0] ?? (readyCar ??= starterRobot());

  /**
   * Build the robot on the pad again – why: 'change' (his edit), 'undo', or 'show' (put on the pad) – and tell the
   * listeners. `added` parts (numbers) arrive with the assembly show – all of them when it is null. Returns the show
   * (or null).
   * @param {Rebuilt} why
   * @param {number[] | null} [added]
   * @param {() => void} [onDone]
   */
  function rebuild(why, added = [], onDone) {
    leaving = null;                        // (a take-off show still on is ended by showRobot: this build replaces it)
    built = shop.showRobot(robot());
    const show = added === null || added.length ? shop.assemble(built, { parts: added, calm: calm(), onDone }) : null;
    if (!show) onDone?.();
    for (const fn of listeners) fn(built, why);
    return show;
  }

  return /** @satisfies {Sealed} */ ({
    /** His robot as saved (plain data, see src/parts/robot.js). */
    get robot() { return robot(); },
    /** The robot on the pad as built: { robot (cleaned), group, parts, bodies } (see src/parts/build.js). */
    get built() { return built; },
    /** True when there is a change to undo. */
    get canUndo() { return history.canUndo; },

    /** Put his robot on the pad (at the start). Returns what was built. */
    show() { rebuild('show'); return built; },

    /**
     * Change his robot to `next` (made by the functions in edit.js or repaint.js from bench.robot). The old one is
     * kept for undo, the new one saved and built; parts numbered in `added` fly in with the assembly show; parts
     * numbered in `removed` (taken off) first fly away with the show played backwards, and the robot is built when
     * they are gone (a skip, or any other change, builds it at once). onDone() runs when the show is over (at once
     * without one). Nothing happens when `next` is the robot already there (a change that wasn't possible).
     * Returns the show ({ skip() … }) or null.
     * @param {SavedRobot} next
     * @param {{ added?: number[], removed?: number[], onDone?: () => void }} [options]
     */
    change(next, { added = [], removed = [], onDone } = {}) {
      if (next === robot()) return null;
      history.remember(robot());
      diary.change(robot(), next);         // the play diary: parts on and off, wires, paint
      keepRobot(game.state.robots, next, freshId);
      game.persist();
      if (!removed.length) return rebuild('change', added, onDone);
      const show = leaving = shop.assemble(built, {
        parts: removed, reverse: true, calm: calm(),
        onDone: () => { if (leaving === show) rebuild('change', [], onDone); },
      });
      return show;
    },

    /**
     * Lock in the changes made so far: undo can't take them back any more (he left the room he made them in, see
     * src/ui/modes.js). Undo is for this session only: nothing of it is saved.
     */
    lock() { history.clear(); },

    /** Undo the last change (the robot keeps its id and its name). Returns true if there was one. */
    undo() {
      const before = history.undo();
      if (!before) return false;
      game.state.robots[0] = { ...before, id: robot().id, name: robot().name };
      game.persist();
      rebuild('undo');
      return true;
    },

    /** Give his robot a new name (saved; nothing to build again, and not a change undo takes back). @param {string} name */
    rename(name) {
      keepRobot(game.state.robots, { ...robot(), name }, freshId);
      game.persist();
    },

    /**
     * Another robot is first in the save now (the garage put it there): undo forgets the last robot's changes, and
     * the new one is put together on the pad with the whole assembly show. Returns the show.
     * @param {() => void} [onDone]
     */
    bring(onDone) {
      history.clear();
      return rebuild('show', null, onDone);
    },

    /** Call fn(built, why) every time the robot on the pad is built again (why: 'change', 'undo' or 'show'). @param {(built: Built, why: Rebuilt) => void} fn */
    onChange(fn) { listeners.push(fn); },
  });
}
