// @ts-check
/* ---------------------------------------------------------------
   The fight brain's tactics as data (FIGHTS.md §3.4, the catalogue):
   each says what build it needs (a claw, a flipper …: src/arena/
   read.js), how good it is right now (a score, 0 to about 1.5, from
   what the robot sees) and what to do while it runs (`act`: the same
   buttons a player has – drive, arm up/down with the servo picked,
   claw open/close, boost, horn – written into the brain's order).
   A tactic that has done what it came for, or given up, says so
   (done: 'ok' or 'miss'); a missed one is tried less for a while.
     centre  back to the middle, facing the other robot
     push    drive at it and shove it towards the nearest edge
     flank   swing round to its side, then push it sideways
     bait    (the matador) it charges at me near the edge: wait for it,
             step aside at the last moment, so it flies past
     guard   near the edge with it facing me: turn to face it and meet
             it head on, a flipper held up as a shield
     grab    (grab, lift and drag) lower the arm, open the claw (its
             tell), come at it so the claw's mouth meets it, close;
             once held, lift a little, swing it round until the edge
             is beyond it and drive it there
     flip    lower the flipper plate (its tell: a ramp in front) and
             drive under it, snap the plate up once it is on it and
             push on behind the plate; again after it has re-armed.
             It reads the other robot's build: a Brynja wedge on the
             front facing it can't be got under (it likes flipping
             less then), and snaps that tipped nothing are a miss –
             tried less for a while (FIGHTS.md §3.3)
     spin    (hit and run) the spinner on: a glancing pass at its
             side; after a hit back off – if there is room behind and
             it isn't coming on – and again
     dash    (boost slam) line it up from afar, back up a little
             (its tell), then boost and ram it
   The words he may see for each are in src/text/is.js (T.fight.
   tactics). Every tactic needs driven wheels except guard (a robot
   that can't drive still turns its best side); the brain's reflexes
   (src/arena/brain.js) come before any of these.
   --------------------------------------------------------------- */

import { TOP } from './ring.js';

/** -1 … 1: a number held inside the range. */
export const clamp = (v, lo = -1, hi = 1) => Math.max(lo, Math.min(hi, v));
/** An angle brought into −π … π. */
export const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
/** A soft step from 0 (at a) to 1 (at b), in either direction. */
export const ramp = (v, a, b) => clamp((v - a) / (b - a), 0, 1);

// braking for the edge: a robot going out faster than `min` units/s slows by about `decel` units/s² when its wheels push
// against its speed (measured: ≈ 10 → 2 units/s in half a second)
const BRAKE = { min: 1.5, decel: 15 };
const TURN_GAIN = 1.8;           // how hard it turns for each radian it faces away from where it wants to go
// the matador: it comes on at least `closing` units/s from within `far` units; at `near` units (and a bit more the faster
// it comes: `lead` s of its speed) it steps `side` units aside for `ticks` steps
const BAIT = { closing: 3, far: 16, near: 5.5, lead: 0.25, side: 6, ticks: 40 };
// a grab: further than `open` units it comes on slowly while its claw is higher than `low` over the canvas (the arm
// comes down first), closes within `close` of it, squeezes for `squeeze` steps, lifts by `lift` (radians) once it holds,
// swings it round until it is within `swing` radians of straight on to the edge, and gives up after `give` steps
const GRAB = { drag: 0.6, open: 7, low: 1.5, close: 0.35, squeeze: 45, lift: 0.45, swing: 0.5, give: 420 };
// a flip: the plate goes down within `lower` units (a ramp to the floor in front of it), fires once the other robot has
// driven up onto it (within `on` units of the plate's middle), re-arms for `rearm` steps, at most `shots` times, and it
// gives up after `give` steps; it counts as done well when a snap tipped the other robot at least to `tipped` (its up);
// facing a Brynja front (the other robot facing it at least `faces`) it scores `shielded` times as much
const FLIP = { lower: 14, on: 0.5, rearm: 60, shots: 3, give: 420, tipped: 0.85, faces: 0.6, shielded: 0.5 };
// a spinner pass: aim `side` units beside it; after a hit back off for `away` steps – only with `room` units behind it
// and the other robot not coming on (else it keeps pressing, the rotor on it); done after `passes`, gives up after `give`
const SPIN = { side: 0.6, away: 30, room: 5, passes: 3, give: 480 };
// a dash: from `near` to `far` units apart (middle to middle: touching is ≈ 5.5) it lines up this straight (cosine),
// backs up for `rev` steps and rams for at most `ram`
const DASH = { near: 7, far: 20, rev: 12, ram: 45, face: 0.97 };

