// @ts-check
/* ---------------------------------------------------------------
   A fight in the ring (src/scenes/ring.js): his robot – the one on
   the workshop's pad – against an opponent of the roster
   (src/arena/roster.js: Kubbur first, then the one he picked last),
   in a sumo bout he watches (src/arena/bout.js: the physics, the fight
   brains, the referee). The screen is src/ui/fight.js. It is a comic
   show (FIGHTS.md §10 "Tone"):
     The entrance (when he comes into the ring, and when he picks
     another opponent): the hall's lights go down, a followspot finds
     the blue corner and his robot drops out of the dark into it with
     a thump and sparks, squashes, hops and twirls while its title card
     slides in – its name and ring title (D-148) – to the hero's
     jingle; Hannes calls "Í bláa horninu…". Then the spot slides over
     to the red corner for the opponent and its villain's jingle. The
     lights come up and the countdown starts.
     The bout: 3, 2, 1 with a beep each, the bell and "Af stað!" – they
     drive at each other. Crashes throw big sparks with a clang,
     pushing grinds out small ones; a robot going through the ropes
     makes them flash; a robot hanging over the edge says "Úff!"; a
     robot going over plays in slow motion for a moment; a robot on
     its back is counted 1 … 5. Hannes the announcer calls the big
     moments (src/arena/show.js) and a robot that taunts says
     "Haha!". A flipper snapping whooshes, a horn honks.
     The end: the fans jump and cheer, confetti bursts over the winner
     ("Jei!", its horn honks), and a moment later the loser comes back
     to its corner whole in a column of light (nothing he built is
     ever lost) – or, lying on its back in the ring, the referee's
     crane comes down on its cable and sets it on its wheels – and
     bows ("Takk!"). Then the banner (Sigur! or Næstum!), "Aftur!" for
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
   Time comes in only through frame(dt): the bout counts steps.
   --------------------------------------------------------------- */
import { Vector3, Matrix4, Quaternion, Box3 } from 'three/webgpu';
import '../parts/index.js';
import { createLoop } from '../core/loop.js';
import { play, hum } from '../core/sound.js';
import { feel } from '../core/feel.js';
import { playFanfare } from '../core/music.js';
import { smooth } from '../core/ease.js';
import { buildRobot, disposeRobot } from '../parts/build.js';
import { createWires } from '../gfx/cable.js';
import { createGadgets } from '../gfx/gadgets.js';
import { createBout, BOUT } from '../arena/bout.js';
import { ROSTER, FIRST_FOE } from '../arena/roster.js';
import { TOP, edgeOf, RING } from '../arena/ring.js';
import { ANNOUNCE } from '../arena/show.js';
import { tipFor } from '../arena/tips.js';
import { titleOf } from '../arena/titles.js';
import { createFightUI } from '../ui/fight.js';
import { T } from '../text/is.js';

const SHOW = { confetti: 30, back: 150, banner: 170, why: 300 };   // steps after the bout is decided: confetti, the loser comes back, the banner and "Aftur!", Hannes's why
const GO_TICKS = 60;                                // "Af stað!" stays this many steps
const FOLLOW = 0.45;                                // the camera looks this share of the way from the middle to the robots
// the entrance (seconds): when each robot drops in (his, then the other), how long it falls and from how high, how long
// its squash on landing lasts, when its hop with a twirl starts (after the drop) and how long it takes, how high it hops,
// and when the lights come up again
const ENTRANCE = { drops: [0.6, 3.3], fall: 0.45, high: 10, squash: 0.25, hop: 0.8, twirl: 0.75, jump: 1.3, end: 6.1 };
const SLOW = { speed: 0.3, time: 1.2 };             // a robot going over: the bout plays at this speed for this long (seconds)
// the icon of each of Hannes the announcer's calls (src/arena/show.js)
const CALLS = { fightHello: 'ring', annHello: 'ring', annBang: 'bolt', annFlip: 'star', annUp: 'smile', annClose: 'warning', annCrane: 'ring' };

/**
 * Start a fight in a built ring. physics = the physics module (src/sim/world.js), robotData = his robot (saved data),
 * hannes = the helper, orbit = the ring's camera control, camera = the game's camera (where the bubbles go), pictures =
 * the picture maker (the opponents' pictures), rich() = whether the quality tier has room for the whole show,
 * onBack() = back to the workshop, record = the save's fight count { bouts, won, foe } with persist() to save it.
 * Returns { enter(), leave(), frame(dt), still, busy, robotData, later(), dispose() }.
 * @param {{ ring: any, physics: any, robotData: SavedRobot, hannes: any, orbit: Orbit, camera: any, pictures: any, rich: () => boolean, onBack: () => void, record: { bouts: number, won: number, foe: string }, persist: () => void }} options
 */
