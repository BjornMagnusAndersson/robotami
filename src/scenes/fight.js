// @ts-check
/* ---------------------------------------------------------------
   A fight in the ring (src/scenes/ring.js): his robot – the one on
   the workshop's pad – against Kubbur (src/arena/roster.js), in a sumo
   bout he watches (src/arena/bout.js: the physics, the fight brains,
   the referee). The screen is src/ui/fight.js.
   What happens:
     the two robots stand in their corners; 3, 2, 1 with a beep each,
     the bell and "Af stað!" – they drive at each other. Crashes throw
     big sparks with a clang, pushing grinds out small ones; a robot
     going through the ropes makes them flash; a robot on its back is
     counted 1 … 5. When the bout is decided the fans jump and cheer,
     confetti bursts over the winner (its horn honks, if it has one),
     and a moment later the loser comes back to its corner whole in a
     column of light (nothing he built is ever lost) – or, lying on
     its back in the ring, the referee's crane sets it on its wheels
     (src/arena/bout.js). Then the banner (Sigur! or Næstum!) and
     "Aftur!" for another bout, and after a loss Hannes's one tip,
     chosen from what decided it (src/arena/tips.js). When his own
     flipper snaps on too little power and tips nothing, Hannes says
     so at once, once a bout (D-119).
   Every bout gets the next seed from the save (fights.bouts), so no
   two are the same, and any one can be played again exactly. Bouts
   won are counted too (the star by his name).
   The camera looks at the ring, drifting towards the two robots.
   Time comes in only through frame(dt): the bout counts steps.
   --------------------------------------------------------------- */
import { Vector3 } from 'three/webgpu';
import '../parts/index.js';
import { createLoop } from '../core/loop.js';
import { play, hum } from '../core/sound.js';
import { feel } from '../core/feel.js';
import { playFanfare } from '../core/music.js';
import { buildRobot, disposeRobot } from '../parts/build.js';
import { createWires } from '../gfx/cable.js';
import { createGadgets } from '../gfx/gadgets.js';
import { createBout, BOUT } from '../arena/bout.js';
import { ROSTER, FIRST_FOE } from '../arena/roster.js';
import { TOP, edgeOf } from '../arena/ring.js';
import { tipFor } from '../arena/tips.js';
import { createFightUI } from '../ui/fight.js';
import { T } from '../text/is.js';

const SHOW = { confetti: 30, back: 150, banner: 170, why: 300 };   // steps after the bout is decided: confetti, the loser comes back, the banner and "Aftur!", Hannes's why
const GO_TICKS = 60;                                // "Af stað!" stays this many steps
const FOLLOW = 0.45;                                // the camera looks this share of the way from the middle to the robots

/**
 * Start a fight in a built ring. physics = the physics module (src/sim/world.js), robotData = his robot (saved data),
 * hannes = the helper, orbit = the ring's camera control, onBack() = back to the workshop, record = the save's fight
 * count { bouts, won } with persist() to save it. Returns { enter(), leave(), frame(dt), still, busy, robotData, later(),
 * dispose() }.
 * @param {{ ring: any, physics: any, robotData: SavedRobot, hannes: any, orbit: Orbit, onBack: () => void, record: { bouts: number, won: number }, persist: () => void }} options
 */
