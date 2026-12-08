// @ts-check
/* ---------------------------------------------------------------
   A visit to the robot theatre (D-053): the show in the built theatre
   (src/scenes/theatre.js). He taps the theatre button in the lab and
   the show begins by itself – no setup, nothing to read:
     dark      the house lights go down, the footlights come up; the
               camera stands far back, the whole gilded frame in view
     opening   the red curtains slide apart (a swish), the camera
               glides in towards the stage
     finding   two follow spots swing in from the wings and land on
               the robots (a clunk as each lamp comes on)
     playing   both robots play their programs (src/logic/show.js
               castOf: his rows, or Hannes's duet – the first show he
               ever sees; its high five clinks with a burst of stars,
               and the camera leans in towards the middle for it and
               back out for the party); the spots follow them, lagging
               a little like a real spot operator
     bowing    each robot tips its nose in a bow, the audience claps,
               a fanfare
     closing   the curtains slide shut, the spots go out
     over      the house lights come back up; a big gold ▶ plays the
               show again (after the first show Hannes says "now you
               make the show", pointing at the back button)
   The back button (by the gear) goes back to the lab at any time.
   The physics of the show is src/sim/show.js; this file draws it,
   plays its sounds and runs its buttons. Time comes in only through
   frame(dt); the show itself counts physics steps.
   --------------------------------------------------------------- */
import { Group, Vector3 } from 'three/webgpu';
import '../parts/index.js';
import { createLoop } from '../core/loop.js';
import { play, hum } from '../core/sound.js';
import { playFanfare } from '../core/music.js';
import { smooth } from '../core/ease.js';
import { buildRobot, disposeRobot } from '../parts/build.js';
import { createWires } from '../gfx/cable.js';
import { createRobotLights } from '../gfx/eyeglow.js';
import { createShowStage } from '../sim/show.js';
import { createBurst } from '../gfx/burst.js';
import { pointAt } from '../ui/hannes.js';
import { createTheatreUI } from '../ui/theatre.js';
import { screenPoint } from '../gfx/screen.js';
import { SAY } from '../logic/program.js';

const SPOT_LAG = 3;                     // how quickly a follow spot catches up with its robot (per second)
const FADE = 1.2;                       // how quickly the house lights and footlights change (per second)
const SWING = 1.1;                      // how far the curtains' lower part lags behind while they move (units)
const WING = 17;                        // where a follow spot starts its swing: this far out at the side (units)
const CLAPS = [0.8, 1, 0.6];             // the applause as the robots bow: one burst of claps a second, this loud
const SAYS = { corner: 'theatreCorner', wall: 'theatreWall', off: 'theatreOff', tipped: 'theatreTipped', stuck: 'theatreStuck' };   // what Hannes says when the guard brings a robot back, by reason
const HEAD = 3.4;                       // a speech bubble's spot over a robot's middle (units over the stage's floor)
const HALF = 10.5;                      // the camera shows at least this far either side of the stage's middle (both robots, some stage)
const CLOSE = { half: 11.5, up: 4.5, rate: 1.4 };   // the lean-in for the high five: the camera shows this far either side of the hands (units), looks at them this high over the stage, and gets there in 1 / rate seconds

/**
 * Start a visit to the built theatre with this cast (castOf, src/logic/show.js). physics = the physics module
 * (src/sim/world.js), camera, orbit = the theatre's camera control, hannes (says why the guard brought a robot back, and
 * hands the stage to him after the first show), first = this is the first show he ever sees (Hannes's duet), calm() = true for calm motion, onBack() = back to
 * the lab. Returns { enter(), leave(), frame(dt), still, busy, later(), dispose() }.
 * @param {{ theatre: any, physics: any, cast: { robot: SavedRobot, blocks: Block[], then: Block[][] }[], camera: any, orbit: Orbit,
 *   hannes: { say(level: string, key: string, options?: any): void }, first: boolean, calm: () => boolean, onBack: () => void }} what
 */
