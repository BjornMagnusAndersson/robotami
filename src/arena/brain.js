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
     break    touching it, and it gets no nearer an edge: after a
              while (its patience) it breaks off and tries something
              else – comes again from the side, feints (backs off, then
              charges straight at it) or tries its tool (a flip, a
              grab, a dash). Which one is its style's liking and its
              build. (A clinch the brains can't undo is parted by the
              referee: src/arena/clinch.js, bout.js) A robot losing a
              shove (pushed back 2 units with room behind it) does the
              same now and then (its style's `backs`): it backs off and
              charges again instead of grinding
     resist   held in a claw: dig in, the wheels
              pulling against it, the arm swinging – the heavier, the harder; a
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
   masked show-wrestling). Every robot has its own flourish (FLAIR:
   its personality's, the first its build can do) – honk-honk, an
   arm flexed, a spin on the spot, a bouncy rock, a shy little
   wiggle:
     face-off  in the countdown both swagger with it, then square up
     taunt     it has just won an exchange – shoved the other robot
               back, knocked something off it, popped a plug, or the
               referee parted them – or the other robot went down: a
               showy brain shows off a moment, when it is safe (away
               from the edges, the other robot not coming)
     come on   backed off to charge again (above): it rocks forwards
               and back facing the other robot, then the run-up
     crowd     (lucha libre: playing to the crowd) it just tipped the
               other robot over or knocked something off it: it stops,
               turns its back on it to face the fans and does its
               flourish – a moment the other one may use to get up and
               come back (it ends when it is touched)
     stare     the referee has just parted the two: it backs round the
               other robot, sideways, facing it (the stare-down), then
               "come on!" and the charge
     angry     something was knocked off it (a piece, a plug, the air
               of a tyre): it stops a moment (it looks at what it lost:
               the picture), steams, backs up and charges – now it's
               personal
     feint     a push from afar now and then is a feint: straight at it,
               then a swerve, and in from the side (src/arena/tactics.js)
     hunt      it goes for the other robot's plugs (src/arena/
               tactics.js 'hunt'), and pops one
     bow       the loser of a round bows (its nose bobs, an arm dips):
               as the next round's countdown starts, or after the
               fight back on its wheels; the round's winner flourishes (1.5 s) and then bows
               at once (the fight's winner dances its victory dance
               instead: src/arena/bout.js)
   Each goes into the log ('show', what: faceoff, taunt, comeon,
   feint, hunt, pop, bow, crowd, stare, angry – the cheer and a
   fired-up face-off are the bout's) for the picture.
   A robot's personality (src/parts/personality.js) leans its style a
   little (leaned): flavour, never a stat (FIGHTS.md §3.6).
   Everything it does goes into the bout's log (note): the tactic it
   picks, the reflexes, its tells (the claw opens, the plate goes
   down) and its moves.
   Pure: no clock, no Math.random – only tick counts and the seeded
   random numbers it is given (src/core/rng.js).
   --------------------------------------------------------------- */
import { span } from '../core/ease.js';
import { TACTICS, FLIP, toward, wrap, skid, brake, armTo, armsTo, hammers } from './tactics.js';

/**
 * A style (a personality): how much it likes each tactic (like: tactic id → weight; 0 = never), how many steps old its
 * picture of the other robot is (react), how often it thinks (every, in steps), how far from the edge it starts to
 * worry (edge, units), how far its aim wanders (aim, units), its chance of a sensible mistake (slip), how many steps
 * it pushes against the other robot without getting it nearer an edge before it tries something else (patience) and
 * its chance of showing off when it has won an exchange or the other robot went down (showy), for how many steps at the
 * start it goes for the middle first, so that the first clash is there and not in a corner (open), its chance of backing
 * off to charge again when it is losing a shove (backs), its chance of making a push from afar a feint (feint) and its
 * flourishes – the first of them its build can do is its own (flair: moves of FLAIR's lists; leaned() gives them) and whether
 * its flipper plate also works between flips (crew: his robot's only – the other robots' balance was tuned without it).
 * @typedef {{ like: Record<string, number>, react: number, every: number, edge: number, aim: number, slip: number, patience: number, showy: number, open: number, backs: number, feint: number, flair: string[], crew?: boolean }} Style
 */

/** @type {Record<string, Style>} */
export const STYLES = {
  // his robot: as clever as Hannes can make it, the same in every fight (FIGHTS.md §3.5) – it uses what he built
  his: { like: { centre: 0.9, push: 1.25, flank: 0.9, bait: 1, guard: 0.8, grab: 1.3, flip: 1.4, spin: 1.4, dash: 1.2, hunt: 1.3, bonk: 1.3 }, react: 8, every: 6, edge: 3, aim: 0.4, slip: 0.05, patience: 110, showy: 0.6, open: 0, backs: 0.6, feint: 0.35, flair: [], crew: true },
  // pushy (Frekja): loves to shove, charges straight, rides close to the edge, reacts a little slower – and seldom backs
  // off when it is losing a shove (it keeps on pushing)
  pushy: { like: { centre: 0.7, push: 1.25, flank: 0.6, bait: 0.5, guard: 0.4, grab: 0.8, flip: 0.8, spin: 0.8, dash: 1.3, hunt: 0.6 }, react: 16, every: 8, edge: 2.2, aim: 0.9, slip: 0.15, patience: 110, showy: 0.9, open: 0, backs: 0.4, feint: 0.2, flair: [] },
  // grabby (Krabbi): grabs whenever it can and drags; slow to react, a little careless at the edge
  grabby: { like: { centre: 0.5, push: 0.8, flank: 0.3, bait: 0.3, guard: 0.4, grab: 1.7, flip: 1, spin: 1, dash: 1, hunt: 1 }, react: 12, every: 8, edge: 2.6, aim: 0.6, slip: 0.12, patience: 140, showy: 0.5, open: 120, backs: 0.5, feint: 0.15, flair: [] },
  // careful (Varkárni): keeps to the middle and guards the edge; waits for the moment to flip
  careful: { like: { centre: 0.8, push: 1.2, flank: 0.4, bait: 0.9, guard: 1.3, grab: 1, flip: 2.2, spin: 1, dash: 1, hunt: 1.2 }, react: 12, every: 6, edge: 3.6, aim: 0.5, slip: 0.1, patience: 90, showy: 0.3, open: 120, backs: 0.8, feint: 0.4, flair: [] },
};

/**
 * Each personality's flourishes (keys of src/parts/personality.js), the one it likes best first: the first its build can
 * do is what it does in the face-off, a taunt and a round's win (see flourish in createBrain). Kátur bounces, Feiminn
 * only wiggles a little, Montinn honks and flexes, Syfjaður stretches its arm.
 * @type {Record<string, string[]>}
 */
export const FLAIR = {
  cheerful: ['rock', 'honk', 'flex', 'spin'],
  shy: ['peek'],
  showoff: ['honk', 'flex', 'spin'],
  sleepy: ['flex', 'peek'],
};
// what a robot does when none of its own flourishes fits its build (no arm: a honk or a rock; no horn: a rock)
const FLAIR_ELSE = ['honk', 'flex', 'rock'];

/**
 * A style leaned by a personality (its `lean`: tactic id → a factor near 1, and how showy it is; its key: its
 * flourishes, FLAIR): the same style, liking those tactics a little more or less, showing off as often as the
 * personality does, in its own way.
 * @param {Style} style
 * @param {{ like: Record<string, number>, showy: number }} lean
 * @param {string} [key] the personality's key
 * @returns {Style}
 */
export function leaned(style, lean, key = 'cheerful') {
  const like = { ...style.like };
  for (const [id, k] of Object.entries(lean.like)) like[id] = (like[id] ?? 1) * k;
  return { ...style, like, showy: lean.showy, flair: FLAIR[key] ?? FLAIR.cheerful };
}

const KEEP = 1.25;           // the running tactic's score counts this much more (commitment) …
const HOLD = 24;             // … and twice that in its first this many steps (0.4 s), so it hardly ever dithers …
const BUSY = 2;              // … and this much more again in the middle of a move (the claw open, the plate down)
const NEAR_BEST = 0.9;       // tactics within this share of the best one may be picked
const TIRED = { ticks: 180, by: 0.6 };              // a tactic that failed scores this much less for this many steps
const STUCK = { ticks: 50, speed: 0.8, back: 36 };   // wheels driven, slower than this for this many steps: back off this many
// pushed it this much nearer an edge in a while, or else break off: back off `back` steps (a circle) or `far` steps (a
// feint or a tool try backs off further, to have room), and after a circle come from the side for `side` more
const BREAK = { gain: 1.2, back: 30, far: 48, side: 75 };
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
const WRIGGLE = { up: 0.88, ticks: 28 };   // tipped this far (its up) against it, or lifted or grabbed: back off, turning, this many steps, the arm swinging
// getting up: every arm swings all the way down, waits `hold` steps there, all the way up, waits, and so on – but goes
// on pushing at an end as long as it still lifts the robot (its up grows by `rising` within `hold` steps), for at most
// `most` steps. On its back (its up under `back`) only its first arm swings: a push on one side rolls it onto its side
const RIGHT = { hold: 12, rising: 0.01, most: 90, back: -0.5 };
// the show: a taunt lasts `taunt` steps – only further than `edge` units from an edge, the other robot further than `far`
// units and not coming on faster than `closing` units/s, at most one every `gap` steps, within `wait` steps of the
// exchange it won; it ends early when the other robot comes within `near` or on faster than `cut`. Its honks and arm
// pumps keep time every `beat` steps; a bow lasts `bow` steps, its nose bobbing in the first `bob`; a round's winner
// flourishes for `flourish` steps
export const SHOW = { taunt: 45, edge: 4, far: 8, closing: 1.5, gap: 300, wait: 120, near: 7.2, cut: 2, beat: 8, bow: 60, bob: 12, flourish: 90 };
// the face-off in the countdown: it swaggers from `from` steps before the start until `square` steps before it, then turns back the way it stood
export const FACE = { from: 110, square: 60 };
// an exchange: one robot shoved the other back this many units (along the line between them as they met) while they
// touched; a contact is over after `apart` steps without touching
const SHOVE = { back: 2, apart: 20 };
// losing a shove, it backs off (when it has `room` units from the edge behind it); backed off to charge again, it rocks
// forwards and back for `ticks` steps facing the other robot (the "come on!") – if the other robot is further than `near`
// units and not coming on faster than `coming` units/s, and until it comes within `near` or faster than `cut`
const BACK = { room: 3.5 };
export const ROCK = { ticks: 36, near: 6.8, coming: 1, cut: 2 };
// the lucha moments: playing to the crowd lasts `ticks` steps, the first `turn` of them turning to the fans, its chance
// `chance` + `showy` × the style's showy (a show-off plays to the crowd almost always; only further than SHOW.edge from
// an edge); the stare-down after the referee parts them lasts `ticks`, circling at `throttle`, then "come on!" and the
// charge; angry: it stands `look` steps (looking at what it lost), backs up `back` steps and charges; its free arms
// strike for `blow` steps, then sway up and `to` radians down from up, `half` steps each way
export const LUCHA = { blow: 24, sway: { half: 60, to: 0.9 }, crowd: { ticks: 40, turn: 14, chance: 0.2, showy: 0.8 }, stare: { ticks: 60, throttle: 0.55 }, angry: { look: 24, back: 24 } };

/**
 * What a robot looks like to its own brain at one step (src/arena/bout.js writes it): where it stands (x, z), the way it
 * faces (heading: radians, 0 = +z, growing towards +x), its speed over the floor (vx, vz), how upright it is (up: 1
 * upright, 0 on its side), how far it is from the nearest edge (edge, units; below 0 outside), whether the two robots
 * touch (touch), its arms (the arm joints of src/sim/limbs.js: at, span, floor – radians from up), how open its claw
 * is (claw, 0–1), its tools where they are now (tools: kind, part n, x, y, z, gap = how far the tool's place is from the
 * other robot, live = it has power and is still on), its cables' plugs where they are now (ports: wire, n = the part
 * it feeds, x, y, z, live = still plugged in), how full its boosters' tank is (tank, 0–1), the fight step its tool last
 * hit the other robot (hitAt), the fight step the referee last parted the two (parted) and what has happened to it (fx:
 * src/arena/effects.js – lost: the parts that came off, unplugged: the wires pulled out).
 * @typedef {{ x: number, z: number, heading: number, vx: number, vz: number, up: number, edge: number, touch: boolean,
 *   arms: { at: number, span: number, floor: number }[], claw: number,
 *   tools: { kind: string, n: number, x: number, y: number, z: number, gap: number, live: boolean }[],
 *   ports: { wire: number, n: number, x: number, y: number, z: number, live: boolean }[],
 *   tank: number, hitAt: number, parted: number,
 *   fx: { dizzy: number, hot: number, lifted: boolean, flipped: boolean, grabbed: boolean, holding: boolean, lost: number[], unplugged: number[], flat: string[] } }} Sight
 */

/**
 * The other robot as a brain remembers it (a copy of its sight a few steps old): where it was, which way it faced, its
 * speed, how upright, its edge distance, how open its claw was, whether it held or was held, and whether it lay down.
 * @typedef {{ x: number, z: number, heading: number, vx: number, vz: number, up: number, edge: number, claw: number, holding: boolean, grabbed: boolean, down: boolean }} Picture
 */

/**
 * The buttons a brain presses at one step – the same as his in the hall (src/ui/drive.js): forward and turn (−1 … 1),
 * arm (1 up, −1 down, 0 none) on servo number `servo` (an index into its arms; −1: every arm at once, as a program's arm
 * block moves them), claw (1 open, −1 close), boost, horn and throw (1 held).
 * @typedef {{ forward: number, turn: number, arm: number, servo: number, claw: number, boost: number, horn: number, throw: number }} Order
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
 * is a square round 0, 0 (src/arena/ring.js). Returns { think(me, foe, tick), faceOff(before, me), bow(t),
 * cheer(t, me), tactic, tactics, move }: think gives the buttons for this step from what it sees of itself (me)
 * and of the other robot (foe) – it keeps its own memory of the other robot, so the picture it acts on is `react` steps
 * old; tactics = the ids its build can do; faceOff gives its buttons in the countdown, bow the loser's buttons after a
 * round, cheer the round winner's; move = its own flourish (FLAIR; '': none fits its build).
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
  const order = { forward: 0, turn: 0, arm: 0, servo: 0, claw: 0, boost: 0, horn: 0, throw: 0 };
  /** @type {import('./tactics.js').Mind} */
  const m = {
    me: null, foe: pictures[0], them: null, c: { dist: 0, closing: 0, faces: 0, myFace: 0, myEdge: 0, foeEdge: 0 }, tick: 0,
    mine, theirs, opening: false, running: 'centre', plan: {}, side: 1, aimX: 0, aimZ: 0, sideUntil: -1, order, note, done: '',
    ended: {}, feint: style.feint, chance: p => rng.chance(p),
    tool: kind => m.me.tools.find(t => t.kind === kind),
  };
  let tactic = m.running, since = -Infinity, reflex = '', before = '';   // (before: the reflex at the end of the step before)
  let slowFor = 0, backUntil = -1, stall = 0, stallEdge = 0, then = '';   // (then: the tactic it starts once it has backed off)
  let rocks = false, rockFrom = 0, rockUntil = -1;   // backed off to charge: does it rock first ("come on!"), from when, until when
  let sawDown = false, showFrom = 0, showUntil = -1, lastShow = -Infinity, bowAt = Infinity;   // (bowAt: how far into its bow it was a step ago)
  let stance = 0, rest = -1;                         // the way it faced as its face-off began, where its lifting arm was (it goes back to both)
  let won = -1, why = '';                            // it won an exchange: it may show off until step `won` (why: how it won it)
  let losses = 0, parted = -Infinity;                // the other robot's pieces lost and plugs pulled, the referee's last parting, as seen
  let knocked = -1, crowd = false, stareUntil = -1, hurt = 0, angryAt = -Infinity;   // it just knocked something off; playing to the crowd now; the stare-down until; its own losses seen; when it got angry
  /** @type {{ fx: number, fz: number, mx: number, mz: number, ux: number, uz: number, won: boolean, lost: boolean } | null} */
  let contact = null;                                // the touch now: where both were as it began, the line between them, who has shoved whom back
  let apart = 0;                                     // steps since they last touched
  // its lifting arm: a servo arm rather than a flipper plate (the flipper has its own tactic; the arm flexes, struggles, gets it up)
  const lifter = mine.arms.find(a => a.lifts && a.id !== 'flipper') ?? mine.arms.find(a => a.lifts);
  // all its servo arms (not a flipper plate): they swing together when they are all its lifting arms, else in turn
  const arms = hammers(mine), together = arms.length > 1 && mine.arms.every(a => !a.lifts || arms.includes(a));
  let turn = 0;                                      // which of its arms swings now (in turn)
  // the arms a tactic moves itself: the first claw's (grab, hunt – and never anything else: a claw arm held out sways its robot off its
  // feet), the first lifter's (flip: a plate's arm and its own, a fork's arm), the first spinner's (spin); bonk swings them all. Every
  // other arm – a plain arm, a second claw's – is free: it works in whatever tactic runs (below)
  const owns = new Map([[mine.lifters[0]?.servo, ['flip']], [mine.lifters[0]?.carrier, ['flip']], [mine.spinners[0]?.carrier, ['spin']]]);
  /** Its arms free to work while the tactic `id` runs. @param {string} id */
  const crew = id => (id === 'bonk' ? [] : arms.filter(a => a.index !== mine.claws[0]?.servo && !owns.get(a.index)?.includes(id)));
  const plate = style.crew ? mine.lifters.find(l => l.kind === 'flipper' && l.carrier < 0) : undefined;   // a flipper plate on the body: it works in every tactic but its own too
  let plateFired = -Infinity;                        // the step the plate last snapped up outside its own tactic
  let strikeUntil = -1;                              // its free arms come down until this step (a blow), then go up again for as long
  /** True when its build can do flourish `f`: a honk needs a horn, a flex a lifting arm, the others driven wheels. */
  const can = f => (f === 'honk' ? mine.horns > 0 : f === 'flex' ? !!lifter : mine.wheels > 0);
  const flourish = [...style.flair, ...FLAIR_ELSE].find(can) ?? '';   // its own flourish ('': none – no wheels, horn or arm)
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
   * Break a stalemate (a clinch) off at step tick: it backs off, and then does one of three things, picked by its
   * style's liking for them (and what its build can do): circle (come again from the side), feint (back off further, then
   * charge straight at it) or a tool try (its flip, grab, spin, throw or dash, started after backing off). What it was doing
   * counts as failed for a while, so the same thing is not picked again at once. `losing`: it is losing a shove – it
   * backs off to charge again (a feint), nothing else. A feint's charge may start with the "come on!" rock (the showier,
   * the likelier).
   */
  function breakOff(tick, losing = false) {
    let move = 'feint';
    if (!losing) {
      /** @type {[string, number][]} */
      const options = [['circle', style.like.flank ?? 1]];
      if (byId.has('push')) options.push(['feint', style.like.push ?? 1]);
      for (const id of ['flip', 'grab', 'spin', 'throw', 'dash', 'bonk']) if (byId.has(id) && id !== tactic) options.push([id, (style.like[id] ?? 1) * 1.5]);
      let pick = rng.next() * options.reduce((sum, [, w]) => sum + w, 0);
      for (const [id, w] of options) { move = id; if ((pick -= w) < 0) break; }
    }
    rocks = move === 'feint' && rng.chance(0.3 + 0.4 * style.showy);
    m.side = rng.chance(0.5) ? 1 : -1;
    tired.set(tactic, tick + TIRED.ticks);
    const room = move === 'circle' ? BREAK.back : BREAK.far;
    backUntil = tick + room;
    if (move === 'circle') m.sideUntil = backUntil + BREAK.side;
    then = move === 'circle' ? '' : move === 'feint' ? 'push' : move;
    stall = 0;
    note({ kind: 'break', move, ...(losing && { why: 'losing' }) });
  }

  /** It won an exchange (cause: how – 'shove', 'knock', 'parted'): it may show off within SHOW.wait steps, unless it just did. */
  function win(tick, cause) {
    if (tick - lastShow >= SHOW.gap) { won = tick + SHOW.wait; why = cause; }
  }

  /**
   * Keep count of the exchanges at step tick, from its own sight (me) and the other robot's (foe): the other robot losing
   * a piece or a plug, the referee parting them, and – while they touch – who shoves whom back (SHOVE.back units along
   * the line between them as they met: what it feels, at once; it has won the shove once they part). Winning one may
   * lead to a taunt (win).
   * Returns true in the step it starts losing a shove (it has been shoved back that far).
   * @param {number} tick
   * @param {Sight} me
   * @param {Sight} foe
   */
  function exchanges(tick, me, foe) {
    const lost = foe.fx.lost.length + foe.fx.unplugged.length + foe.fx.flat.length;
    if (lost > losses) { win(tick, 'knock'); knocked = tick; }
    losses = lost;
    if (me.parted > parted) {                                       // (the referee parted them: the stare-down)
      parted = me.parted;
      stareUntil = tick + LUCHA.stare.ticks;
      m.side = rng.chance(0.5) ? 1 : -1;
      note({ kind: 'show', what: 'stare' });
      win(tick, 'parted');                                          // (a showy one may taunt once the stare-down is over)
    }
    if (!me.touch) {
      if (++apart > SHOVE.apart && contact) {                       // (the exchange is over: the one that shoved the other back won it)
        if (contact.won) win(tick, 'shove');
        contact = null;
      }
      return false;
    }
    apart = 0;
    if (!contact) {
      const dx = foe.x - me.x, dz = foe.z - me.z, d = Math.hypot(dx, dz) || 1;
      contact = { fx: foe.x, fz: foe.z, mx: me.x, mz: me.z, ux: dx / d, uz: dz / d, won: false, lost: false };
      return false;
    }
    const c = contact;
    if ((foe.x - c.fx) * c.ux + (foe.z - c.fz) * c.uz >= SHOVE.back) c.won = true;
    if (!c.lost && (c.mx - me.x) * c.ux + (c.mz - me.z) * c.uz >= SHOVE.back) { c.lost = true; return true; }
    return false;
  }

  /** It shows off now, at step tick: a taunt for SHOW.taunt steps (the log hears why: 'down', 'shove', 'knock', 'parted'). */
  function showOff(tick, cause) {
    showFrom = tick; showUntil = tick + SHOW.taunt; lastShow = tick; won = -1; crowd = false;
    note({ kind: 'show', what: 'taunt', move: flourish, why: cause });
  }

  /** It plays to the crowd now, at step tick (why: 'down' – it tipped the other over, 'knock' – it knocked something off it). */
  function toCrowd(tick, cause) {
    showFrom = tick; showUntil = tick + LUCHA.crowd.ticks; lastShow = tick; won = -1; crowd = true;
    note({ kind: 'show', what: 'crowd', move: flourish, why: cause });
  }

  /**
   * Whether it may show off now: away from the edges, the other robot far and not coming on, nothing else going on (not
   * touching, in the middle of a move, held, holding, backing off or rocking).
   * @param {Sight} me
   * @param {number} tick
   */
  const safe = (me, tick) => me.edge > SHOW.edge && m.c.dist > SHOW.far && m.c.closing < SHOW.closing && !me.touch && !m.plan.busy
    && !me.fx.grabbed && !me.fx.holding && tick >= backUntil && tick >= rockUntil && !!flourish;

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

  let stroke = 1;                                    // the way its lifting arm swings now (1 up, −1 down)
  /**
   * Swing its lifting arm all the way up and all the way down (wriggling free, struggling in a claw, flexing): it turns
   * at each end – a whole swing that does something (a flipper snaps, an arm bangs down), never a little twitch on the spot.
   * Two arms swing together, or – with a flipper plate that must stay put – one whole swing each, in turn. (While it
   * flips or pushes its free arms strike too: see think.)
   */
  function swing() {
    if (!lifter) return;
    const arm = arms.length ? arms[turn % arms.length] : lifter, j = m.me.arms[arm.index];
    if (stroke > 0 ? j.at <= 0.02 : j.at >= Math.min(j.floor, j.span) - 0.02) {
      stroke = -stroke;
      if (stroke > 0) turn++;                        // (a whole swing done: the next arm's turn)
    }
    order.servo = together ? -1 : (arms.length ? arms[turn % arms.length] : lifter).index;
    order.arm = stroke;
  }

  /**
   * Rocking forwards and back, t steps into it, at throttle `k`: half a beat forwards first, then a whole beat each way –
   * so it rocks round the spot it started on instead of creeping forwards.
   */
  const rock = (t, k) => (Math.floor(t / SHOW.beat + 0.5) % 2 ? -k : k);

  /**
   * Its flourish, t steps into it (into order): honk-honk in time with a little wiggle, the arm flexed up and down, a spin
   * on the spot, a bouncy rock forwards and back, or a shy little wiggle (peek). `still`: no rolling (a rock becomes a
   * wiggle – near an edge).
   */
  function swagger(t, still = false) {
    const beat = Math.floor(t / SHOW.beat) % 2;
    if (flourish === 'honk') { order.horn = 1 - beat; order.turn = beat ? 0.4 : -0.4; }
    else if (flourish === 'flex') swing();
    else if (flourish === 'spin') order.turn = m.side;
    else if (flourish === 'rock' && !still) order.forward = rock(t, 0.45);
    else if (flourish) order.turn = Math.floor(t / (SHOW.beat * 1.5)) % 2 ? -0.35 : 0.35;
  }

  /** Where an arm at ready is at step tick: up, or `to` radians down from it, a swing every LUCHA.sway.half steps. */
  const sway = tick => (Math.floor(tick / LUCHA.sway.half) % 2 ? LUCHA.sway.to : 0);

  /**
   * Its flipper plate when the flip tactic isn't working it: up like a shield, and – the other robot near and in front
   * – down like a ramp; when the other robot is on it the plate snaps up (the same move as the flip tactic's, and just as real).
   * @param {number} tick
   */
  function work(tick) {
    const { me, c } = m, tool = m.tool('flipper'), j = me.arms[plate.servo];
    if (!tool?.live || !j) return;
    const down = tick - plateFired >= FLIP.rearm && c.dist < FLIP.lower && c.myFace > 0.5;
    if (!down) { armTo(m, plate.servo, 0); return; }
    armTo(m, plate.servo, j.floor);
    if (j.at >= j.floor * 0.8 && tool.gap < FLIP.on) {
      plateFired = tick;
      order.arm = 1; order.servo = plate.servo;
      note({ kind: 'act', what: 'flip' });
    }
  }

  /** Let go of every button. */
  function release() {
    order.forward = 0; order.turn = 0; order.arm = 0; order.claw = 0; order.boost = 0; order.horn = 0; order.throw = 0;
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
      m.me = me; m.them = foe; m.tick = tick; before = reflex;
      if (me.fx.dizzy) return reflexed('dizzy');                       // it can't think: it keeps doing what it did
      const drove = order.forward;                                     // (what it told its wheels last step)
      release();
      measure();
      m.opening = tick < style.open && byId.has('centre') && Math.hypot(me.x, me.z) > OPEN.near && m.c.dist > OPEN.apart;
      if (tick % style.every === 0) choose(tick);
      const old = m.foe, losing = exchanges(tick, me, foe);

      if (me.fx.hot) return reflexed('rest');                          // the wheels let go: it can only wait
      if (me.fx.flipped) {                                             // on its side or back: push itself over with its arms
        getUp(tick);
        return reflexed('right');
      }
      // something was knocked off it: it looks at what it lost a moment, then backs up and charges (now it's personal)
      const own = me.fx.lost.length + me.fx.unplugged.length + me.fx.flat.length;
      if (own > hurt && byId.has('push') && !me.fx.grabbed) {
        angryAt = tick; then = 'push'; rocks = false; showUntil = -1;
        backUntil = tick + LUCHA.angry.look + LUCHA.angry.back;
        note({ kind: 'show', what: 'angry' });
      }
      hurt = own;
      if (tick < angryAt + LUCHA.angry.look) {                         // (it stands and looks first)
        toward(m, old.x, old.z, 0);
        return reflexed('show');
      }
      // the other robot went down, or it just knocked something off it: it plays to the crowd (lucha libre), away from the edges
      const big = (old.down && !sawDown) || knocked === tick;
      if (big && tick >= showUntil && me.edge > SHOW.edge && flourish && rng.chance(LUCHA.crowd.chance + style.showy * LUCHA.crowd.showy)) toCrowd(tick, old.down ? 'down' : 'knock');
      sawDown = old.down;
      // it won an exchange a moment ago: a showy brain shows off as soon as it is safe (else it lets the moment go)
      if (tick < won && tick >= showUntil && safe(me, tick)) {
        if (rng.chance(style.showy)) showOff(tick, why);
        else won = -1;
      }
      if (tick < showUntil) {
        if (crowd && !me.touch) {                                      // (to the crowd: its back to the other robot, face to the fans)
          if (tick - showFrom < LUCHA.crowd.turn) toward(m, me.x * 2, me.z * 2, 0); else swagger(tick - showFrom, true);
          return reflexed('show');
        }
        if (!crowd && (old.down || (m.c.dist > SHOW.near && m.c.closing < SHOW.cut))) {
          swagger(tick - showFrom);
          return reflexed('show');
        }
        showUntil = -1;                                                // (it comes on, or touches it: back to the fight)
      }
      // stuck: told to drive, going nowhere, not against the other robot – back off, turning
      slowFor = drove > 0.5 && Math.hypot(me.vx, me.vz) < STUCK.speed && !me.touch ? slowFor + 1 : 0;
      if (slowFor > STUCK.ticks) { backUntil = tick + STUCK.back; slowFor = 0; reflexed('unstick'); }
      // touching, and the other robot gets no nearer an edge: out of patience, it backs off to come again from the side
      // (not in the middle of a move: a grab or a flip has its own patience)
      if (!me.touch || tick < backUntil || m.plan.busy) stall = 0;
      else if (stall++ === 0 || old.edge < stallEdge - BREAK.gain) { stall = 1; stallEdge = old.edge; }
      if (stall > (me.edge < 3 ? style.patience / 2 : style.patience)) {     // (pressed against the edge itself: sooner)
        breakOff(tick);
        reflexed('break');
      }
      // losing a shove with room behind it: now and then it backs off to charge again, instead of grinding on
      if (losing && tick >= backUntil && !m.plan.busy && !me.fx.grabbed && !me.fx.holding && me.edge > BACK.room && byId.has('push') && rng.chance(style.backs)) {
        breakOff(tick, true);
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
        swing();
      } else if (tick < backUntil) {                                   // backwards in a tight arc, out of its way
        order.forward = -1; order.turn = m.side;
        if (reflex === 'wriggle') swing();
      } else if (tick < stareUntil && !me.touch) {                     // the stare-down: round it sideways, facing it
        const a = Math.atan2(me.x - old.x, me.z - old.z) + m.side * 0.6, r = Math.max(m.c.dist, ROCK.near);
        toward(m, old.x + Math.sin(a) * r, old.z + Math.cos(a) * r, LUCHA.stare.throttle);
        if (tick === stareUntil - 1 && byId.has('push')) { then = 'push'; rocks = true; }   // (then "come on!" and the charge)
        reflexed('show');
      } else if (then && rocks && m.c.dist > ROCK.near && m.c.closing < (tick < rockUntil ? ROCK.cut : ROCK.coming)) {
        // backed off to charge again: first "come on!" – rocking forwards and back, facing it – until it comes
        if (rockUntil < 0) { rockFrom = tick; rockUntil = tick + ROCK.ticks; note({ kind: 'show', what: 'comeon' }); }
        if (tick >= rockUntil) rocks = false;
        toward(m, old.x, old.z, 0);
        order.forward = rock(tick - rockFrom, 0.5);
        reflexed('show');
      } else {
        reflex = '';
        rocks = false; rockUntil = -1;
        if (then) { start(then, tick); then = ''; }                    // (backed off: now the feint's charge or the tool try)
        const t = byId.get(tactic);
        t?.act(m);                                                     // (no tactic it can do: it stands)
        if (m.done) {                                                  // finished, or gave up: think again now
          note({ kind: 'done', id: tactic, ok: m.done === 'ok' });
          if (m.done === 'miss') tired.set(tactic, tick + TIRED.ticks);
          m.ended[tactic] = tick;
          since = -Infinity; m.done = '';
          const was = tactic;
          choose(tick);
          if (tactic === was) start(was, tick);                        // the same again: a fresh try
        }
        // no arm hangs about while the robot fights, whatever tactic it is in (a tactic moves only its own tool's arms): a flipper
        // plate is ready to snap up whenever the other robot comes onto it, the other arms sway up and ready while they are apart
        // and come down on the other robot whenever they touch – a blow with every push (when no arm was moved this step)
        if (me.touch && tick >= strikeUntil + LUCHA.blow) strikeUntil = tick + LUCHA.blow;   // (a whole blow down, a whole swing up: never a twitch)
        if (!order.arm && plate && tactic !== 'flip') work(tick);
        const free = crew(tactic);
        if (!order.arm && free.length) armsTo(m, free, tick < strikeUntil ? Infinity : sway(tick));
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
     * After losing a round, back on its wheels (or as the next round counts down): a bow, t steps into it (0 or 1 …
     * SHOW.bow) – a little roll forward and back so its nose bobs, and a lifting arm dipping down and up again. me = how
     * its robot is now.
     * @param {number} t
     * @param {Sight} me
     */
    bow(t, me) {
      if (lifter && rest < 0) rest = me.arms[lifter.index].at;      // (where its arm was before the first bow or face-off)
      if (t <= bowAt) note({ kind: 'show', what: 'bow' });           // (a bow begins: the first step of it)
      bowAt = t;
      release();
      order.forward = t < SHOW.bob / 2 ? 0.5 : t < SHOW.bob ? -0.5 : 0;
      if (lifter) { order.servo = lifter.index; order.arm = t < SHOW.bow / 2 ? -1 : 1; }
      return order;
    },

    /**
     * The countdown, `before` steps before the fight starts (−BOUT.count … −1): it stands, then swaggers with its
     * flourish (the face-off: the log hears of it), then turns back the way it stood and its arm back where it was (it
     * squares up again; at the bell the referee sets both on their marks: src/arena/bout.js).
     * @param {number} before
     * @param {Sight} me
     */
    faceOff(before, me) {
      m.me = me;
      if (lifter && rest < 0) rest = me.arms[lifter.index].at;
      release();
      if (!flourish || before < -FACE.from) return order;
      if (before === -FACE.from) { stance = me.heading; note({ kind: 'show', what: 'faceoff', move: flourish }); }
      if (before < -FACE.square) swagger(before + FACE.from);
      else {
        toward(m, me.x + Math.sin(stance), me.z + Math.cos(stance), 0);
        if (lifter && rest >= 0) armTo(m, lifter.index, rest);
      }
      return order;
    },

    /**
     * After winning a round that doesn't end the fight, t steps into it (0 … SHOW.flourish): its flourish – without
     * rolling when it is near an edge.
     * @param {number} t
     * @param {Sight} me
     */
    cheer(t, me) {
      m.me = me;
      release();
      swagger(t, me.edge < SHOW.edge);
      return order;
    },

    /** Its own flourish (FLAIR): 'honk', 'flex', 'spin', 'rock', 'peek', or '' when its build can do none. */
    move: flourish,
  };
}
