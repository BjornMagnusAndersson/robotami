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
     push    drive at it and shove it towards the nearest edge; now and
             then (its style's `feint`) a push from afar is a feint: it
             swerves at the last moment ("Hehe!") and flanks instead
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
             push on behind the plate; again after it has re-armed. A
             plate on the end of an arm brings the arm down first; a
             fork on a lifting arm does the same with the arm itself:
             down, under it, up – a fork lift.
             It reads the other robot's build: a Brynja wedge on the
             front facing it can't be got under (it likes flipping
             less then), and snaps that tipped nothing are a miss –
             tried less for a while (FIGHTS.md §3.3)
     spin    (hit and run) the spinner on: a glancing pass at its
             side; after a hit back off – if there is room behind and
             it isn't coming on – and again (a spinner on an arm: the
             arm comes down first)
     throw   (the Kastari) it comes on facing it and, near enough, lets
             the spring go: the arm swings over its head – a dry throw,
             there is no ball in the ring – and winds back; again
     dash    (boost slam) line it up from afar, back up a little
             (its tell), then boost and ram it
     bonk    (the arm as a hammer, FIGHTS.md §2.4) its servo arms that
             lift – not a flipper plate – go all the way up (its tell)
             while it closes in, and once the other robot is under
             them come down hard on its top: a knock there loosens
             bolts, pops a plug, makes a brain dizzy (src/arena/
             effects.js); up again, and again, a few times. Two arms
             swing together (both hammers at once; a claw goes only
             half way up – held high it tips its own robot; with a flipper
             plate that must stay put, picked in turn step by step):
             every arm he built does something
     hunt    (the cable hunt, FIGHTS.md §2: protect your cables) with a
             tool – a claw, a flipper or a spinner – it picks
             the other robot's plug that faces it most (its eyes on
             it: the tell), circles round until it comes at the plug
             straight on, and strikes it with the tool at full speed
             (a tool on an arm held at the plug's height): a hard
             enough knock pops the plug out (src/arena/effects.js).
             Armour or a cable tucked away on the far side and the
             knock lands elsewhere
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
// a flip: the plate goes down within `lower` units (a ramp to the floor in front of it; up again only beyond `keep` more), fires once the other robot has
// driven up onto it (within `on` units of the plate's middle), re-arms for `rearm` steps, at most `shots` times, and it
// gives up after `give` steps; it counts as done well when a snap tipped the other robot at least to `tipped` (its up);
// facing a Brynja front (the other robot facing it at least `faces`) it scores `shielded` times as much
export const FLIP = { lower: 14, keep: 2, on: 0.5, rearm: 60, shots: 3, give: 420, tipped: 0.85, faces: 0.6, shielded: 0.5 };
// a spinner pass: aim `side` units beside it; after a hit back off for `away` steps – only with `room` units behind it
// and the other robot not coming on (else it keeps pressing, the rotor on it); done after `passes`, gives up after `give`
const SPIN = { side: 0.6, away: 30, room: 5, passes: 3, give: 480 };
// a throw: from `near` units apart (middle to middle) facing it at least `face` it lets the arm go for `swing` steps, then waits
// `rearm` steps; at most `shots` throws; done after them (ok when a tool hit landed), or after `give` steps
const TOSS = { near: 6.4, face: 0.8, swing: 50, rearm: 70, shots: 3, give: 360 };
// a dash: from `near` to `far` units apart (middle to middle: touching is ≈ 5.5) it lines up this straight (cosine),
// backs up for `rev` steps and rams for at most `ram`
const DASH = { near: 7, far: 20, rev: 12, ram: 45, face: 0.97 };
// a bonk: up (within `up` radians of straight up; an arm with a claw on only `claw` of the way from its floor place) and within `near` units (middle to middle), facing it at least `face`,
// the arm comes down for `down` steps; at most `swings` blows, it gives up after `give` steps
const BONK = { claw: 0.5, up: 0.1, near: 6.6, face: 0.85, down: 24, swings: 3, give: 360 };
// a push's feint: started further than `far` units apart with the other robot facing it at least `faces`, it charges
// straight at it until `near`, then swerves for `swerve` steps for a spot `wide` units beside it, and would rather come
// from the side for `side` steps after (a flank)
const FEINT = { far: 8.5, faces: 0.5, near: 6.5, swerve: 30, wide: 5, side: 75 };
// a cable hunt: it is worth it when a plug faces it at least `seen` (the cosine of the angle between the way from the
// other robot's middle to the plug and to it; best from `clear`) – `behind`, and its score `stuck` times as much, when
// the other robot can't turn to face it (too hot, dizzy, lifted) – the other robot `near` … `far` units away and not
// coming on faster than `closing` units/s. It circles round the other robot `orbit` units out until it comes at the plug
// within `cone`. A claw then comes on once it is within `level` of the plug's height (slower within `slow` units of the
// plug), its mouth more than `open` open, and shuts within `pinch` of the plug, squeezing for `squeeze` steps; any other
// tool backs up to `runup` units apart (middle to middle: a knock with no run-up is too soft) and strikes. Once it goes
// for it, a plug turned away further than `lost` ends it; touching for `bump` steps (or a squeeze) with nothing popped is
// a try that missed – it backs off `away` steps and lines up again, at most `tries` times. It holds a claw on an arm
// within `high` units of the plug's height; gives up after `give` steps, and hunts again only `again` steps after a hunt
const HUNT = {
  seen: -0.3, behind: -0.8, stuck: 1.5, clear: 0.9, near: 5.5, far: 17, closing: 4, orbit: 8.5, cone: 0.8, slow: 2, open: 0.7, pinch: 0.9, squeeze: 20, level: 0.6, runup: 8,
  lost: -0.2, bump: 24, away: 30, tries: 2, high: 0.25, give: 240, again: 420, guard: 1.5,
};
// the tools it hunts with, the hardest hitter first (src/arena/effects.js PUNCH); a scoop is a shover – measured, hunting with it
// lost most of its fights (scoop car 13 → 4 of 48)
const HUNTERS = ['spinner', 'flipper', 'claw'];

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
 * Hold the arm buttons so the arms of `list` (indices; −1 = none) walk to `place` (as armTo; Infinity: down to the floor),
 * one after the other: the first one that is not there yet is the one picked.
 * @param {Mind} m
 * @param {number[]} list
 * @param {number} place
 */
export function walkArms(m, list, place) {
  /** True when arm k is at `place` already (or there is no such arm). */
  const there = k => { const j = m.me.arms[k]; return !j || Math.abs(Math.min(place, j.floor, j.span) - j.at) < 0.02; };
  const k = list.find(i => i >= 0 && !there(i));
  if (k !== undefined) armTo(m, k, place);
}

/**
 * The index of the lifting arm that carries its first tool of `kind` (a claw, flipper or spinner), or −1: no tool of
 * that kind, or it doesn't sit on a lifting arm.
 * @param {import('./read.js').Sheet} s
 * @param {string} kind
 */
export const carrierOf = (s, kind) => (kind === 'claw' ? s.claws[0]?.servo : { flipper: s.flippers, spinner: s.spinners }[kind]?.[0]?.carrier) ?? -1;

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

/** Robot sheet `s`'s arms to bonk with: its servo arms that lift something and aren't a flipper plate. @param {import('./read.js').Sheet} s */
export const hammers = s => s.arms.filter(a => a.lifts && a.id !== 'flipper');

/**
 * Hold the arm buttons so its arms `list` (of the sheet's arms) walk to `place`: all of them at once with the "every arm"
 * button when they are all its lifting arms; else (a flipper plate must stay put) the arm picked changes every step, as
 * quick fingers would – each of them walks there at half its speed.
 * @param {Mind} m
 * @param {{ index: number }[]} list
 * @param {number} place
 */
export function armsTo(m, list, place) {
  const all = m.mine.arms.every(a => !a.lifts || list.includes(a)), arm = all ? list[0] : list[m.tick % list.length];
  armTo(m, arm.index, place);
  if (all && list.length > 1 && m.order.arm) m.order.servo = -1;
}

/** Its first tool that still works to hunt a plug with (HUNTERS: the hardest hitter first), as it is now; or undefined. @param {Mind} m */
const hunter = m => HUNTERS.map(kind => m.tool(kind)).find(t => t?.live);

/**
 * How much the other robot's plug p faces it: the cosine of the angle between the way from the other robot's middle to
 * the plug and the way to it (1: straight at it; a plug on top in the middle can be come at from anywhere).
 * @param {Mind} m
 * @param {{ x: number, z: number }} p
 */
function facing(m, p) {
  const { me, them } = m, tx = me.x - them.x, tz = me.z - them.z, ox = p.x - them.x, oz = p.z - them.z, ol = Math.hypot(ox, oz);
  return ol < 0.3 ? 1 : (ox * tx + oz * tz) / (ol * (Math.hypot(tx, tz) || 1));
}

/** A cable hunt's try popped nothing: it backs off a moment and lines up again (or gives up after its last try). @param {Mind} m */
function miss(m) {
  const { plan } = m;
  plan.tries++; plan.bump = 0; plan.going = false; plan.shut = undefined; plan.away = m.tick + HUNT.away;
}

/**
 * The other robot's plug it hunts (an index into its sight's ports, −1: none): of those still plugged in and not guarded
 * – no tool of the other robot that works within HUNT.guard units of it (a claw or a flipper plate right by its plug
 * would only grab or flip the hunter) – the one that faces it most.
 * @param {Mind} m
 */
function plugFor(m) {
  let best = -1, most = -Infinity;
  m.them.ports.forEach((p, k) => {
    const f = facing(m, p), guarded = m.them.tools.some(t => t.live && Math.hypot(t.x - p.x, t.y - p.y, t.z - p.z) < HUNT.guard);
    if (p.live && !guarded && f > most) { most = f; best = k; }
  });
  return best;
}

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
    /**
     * At it – and the nearer it is to an edge, the more on through towards that edge. Now and then (m.feint) a push
     * from afar, the other robot watching it come, is a feint: at the last moment it swerves past its side (the log
     * hears of it), and then would rather come from the side (a flank).
     */
    act(m) {
      const { plan, foe, tick } = m, at = ahead(m), e = edgeWay(m), lean = 2 * ramp(m.foe.edge, 7, 2);
      plan.feint ??= m.c.dist > FEINT.far && m.c.faces > FEINT.faces && m.chance(m.feint);
      plan.busy = plan.feint;                                         // (a feint holds on to the fake charge and the swerve)
      if (plan.swerve !== undefined) {                                 // the swerve: for a spot beside it
        const hx = Math.sin(foe.heading), hz = Math.cos(foe.heading);
        toward(m, foe.x + hz * FEINT.wide * m.side, foe.z - hx * FEINT.wide * m.side, 1);
        if (tick - plan.swerve > FEINT.swerve) { m.sideUntil = tick + FEINT.side; m.done = 'ok'; }
        return;
      }
      toward(m, at.x + e.x * lean, at.z + e.z * lean, 1);
      if (plan.feint && m.c.dist < FEINT.near) { plan.swerve = tick; m.note({ kind: 'show', what: 'feint' }); }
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
    id: 'flip', family: 'lift', needs: (mine) => drives(mine) && mine.lifters.length > 0,
    score: ({ c, tool, theirs, mine }) => (tool(mine.lifters[0].kind)?.live ? (0.9 + 0.3 * ramp(c.dist, 12, 4) + 0.3 * ramp(c.foeEdge, 5, 1.5)) * (shielded(theirs, c) ? FLIP.shielded : 1) : 0),
    /**
     * Plate down while it comes (a ramp in front of it: the tell) and drive under it; snap the plate up once it is on it
     * and push on behind the plate; again after re-arming. Already against it with the plate up: it pushes behind the
     * plate (a shield) – it doesn't lower the plate onto it. A plate on an arm brings the arm down first; a fork on an arm
     * is the arm itself: it comes down, drives under, and the arm goes up.
     */
    act(m) {
      const { me, plan, tick } = m, lifter = m.mine.lifters[0], tool = m.tool(lifter.kind), j = me.arms[lifter.servo], low = me.arms[lifter.carrier];
      plan.start ??= tick; plan.shots ??= 0;
      const at = ahead(m);
      bring(m, tool, at.x, at.z, 1);
      if (plan.fired !== undefined && tick - plan.fired < FLIP.rearm) {
        armTo(m, lifter.servo, 0);                               // snapping up, then re-arming
        plan.tipped ||= m.foe.up < FLIP.tipped;
        if (m.foe.up < 0.6 || m.foe.edge < 0) m.done = 'ok';
        return;
      }
      if (plan.shots >= FLIP.shots || tick - plan.start > FLIP.give) { m.done = plan.tipped ? 'ok' : 'miss'; return; }
      // (once down, the plate stays down until it fires or the other robot is well away: it doesn't flap at the edge of its reach)
      plan.busy = plan.lowered ? m.c.dist < FLIP.lower + FLIP.keep : m.c.dist < FLIP.lower && !me.touch;
      if (!plan.busy) { plan.lowered = false; walkArms(m, [lifter.servo, lifter.carrier], 0); return; }
      if (!plan.lowered) { plan.lowered = true; m.note({ kind: 'tell', what: 'plate' }); }
      walkArms(m, [lifter.carrier, lifter.servo], Infinity);
      if (j.at >= j.floor * 0.8 && (!low || low.at >= low.floor * 0.8) && tool.gap < FLIP.on) {
        plan.fired = tick; plan.shots++; plan.lowered = false;
        m.order.arm = 1; m.order.servo = lifter.servo;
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
      walkArms(m, [m.mine.spinners[0].carrier], Infinity);         // (a spinner on an arm: the arm down, the bar low)
      const at = ahead(m), dx = at.x - me.x, dz = at.z - me.z, l = Math.hypot(dx, dz) || 1;
      bring(m, tool, at.x - (dz / l) * SPIN.side * side, at.z + (dx / l) * SPIN.side * side, 1);
    },
  },
  {
    id: 'throw', family: 'hit', needs: mine => drives(mine) && mine.throwers.length > 0,
    score: ({ c, tool }) => (tool('thrower') ? 0.6 + 0.4 * ramp(c.dist, 12, 6) : 0),
    /**
     * Face it and come on; near enough, the spring lets go (the arm swings over its head – a dry throw: there is no ball in
     * the ring) and winds back; again after a moment. Done after its throws: ok when a tool hit landed.
     */
    act(m) {
      const { me, plan, tick, c, order } = m, at = ahead(m);
      plan.start ??= tick; plan.shots ??= 0;
      if (me.hitAt > plan.start) plan.hit = true;
      if (plan.shot === undefined && (plan.shots >= TOSS.shots || tick - plan.start > TOSS.give)) { m.done = plan.hit ? 'ok' : 'miss'; return; }
      toward(m, at.x, at.z, 1);                                         // (it shoves on while the arm swings)
      if (plan.shot === undefined) {
        if (c.dist < TOSS.near && c.myFace > TOSS.face) { plan.shot = tick; plan.shots++; m.note({ kind: 'act', what: 'throw' }); }
        return;
      }
      plan.busy = true;
      if (tick - plan.shot < TOSS.swing) order.throw = 1;               // (the button held: the arm swings; let go: it winds back)
      else if (tick - plan.shot >= TOSS.swing + TOSS.rearm) { plan.shot = undefined; plan.busy = false; }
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
  {
    id: 'bonk', family: 'hit', needs: mine => drives(mine) && hammers(mine).length > 0,
    score: ({ c, me, mine, running, plan }) => (running === 'bonk' && plan.down !== undefined ? 2
      : hammers(mine).every(a => me.fx.lost.includes(a.n)) ? 0 : 0.7 + 0.4 * ramp(c.dist, 12, 6)),
    /**
     * The arm all the way up (the tell) while it comes on; once the other robot is near and in front of it, the arm
     * comes down on it hard; up again and the next blow. Done when it has landed its blows (a tool hit noted), given up
     * when none landed.
     */
    act(m) {
      const { me, plan, tick, c } = m, at = ahead(m), all = hammers(m.mine).filter(a => !me.fx.lost.includes(a.n));
      if (!all.length) { m.done = 'miss'; return; }
      const j = me.arms[all[0].index], arms = all;              // (every arm it has comes down: src/arena/tactics.js armsTo)
      // (a claw is raised only half way: held high, its weight tips its own robot over – a Lóð wouldn't help then)
      const top = arms.some(a => m.mine.claws.some(cl => cl.servo === a.index)) ? j.floor * BONK.claw : 0;
      plan.start ??= tick; plan.swings ??= 0;
      plan.busy = true;
      if (me.hitAt > plan.start) plan.hit = true;
      if (plan.down !== undefined) {                              // the blow: down on it, still pressing in
        armsTo(m, arms, j.floor);
        toward(m, at.x, at.z, 0.5);
        if (tick - plan.down >= BONK.down) { plan.down = undefined; plan.swings++; }
        return;
      }
      if (plan.swings >= BONK.swings || tick - plan.start > BONK.give) { m.done = plan.hit ? 'ok' : 'miss'; return; }
      armsTo(m, arms, top);
      toward(m, at.x, at.z, c.dist > BONK.near ? 1 : 0.4);
      if (j.at > top + BONK.up) return;
      if (!plan.raised) { plan.raised = true; m.note({ kind: 'tell', what: 'raise' }); }
      if (c.dist < BONK.near && c.myFace > BONK.face) { plan.down = tick; m.note({ kind: 'act', what: 'bonk' }); }
    },
  },
  {
    id: 'hunt', family: 'hit', needs: (mine, theirs) => drives(mine) && theirs.ports.length > 0 && [...mine.tools.values()].some(kind => HUNTERS.includes(kind)),
    // (when a plug faces it – the more, the better – not again soon after a hunt, the other robot not coming on, and no edge
    // near either of them: there a shove does more)
    score: m => {
      const { c, tick, ended, them, running, plan } = m;
      if (running === 'hunt' && plan.busy) return 2;                     // (once at it, it sees it through: it ends by itself)
      const k = tick - (ended.hunt ?? -Infinity) >= HUNT.again && hunter(m) ? plugFor(m) : -1;
      if (k < 0) return 0;
      // (the other robot can't turn to face it now – too hot, dizzy, its wheels in the air: worth going round to a plug at its back)
      const f = facing(m, them.ports[k]), stuck = them.fx.hot || them.fx.dizzy || them.fx.lifted, seen = stuck ? HUNT.behind : HUNT.seen;
      return (0.6 + 0.9 * ramp(f, seen, HUNT.clear)) * ramp(f, seen - 0.2, seen) * (stuck ? HUNT.stuck : 1)
        * ramp(c.dist, HUNT.near - 1, HUNT.near) * ramp(c.dist, HUNT.far, HUNT.far - 2) * ramp(c.closing, HUNT.closing, HUNT.closing - 1.5)
        * ramp(c.myEdge, 2, 3.5) * ramp(c.foeEdge, 1.5, 3);
    },
    /**
     * Pick the plug that faces it most (the log hears which: the eyes' tell), circle round the other robot until it
     * comes at the plug straight on, then go for it: a claw comes open at the plug's height, its mouth onto the plug,
     * and shuts (a pull: src/arena/effects.js); any other tool backs up for a run-up and strikes the plug at full speed
     * (a flipper with its plate held up). One that missed: back off and line up again. Done when a plug popped out (the
     * log hears it); given up when the other robot turns the plug away, or after a while.
     */
    act(m) {
      const { me, them, plan, tick, order } = m, tool = hunter(m);
      plan.start ??= tick; plan.tries ??= 0;
      plan.popped ??= them.fx.unplugged.length;
      if (them.fx.unplugged.length > plan.popped) {                    // a plug popped out: what it came for
        m.note({ kind: 'show', what: 'pop', n: them.ports[plan.port]?.n });
        m.done = 'ok';
        return;
      }
      if (plan.port === undefined || !them.ports[plan.port].live) {
        plan.port = plugFor(m);
        if (plan.port >= 0) m.note({ kind: 'show', what: 'hunt', n: them.ports[plan.port].n, wire: them.ports[plan.port].wire });
      }
      const p = them.ports[plan.port], faces = p ? facing(m, p) : -1;
      if (!tool || !p || (plan.going && faces < HUNT.lost) || plan.tries >= HUNT.tries || tick - plan.start > HUNT.give) { m.done = 'miss'; return; }
      plan.busy = true;
      const claw = tool.kind === 'claw' ? m.mine.claws[0] : null, plate = tool.kind === 'flipper' ? m.mine.flippers[0] : null;
      if (plate?.servo >= 0) armTo(m, plate.servo, 0);
      const carrier = carrierOf(m.mine, tool.kind);                    // (a tool on a lifting arm is held at the plug's height)
      if (carrier >= 0) { order.servo = carrier; order.arm = tool.y < p.y - HUNT.high ? 1 : tool.y > p.y + HUNT.high ? -1 : 0; }
      if (claw) order.claw = plan.shut === undefined ? 1 : -1;        // (open on the way: the tell)
      if (tick < (plan.away ?? -1)) { order.forward = -1; order.turn = m.side * 0.5; return; }
      const lined = faces > HUNT.cone;
      plan.going ||= lined && (claw || m.c.dist >= HUNT.runup);
      if (!plan.going && lined) {                                      // lined up, but too near for a run-up: back up, facing the plug
        toward(m, p.x, p.z, 0);
        order.forward = -1;
        return;
      }
      if (!plan.going) {                                               // round it, a step of the way at a time
        const at = Math.atan2(me.x - them.x, me.z - them.z), want = Math.atan2(p.x - them.x, p.z - them.z), go = at + clamp(wrap(want - at), -1, 1);
        toward(m, them.x + Math.sin(go) * HUNT.orbit, them.z + Math.cos(go) * HUNT.orbit, 1);
        return;
      }
      const reach = Math.hypot(tool.x - p.x, tool.y - p.y, tool.z - p.z);
      if (claw) {                                                      // the claw: its open mouth onto the plug, then shut
        // (the claw not yet at the plug's height: it waits a little way off – a claw on top of the other robot can't come down)
        const level = Math.abs(tool.y - p.y) < HUNT.level, speed = !level ? (m.c.dist > HUNT.runup ? 0.4 : 0) : reach > HUNT.slow ? 0.8 : 0.4;
        bring(m, tool, p.x, p.z, plan.shut !== undefined ? 0 : speed);
        if (!level && m.c.dist < HUNT.runup - 1) order.forward = -0.5;
        if (plan.shut === undefined && me.claw > HUNT.open && reach < HUNT.pinch) { plan.shut = tick; m.note({ kind: 'act', what: 'pinch' }); }
        if (plan.shut !== undefined && tick - plan.shut > HUNT.squeeze) miss(m);
        else if (plan.shut === undefined && me.touch && (plan.bump = (plan.bump ?? 0) + 1) > HUNT.bump) miss(m);
        return;
      }
      bring(m, tool, p.x, p.z, 1);                                     // the strike: the tool onto the plug, full speed
      if (!plan.bump && !me.touch && plan.struck !== plan.tries) { plan.struck = plan.tries; m.note({ kind: 'act', what: 'strike' }); }
      plan.bump = me.touch ? (plan.bump ?? 0) + 1 : 0;
      if (plan.bump > HUNT.bump) miss(m);
    },
  },
];

/**
 * What a tactic sees and writes while it thinks and acts (src/arena/brain.js makes it): me = its own robot now, foe =
 * the other robot as it remembers it (a little old), them = the other robot as it is now (its plugs and what happened
 * to it: what anyone can see on it), c = the moment's numbers (distance, who faces whom, edges, how
 * fast it comes), tick, mine/theirs = the two fight sheets, running = the tactic running now, plan = its own notes (new for every
 * tactic; plan.busy = it is in the middle of a move – the claw open, the plate down: it holds on to it), side (±1,
 * picked when the tactic starts), aimX/aimZ (where its aim wanders), sideUntil (after a stalemate it
 * would rather come from the side until this step), order = the buttons it presses,
 * tool(kind) = its first tool of that kind as it is now, note(event) = into the bout's log, done = set by a tactic that
 * is finished ('ok') or gives up ('miss'), ended = tactic id → the step it last finished or gave up, feint = its
 * chance of making a push from afar a feint, chance(p) = true with chance p (its own seeded numbers).
 * @typedef {{
 *   me: import('./brain.js').Sight, foe: import('./brain.js').Picture, them: import('./brain.js').Sight,
 *   c: { dist: number, closing: number, faces: number, myFace: number, myEdge: number, foeEdge: number },
 *   tick: number, opening: boolean, mine: import('./read.js').Sheet, theirs: import('./read.js').Sheet, running: string, plan: Record<string, any>,
 *   side: number, aimX: number, aimZ: number, sideUntil: number, order: import('./brain.js').Order,
 *   tool: (kind: string) => (import('./brain.js').Sight['tools'][number] | undefined),
 *   note: (event: Record<string, any>) => void, done: '' | 'ok' | 'miss',
 *   ended: Record<string, number>, feint: number, chance: (p: number) => boolean
 * }} Mind
 */
