// @ts-check
/* ---------------------------------------------------------------
   What the test hall can see for sure that he did with his robot –
   for Hannes's wish of the day (src/rewards/wishes.js). Only what the
   physics shows: the robot up on the hill's flat top, pins and
   dominoes lying down, a crate on the start pad, a pin held in a claw
   and lifted or carried, squares driven (the odometer he sees), full
   turns, how long a bubble blower had power or the boosters blew, and
   the moments the hall itself notices (a goal, the Geysir's throw,
   big air, a dance danced to its end, a honk), with the world they
   happened on.
   The test drive (src/scenes/testdrive.js) calls step() after every
   physics step and note() at those moments, and reset() when the
   robot is put back on the start pad (the odometer starts again, as
   he sees it). Nothing here reads the clock or changes the physics,
   so the tests drive robots through it in Node.
   --------------------------------------------------------------- */
import { SQUARE } from '../logic/run.js';

/**
 * The lines it draws: a pin or a domino whose top points up less than `lying` (cos 60°) lies down; a crate whose
 * middle is under `floor` lies on the floor (it is 2 high); the robot stands while its top points up at least
 * `upright`; it is up on the hill when it stands at least `hill` of the hill's height higher than at the start, and
 * `inside` units within the edges of its top; a held toy `lifted` units over where it stands has been lifted; a crate
 * on the pad has its middle `inside` within the pad's edges; the robot came to the pins when its middle was within `deck`
 * units of a pin still standing straight (`straight`) – then a strike isn't a ball's.
 */
export const FEATS = { lying: 0.5, floor: 1.5, upright: 0.7, hill: 0.75, inside: 0.5, lifted: 1, deck: 3, straight: 0.97 };

/** How much a body's top points up (1 = upright, 0 = on its side, below 0 = upside down). */
const upness = body => { const r = body.rotation(); return 1 - 2 * (r.x * r.x + r.z * r.z); };

/** How many wheels a robot (as built) has that turn: driven or free. @param {Built} built */
export const wheelsOf = built => built.bodies.filter(b => b.joint?.link.joint === 'motor' || b.joint?.link.joint === 'free').length;

/** The way a body faces round the up axis (radians). */
const heading = body => { const r = body.rotation(); return Math.atan2(2 * (r.x * r.z + r.w * r.y), 1 - 2 * (r.x * r.x + r.y * r.y)); };

/**
 * Watch one robot in the hall. bot = the robot in physics (src/sim/robot.js), built = what buildRobot made of it,
 * toys = the hall's toys as [{ toy, body }] (src/sim/toys.js), grab = its claws (src/sim/grab.js, or null), layout =
 * the hall's LAYOUT (its hill and pad), step = seconds per physics step. Returns the feats (see the comments on each
 * member).
 * @param {{ bot: any, built: Built, toys: { toy: any, body: any }[], grab?: any, layout: any, step: number }} options
 */
