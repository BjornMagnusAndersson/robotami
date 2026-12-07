// @ts-check
/* ---------------------------------------------------------------
   The fight brain (Bardagaheili, FIGHTS.md §3): it drives one robot
   in a bout by pressing the same buttons he has in the test hall –
   drive (forward and turn), arm up and down (with the servo picked),
   claw open and close, boost, horn – nothing more. So a player could
   one day take a robot's buttons over without the bout changing.
   It reads both robots' builds once (src/arena/read.js): only the
   tactics its build can do are ever tried (src/arena/tactics.js) – a
   claw robot grabs, a flipper robot flips, a spinner robot makes
   passes, a robot with boosters dashes – so two different robots
   fight visibly differently.
   Every few physics steps it thinks: it looks at the ring (a picture
   of the other robot a little old – its reaction time) and scores
   the tactics it can do, each times its style's liking for it (the
   personality). The running tactic gets a bonus and runs at least a
   moment, so it doesn't dither; among tactics nearly as good as the
   best it picks at random (its own seeded numbers), now and then it
   makes a sensible mistake (the second best), and a tactic that just
   failed is liked less for a while.
   Reflexes come first and are never scored:
     dizzy    it can't think: it keeps doing what it did
     rest     its motors are hot: they let go, so it waits
     right    on its side or back: pushes itself up with its arms
     unstick  wheels turning but going nowhere: back off and turn
     break    a clinch: touching it, and either both hardly move for
              a second or so, or it gets no nearer an edge for a while
              (its patience): back off and try something else – come
              again from the side, feint (back off, then charge
              straight at it) or try its tool (a flip, a grab, a dash).
              Which one is its style's liking and its build; no clinch
              lasts long (a robot that is winning the push, moving the
              other one on, is not in a clinch and keeps pushing)
     resist   held in a claw: dig in, the wheels
              pulling against it, the arm pumping – the heavier, the harder; a
              robot not heavier than the claw robot wriggles instead (below)
     wriggle  lifted, grabbed or tipping back nose to nose: back off
              hard, turning, swinging its arm, before it goes over
   And one has the last word over whatever it was going to do:
     edge     going out near the edge, forwards or backwards: steer
              for the middle, and brake when it is going out too fast
              to stop in the floor that is left (not while it shoves
              the other robot right in front of it)
   The opening (a style's `open`): at the start a careful or grabby
   robot goes for the middle first (a claw ready, open) until the other
   robot is near, so the first clash is in the middle of the ring and
   not in a corner – a flip or a drag there leaves room to fight on
   (bouts last 10–30 s, not 3).
   The show (FIGHTS.md §10 "Tone": a bout is a comical show, like
   masked show-wrestling): when the other robot goes down on its side
   or back, a showy brain taunts it for a moment – a honk, an arm
   waved, a spin on the spot (its build decides which) – before it
   goes on; once the bout is over the loser, back on its wheels,
   bows (its nose bobs, an arm dips) – the winner dances its victory
   dance (src/arena/bout.js). Each goes into the log ('show') for the
   picture.
   A robot's personality (src/parts/personality.js) leans its style a
   little (leaned): flavour, never a stat (FIGHTS.md §3.6).
   Everything it does goes into the bout's log (note): the tactic it
   picks, the reflexes, its tells (the claw opens, the plate goes
   down) and its moves.
   Pure: no clock, no Math.random – only tick counts and the seeded
   random numbers it is given (src/core/rng.js).
   --------------------------------------------------------------- */
import { span } from '../core/ease.js';
import { TACTICS, toward, wrap, skid, brake } from './tactics.js';

/**
 * A style (a personality): how much it likes each tactic (like: tactic id → weight; 0 = never), how many steps old its
 * picture of the other robot is (react), how often it thinks (every, in steps), how far from the edge it starts to
 * worry (edge, units), how far its aim wanders (aim, units), its chance of a sensible mistake (slip), how many steps
 * it pushes against the other robot without getting it nearer an edge before it tries something else (patience) and
 * its chance of showing off when the other robot goes down (showy) and for how many steps at the start it goes for the middle
 * first, so that the first clash is there and not in a corner (open).
 * @typedef {{ like: Record<string, number>, react: number, every: number, edge: number, aim: number, slip: number, patience: number, showy: number, open: number }} Style
 */

