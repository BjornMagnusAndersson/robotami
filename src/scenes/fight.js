// @ts-check
/* ---------------------------------------------------------------
   A fight in the ring (src/scenes/ring.js): his robot – the one on
   the workshop's pad – against an opponent of the roster
   (src/arena/roster.js: Kubbur first, then the one he picked last),
   in a sumo bout he watches (src/arena/bout.js: the physics, the fight
   brains, the referee). The screen is src/ui/fight.js. It is a comic
   show (FIGHTS.md §10 "Tone"):
     Every robot in it is someone (D-149, src/parts/personality.js,
     src/gfx/character.js): its entrance pose, its taunt, its victory
     dance and its bow are its personality's, and its face shows the
     moment – determined at the bell, happy after a good shove, dizzy
     (eyes rolling, stars circling over it) after going over, proud or
     shy as it bows.
     The entrance (when he comes into the ring, and when he picks
     another opponent): the hall's lights go down, a followspot finds
     the blue corner, a low fog rolls out over it and his robot drops
     out of the dark into it with a thump and sparks, squashes and
     strikes its entrance pose while its title card slides in – its
     face, its name with its personality's flavour and its ring title
     (D-148) – to the hero's jingle, two spark fountains by its corner
     post shooting up on the beat and the fans raising their signs;
     Hannes calls "Í bláa horninu…". Then the spot slides over to the
     red corner for the opponent and its villain's jingle. The lights
     come up and the countdown starts.
     A swig of oil (src/scenes/swig.js): before the lights come up the
     spot slides back to the blue corner and Hannes's crane swings the
     oil can over his robot – it tips its head back, glug glug, its
     lights glow gold, its eyes happy, and its personality's little
     flourish (a burp of steam, a peek, a flex, a doze), the camera
     close on its face. It drinks the same way in every corner break,
     and a fight with no entrance ("Aftur!") starts with a corner
     break too ("Lota 1!"). Only a picture: the bout is the same with
     or without it (tools/test/swig.test.mjs).
     A robot that plays to the crowd (it tipped the other over or
     knocked something off it) gets a moment (src/scenes/closeup.js):
     the camera cuts in close on it from the fans' side, inside the
     ropes, its bubble says "Sjáið mig!", the crowd roars and raises
     its signs, and after about a second and a half the camera goes
     back – at once if the round is decided or a robot nears the edge;
     once per robot per round, never over the swig, the replay or the
     corner break. Only a picture, like the swig.
     The bout: 3, 2, 1 with a beep each, the ring's bell (ding-ding-
     ding) and "Af stað!" – they drive at each other. Crashes throw big
     sparks with a clang, pushing grinds out small ones; a robot going
     through the ropes makes them flash; a robot hanging over the edge
     says "Úff!"; a robot going over plays in slow motion for a moment,
     the crowd roars and raises its signs; a robot lying on its side or
     back is counted 1 … 5 by the referee – its crane hovers over it,
     its lamps flashing with each big red number, and Hannes says the
     numbers. Hannes the announcer calls the big moments
     (src/arena/show.js) and a robot that taunts says "Haha!". A
     flipper snapping whooshes, a horn honks.
     The end: the bell, the fans jump, roar and raise their signs,
     confetti bursts over the winner ("Jei!") as it dances its victory
     dance, its notes sounding (its horn honks them too), and a moment
     later the loser comes back to its corner whole in a column of
     light (nothing he built is ever lost) – or, lying on its back in
     the ring, the referee's crane comes down on its cable and sets it
     on its wheels – and bows in its own way ("Takk!").
     What a fight does to a robot shows as it happens (src/arena/
     effects.js): a piece knocked off falls and tumbles on the canvas
     with a boing (a part bolted on too, not only a wheel or an arm), a
     plug knocked or pulled out hangs out of its port with sparks and a
     pop, a flat tyre hisses out a puff of air and looks squashed – the
     robot it happened to says "Æ!", the other one "Náði!", and Hannes
     calls it. In the corner (the next round) everything is whole again.
     A round on points: the three robot judges raise their paddles
     (src/ui/fight.js) and Hannes says why, in a few words.
     A moment after the bell the bout stops for the best moment again
     (src/gfx/replay.js): when his robot won, the moment that decided
     the last round – the push over the edge, the fall, or the judges'
     best moment (src/arena/bout.js result.at) – and never another;
     after a lost fight his robot's best moment – pushing the other
     far, tipping it over, a big shove. It plays once in slow motion
     from the side, slowest round the moment itself, in a film frame
     (black bars, a winding-back badge); sparks and a clang as it
     happens again. After a lost bout it stops on the moment: the
     camera flashes and it is a photo, "Næstum!" with a star – never
     his robot losing. No moment of his: no replay.
     The first time his robot beats an opponent it wins that one's
     belt (src/arena/belts.js, saved at once): the lights go down, a
     podium rises out of the middle of the ring in a spotlight, his
     robot hops onto it and turns to the camera, the belt comes on in
     a burst of sparkles, it strikes its personality's pose, and the
     camera flashes – the photo in its white frame with the belt, the
     confetti cannons fire again and Hannes says the belt is his. From
     then on it wears its best belt in the ring (src/gfx/belt.js). A
     tap anywhere goes on past the replay or the photo.
     Then the banner (Sigur! or Næstum!), "Aftur!" for
     another bout with the opponents' pictures beside it, and after a
     loss Hannes's one tip, chosen from what decided it
     (src/arena/tips.js). When his own flipper snaps on too little
     power and tips nothing, Hannes says so at once, once a bout
     (D-119).
   A fight is the best of three rounds (src/arena/fight-rounds.js): three
   round lights at the top fill in his colour or the other's as each
   round is decided; the round's winner cheers a little (no dance: that
   is for the end of the fight), and a moment later both robots stand
   whole in their corners again (a column of light) for the short
   corner break – an hourglass ring that fills in about five seconds,
   the swig of oil, after a lost round Hannes's one shout from the
   corner about the next round (src/arena/tips.js cornerTipFor: never
   a build tip – there is no building in a break), a tap anywhere goes
   on – and "Lota 2!" (then 3, 2, 1). The belt, the win count, what the
   opponent learns, the best moment again and the winner photo are
   once, at the end of the fight, the best moment from any round.
   Two robots that lock together pushing (a clinch, src/arena/clinch.js)
   groan and throw small sparks, Hannes says "Fastir!", and a robot
   that breaks off shows it (a feint says "Hehe!"); when neither can
   get free the referee's whistle blows and they are set apart in
   columns of light.
   Every fight gets the next seed from the save (fights.bouts), so no
   two are the same, and any one can be played again exactly; the show
   is only a picture and never changes the bout (slow motion only
   draws the same steps more slowly). Fights won are counted too (the
   star by his name).
   How much of the show there is room for comes from the quality tier
   (level: the crowd, the fog, the fountains – src/scenes/ring.js):
   the old iPad gets less of it before it gets fewer frames (D-149).
   Time comes in only through frame(dt): the bout counts steps.
   --------------------------------------------------------------- */
import { Vector3, Matrix4, Quaternion, Box3 } from 'three/webgpu';
import '../parts/index.js';
import { createLoop } from '../core/loop.js';
import { play, hum, NOTES } from '../core/sound.js';
import { feel } from '../core/feel.js';
import { playFanfare } from '../core/music.js';
import { SONGS } from '../core/songs.js';
import { buildRobot, disposeRobot, pieceOf } from '../parts/build.js';
import { createWires } from '../gfx/cable.js';
import { createGadgets } from '../gfx/gadgets.js';
import { createCharacter } from '../gfx/character.js';
import { createRobotLights } from '../gfx/eyeglow.js';
import { createSwig } from './swig.js';
import { createCloseup, closeupSide, endangered, CLOSEUP } from './closeup.js';
import { PERSONALITIES, characterOf } from '../parts/personality.js';
import { BOUT } from '../arena/bout.js';
import { createFight as createRounds, fightOver, ROUNDS } from '../arena/fight-rounds.js';
import { ROSTER, FIRST_FOE } from '../arena/roster.js';
import { TOP, HALF, ROPES, edgeOf, RING } from '../arena/ring.js';
import { ANNOUNCE, SHOWN } from '../arena/show.js';
import { tipFor, cornerTipFor } from '../arena/tips.js';
import { ADDS, answerFor, withAdds, wantsHint } from '../arena/answers.js';
import { titleOf, ringName, flavourOf } from '../arena/titles.js';
import { wornBelt } from '../arena/belts.js';
import { wearBelt } from '../gfx/belt.js';
import { createReplay } from '../gfx/replay.js';
import { createFallen } from '../gfx/fallen.js';
import { hanging } from '../sim/limbs.js';
import { PODIUM } from './ring.js';
import { span, smooth } from '../core/ease.js';
import { createFightUI } from '../ui/fight.js';
import { T } from '../text/is.js';