export async function createFight({ ring, physics, robotData, hannes, orbit, onBack, record, persist }) {
  const foe = ROSTER[FIRST_FOE];
  const builts = [buildRobot(robotData, RA.report), buildRobot(foe.robot(), RA.report)];
  const gadgets = builts.map(b => createGadgets(b, []));
  for (const b of builts) { createWires(b); ring.scene.add(b.group); }
  for (const g of gadgets) ring.scene.add(g.group);
  const ui = createFightUI({ onAgain: () => again(), onBack });
  ui.plates(robotData.name, T.fight.foes[FIRST_FOE], record.won);

  /** @type {Awaited<ReturnType<typeof createBout>> | null} */
  let bout = null;
  let starting = null;                                // the next bout while it is being made (a tap meanwhile waits for it)
  // the step the bout was decided on (−1: not yet); each robot's last edge distance; the last count beeped; Hannes said his
  // flipper was too weak in this bout
  const state = { decided: -1, edges: [0, 0], counted: 0, weak: false };
  const loop = createLoop({ step, hz: 60 });

  /** A new bout with the next seed: both robots back in their corners, the countdown from 3. */
  function again() {
    starting ??= (async () => {
      bout?.dispose();
      bout = null;
      const seed = record.bouts++;
      persist();
      bout = await createBout({ physics, builts, styles: ['his', foe.style], seed, report: RA.report });
      loop.reset();
      Object.assign(state, { decided: -1, edges: [0, 0], counted: 0, weak: false });
      ui.result(null);
      ui.again(false);
      ui.phase('count');
      sync(0);
    })().finally(() => { starting = null; });
    return starting;
  }

  /** One physics step of the bout, with what it sounds and looks like: the countdown, hits, ropes, the count, the end. */
  function step() {
    if (!bout) return;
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
    if (!state.weak && bout.events.some(e => e.kind === 'weak' && e.robot === 0)) {   // (once a bout)
      state.weak = true;
      hannes.say('tip', 'tipWeak', { icon: 'bolt' });
    }
    // a robot going out through the ropes: that side's ropes flash
    bout.sights.forEach((s, i) => {
      if (s.edge < 0 && state.edges[i] >= 0) ring.fx.rope(Math.abs(s.x) > Math.abs(s.z) ? (s.x < 0 ? 2 : 3) : (s.z < 0 ? 0 : 1));
      state.edges[i] = s.edge;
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
      const p = builts[r.winner].bodies[0].node.position;
      ring.fx.confetti({ x: p.x, y: p.y + 3, z: p.z });
      if (gadgets[r.winner].horns) { gadgets[r.winner].honk(); play('honk'); }
    }
    if (since === SHOW.back && !bout.craned[1 - r.winner]) {
      const [x, y, z] = bout.back(1 - r.winner);
      ring.fx.beam({ x, y, z });
      play('pop');
    }
    if (since === SHOW.banner) {
      ui.result(r.winner === 0, r.how);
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
      ui.plates(robotData.name, T.fight.foes[FIRST_FOE], record.won);
      playFanfare('built');
      hannes.say('success', 'fightWin', { icon: 'trophy' });
    } else hannes.say('info', 'fightLose', { icon: 'smile' });
  }

  /** Draw both robots between the last two steps (alpha 0–1). */
  function sync(alpha) { for (const bot of bout?.bots ?? []) bot.sync(alpha); }

  /** The big words for this moment: 3, 2, 1, "Af stað!", or the knock-out count. */
  function words() {
    const tick = bout?.tick ?? 0;
    if (!bout) ui.big('');
    else if (tick < BOUT.count) ui.big(String(3 - Math.floor(tick / 60)), 'count');
    else if (!bout.result && tick < BOUT.count + GO_TICKS) ui.big(T.fight.go, 'go');
    else if (bout.count) ui.big(String(bout.count), 'ko');
    else ui.big('');
  }

  const look = new Vector3(), mid = new Vector3();
  /** Every drawn frame: the steps that are due, the robots drawn between them, their gadgets, the camera, the words, the motor hum. */
  function frame(dt) {
    const alpha = loop.advance(dt);
    sync(alpha);
    for (const g of gadgets) g.update(dt, null);
    const [a, b] = builts.map(x => x.bodies[0].node.position);
    mid.addVectors(a, b).multiplyScalar(0.5);
    // (a robot far off the ring, falling, doesn't drag the camera away)
    if (edgeOf(mid.x, mid.z) > -4) look.set(mid.x * FOLLOW, TOP + 1.5, mid.z * FOLLOW);
    orbit.follow(look);
    words();
    hum.set(bout ? bout.bots[0].wheelSpeed() * 0.6 : 0);
  }

  frame(0);

  return /** @satisfies {Sealed} */ ({
    /** The ring is on screen: the screen shows, a fresh bout counts down (the first one too), Hannes says what happens here. */
    enter() {
      ui.show(true);
      again();
      hannes.say('info', 'fightHello', { icon: 'ring' });
    },
    /** Back to the workshop: the screen and the hum go, and Hannes's message. */
    leave() {
      ui.show(false);
      hum.set(0);
      hannes.hide();
    },
    /** True while nothing moves: the bout is over and the physics has put both robots to sleep (the picture may rest). */
    get still() { return !!bout?.result && bout.bots.every(x => x.main.isSleeping()); },
    /** True while a bout runs: Hannes keeps his unasked tips back. */
    get busy() { return !bout?.result; },
    /** The robot this fight was made for (the saved data), so the game can tell when his robot has changed. */
    robotData,
    /** What shows later in the ring and is made ready with it (the gadgets' puffs). */
    later: () => gadgets.flatMap(g => g.group.children),
    /** End this fight for good: its bout, robots and screen go (the ring itself stays). */
    dispose() {
      bout?.dispose();
      ui.remove();
      for (const g of gadgets) g.dispose();
      for (const b of builts) disposeRobot(b.group);
    },
    frame,
  });
}