/** @type {Record<string, Style>} */
export const STYLES = {
  // his robot: as clever as Hannes can make it, the same in every fight (FIGHTS.md §3.5) – it uses what he built
  his: { like: { centre: 0.9, push: 1.25, flank: 0.9, bait: 1, guard: 0.8, grab: 1.3, flip: 1.4, spin: 1.4, dash: 1.2 }, react: 8, every: 6, edge: 3, aim: 0.4, slip: 0.05, patience: 110, showy: 0.6, open: 0 },
  // pushy (Frekja): loves to shove, charges straight, rides close to the edge, reacts a little slower
  pushy: { like: { centre: 0.7, push: 1.25, flank: 0.6, bait: 0.5, guard: 0.4, grab: 0.8, flip: 0.8, spin: 0.8, dash: 1.3 }, react: 16, every: 8, edge: 2.2, aim: 0.9, slip: 0.15, patience: 110, showy: 0.9, open: 0 },
  // grabby (Krabbi): grabs whenever it can and drags; slow to react, a little careless at the edge
  grabby: { like: { centre: 0.5, push: 0.8, flank: 0.3, bait: 0.3, guard: 0.4, grab: 1.7, flip: 1, spin: 1, dash: 1 }, react: 12, every: 8, edge: 2.6, aim: 0.6, slip: 0.12, patience: 140, showy: 0.5, open: 120 },
  // careful (Varkárni): keeps to the middle and guards the edge; waits for the moment to flip
  careful: { like: { centre: 0.8, push: 1.2, flank: 0.4, bait: 0.9, guard: 1.3, grab: 1, flip: 2.2, spin: 1, dash: 1 }, react: 12, every: 6, edge: 3.6, aim: 0.5, slip: 0.1, patience: 90, showy: 0.3, open: 120 },
};

/**
 * A style leaned by a personality (its `lean`: tactic id → a factor near 1, and how showy it is): the same style,
 * liking those tactics a little more or less, showing off as often as the personality does.
 * @param {Style} style
 * @param {{ like: Record<string, number>, showy: number }} lean
 * @returns {Style}
 */
export function leaned(style, lean) {
  const like = { ...style.like };
  for (const [id, k] of Object.entries(lean.like)) like[id] = (like[id] ?? 1) * k;
  return { ...style, like, showy: lean.showy };
}

const KEEP = 1.25;           // the running tactic's score counts this much more (commitment) …
const HOLD = 24;             // … and twice that in its first this many steps (0.4 s), so it hardly ever dithers …
const BUSY = 2;              // … and this much more again in the middle of a move (the claw open, the plate down)
const NEAR_BEST = 0.9;       // tactics within this share of the best one may be picked
const TIRED = { ticks: 180, by: 0.6 };              // a tactic that failed scores this much less for this many steps
const STUCK = { ticks: 50, speed: 0.8, back: 36 };   // wheels driven, slower than this for this many steps: back off this many
// pushed it this much nearer an edge in a while, or else back off this many steps – and then rather come from the side
// for this many more
const BREAK = { gain: 1.2, back: 30, side: 75 };
// a clinch: the robots touch and neither has roamed further than `spread` units in the last `window` steps (1¼ s: a robot
// that shoves the other on goes further than that; one that jiggles on the spot, forwards and back, doesn't) – and has
// stayed so for `ticks` more steps: time to break it off. It backs off for `back` steps (a feint or a tool try backs
// off further, to have room: `far`)
export const CLINCH = { window: 75, spread: 2, ticks: 10, back: 36, far: 48 };

/**
 * Where a robot has been over its last `size` steps: add(x, z) every step, spread() = how far apart the places it has
 * been at are (the diagonal of the box round them; Infinity until it has been watched that long), clear() starts over. Pure.
 * @param {number} size
 */