export function createFeats({ bot, built, toys, grab = null, layout, step: STEP }) {
  /** The toys of one kind, in order. */
  const of = kind => toys.filter(t => t.toy.kind === kind);
  const pins = of('pin'), dominoes = of('domino'), crates = of('crate');
  const blowers = built.parts.filter(p => p.def.blower).map(p => p.n);
  const at = { x: 0, z: 0 }, last = { x: 0, z: 0 };
  const counts = new Map();                         // moments noted this visit: kind → how many ('goal', 'air' …, and 'air:moon' …)
  let driven = 0, turned = 0, faced = 0, restY = 0; // units driven; radians turned; the last heading; the main body's height at the start
  let planet = 'earth', from = 0;                   // the world it drives on now, and `driven` when it came there
  let blew = 0, boosted = 0;                        // steps a bubble blower had power; steps the boosters blew
  let carry = -1, carryFrom = { x: 0, z: 0 }, carried = 0, lifted = false;   // the toy held now, where it was caught, the most squares a toy was carried; a pin was lifted
  let came = false;                                 // the robot came to the pins while one still stood (since they last all stood)

  /** Start counting again from where the robot stands now (it was put back on the start pad). */
  function reset() {
    const p = bot.main.translation();
    last.x = p.x; last.z = p.z; restY = p.y;
    faced = heading(bot.main);
    driven = turned = blew = boosted = carried = 0;
    from = 0;
    carry = -1;
    lifted = false;
    counts.clear();
  }
  reset();

  /** The toy a claw holds now (its place in toys), or -1. */
  const holding = () => grab?.tools.find(t => t.held >= 0)?.held ?? -1;

  return /** @satisfies {Sealed} */ ({
    /** The part ids of the robot. */
    parts: built.parts.map(p => p.def.id),
    /** How many wheels it has that turn (driven or free). */
    wheels: wheelsOf(built),
    /** The part ids of its power sources. */
    sources: built.parts.filter(p => p.def.power === 'source').map(p => p.def.id),

    /**
     * After every physics step: planet = the world it is on ('earth', 'moon', 'mars'); gains = what each part gets of its
     * power (src/sim/power.js), or null when every part works; boosting = its boosters blew in this step.
     * @param {{ planet: string, gains?: Map<number, number> | null, boosting?: boolean }} now
     */
    step({ planet: world, gains = null, boosting = false }) {
      const main = bot.main, p = main.translation();
      const along = Math.hypot(p.x - last.x, p.z - last.z);
      if (along > 0.001) driven += along;
      last.x = p.x; last.z = p.z;
      if (world !== planet) { planet = world; from = driven; }
      if (upness(main) >= FEATS.upright) {            // (tumbling, its heading means nothing)
        const h = heading(main);
        turned += Math.atan2(Math.sin(h - faced), Math.cos(h - faced));
        faced = h;
      } else faced = heading(main);
      const standing = pins.filter(t => upness(t.body) >= FEATS.straight);
      if (standing.length === pins.length) came = false;                  // a fresh rack (tidied, or start again)
      else came ||= standing.some(({ body }) => { const t = body.translation(); return Math.hypot(t.x - p.x, t.z - p.z) < FEATS.deck; });
      if (blowers.some(n => !gains || gains.get(n) > 0)) blew++;
      if (boosting) boosted++;
      const held = holding();
      if (held !== carry) {
        carry = held;
        if (held >= 0) { const t = toys[held].body.translation(); carryFrom = { x: t.x, z: t.z }; }
      }
      if (held >= 0) {
        const { toy, body } = toys[held], t = body.translation();
        carried = Math.max(carried, Math.hypot(t.x - carryFrom.x, t.z - carryFrom.z) / SQUARE);
        if (toy.kind === 'pin' && t.y > toy.pos[1] + FEATS.lifted) lifted = true;
      }
    },

    /** The hall noticed a moment: 'goal', 'geysir' (thrown up), 'air' (big air), 'dance' (danced to its end), 'honk'. @param {string} kind */
    note(kind) {
      counts.set(kind, (counts.get(kind) ?? 0) + 1);
      counts.set(`${kind}:${planet}`, (counts.get(`${kind}:${planet}`) ?? 0) + 1);
    },

    /** How many times moment `kind` happened this visit (on `world`, when given). @param {string} kind @param {string} [world] */
    count(kind, world = '') { return counts.get(world ? `${kind}:${world}` : kind) ?? 0; },

    reset,

    /** Units driven since the start (the odometer: the robot's middle along the floor). */
    get driven() { return driven; },
    /** Whole squares driven since the start. */
    get squares() { return Math.floor(driven / SQUARE); },
    /** The world it drives on now. */
    get planet() { return planet; },
    /** Whole squares driven since it came to the world it is on now. */
    get planetSquares() { return Math.floor((driven - from) / SQUARE); },
    /** Full turns round itself (one way, the other way taken off). */
    get turns() { return Math.floor(Math.abs(turned) / (2 * Math.PI)); },
    /** Seconds a bubble blower had power. */
    get blew() { return blew * STEP; },
    /** Seconds the boosters blew. */
    get boosted() { return boosted * STEP; },
    /** The most squares a held toy was carried from where it was caught. */
    get carried() { return carried; },
    /** True once a claw has held a pin up off the floor. */
    get lifted() { return lifted; },

    /** True while it stands on its wheels up on the hill's flat top. */
    get onHill() {
      const { min, max, height } = layout.hill, main = bot.main;
      bot.standing(at);
      const inside = at.x > min[0] + FEATS.inside && at.x < max[0] - FEATS.inside && at.z > min[1] + FEATS.inside && at.z < max[1] - FEATS.inside;
      return inside && main.translation().y >= restY + FEATS.hill * height && upness(main) >= FEATS.upright;
    },
    /** How many pins lie down. */
    get pinsDown() { return pins.filter(t => upness(t.body) < FEATS.lying).length; },
    /** True while every pin lies down and the robot never came to them: a ball (or a chain) knocked them all – a strike. */
    get strike() { return pins.length > 0 && !came && pins.every(t => upness(t.body) < FEATS.lying); },
    /** How many dominoes lie down. */
    get dominoesDown() { return dominoes.filter(t => upness(t.body) < FEATS.lying).length; },
    /** How many dominoes there are. */
    dominoes: dominoes.length,
    /** True while a crate stands on the floor of the start pad. */
    get crateOnPad() {
      const { centre: [cx, cz], half } = layout.pad, room = half - FEATS.inside;
      return crates.some(({ body }) => { const t = body.translation(); return Math.abs(t.x - cx) <= room && Math.abs(t.z - cz) <= room && t.y < FEATS.floor; });
    },
  });
}
