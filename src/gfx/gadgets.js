// @ts-check
/* ---------------------------------------------------------------
   What a robot's gadgets blow out in the test hall: the puffs of air
   from its boosters while they push (src/sim/boost.js says when), and
   the soap bubbles from its bubble blowers while they have power.
   Both are puffs (src/gfx/puffs.js) let go at the nozzle where the
   robot is drawn right now, and left behind in the hall as it drives.
   Purely a picture, with its own random numbers: it never touches the
   physics, and the physics never waits for it.
   The two kinds of puff are made once for the whole game and used
   again by every test drive (nothing is built or freed per robot).
   --------------------------------------------------------------- */
import { Group, Vector3 } from 'three/webgpu';
import { createRng } from '../core/rng.js';
import { release } from './shapes.js';
import { nozzleOn } from '../parts/build.js';
import { createAir, createBubbles } from './puffs.js';

// puffs a second from one nozzle, how fast they set off (units/s) and how much each strays from the nozzle's way
const AIR = { rate: 80, speed: 17, stray: 3 };
const SOAP = { rate: 5, speed: 2.6, stray: 1.3 };
let air = null, soap = null;                             // the two kinds of puff (made the first time a robot needs them)

/**
 * The gadgets' puffs for a built robot. jets = its boosters (createBoosters().jets: nozzles with a `firing` flag).
 * Returns { group, update(dt, powered), dispose() }: add group to the scene; update every frame, after the robot is
 * drawn where it is (gains = how well each part works on its power: a Map of part number → gain, or null for all fully).
 * @param {Built} built
 * @param {(ReturnType<typeof nozzleOn> & { firing: boolean })[]} jets
 */
export function createGadgets(built, jets) {
  const blowers = built.parts.filter(p => p.def.blower).map(p => nozzleOn(built, p, p.def.blower));
  const group = new Group(), rng = createRng('gadgets'), at = new Vector3(), push = new Vector3();
  const due = new Map([...jets, ...blowers].map(nozzle => [nozzle, 0]));      // per nozzle: puffs it owes (a fraction)
  if (jets.length) group.add((air ??= createAir()).sprite);
  if (blowers.length) group.add((soap ??= createBubbles()).sprite);
  for (const puffs of [air, soap]) puffs?.clear();

  /** Let go the puffs a nozzle owes after dt more seconds of blowing: each from its mouth, on its way with a little stray. */
  function blow(puffs, nozzle, { rate, speed, stray }, dt) {
    let owed = due.get(nozzle) + rate * dt;
    if (owed >= 1) {
      nozzle.node.updateWorldMatrix(true, false);
      at.copy(nozzle.at).applyMatrix4(nozzle.node.matrixWorld);
    }
    for (; owed >= 1; owed--) {
      push.copy(nozzle.dir).transformDirection(nozzle.node.matrixWorld).multiplyScalar(speed);
      push.x += rng.range(-stray, stray); push.y += rng.range(-stray, stray); push.z += rng.range(-stray, stray);
      puffs.emit(at, push, rng.next());
    }
    due.set(nozzle, owed);
  }

  return {
    group,
    /** Every frame: the boosters that push blow air, the blowers with power blow bubbles, and all puffs live on. */
    update(dt, gains) {
      for (const jet of jets) if (jet.firing) blow(air, jet, AIR, dt);
      for (const blower of blowers) if (!gains || gains.get(blower.n) > 0) blow(soap, blower, SOAP, dt);
      if (jets.length) air.update(dt);
      if (blowers.length) soap.update(dt);
    },
    /** The test drive is over: the puffs leave the scene (they are kept for the next robot). */
    dispose() {
      group.removeFromParent();
      release(group);
      group.clear();
    },
  };
}
