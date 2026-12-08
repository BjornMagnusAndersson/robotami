// @ts-check
/* ---------------------------------------------------------------
   One sumo bout in the ring (FIGHTS.md format 1, its smallest
   version): two built robots in their own physics world, each driven
   by a fight brain (src/arena/brain.js) that presses the robot's own
   buttons – the wheels, the arm and claw (src/sim/limbs.js), the
   boosters (src/sim/boost.js), the horn – with the same power rule as
   in the test hall (src/sim/power.js: no battery, no drive). Its
   tools hit for real: what a hit does is src/arena/effects.js; a flip
   or a getting-up that nearly happened gets a small help
   (src/arena/help.js). He only watches.
   The steps, counted from 0 (60 a second, src/sim/world.js STEP):
     'count'  3 s: the robots stand in their corners (3, 2, 1 …) –
              the one that lost the round before bows first, then
              both swagger (the face-off: src/arena/brain.js; the loser of the
              round before fired up – a 'fired' show note) and
              square up; at the bell both are set on their marks
     'fight'  at most 30 s: the brains drive
     'over'   someone won; the loser stops, the winner dances its
              victory dance (its personality's, src/parts/
              personality.js: a little block program, run as the
              lab runs his programs – src/logic/run.js), or – a round
              that doesn't end the fight – flourishes a moment. A
              robot left lying on its side or back in the ring (it
              couldn't get up: it lost) is lifted by the referee's
              crane, turned onto its wheels and set down (D-119: a
              comic help); back on its wheels, the loser bows
   How a bout is won (the referee, checked after every step):
     out     the other robot's main body dropped off the platform,
             or hangs past its edge (its centre of mass out there for
             half a second) – a ring-out
     ko      the other robot lay on its side or back for 1 s, and
             then 5 more seconds while Hannes counted 1 … 5
     break   not an end: two robots that touch and have got nowhere for
             2½ seconds (a clinch the brains' own breaking off didn't
             undo – wedged into each other) are parted by the referee:
             both set upright, a little further apart (a 'referee' line in
             the log)
     points  the time ran out: three robot judges (FIGHTS.md §1.2) each
             raise a paddle for the robot that did more of one thing he
             could watch – Sókn: pushed the other one back further;
             Stjórn: tipped it over, lifted it or grabbed it more often;
             Brögð: knocked more off it (a piece, a plug, the air of a tyre). A judge whose
             thing was even goes with the one that pushed further (and
             then the one nearer the middle). Two paddles win. The
             result says which judges went which way and why (the thing
             the winner did best: what the picture shows him)
   The deciding moment (result.at, a step of the bout): the push over
   the edge (the step the loser's middle last went past it), the fall
   (the step it went down for the count), or – on points – the winner's
   best moment the judges scored (a flip, a knock, its longest shove).
   The replay shows that moment and no other (src/scenes/fight.js).
   Hits: Rapier reports the contacts between the two robots (contact
   force events): touching (for the brains), and on every piece hit
   how hard and with what (a tool counts more) – for the effects. For
   the picture and the sound, step() returns the step's hardest one
   when it is a scrape (pushing hard: small sparks) or a hit (a crash:
   big sparks, a clang): { tick, force, at, hard, tool } – at most one
   every few steps.
   The log: everything that happens, in order, as { tick (the fight's
   step), robot (0 his, 1 the other), kind, … } – the tactics the
   brains pick ('tactic', 'reflex', 'done'), their tells and moves
   ('tell', 'act'), tool hits ('tool': which tool n hit which part
   `on` of the other robot, how hard), the effects starting and
   ending ('fx'), the helps ('help'), a flipper's snaps ('snap') and
   its snaps that failed on too little power ('weak'), honks
   ('horn'), the end ('won'), the show ('show': taunts, the cheer,
   the bow; 'crane': hook and down; 'beep': a note of the victory
   dance), Hannes the announcer's calls ('say', src/arena/show.js).
   Every robot is someone (D-149): its personality leans its brain a
   little (a liking for a few tactics, how showy it is – flavour,
   never a stat: FIGHTS.md §3.6) and picks its victory dance.
   bout.events is just this step's: the picture draws them
   (src/scenes/fight.js).
   Deterministic: a fresh world for every bout, the robots put in the
   same order, every random number from the bout's seed, only step
   counts – so the same robots and seed give the same bout every time
   (a bout can be replayed), and another seed another bout.
   A bout can be one round of a fight (src/arena/fight-rounds.js): then
   `ends(winner)` says whether that winner's win ends the fight; when it
   doesn't, the winner only cheers a little (its flourish, no victory
   dance), and `bows` is the robot that lost the round before.
   A robot whose physics goes wild (NaN, flown off: RA-F02) is put
   back in its corner, whole.
   --------------------------------------------------------------- */