export function createTrail(size) {
  const xs = new Float64Array(size), zs = new Float64Array(size);
  let n = 0;
  return {
    /** Note where the robot is now. */
    add(x, z) { xs[n % size] = x; zs[n % size] = z; n++; },
    /** Forget where it has been (it was moved by hand: the places before don't count). */
    clear() { n = 0; },
    /** How far the places of the last `size` steps reach (the box round them, corner to corner). */
    spread() {
      if (n < size) return Infinity;
      return Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs));
    },
  };
}
// the opening (a style's `open` steps): the robot goes for the middle until it is within `near` units of it or the other
// robot is within `apart` units
const OPEN = { near: 2.5, apart: 7 };
// held in a claw, a robot wriggles free (backing off, turning) when it is no heavier than the claw robot and digs in (the
// wheels pull against it at throttle `pull`) when it is much heavier – in between a blend of the two, from `from` × the
// claw robot's weight to `to` × (no weight where it suddenly cannot be dragged)
const RESIST = { from: 1.2, to: 1.5, pull: 0.2 };

/** How far a robot held in a claw goes from wriggling free (0) to digging in (1): `ratio` = its weight ÷ the claw robot's. */
export const digIn = ratio => span(ratio, RESIST.from, RESIST.to);
const EDGE = { room: 1 };                           // the edge reflex brakes when the floor left is less than this plus the way it would slide
const WRIGGLE = { up: 0.88, ticks: 28, pump: 8 };   // tipped this far (its up) against it, or lifted or grabbed: back off, turning, this many steps, the arm pumping
// getting up: every arm swings all the way down, waits `hold` steps there, all the way up, waits, and so on – but goes
// on pushing at an end as long as it still lifts the robot (its up grows by `rising` within `hold` steps), for at most
// `most` steps. On its back (its up under `back`) only its first arm swings: a push on one side rolls it onto its side
const RIGHT = { hold: 12, rising: 0.01, most: 90, back: -0.5 };
// the show: a taunt lasts `taunt` steps (only further than `edge` units from an edge), its honks and arm pumps keep
// time every `beat` steps; a bow lasts `bow` steps, its nose bobbing in the first `bob`
export const SHOW = { taunt: 45, edge: 4, beat: 8, bow: 60, bob: 12 };

/**
 * What a robot looks like to its own brain at one step (src/arena/bout.js writes it): where it stands (x, z), the way it
 * faces (heading: radians, 0 = +z, growing towards +x), its speed over the floor (vx, vz), how upright it is (up: 1
 * upright, 0 on its side), how far it is from the nearest edge (edge, units; below 0 outside), whether the two robots
 * touch (touch), its arms (the arm joints of src/sim/limbs.js: at, span, floor – radians from up), how open its claw
 * is (claw, 0–1), its tools where they are now (tools: kind, part n, x, y, z, gap = how far the tool's place is from the
 * other robot, live = it has power and is still on), how full its boosters' tank is (tank, 0–1), the fight step its
 * tool last hit the other robot (hitAt) and what has happened to it (fx: src/arena/effects.js).
 * @typedef {{ x: number, z: number, heading: number, vx: number, vz: number, up: number, edge: number, touch: boolean,
 *   arms: { at: number, span: number, floor: number }[], claw: number,
 *   tools: { kind: string, n: number, x: number, y: number, z: number, gap: number, live: boolean }[],
 *   tank: number, hitAt: number,
 *   fx: { dizzy: number, hot: number, lifted: boolean, flipped: boolean, grabbed: boolean, holding: boolean } }} Sight
 */

/**
 * The other robot as a brain remembers it (a copy of its sight a few steps old): where it was, which way it faced, its
 * speed, how upright, its edge distance, how open its claw was, whether it held or was held, and whether it lay down.
 * @typedef {{ x: number, z: number, heading: number, vx: number, vz: number, up: number, edge: number, claw: number, holding: boolean, grabbed: boolean, down: boolean }} Picture
 */

/**
 * The buttons a brain presses at one step – the same as his in the hall (src/ui/drive.js): forward and turn (−1 … 1),
 * arm (1 up, −1 down, 0 none) on servo number `servo` (an index into its arms; −1: every arm at once, as a program's arm
 * block moves them), claw (1 open, −1 close), boost and horn (1 held).
 * @typedef {{ forward: number, turn: number, arm: number, servo: number, claw: number, boost: number, horn: number }} Order
 */

