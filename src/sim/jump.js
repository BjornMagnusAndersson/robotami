// @ts-check
/* ---------------------------------------------------------------
   The jump watch (LEARNING.md chapter 7, Tunglstökk): how far a robot
   flew off the jump ramp, and whether it landed on its wheels. Pure
   and deterministic, like the tape (src/sim/measure.js): it reads the
   hall's look after every physics step (src/learn/look.js – where the
   main body and the front are, how upright it stands and how high its
   lowest piece is over the ground under it, `air`) and counts physics
   steps.
   - A jump begins when every piece of the robot has been off the
     ground (air over JUMP.air) for JUMP.min steps in a row – a bump
     is not a jump – having left the ground by the ramp's lip (the far
     edge of its flat top, `lip`); a hop anywhere else isn't measured.
   - It lands on the first step something of it touches the ground
     again: how far past the lip its front came down, straight along
     the ramp, is the jump (in units and whole squares, as he would
     count them on the tape lying from the lip); the steps in the air
     are its air time. (Measured from the lip, not from where it left
     the ground: a slow robot tips off the lip and drops down the steep
     side – on Earth it barely flies, but it still lands a little way
     on.)
   - Then it settles (stands still for JUMP.rest steps, or JUMP.settle
     steps have gone by – a robot on its side may rock a long time):
     on its wheels or not is the answer.
   The lesson check (src/learn/checks.js jumped) and the tape he sees
   lie out (src/scenes/measure.js) use this same one.
   --------------------------------------------------------------- */
import { SQUARE, stillness } from './measure.js';

export const JUMP = {
  air: 0.1,                              // every piece this far over the ground (units): in the air
  min: 10,                               // …for this many steps in a row: a jump (1/6 s – a bump over a crack is not one)
  rest: 30,                              // landed, then still this many steps (½ s): settled
  settle: 150,                           // …or this many steps after landing, still or not (2½ s)
  upright: 0.82,                         // standing at least this upright once settled: on its wheels (35°, as the lesson checks count standing)
  near: [4, 2],                          // a jump off the ramp leaves the ground within this far past its lip and this far before it (units)
};

/**
 * A jump watch for the ramp whose lip is `lip` ({ z – the line across the hall at its far edge, x: [from, to] – its
 * ends; it is jumped off towards −Z }; LAYOUT.kicker.lip) – see the top: { see(look) – one physics step; returns 'off'
 * on the step a jump is counted (it has been in the air JUMP.min steps), 'land' on the step it touches down, 'done' on
 * the step it has settled, else '' – reset(), and the last jump's from (the spot on the lip straight behind where it
 * landed), to (where its front came down; both { x, z }), units, squares, steps (in the air), upright (on its wheels
 * once settled), state ('ground' | 'air' | 'landed' | 'away' – flying, but not off the ramp) }.
 * @param {{ z: number, x: number[] }} lip
 */
export function createJump(lip) {
  const still = stillness();
  const j = { state: 'ground', up: 0, since: 0, off: { x: 0, z: 0 }, from: { x: 0, z: 0 }, to: { x: 0, z: 0 }, units: 0, squares: 0, steps: 0, upright: false };
  /** True when the robot left the ground at `at` ({ x, z }: its main body) by the ramp's lip. */
  const byLip = at => at.x >= lip.x[0] && at.x <= lip.x[1] && at.z <= lip.z + JUMP.near[1] && at.z >= lip.z - JUMP.near[0];
  return {
    /** Start again: on the ground, nothing measured. */
    reset() { still.reset(); Object.assign(j, { state: 'ground', up: 0, since: 0, units: 0, squares: 0, steps: 0, upright: false }); },
    /** One physics step's look. @param {HallLook} look */
    see(look) {
      const off = look.air > JUMP.air;
      if (j.state === 'ground' || j.state === 'away') {
        if (!off) { Object.assign(j, { state: 'ground', up: 0 }); return ''; }
        if (j.state === 'away') return '';
        if (!j.up++) j.off = { x: look.x, z: look.z };
        if (j.up < JUMP.min) return '';
        if (!byLip(j.off)) { j.state = 'away'; return ''; }
        Object.assign(j, { state: 'air', steps: j.up });
        return 'off';
      }
      if (j.state === 'air') {
        if (off) { j.steps++; return ''; }
        j.to = { x: look.fx, z: look.fz };
        j.from = { x: look.fx, z: lip.z };
        j.units = Math.max(0, lip.z - look.fz);
        j.squares = Math.floor(j.units / SQUARE);
        Object.assign(j, { state: 'landed', since: 0 });
        still.reset();
        return 'land';
      }
      if (still.see(look) < JUMP.rest && ++j.since < JUMP.settle) return '';
      Object.assign(j, { state: 'ground', up: 0, upright: look.up >= JUMP.upright });
      return 'done';
    },
    get state() { return j.state; },
    get from() { return j.from; },
    get to() { return j.to; },
    get units() { return j.units; },
    get squares() { return j.squares; },
    get steps() { return j.steps; },
    get upright() { return j.upright; },
  };
}