import { Quaternion, Vector3 } from 'three/webgpu';
import { addRobot } from '../sim/robot.js';
import { createPower } from '../sim/power.js';
import { createLimbs, armButton } from '../sim/limbs.js';
import { createBoosters } from '../sim/boost.js';
import { THROW } from '../sim/throw.js';
import { createRng } from '../core/rng.js';
import { NOTES } from '../core/sound.js';
import { createRunner } from '../logic/run.js';
import { PERSONALITIES, characterOf } from '../parts/personality.js';
import { createBrain, leaned, STYLES, SHOW, FACE } from './brain.js';
import { CLINCH, createTrail } from './clinch.js';
import { capabilities } from './read.js';
import { createEffects, FX } from './effects.js';
import { createHelp } from './help.js';
import { createAnnouncer } from './show.js';
import { smooth } from '../core/ease.js';
import { RING, HALF, TOP, edgeOf } from './ring.js';

export const BOUT = {
  count: 180,              // steps of the countdown (3 s)
  fight: 1800,             // the most steps the fight runs (30 s)
  koAfter: 60,             // steps on its side before the count starts (1 s)
  koCount: 5,              // the count goes 1 … this, one a second; at the end it is a knock-out
  outDrop: 1.2,            // a main body this far under the canvas is out
  outPast: 0.3,            // … or its centre of mass this far past the edge
  outTicks: 30,            // … for this many steps
  // the solver's rounds in the ring while the two robots touch (`pile`) and while they don't (`alone`: Rapier's own 4): a
  // robot pressed onto the canvas by the other – its strong servos and four driven wheels pushing down on a robot lying on
  // its back, a light wheel squeezed under a pile – sank into it (8 Dec: up to 1.7 units, in 1 of 6 fights of his flipper
  // build); with 8 nothing presses in deeper than 0.3 (120 fights). Alone the 4 stay: a robot pushing itself up off its
  // back with its arm gets up as it always did
  solver: { pile: 8, alone: 4 },
  touchForce: 60,          // the two robots touch: their contact pushes at least this hard (force units)
  scrapeForce: 250,        // a contact this hard is a scrape (pushing: small sparks)
  hitForce: 1500,          // … this hard a hit (a crash; the starter robot weighs ≈ 660)
  hitGap: 10,              // at most one hit every this many steps
  scrapeGap: 14,           // and one scrape every this many
  toolGap: 10,             // a robot's tool hits go into the log at most once every this many steps
  pressNear: 5.5,          // pushing forward counts for points within this distance of the other robot
  // the judges: a robot pushes the other back when they touch, it drives on at least `drive` units/s towards it and the
  // other goes back; a shove is a push of at least `shove` units in one go (a moment the judges score); a judge's thing is
  // "even" when the two are less than `even` apart (pushing: units; the others: times); the moments' worth for the replay
  judges: { drive: 0.5, shove: 1.5, even: { push: 1, ctrl: 1, knock: 1 }, worth: { knock: 3, ctrl: 3, shove: 1 } },
  dance: { beat: 24, most: 300 },   // the winner's victory dance: physics steps per beat, and it stops after this many at the latest
  // the referee's crane (D-119): this many steps after the bout it hooks a robot lying on its side or back in the ring,
  // lifts it `lift` units while turning it onto its wheels for `rise` steps, holds it up `hold`, lowers it `lower`
  crane: { wait: 60, rise: 40, hold: 24, lower: 36, lift: 3 },
  // the referee parts a clinch (the two touch, neither has roamed further than the brains' CLINCH.spread in CLINCH.window steps) after
  // `after` steps of it: each robot is set upright, moved `apart` units away from the other (less when that is nearer than `room` to an edge) and dropped
  // from `drop` units up
  part: { after: 75, apart: 1.6, room: 2, drop: 0.4 },
};
const JITTER = { pos: 0.6, yaw: 0.2 };   // each bout's start spots and turns wander by up to this much (the seed's)
const FAR = 30;                          // units: a tool further than this from the other robot is just "far"
const UP = new Vector3(0, 1, 0), STILL = new Quaternion(), ZERO = { x: 0, y: 0, z: 0 };

/**
 * Make a bout. physics = the physics module (src/sim/world.js), builts = [his robot, the other robot] as built
 * (src/parts/build.js buildRobot – the same builts can be used for bout after bout), styles = their brains' style
 * names (src/arena/brain.js STYLES), seed = a number or text: the same seed gives the same bout, report = the error
 * log (RA-F02). Returns { step(), tick, phase, result, bots, count, tactics, sights, sheets, effects, log, events,
 * canDrive, craned, back(i), dispose() }: step() runs one physics step (60 a second) and returns the hits of that step; result =
 * null while it runs, else { winner (0 = his, 1 = the other), how ('out' | 'ko' | 'points'), tick, at (the deciding
 * moment's step), judges (on points: { paddles, why, scores }) }; count = the
 * knock-out count (0, or 1 … 5) of the robot that is down now; bots = the two physics robots (src/sim/robot.js:
 * remember/sync for drawing); sheets = what each can fight with (src/arena/read.js); effects = what happens to them
 * (src/arena/effects.js: effects.state[i] is what has happened to robot i now).
 * ends(winner) = whether robot `winner` winning this bout ends the whole fight (a round of a fight, src/arena/fight-rounds.js:
 * not always): only then does the winner dance its victory dance, otherwise it just cheers. A bout of its own always ends.
 * bows = the robot that lost the round before (0, 1; −1: none): it bows as the countdown starts.
 * @param {{ physics: any, builts: Built[], styles?: string[], seed: number | string, report?: LogProblem, ends?: (winner: number) => boolean, bows?: number }} options
 */