/**
 * Drive towards the point (x, z) at `throttle` (0–1): turn to face it, and drive only while facing it roughly.
 * @param {Mind} m
 * @param {number} x
 * @param {number} z
 * @param {number} throttle
 */
export function toward(m, x, z, throttle) {
  const { me, order } = m, err = wrap(Math.atan2(x - me.x, z - me.z) - me.heading);
  order.turn = clamp(err * TURN_GAIN);
  const facing = Math.cos(err);
  order.forward = facing > 0.35 ? throttle * facing * facing : 0;
}

/**
 * How far past the edge nearest it the robot would slide before it stopped if it braked now: 0 when it isn't going
 * towards that edge. A robot going out at v units/s needs v² / (2 · decel) units of floor.
 * @param {import('./brain.js').Sight} me
 */
export function skid(me) {
  const out = Math.abs(me.x) > Math.abs(me.z) ? me.vx * Math.sign(me.x) : me.vz * Math.sign(me.z);
  return out > BRAKE.min ? (out * out) / (2 * BRAKE.decel) : 0;
}

/**
 * The edge reflex's brake: the wheels against the robot's own speed (so a robot backing or charging towards an edge
 * stops, whichever way it faces) while it turns to face the middle.
 * @param {Mind} m
 */
export function brake(m) {
  const { me } = m, along = me.vx * Math.sin(me.heading) + me.vz * Math.cos(me.heading);
  toward(m, 0, 0, 0);
  m.order.forward = -Math.sign(along);
}

/**
 * Hold the arm buttons so servo `servo` (its index) walks to `place` (radians from up, kept above its floor place):
 * arm down while it is above it, up while below, nothing once there.
 * @param {Mind} m
 * @param {number} servo
 * @param {number} place
 */
export function armTo(m, servo, place) {
  const j = m.me.arms[servo];
  if (!j) return;
  const want = Math.min(place, j.floor, j.span), gap = want - j.at;
  m.order.servo = servo;
  m.order.arm = Math.abs(gap) < 0.02 ? 0 : gap > 0 ? -1 : 1;
}

/**
 * Get a claw ready on the way in (the opening): its arm down at the height of its body, its claw open – so the first
 * clash in the middle finds it ready to grab.
 * @param {Mind} m
 */
function ready(m) {
  const claw = m.mine.claws[0], j = claw?.servo >= 0 ? m.me.arms[claw.servo] : null;
  if (!claw) return;
  if (j) armTo(m, claw.servo, j.floor);
  m.order.claw = 1;
}

/** Where the other robot will be soon (it aims a little ahead of it, and a little off: the brain's aim): { x, z }. @param {Mind} m */
export function ahead(m) {
  const { foe, c } = m, lead = clamp(c.dist / 14, 0, 0.45);
  return { x: foe.x + foe.vx * lead + m.aimX, z: foe.z + foe.vz * lead + m.aimZ };
}

/** The way from the other robot to the edge nearest it: { x, z } (one of ±x, ±z). @param {Mind} m */
export function edgeWay(m) {
  const { foe } = m, ex = Math.abs(foe.x) > Math.abs(foe.z) ? Math.sign(foe.x) : 0;
  return { x: ex, z: ex ? 0 : Math.sign(foe.z) || 1 };
}

/**
 * Bring a tool of mine (a sight's tool: where it is now) onto point (x, z): drive so the robot's middle passes beside
 * the point by as much as the tool sits beside the robot's middle, so the tool – not the nose – meets it.
 * @param {Mind} m
 * @param {{ x: number, z: number }} tool
 * @param {number} x
 * @param {number} z
 * @param {number} throttle
 */
export function bring(m, tool, x, z, throttle) {
  const { me } = m, h = me.heading, cos = Math.cos(h), sin = Math.sin(h);
  const side = (tool.x - me.x) * cos - (tool.z - me.z) * sin;          // how far to its left (+) the tool sits
  toward(m, x - side * cos, z + side * sin, throttle);
}

/**
 * Drag the other robot it holds: swing round on the spot (it goes round with the claw) until the edge nearest it lies
 * straight on beyond it, then drive it there.
 * @param {Mind} m
 */
function drag(m) {
  const { me, foe } = m, e = edgeWay(m);
  const err = wrap(Math.atan2(e.x, e.z) - Math.atan2(foe.x - me.x, foe.z - me.z));
  if (Math.abs(err) > GRAB.swing) { m.order.turn = Math.sign(err); m.order.forward = 0.3; } else toward(m, foe.x + e.x * 4, foe.z + e.z * 4, GRAB.drag);
}