// steps after the bout is decided: confetti, the best moment again, the loser comes back, the banner and "Aftur!" (or the
// winner photo first), Hannes's why
const SHOW = { confetti: 30, replay: 50, back: 150, banner: 170, why: 300 };
// his robot's moments worth seeing again after a lost fight: it tipped the other over, a shove (more for a harder one, up to
// one more at `hard` force), a push (scraping: still something to show after a lost bout)
const MOMENT = { flip: 3, shove: 1, hard: 8000, push: 0.5 };
// the best moment again: the clip plays at `slow` speed at the moment and `fast` from `near` steps away from it; the
// camera looks from the corner of the ring on its side (up to `far` units away, but never nearer than `wall` units to the
// ropes: inside them) and `high` over it, swinging round by `swing` radians as it plays – low, inside the ropes, so no rope
// is between it and the robots;
// a clip shorter than `least` steps isn't worth it; after a lost fight the photo holds `hold` seconds
const AGAIN = { slow: 0.22, fast: 0.6, near: 40, far: 16, high: 3.4, swing: 0.4, least: 30, hold: 2.8, wall: 1.8 };
// the winner photo (seconds): the podium rises, his robot hops on (from, to; this high), the belt goes on, its pose, the
// flash; the photo stays until a tap or this long; the camera this far from the podium and this high over it
const PHOTO = { rise: 0.6, hop: [0.55, 1.15], arc: 2.6, belt: 1.35, pose: 1.7, flash: 2.3, stay: 6, far: 16, high: 3.6 };
// after a round that doesn't end the fight: this many steps later the corner break begins (both robots whole in their
// corners); the break lasts `end` seconds (a tap skips to the call), his robot's swig of oil starts at `swig`, Hannes's
// shout comes at `tip`, and "Lota n!" shows for the last `call` seconds before the countdown
const ROUND = { rest: 150 };
const REST = { end: 5, swig: 0.3, tip: 0.8, call: 1.3 };
// a clinch on show (steps of it, counted by the bout from its second): small sparks every `spark` steps, a groan every `groan`,
// Hannes calls it at the start – and not again for `gap` steps
const CLINCH_SHOW = { spark: 14, groan: 50, gap: 420 };
const GO_TICKS = 60;                                // "Af stað!" stays this many steps
const FOLLOW = 0.45;                                // the camera looks this share of the way from the middle to the robots
// the entrance (seconds): when each robot drops in (his, then the other), how long it falls and from how high, how long
// its squash on landing lasts (then it strikes its pose), when the spot comes back to his corner (`back`) and his robot
// takes its swig of oil, and when the lights come up again; its fog rolls out this long before it drops; its jingle's
// spark fountains shoot up on every `beats` beats of it, this many times
const ENTRANCE = { drops: [0.6, 3.3], fog: 0.5, fall: 0.45, high: 10, squash: 0.25, back: 5, swig: 5.4, end: 8.6, beats: 2, fountains: 3 };
const TUNES = ['entrance', 'rival'];                // each corner's jingle (src/core/songs.js): his robot's, the other's
// how long a face shows a moment (seconds): determined at the bell, happy after a shove or a taunt, happy through the
// victory dance, proud or shy through the bow, pleased with its entrance; a face-off, a "come on", a feint and a popped plug (SHOWN)
const MOOD_S = { bell: 2.5, shove: 1.5, taunt: 2, cheer: 4, bow: 2.5, entrance: 2, faceoff: 2, comeon: 1.5, feint: 1.5, pop: 2, crowd: 2, stare: 1.5, angry: 2, fired: 2.5 };
const HEAD = 2.2;                                   // dizzy stars circle this high over a robot's main body
const SLOW = { speed: 0.3, time: 1.2 };             // a robot going over: the bout plays at this speed for this long (seconds)
// the icon of each of Hannes the announcer's calls (src/arena/show.js)
const CALLS = { annTeeter: 'warning', fightHello: 'boxing', annHello: 'boxing', annBang: 'bolt', annFlip: 'star', annUp: 'smile', annClose: 'warning', annCrane: 'boxing', annClinch: 'wheel', annPart: 'boxing', annLoose: 'gear', annUnplug: 'unplug', annFlat: 'wheel' };
// the judges' line for what the winner did best (src/arena/bout.js judge(): why) and its icon
const JUDGES = { push: ['judgesPush', 'right'], ctrl: ['judgesCtrl', 'lean'], knock: ['judgesKnock', 'unplug'], middle: ['judgesMiddle', 'boxing'] };
const JUDGES_HOLD = 180;                            // steps the judges' paddles and line hold the show before what comes after a round
const FLAT = 0.86;                                  // a wheel with a flat tyre is drawn this much of its size (squashed)
const UP = new Vector3(0, 1, 0);
const plug = new Vector3();                         // (where a plug a robot is after is, for its eyes)
const DOWN = 0.3;
// his robot's swig of oil: the camera cuts to a look at its face and the can – at the middle between its eyes and the
// can's spout (`up` units higher, so the can hanging over the spout is in the picture too), from `far` units in front
// of it (or `size` times the height of its upper body: a tall robot stands further back), turned `turn` radians aside,
// `high` units over its eyes (about eye height, not looking down on it) – and back after it
const SWIG_CAM = { far: 10, turn: 0.55, high: 0.3, up: 0.7, size: 4.5 };                                   // a robot this little upright is down (the referee counts it: src/arena/bout.js)

/**
 * Start a fight in a built ring. physics = the physics module (src/sim/world.js), robotData = his robot (saved data),
 * hannes = the helper, orbit = the ring's camera control, camera = the game's camera (where the bubbles go), pictures =
 * the picture maker (the opponents' pictures), prepare(...things) = makes things that show later ready on the GPU (an
 * opponent built again), level() = how much of the show the quality tier has room for (0 low, 1 middle, 2 high), calm() = motion is calm (reduced motion: no drawn moves), onBack() = back to the workshop, record =
 * the save's fight count { bouts, won, foe, adapt } with persist() to save it.
 * Returns { enter(), leave(), frame(dt), still, busy, robotData, later(), dispose() }.
 * @param {{ ring: any, physics: any, robotData: SavedRobot, hannes: any, orbit: Orbit, camera: any, pictures: any, prepare: (...things: any[]) => Promise<void> | undefined, level: () => number, calm: () => boolean, onBack: () => void, record: { bouts: number, won: number, foe: string, belts: Record<string, string[]>, adapt: Adapt }, persist: () => void }} options
 */