/** A blank picture of a robot. @returns {Picture} */
const blank = () => ({ x: 0, z: 0, heading: 0, vx: 0, vz: 0, up: 1, edge: 10, claw: 0, holding: false, grabbed: false, down: false });

/** Copy what a brain remembers of a robot's sight into a picture. @param {Sight} s @param {Picture} p */
function remember(s, p) {
  p.x = s.x; p.z = s.z; p.heading = s.heading; p.vx = s.vx; p.vz = s.vz; p.up = s.up; p.edge = s.edge;
  p.claw = s.claw; p.holding = s.fx.holding; p.grabbed = s.fx.grabbed; p.down = s.fx.flipped;
}

/**
 * Make a brain for one robot. rng: its own seeded random numbers (src/core/rng.js); style: one of STYLES (leaned by its personality); mine and
 * theirs: the two robots' fight sheets (src/arena/read.js); note(event): where its events go (the bout's log). The ring
 * is a square round 0, 0 (src/arena/ring.js). Returns { think(me, foe, tick), tactic, tactics, bow(t) }: think
 * gives the buttons for this step from what it sees of itself (me) and of the other robot (foe) – it keeps its own
 * memory of the other robot, so the picture it acts on is `react` steps old; tactics = the ids its build can do; bow
 * gives the loser's buttons after the bout.
 * @param {{ next: () => number, range: (a: number, b: number) => number, chance: (p: number) => boolean }} rng
 * @param {Style} style
 * @param {import('./read.js').Sheet} mine
 * @param {import('./read.js').Sheet} theirs
 * @param {(event: Record<string, any>) => void} [note]
 */