/** Robot sheet `s` can drive: it has driven wheels. @param {import('./read.js').Sheet} s */
const drives = s => s.wheels > 0;

/**
 * True when the other robot (its sheet) faces me with a Brynja on its front: a flipper plate would ride up it.
 * @param {import('./read.js').Sheet} theirs
 * @param {Mind['c']} c
 */
const shielded = (theirs, c) => c.faces > FLIP.faces && [...theirs.armour.values()].includes('front');

/**
 * The tactics, in the order they are listed for a tie. Each: id, family (the corner cards of later will weigh
 * families), needs(mine, theirs) = the builds can do it at all, score(m) = how good it is now (0 = not at all), act(m)
 * = what to press this step.
 * @type {{ id: string, family: string, needs: (mine: import('./read.js').Sheet, theirs: import('./read.js').Sheet) => boolean, score: (m: Mind) => number, act: (m: Mind) => void }[]}
 */
export const TACTICS = [
  {
    id: 'centre', family: 'defend', needs: drives,
    score: ({ c, tick }) => (tick < 20 ? 0.9 : ramp(c.myEdge, 5, 2) * ramp(c.dist, 3, 7) * 1.1 + 0.1),
    /** Back to the middle, slower as it nears it; in the middle just face the other robot. */
    act(m) {
      const far = Math.hypot(m.me.x, m.me.z), at = ahead(m);
      if (m.opening) ready(m);
      if (far > 1.5) toward(m, 0, 0, clamp(far / 4, 0.3, 0.8)); else toward(m, at.x, at.z, 0);
    },
  },
  {
    id: 'push', family: 'push', needs: drives,
    score: ({ c }) => 0.55 + 0.3 * ramp(c.dist, 9, 3) + 0.35 * ramp(c.foeEdge, 5, 1) + 0.15 * ramp(c.myFace, 0.3, 0.9),
    /** At it – and the nearer it is to an edge, the more on through towards that edge. */
    act(m) {
      const at = ahead(m), e = edgeWay(m), lean = 2 * ramp(m.foe.edge, 7, 2);
      toward(m, at.x + e.x * lean, at.z + e.z * lean, 1);
    },
  },
  {
    id: 'flank', family: 'circle', needs: drives,
    score: ({ c, tick, sideUntil }) => ramp(c.faces, 0.4, 0.9) * ramp(c.dist, 3.5, 6) * ramp(c.dist, 14, 9) * 1.2 + (tick < sideUntil ? 1 : 0),
    /** A spot beside the other robot (its left or right), then in at its side. */
    act(m) {
      const { foe, me, side } = m, hx = Math.sin(foe.heading), hz = Math.cos(foe.heading);
      const sx = foe.x + hz * 4 * side - hx * 1.5, sz = foe.z - hx * 4 * side - hz * 1.5, at = ahead(m);
      if (Math.hypot(sx - me.x, sz - me.z) > 1.8) toward(m, sx, sz, 1); else toward(m, at.x, at.z, 1);
    },
  },
  {
    id: 'bait', family: 'trick', needs: drives,
    // (near the edge a sidestep is the matador's trick: the one charging may fly out)
    score: ({ c, running, plan }) => (running === 'bait' && plan.busy ? 2 : ramp(c.closing, BAIT.closing, BAIT.closing * 2.5) * ramp(c.faces, 0.6, 0.95) * ramp(c.dist, BAIT.far, BAIT.far - 6) * (0.4 + 1.6 * ramp(c.myEdge, 6, 2))),
    /**
     * Wait for it facing it (its charge coming); when it is about to arrive, step aside at right angles to the line
     * between us – the side nearer the middle – and let it go past; then it is done.
     */
    act(m) {
      const { me, foe, plan, tick, c } = m, at = ahead(m);
      if (plan.until === undefined) {
        toward(m, at.x, at.z, 0);
        if (c.dist < BAIT.near + c.closing * BAIT.lead) { plan.until = tick + BAIT.ticks; plan.busy = true; m.note({ kind: 'act', what: 'sidestep' }); }
        else if (c.closing < BAIT.closing / 2) m.done = 'miss';                 // it isn't coming after all
        return;
      }
      if (tick >= plan.until) { m.done = 'ok'; return; }
      const dx = foe.x - me.x, dz = foe.z - me.z, l = Math.hypot(dx, dz) || 1;
      let px = -dz / l, pz = dx / l;
      if (px * -me.x + pz * -me.z < 0) { px = -px; pz = -pz; }
      toward(m, me.x + px * BAIT.side, me.z + pz * BAIT.side, 1);
    },
  },
  {
    id: 'guard', family: 'defend', needs: () => true,
    score: ({ c }) => ramp(c.myEdge, 5, 2) * ramp(c.faces, 0.5, 0.9) * ramp(c.dist, 12, 5) * 1.3,
    /** Face it; meet it head on once it is near (a flipper held up as a shield). */
    act(m) {
      const at = ahead(m);
      toward(m, at.x, at.z, m.c.dist < 3.5 ? 1 : 0);
      const flipper = m.mine.flippers[0];
      if (flipper && flipper.servo >= 0) armTo(m, flipper.servo, 0);
      if (m.c.myEdge > 6) m.done = 'ok';
    },
  },
  {
    id: 'grab', family: 'grab', needs: (mine) => drives(mine) && mine.claws.length > 0,
    score: ({ c, me, tool }) => (tool('claw')?.live ? (me.fx.holding ? 2 : 0.9 + 0.3 * ramp(c.dist, 12, 4)) : 0),
    /**
     * Lower the arm (the claw at the height of its body), open the claw (the tell), bring its mouth onto the other robot
     * and close. Once it holds: lift a little, swing it round until the edge nearest it lies beyond it, then drive it
     * there. An arm that comes down on its head grabs what is up there.
     */
    act(m) {
      const { me, foe, plan, tick, order } = m, claw = m.mine.claws[0], tool = m.tool('claw');
      const j = claw.servo >= 0 ? me.arms[claw.servo] : null;
      plan.start ??= tick;
      plan.busy = true;
      order.claw = -1;                                           // (held closed unless it is opening for a grab)
      if (me.fx.holding) {
        if (!plan.held) { plan.held = true; m.note({ kind: 'act', what: 'lift' }); }
        if (j) armTo(m, claw.servo, j.floor - GRAB.lift);
        drag(m);
        return;
      }
      if (plan.held) { m.done = 'ok'; return; }                 // it held, and has let go (or been made to)
      if (tick - plan.start > GRAB.give) { m.done = 'miss'; return; }
      if (j) armTo(m, claw.servo, j.floor);
      if (plan.shut !== undefined) {                            // closing: squeeze, pressing on
        bring(m, tool, foe.x, foe.z, 1);
        if (tick - plan.shut > GRAB.squeeze) m.done = 'miss';
        return;
      }
      if (!plan.open) { plan.open = true; m.note({ kind: 'tell', what: 'open' }); }
      order.claw = 1;
      const at = ahead(m), low = !j || tool.y < TOP + GRAB.low;
      // (the claw still high and it near: meet it head on – the arm comes down on it – rather than be shoved back)
      bring(m, tool, at.x, at.z, low || m.c.dist < GRAB.open ? 1 : 0.5);
      if (me.claw > 0.8 && tool.gap < GRAB.close) { plan.shut = tick; order.claw = -1; m.note({ kind: 'act', what: 'close' }); }
    },
  },
  {
    id: 'flip', family: 'lift', needs: (mine) => drives(mine) && mine.flippers.some(f => f.servo >= 0),
    score: ({ c, tool, theirs }) => (tool('flipper')?.live ? (0.9 + 0.3 * ramp(c.dist, 12, 4) + 0.3 * ramp(c.foeEdge, 5, 1.5)) * (shielded(theirs, c) ? FLIP.shielded : 1) : 0),
    /**
     * Plate down while it comes (a ramp in front of it: the tell) and drive under it; snap the plate up once it is on it
     * and push on behind the plate; again after re-arming. Already against it with the plate up: it pushes behind the
     * plate (a shield) – it doesn't lower the plate onto it.
     */
    act(m) {
      const { me, plan, tick } = m, flipper = m.mine.flippers[0], tool = m.tool('flipper'), j = me.arms[flipper.servo];
      plan.start ??= tick; plan.shots ??= 0;
      const at = ahead(m);
      bring(m, tool, at.x, at.z, 1);
      if (plan.fired !== undefined && tick - plan.fired < FLIP.rearm) {
        armTo(m, flipper.servo, 0);                              // snapping up, then re-arming
        plan.tipped ||= m.foe.up < FLIP.tipped;
        if (m.foe.up < 0.6 || m.foe.edge < 0) m.done = 'ok';
        return;
      }
      if (plan.shots >= FLIP.shots || tick - plan.start > FLIP.give) { m.done = plan.tipped ? 'ok' : 'miss'; return; }
      plan.busy = m.c.dist < FLIP.lower && (plan.lowered || !me.touch);
      if (!plan.busy) { armTo(m, flipper.servo, 0); return; }
      if (!plan.lowered) { plan.lowered = true; m.note({ kind: 'tell', what: 'plate' }); }
      armTo(m, flipper.servo, j.floor);
      if (j.at >= j.floor * 0.8 && tool.gap < FLIP.on) {
        plan.fired = tick; plan.shots++; plan.lowered = false;
        m.order.arm = 1; m.order.servo = flipper.servo;
        m.note({ kind: 'act', what: 'flip' });
      }
    },
  },
  {
    id: 'spin', family: 'hit', needs: (mine) => drives(mine) && mine.spinners.length > 0,
    score: ({ c, tool }) => (tool('spinner')?.live ? 0.6 + 0.45 * ramp(c.dist, 12, 4) : 0),
    /** A glancing pass with the spinner at its side; after a hit back off a moment if it may (spinning up again), and again. */
    act(m) {
      const { me, plan, tick, side } = m, tool = m.tool('spinner');
      plan.start ??= tick; plan.passes ??= 0;
      if (me.hitAt > plan.start && me.hitAt !== plan.lastHit) {
        plan.lastHit = me.hitAt; plan.passes++;
        if (me.edge > SPIN.room && m.c.closing < 2) plan.away = tick + SPIN.away;
        m.note({ kind: 'act', what: 'pass' });
      }
      if (plan.away && tick < plan.away) { m.order.forward = -1; m.order.turn = side * 0.6; return; }
      if (plan.passes >= SPIN.passes) { m.done = 'ok'; return; }
      if (tick - plan.start > SPIN.give) { m.done = 'miss'; return; }
      const at = ahead(m), dx = at.x - me.x, dz = at.z - me.z, l = Math.hypot(dx, dz) || 1;
      bring(m, tool, at.x - (dz / l) * SPIN.side * side, at.z + (dx / l) * SPIN.side * side, 1);
    },
  },
  {
    id: 'dash', family: 'hit', needs: (mine) => drives(mine) && mine.jets.push > 0.5,
    score: ({ c, me, plan, running }) => ((me.tank > 0.95 || (running === 'dash' && plan.busy)) && !me.touch ? ramp(c.dist, DASH.near - 1, DASH.near + 1) * ramp(c.dist, DASH.far + 2, DASH.far - 1) * 1.3 : 0),
    /** Face it; back up a little (the tell), then boost and ram until it hits or the air runs out. */
    act(m) {
      const { me, plan, tick, order } = m, at = ahead(m);
      if (plan.go === undefined) {
        toward(m, at.x, at.z, 0);
        if (Math.cos(wrap(Math.atan2(at.x - me.x, at.z - me.z) - me.heading)) > DASH.face) {
          plan.go = tick + DASH.rev; plan.busy = true;
          m.note({ kind: 'tell', what: 'rev' });
        }
        return;
      }
      if (tick < plan.go) { order.forward = -0.6; order.turn = 0; return; }
      if (tick === plan.go) m.note({ kind: 'act', what: 'dash' });
      toward(m, at.x, at.z, 1);
      order.boost = 1;
      if (me.touch || tick - plan.go > DASH.ram) m.done = 'ok';
    },
  },
];