export async function createFight({ ring, physics, robotData, hannes, orbit, camera, pictures, prepare, level, calm, onBack, record, persist }) {
  /** A robot built for the ring (its cables on) with its gadgets and its character (its face, its moves), in the ring's scene. */
  function fighter(data) {
    const built = buildRobot(data, RA.report), gadgets = createGadgets(built, []), key = characterOf(built.robot), wires = createWires(built);
    ring.scene.add(built.group, gadgets.group);
    return { built, gadgets, wires, character: createCharacter(built, key, { free: true }), who: PERSONALITIES[key], face: key };
  }
  const mine = fighter(robotData);
  // his robot's own lights (they glow gold with its swig of oil) and the swig
  const glow = createRobotLights(mine.built), swig = createSwig({ ring, robot: mine, lights: glow, calm });
  const closeup = createCloseup();                    // a robot playing to the crowd gets a close-up (once a round each)
  let belt = null, worn = null;                       // the belt his robot wears in the ring (its best), and its drawing
  /** His robot wears its best belt (the save's): put on, or changed, when it isn't the one it has on. */
  function dress() {
    const best = wornBelt(record, robotData.id);
    if (best === belt) return;
    worn?.dispose();
    worn = best ? wearBelt(mine.built, best) : null;
    belt = best;
  }
  dress();
  // every opponent built once (the ones not in the ring now hidden), so changing opponents never builds while he watches;
  // each is its plain self until it has seen him win (src/arena/answers.js), and `key` says what it has brought on (its ADDS)
  const foes = new Map(Object.keys(ROSTER).map(id => [id, { ...fighter(ROSTER[id].robot()), key: '' }]));
  let foe = ROSTER[record.foe] ? record.foe : FIRST_FOE;
  /** The two robots in the ring now: his, and the opponent. */
  const pair = () => [mine, foes.get(foe)];
  const pictured = [...foes.keys()].map(id => ({ id, name: T.fight.foes[id], picture: pictures.robot(ROSTER[id].robot()) }));
  const ui = createFightUI({ onAgain: () => again(false), onBack, onPick: id => pick(id), onSkip: () => skip() });
  // the steps of every bout kept for the best moment again (room for his robot's bodies and the biggest opponent's)
  const replay = createReplay(mine.built.bodies.length + Math.max(...[...foes.values()].map(f => f.built.bodies.length)));
  const fallen = createFallen();
  const shed = [new Set(), new Set()];                 // per robot: the keys of the moving pieces knocked off it (drawn by their own nodes) this round
  /** The drawn nodes of both robots in the ring, in the order of their bodies (for the replay). */
  const nodes = () => pair().map(f => f.built.bodies.map(b => b.node));
  /** Robot i's name plate: its name in the ring and its face. */
  const plate = i => ({ name: ringName(pair()[i].built.robot, i ? foe : null), face: pair()[i].face });
  /** Robot i's title card: its face, its name with its personality's flavour, and its ring title. */
  const card = i => ({ ...plate(i), name: `${plate(i).name} ${flavourOf(pair()[i].built.robot)}`, title: titleOf(pair()[i].built.robot, i ? foe : null) });
  /** The name plates as they are now. */
  const plates = () => ui.plates(plate(0), plate(1), record.won);

  /** @type {Awaited<ReturnType<typeof createRounds>> | null} */
  let rounds = null;                                  // the fight: up to three rounds, one bout each (src/arena/fight-rounds.js)
  /** @type {Awaited<ReturnType<typeof createRounds>>['bout'] | null} */
  let bout = null;                                    // the round in the ring now (rounds.bout)
  let starting = null;                                // the next fight or round while it is being made (a tap meanwhile waits for it)
  // the step the round was decided on (−1: not yet); each robot's last edge distance; the last count beeped; Hannes said his
  // flipper was too weak in this fight; each robot hangs over the edge now; each robot is held by the crane; the first
  // fight since he came in (Hannes says what happens here at its countdown); the opponent whose belt his robot won in this
  // fight ('' none); what the opponent has brought to this fight (the names of its ADDS, none: its plain self); the step
  // the last clinch was called (−Infinity: none yet in this round); the corner break (null: none now): seconds into it,
  // and what of it has happened
  const state = {
    decided: -1, edges: [0, 0], counted: 0, weak: false, hanging: [false, false], craned: [false, false], first: true, belt: '',
    brought: /** @type {string[]} */ ([]), called: -Infinity, rest: /** @type {{ t: number, tip: boolean, swig: boolean, call: boolean, hint: { key: string, icon: string } | null } | null} */ (null),
  };
  // the entrance: seconds into it (−1: none now) and what of it has happened; the slow motion: real seconds left; the
  // moment playing now while the bout waits (null none: see moment()), and where the camera was before it
  // where the camera was and looked before his robot's swig (back null: no swig on now), and where it looks from and at
  // during it (and his robot's front)
  const show = { t: -1, done: new Set(), slow: 0, moment: null, eye: null, back: null, backAt: new Vector3(), from: new Vector3(), at: new Vector3(), front: new Vector3(), far: 0, tall: 0 };
  const loop = createLoop({ step, hz: 60 });

  /** Show only the opponent in the ring now. */
  function showFoe() { for (const [id, f] of foes) f.built.group.visible = f.gadgets.group.visible = id === foe; }
  showFoe();

  /** Take a robot of the ring out of the scene and free what it drew with. */
  function retire(f) {
    f.gadgets.group.removeFromParent();
    f.gadgets.dispose();
    disposeRobot(f.built.group);
  }

  /**
   * The opponent comes to the next bout with what it has learnt from him (src/arena/answers.js answerFor): when that is
   * not what it wears now, its robot is built again with a Lóð, a Brynja or a stronger battery on it. Returns what it brings
   * (the names of ADDS; none: its plain self) and whether that changed since the last bout.
   */
  function bring() {
    const { adds } = answerFor(record.adapt, foe), key = adds.join('+'), f = foes.get(foe), changed = key !== f.key;
    if (changed) {
      retire(f);
      foes.set(foe, { ...fighter(withAdds(ROSTER[foe].robot(), adds, ROSTER[foe].accent)), key });
      showFoe();
    }
    return { adds, changed };
  }
  plates();

  /**
   * The picture for the round now in the ring (a fight's first, or a next one) starts clean: nothing decided, no crane, no
   * count, no moment playing, both robots drawn in their corners.
   */
  function fresh() {
    loop.reset();
    Object.assign(state, { decided: -1, edges: [0, 0], counted: 0, hanging: [false, false], craned: [false, false], called: -Infinity });
    quiet();
    closeup.reset();
    ring.stage.crane(null);
    ui.result(null);
    ui.judges(null);
    ui.again(false);
    show.slow = 0;
    mend();
    sync(0);
  }

  /** The round lights as the fight stands: who won each round, and the round now being fought. */
  function lights() {
    const won = rounds.rounds.map(r => r.winner);
    ui.rounds(Array.from({ length: ROUNDS.most }, (_, i) => won[i] ?? -1), rounds.over ? -1 : rounds.round - 1);
  }

  /**
   * A new fight with the next seed: both robots in their corners, no round won. With an entrance (coming in, a new
   * opponent) they drop in one by one first; without (Aftur!) a short corner break first (his robot's swig of oil, "Lota
   * 1!") – unless the opponent has come back with something new on it, which gets its entrance too.
   */
  function again(entrance) {
    starting ??= (async () => {
      rounds?.dispose();
      rounds = bout = null;
      const seed = record.bouts++;
      persist();
      const brought = bring();
      if (brought.changed) await prepare(foes.get(foe).built.group, foes.get(foe).gadgets.group);   // (its new parts are made ready before it shows)
      entrance ||= brought.changed;
      state.brought = brought.adds;
      const [a, b] = pair();
      rounds = await createRounds({ physics, builts: [a.built, b.built], styles: ['his', ROSTER[foe].style], seed, report: RA.report });
      bout = rounds.bout;
      Object.assign(state, { weak: false, belt: '' });
      replay.start([a.built.bodies.length, b.built.bodies.length]);
      fresh();
      dress();
      lights();
      show.t = entrance ? 0 : -1;
      show.done.clear();
      if (!entrance) return corner(null);
      ui.phase('entrance');
      for (const f of pair()) f.built.group.visible = f.gadgets.group.visible = false;
    })().finally(() => { starting = null; });
    return starting;
  }

  /**
   * The corner break after a round that did not end the fight: the next round's world is made (both robots whole in their
   * corners, a column of light each), the round lights show how it stands and the break begins.
   */
  function rest() {
    starting ??= (async () => {
      const lost = bout.result.winner === 1, tip = lost ? cornerTipFor(bout.log, bout.result, bout.sheets, 0) : null;
      bout = null;                                       // (the old round's world goes now: nothing steps or draws it while the new one is made)
      bout = await rounds.next();
      replay.round();
      fresh();
      lights();
      for (const c of RING.corners) ring.fx.beam({ x: c.pos[0], y: TOP, z: c.pos[2] });
      play('pop');
      corner(tip);
    })().finally(() => { starting = null; });
  }

  /**
   * A corner break begins (before the next round, or before a fight with no entrance): its ring of light, Hannes's shout
   * from the corner later (hint: { key, icon }, or null: none). After a round the one who won it is proud, the other a
   * little shy (their faces).
   * @param {{ key: string, icon: string } | null} hint
   */
  function corner(hint) {
    state.rest = { t: 0, tip: false, swig: false, call: false, hint };
    ui.phase('rest');
    ui.rest(true);
    const last = rounds.rounds.at(-1);
    if (last) pair().forEach((f, i) => f.character.mood(i === last.winner ? 'proud' : 'shy', REST.end));
  }

  /** He tapped another opponent's picture: it comes into the ring, with an entrance. */
  function pick(id) {
    if (!ROSTER[id] || starting) return;
    foe = id;
    record.foe = id;
    persist();
    showFoe();
    plates();
    ui.foes(pictured, foe);
    again(true);
  }

  /** Once at second `at` of the entrance: true the first time it is asked at or after that moment, then never again. */
  function once(key, at) {
    if (show.t < at || show.done.has(key)) return false;
    show.done.add(key);
    return true;
  }

  const pivot = new Vector3(), m = new Matrix4(), back = new Matrix4(), turn = new Quaternion(), size = new Vector3(), lift = new Vector3();
  /**
   * Robot i's drop, t seconds after it starts: hidden before, then falling out of the dark and a squash on landing.
   * Moves its whole drawing (the physics waits in the corner).
   */
  function drop(i, t) {
    const { built, gadgets } = pair()[i], g = built.group, E = ENTRANCE;
    g.visible = gadgets.group.visible = t >= 0;
    let y = 0, squash = 0;
    if (t < E.fall) y = E.high * (1 - (Math.max(0, t) / E.fall) ** 2);
    else squash = Math.sin(Math.PI * Math.min(1, (t - E.fall) / E.squash));
    const p = built.bodies[0].node.position;
    pivot.set(p.x, TOP, p.z);
    // its picture moved up by y and squashed – round the spot on the canvas under it
    m.compose(lift.set(pivot.x, pivot.y + y, pivot.z), turn.identity(), size.set(1 + 0.25 * squash, 1 - 0.3 * squash, 1 + 0.25 * squash))
      .multiply(back.makeTranslation(-pivot.x, -pivot.y, -pivot.z));
    g.matrixAutoUpdate = false;
    g.matrix.copy(m);
    g.matrixWorldNeedsUpdate = true;
  }

  /** Robot i's drawing back where the physics has it (after its drop): its character moves it from here. */
  function stand(i) {
    const { built, gadgets } = pair()[i];
    built.group.matrix.identity();
    built.group.matrixAutoUpdate = true;
    built.group.visible = gadgets.group.visible = true;
  }

  /**
   * One frame of the entrance (dt seconds): the lights, the spot, the fog, the drops, each robot's pose, the title cards,
   * the jingles and their spark fountains on the beat, the fans' signs; the spot back on his corner for his swig of oil;
   * then the countdown.
   */
  function entrance(dt) {
    show.t += dt;
    const E = ENTRANCE, calls = ['annBlue', 'annRed'];
    if (once('dim', 0)) { ring.stage.dim(true); ring.stage.spot(0); ui.title(-1); }
    for (let i = 0; i < 2; i++) {
      const t0 = E.drops[i], landed = t0 + E.fall, f = pair()[i], beat = 60 / SONGS[TUNES[i]].bpm;
      if (i && once('spot1', t0 - 0.5)) { ring.stage.spot(1); ui.title(-1); }
      if (once(`fog${i}`, t0 - E.fog)) ring.fx.fog(i);            // (the fog rolls out first: the robot drops into it)
      if (once(`fall${i}`, t0)) play('whoosh', 0.7);
      if (once(`land${i}`, landed)) {
        const p = f.built.bodies[0].node.position;
        ring.fx.hit({ x: p.x, y: TOP + 0.3, z: p.z }, true);
        feel('clang');
        play('thump');
        playFanfare(TUNES[i]);
        ring.fx.cheer(i ? 0.5 : 0.9, i === 0);
        ui.title(i, card(i));
        hannes.say('info', calls[i], { icon: 'robot' });
      }
      for (let k = 0; k < E.fountains; k++) {               // the fountains: on the jingle's first beat and every few after
        if (once(`fountain${i}:${k}`, landed + k * E.beats * beat)) { ring.fx.fountains(i); play('gerb', 0.6); }
      }
      if (show.t < landed + E.squash) drop(i, show.t - t0);
      else if (once(`pose${i}`, landed + E.squash)) {        // on its feet: its entrance pose, pleased with itself
        stand(i);
        f.character.act(f.who.entrance, calm());
        f.character.mood(f.face === 'shy' ? 'shy' : 'proud', MOOD_S.entrance);
      }
      if (once(`cheer${i}`, landed + 1)) play('cheer', i ? 0.5 : 0.8);
      if (i && state.brought.length && once('brought', landed + 1.2)) {         // the other robot has come with something against what he built
        const [what] = state.brought;
        hannes.say('info', T.fight.brought[what].replace('{foe}', T.fight.foes[foe]), { icon: ADDS[what].icon });
      }
    }
    if (once('back', E.back)) { ring.stage.spot(0); ui.title(-1); }   // (back to his corner for his swig of oil)
    if (once('swig', E.swig)) drink();
    if (show.t >= E.end) {
      show.t = -1;
      ring.stage.dim(false);
      ring.stage.spot(-1);
      ui.title(-1);
      stand(0); stand(1);
      loop.reset();
      ui.phase('count');
    }
  }

  /**
   * One show note of robot i (SHOWN says what each is): its bubble, a move of its personality or a bow, its face for a
   * moment, a glance of its eye screen at the plug it is after (part e.n of the other robot), and a honk if it is in it.
   * @param {number} i
   * @param {Record<string, any>} e
   */
  function showNote(i, e) {
    const f = pair()[i], what = SHOWN[e.what];
    if (what.bubble) ui.bubble(i, what.bubble);
    if (what.act) f.character.act(f.who[what.act], calm());
    if (what.bow) f.character.bow(calm());
    if (what.mood) f.character.mood(what.bow && f.face === 'shy' ? 'shy' : what.mood, MOOD_S[e.what]);   // (a shy robot bows shyly)
    if (what.glance) {
      const foe = pair()[1 - i], part = foe.built.parts.find(p => p.n === e.n);
      if (part) f.gadgets.glance(pieceOf(foe.built, part).getWorldPosition(plug));
    }
    if (e.move === 'honk') honk(i);
    if (e.what === 'crowd') playToCrowd(i);
    if (e.what === 'angry' || e.what === 'fired') {                             // (steam out of its ears – and the crowd feels it)
      const p = f.built.bodies[0].node.position;
      ring.fx.steam({ x: p.x, y: p.y + 2, z: p.z });
      play(e.what === 'fired' ? 'swell' : 'sizzle', 0.7);
    }
  }

  /**
   * Robot i plays to the crowd (it tipped the other over or knocked something off it): the fans jump and raise their signs
   * – and when nothing else holds the camera and nothing near the edge needs watching, the camera cuts in close on it from
   * the fans' side for a moment (src/scenes/closeup.js; frame() holds it there and cuts back).
   */
  function playToCrowd(i) {
    ring.fx.cheer(1, true);
    const free = !show.moment && show.t < 0 && !state.rest && !swig.playing && bout.clinch <= 0 && !endangered(bout.sights, bout.result);
    if (!closeup.start(i, free)) return;
    play('cheer', 0.8);
    if (!show.back) {
      show.back = camera.position.clone();
      show.backAt.copy(orbit.controls.target);
    }
    const p = pair()[i].built.bodies[0].node.position, o = pair()[1 - i].built.bodies[0].node.position, tall = topOf(i).y - TOP;
    const { angle, want } = closeupSide(p.x, p.z, tall, o.x, o.z);
    show.front.set(Math.sin(angle), 0, Math.cos(angle));
    show.far = want;
    show.tall = tall;
    ui.closeup(true);
    aimCloseup();
    orbit.controls.target.copy(show.at);
  }

  /** The close-up's camera now (into show.from and show.at): in front of the robot on the fans' side, level with its middle, looking a little towards the other robot, pushing in as it holds. */
  function aimCloseup() {
    const p = pair()[closeup.who].built.bodies[0].node.position, o = pair()[1 - closeup.who].built.bodies[0].node.position;
    show.at.set(p.x + (o.x - p.x) * CLOSEUP.look, TOP + show.tall * CLOSEUP.high, p.z + (o.z - p.z) * CLOSEUP.look);
    inside(show.from.copy(show.at).addScaledVector(show.front, show.far * (1 - CLOSEUP.push * Math.min(1, closeup.t / CLOSEUP.hold))), AGAIN.wall);
  }

  /** Robot i honks: its horns jump, and the sound. */
  function honk(i) { pair()[i].gadgets.honk(); play('honk'); }

  /** The ring's bell: ding-ding-ding (at the start of a bout and at its end). */
  function bell() { play('bell'); ui.bell(); }

  /** A big moment: the crowd roars and raises its signs. */
  function roar() { ring.fx.cheer(1, true); play('swell', 0.8); }

  /**
   * What the bout's step brought to see and hear: Hannes's calls, taunts, cheers and bows (each in its robot's own
   * way), the victory dance's notes, snaps, honks, flips, the crane.
   */
  function events() {
    for (const e of bout.events) {
      const i = e.robot, f = pair()[i];
      if (e.kind === 'say') {
        if (e.key === 'annHello' && rounds.round > 1) continue;                   // (welcome only once a fight)
        const key = e.key === 'annHello' && state.first ? 'fightHello' : e.key;   // (the first fight: what happens here)
        if (e.key === 'annHello') state.first = false;
        hannes.say('info', key, { icon: CALLS[key] ?? 'boxing' });
      } else if (e.kind === 'break') {
        play('whoosh', 0.35);
        if (e.move === 'feint') ui.bubble(i, 'feint');
      } else if (e.kind === 'referee') {
        play('whistle', 0.8);
        hannes.say('info', 'annPart', { icon: CALLS.annPart });
        for (const s of bout.sights) ring.fx.beam({ x: s.x, y: TOP, z: s.z });
      } else if (e.kind === 'show') {
        showNote(i, e);
      } else if (e.kind === 'beep') {
        play('note', 0.8, NOTES[e.note]);
        if (f.gadgets.horns) { f.gadgets.honk(); play('honk', 0.5, NOTES[e.note] / 2); }   // (its horns honk the tune an octave lower)
      } else if (e.kind === 'horn') honk(i);
      else if (e.kind === 'snap') play('whoosh', 0.6);
      else if (e.kind === 'fx' && e.fx === 'flipped' && e.on) {
        show.slow = SLOW.time;
        roar();
        if (i === 1) replay.mark(bout.tick, MOMENT.flip);   // (his robot tipped it over)
      }
      else if (e.kind === 'fx') hurt(i, e);
      else if (e.kind === 'crane') state.craned[i] = e.what === 'hook';
    }
  }

  /**
   * One physics step of the bout, with what it sounds and looks like: the countdown, the bell, hits (the one nearer the
   * middle is pleased with its shove), ropes, the count, the end.
   */
  function step() {
    if (!bout || show.t >= 0 || show.moment || state.rest) return;   // (the bout waits through the entrance, a moment and the corner break)
    const tick = bout.tick;
    if (tick < BOUT.count && tick % 60 === 0) play('beep', 0.8);
    if (tick === BOUT.count) {
      bell();
      ui.phase('fight');
      for (const f of pair()) f.character.mood('determined', MOOD_S.bell);
      if (!bout.canDrive[0] && rounds.round === 1) hannes.say('warning', 'fightStuck', { icon: 'wheel' });
    }
    const hits = rounds.step();
    replay.note(bout.tick, [bout.bots[0].pose, bout.bots[1].pose]);
    for (const hit of hits) {
      ring.fx.hit(hit.at, hit.hard);
      const [a, b] = bout.sights, shover = a.edge >= b.edge ? 0 : 1;   // (the one nearer the middle is the one pushing)
      if (hit.hard) {
        feel('clang');
        ring.fx.cheer(0.6);
        pair()[shover].character.mood('happy', MOOD_S.shove);
      } else play('snip', 0.35);
      if (shover === 0 && !bout.result) replay.mark(bout.tick, hit.hard ? MOMENT.shove + Math.min(1, hit.force / MOMENT.hard) : MOMENT.push);
    }
    events();
    clinch();
    if (!state.weak && bout.events.some(e => e.kind === 'weak' && e.robot === 0)) {   // (once a bout)
      state.weak = true;
      hannes.say('tip', 'tipWeak', { icon: 'bolt' });
    }
    // a robot going out through the ropes: that side's ropes flash; one hanging over the edge says "Úff!"
    bout.sights.forEach((s, i) => {
      if (s.edge < 0 && state.edges[i] >= 0) {          // (and a little pop of confetti where it went through)
        ring.fx.rope(Math.abs(s.x) > Math.abs(s.z) ? (s.x < 0 ? 2 : 3) : (s.z < 0 ? 0 : 1));
        const k = HALF / Math.max(Math.abs(s.x), Math.abs(s.z), 0.01);
        ring.fx.pop({ x: s.x * k, y: TOP + ROPES[1], z: s.z * k });
      }
      state.edges[i] = s.edge;
      if (!bout.result && !state.hanging[i] && s.edge < ANNOUNCE.over && s.edge > -1) {   // (the teeter: a beat of slow motion – will it fall?)
        state.hanging[i] = true;
        ui.bubble(i, 'close');
        play('droop', 0.7);
        show.slow = Math.max(show.slow, SLOW.time);
      } else if (state.hanging[i] && s.edge > ANNOUNCE.back) {                  // (it clawed its way back: the fans roar)
        state.hanging[i] = false;
        roar();
        pair()[i].character.mood('happy', MOOD_S.shove);
      }
    });
    if (bout.count !== state.counted) {                 // the referee's count: a note and Hannes says the number
      state.counted = bout.count;
      if (bout.count) {
        play('note', 0.8, 330 + 60 * bout.count);
        hannes.say('info', `annCount${bout.count}`, { icon: 'boxing' });
      }
    }
    const r = bout.result;
    if (!r) return;
    if (state.decided < 0) decided(r);
    const since = bout.tick - state.decided - (r.judges ? JUDGES_HOLD : 0);   // (on points the judges have their moment first)
    if (!rounds.over) {                                  // (one round of the fight: on to the corner break)
      if (since === ROUND.rest) rest();
      return;
    }
    if (since === SHOW.confetti) {
      const p = pair()[r.winner].built.bodies[0].node.position;
      ring.fx.confetti({ x: p.x, y: p.y + 3, z: p.z });
      ui.confetti();
    }
    if (since === SHOW.replay) {
      if (r.winner === 0) replay.take(r.at); else replay.cut();   // (his win: the moment that decided it; a loss: his best moment)
      if (replay.clip.frames >= AGAIN.least) begin('replay');
    }
    if (since === SHOW.back && !bout.craned[1 - r.winner]) {
      const [x, y, z] = bout.back(1 - r.winner);
      mend([pair()[1 - r.winner]]);
      ring.fx.beam({ x, y, z });
      play('pop');
    }
    if (since === SHOW.banner) {
      if (state.belt) begin('podium');
      else banner();
    }
    if (since === SHOW.why && r.winner === 1) {
      // three lost bouts in a row against a robot that came with something: a picture of a part that does well against it
      const tip = wantsHint(record.adapt, foe, robotData) ? { key: 'tipTry', icon: answerFor(record.adapt, foe).hint } : tipFor(bout.log, r, bout.sheets, 0);
      hannes.say('tip', tip.key, { icon: tip.icon });
    }
  }

  /**
   * The round was just decided (it counts in the step it ends, src/arena/fight-rounds.js): the bell, the round lights.
   * When it was the fight's end: the fans jump, roar and raise their signs, the save counts a win, the belt and what the
   * other robot saw him win with (or his lost fights in a row); Hannes says so. Otherwise just a small cheer – the
   * winner's own, from the bout – and Hannes's "well done" when his robot won it.
   */
  function decided(r) {
    state.decided = bout.tick;
    lights();
    bell();
    if (!rounds.over) {
      replay.cut();                                      // (the best moment so far is kept, with what there is of it)
      ui.phase('round', r.winner);
      ring.fx.cheer(0.5);
      play(r.winner === 0 ? 'chime' : 'droop', 0.6);
      if (r.winner === 0) hannes.say('info', 'roundWin', { icon: 'star' });
      judged(r);
      return;
    }
    ui.phase('over', r.winner);
    roar();
    if (fightOver(record, foe, robotData, r.winner === 0, state.brought.length > 0)) state.belt = foe;   // (the first time it beat this one: the belt is its)
    if (r.winner === 0) {
      plates();
      playFanfare('built');
      hannes.say('success', 'fightWin', { icon: 'trophy' });
    } else hannes.say('info', 'fightLose', { icon: 'smile' });
    persist();
    judged(r);
  }

  /**
   * A round decided on points (r.judges, src/arena/bout.js): the three judges raise their paddles and Hannes says why, in
   * a few words – the last thing he says, so it is the line that stays (the show after it waits JUDGES_HOLD steps for it).
   */
  function judged(r) {
    if (!r.judges) return;
    const [key, icon] = JUDGES[r.judges.why], line = T.hannesSays[key].replace('{name}', plate(r.winner).name);
    ui.judges(r.judges.paddles, line);
    hannes.say('info', line, { icon });
  }

  const mid2 = new Vector3();
  /**
   * A clinch on show (src/arena/clinch.js: touching, neither going anywhere): Hannes calls "Fastir!" at its start, small
   * sparks fly between the two and the metal groans while it lasts. The bout breaks it off soon enough (src/arena/brain.js,
   * and the referee).
   */
  function clinch() {
    const c = bout.clinch;
    if (c <= 0) return;
    const [a, b] = bout.sights;
    if (c === 1 && bout.tick - state.called > CLINCH_SHOW.gap) {
      state.called = bout.tick;
      hannes.say('info', 'annClinch', { icon: CALLS.annClinch });
    }
    if (c % CLINCH_SHOW.spark === 0) ring.fx.hit(mid2.set((a.x + b.x) / 2, TOP + 1.4, (a.z + b.z) / 2), false);
    if (c % CLINCH_SHOW.groan === 1) play('strain', 0.5);
  }

  /** The banner after the bout (not after the winner photo: that said it), with "Aftur!" and the opponents' pictures beside it. */
  function banner(said = false) {
    ui.judges(null);
    if (!said) ui.result(bout.result.winner === 0, bout.result.how);
    ui.foes(pictured, foe);
    ui.again(true);
  }

  /** The angle (radians from +z, towards +x) of the diagonal nearest to direction (x, z): the way to the ring's nearest corner. */
  const cornerAngle = (x, z) => Math.round((Math.atan2(x, z) - Math.PI / 4) / (Math.PI / 2)) * Math.PI / 2 + Math.PI / 4;

  /** Camera spot p kept inside the ropes (not nearer to them than `wall` units), so no rope is ever between it and the robots. */
  function inside(p, wall) {
    const k = HALF - wall;
    p.x = Math.max(-k, Math.min(k, p.x));
    p.z = Math.max(-k, Math.min(k, p.z));
    return p;
  }

  const focus = new Vector3(), other = new Vector3(), side = new Vector3(), eye = new Vector3(), ahead = new Vector3();
  /**
   * Start a moment while the bout waits: 'replay' – the best moment again (and after a lost bout its photo); 'podium' –
   * the winner photo with the new belt. The camera's place is kept to come back to.
   */
  function begin(kind) {
    show.eye ??= camera.position.clone();
    const m = { kind, t: 0, k: 0, hit: false, hold: 0, done: new Set(), from: null };
    show.moment = m;
    ring.fx.dizzy(0, null); ring.fx.dizzy(1, null);
    ui.big('');
    ui.judges(null);
    pair().forEach((_, i) => ui.place(i, null, null));
    hum.set(0);
    if (kind === 'replay') {
      // look across the line between the two robots at the moment, from the ring's middle side (high: over the ropes)
      const clip = replay.clip;
      replay.focus(clip.at, 0, focus); replay.focus(clip.at, 1, other);
      side.subVectors(other, focus).setY(0);
      side.set(-side.z, 0, side.x).normalize();
      focus.add(other).multiplyScalar(0.5).setY(TOP + 1);
      if (side.lengthSq() < 0.5) side.set(0, 0, 1);
      if (side.x * focus.x + side.z * focus.z > 0) side.negate();
      orbit.controls.target.copy(focus);
      ui.replay(true, bout.result.winner === 0 ? bout.result.how : 'best');
      play('rewind', 0.8);
    } else {
      // the hop onto the podium starts from where each of his robot's pieces is now
      m.from = nodes()[0].map(n => ({ p: n.position.clone(), q: n.quaternion.clone() }));
      const lying = new Set([...shed[0]].flatMap(key => hanging(pair()[0].built, key).map(b => b.key)));   // (what was knocked off stays where it lies)
      m.stays = pair()[0].built.bodies.map(b => lying.has(b.key));
      side.subVectors(camera.position, focus.set(0, 0, 0)).setY(0);
      const corner = cornerAngle(side.x, side.z);                  // (the photo is taken from the ring's corner nearest the camera)
      side.set(Math.sin(corner), 0, Math.cos(corner));
      focus.set(0, TOP + PODIUM.h + 1.4, 0);
      orbit.controls.target.copy(focus);
      ring.stage.dim(true);
      ring.stage.spot(2);
      play('whoosh', 0.7);
    }
  }

  /** The moment playing ends: the bout goes on (after the photo it stays as it is: his robot on the podium, the banner). */
  function end() {
    const m = show.moment;
    ui.replay(false);
    ui.photo(null);
    show.moment = m.kind === 'podium' ? { kind: 'stay' } : null;   // (after the photo his robot stays on the podium)
    orbit.place(show.eye);
    show.eye = null;
    if (m.kind !== 'podium') return;
    orbit.follow(look.set(0, TOP + 1.5, 0));
    ring.stage.dim(false);
    banner(true);
  }

  /** Everything a moment changed goes back (a new round, leaving the ring): no swig, replay, photo, podium or corner break, the camera back. */
  function quiet() {
    swig.stop();
    closeup.stop();
    show.moment = null;
    state.rest = null;
    ui.rest(false);
    ui.replay(false);
    ui.photo(null);
    ring.stage.podium(0);
    ring.stage.spot(-1);
    if (show.eye) orbit.place(show.eye);
    show.eye = null;
  }

  /**
   * A tap anywhere during a moment: the replay ends; the podium goes straight to the photo, and from the photo on; in the
   * corner break it goes straight to the call of the next round ("Lota 2!": the swig stops), and from there to its countdown.
   */
  function skip() {
    const r = state.rest;
    if (r) {
      if (r.t < REST.end - REST.call) Object.assign(r, { t: REST.end - REST.call, swig: true });
      else r.t = REST.end;
      swig.stop();
      return;
    }
    const m = show.moment;
    if (!m || m.kind === 'stay') return;
    if (m.kind === 'podium' && m.t < PHOTO.flash) m.t = PHOTO.flash;
    else end();
  }

  /** Once in the moment playing, at second `at` of it: true the first time it is asked at or after then. */
  function due(key, at) {
    const m = show.moment;
    if (m.t < at || m.done.has(key)) return false;
    m.done.add(key);
    return true;
  }

  /**
   * One frame of the best moment again: the clip moves on (slowest at the moment), the robots drawn where they were, the
   * camera from the side swinging slowly round; at the moment sparks and a clang – or, after a lost bout, the photo.
   */
  function replaying(dt) {
    const m = show.moment, clip = replay.clip;
    m.t += dt;
    if (m.hold > 0 && (m.hold -= dt) <= 0) return end();
    const near = Math.min(1, Math.abs(m.k - clip.at) / AGAIN.near);
    if (m.hold <= 0) m.k = Math.min(clip.frames - 1, m.k + dt * 60 * (AGAIN.slow + (AGAIN.fast - AGAIN.slow) * near));
    if (!m.hit && m.k >= clip.at) {
      m.hit = true;
      if (bout.result.winner === 1) {                 // (a lost bout: his best push becomes a photo)
        m.hold = AGAIN.hold;
        ui.flash();
        play('shutter');
        ui.photo('');
        hannes.say('info', 'almost', { icon: 'star' });
      } else {
        ring.fx.hit(focus, true);
        feel('clang');
        roar();
      }
    }
    replay.placeAt(m.k, nodes());
    knockedOff();
    const a = cornerAngle(side.x, side.z) + (m.k / clip.frames - 0.5) * AGAIN.swing;
    eye.set(Math.sin(a), 0, Math.cos(a)).multiplyScalar(AGAIN.far).add(focus);
    eye.y = focus.y + AGAIN.high;
    orbit.place(inside(eye, AGAIN.wall));
    orbit.follow(focus);
    if (m.k >= clip.frames - 1 && m.hold <= 0) end();
  }

  const turn2 = new Quaternion(), spin = new Quaternion(), from = new Vector3(), to = new Vector3();
  /**
   * One frame of the winner photo: the podium rises in the spotlight, his robot hops onto it turning to the camera, the
   * belt goes on in sparkles, its pose, the flash and the photo, the confetti again; it stays until a tap or a while.
   */
  function podium(dt) {
    const m = show.moment, f = pair()[0], list = nodes()[0];
    m.t += dt;
    ring.stage.podium(smooth(span(m.t, 0, PHOTO.rise)));
    // the hop: every piece moves with the main body, turned about it towards the camera
    const k = smooth(span(m.t, PHOTO.hop[0], PHOTO.hop[1]));
    if (due('hop', PHOTO.hop[0])) play('whoosh', 0.5);
    from.copy(m.from[0].p);
    ahead.set(0, 0, 1).applyQuaternion(m.from[0].q);
    spin.setFromAxisAngle(UP, (Math.atan2(side.x, side.z) - Math.atan2(ahead.x, ahead.z)) * k);
    to.set(0, TOP + PODIUM.h + (from.y - TOP), 0);
    to.lerp(from, 1 - k);
    to.y += PHOTO.arc * Math.sin(Math.PI * k);
    list.forEach((n, i) => {
      if (m.stays[i]) return;
      n.position.copy(m.from[i].p).sub(from).applyQuaternion(spin).add(to);
      n.quaternion.copy(turn2.copy(spin).multiply(m.from[i].q));
    });
    knockedOff();
    if (due('land', PHOTO.hop[1])) { play('thump'); feel('clang'); }
    if (due('belt', PHOTO.belt)) {
      dress();
      ring.fx.hit(eye.copy(list[0].position).setY(list[0].position.y + 0.6), true);
      play('sparkle');
    }
    if (due('pose', PHOTO.pose)) {
      f.character.act(f.who.entrance, calm());
      f.character.mood(f.face === 'shy' ? 'shy' : 'proud', PHOTO.stay);
    }
    if (due('flash', PHOTO.flash)) {
      ui.flash();
      play('shutter');
      ui.photo(state.belt);
      ring.fx.confetti(focus);
      ui.confetti();
      roar();
      playFanfare('built');
      hannes.say('success', 'beltWon', { icon: 'trophy' });
    }
    eye.copy(side).multiplyScalar(PHOTO.far).add(focus);
    eye.y = focus.y + PHOTO.high;
    orbit.place(inside(eye, AGAIN.wall));
    orbit.follow(focus);
    if (m.t > PHOTO.flash + PHOTO.stay) end();
  }

  /**
   * One frame of the corner break (dt seconds): the ring of light fills up; his robot's swig of oil; after a moment
   * Hannes's shout from the corner (after a round he lost); then "Lota n!" for the last part of it – and the countdown.
   */
  function cornering(dt) {
    const r = state.rest;
    r.t += dt;
    ui.restTime(Math.min(1, r.t / REST.end));
    if (!r.tip && r.t >= REST.tip) {
      r.tip = true;
      if (r.hint) hannes.say('tip', r.hint.key, { icon: r.hint.icon });
    }
    if (!r.swig && r.t >= REST.swig) {
      r.swig = true;
      drink();
    }
    if (!r.call && r.t >= REST.end - REST.call) {
      r.call = true;
      play('chime', 0.7);
    }
    if (r.t >= REST.end) {
      state.rest = null;
      ui.rest(false);
      ui.phase('count');
      loop.reset();
    }
  }

  /**
   * His robot's swig of oil starts, and the camera cuts to its face: in front of it and a little aside, inside the ropes
   * (frame() holds it there and cuts back after).
   */
  function drink() {
    if (!show.back) {
      show.back = camera.position.clone();
      show.backAt.copy(orbit.controls.target);
    }
    const node = mine.built.bodies[0].node;
    topOf(0);                                                            // (box: the robot as drawn now)
    const tall = swig.where(show.at).y - box.min.y;                      // (its upper body: from the can's spout down to its feet)
    const eyes = swig.face(plug);
    show.at.add(eyes).multiplyScalar(0.5).y += SWIG_CAM.up;
    show.front.set(0, 0, 1).applyQuaternion(node.quaternion).setY(0).normalize().applyAxisAngle(UP, SWIG_CAM.turn);
    inside(show.from.copy(show.at).addScaledVector(show.front, Math.max(SWIG_CAM.far, SWIG_CAM.size * tall)).setY(eyes.y + SWIG_CAM.high), AGAIN.wall);
    orbit.controls.target.copy(show.at);
    swig.start(show.from);
    ui.swig(true);
  }

  /** Draw both robots between the last two steps (alpha 0–1). */
  function sync(alpha) {
    for (const bot of bout?.bots ?? []) bot.sync(alpha);
    knockedOff();
  }

  /**
   * What a fight did to robot i shows (an effect began or ended, e: its 'fx' note – src/arena/effects.js): a piece
   * rattling loose (small sparks, a rattle), coming off (a boing, the fans), a plug popped out (its cable hangs out of the
   * port, sparks, a pop), a flat tyre (a hiss, a puff, the wheel squashed). The robot it happened to says "Æ!" (and looks
   * at what it lost, or at its flat tyre) and the other one "Náði!" (it may taunt a moment later: src/arena/brain.js).
   * @param {number} i
   * @param {Record<string, any>} e
   */
  function hurt(i, e) {
    const f = pair()[i], main = f.built.bodies[0].node.position;
    if (e.fx === 'loose' && e.on) {
      play('rattle', 0.7);
      ring.fx.hit({ x: main.x, y: main.y + 1, z: main.z }, false);
      return;
    }
    if (e.fx === 'loose' && e.parts) {
      play('clunk', 0.9);
      const n = e.piece.startsWith('part:') ? Number(e.piece.slice(5)) : 0, part = n && f.built.parts.find(p => p.n === n);
      if (!part) shed[i].add(e.piece);
      const lost = part ? pieceOf(f.built, part) : f.built.bodies.find(b => b.key === e.piece)?.node;
      if (lost) f.gadgets.glance(lost.getWorldPosition(plug));              // (it looks at what it lost)
    } else if (e.fx === 'unplug' && e.on) {
      const k = f.wires.cables.findIndex((c, n) => n < f.wires.plugs && c.wires.includes(e.wire));
      if (k >= 0) {
        f.wires.plug(k, false);
        ring.fx.hit(f.wires.plugPoint(k, plug), false);
      }
      play('pop');
    } else if (e.fx === 'flat' && e.on) {
      const wheel = f.built.bodies.find(b => b.key === e.key)?.node;
      wheel?.scale.setScalar(FLAT);
      if (wheel) {
        ring.fx.steam(wheel.getWorldPosition(plug));
        f.gadgets.glance(plug);                                             // (it looks at its flat tyre)
      }
      play('fizz', 0.8);
    } else return;
    ui.bubble(i, 'ouch');
    ui.bubble(1 - i, 'pop');
    f.character.mood('dizzy', MOOD_S.pop);
    pair()[1 - i].character.mood('happy', MOOD_S.pop);
    ring.fx.cheer(0.7);
  }

  /**
   * The parts knocked off both robots are drawn where they lie. Call it after their robots' nodes are placed (sync, the
   * replay, the hop) and again at the end of the frame, after their characters have moved them (a taunt, a squash).
   */
  function knockedOff() {
    pair().forEach((f, i) => fallen.note(f.built, bout?.bots[i].debris ?? []));
    fallen.place();
  }

  /**
   * Both robots whole again as drawn (a new round, or back in the corner): fallen parts back on, plugs in, tyres full.
   * The fallen parts come back on only for the robots in `renewed` (back in the corner a robot the physics has not
   * renewed still lacks them: they lie where they are till the next round).
   */
  function mend(renewed = pair()) {
    fallen.mend(renewed.map(f => f.built));
    shed.forEach(keys => keys.clear());
    for (const f of pair()) {
      for (let k = 0; k < f.wires.plugs; k++) f.wires.plug(k, true);
      for (const b of f.built.bodies) b.node.scale.setScalar(1);
    }
  }

  /** The big words for this moment: 3, 2, 1, "Af stað!", or the knock-out count. */
  function words() {
    const tick = bout?.tick ?? 0;
    if (state.rest) ui.big(state.rest.call ? T.fight.round[rounds.round] : '', 'round');
    else if (!bout || show.t >= 0) ui.big('');
    else if (tick < BOUT.count) ui.big(String(3 - Math.floor(tick / 60)), 'count');
    else if (!bout.result && tick < BOUT.count + GO_TICKS) ui.big(T.fight.go, 'go');
    else if (bout.count) ui.big(String(bout.count), 'ko');
    else ui.big('');
  }

  const box = new Box3(), top = new Vector3(), dot = new Vector3(), head = new Vector3();
  /** The top of robot i as drawn now (into \`top\`). */
  function topOf(i) {
    box.setFromObject(pair()[i].built.group);
    const p = pair()[i].built.bodies[0].node.position;
    return top.set(p.x, box.max.y, p.z);
  }

  /**
   * The referee's crane: its hook on top of the robot it holds after the bout (the ring draws the cable, and lets the
   * hook rise again) – or, while a robot that went down is counted, hovering over it with its lamps flashing.
   */
  function crane() {
    // (after a knock-out it goes on hovering over the loser until it hooks it)
    const held = state.craned.indexOf(true), counting = bout && (bout.result ? bout.result.how === 'ko' : bout.count);
    const down = counting ? bout.sights.findIndex(s => s.up < DOWN) : -1;
    if (held >= 0) ring.stage.crane(topOf(held));
    else if (down >= 0) ring.stage.referee(topOf(down), bout.count || BOUT.koCount);
    else ring.stage.crane(null);
  }

  /**
   * Each robot's dizzy stars and face: stars circle over a robot that is dazed or lies on its side or back (not while
   * the crane holds it), and its eyes roll.
   */
  function dazed() {
    pair().forEach((f, i) => {
      const fx = bout?.effects.state[i], on = !!fx && (fx.dizzy > 0 || fx.flipped) && !state.craned[i];
      if (on) {
        f.character.mood('dizzy', 0.3);
        head.copy(f.built.bodies[0].node.position);
        head.y += HEAD;
      }
      ring.fx.dizzy(i, on ? head : null);
    });
  }

  /** Each robot's bubble over its head on the screen (out of the way while it is behind the camera). */
  function bubbles() {
    pair().forEach((f, i) => {
      dot.copy(f.built.bodies[0].node.position);
      dot.y += 2.6;
      dot.project(camera);
      if (dot.z > 1) ui.place(i, null, null);
      else ui.place(i, (dot.x + 1) / 2 * innerWidth, (1 - dot.y) / 2 * innerHeight);
    });
  }

  const look = new Vector3(), mid = new Vector3();
  /**
   * Every drawn frame: the show's level, the entrance, or the steps that are due (slowly for a moment when a robot goes
   * over) with the robots drawn between them; his robot's swig of oil; their gadgets and characters, the camera, the crane,
   * the dizzy stars, the bubbles, the words, the motor hum.
   */
  function frame(dt) {
    const n = level();
    ring.stage.level(n);
    ui.level(n);
    const [a, b] = pair();
    if (show.moment) {
      if (show.moment.kind === 'replay') replaying(dt);
      else if (show.moment.kind === 'podium') podium(dt);
    } else if (show.t >= 0 && bout) {
      entrance(dt);
      const theirs = show.t >= ENTRANCE.drops[1] - 0.5 && show.t < ENTRANCE.back;              // (the camera turns to the robot coming in, then back for the swig)
      const c = RING.corners[theirs ? 1 : 0].pos;
      look.lerp(mid.set(c[0] * 0.7, TOP + 1.5, c[2] * 0.7), Math.min(1, dt * 3));
    } else {
      const speed = show.slow > 0 ? SLOW.speed : 1;
      show.slow = Math.max(0, show.slow - dt);
      if (state.rest) cornering(dt); else sync(loop.advance(dt * speed));
      mid.addVectors(a.built.bodies[0].node.position, b.built.bodies[0].node.position).multiplyScalar(0.5);
      // (a robot far off the ring, falling, doesn't drag the camera away)
      if (edgeOf(mid.x, mid.z) > -4) look.set(mid.x * FOLLOW, TOP + 1.5, mid.z * FOLLOW);
    }
    swig.update(dt);
    if (closeup.update(dt, !endangered(bout?.sights ?? [], bout?.result))) aimCloseup();
    if (swig.playing || closeup.playing) {
      orbit.place(show.from);
      if (closeup.playing) orbit.controls.target.copy(show.at);   // (it follows the robot as it swaggers: no lag)
      look.copy(show.at);
    } else if (show.back) {                            // (the swig or the close-up is over: the camera goes back)
      orbit.place(show.back);
      orbit.controls.target.copy(show.backAt);
      look.copy(show.backAt);
      show.back = null;
      ui.swig(false);
      ui.closeup(false);
    }
    for (const f of [a, b]) f.gadgets.update(dt, null);
    if (show.moment?.kind === 'replay') return;       // (the replay draws the robots as they were: no faces, stars or bubbles now)
    for (const f of [a, b]) f.character.update(dt, false, calm(), camera.position);
    knockedOff();                                      // (its characters have moved the robots: the parts that lie on the canvas stay there)
    if (show.moment) return;
    dazed();
    orbit.follow(look);
    crane();
    bubbles();
    words();
    hum.set(bout && show.t < 0 ? bout.bots[0].wheelSpeed() * 0.6 : 0);
  }

  frame(0);

  return /** @satisfies {Sealed} */ ({
    /** The ring is on screen: the screen shows, the robots make their entrance and a fresh bout counts down. */
    enter() {
      ui.show(true);
      state.first = true;
      again(true);
    },
    /** Back to the workshop: the screen, the stage lights, a moment playing and the hum go, and Hannes's message. */
    leave() {
      quiet();
      ui.show(false);
      hum.set(0);
      ring.stage.dim(false);
      ring.stage.spot(-1);
      hannes.hide();
    },
    /** True while nothing moves: the bout is over and the physics has put both robots to sleep (the picture may rest). */
    get still() { return !!bout?.result && show.t < 0 && (show.moment?.kind ?? 'stay') === 'stay' && bout.bots.every(x => x.main.isSleeping()); },
    /** True while a fight runs: Hannes keeps his unasked tips back. */
    get busy() { return !bout?.result; },
    /** The robot this fight was made for (the saved data), so the game can tell when his robot has changed. */
    robotData,
    /** What shows later in the ring and is made ready with it: the gadgets' puffs and every opponent (only one shows). */
    later: () => [mine, ...foes.values()].flatMap(f => [...f.gadgets.group.children, f.built.group]),
    /** End this fight for good: its bout, robots, pictures and screen go (the ring itself stays). */
    dispose() {
      rounds?.dispose();
      worn?.dispose();
      glow.dispose();
      ui.remove();
      for (const f of [mine, ...foes.values()]) {
        f.gadgets.group.removeFromParent();
        f.gadgets.dispose();
        disposeRobot(f.built.group);
      }
      for (const p of pictured) p.picture.then(url => url && URL.revokeObjectURL(url));
    },
    frame,
  });
}
