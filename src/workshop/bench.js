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
   A lesson lends the bench its robot (lend(): src/learn/stage.js):
   while it is lent it is the robot on the pad – the screens change it
   as the lesson's step allows, undo works – but nothing of it is
   saved, and lend(null) brings his own robot back as it was. Every
   change and undo asks the lesson gate first (src/learn/allow.js;
   with no lesson everything is allowed).
   --------------------------------------------------------------- */
import { starterRobot } from '../parts/starter.js';
import { keepRobot } from './repaint.js';
import { createHistory } from './edit.js';
import { fillSides } from '../parts/drive.js';
import { freshId } from './garage.js';
import { diary } from '../core/diary.js';
import { allow } from '../learn/allow.js';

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
  /** @type {SavedRobot | null} */
  let lent = null;                         // a lesson's robot on the pad instead of his (never saved), or null

  /**
   * The robot on the pad: a lent one, or his robot as saved – the first in the save, or the ready car. The same robot
   * is always the same object.
   */
  const robot = () => lent ?? game.state.robots[0] ?? (readyCar ??= starterRobot());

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

  /**
   * Save his robot with `what` changed (its name or personality: not changes of its parts, so not for undo). A lent
   * robot keeps its own (Hannes's); returns false then.
   * @param {Partial<SavedRobot>} what
   */
  function keep(what) {
    if (lent) return false;
    keepRobot(game.state.robots, { ...robot(), ...what }, freshId);
    game.persist();
    return true;
  }

  return /** @satisfies {Sealed} */ ({
    /** The robot on the pad: his robot as saved (plain data, see src/parts/robot.js), or a lent one. */
    get robot() { return robot(); },
    /** True while a lesson's robot is lent to the pad. */
    get lent() { return lent !== null; },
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
     * they are gone (a skip, or any other change, builds it at once) – then the `added` ones fly in (a swap: the old
     * part leaves, the new one comes under the same number, and what sat on it waits in its place). onDone() runs when the show is over (at once
     * without one). Nothing happens when `next` is the robot already there (a change that wasn't possible) – or when
     * the lesson gate doesn't allow this change now (src/learn/allow.js: a lesson step lets only its own change through).
     * The robot kept has its wheel sides' wires written down (fillSides: what has power stays the same, so the gate
     * asks about the change he made; an old half-wired side is filled the first time he changes that robot).
     * Returns the show ({ skip() … }) or null.
     * @param {SavedRobot} next
     * @param {{ added?: number[], removed?: number[], onDone?: () => void }} [options]
     */
    change(next, { added = [], removed = [], onDone } = {}) {
      if (next === robot() || !allow.edit(robot(), next)) return null;
      next = fillSides(next);
      history.remember(robot());
      diary.change(robot(), next);         // the play diary: parts on and off, wires, paint
      if (lent) lent = next;               // a lent robot is changed, never saved
      else {
        keepRobot(game.state.robots, next, freshId);
        game.persist();
      }
      if (!removed.length) return rebuild('change', added, onDone);
      const show = leaving = shop.assemble(built, {
        parts: removed, reverse: true, calm: calm(),
        onDone: () => { if (leaving === show) rebuild('change', added, onDone); },
      });
      return show;
    },

    /**
     * Lock in the changes made so far: undo can't take them back any more (he left the room he made them in, see
     * src/ui/modes.js). Undo is for this session only: nothing of it is saved.
     */
    lock() { history.clear(); },

    /** Undo the last change (the robot keeps its id, its name and its personality), when the gate lets undo be used. Returns true if there was one. */
    undo() {
      if (!allow.button('undo')) return false;
      const before = history.undo();
      if (!before) return false;
      if (lent) lent = before;
      else {
        const { id, name, personality } = robot();
        game.state.robots[0] = { ...before, id, name, ...(personality && { personality }) };
        game.persist();
      }
      rebuild('undo');
      return true;
    },

    /** Give his robot a new name (saved; nothing to build again, and not a change undo takes back; a lent robot keeps its own). @param {string} name */
    rename(name) { keep({ name }); },

    /**
     * Give his robot a personality (a key of PERSONALITIES, src/parts/personality.js): saved like its name – nothing to
     * build again, not a change undo takes back; a lent robot keeps its own. The robot on the pad answers at once in
     * character (src/gfx/character.js).
     * @param {string} personality
     */
    characterise(personality) {
      if (keep({ personality })) shop.character?.set(personality, true, calm());
    },

    /**
     * Another robot is first in the save now (the garage put it there): undo forgets the last robot's changes, and
     * the new one is put together on the pad with the whole assembly show – whole, it bows, in its own way (its
     * personality's bow). Returns the show.
     * @param {() => void} [onDone]
     */
    bring(onDone) {
      history.clear();
      lent = null;
      return rebuild('show', null, () => {
        shop.character?.bow(calm());
        onDone?.();
      });
    },

    /**
     * Put a lesson's robot on the pad instead of his (lent: changed like his, never saved), or – with null – his own
     * robot back, as it was. Undo starts afresh; the robot just appears (the lesson covers the change with the wipe).
     * @param {SavedRobot | null} robot
     */
    lend(robot) {
      lent = robot;
      history.clear();
      rebuild('show');
    },

    /** Call fn(built, why) every time the robot on the pad is built again (why: 'change', 'undo' or 'show'). @param {(built: Built, why: Rebuilt) => void} fn */
    onChange(fn) { listeners.push(fn); },
  });
}
