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
     on its wheels – and bows in its own way ("Takk!"). Then the banner (Sigur! or Næstum!), "Aftur!" for
     another bout with the opponents' pictures beside it, and after a
     loss Hannes's one tip, chosen from what decided it
     (src/arena/tips.js). When his own flipper snaps on too little
     power and tips nothing, Hannes says so at once, once a bout
     (D-119).
   Every bout gets the next seed from the save (fights.bouts), so no
   two are the same, and any one can be played again exactly; the show
   is only a picture and never changes the bout (slow motion only
   draws the same steps more slowly). Bouts won are counted too (the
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
import { buildRobot, disposeRobot } from '../parts/build.js';
import { createWires } from '../gfx/cable.js';
import { createGadgets } from '../gfx/gadgets.js';
import { createCharacter } from '../gfx/character.js';
import { PERSONALITIES, characterOf } from '../parts/personality.js';
import { createBout, BOUT } from '../arena/bout.js';
import { ROSTER, FIRST_FOE } from '../arena/roster.js';
import { TOP, edgeOf, RING } from '../arena/ring.js';
import { ANNOUNCE } from '../arena/show.js';
import { tipFor } from '../arena/tips.js';
import { ADDS, answerFor, withAdds, boutOver, wantsHint } from '../arena/answers.js';
import { titleOf, ringName, flavourOf } from '../arena/titles.js';
import { createFightUI } from '../ui/fight.js';
import { T } from '../text/is.js';

const SHOW = { confetti: 30, back: 150, banner: 170, why: 300 };   // steps after the bout is decided: confetti, the loser comes back, the banner and "Aftur!", Hannes's why
const GO_TICKS = 60;                                // "Af stað!" stays this many steps
const FOLLOW = 0.45;                                // the camera looks this share of the way from the middle to the robots
// the entrance (seconds): when each robot drops in (his, then the other), how long it falls and from how high, how long
// its squash on landing lasts (then it strikes its pose), and when the lights come up again; its fog rolls out this long
// before it drops; its jingle's spark fountains
// shoot up on every `beats` beats of it, this many times
const ENTRANCE = { drops: [0.6, 3.3], fog: 0.5, fall: 0.45, high: 10, squash: 0.25, end: 6.1, beats: 2, fountains: 3 };
const TUNES = ['entrance', 'rival'];                // each corner's jingle (src/core/songs.js): his robot's, the other's
// how long a face shows a moment (seconds): determined at the bell, happy after a shove or a taunt, happy through the
// victory dance, proud or shy through the bow, pleased with its entrance
const MOOD_S = { bell: 2.5, shove: 1.5, taunt: 2, dance: 4, bow: 2.5, entrance: 2 };
const HEAD = 2.2;                                   // dizzy stars circle this high over a robot's main body
const SLOW = { speed: 0.3, time: 1.2 };             // a robot going over: the bout plays at this speed for this long (seconds)
// the icon of each of Hannes the announcer's calls (src/arena/show.js)
const CALLS = { fightHello: 'ring', annHello: 'ring', annBang: 'bolt', annFlip: 'star', annUp: 'smile', annClose: 'warning', annCrane: 'ring' };
const DOWN = 0.3;                                   // a robot this little upright is down (the referee counts it: src/arena/bout.js)

/**
 * Start a fight in a built ring. physics = the physics module (src/sim/world.js), robotData = his robot (saved data),
 * hannes = the helper, orbit = the ring's camera control, camera = the game's camera (where the bubbles go), pictures =
 * the picture maker (the opponents' pictures), level() = how much of the show the quality tier has room for (0 low,
 * 1 middle, 2 high), calm() = motion is calm (reduced motion: no drawn moves), onBack() = back to the workshop, record =
 * the save's fight count { bouts, won, foe, adapt } with persist() to save it.
 * Returns { enter(), leave(), frame(dt), still, busy, robotData, later(), dispose() }.
 * @param {{ ring: any, physics: any, robotData: SavedRobot, hannes: any, orbit: Orbit, camera: any, pictures: any, level: () => number, calm: () => boolean, onBack: () => void, record: { bouts: number, won: number, foe: string, adapt: Adapt }, persist: () => void }} options
 */
export async function createFight({ ring, physics, robotData, hannes, orbit, camera, pictures, level, calm, onBack, record, persist }) {
  /** A robot built for the ring (its cables on) with its gadgets and its character (its face, its moves), in the ring's scene. */
  function fighter(data) {
    const built = buildRobot(data, RA.report), gadgets = createGadgets(built, []), key = characterOf(built.robot);
    createWires(built);
    ring.scene.add(built.group, gadgets.group);
    return { built, gadgets, character: createCharacter(built, key, { free: true }), who: PERSONALITIES[key], face: key };
  }
  const mine = fighter(robotData);
  // every opponent built once (the ones not in the ring now hidden), so changing opponents never builds while he watches;
  // each is its plain self until it has seen him win (src/arena/answers.js), and `key` says what it has brought on (its ADDS)
  const foes = new Map(Object.keys(ROSTER).map(id => [id, { ...fighter(ROSTER[id].robot()), key: '' }]));
  let foe = ROSTER[record.foe] ? record.foe : FIRST_FOE;
  /** The two robots in the ring now: his, and the opponent. */
  const pair = () => [mine, foes.get(foe)];
  const pictured = [...foes.keys()].map(id => ({ id, name: T.fight.foes[id], picture: pictures.robot(ROSTER[id].robot()) }));
  const ui = createFightUI({ onAgain: () => again(false), onBack, onPick: id => pick(id) });
  /** Robot i's name plate: its name in the ring and its face. */
  const plate = i => ({ name: ringName(pair()[i].built.robot, i ? foe : null), face: pair()[i].face });
  /** Robot i's title card: its face, its name with its personality's flavour, and its ring title. */
  const card = i => ({ ...plate(i), name: `${plate(i).name} ${flavourOf(pair()[i].built.robot)}`, title: titleOf(pair()[i].built.robot, i ? foe : null) });
  /** The name plates as they are now. */
  const plates = () => ui.plates(plate(0), plate(1), record.won);

  /** @type {Awaited<ReturnType<typeof createBout>> | null} */
  let bout = null;
  let starting = null;                                // the next bout while it is being made (a tap meanwhile waits for it)
  // the step the bout was decided on (−1: not yet); each robot's last edge distance; the last count beeped; Hannes said his
  // flipper was too weak in this bout; each robot hangs over the edge now; each robot is held by the crane; the first
  // bout since he came in (Hannes says what happens here at its countdown)
  const state = { decided: -1, edges: [0, 0], counted: 0, weak: false, hanging: [false, false], craned: [false, false], first: true, brought: /** @type {string[]} */ ([]) };
  // the entrance: seconds into it (−1: none now) and what of it has happened; the slow motion: real seconds left
  const show = { t: -1, done: new Set(), slow: 0 };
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
   * A new bout with the next seed: both robots back in their corners. With an entrance (coming in, a new opponent)
   * they drop in one by one first; without (Aftur!) the countdown starts at once – unless the opponent has come back with
   * something new on it, which gets its entrance too.
   */
  function again(entrance) {
    starting ??= (async () => {
      bout?.dispose();
      bout = null;
      const seed = record.bouts++;
      persist();
      const brought = bring();
      entrance ||= brought.changed;
      state.brought = brought.adds;
      const [a, b] = pair();
      bout = await createBout({ physics, builts: [a.built, b.built], styles: ['his', ROSTER[foe].style], seed, report: RA.report });
      loop.reset();
      Object.assign(state, { decided: -1, edges: [0, 0], counted: 0, weak: false, hanging: [false, false], craned: [false, false] });
      ring.stage.crane(null);
      ui.result(null);
      ui.again(false);
      show.slow = 0;
      show.t = entrance ? 0 : -1;
      show.done.clear();
      ui.phase(entrance ? 'entrance' : 'count');
      sync(0);
      if (entrance) for (const f of pair()) f.built.group.visible = f.gadgets.group.visible = false;
    })().finally(() => { starting = null; });
    return starting;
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
   * the jingles and their spark fountains on the beat, the fans' signs; then the countdown.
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
        const key = e.key === 'annHello' && state.first ? 'fightHello' : e.key;   // (the first bout: what happens here)
        if (e.key === 'annHello') state.first = false;
        hannes.say('info', key, { icon: CALLS[key] ?? 'ring' });
      } else if (e.kind === 'show') {
        ui.bubble(i, e.what);
        if (e.what === 'taunt') { f.character.act(f.who.taunt, calm()); f.character.mood('happy', MOOD_S.taunt); }
        else if (e.what === 'cheer') f.character.mood('happy', MOOD_S.dance);
        else { f.character.bow(calm()); f.character.mood(f.face === 'shy' ? 'shy' : 'proud', MOOD_S.bow); }
        if (e.move === 'honk') honk(i);
      } else if (e.kind === 'beep') {
        play('note', 0.8, NOTES[e.note]);
        if (f.gadgets.horns) { f.gadgets.honk(); play('honk', 0.5, NOTES[e.note] / 2); }   // (its horns honk the tune an octave lower)
      } else if (e.kind === 'horn') honk(i);
      else if (e.kind === 'snap') play('whoosh', 0.6);
      else if (e.kind === 'fx' && e.fx === 'flipped' && e.on) { show.slow = SLOW.time; roar(); }
      else if (e.kind === 'crane') state.craned[i] = e.what === 'hook';
    }
  }

  /**
   * One physics step of the bout, with what it sounds and looks like: the countdown, the bell, hits (the one nearer the
   * middle is pleased with its shove), ropes, the count, the end.
   */
  function step() {
    if (!bout || show.t >= 0) return;
    const tick = bout.tick;
    if (tick < BOUT.count && tick % 60 === 0) play('beep', 0.8);
    if (tick === BOUT.count) {
      bell();
      ui.phase('fight');
      for (const f of pair()) f.character.mood('determined', MOOD_S.bell);
      if (!bout.canDrive[0]) hannes.say('warning', 'fightStuck', { icon: 'wheel' });
    }
    for (const hit of bout.step()) {
      ring.fx.hit(hit.at, hit.hard);
      if (hit.hard) {
        feel('clang');
        ring.fx.cheer(0.6);
        const [a, b] = bout.sights;
        pair()[a.edge >= b.edge ? 0 : 1].character.mood('happy', MOOD_S.shove);
      } else play('snip', 0.35);
    }
    events();
    if (!state.weak && bout.events.some(e => e.kind === 'weak' && e.robot === 0)) {   // (once a bout)
      state.weak = true;
      hannes.say('tip', 'tipWeak', { icon: 'bolt' });
    }
    // a robot going out through the ropes: that side's ropes flash; one hanging over the edge says "Úff!"
    bout.sights.forEach((s, i) => {
      if (s.edge < 0 && state.edges[i] >= 0) ring.fx.rope(Math.abs(s.x) > Math.abs(s.z) ? (s.x < 0 ? 2 : 3) : (s.z < 0 ? 0 : 1));
      state.edges[i] = s.edge;
      if (!bout.result && !state.hanging[i] && s.edge < ANNOUNCE.over && s.edge > -1) {
        state.hanging[i] = true;
        ui.bubble(i, 'close');
        play('droop', 0.7);
      } else if (state.hanging[i] && s.edge > ANNOUNCE.back) state.hanging[i] = false;
    });
    if (bout.count !== state.counted) {                 // the referee's count: a note and Hannes says the number
      state.counted = bout.count;
      if (bout.count) {
        play('note', 0.8, 330 + 60 * bout.count);
        hannes.say('info', `annCount${bout.count}`, { icon: 'ring' });
      }
    }
    const r = bout.result;
    if (!r) return;
    if (state.decided < 0) decided(r);
    const since = bout.tick - state.decided;
    if (since === SHOW.confetti) {
      const p = pair()[r.winner].built.bodies[0].node.position;
      ring.fx.confetti({ x: p.x, y: p.y + 3, z: p.z });
    }
    if (since === SHOW.back && !bout.craned[1 - r.winner]) {
      const [x, y, z] = bout.back(1 - r.winner);
      ring.fx.beam({ x, y, z });
      play('pop');
    }
    if (since === SHOW.banner) {
      ui.result(r.winner === 0, r.how);
      ui.foes(pictured, foe);
      ui.again(true);
    }
    if (since === SHOW.why && r.winner === 1) {
      // three lost bouts in a row against a robot that came with something: a picture of a part that does well against it
      const tip = wantsHint(record.adapt, foe, robotData) ? { key: 'tipTry', icon: answerFor(record.adapt, foe).hint } : tipFor(bout.log, r, bout.sheets, 0);
      hannes.say('tip', tip.key, { icon: tip.icon });
    }
  }

  /**
   * The bout was just decided: the bell, the fans jump, roar and raise their signs, the save counts a win and what the
   * other robot saw him win with (or his lost bouts in a row); Hannes says so.
   */
  function decided(r) {
    state.decided = bout.tick;
    ui.phase('over', r.winner);
    bell();
    roar();
    boutOver(record.adapt, foe, robotData, r.winner === 0, state.brought.length > 0);
    if (r.winner === 0) {
      record.won++;
      plates();
      playFanfare('built');
      hannes.say('success', 'fightWin', { icon: 'trophy' });
    } else hannes.say('info', 'fightLose', { icon: 'smile' });
    persist();
  }

  /** Draw both robots between the last two steps (alpha 0–1). */
  function sync(alpha) { for (const bot of bout?.bots ?? []) bot.sync(alpha); }

  /** The big words for this moment: 3, 2, 1, "Af stað!", or the knock-out count. */
  function words() {
    const tick = bout?.tick ?? 0;
    if (!bout || show.t >= 0) ui.big('');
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
   * over) with the robots drawn between them; their gadgets and characters, the camera, the crane, the dizzy stars, the
   * bubbles, the words, the motor hum.
   */
  function frame(dt) {
    const n = level();
    ring.stage.level(n);
    ui.level(n);
    const [a, b] = pair();
    if (show.t >= 0 && bout) {
      entrance(dt);
      const c = RING.corners[show.t >= 0 && show.t < ENTRANCE.drops[1] - 0.5 ? 0 : 1].pos;   // (the camera turns to the robot coming in)
      look.lerp(mid.set(c[0] * 0.7, TOP + 1.5, c[2] * 0.7), Math.min(1, dt * 3));
    } else {
      const speed = show.slow > 0 ? SLOW.speed : 1;
      show.slow = Math.max(0, show.slow - dt);
      sync(loop.advance(dt * speed));
      mid.addVectors(a.built.bodies[0].node.position, b.built.bodies[0].node.position).multiplyScalar(0.5);
      // (a robot far off the ring, falling, doesn't drag the camera away)
      if (edgeOf(mid.x, mid.z) > -4) look.set(mid.x * FOLLOW, TOP + 1.5, mid.z * FOLLOW);
    }
    dazed();
    for (const f of [a, b]) {
      f.gadgets.update(dt, null);
      f.character.update(dt, false, calm(), camera.position);
    }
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
    /** Back to the workshop: the screen, the stage lights and the hum go, and Hannes's message. */
    leave() {
      ui.show(false);
      hum.set(0);
      ring.stage.dim(false);
      ring.stage.spot(-1);
      hannes.hide();
    },
    /** True while nothing moves: the bout is over and the physics has put both robots to sleep (the picture may rest). */
    get still() { return !!bout?.result && show.t < 0 && bout.bots.every(x => x.main.isSleeping()); },
    /** True while a bout runs: Hannes keeps his unasked tips back. */
    get busy() { return !bout?.result; },
    /** The robot this fight was made for (the saved data), so the game can tell when his robot has changed. */
    robotData,
    /** What shows later in the ring and is made ready with it: the gadgets' puffs and every opponent (only one shows). */
    later: () => [mine, ...foes.values()].flatMap(f => [...f.gadgets.group.children, f.built.group]),
    /** End this fight for good: its bout, robots, pictures and screen go (the ring itself stays). */
    dispose() {
      bout?.dispose();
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