export async function createShowRun({ theatre, physics, cast, camera, orbit, hannes, first, calm, onBack }) {
  const w = await physics.createWorld();
  w.addStatics(theatre.statics);
  const built = cast.map(p => buildRobot(p.robot, RA.report));
  for (const b of built) {
    theatre.scene.add(b.group);
    createWires(b);
  }
  const lights = built.map(b => createRobotLights(b));
  let introduced = false;                            // Hannes has said what the show is (once a visit)
  let handedOver = false;                            // Hannes has said the stage is his now (once, after the first show)
  // the high five's stars: a spray of gold sparks and a flash where the two robots touch (made ready with the visit: `later`)
  const spray = createBurst({
    at: new Vector3(), count: 60, life: 1, stagger: 0.15, speed: 11, spread: 1.3, drag: 1.2, gravity: 10, size: [0.7, 0.12],
    colours: [0xffc247, 0xfff3d6], glow: true,
  });
  const flash = createBurst({ at: new Vector3(), count: 2, life: 0.35, speed: 0, size: [1.5, 5], colours: [0xfff3d6, 0x9ff0ff], glow: true });
  const stars = new Group().add(spray.sprite, flash.sprite);
  theatre.scene.add(stars);
  const stage = createShowStage({
    w, STEP: physics.STEP, grid: theatre.grid, statics: theatre.statics, marks: theatre.marks, report: RA.report,
    players: cast.map((p, i) => ({ built: built[i], blocks: p.blocks, then: p.then })),
    hooks: {
      lights: (i, color) => lights[i].set(color),
      power: (i, gains) => lights[i].power(gains),
      /** A say block: a speech bubble over the robot (frame() moves it with the robot), with a chirp; false for a line it doesn't know. */
      say(i, line) {
        if (!SAY.includes(line)) return false;
        ui.bubbles[i].say(line);
        play('chime', 0.6);
        return true;
      },
      /** The guard brought a robot back to its mark: Hannes says why, so the moment is a lesson, not a failure. */
      guard: (_i, reason) => hannes.say('info', SAYS[reason], { icon: 'robot' }),
      /** The two robots touch (the duet's high five): a clink, stars at the touch, a cheer. */
      touch(point) {
        for (const b of [spray, flash]) { b.sprite.position.set(point.x, point.y, point.z); b.fire(); }
        play('sparkle', 0.7);
        play('applause', 0.5);
      },
    },
  });
  const loop = createLoop({ step, hz: 1 / physics.STEP });
  const ui = createTheatreUI({ onAgain: again, onBack });

  // what the frame shows: the house lights and footlights (eased), each spot's aim, the camera's glide
  const look = { house: 1, foot: 0.4 };
  const aims = theatre.marks.map(m => new Vector3(m.pos[0], 0, m.pos[2]));
  const at = { x: 0, z: 0 }, head = new Vector3(), spot = { x: 0, y: 0 }, eye = new Vector3(), seat = new Vector3(), target = new Vector3();
  let glide = 1;                                     // how far the camera has glided from the wide look to the stage (1 = done, or he took over)
  let lean = 0;                                      // how far the camera has leaned in towards the robots' hands for the high five (0 = the stage's look, 1 = close)
  let mine = false;                                  // he touched the screen: the camera is his, the show no longer moves it

  /** One physics step: what a part of the show starting now sounds like (and the applause through the bow), then the show's step. */
  function step() {
    if (stage.clock.began) cue(stage.clock.part);
    const { part, steps } = stage.clock, second = Math.round(1 / physics.STEP);
    if (part === 'bowing' && steps % second === 0 && steps / second < CLAPS.length) play('applause', CLAPS[steps / second]);
    stage.step();
  }

  /** A part of the show begins: its sounds and music (and the buttons know: the play-again button once it is over). */
  function cue(part) {
    ui.part(part);
    if (part === 'opening') {
      play('whoosh', 0.45);
      if (!introduced) hannes.say('info', 'theatreTip', { icon: 'theatre' });   // Hannes says what is on, as the curtains open (the first show of a visit)
      introduced = true;
    }
    else if (part === 'finding') play('clunk', 0.6);
    else if (part === 'bowing') playFanfare('built');
    else if (part === 'closing') play('whoosh', 0.35);
    else if (part === 'over' && first && !handedOver) {                    // the first show is over: the stage is his now
      handedOver = true;
      hannes.say('info', 'theatreHandOver', { icon: 'blocks', target: pointAt(ui.back) });
    }
  }

  /**
   * ▶ after the show: the same show again, from the start (the robots back on their marks behind the curtains). The
   * buttons are told the new part at once, so the ▶ goes the moment it is tapped (a second tap can't restart it again).
   */
  function again() {
    stage.restart();
    ui.part(stage.clock.part);
    play('blip');
    startGlide();
  }

  /**
   * Where the camera watches the show from (written into out): the theatre's view, backed away along its line far enough
   * that HALF units either side of the stage's middle fit across the screen (a phone held upright needs it).
   */
  function stageEye(out) {
    const { eye: from, target: at } = theatre.view, across = Math.tan((camera.fov * Math.PI) / 360) * camera.aspect;
    return out.subVectors(from, at).setLength(Math.min(orbit.controls.maxDistance, Math.max(from.distanceTo(at), HALF / across))).add(at);
  }

  /** The camera starts far back (the whole frame in view) and glides in as the curtains open – with calm motion it is just there. */
  function startGlide() {
    glide = calm() ? 1 : 0;
    lean = 0;
    mine = false;
    orbit.place(calm() ? stageEye(eye) : theatre.wide.eye);
    orbit.follow(calm() ? theatre.view.target : theatre.wide.target);
  }

  /**
   * The camera leans in towards the middle between the two robots while they give each other their high five (the duet's
   * second act) and back out for the party: a smooth push of about a second. Still with calm motion, or once the camera is his.
   */
  function leanIn(dt) {
    const want = stage.clock.part === 'playing' && stage.act === 1 && !calm() ? 1 : 0;
    const before = lean;
    lean = Math.min(1, Math.max(0, lean + Math.sign(want - lean) * dt * CLOSE.rate));
    if (mine || glide < 1 || lean === before) return;
    head.set(0, theatre.stage.h + CLOSE.up, 0);                        // the middle between the robots, at hand height
    for (const p of stage.players) {
      p.bot.standing(at);
      head.x += at.x / 2;
      head.z += at.z / 2;
    }
    const k = smooth(lean), across = Math.tan((camera.fov * Math.PI) / 360) * camera.aspect;
    stageEye(seat);
    const far = seat.distanceTo(head), near = Math.min(far, Math.max(orbit.controls.minDistance, CLOSE.half / across));   // (it stays on the audience's side of the curtain line: it only moves towards the hands)
    const close = eye.subVectors(seat, head).multiplyScalar(near / far).add(head);
    orbit.place(seat.lerp(close, k));
    orbit.follow(target.lerpVectors(theatre.view.target, head, k));
  }

  /** The curtains, the spots, the house lights and the camera, as the show's part and its progress say. */
  function show(dt) {
    const { part, k } = stage.clock;
    const open = part === 'opening' ? smooth(k) : part === 'closing' ? 1 - smooth(k) : part === 'dark' || part === 'over' ? 0 : 1;
    const swing = part === 'opening' ? Math.sin(Math.PI * k) * SWING : part === 'closing' ? -Math.sin(Math.PI * k) * SWING : 0;
    theatre.curtains(open, calm() ? 0 : swing);
    const ease = 1 - Math.exp(-FADE * dt * 3);
    look.house += ((part === 'over' ? 1 : 0) - look.house) * ease;
    look.foot += ((part === 'over' ? 0.4 : 1) - look.foot) * ease;
    theatre.house(look.house);
    theatre.footlights(look.foot);
    const lit = part === 'finding' ? smooth(Math.min(1, k * 1.6)) : part === 'playing' || part === 'bowing' ? 1 : part === 'closing' ? 1 - smooth(k) : 0;
    const follow = 1 - Math.exp(-SPOT_LAG * dt);
    stage.players.forEach((p, i) => {
      p.bot.standing(at);
      if (part === 'finding') {                     // swing in from the wing onto the robot
        const s = smooth(k), side = Math.sign(theatre.marks[i].pos[0]) * WING;
        aims[i].set(side + (at.x - side) * s, 0, at.z);
      } else aims[i].set(aims[i].x + (at.x - aims[i].x) * follow, 0, aims[i].z + (at.z - aims[i].z) * follow);
      theatre.spot(i, aims[i].x, aims[i].z, lit);
    });
    if (glide < 1) {
      glide = Math.min(1, glide + dt / 4.2);
      const g = smooth(glide);
      orbit.place(eye.lerpVectors(theatre.wide.eye, stageEye(seat), g));
      orbit.follow(target.lerpVectors(theatre.wide.target, theatre.view.target, g));
    }
  }

  /** He touched the screen: the camera is his from now on (the glide stops where it is). */
  const takeOver = () => { glide = 1; mine = true; };

  /** Every drawn frame: the physics steps that are due, the robots drawn between them, the show's lights and curtains. */
  function frame(dt) {
    const alpha = loop.advance(dt);
    for (const p of stage.players) p.bot.sync(alpha);
    spray.update(dt);
    flash.update(dt);
    show(dt);
    leanIn(dt);
    stage.players.forEach((p, i) => {                 // a speech bubble stays while its say block runs, over its robot
      const bubble = ui.bubbles[i];
      if (bubble.speaking && p.runner.block?.b !== 'say') bubble.hide();
      bubble.place(screenPoint(camera, head.copy(p.bot.main.translation()).setY(theatre.stage.h + HEAD), spot));
    });
  }
  frame(0);

  return /** @satisfies {Sealed} */ ({
    /** The theatre is on screen: its buttons show, and the show begins. */
    enter() {
      ui.show(true);
      addEventListener('pointerdown', takeOver);
      stage.restart();
      startGlide();
      hum.set(0);
    },
    /** Back to the lab: the buttons go. */
    leave() {
      removeEventListener('pointerdown', takeOver);
      ui.show(false);
    },
    /** True while nothing moves: the show is over, the robots asleep and the lights settled (the picture may be drawn calmly). */
    get still() { return stage.still && look.house > 0.99; },
    /** True while the show is on (Hannes keeps his unasked tips back). */
    get busy() { return stage.clock.part !== 'over'; },
    /** What shows later in the theatre and is made ready with it: the high five's stars. */
    later: () => [spray.sprite, flash.sprite],
    /** End this visit for good: its robots, their lights and the physics world go (the theatre itself stays, its spots off). */
    dispose() {
      ui.remove();
      theatre.scene.remove(stars);
      for (const b of [spray, flash]) b.sprite.material.dispose();
      for (const l of lights) l.dispose();
      for (const b of built) disposeRobot(b.group);
      w.dispose();
      theatre.spot(0, 0, 0, 0);
      theatre.spot(1, 0, 0, 0);
    },
    frame,
  });
}