export function createBrain(rng, style, mine, theirs, note = () => {}) {
  const pictures = Array.from({ length: style.react + 1 }, blank);   // the other robot at the last react + 1 steps
  let seen = 0;
  const usable = TACTICS.filter(t => (style.like[t.id] ?? 1) > 0 && t.needs(mine, theirs));
  const byId = new Map(usable.map(t => [t.id, t]));
  /** @type {Order} */
  const order = { forward: 0, turn: 0, arm: 0, servo: 0, claw: 0, boost: 0, horn: 0 };
  /** @type {import('./tactics.js').Mind} */
  const m = {
    me: null, foe: pictures[0], c: { dist: 0, closing: 0, faces: 0, myFace: 0, myEdge: 0, foeEdge: 0 }, tick: 0,
    mine, theirs, opening: false, running: 'centre', plan: {}, side: 1, aimX: 0, aimZ: 0, sideUntil: -1, order, note, done: '',
    tool: kind => m.me.tools.find(t => t.kind === kind),
  };
  let tactic = m.running, since = -Infinity, reflex = '', before = '';   // (before: the reflex at the end of the step before)
  const trails = [createTrail(CLINCH.window), createTrail(CLINCH.window)];   // where it and the other robot have been
  let slowFor = 0, backUntil = -1, stall = 0, stallEdge = 0, locked = 0, then = '';   // (then: the tactic it starts once it has backed off)
  let sawDown = false, showUntil = -1, bowed = false;
  // how it shows off: honking with a horn, else waving a lifting arm, else spinning on the spot
  const lifter = mine.arms.find(a => a.lifts), move = mine.horns ? 'honk' : lifter ? 'wave' : 'spin';
  const dig = digIn(mine.mass / theirs.mass);   // held in a claw: how much of the way from wriggling free (0) to digging in (1) it goes
  const tired = new Map();                           // tactic id → the step until which it is liked less

  /** The tactic becomes `id` (at step tick): a fresh plan and side, and the log hears of it. */
  function start(id, tick) {
    tactic = id; m.running = id; since = tick; m.plan = {}; m.done = '';
    m.side = rng.chance(0.5) ? 1 : -1;
    note({ kind: 'tactic', id });
  }

  /** The moment's numbers (into m.c): how far apart, how fast it comes, who faces whom, how near each is to an edge. */
  function measure() {
    const { me, foe, c } = m, dx = foe.x - me.x, dz = foe.z - me.z, dist = Math.hypot(dx, dz) || 1e-6;
    c.dist = dist;
    c.closing = (foe.vx * -dx + foe.vz * -dz) / dist;
    c.faces = Math.cos(wrap(Math.atan2(-dx, -dz) - foe.heading));
    c.myFace = Math.cos(wrap(Math.atan2(dx, dz) - me.heading));
    c.myEdge = me.edge; c.foeEdge = foe.edge;
  }

  /** Think: pick the tactic for the next moment (with commitment, a pick among the nearly best, now and then a slip). */
  function choose(tick) {
    /** @type {[string, number][]} */
    const ranked = [];
    for (const t of usable) {
      let v = t.score(m) * (style.like[t.id] ?? 1) * (tick < (tired.get(t.id) ?? -1) ? TIRED.by : 1);
      if (t.id === tactic) v *= (tick - since < HOLD ? KEEP * 2 : KEEP) * (m.plan.busy ? BUSY : 1);
      if (v > 0) ranked.push([t.id, v * rng.range(0.9, 1.1)]);
    }
    ranked.sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
    if (!ranked.length) return;
    const good = ranked.filter(([, v]) => v >= ranked[0][1] * NEAR_BEST);
    let pick = good[Math.floor(rng.next() * good.length)][0];
    // a slip happens when it changes its mind: now and then it takes the second best instead (or keeps on as it was)
    if (pick !== tactic && ranked.length > 1 && rng.chance(style.slip)) pick = ranked[1][0];
    // the opening: first everyone takes the middle – so the first clash is in the middle of the ring, not in a corner
    if (m.opening) pick = 'centre';
    if (pick !== tactic) start(pick, tick);
    // where it aims on the other robot wanders a little each think (a sloppier style wanders further)
    m.aimX = rng.range(-style.aim, style.aim); m.aimZ = rng.range(-style.aim, style.aim);
  }

  /**
   * Break a clinch (or a stalemate) off at step tick: it backs off, and then does one of three things, picked by its
   * style's liking for them (and what its build can do): circle (come again from the side), feint (back off further, then
   * charge straight at it) or a tool try (its flip, grab, spin or dash, started after backing off). What it was doing
   * counts as failed for a while, so the same thing is not picked again at once.
   */
  function breakOff(tick) {
    /** @type {[string, number][]} */
    const options = [['circle', style.like.flank ?? 1]];
    if (byId.has('push')) options.push(['feint', style.like.push ?? 1]);
    for (const id of ['flip', 'grab', 'spin', 'dash']) if (byId.has(id) && id !== tactic) options.push([id, (style.like[id] ?? 1) * 1.5]);
    let pick = rng.next() * options.reduce((sum, [, w]) => sum + w, 0), move = options[0][0];
    for (const [id, w] of options) { move = id; if ((pick -= w) < 0) break; }
    m.side = rng.chance(0.5) ? 1 : -1;
    tired.set(tactic, tick + TIRED.ticks);
    const room = move === 'circle' ? CLINCH.back : CLINCH.far;
    backUntil = tick + room;
    if (move === 'circle') m.sideUntil = backUntil + BREAK.side;
    then = move === 'circle' ? '' : move === 'feint' ? 'push' : move;
    locked = 0; stall = 0;
    note({ kind: 'break', move });
  }

  /** A reflex `id` takes over this step (the log hears when one starts: it wasn't the reflex of the step before). Returns the order. */
  function reflexed(id) {
    if (before !== id) note({ kind: 'reflex', id });
    reflex = id;
    return order;
  }

  // getting up: where its arms go now (1 up, −1 down), the step they got there (−1: not yet), the step the push last
  // lifted the robot, and how upright it was then
  let way = -1, reached = -1, lifted = -1, best = 0;
  /**
   * On its side or back: swing every arm it has (servo arms, claws on arms, a flipper plate, tentacles) all the way down
   * and up again (on its back only the first, to roll it onto its side), waiting a moment at each end – and pushing on
   * while that lifts it: the arms push it off the canvas (src/arena/help.js helps when it is nearly up). With nothing
   * to push with it can only wait (the count).
   */
  function getUp(tick) {
    if (!lifter) return;
    const j = m.me.arms[lifter.index], there = way > 0 ? j.at <= 0.02 : j.at >= Math.min(j.floor, j.span) - 0.02;
    if (there && reached < 0) { reached = lifted = tick; best = m.me.up; }
    // (at an end it waits a moment – and on, as long as the push still lifts it: it doesn't let go of what works)
    if (reached >= 0 && m.me.up > best + RIGHT.rising) { best = m.me.up; lifted = tick; }
    if (reached >= 0 && (tick - lifted >= RIGHT.hold || tick - reached >= RIGHT.most)) { way = -way; reached = -1; }
    order.servo = m.me.up < RIGHT.back ? lifter.index : -1; order.arm = way;
  }

  /** Swing the first lifting arm up and down (wriggling free, showing off): up for `every` steps, down for as many. */
  function pump(tick, every) {
    if (!lifter) return;
    order.servo = lifter.index;
    order.arm = Math.floor(tick / every) % 2 ? -1 : 1;
  }

  /** The taunt's buttons at step tick: honks in time, the arm waved, or a spin on the spot (`move`). */
  function taunt(tick) {
    const beat = Math.floor(tick / SHOW.beat) % 2;
    if (move === 'honk') { order.horn = beat; order.turn = beat ? 0.5 : -0.5; }
    else if (move === 'wave') pump(tick, SHOW.beat);
    else order.turn = m.side;
  }

  return {
    /** The tactic it is following now (an id of src/arena/tactics.js), or the reflex that has taken over. */
    get tactic() { return reflex || tactic; },
    /** The tactics its build can do (ids). */
    tactics: usable.map(t => t.id),

    /**
     * The buttons for this step. me = how its own robot is now, foe = how the other robot is now (it is remembered
     * and acted on `react` steps late), tick = the fight's step.
     * @param {Sight} me
     * @param {Sight} foe
     * @param {number} tick
     */
    think(me, foe, tick) {
      remember(foe, pictures[seen % pictures.length]);
      seen++;
      m.foe = pictures[seen >= pictures.length ? seen % pictures.length : 0];
      m.me = me; m.tick = tick; before = reflex;
      trails[0].add(me.x, me.z); trails[1].add(m.foe.x, m.foe.z);
      if (me.fx.dizzy) return reflexed('dizzy');                       // it can't think: it keeps doing what it did
      const drove = order.forward;                                     // (what it told its wheels last step)
      order.forward = 0; order.turn = 0; order.arm = 0; order.claw = 0; order.boost = 0; order.horn = 0;
      measure();
      m.opening = tick < style.open && byId.has('centre') && Math.hypot(me.x, me.z) > OPEN.near && m.c.dist > OPEN.apart;
      if (tick % style.every === 0) choose(tick);
      const old = m.foe;

      if (me.fx.hot) return reflexed('rest');                          // the wheels let go: it can only wait
      if (me.fx.flipped) {                                             // on its side or back: push itself over with its arms
        getUp(tick);
        return reflexed('right');
      }
      // the other robot went down: a showy brain taunts it a moment (once a time it goes down), away from the edges
      if (old.down && !sawDown && me.edge > SHOW.edge && rng.chance(style.showy)) {
        showUntil = tick + SHOW.taunt;
        note({ kind: 'show', what: 'taunt', move });
      }
      sawDown = old.down;
      if (tick < showUntil) {
        taunt(tick);
        return reflexed('show');
      }
      // stuck: told to drive, going nowhere, not against the other robot – back off, turning
      slowFor = drove > 0.5 && Math.hypot(me.vx, me.vz) < STUCK.speed && !me.touch ? slowFor + 1 : 0;
      if (slowFor > STUCK.ticks) { backUntil = tick + STUCK.back; slowFor = 0; reflexed('unstick'); }
      // touching, and the other robot gets no nearer an edge: out of patience, it backs off to come again from the side
      // (not in the middle of a move: a grab or a flip has its own patience)
      if (!me.touch || tick < backUntil || m.plan.busy) stall = 0;
      else if (stall++ === 0 || old.edge < stallEdge - BREAK.gain) { stall = 1; stallEdge = old.edge; }
      // a clinch: touching, neither has got far for a while (not while one holds the other in a claw: that has its own logic)
      const still = me.touch && !me.fx.holding && !me.fx.grabbed && tick >= backUntil && trails[0].spread() < CLINCH.spread && trails[1].spread() < CLINCH.spread;
      locked = still ? locked + 1 : 0;
      if (stall > (me.edge < 3 ? style.patience / 2 : style.patience) || locked > CLINCH.ticks) {     // (pressed against the edge itself: sooner)
        breakOff(tick);
        reflexed('break');
      }
      // being lifted, held or tipped back against it: wriggle free (it notices at its own reaction speed)
      const caught = me.fx.lifted || (me.up < WRIGGLE.up && me.touch && !m.plan.busy);
      if (caught && tick >= backUntil && tick % style.every === 0) {
        backUntil = tick + WRIGGLE.ticks; m.side = rng.chance(0.5) ? 1 : -1;
        reflexed('wriggle');
      }
      if (me.fx.grabbed) {                                             // held in a claw: wriggle free or dig in (wheels pulling against it), by weight
        reflexed(dig > 0.5 ? 'resist' : 'wriggle');
        toward(m, old.x, old.z, RESIST.pull);
        order.forward = dig * order.forward - (1 - dig);
        order.turn = dig * order.turn + (1 - dig) * m.side;
        pump(tick, WRIGGLE.pump);
      } else if (tick < backUntil) {                                   // backwards in a tight arc, out of its way
        order.forward = -1; order.turn = m.side;
        if (reflex === 'wriggle') pump(tick, WRIGGLE.pump);
      } else {
        reflex = '';
        if (then) { start(then, tick); then = ''; }                    // (backed off: now the feint's charge or the tool try)
        const t = byId.get(tactic);
        t?.act(m);                                                     // (no tactic it can do: it stands)
        if (m.done) {                                                  // finished, or gave up: think again now
          note({ kind: 'done', id: tactic, ok: m.done === 'ok' });
          if (m.done === 'miss') tired.set(tactic, tick + TIRED.ticks);
          since = -Infinity; m.done = '';
          const was = tactic;
          choose(tick);
          if (tactic === was) start(was, tick);                        // the same again: a fresh try
        }
      }
      // the last word: near the edge, going out (forwards or backwards) – steer for the middle instead, unless it is
      // shoving the other robot right in front of it
      const out = Math.cos(wrap(Math.atan2(me.x, me.z) - me.heading - (order.forward < 0 ? Math.PI : 0)));   // > 0: it goes away from the middle
      const shoving = order.forward > 0 && me.touch && Math.cos(wrap(Math.atan2(old.x - me.x, old.z - me.z) - me.heading)) > 0.7;
      if (!shoving && me.edge < EDGE.room + skid(me)) {                // (too fast to stop before the edge: brake)
        slowFor = 0;
        brake(m);
        return reflexed('edge');
      }
      if (me.edge < style.edge && order.forward && out > 0.2 && !shoving) {
        slowFor = 0;
        toward(m, 0, 0, 0.8);
        return reflexed('edge');
      }
      return order;
    },

    /**
     * After losing, back on its wheels: a bow, t steps into it (1 … SHOW.bow) – a little roll forward and back so its
     * nose bobs, and a lifting arm dipping down and up again.
     * @param {number} t
     */
    bow(t) {
      if (!bowed) { bowed = true; note({ kind: 'show', what: 'bow' }); }
      order.forward = t < SHOW.bob / 2 ? 0.5 : t < SHOW.bob ? -0.5 : 0;
      order.turn = 0; order.claw = 0; order.boost = 0; order.horn = 0; order.arm = 0;
      if (lifter) { order.servo = lifter.index; order.arm = t < SHOW.bow / 2 ? -1 : 1; }
      return order;
    },
  };
}