export async function createBout({ physics, builts, styles = ['his', 'pushy'], seed, report = () => {}, ends = () => true, bows = -1 }) {
  const w = await physics.createWorld(), { RAPIER, world } = w;
  w.addStatics(RING.statics);
  const rng = createRng(`bout:${seed}`);
  const spots = RING.corners.map(c => ({
    pos: [c.pos[0] + rng.range(-JITTER.pos, JITTER.pos), c.pos[1] + 0.05, c.pos[2] + rng.range(-JITTER.pos, JITTER.pos)],
    yaw: c.yaw + rng.range(-JITTER.yaw, JITTER.yaw),
  }));
  const bots = builts.map((built, i) => addRobot(w, built, { ...spots[i], team: i }));
  const powers = builts.map(b => createPower(b.robot));
  const limbs = builts.map((b, i) => createLimbs(bots[i], b, physics.STEP));
  const jets = builts.map((b, i) => createBoosters(bots[i], b, physics.STEP));
  const sheets = builts.map((b, i) => capabilities(b, limbs[i]));
  /** @type {Record<string, any>[]} */
  const log = [];
  /** @type {Record<string, any>[]} */
  const events = [];
  const trails = [createTrail(CLINCH.window), createTrail(CLINCH.window)];   // where each robot has been (for the clinch)
  const state = { tick: 0, still: 0, down: [0, 0], press: [0, 0], past: [0, 0], lastHit: -Infinity, lastScrape: -Infinity, lastTool: [-Infinity, -Infinity], count: 0, horn: [false, false], flung: [false, false], bow: [-1, -1], crossed: [-1, -1] };
  // what the judges saw each robot do (units pushed, times it tipped / lifted / grabbed the other, pieces and plugs it
  // knocked off), its shove going on now (units, the step it was furthest) and its best moment so far (step, worth)
  const scored = [0, 1].map(() => ({ push: 0, ctrl: 0, knock: 0, run: 0, runAt: -1, best: -1, worth: 0 }));
  /** Robot i did something (event: { kind, … }): into the log and this step's events, with the fight's step. */
  const note = (i, event) => {
    const e = { tick: state.tick - BOUT.count, robot: i, ...event };
    log.push(e); events.push(e);
  };
  const keys = builts.map(b => characterOf(b.robot)), characters = keys.map(k => PERSONALITIES[k]);   // who each robot is (its personality)
  const brains = builts.map((_, i) => createBrain(createRng(`brain:${seed}:${i}`), leaned(STYLES[styles[i]], characters[i].lean, keys[i]), sheets[i], sheets[1 - i], e => note(i, e)));
  // each robot's victory dance: its personality's block program, run on its own physics as the lab runs his programs;
  // its notes go into the log ('beep') for the picture to play
  const dances = builts.map((_, i) => createRunner({
    /** The robot's main body (a new one after it is put back). */
    get main() { return bots[i].main; },
    standing: p => bots[i].standing(p),
    /** The wheels, held exactly (a dance's turns are measured). */
    drive: (forward, turn) => bots[i].drive(forward, turn, true),
    reach: (limb, place) => limbs[i].reach(limb, place),
    /** A dance changes no lights in the ring. */
    lights: () => true,
    /** A note: into the log, for the picture to play. */
    beep: name => Object.hasOwn(NOTES, name) && (note(i, { kind: 'beep', note: name }), true),
  }, report));
  const queue = new RAPIER.EventQueue(true);
  /** @type {Map<number, { robot: number, n: number, key: string }>} */
  const owner = new Map();                     // collider handle → which robot, part and piece

  /** Robot i's colliders report hard contacts, and are known as robot i's (again after it was put back: new bodies). */
  function listen(i) {
    for (const b of builts[i].bodies) {
      const body = bots[i].body(b.key);
      for (let k = 0; k < body.numColliders(); k++) {
        const c = body.collider(k);
        c.setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS);
        c.setContactForceEventThreshold(BOUT.touchForce);
        owner.set(c.handle, { robot: i, n: b.colliders[k].n, key: b.key });
      }
    }
  }
  builts.forEach((_, i) => { listen(i); bots[i].power(powers[i].gains); });
  const effects = createEffects({ w, bots, builts, sheets, powers, owner, note });
  const help = createHelp({ w, bots, builts, limbs, sheets, owner, note });
  const announcer = createAnnouncer(note);
  /** @type {({ at: number, from: Quaternion, to: Quaternion } | null)[]} */
  const cranes = [null, null];                 // the crane on each robot after the bout: since when, from how it lay to upright
  const flipped = [false, false];

  // each robot's tools, as its brain sees them: where each is now and how far from the other robot
  const tools = sheets.map(s => [
    ...s.claws.map(c => ({ kind: 'claw', n: c.n, zone: c.zone })),
    ...s.flippers.map(f => ({ kind: 'flipper', n: f.n, zone: f.zone })),
    ...s.spinners.map(f => ({ kind: 'spinner', n: f.n, zone: f.zone })),
    ...s.scoops.map(f => ({ kind: 'scoop', n: f.n, zone: f.zone })),
    ...s.forks.map(f => ({ kind: 'fork', n: f.n, zone: f.zone })),
    ...s.throwers.map(f => ({ kind: 'thrower', n: f.n, zone: f.zone })),
  ]);
  /** @type {import('./brain.js').Sight[]} */
  const sights = [0, 1].map(i => ({
    x: 0, z: 0, heading: 0, vx: 0, vz: 0, up: 1, edge: HALF, touch: false,
    arms: limbs[i].joints.arm, claw: 0, tank: 1, hitAt: -Infinity, parted: -Infinity, fx: effects.state[i],
    tools: tools[i].map(t => ({ kind: t.kind, n: t.n, x: 0, y: 0, z: 0, gap: FAR, live: true })),
    ports: sheets[i].ports.map(p => ({ wire: p.wire, n: p.n, x: 0, y: 0, z: 0, live: true })),
  }));
  const spot = { x: 0, z: 0 }, at = new Vector3(), turn = new Quaternion(), place = new Vector3();
  /** The world point of `local` (in robot i's body `key`'s frame), written into `at`. */
  function worldOf(i, key, local) {
    const body = bots[i].body(key), t = body.translation(), r = body.rotation();
    return at.copy(local).applyQuaternion(turn.set(r.x, r.y, r.z, r.w)).add(place.set(t.x, t.y, t.z));
  }
  /** Only the other robot's colliders: what robot i's tools look for. */
  const theirs = [0, 1].map(i => c => owner.get(c.handle)?.robot === 1 - i);

  /**
   * What robot i looks like now (written into sights[i]): where it stands, which way it faces, its speed, how upright,
   * how open its claw is, its tank, where its tools are and how far from the other robot, and where its plugs are.
   */
  function look(i) {
    const s = sights[i], main = bots[i].main, r = main.rotation(), v = main.linvel();
    bots[i].standing(spot);
    s.x = spot.x; s.z = spot.z;
    s.heading = Math.atan2(2 * (r.x * r.z + r.w * r.y), 1 - 2 * (r.x * r.x + r.y * r.y));   // its front (+z) turned by r
    s.vx = v.x; s.vz = v.z;
    s.up = 1 - 2 * (r.x * r.x + r.z * r.z);
    s.edge = edgeOf(s.x, s.z);
    const claw = limbs[i].joints.claw[0];
    s.claw = claw ? claw.at / (claw.span || 1) : 0;
    s.tank = jets[i].level;
    tools[i].forEach((t, k) => {
      const seen = s.tools[k], p = worldOf(i, t.zone.key, t.zone.at);
      seen.x = p.x; seen.y = p.y; seen.z = p.z;
      seen.live = (!powers[i].gains.has(t.n) || bots[i].gain(t.n) > 0) && !effects.gone(i, t.n);   // (a tool that needs no power – a scoop, a fork – always works)
      const near = world.projectPoint(p, true, undefined, undefined, undefined, undefined, theirs[i]);
      seen.gap = !near ? FAR : near.isInside ? 0 : Math.hypot(near.point.x - p.x, near.point.y - p.y, near.point.z - p.z);
    });
    sheets[i].ports.forEach((port, k) => {
      const seen = s.ports[k], p = worldOf(i, port.key, port.at);
      seen.x = p.x; seen.y = p.y; seen.z = p.z;
      seen.live = effects.plugged(i, port.wire);
    });
    return s;
  }
  builts.forEach((_, i) => look(i));

  /** @type {{ winner: number, how: string, tick: number, at: number, judges?: { paddles: number[], why: string, scores: Record<string, number[]> } } | null} */
  let result = null;
  /** @type {{ tick: number, force: number, at: { x: number, y: number, z: number }, hard: boolean, tool: string | null }[]} */
  const hits = [];
  const idle = { forward: 0, turn: 0, arm: 0, servo: 0, claw: 0, boost: 0, horn: 0, throw: 0 };
  /** @type {import('./brain.js').Order[]} */
  const orders = [idle, idle];

  /**
   * Robot i's buttons for this step (a brain's order – or one day his own): the wheels (slow while dizzy), the arm
   * picked (or every arm, like a program's arm block) up, or down to the floor (src/sim/limbs.js armButton, as in the
   * hall), the claw open or closed, the boosters, the horn (a honk when it goes down).
   * @param {number} i
   * @param {import('./brain.js').Order} order
   */
  function press(i, order) {
    const slow = effects.state[i].dizzy ? FX.dizzy.slow : 1, limb = limbs[i], every = order.servo < 0, arm = limb.joints.arm[order.servo];
    bots[i].drive(order.forward * slow, order.turn * slow);
    if (order.arm && (arm || every)) limb.reach('arm', armButton(order.arm), every ? null : arm.key);
    if (order.claw) limb.reach('claw', order.claw > 0 ? Infinity : 0);
    if (jets[i].jets.length) jets[i].step(order.boost > 0);
    if ((order.throw > 0) !== state.flung[i]) {                    // (the throw button: the spring lets go, a dry throw – no ball in the ring – or winds back)
      state.flung[i] = order.throw > 0;
      for (const t of sheets[i].throwers) bots[i].fling(t.key, state.flung[i] ? THROW.push * bots[i].gain(t.n) : 0);
    }
    if (order.horn && !state.horn[i] && sheets[i].horns) note(i, { kind: 'horn' });
    state.horn[i] = !!order.horn;
  }

  /** True when robot i is out of the ring: its main body dropped off the platform, or has hung past its edge a while. */
  function isOut(i) {
    const c = bots[i].main.worldCom(), edge = edgeOf(c.x, c.z);
    state.past[i] = edge < -BOUT.outPast ? state.past[i] + 1 : 0;
    if (edge >= 0) state.crossed[i] = -1;
    else if (state.crossed[i] < 0) state.crossed[i] = state.tick;          // (the step its middle went past the edge)
    return c.y < TOP - BOUT.outDrop || state.past[i] >= BOUT.outTicks;
  }

  /**
   * The bout is decided: robot `winner` won, `how`; at = the deciding moment (a step of the bout); judges = on points,
   * what the three judges said (see judge()).
   * @param {number} winner
   * @param {string} how
   * @param {number} at
   * @param {{ paddles: number[], why: string, scores: Record<string, number[]> }} [judges]
   */
  function decide(winner, how, at, judges) {
    result = { winner, how, tick: state.tick, at, ...(judges && { judges }) };
    state.count = 0;
    note(winner, { kind: 'won', how, at: at - BOUT.count, ...(judges && { paddles: judges.paddles, why: judges.why }) });
    note(winner, { kind: 'show', what: 'cheer', move: brains[winner].move });
    if (ends(winner)) dances[winner].start(characters[winner].victory, BOUT.dance.beat);
  }

  /** The referee after a fight step: a ring-out, the knock-out count, the bell at the end of the time. */
  function referee(fightTick) {
    const out = [isOut(0), isOut(1)];
    if (out[0] || out[1]) {
      // both out in the same step: the one still nearer the middle wins
      const winner = out[0] && out[1] ? (sights[0].edge >= sights[1].edge ? 0 : 1) : out[0] ? 1 : 0, loser = 1 - winner;
      decide(winner, 'out', state.crossed[loser] >= 0 ? state.crossed[loser] : state.tick);
      return;
    }
    state.count = 0;
    for (let i = 0; i < 2; i++) {
      state.down[i] = sights[i].up < 0.3 ? state.down[i] + 1 : 0;
      const counted = state.down[i] - BOUT.koAfter;
      if (counted >= 0) state.count = Math.floor(counted / 60) + 1;
      if (counted >= BOUT.koCount * 60) { decide(1 - i, 'ko', state.tick - state.down[i]); return; }
    }
    if (fightTick >= BOUT.fight) {
      const judges = judge(), winner = judges.paddles.filter(p => p === 0).length >= 2 ? 0 : 1, s = scored[winner];
      decide(winner, 'points', s.best >= 0 ? s.best : state.tick, judges);
    }
  }

  /**
   * The three judges at the bell (FIGHTS.md §1.2): Sókn (who pushed the other back further), Stjórn (who tipped it over,
   * lifted it or grabbed it more often), Brögð (who knocked more off it). Each raises its paddle for the one that did more
   * of its thing; an even thing goes with the one that pushed further, then the one nearer the middle (and a little for
   * every second it pressed forward). Returns { paddles: [Sókn's, Stjórn's, Brögð's] (0 his, 1 the other), why (what the
   * winner did best that a judge saw: 'knock', 'ctrl', 'push' – or 'middle' when nothing was done at all), scores }.
   */
  function judge() {
    const { even } = BOUT.judges, things = ['push', 'ctrl', 'knock'];
    /** Robot i's place for an even judge: how far it pushed, then how near the middle it is and how much it pressed. */
    const tie = i => scored[i].push * 100 + sights[i].edge + state.press[i] / 60;
    const fallback = tie(0) >= tie(1) ? 0 : 1;
    const plain = things.map(k => (Math.abs(scored[0][k] - scored[1][k]) < even[k] ? -1 : scored[0][k] > scored[1][k] ? 0 : 1));
    const paddles = plain.map(p => (p < 0 ? fallback : p));
    const winner = paddles.filter(p => p === 0).length >= 2 ? 0 : 1;
    const why = ['knock', 'ctrl', 'push'].find(k => plain[things.indexOf(k)] === winner) ?? 'middle';
    return { paddles, why, scores: Object.fromEntries(things.map(k => [k, [+scored[0][k].toFixed(1), +scored[1][k].toFixed(1)]])) };
  }

  /** A moment the judges scored for robot i (worth: how good it is to see again): its best so far is kept. */
  function moment(i, worth) {
    const s = scored[i];
    if (worth >= s.worth) { s.worth = worth; s.best = state.tick; }
  }

  /**
   * What the judges see this step: robot i driving on into the other one while it goes back (a push: units; a push of
   * BOUT.judges.shove in one go is a shove, a moment), and this step's events – the other robot tipped over, lifted or
   * grabbed (control), a piece of it knocked off or a plug popped (a knock).
   */
  function watch() {
    const { drive, shove, worth } = BOUT.judges;
    for (let i = 0; i < 2; i++) {
      const me = sights[i], foe = sights[1 - i], dx = foe.x - me.x, dz = foe.z - me.z, d = Math.hypot(dx, dz) || 1, s = scored[i];
      const goes = (foe.vx * dx + foe.vz * dz) / d, comes = (me.vx * dx + me.vz * dz) / d;
      if (me.touch && comes > drive && goes > 0) {
        const step = goes / 60;
        s.push += step; s.run += step;
        if (s.run >= shove) moment(i, worth.shove * Math.min(2, s.run / shove));
      } else if (!me.touch) s.run = 0;
    }
    for (const e of events) {
      if (e.kind !== 'fx') continue;
      const by = scored[1 - e.robot];
      if (e.on && (e.fx === 'flipped' || e.fx === 'lifted' || e.fx === 'grabbed')) { by.ctrl++; moment(1 - e.robot, worth.ctrl); }
      if ((e.fx === 'loose' && !e.on && e.parts) || ((e.fx === 'unplug' || e.fx === 'flat') && e.on)) { by.knock++; moment(1 - e.robot, worth.knock); }
    }
  }

  const want = new Quaternion(), now = new Quaternion();
  /**
   * After the bout: robot i, left lying on its side or back in the ring, is hooked by the referee's crane, lifted while
   * it is turned onto its wheels (facing the way it faced), held up a moment and set down – then it may bow. Each step
   * carries the robot whole to where the crane has it now (src/sim/robot.js carry).
   */
  function crane(i) {
    const { wait, rise, hold, lower, lift } = BOUT.crane, s = sights[i];
    if (!cranes[i]) {
      if (state.tick - result.tick !== wait || s.up > FX.flipped.up || s.edge < 0) return;
      const r = bots[i].main.rotation();
      cranes[i] = { at: state.tick, from: new Quaternion(r.x, r.y, r.z, r.w), to: new Quaternion().setFromAxisAngle(UP, s.heading) };
      note(i, { kind: 'crane', what: 'hook' });
    }
    const c = cranes[i], t = state.tick - c.at;
    if (t > rise + hold + lower) return;
    const k = smooth(Math.min(1, t / rise)), height = t <= rise + hold ? lift * k : lift * (1 - smooth((t - rise - hold) / lower));
    const r = bots[i].main.rotation();
    const low = bots[i].hoist(want.copy(c.from).slerp(c.to, k).multiply(now.set(r.x, r.y, r.z, r.w).invert()), ZERO);
    bots[i].hoist(STILL, { x: 0, y: TOP + 0.05 + height - low, z: 0 });
    if (t === rise + hold + lower) {
      note(i, { kind: 'crane', what: 'down' });
      state.bow[i] = state.tick;
    }
  }

  /** True while robot i dances its victory dance (it has the wheels and the arm then; at most BOUT.dance.most steps). */
  const dancing = i => dances[i].running && state.tick - result.tick < BOUT.dance.most;

  /**
   * Robot i's buttons once the bout is over: the loser's bow once it is back on its wheels (set down by the crane, or
   * back in its corner); the winner of a round that didn't end the fight flourishes a moment; otherwise none (the
   * winner's dance drives it itself).
   */
  function after(i) {
    if (state.bow[i] >= 0 && state.tick - state.bow[i] <= SHOW.bow) return brains[i].bow(state.tick - state.bow[i], sights[i]);
    const since = state.tick - result.tick;
    if (i === result.winner && !dances[i].running) {                // (a round's winner: a flourish for the crowd, then a bow)
      if (since < SHOW.flourish) return brains[i].cheer(since, sights[i]);
      if (since < SHOW.flourish + SHOW.bow) return brains[i].bow(since - SHOW.flourish, sights[i]);
    }
    return idle;
  }

  /**
   * Robot i's buttons in the countdown, `before` steps before the fight (−BOUT.count … −1): the loser of the round before
   * bows first; then the face-off (src/arena/brain.js).
   */
  function waiting(i, before) {
    const t = before + BOUT.count;
    if (i === bows && t < SHOW.bow) return brains[i].bow(t + 1, sights[i]);
    if (i === bows && before === -FACE.from) note(i, { kind: 'show', what: 'fired' });   // (it lost the round before: fired up for this one)
    return brains[i].faceOff(before, sights[i]);
  }

  /**
   * The bell: both robots are set on their marks just as the bout began – whole, standing still, a full battery – so the
   * face-off's swagger and a bow change nothing about how the fight starts (they end where they began, near enough
   * not to be seen).
   */
  function lineUp() {
    for (let i = 0; i < 2; i++) {
      powers[i] = createPower(builts[i].robot);
      renew(i, spots[i]);
      look(i);
    }
  }

  /** Pushing forward into the other robot counts a little for points. */
  function pressing(i) {
    const me = sights[i], foe = sights[1 - i], dx = foe.x - me.x, dz = foe.z - me.z, d = Math.hypot(dx, dz) || 1;
    if (d < BOUT.pressNear && (me.vx * dx + me.vz * dz) / d > 1) state.press[i]++;
  }

  /**
   * Count the steps the two robots have been in a clinch (touching, neither has got far for a while, neither holding the
   * other in a claw); after BOUT.part.after of them the
   * referee parts them: each robot is carried upright, `apart` units away from the other along the line between them (not
   * out towards an edge: nearer than `room` it stays), and dropped a little – whole, standing still.
   */
  function refereeParts() {
    const [a, b] = sights;
    trails[0].add(a.x, a.z); trails[1].add(b.x, b.z);
    const held = effects.state.some(fx => fx.holding || fx.grabbed);       // (a robot in a claw: that has its own 5 s rule, src/arena/effects.js)
    state.still = a.touch && !held && trails[0].spread() < CLINCH.spread && trails[1].spread() < CLINCH.spread ? state.still + 1 : 0;
    if (state.still < BOUT.part.after) return;
    state.still = 0;
    for (const t of trails) t.clear();
    const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1;
    for (let i = 0; i < 2; i++) {
      const s = sights[i], nx = (i ? dx : -dx) / d, nz = (i ? dz : -dz) / d;
      let k = BOUT.part.apart;
      while (k > 0 && edgeOf(s.x + nx * k, s.z + nz * k) < BOUT.part.room && edgeOf(s.x + nx * k, s.z + nz * k) < s.edge) k -= 0.4;
      const r = bots[i].main.rotation();
      const turned = now.set(r.x, r.y, r.z, r.w).invert().premultiply(want.setFromAxisAngle(UP, s.heading));
      const low = bots[i].hoist(turned, ZERO);
      bots[i].hoist(STILL, { x: nx * Math.max(0, k), y: TOP + 0.05 + BOUT.part.drop - low, z: nz * Math.max(0, k) });
      s.parted = state.tick - BOUT.count;
    }
    note(0, { kind: 'referee', what: 'part' });
  }

  /** A contact point between colliders a and b (handles), written into out; false when they have none left. */
  function pointOf(a, b, out) {
    let found = false;
    world.contactPair(world.getCollider(a), world.getCollider(b), m => {
      if (found || !m.numSolverContacts()) return;
      const p = m.solverContactPoint(0);
      out.x = p.x; out.y = p.y; out.z = p.z; found = true;
    });
    return found;
  }

  // the hardest hit on each piece in this step: "robot:key" → { robot, n, key, force, kind (the hitting tool's), h1, h2 }
  const blows = new Map();
  const where = new Vector3();
  /**
   * Read the contacts between the two robots in the last step: do they touch (both sights' touch); every piece hit gets
   * the hardest blow of the step (the effects: loose bolts, pulled plugs, a dizzy brain); a tool's hit goes into the
   * log; and the step's hardest contact may be a hit or a scrape for the picture (at most one every few steps).
   */
  function noteHits(fightTick) {
    hits.length = 0;
    blows.clear();
    let strongest = null;
    queue.drainContactForceEvents(e => {
      const h1 = e.collider1(), h2 = e.collider2(), a = owner.get(h1), b = owner.get(h2);
      if (!a || !b || a.robot === b.robot) return;
      const force = e.totalForceMagnitude(), ka = sheets[a.robot].tools.get(a.n) ?? null, kb = sheets[b.robot].tools.get(b.n) ?? null;
      for (const [victim, kind] of [[b, ka], [a, kb]]) {
        const id = `${victim.robot}:${victim.key}`, blow = blows.get(id);
        if (!blow || force > blow.force) blows.set(id, { ...victim, force, kind, h1, h2 });
      }
      if (!strongest || force > strongest.force) strongest = { force, h1, h2, tool: ka ?? kb, by: ka ? a.robot : kb ? b.robot : -1, n: ka ? a.n : b.n, on: ka ? b.n : a.n };
    });
    sights[0].touch = sights[1].touch = !!strongest;
    if (fightTick >= 0 && !result) {
      for (const blow of blows.values()) effects.hit(blow.robot, blow.n, blow.key, blow.force, blow.kind, () => (pointOf(blow.h1, blow.h2, where) ? where : null));
    }
    if (!strongest) return hits;
    if (strongest.tool && strongest.force >= BOUT.scrapeForce && state.tick - state.lastTool[strongest.by] >= BOUT.toolGap) {
      state.lastTool[strongest.by] = state.tick;
      sights[strongest.by].hitAt = fightTick;
      note(strongest.by, { kind: 'tool', tool: strongest.tool, n: strongest.n, on: strongest.on, force: Math.round(strongest.force) });
    }
    const hard = strongest.force >= BOUT.hitForce && state.tick - state.lastHit >= BOUT.hitGap;
    if (!hard && (strongest.force < BOUT.scrapeForce || state.tick - state.lastScrape < BOUT.scrapeGap)) return hits;
    if (hard) state.lastHit = state.tick; else state.lastScrape = state.tick;
    const spark = { x: 0, y: 0, z: 0 };
    if (!pointOf(strongest.h1, strongest.h2, spark)) {        // (no contact point left: half way between the two main bodies)
      const p = bots[0].main.translation(), q = bots[1].main.translation();
      spark.x = (p.x + q.x) / 2; spark.y = (p.y + q.y) / 2; spark.z = (p.z + q.z) / 2;
    }
    hits.push({ tick: state.tick, force: strongest.force, at: spark, hard, tool: strongest.tool });
    return hits;
  }

  /** Robot i is put back whole at spot { pos, yaw }: its effects undone, arms and claws as built, a full tank. */
  function renew(i, { pos, yaw }) {
    cranes[i] = null;
    effects.clear(i);
    bots[i].reset(pos, yaw);
    help.clear(i);
    limbs[i].reset();
    jets[i].reset();
    state.flung[i] = false;
    listen(i);
    bots[i].power(powers[i].gains);
  }

  return {
    /** The bout's step now (0 = the countdown's first). */
    get tick() { return state.tick; },
    /** 'count' (the countdown), 'fight' or 'over'. */
    get phase() { return result ? 'over' : state.tick < BOUT.count ? 'count' : 'fight'; },
    /** How it was decided: { winner, how, tick }, or null while it runs. */
    get result() { return result; },
    /** How many steps the robots have been in a clinch (touching, neither roaming: CLINCH.spread), beyond the CLINCH.window first; 0 when not. */
    get clinch() { return state.still; },
    /** The knock-out count shown now: 0, or 1 … 5. */
    get count() { return state.count; },
    /** What each brain is doing ('push', 'grab' … or a reflex): for the tests and a look at the fight. */
    get tactics() { return brains.map(b => b.tactic); },
    /** The two robots as the brains see them after the last step. */
    sights,
    /** What each robot can fight with (src/arena/read.js). */
    sheets,
    /** The tactics each robot's build lets its brain try (ids). */
    tried: brains.map(b => b.tactics),
    /** What happens to the robots (src/arena/effects.js): effects.state[i] is what has happened to robot i now. */
    effects,
    /** Everything that happened so far (see the top of this file). */
    log,
    /** What happened in the last step (the same events as at the end of the log). */
    events,
    /** Whether each robot can drive at all: a wheel with power (a robot that can't still fights – it is pushed out). */
    canDrive: builts.map((b, i) => b.bodies.some(x => x.joint?.link.joint === 'motor' && (powers[i].gains.get(x.joint.n) ?? 0) > 0)),
    /** Whether the referee's crane has hooked each robot after the bout (it needs no putting back in its corner). */
    get craned() { return cranes.map(c => !!c); },
    bots,
    /**
     * One physics step: the brains press their buttons (once the countdown is over; after the bout the winner dances
     * and the loser bows), the power models, the world, the hits and effects, the referee. Returns the hits of this step (an
     * array that is reused).
     */
    step() {
      const fightTick = state.tick - BOUT.count;
      events.length = 0;
      for (let i = 0; i < 2; i++) {
        orders[i] = idle;
        if (result) orders[i] = after(i);
        else if (fightTick >= 0) orders[i] = brains[i].think(sights[i], sights[1 - i], fightTick);
        else orders[i] = waiting(i, fightTick);
        press(i, orders[i]);
        if (result && dancing(i)) dances[i].step();                  // (after the buttons: the dance has the wheels and the arm)
        if (powers[i].step(bots[i].work)) bots[i].power(powers[i].gains);
        if (result) crane(i);
      }
      world.numSolverIterations = sights[0].touch ? BOUT.solver.pile : BOUT.solver.alone;   // (touching in the last step: a pile)
      w.step(queue);
      for (let i = 0; i < 2; i++) {
        bots[i].remember();
        if (bots[i].isWild()) {
          report('RA-F02', 'ring');
          renew(i, spots[i]);
        }
        look(i);
      }
      noteHits(fightTick);
      if (!result && fightTick >= 0) {
        effects.step(fightTick, orders, sights);
        for (let i = 0; i < 2; i++) flipped[i] = effects.state[i].flipped;
        help.step(fightTick, flipped);
        pressing(0); pressing(1);
        watch();
        referee(fightTick);
        if (!result) refereeParts();
      }
      announcer.step(state.tick, events, result ? [] : sights, hits.some(h => h.hard));
      state.tick++;
      if (state.tick === BOUT.count) lineUp();                     // (the countdown is over: the bell)
      return hits;
    },
    /**
     * Put robot i back in the ring, whole and standing still (the loser bounces back after the bout): in the corner
     * furthest from the other robot (the winner may stand in its own corner); then it bows. Returns where: [x, y, z].
     */
    back(i) {
      const foe = sights[1 - i];
      /** How far corner c is from the other robot. */
      const away = c => Math.hypot(c.pos[0] - foe.x, c.pos[2] - foe.z);
      const corner = RING.all.reduce((best, c) => (away(c) > away(best) ? c : best));
      renew(i, corner);
      look(i);
      state.bow[i] = state.tick;
      return corner.pos;
    },
    /** End the bout: its world goes (the built robots stay, for the next bout). */
    dispose() {
      queue.free();
      for (const bot of bots) bot.remove();
      w.dispose();
    },
  };
}