export async function createFight({ ring, physics, robotData, hannes, orbit, camera, pictures, rich, onBack, record, persist }) {
  /** A robot built for the ring (its cables on) with its gadgets, in the ring's scene. */
  function fighter(data) {
    const built = buildRobot(data, RA.report), gadgets = createGadgets(built, []);
    createWires(built);
    ring.scene.add(built.group, gadgets.group);
    return { built, gadgets };
  }
  const mine = fighter(robotData);
  // every opponent built once (the ones not in the ring now hidden), so changing opponents never builds while he watches
  const foes = new Map(Object.keys(ROSTER).map(id => [id, fighter(ROSTER[id].robot())]));
  let foe = ROSTER[record.foe] ? record.foe : FIRST_FOE;
  /** The two robots in the ring now: his, and the opponent. */
  const pair = () => [mine, foes.get(foe)];
  const pictured = [...foes.keys()].map(id => ({ id, name: T.fight.foes[id], picture: pictures.robot(ROSTER[id].robot()) }));
  const ui = createFightUI({ onAgain: () => again(false), onBack, onPick: id => pick(id) });
  /** The two robots' names for their title cards (his robot's, or "your robot" when it has none). */
  const names = () => [robotData.name || T.fight.mine, T.fight.foes[foe]];
  /** The two robots' ring titles. */
  const titles = () => [titleOf(robotData), titleOf({}, foe)];

  /** @type {Awaited<ReturnType<typeof createBout>> | null} */
  let bout = null;
  let starting = null;                                // the next bout while it is being made (a tap meanwhile waits for it)
  // the step the bout was decided on (−1: not yet); each robot's last edge distance; the last count beeped; Hannes said his
  // flipper was too weak in this bout; each robot hangs over the edge now; each robot is held by the crane; the first
  // bout since he came in (Hannes says what happens here at its countdown)
  const state = { decided: -1, edges: [0, 0], counted: 0, weak: false, hanging: [false, false], craned: [false, false], first: true };
  // the entrance: seconds into it (−1: none now) and what of it has happened; the slow motion: real seconds left
  const show = { t: -1, done: new Set(), slow: 0 };
  const loop = createLoop({ step, hz: 60 });

  /** Show only the opponent in the ring now. */
  function showFoe() { for (const [id, f] of foes) f.built.group.visible = f.gadgets.group.visible = id === foe; }
  showFoe();
  ui.plates(robotData.name, T.fight.foes[foe], record.won);

  /**
   * A new bout with the next seed: both robots back in their corners. With an entrance (coming in, a new opponent)
   * they drop in one by one first; without (Aftur!) the countdown starts at once.
   */
  function again(entrance) {
    starting ??= (async () => {
      bout?.dispose();
      bout = null;
      const seed = record.bouts++;
      persist();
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
    ui.plates(robotData.name, T.fight.foes[foe], record.won);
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
  const UP = new Vector3(0, 1, 0);
  /**
   * Robot i's entrance, t seconds after it starts to drop: hidden before, then falling out of the dark, a squash on
   * landing, a hop with a twirl, and standing in its corner. Moves its whole drawing (the physics waits in the corner).
   */
  function drop(i, t) {
    const { built, gadgets } = pair()[i], g = built.group, E = ENTRANCE;
    g.visible = gadgets.group.visible = t >= 0;
    let y = 0, spin = 0, squash = 0;
    if (t < E.fall) y = E.high * (1 - (Math.max(0, t) / E.fall) ** 2);
    else if (t < E.fall + E.squash) squash = Math.sin(Math.PI * (t - E.fall) / E.squash);
    else if (t >= E.hop && t < E.hop + E.twirl) {
      const u = (t - E.hop) / E.twirl;
      y = E.jump * Math.sin(Math.PI * u);
      spin = 2 * Math.PI * smooth(u);
    }
    const p = built.bodies[0].node.position;
    pivot.set(p.x, TOP, p.z);
    // its picture moved up by y, turned by spin and squashed – all round the spot on the canvas under it
    m.compose(lift.set(pivot.x, pivot.y + y, pivot.z), turn.setFromAxisAngle(UP, spin), size.set(1 + 0.25 * squash, 1 - 0.3 * squash, 1 + 0.25 * squash))
      .multiply(back.makeTranslation(-pivot.x, -pivot.y, -pivot.z));
    g.matrixAutoUpdate = false;
    g.matrix.copy(m);
    g.matrixWorldNeedsUpdate = true;
  }

  /** Robot i's drawing back where the physics has it (after its entrance). */
  function stand(i) {
    const { built, gadgets } = pair()[i];
    built.group.matrix.identity();
    built.group.matrixAutoUpdate = true;
    built.group.visible = gadgets.group.visible = true;
  }

  /** One frame of the entrance (dt seconds): the lights, the spot, the drops, the title cards, the jingles; then the countdown. */
  function entrance(dt) {
    show.t += dt;
    const E = ENTRANCE, calls = ['annBlue', 'annRed'], tunes = ['entrance', 'rival'];
    if (once('dim', 0)) { ring.stage.dim(true); ring.stage.spot(0); ui.title(-1); }
    for (let i = 0; i < 2; i++) {
      const t0 = E.drops[i];
      if (i && once('spot1', t0 - 0.5)) { ring.stage.spot(1); ui.title(-1); }
      if (once(`fall${i}`, t0)) play('whoosh', 0.7);
      if (once(`land${i}`, t0 + E.fall)) {
        const p = pair()[i].built.bodies[0].node.position;
        ring.fx.hit({ x: p.x, y: TOP + 0.3, z: p.z }, true);
        feel('clang');
        play('thump');
        playFanfare(tunes[i]);
        ring.fx.cheer(i ? 0.5 : 0.9);
        ui.title(i, names()[i], titles()[i]);
        hannes.say('info', calls[i], { icon: 'robot' });
      }
      if (once(`cheer${i}`, t0 + E.hop + 0.2)) play('cheer', i ? 0.5 : 0.8);
      drop(i, show.t - t0);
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

  /** What the bout's step brought to see and hear: Hannes's calls, taunts and cheers, snaps, honks, flips, the crane. */
  function events() {
    for (const e of bout.events) {
      const i = e.robot;
      if (e.kind === 'say') {
        const key = e.key === 'annHello' && state.first ? 'fightHello' : e.key;   // (the first bout: what happens here)
        if (e.key === 'annHello') state.first = false;
        hannes.say('info', key, { icon: CALLS[key] ?? 'ring' });
      } else if (e.kind === 'show') {
        ui.bubble(i, e.what);
        if (e.move === 'honk') honk(i);
      } else if (e.kind === 'horn') honk(i);
      else if (e.kind === 'snap') play('whoosh', 0.6);
      else if (e.kind === 'fx' && e.fx === 'flipped' && e.on) show.slow = SLOW.time;
      else if (e.kind === 'crane') state.craned[i] = e.what === 'hook';
    }
  }

  /** One physics step of the bout, with what it sounds and looks like: the countdown, hits, ropes, the count, the end. */
  function step() {
    if (!bout || show.t >= 0) return;
    const tick = bout.tick;
    if (tick < BOUT.count && tick % 60 === 0) play('beep', 0.8);
    if (tick === BOUT.count) {
      play('bell');
      ui.phase('fight');
      if (!bout.canDrive[0]) hannes.say('warning', 'fightStuck', { icon: 'wheel' });
    }
    for (const hit of bout.step()) {
      ring.fx.hit(hit.at, hit.hard);
      if (hit.hard) feel('clang'); else play('snip', 0.35);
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
    if (bout.count !== state.counted) {
      state.counted = bout.count;
      if (bout.count) play('note', 0.8, 330 + 60 * bout.count);
    }
    const r = bout.result;
    if (!r) return;
    if (state.decided < 0) decided(r);
    const since = bout.tick - state.decided;
    if (since === SHOW.confetti) {
      const p = pair()[r.winner].built.bodies[0].node.position;
      ring.fx.confetti({ x: p.x, y: p.y + 3, z: p.z });
      if (pair()[r.winner].gadgets.horns) honk(r.winner);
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
      const tip = tipFor(bout.log, r, bout.sheets, 0);
      hannes.say('tip', tip.key, { icon: tip.icon });
    }
  }

  /** The bout was just decided: the fans jump, the crowd cheers, the save counts a win; Hannes says so. */
  function decided(r) {
    state.decided = bout.tick;
    ui.phase('over', r.winner);
    ring.fx.cheer(1);
    play('cheer');
    if (r.winner === 0) {
      record.won++;
      persist();
      ui.plates(robotData.name, T.fight.foes[foe], record.won);
      playFanfare('built');
      hannes.say('success', 'fightWin', { icon: 'trophy' });
    } else hannes.say('info', 'fightLose', { icon: 'smile' });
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

  const box = new Box3(), top = new Vector3(), dot = new Vector3();
  /** The referee's crane: its hook on top of the robot it holds (the ring draws the cable, and lets the hook rise again). */
  function crane() {
    const i = state.craned.indexOf(true);
    if (i < 0) { ring.stage.crane(null); return; }
    box.setFromObject(pair()[i].built.group);
    const p = pair()[i].built.bodies[0].node.position;
    ring.stage.crane(top.set(p.x, box.max.y, p.z));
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
   * Every drawn frame: the entrance, or the steps that are due (slowly for a moment when a robot goes over) with the
   * robots drawn between them; their gadgets, the camera, the crane, the bubbles, the words, the motor hum.
   */
  function frame(dt) {
    ring.stage.rich(rich());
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
    for (const f of [a, b]) f.gadgets.update(dt, null);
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