/**
 * What a tactic sees and writes while it thinks and acts (src/arena/brain.js makes it): me = its own robot now, foe =
 * the other robot as it remembers it (a little old), c = the moment's numbers (distance, who faces whom, edges, how
 * fast it comes), tick, mine/theirs = the two fight sheets, running = the tactic running now, plan = its own notes (new for every
 * tactic; plan.busy = it is in the middle of a move – the claw open, the plate down: it holds on to it), side (±1,
 * picked when the tactic starts), aimX/aimZ (where its aim wanders), sideUntil (after a stalemate it
 * would rather come from the side until this step), order = the buttons it presses,
 * tool(kind) = its first tool of that kind as it is now, note(event) = into the bout's log, done = set by a tactic that
 * is finished ('ok') or gives up ('miss').
 * @typedef {{
 *   me: import('./brain.js').Sight, foe: import('./brain.js').Picture,
 *   c: { dist: number, closing: number, faces: number, myFace: number, myEdge: number, foeEdge: number },
 *   tick: number, opening: boolean, mine: import('./read.js').Sheet, theirs: import('./read.js').Sheet, running: string, plan: Record<string, any>,
 *   side: number, aimX: number, aimZ: number, sideUntil: number, order: import('./brain.js').Order,
 *   tool: (kind: string) => (import('./brain.js').Sight['tools'][number] | undefined),
 *   note: (event: Record<string, any>) => void, done: '' | 'ok' | 'miss'
 * }} Mind
 */
