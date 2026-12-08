// @ts-check
/* ---------------------------------------------------------------
   The test drive: his robot in the test hall (src/scenes/hall.js),
   with physics, the drive buttons (src/ui/drive.js) and its power
   wires (src/gfx/cable.js).

   Physics runs in fixed steps of 1/60 s (src/core/loop.js). Every step
   reads the buttons, drives the wheels and moves the arm and claw,
   asks the power model what every part gets (src/sim/power.js), steps
   the world, and notes the poses; every frame draws in between the last
   two steps and the camera follows the robot.
   With more than one servo, the picker beside the arm buttons chooses
   which one they move (D-062): it glows in its own colour on the
   robot. The choice is remembered for each robot while the game is
   open (not saved).
   Gift parts: while the boost button is held the robot's boosters
   push it (src/sim/boost.js) with puffs of air, a bubble blower with
   power blows bubbles (src/gfx/gadgets.js), and a light bar is dark
   without power (src/gfx/eyeglow.js).
   Look parts: the horn button honks the robot's horns (and they honk
   a program's notes too), its antennas wobble and its eye screens look
   about (all src/gfx/gadgets.js); lamps and eye screens are dark
   without power.
   The dance button plays a ready-made program (src/logic/dances.js)
   through the block runner (src/logic/run.js), which takes the place
   of the buttons until the dance is over or he stops it; then the
   robot tidies up (arm up, claw closed) and the buttons work again.
   His own programs run here too (src/ui/programs.js): the program
   button opens his cards (a lesson's: its own program), ▶ runs the
   chosen one from where the robot stands – through the same runner,
   so it does the same as in the lab (2-unit squares in both); as much
   of it as the brain remembers (fit: a longer one – Hannes says the
   brain's number). A strip shows the running block, ■ stops it, and
   a press on any hold button stops it at once and drives instead. A
   say block's speech bubble floats over the robot. What a program
   does counts for the wishes like his own driving (src/sim/feats.js
   sees the robot, not the buttons), and one run to its end is noted.
   The dance has its own song (src/core/music.js): the music is told
   every frame how far the dance has come, and the robot's beeps are
   played by the band's lead. The music follows the dance; the dance
   never waits for the music.
   What he feels: the motor hums with the wheels' speed, the servo
   whirrs while it moves, a hard hit on a wall or a crate thumps.
   Hannes explains: no power (a wire unplugged), the robot on its
   side, and the robot put back when the physics went wild (RA-F02).
   Leaning far over (src/sim/lean.js): on its wheels but past 25° for
   half a second, Hannes says "Hann hallar!" and a moment later why
   – it was driven fast (slow down, or build it lower), or a load sits
   far out on an arm (try a shorter arm).
   Too heavy (B-042): when the servo he lifts with can't – it falls
   far behind, or the robot tips over instead (src/sim/limbs.js
   strain) – the arm shakes and rattles, Hannes says it is too heavy,
   and a moment later why (a long arm, or a heavy thing far out). When
   a Servó itself was too weak (it fell behind while the robot stood
   upright – a stronger servo is no help to a robot tipping over), a
   moment after that the Kraftservó (D-078): maybe it comes in a crate
   (while its gift is still ahead), or "try it" once it is his.
   Power (src/sim/power.js), each with a line from Hannes and, a
   moment later, its why – the same line at most once in half a minute:
   - sag (the parts ask a source for more than it can give): everything
     on it slows, the robot's lights go dim, a winding-down sound;
   - the fuse (far too much): sparks and smoke at the source, it rests
     for a few seconds (its cables go dark, its meter counts down) and
     comes back by itself;
   - too weak a source: the part is slow and its arm shakes;
   - too strong a source: turbo while the part glows warmer and warmer,
     then it runs hot – a small fizz and puff – and stops for a short
     cool-down, its glow fading;
   - an empty source is tired: its parts crawl, the robot's lights go
     dim and its meter looks sleepy, until it has stood still a moment.
   The meters top left show each source (src/ui/drive.js). "Start
   again" fills every source and wakes every fuse.
   The toys (src/sim/toys.js): pins, dominoes, crates and the ball are
   loose bodies drawn where physics puts them – and the heavy bowling
   ball at the lane's mouth, once he has won it (teach() says which
   prizes he has – one won today drops in with sparkles; a lesson sets
   out its own); a goal plays a light
   burst and Hannes cheers; the Geysir throws the robot up in a column
   of steam. "Raða aftur" puts every toy back.
   Big air (a jump off a ramp, not the Geysir's throw): a short slow
   motion ("Vá!"). The picture runs slower – the physics still takes
   the same steps, only fewer per second – so it changes nothing.
   Gravity switch: Earth, Moon or Mars pull the robot and the toys;
   the hall always opens on Earth (it is not saved).
   Speed switch: the snail (Hægt) drives the arrows at half speed, the
   hare (Hratt) at full; it stays as he set it while the game is open
   and starts on the hare (not saved, like the planets) – a lesson's
   visit starts on the hare too. A stopwatch try laid for the snail
   (3 seconds: src/learn/stage.js pacedCourse) holds the switch on it
   for that visit – the snail shows even while the lesson's gate puts
   the switch to sleep – and lets go when he leaves. Programs and
   the dance keep their own speeds.
   Picking things up (src/sim/grab.js): a ring of light on the ground
   under the claw shows where it will close, the nearest toy in its
   reach glows (src/gfx/aim.js), and while one glows – or a lowered
   claw comes up to one – the drive buttons creep, so he can line up
   (not just because the arm is down: GRAB.creep). Fingers closed on a toy
   in the claw's mouth catch it, draw it to the middle and hold it
   (with a clunk and a flash of the ring) until they open again; its
   weight still pulls on the arm.
   Throwing (src/sim/throw.js, a robot with a Kastari): the robot
   starts with a ball in every cup; the throw button flings it (a
   whoosh), and an empty cup takes a ball lying still near it – the
   rack's, or one on the floor – with a pop as it hops in. A thrown
   ball that comes down in a floor ring, or any ball that drops into a
   bin, lights it with sparkles and a chime (D-131: no numbers or
   score); Hannes cheers now and then (once in half a minute for
   each). A throw with an empty cup: Hannes points at the ball rack.
   Ghost runs (src/sim/ghost.js, a lesson with `ghost`: Sanngjörn prófun): the robot's poses are kept for every run from the
   step it was told to go, and the run before is drawn beside the next as a faint see-through copy (src/gfx/ghost.js) –
   only a picture, the physics never sees it. A run counts once the robot has been seen lying still; they stay from
   visit to visit of the lesson (a new robot: a new test drive), and go with the lesson.
   A row of glowing dots shows where the last ball flew, the throw
   before faintly beside it (src/scenes/range.js trail): they stay from
   visit to visit of one lesson, so a lesson can compare two throws.
   What the hall sees for sure that he did (src/sim/feats.js: the
   squares driven, the robot up on the hill, pins down, a goal …) is
   handed to watch(feats) after every step: Hannes's wish of the day
   looks there (src/ui/wish.js).
   "Start again" makes a brand-new physics world (src/sim/hallworld.js
   buildHall, the same that opens the hall): the robot on its start,
   every toy in its place, the balls in their cups – so the same
   program plays out the same every time (B-070). The gravity and the
   pens' up or down stay as he chose; the drawn robot is not rebuilt.
   A lesson (src/learn/, teach()): its toys are set out where it needs
   them (and set out again by "start again" – which also takes the
   lesson back to the visit's first step – and "Raða aftur"); a lesson
   may start the robot somewhere else than the pad (the head of the
   bowling lane: there "start again" takes it too), and after
   every physics step it gets a look at the hall (src/learn/look.js) –
   its check sees the job done from real game state.
   Hannes points at what a lesson sends him to – the floor ring, the taped
   line, the pins, a crate (src/scenes/spots.js, onScreen) – as a place on
   the screen over the thing, where it is now (he may have moved it).
   The measuring tools (src/scenes/measure.js – the tape, the flag, the
   stopwatch on its own course): a lesson sets its tools out (and puts
   the camera high over the way ahead); once he has finished their
   lessons he puts them out or away with their kit buttons. While one
   is out it gets the same look every step; the stopwatch's stand is
   solid only while it stands there, and while the stopwatch is out
   the robot starts at the course's start (start again too). The
   stopwatch's lesson has its line laid where his robot needs 1, 2 or
   3 seconds (src/learn/stage.js pacedCourse: a trial run behind the
   wipe as he comes in); the tape's lesson has Hannes's flag dropped
   onto the floor the lesson's squares ahead of the robot as he comes
   in (src/learn/stage.js flagSpot), and the lesson told where.
   The tilt table (Hallaborð, src/sim/tilt.js) is a measuring tool too:
   while it is out it is in the physics world, the robot starts on it
   (start again lays it flat and puts the robot back on it), the tilt
   button turns it while held, and the camera looks along its hinge.
   On it the lean watch and the tip watch rest: tipping over is what
   the table is for (its meter tells).
   The drop tower (Fallturn, src/sim/drop.js) and the scale (Vogin,
   src/sim/scale.js) are measuring tools of the same kind: in the
   world while they are out, the robot starting in front of the tower
   (the camera looking up at it until he drives off) or on the scale;
   the drop button lifts the balls and lets go. With the jump tape out
   the robot starts at the jump ramp's run-up. One tool with its own
   start is out at a time. The braking lesson's let-go line (only in
   its lesson) has the lesson's own start: the braking straight.
   The shade (Skugginn, only in the solar cell's lesson, src/sim/shade.js)
   lies over the braking straight: no light falls on a robot under it
   – a solar cell's parts crawl there – and its posts are in the
   physics world while it is out. Only the plug rings the lesson gate
   lets him touch show (src/learn/allow.js wires: a lesson pulls one
   plug at a time).
   The hill's marks (Hæðarmerki, src/sim/roll.js – a lesson's tool, then a kit button): three glowing tiles up the ramp hill's
   back slope. A tap on one (perch) sets the robot on it – tipped along the slope, every piece held still – and the let-go
   button shows; a press lets it go (an arrow does too: it drives off instead, and that roll isn't measured). Its wheel
   motors let go as well, so any robot rolls, down onto the sand, which slows it steadily until it stops; the tape lies
   from the slope's foot to its front and the last three stops stay as coloured bars. The camera looks at the slope and
   the sand, not at the robot.
   Drawing (src/sim/pen.js, a robot with a Pennaarmur): its pen goes
   down as it arrives, and wherever the robot drives the nib draws a
   glowing line on the floor (src/gfx/ink.js hall.ink) – the lines stay,
   from visit to visit, until "start again" clears them. The pen button
   lifts the pen (and puts it down again); a program's pen block does
   the same. A pen that draws nothing while the robot drives: Hannes
   says why – no power, or it doesn't reach the floor (and a moment
   later: lower, or turn it).
   The play diary (src/core/diary.js) is told of the squares driven, of
   an arm button held on with the arm as far as it goes, of every grab,
   drop and missed grab, of experiments (the Moon or Mars, the Geysir,
   the boosters) and, when he leaves, how long he drove or moved the
   robot and lifted with power (the learning report checks a fix by
   it); it hears the rest from what Hannes says. Nothing here reads the
   diary.
   The garden (Garðsláttur, src/sim/garden.js – it belongs to the hall,
   so it stays as he left it): every step each mower's blade that spins
   cuts the grass under it, and a flower it goes over looks shocked
   ("Æ!"), droops and grows back after a while; Hannes says why (slower,
   go round). Every star earned makes the flowers sing and is kept in
   the save (the most he has earned). The garden button opens its card;
   "Byrja" puts the robot in front of the garden with the grass grown
   back and the camera behind it – a robot without a mower gets one
   lent (the game builds a new test drive with it: onLend).
   Brautasmiðja (src/ui/arrange.js, D-155): his own hall – the props he
   moved, turned or took away (src/sim/arrange.js) – is what every new
   world of free play is made from (start again too); a lesson's visit is
   always made from the hall as built, and with the jump tape out the jump
   ramp is at home. While he arranges, the physics rests.
   Time comes in only through frame(dt); the steps count ticks, so the
   simulation itself never reads the clock.
   --------------------------------------------------------------- */
import { Vector3, Object3D, Matrix4 } from 'three/webgpu';
import '../parts/index.js';
import { createLoop } from '../core/loop.js';
import { play, hum, NOTES } from '../core/sound.js';
import { danceMusic } from '../core/music.js';
import { feel } from '../core/feel.js';
import { buildRobot, disposeRobot } from '../parts/build.js';
import { clearSpot } from '../sim/robot.js';
import { buildHall } from '../sim/hallworld.js';
import { addTable, tableSpot } from '../sim/tilt.js';
import { addDropTower } from '../sim/drop.js';
import { addScale, scaleSpot } from '../sim/scale.js';
import { markAt } from '../sim/roll.js';
import { hanging, strain, tooWeak, armButton, STRAIN } from '../sim/limbs.js';
import { lean, leanWhy, LEAN } from '../sim/lean.js';
import { jetsOf } from '../sim/boost.js';
import { createPoses } from '../sim/poses.js';
import { createGeysir } from '../sim/toys.js';
import { GRAB } from '../sim/grab.js';
import { inkOf } from '../gfx/paint.js';
import { screenPoint } from '../gfx/screen.js';
import { mowersOf, bladeOf, GARDEN } from '../sim/garden.js';
import { createPower, heatOf, needsBattery, POWER } from '../sim/power.js';
import { createRunner } from '../logic/run.js';
import { memoryOf, fit, sizeOf, SAY } from '../logic/program.js';
import { createProgramUI } from '../ui/programs.js';
import { createBubble } from '../ui/blocks.js';
import { fill } from '../core/report.js';
import { T } from '../text/is.js';
import { DANCES } from '../logic/dances.js';
import { createWires } from '../gfx/cable.js';
import { createRobotLights, DIM } from '../gfx/eyeglow.js';
import { createServoGlow } from '../gfx/servoglow.js';
import { createGadgets } from '../gfx/gadgets.js';
import { createCharacter } from '../gfx/character.js';
import { characterOf } from '../parts/personality.js';
import { createAim } from '../gfx/aim.js';
import { createDriveUI, paceOf } from '../ui/drive.js';
import { cssNumber } from '../ui/layout.js';
import { createMeasureUI } from '../ui/measure.js';
import { createMeasure } from './measure.js';
import { createSeesawRun } from './seesawrun.js';
import { halfLength } from '../sim/seesaw.js';
import { createGardenCard } from '../ui/garden.js';
import { createRng } from '../core/rng.js';
import { pointAt } from '../ui/hannes.js';
import { diary } from '../core/diary.js';
import { createLook, standingHeight } from '../learn/look.js';
import { stageToys, pacedCourse, flagSpot, EXAMPLES } from '../learn/stage.js';
import { LESSON_RING, nearestOnTape, middleOf, nearestCrate } from './spots.js';
import { addRival, rivalSpot } from '../sim/rival.js';
import { allow } from '../learn/allow.js';
import { lightAt } from '../sim/shade.js';
import { AIR, createAir } from '../sim/bigair.js';
import { worldProps, sameHall } from '../sim/arrange.js';
import { createArranging } from '../ui/arrange.js';
import { createGhosts } from '../sim/ghost.js';
import { createGhostDraw } from '../gfx/ghost.js';
import { advance } from '../gfx/holo.js';

const NOWHERE = new Matrix4().makeScale(0, 0, 0);    // how a prize that is away is drawn: at no size
const HAND_SPIN = 0.5;                               // the buttons turn at half speed: he can aim, and it doesn't skid on (owner)
const GRAB_DIARY = { grab: 'grab', drop: 'drop', miss: 'grabMiss' };   // the play diary's kind for each thing the claw does
const WHIRR_TICKS = 22;                              // the servo sound again after this many steps while it moves
const BUMP = { drop: 5, ticks: 24 };                 // a felt bump: losing 5 units/s of speed in one step; at most every 0.4 s
const HELD_TICKS = 120;                              // an arm button held this long (2 s) with the arm as far as it goes: a note in the play diary
const TIPPED_TICKS = 90;                             // lying on its side this long (1.5 s): Hannes says how to get up
const NO_POWER = { wheel: 'noPowerWheels', arm: 'noPowerArm', claw: 'noPowerClaw', boost: 'noPowerBoost', throw: 'noPowerThrow' };   // what Hannes says, per kind of joint
const DANCE = DANCES[0];                             // the dance the button plays
const TIDY = [{ b: 'arm', to: 'up' }, { b: 'claw', open: false }];   // after a dance: the robot as it was
const HEAD = 2.4;                                    // a speech bubble's spot over the robot's main body (units)
const SLOW = { pace: 0.25, calm: 0.5, seconds: 1.2, ease: 10 };   // slow motion: speed (calm = with reduced motion), at most this long (real s)
// a consequence Hannes explains (too heavy, the power lines): the why comes this many steps after it (2 s), and he
// says the same one again only after this many (30 s)
const WHY = { after: 120, again: 1800 };
// too heavy: while it strains the arm rattles every `rattle` steps and shakes this far (units) this many times a second
const HEAVY = { rattle: 60, shake: 0.04, hz: 14 };
const SAG_TICKS = 30;                                // a part works badly on its power for this many steps (½ s): Hannes says so
// what Hannes says when the power model reports something (src/sim/power.js events): the line, its level and icon
const POWER_SAYS = {
  trip: { key: 'powerFuse', why: 'powerFuseWhy', level: 'overload', icon: 'bolt' },
  overheat: { key: 'powerHot', why: 'powerHotWhy', level: 'warning', icon: 'steam' },
  empty: { key: 'powerEmpty', why: 'powerEmptyWhy', level: 'warning', icon: 'sleep' },
  sag: { key: 'powerSag', why: 'powerSagWhy', level: 'warning', icon: 'battery' },
  weak: { key: 'powerWeak', why: 'powerWeakWhy', level: 'warning', icon: 'bolt' },
};
// the garden: Hannes's line for each star; a mower over the bed that cuts nothing this many steps (2 s) gets a why;
// grass clippings and the cutting sound go on this many steps after the last tuft was cut; the camera behind the robot,
// high enough to look over it into the bed
const STAR_SAYS = ['mowStar1', 'mowStar2', 'mowStar3'];
const IDLE_MOWER = 120;
const CLIPPING = { ticks: 4, snip: 7 };
const BEHIND = { back: 12, up: 15 };
// with a measuring tool setting the way (a measuring lesson, the stopwatch's course, the braking straight): the camera
// high behind the point it looks at and off to its right (the crate tower stands on the course's left; the camera must
// stay inside the hall – the course starts near its wall); that point is `ahead` units further on than the robot until
// the robot has gone that far, and `left` of the way – so the way runs from the robot, whole at the bottom of the
// picture, up to its right past Hannes's message (top left): the floor ahead, the flag, the line, the stopwatch and the
// braking tape in the picture with the robot, clear of the buttons. A phone looks from more behind, the course up the
// middle of its narrow upright picture (the stopwatch clear of the buttons on its right). Tried at three iPad sizes
// and on phones held both ways.
const MEASURING = { back: 22, up: 24, right: 10, ahead: 9, left: 4, phone: { back: 30, up: 24, right: 2, ahead: 9, left: -1 } };
// the same for the jump tape (chapter 7): the ramp stands by the hall's right wall, so the camera looks from the left of
// the run-up (right < 0) – the ramp from its side, the robot flying off it and landing
const JUMPING = { back: 17, up: 28, right: -18, ahead: 11, left: 0, phone: { back: 27, up: 25, right: -9, ahead: 8 } };
// …and for a throwing lesson (chapter 6): from behind and off to the robot's right, looking half a throw ahead – the
// ball's whole arc and its trail of dots, up to where it comes down, in the picture from the side. On a phone Hannes's
// message box covers the top of the picture, so the camera backs away and rises (`phone`) to bring the top of the arc under it
const THROWING = { back: 26, up: 22, right: 12, ahead: 8, left: 0, phone: { back: 31, up: 26, right: 14, ahead: 10 } };
// …and at the bowling lane (Keiluhöllin): from straight behind the robot, high up, looking at the lane's middle – the robot
// at the bottom of the picture and the pins up the middle of it, wherever the camera was before
const LANE_VIEW = { back: 22, up: 27, right: 0, ahead: 10, left: 0, phone: { back: 30, up: 30, right: 0, ahead: 10 } };
// The props' views: where the camera stands from the point it looks at (x, y, z along the hall's own directions; a
// phone's own numbers in `phone`) – see lookFrom.
// With the tilt table out: the camera in front of it (+Z), looking along the hinge (clear of the crate tower) at a
// point `look` over the robot (it follows the robot as it tips) – the whole table up to its top tilt rising on the left,
// the robot tipping off it to the right, the gauge in front; a phone backs further away (tried at three iPad sizes and
// on phones held both ways)
const TABLE_VIEW = { x: 1, y: 7, z: 22, look: 4, phone: { x: 2, y: 11, z: 28 } };
// with the drop tower out: the camera out on the hall floor in front of it (+X) and towards the pad (+Z), as low as the
// camera may look from, at a point `look` up the tower and `aside` along it towards the camera – so the tower stands
// right of the middle, its top clear of Hannes's message (the tower only just fits an iPad's picture at the furthest
// the camera may back away: the balls' whole fall and landing in sight). A phone, backing further, has it in the middle
const TOWER_VIEW = { x: 35, y: 10, z: 10, look: 12.5, aside: 5, phone: { x: 42, y: 12, z: 14, aside: 0 } };
// with the scale out: the camera behind the robot on it (+Z) and to its right (+X) – the dial at its front right in
// view; a phone looks from more behind, at a point `aside` to the robot's right (< 0: towards the dial), so the dial
// stands clear of the narrow picture's edge and its buttons
const SCALE_VIEW = { x: 7, y: 9, z: 13, aside: 0, phone: { x: 1, y: 11, z: 19, aside: -2 } };
// with the lesson seesaw out: the camera in front of the beam (+Z) and above it – the beam's whole length and `room` more in the
// picture's width (or as much as the camera may back away), looking from `lift` radians over the floor at a point `look` over the beam's
// pivot (the crates' stacks fit above it, the stops and the supports below)
// (a phone held upright puts the beam lower in the picture: clear of the round buttons in its top right corner)
const SEESAW_VIEW = { room: 8, near: 16, lift: 0.85, look: 0.8, phone: { look: 5 } };
// with the hill's marks out: the camera looks at a point over the back slope's foot (up at the robot's usual height: the
// camera never looks from under it) from the right of the hill (+X, as far out as the hall lets it), a little along the hall
// (z) and high up – the three marks up the slope at the left of the picture, the sand run-out at its right, a roll going
// from left to right (tried at 1180 × 820 and on a phone)
const HILL_VIEW = { look: new Vector3(13, 3, -16.5), off: new Vector3(13, 26, 3) };

/**
 * A camera view's numbers for this screen: on a phone (src/ui/phone.css sets --phone) its own `phone` numbers over the
 * iPad's, else the iPad's.
 * @template {object} V
 * @param {V & { phone?: Partial<V> }} view
 * @returns {V}
 */
const phoneView = view => (cssNumber('--phone') > 0 && view.phone ? { ...view, ...view.phone } : view);
const PLANET_SAYS = { earth: 'gravityEarth', moon: 'gravityMoon', mars: 'gravityMars' };   // Hannes's fact per world
// a servo too weak for its load → the stronger one, and Hannes's third step: while its gift is ahead, once it is his
const STRONGER = { 'servo-disk': { part: 'servo-strong', soon: 'strongServoSoon', now: 'strongServoTry' } };
const kept = { tape: false, clock: false, table: false, drop: false, scale: false, jump: false, hill: false };   // the measuring tools he put out in free play (kit buttons), while the game is open
let slow = false;                                    // the speed switch is on the snail (while the game is open)
const arrived = new Set();                           // the prizes he won today that have dropped into the hall (while the game is open)
const ghosts = createGhosts();                       // the runs of the lesson watching (a ghost lesson: the run before is drawn faintly beside the next), while the game is open
let trailOf = '';                                    // the lesson the throwing trail in the hall was drawn in ('': free play), while the game is open
// a prize he has just won drops into the hall: this many steps (1 s) after the hall shows, from this high (units) onto
// its spot – a thump, sparkles and a chime as it lands (within `land` units of its spot); with calm motion it is just there
const DROP = { wait: 60, height: 10, land: 0.15 };
const KIT = /** @type {const} */ (['tape', 'clock', 'table', 'drop', 'scale', 'jump', 'hill']);
const picked = new Map();                            // the servo the arm buttons move, per robot id, while the game is open

/**
 * Start the test drive in a built hall. physics = the physics module (src/sim/world.js), robotData = a saved robot,
 * hannes = the helper, camera = the camera, orbit = the hall's camera control, onBack() = back to the workshop,
 * calm() = true when motion should be calm (reduced motion: a gentler slow motion), locked(id) = true while part id is
 * still kept back from him (keptBack in src/rewards/gifts.js), garden = { best: the most stars he has earned in
 * the garden (0–3), earned(stars): he has earned that many in a round now (kept if more) }, onLend() = his robot has
 * no mower and he started the garden: the game lends it one (a new test drive, then toGarden(true)), watch(feats) =
 * called after every physics step with what the hall saw him do (src/sim/feats.js), onTipped() = the robot has lain
 * on its side for a moment (the build screen may say why later: createTipWatch in src/workshop/goal.js), measuring() =
 * true when a measuring tool may come out in the hall now (a lesson's, or one he has: their looks are made ready with
 * the hall only then – on the old iPad every new look costs seconds), programs() = his programs to run in the hall (each
 * a list of blocks: src/ui/programs.js), arranged = his own hall (Brautasmiðja, src/ui/arrange.js): { props – as saved
 * (null: the hall as built), keep(props) – save a change, courses / course / choose(i) – his three saved courses, tier() – the quality tier's name }.
 * Returns { enter(), leave(), frame(dt), toGarden(lent), still, busy, robotData, dispose() }.
 */
export async function createTestDrive({ hall, physics, robotData, hannes, camera, orbit, onBack, calm, locked, garden, onLend, watch, onTipped, measuring, programs, arranged }) {
  const { STEP, PLANETS } = physics;
  await physics.startPhysics();
  const built = buildRobot(robotData, RA.report);
  hall.scene.add(built.group);
  // the start pad, or the nearest clear spot for a robot too big for it (B-018); "start again" puts it there too
  const spawn = { pos: clearSpot(built, { ...hall.spawn, pos: [hall.spawn.pos[0], 0.05, hall.spawn.pos[2]] }, hall.statics), yaw: hall.spawn.yaw };
  // the physics side – the world, his robot in it, the toys, the claws, the pens, what the hall sees him do – is made by
  // buildHall, now and again on every "start again" (remake): a brand-new world each time, so the same program plays out
  // the same every time (B-070). The drawn robot (built) and everything drawn stays; only these are new.
  const jets = jetsOf(built);                          // its air jets' nozzles: the picture of the air and every new world read this list
  /**
   * A new physics world for this robot at `at` (see buildHall: the gravity, the prizes in the hall, the lesson's toys, the
   * pens' state, the bins a lesson has him fill, his hall's props), the jump ramp and the floor drawn where the props have them.
   */
  function hallOf(at, planet, prizes, staged, drawing, share, props) {
    builtWith = props;
    hall.propLooks.show(props);
    return buildHall({ physics, hall, built, at, jets, report: RA.report, planet, prizes, staged, drawing, share, props });
  }
  let builtWith = null;                                // the props the world was made with (null: the hall as built)
  let { w, bot, hill, limbs, boosters, toys, playground, grab, throwers, range, throws, pens, feats } = hallOf(spawn, 'earth', [], [], true, [], arranged.props);
  const main = built.bodies[0].node;
  const ghostDraw = createGhostDraw(hall.scene, RA.report, built);   // the ghost of the run before, in a lesson that keeps them: beside his robot
  const snapshot = () => bot.snapshot();                       // the robot's poses now (for the run a ghost keeps)
  const gadgets = createGadgets(built, jets);
  hall.scene.add(gadgets.group);
  const lights = createRobotLights(built);
  const character = createCharacter(built, characterOf(built.robot), { free: true });   // its face, and its idle moves while parked
  let servos = limbs.joints.arm;                       // (the arm's joints: new ones with every new world)
  const picker = servos.length > 1;                    // more than one servo: he picks the one to move
  const glow = createServoGlow(built, picker ? servos : []);
  // the servo picked last time with this robot (if it still has it), else the first one that lifts something
  const before = servos.findIndex(j => j.key === picked.get(robotData.id));
  let servo = before >= 0 ? before : Math.max(0, servos.findIndex(j => j.lifts));

  // the toys: each is drawn where its physics body is (sleeping toys don't move, so they are noted and drawn only once)
  const geysir = createGeysir(hall.geysir);
  // (room for every toy picture: a world made from his hall has the toys he added after the hall's own)
  const toyPoses = createPoses(hall.toyLooks.size), resting = Array.from({ length: hall.toyLooks.size }, () => false), placer = new Object3D();
  let jumps = 0;                                        // toys put somewhere at once so far (they jump: nothing to draw in between)
  /** Note the toys' poses after a step (only the awake ones in the hall move). */
  function noteToys() {
    toyPoses.next();
    toys.list.forEach(({ body, away }, i) => { if (!away && !body.isSleeping()) toyPoses.note(i, body); });
    const now = toys.jumps + range.homed + throwers.filled;  // (tidied, a ball home in the rack or put in a cup)
    if (jumps !== now) { jumps = now; toyPoses.settle(); resting.fill(false); }
  }
  /** Every toy is drawn where it is now, with nothing to glide from (the toys were just made, or put back). */
  function settleToys() {
    hall.toyLooks.hideFrom(toys.list.length);            // (the toys he may add that this world doesn't have)
    toys.list.forEach(({ body }, i) => toyPoses.note(i, body));
    toyPoses.settle();
    resting.fill(false);
    jumps = toys.jumps + range.homed + throwers.filled;
  }
  settleToys();

  // picking things up: the tools' ring and the toy's glow
  const aim = createAim(grab.tools.length);
  hall.scene.add(aim.group);
  const palms = grab.tools.map(t => built.bodies.find(b => b.key === t.palm).node);   // the drawn body each tool's fingers hang on
  // drawing: each pen arm draws its own line in its paint's colour (a new one: not on from before)
  const inks = pens.pens.map(p => inkOf(p.ink));
  hall.ink.lift();
  let trailed = -1;                                    // the ball the trail follows (the last one thrown) while it flies, else −1
  const rackAt = new Vector3(hall.throwing.rack.home[0], hall.throwing.rack.home[1], hall.throwing.rack.z[0]);   // where Hannes points for a ball
  const gripAt = new Vector3(), shellPose = new Object3D();
  // the power model: what every part gets from its sources, step by step; the robot's motors read its gains
  const power = createPower(built.robot);
  // Hannes's car in the next lane, in a race lesson (src/sim/rival.js): drawn from the one robot built for it, put into every new world
  /** @type {ReturnType<typeof addRival> | null} */
  let rival = null;
  /** @type {Built | null} */
  let rivalBuilt = null;
  let rivalKey = '';                                   // the ready robot it is ('example:racerBig'), '' without one
  // a lesson watching (teach): it sees the hall through the look after every step; its toys are set out (staged)
  /** What a lesson sees of the hall (src/learn/look.js), read from the robot and toys in the world now. */
  const lookAtHall = () => createLook({ bot, built, limbs, grab, toys: toys.list, gain: n => power.gains.get(n) ?? 0, table: () => table,
    planet: () => state.planet, weight: () => (scale ? scale.read() : 0), dropped: () => landed, slow: snail, power, light: () => state.light, hill, throws, arm: () => ui.input.arm, rival: () => rival?.at ?? null, seesaw: () => balance.sim });   // (the props, the state and the buttons are made below; read only in steps)
  let look = lookAtHall();
  /** @type {{ id: string, ghost: boolean, ghostFirst: boolean, toys: LessonToy[], program: Block[] | null, letGo: { axis: 'fx' | 'fz', at: number } | null, hand: LessonWatch['hand'], see: (look: HallLook) => void, again: () => void, programOver: () => void } | null} */
  let lesson = null;
  let handled = -1;                                     // the opening of the lesson's step whose hand work (set up fresh, let the robot drive) was done last
  /** @type {{ i: number, pos: number[], yaw: number }[]} */
  let staged = [];
  /** @type {LessonToy[]} */
  let setOut = [];                                     // the lesson's toys that are staged (a step may bring others)
  /** @type {string[]} */
  let prizes = [];                                     // the kinds of prize toy he has won that are in the hall (a lesson: none)
  /** @type {number[]} */
  let sharing = [];                                    // the bins the lesson watching has him fill (their balls stay in them), else none
  /** @type {string[]} */
  let coming = [];                                     // prizes he won today still to drop in on this visit
  let dropWait = 0, falling = null;                    // steps until the next drops in; the one falling now ({ body, y: where it rests })

  const wires = createWires(built);
  const userOf = new Map(power.users.map(u => [u.n, u])), sourceOf = new Map(power.sources.map(s => [s.n, s]));
  const partOf = new Map(built.parts.map(p => [p.n, p]));
  /** Tell the robot's motors and its wired lights how well each part works on its power now. */
  function regain() { bot.power(power.gains); lights.power(power.gains); }
  regain();
  /** True when part n works now (it gets power, however little). */
  const on = n => power.gains.get(n) > 0;
  const plugs = wires.cables.slice(0, wires.plugs);    // one per plug: a side of wheels is one, with the saved wires it stands for
  /** Tell the power model which wires are plugged in now (every saved wire of each plug that is in). */
  function repower() { power.plug(plugs.flatMap((plug, i) => (wires.plugged(i) ? plug.wires.map(k => built.robot.wires[k]) : []))); }
  /** Every plugged-in cable glows while its source gives power, and goes dark while its fuse rests (a side's Y-cable with it). */
  function relight() { plugs.forEach((plug, i) => wires.live(i, sourceOf.get(plug.from)?.live ?? true)); }

  // the garden: its grass and flowers (the hall's), this robot's mowers, the card, the clippings' own random numbers
  const { lawn, lawnLooks } = hall;
  const mowers = mowersOf(built), blades = mowers.map(() => ({ x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0, r: 0 })), cutting = [];
  const card = createGardenCard({ onGo: () => (mowers.length ? toGarden(false) : onLend()) });
  const clipRng = createRng('clippings'), chute = new Vector3(), push = new Vector3(), flowerAt = new Vector3();
  /** Where this robot stands clear at a start of the hall ({ pos, yaw }: the garden's, the stopwatch's course's, the lane's). */
  const clearAt = at => ({ pos: clearSpot(built, { ...at, pos: [at.pos[0], 0.05, at.pos[2]], area: hall.spawn.area }, hall.statics), yaw: at.yaw });
  const startSpot = clearAt(hall.garden.start);
  // the stopwatch's course start (LAYOUT.finish in src/scenes/hall.js): while the stopwatch is out the robot starts there
  const courseStart = clearAt(hall.finish.start);
  const tableStart = tableSpot(built, hall.table);     // on the tilt table, by its lip (while it is out the robot starts there)
  const towerStart = clearAt(hall.drop.start);         // in front of the drop tower, facing it
  const scaleStart = scaleSpot(built, hall.scale);     // on the scale, in its middle
  const jumpStart = clearAt(hall.kicker.start);        // at the jump ramp's run-up
  let lessonStart = null;                              // a lesson's own start (the bowling lane), while it watches
  let hillView = false;                                // the hill's marks are out: the camera looks at the slope's foot, not at the robot
  let seesawView = false;                              // the lesson seesaw is out: the camera looks at the beam's middle, not at the robot
  let seesawLook = 0;                                  // …this far over its pivot (units)

  const ui = createDriveUI({ onReset: () => reset(), onBack, onPlug: togglePlug, onDance: () => dance(!state.dancing), onTidy: tidyToys, onGravity: planet, onServo: pick,
    onGarden: () => card.open(garden.best, lawn.share > 0), onPace: setPace, onPen: () => penDown(!pens.drawing), onArrange: arrange });
  const arranging = createArranging({
    hall, camera, orbit, element: orbit.controls.domElement, layer: ui.root, away: i => toys.list[i].away, store: arranged, hannes, onDone: () => reset(),
  });
  ui.pace(slow);
  ui.plugs(plugs.map(plug => plug.members));
  ui.servos(picker ? servos.length : 0);
  ui.cells(power.sources.map(s => s.level));
  ui.limbs(limbs.joints.arm.length, limbs.joints.claw.length);
  ui.boosters(boosters.jets.length);
  ui.horns(gadgets.horns);
  ui.pens(pens.pens.length);
  ui.pen(pens.drawing);
  ui.throwers(throwers.arms.length);
  ui.garden(lawn.stars);
  pick(servo, false);
  const memory = memoryOf(robotData);                  // how many blocks its brain runs
  const shelf = createProgramUI(ui.root, ui.root.querySelector('#dance'), { onRun: runProgram, onStop: () => runner.stop() });
  const bubble = createBubble(ui.root);                // a say block's speech bubble over the robot
  /** A world point's screen spot through this hall's camera (what the seesaw and the measuring tools are handed). @param {Vector3} p @param {{ x: number, y: number }} out */
  const worldToScreen = (p, out) => screenPoint(camera, p, out);
  const balance = createSeesawRun({ hall, root: ui.root, toScreen: worldToScreen });   // the lesson seesaw (Vegasaltið): its beam, picture and buttons, while its lesson has it out

  // the measuring tools (src/scenes/measure.js): set out by a lesson, or – once he has them – by their kit buttons
  const tools = createMeasure({
    hall, built, camera, toScreen: worldToScreen, calm,
    ui: createMeasureUI(ui.root, { onTool: key => toggleTool(/** @type {ToolKey} */ (key)), onMark: perch }),
    tower: () => tower,
    onHeld: () => hannes.say('success', 'held', { icon: 'star' }),   // (in a lesson its own lines lead: src/ui/hannes.js)
  });
  let kit = /** @type {Tools} */ ({});                 // the tools he has for free play
  let course = hall.finish;                            // the stopwatch's course and line this visit (a lesson may lay its own: pacedCourse)
  let snailTry = false;                                // this visit's try is driven on the snail (its paced line was laid for it): the switch holds it
  let stand = null;                                    // the stopwatch's stand in the physics world while it is out (at `standsAt`)
  let sail = null;                                     // the shade's posts in the physics world while it is out
  let sheet = null;                                    // the ice over the braking straight in the physics world while it is out (the grip lesson)
  let standsAt = null;
  /** @type {ReturnType<typeof addTable> | null} */
  let table = null;                                    // the tilt table in the physics world while it is out
  /** @type {ReturnType<typeof addDropTower> | null} */
  let tower = null;                                    // the drop tower in the physics world while it is out
  /** @type {{ heavy: number, light: number } | null} */
  let landed = null;                                   // its balls landed on this physics step: the steps each fell
  /** @type {ReturnType<typeof addScale> | null} */
  let scale = null;                                    // the scale in the physics world while it is out

  /**
   * The stopwatch's stand is solid while the stopwatch is out, at this visit's line (its fixed shape added to the world,
   * moved or taken away); the tilt table, the drop tower and the scale are in the world while they are out (the table's
   * and the tower's buttons show), and so are the shade's posts and the grip lesson's ice.
   */
  function standing() {
    const want = tools.isOut('clock') ? course : null;
    if (stand && standsAt !== want) { w.remove(stand); stand = null; }
    if (want && !stand) stand = w.addStatics(want.statics);
    standsAt = want;
    const tilting = tools.isOut('table');
    if (tilting && !table) table = addTable(w, hall.table);
    if (!tilting && table) { table.remove(); table = null; }
    ui.tilting(tilting);
    const dropping = tools.isOut('drop');
    if (dropping && !tower) tower = addDropTower(w, hall.drop);
    if (!dropping && tower) { tower.remove(); tower = null; }
    ui.dropping(dropping);
    const shading = tools.isOut('shade');
    if (shading && !sail) sail = w.addStatics(hall.shade.statics);
    if (!shading && sail) { w.remove(sail); sail = null; }
    const icing = tools.isOut('grip');
    if (icing && !sheet) sheet = w.addStatics(hall.gripLane.statics);
    if (!icing && sheet) { w.remove(sheet); sheet = null; }
    const weighing = tools.isOut('scale');
    if (weighing && !scale) scale = addScale(w, hall.scale);
    if (!weighing && scale) { scale.remove(); scale = null; }
    balance.sync(w);
  }

  /**
   * Hannes's car for this visit (the lesson's `rival`, 'example:<key>' – or '' for none): its robot drawn once, then put in
   * the world on its lane (putRival).
   * @param {string} key
   */
  function setRival(key) {
    if (key !== rivalKey) {
      if (rivalBuilt) { hall.scene.remove(rivalBuilt.group); disposeRobot(rivalBuilt.group); }
      rivalBuilt = key ? buildRobot(EXAMPLES[key.slice(8)](), RA.report) : null;
      if (rivalBuilt) hall.scene.add(rivalBuilt.group);
      rivalKey = key;
    }
    putRival();
  }

  /** Hannes's car on its lane, one to the left of the stopwatch course's start, in the world now (none without one). */
  function putRival() {
    if (!rivalBuilt) { rival = null; return; }
    const at = rivalSpot(courseStart), pos = clearSpot(rivalBuilt, { ...at, pos: [at.pos[0], 0.05, at.pos[2]], area: hall.spawn.area }, hall.statics);
    rival = addRival(w, rivalBuilt, { pos, yaw: at.yaw }, course.z);
  }

  const middle = { x: 0, y: 0, z: 0 }, onTape = { x: 0, z: 0 };
  /**
   * The world spot (written into `pointing`) of a thing a lesson sends him to: 'ring' – the floor ring in the taped loop,
   * 'tape' – the taped line, where it is nearest the robot, 'pins' – the middle of the pins, 'crate' – the crate to drive
   * to (a lesson's own if it set some out; the toys stand where he left them: src/scenes/spots.js). Null for another name.
   * @param {string} name
   */
  function floorSpot(name) {
    const me = bot.main.translation();
    if (name === 'ring') return pointing.set(hall.throwing.rings[LESSON_RING].at[0], 0.1, hall.throwing.rings[LESSON_RING].at[1]);
    if (name === 'tape') { nearestOnTape(hall.tape, me.x, me.z, onTape); return pointing.set(onTape.x, 0.1, onTape.z); }
    /** Where the loose toys of `kind` are now (of the lesson's own, when it set toys out and `own`). @param {string} kind @param {boolean} own */
    const placesOf = (kind, own) => toys.list.filter(({ toy, away }, i) => !away && toy.kind === kind && (!own || !staged.length || staged.some(s => s.i === i))).map(({ body }) => body.translation());
    const at = name === 'pins' ? middleOf(placesOf('pin', false), middle) : name === 'crate' ? nearestCrate(placesOf('crate', true), me.x, me.z) : null;
    return at && pointing.set(at.x, at.y, at.z);
  }

  /**
   * Where Hannes points in the hall: the screen spot of `name` ('ring', 'tape', 'pins', 'crate': floorSpot; 'finish',
   * 'flag' …: src/scenes/measure.js spot), written into `out`, or null while it isn't there (asked every frame).
   * @param {string} name
   * @param {{ x: number, y: number }} out
   */
  function onScreen(name, out) {
    const at = floorSpot(name) ?? tools.spot(name, pointing);
    return at && screenPoint(camera, at, out);
  }

  /**
   * Where the robot starts now ("start again" too): on the tilt table or the scale while it is out, in front of the drop
   * tower, at the jump ramp's run-up or on the stopwatch's course while they are out, else the start of the lesson
   * watching (the bowling lane), else the pad.
   */
  const home = () => (table ? tableStart : scale ? scaleStart : tower ? towerStart : tools.isOut('jump') ? jumpStart
    : tools.isOut('clock') ? courseStart : lessonStart ?? spawn);
  const way = new Vector3();                           // the way the camera looks ahead along (from where the robot started)
  let ahead = 0;                                       // how far ahead of the robot it looks (units; 0: at the robot)
  let rise = 0;                                        // …and how far above it (units: up the drop tower)
  let aside = 0;                                       // …and how far to the way's left (units: the measuring way runs up the picture's right half)

  /**
   * A measuring tool sets the way (a measuring lesson, or the stopwatch's course) – or a throwing lesson does: the robot
   * to its start – the course's, when the stopwatch is out – and the camera high behind it (wanted: how – a throwing view has a phone's own numbers), looking ahead
   * over where it will go.
   */
  function measureFromStart(wanted = tools.isOut('jump') ? JUMPING : MEASURING) {
    const view = phoneView(wanted);
    const at = home(), fx = Math.sin(at.yaw), fz = Math.cos(at.yaw);
    if (at !== spawn) reset(at);
    way.set(fx, 0, fz);
    ahead = view.ahead;
    rise = 0;
    aside = view.left;
    lookFrom({ x: -fx * view.back - fz * view.right, y: view.up, z: -fz * view.back + fx * view.right });
  }

  /**
   * Put the camera at `view` (x, y, z: units from the point it will look at – a phone's own numbers in view.phone). It is
   * placed from the point it looks at now and glides along with that point to the new one (the robot moved to a prop's
   * start, or the point ahead of it), so it ends up this far from where it then looks.
   * @param {{ x: number, y: number, z: number, phone?: object }} view
   */
  function lookFrom(view) {
    const { x, y, z } = phoneView(view);
    orbit.place(new Vector3(x, y, z).add(orbit.controls.target));
  }

  /**
   * The tilt table is out: the robot to its start on the table (the table flat), the camera in front of it looking
   * along the hinge, over the robot.
   */
  function toTable() {
    reset(tableStart);
    ahead = aside = 0;
    rise = TABLE_VIEW.look;
    lookFrom(TABLE_VIEW);
  }

  /**
   * The drop tower is out: the robot to its start in front of it, the camera out on the floor looking up the tower
   * (until the robot drives off: the look comes down to it).
   */
  function toTower() {
    const at = towerStart, [tx, tz] = hall.drop.at;
    reset(at);
    way.set(Math.sin(at.yaw), 0, Math.cos(at.yaw));
    ahead = Math.hypot(tx - at.pos[0], tz - at.pos[2]);
    ({ look: rise, aside } = phoneView(TOWER_VIEW));
    lookFrom(TOWER_VIEW);
  }

  /** The scale is out: the robot to its middle, the camera behind it and to its right (the dial in view). */
  function toScale() {
    reset(scaleStart);
    way.set(Math.sin(scaleStart.yaw), 0, Math.cos(scaleStart.yaw));
    ahead = rise = 0;
    ({ aside } = phoneView(SCALE_VIEW));
    lookFrom(SCALE_VIEW);
  }

  /**
   * The hill's marks are out: the camera high over the hall's right side, looking at the slope's foot (the robot stays where
   * it is until he taps a mark).
   */
  function toHill() {
    ahead = rise = aside = 0;
    hillView = true;
    orbit.place(HILL_VIEW.off.clone().add(orbit.controls.target));   // (from the point it looks at now: the camera glides along with that point to the hill's)
  }

  /**
   * The lesson seesaw is out (a lesson's `seesaw`): the robot to its start out of the way (a new world with the beam in it)
   * and the camera in front of the beam and above it, as far back as its length needs (the picture's width, the camera's
   * furthest), looking at its middle.
   * @param {LessonSeesaw} spec
   */
  function toSeesaw(spec) {
    reset(lessonStart);
    seesawView = true;
    seesawLook = phoneView(SEESAW_VIEW).look;
    const wide = 2 * halfLength(spec.seats) + SEESAW_VIEW.room, far = orbit.controls.maxDistance;
    const dist = Math.min(far, Math.max(SEESAW_VIEW.near, wide / (2 * Math.tan((camera.fov * Math.PI) / 360) * camera.aspect)));
    lookFrom({ x: 0, y: dist * Math.sin(SEESAW_VIEW.lift), z: dist * Math.cos(SEESAW_VIEW.lift) });
  }

  /**
   * A tap on mark i of the hill (0 = the lowest): the robot is set on it – tipped along the slope, facing down it, held still
   * – and the let-go button shows. A mark that is not out, or whose button sleeps, does nothing.
   * @param {number} i
   */
  function perch(i) {
    if (!tools.isOut('hill') || !allow.button(`mark${i + 1}`)) return;
    const at = markAt(hall.roll, i);
    halt();
    noteSquares();
    grab.reset();
    throwers.reset();
    table?.reset();
    tower?.reset();
    bot.reset(at.pos, at.yaw, at.pitch ?? 0);          // (the same world: the toys and the lesson stay)
    hill.clear();
    limbs.reset();
    pens.reset();
    hall.ink.lift();
    boosters.reset();
    geysir.reset();
    power.reset();
    relight();
    hill.hold(i);
    throwers.fill();
    feats.reset();                                     // (the squares meter counts from the mark)
    state.speed = 0;
    play('pop');
    feel('snap');
  }

  /**
   * A kit button: put a measuring tool out or away (remembered while the game is open; of the tools that give the robot
   * its own start, one out puts the others away – src/scenes/measure.js toggle). The stopwatch out: the robot goes to
   * its course's start, looking down the course, and Hannes points at the finish line (his line from the stopwatch's
   * lesson). The table out: the robot goes onto it and Hannes says how to tilt it. The drop tower out: the robot in
   * front of it, Hannes points at the drop button. The scale out: the robot onto it. The jump tape out: the robot to the
   * jump ramp's run-up. One of them put away: the robot back on the pad.
   * @param {ToolKey} key
   */
  function toggleTool(key) {
    const was = home();
    tools.toggle(key, kit.clock ?? 'ring');
    for (const k of KIT) { kept[k] = tools.isOut(k); tools.ui.on(k, kept[k]); }
    standing();
    hillView = tools.isOut('hill');
    if (!kept[key]) {                                                     // put away: back to where the robot starts now
      if (home() !== was || key === 'hill') { ahead = rise = aside = 0; reset(); }
      return;
    }
    if (key === 'table') {
      toTable();
      hannes.say('tip', 'lessons.steps.tilt', { icon: 'tilt', target: pointAt(document.querySelector('[data-hold=tilt]')) });
    } else if (key === 'clock') {
      measureFromStart();
      hannes.say('tip', 'lessons.c0-clock.steps.drive', { icon: 'clock', target: out => onScreen('finish', out) });
    } else if (key === 'drop') {
      toTower();
      hannes.say('tip', 'lessons.c7-drop.steps.drop', { icon: 'drop', target: pointAt(document.querySelector('[data-hold=drop]')) });
    } else if (key === 'scale') toScale();
    else if (key === 'jump') measureFromStart();
    else if (key === 'hill') {
      toHill();
      hannes.say('tip', 'lessons.c9-hill.steps.low', { icon: 'hill', target: pointAt(document.querySelector('#measure .m-mark[data-mark="0"]')) });
    }
  }

  /** Servo i (0, 1 …) is the one the arm buttons move now: its button and its ring light up. himself = he tapped it. */
  function pick(i, himself = true) {
    servo = i;
    if (picker) picked.set(robotData.id, servos[i].key);
    ui.servo(i);
    glow.show(i);
    if (himself) { play('blip'); hannes.did('servoTip'); }
  }

  const lift = hall.view.target.y - hall.spawn.pos[1];  // the camera looks this far above the robot's feet
  const follow = new Vector3(), above = new Vector3(), plugAt = new Vector3(), servoAt = new Vector3(), spot = { x: 0, y: 0 };
  const partAt = new Vector3(), toBody = new Matrix4(), pointing = new Vector3();
  const air = createAir();                              // his flights: which one is big air (src/sim/bigair.js)
  const state = {
    tick: 0, whirr: 0, bumpAt: -BUMP.ticks, speed: 0, tipped: 0, told: false, dancing: false, planet: 'earth',
    song: null, danceTick: 0,                         // the dance's song (null: none, or music is off) and the step the dance began on
    thrown: false, slow: 0, pace: 1, steamTold: false,
    playTold: new Set(),                                // what the playground did that Hannes has said why this visit ('seesaw', 'ice')
    droveHimself: false,                              // he has driven with the buttons in this drive (counted for Hannes's tip)
    autoRun: false,                                   // Hannes's run is on: the arrow was tapped and the robot drives itself to his let-go line (the grip lesson)
    arming: false,                                    // an arm button was held last step (letting go may bring the picker's tip)
    held: 0,                                          // steps an arm button has been held with the arm already as far as it goes
    noted: 0,                                         // the squares of this drive the play diary has been told of
    used: 0, lifted: 0,                               // steps of this visit he drove or moved it (or it danced); steps its arm lifted with power
    driving: false, boosting: false,                  // a drive button was held last step (letting go may bring the boost tip); the boosters blew
    program: false,                                   // one of his programs runs (not the dance)
    liftAt: -Infinity, strain: 0,                     // the last step the arm-up button was held; steps the servo has strained (limbs.js)
    lean: 0, movedAt: -Infinity,                      // steps the robot has leaned far over in a row (lean.js); the last step its wheels or boosters were driven
    heavyAt: -Infinity, then: [], whyAt: Infinity,    // when Hannes last said "too heavy" or "it leans"; the lines he says next (its why …: { key, …options }), the first at step whyAt
    faint: 0, shine: 1,                               // steps a part has worked badly on its power; how bright the robot's lights are (0–1)
    light: 1,                                         // how much light falls on the robot this step (0 in the shade: src/sim/shade.js)
    glows: 0,                                         // hot parts glowing in the last frame
    cutAt: -Infinity, mowIdle: 0, snipAt: -Infinity,  // the last step a tuft was cut; steps a mower over the bed has cut nothing; the last snip sound
  };
  const saidAt = new Map();                             // the consequences Hannes has explained → the step he last did
  const warned = new Set();                             // the "no power" messages Hannes has said (not again until it is fixed)
  const noSource = needsBattery(built.robot);           // parts that use power, but no power source at all

  /** Hannes's callout to the plug that feeds part n – for a wheel, its side's (or no callout if no plug does). */
  function plugTarget(n) {
    const i = plugs.findIndex(plug => plug.members.includes(n));
    return i < 0 ? null : out => screenPoint(camera, wires.plugPoint(i, plugAt), out);
  }

  /**
   * True when at least one joint of this kind ('wheel', 'arm', 'claw' – or 'boost': the boosters, 'throw': the throwing arms) gets power – or just
   * joint `only` (a key). The ones without power simply stay still (the robot ignores them: src/sim/robot.js), so an
   * extra wheel without a wire doesn't stop the wired ones; Hannes says why for a joint without a wire (once, until it
   * is fixed). A joint whose source only rests has its own lines (see told).
   */
  function hasPower(kind, only = null) {
    let dead = null, live = false;
    for (const j of kind === 'boost' ? boosters.jets : kind === 'throw' ? throwers.arms : limbs.joints[kind]) {
      if (only !== null && j.key !== only) continue;
      if (on(j.n)) live = true; else if (userOf.get(j.n)?.state === 'off') dead = j;
    }
    if (dead && !warned.has(kind)) {
      warned.add(kind);
      // no wheel at all gets power: the robot can't go anywhere – he hears that even from a calm Hannes (D-089)
      const loud = kind === 'wheel' && !live;
      hannes.say('warning', NO_POWER[kind], { icon: 'plug', target: plugTarget(dead.n), loud });
      // a robot without any power source has no wire to fix: a moment later he says what is really missing, his line
      // running to the way back to the workshop
      if (noSource && !warned.has('battery')) {
        warned.add('battery');
        whyNext(state.tick, [{ key: 'goalBattery', icon: 'battery', loud, target: pointAt(document.getElementById('back')) }]);
      }
    }
    return live;
  }

  /** Set the wheels (forward and turn from −1 to 1; firm = hold the speed exactly: see drive() in src/sim/robot.js) – if they get power. */
  function drive(forward, turn, firm) {
    if (forward || turn) hill.drive();                                    // driving lets a robot held on a mark go, and its motors take hold
    if ((forward || turn) && hasPower('wheel')) {
      bot.drive(forward, turn, firm);
      state.movedAt = state.tick;
    } else bot.drive(0, 0, firm);
  }

  /**
   * Move the arm or the claw one step towards a place along its way (src/sim/limbs.js: 0 = up or closed), with the
   * servo's whirr; only = the key of the one joint to move (else all). Returns true when there is nothing (more) to
   * do: it is there, or none of them gets power.
   */
  function reach(limb, place, only = null) {
    if (!hasPower(limb, only) || limbs.reach(limb, place, only)) return true;
    if (state.tick - state.whirr >= WHIRR_TICKS) { state.whirr = state.tick; play('whirr', 0.7); }
    return false;
  }

  // programs drive the robot the same way the buttons do (same power rule, same sounds)
  const runner = createRunner({
    /** The robot's main body (a new one after every reset). */
    get main() { return bot.main; },
    standing: p => bot.standing(p), reach,
    /** Programs hold their speeds exactly (their moves are measured). */
    drive: (forward, turn) => drive(forward, turn, true),
    lights: lights.set,
    /** The pens down (they draw) or up; true when they are there. */
    pen(down) { penDown(down, false); return pens.there; },
    /** Play a note by name – the dance's song plays it on its lead when there is one; false for a name that is no note. */
    beep(note) {
      if (!Object.hasOwn(NOTES, note)) return false;
      if (!state.song?.lead(NOTES[note], state.tick - state.danceTick)) play('note', 0.8, NOTES[note]);
      if (gadgets.horns) { gadgets.honk(); play('honk', 0.5, NOTES[note] / 2); }       // its horns honk the tune an octave lower
      return true;
    },
    /** A speech bubble with ready line `line` over the robot, with a chirp; false for a line that is none. */
    say(line) {
      if (!SAY.includes(line)) return false;
      bubble.say(line);
      play('chime', 0.7);
      return true;
    },
  }, RA.report);

  /**
   * ▶ in the program row: his program runs from where the robot stands (any dance ends) – as much as its brain remembers;
   * a longer one, Hannes says the brain's number.
   * @param {Block[]} blocks
   */
  function runProgram(blocks) {
    dance(false);
    const ran = fit(blocks, memory);
    runner.start(ran);
    state.program = true;
    allow.spend('programs');                              // (in a lesson a run is one try: ▶ sleeps until "start again")
    shelf.running(blocks);
    warned.clear();
    diary.note('programRun', String(sizeOf(ran)));
    if (sizeOf(blocks) > memory) hannes.say('warning', fill(T.hannesSays.labMemory, { n: memory }), { icon: 'brain' });
    play('blip');
  }

  /** His programs on the program row: a lesson's own program (a lesson without one: none), else his. */
  function deal() { shelf.cards(lesson ? (lesson.program ? [lesson.program] : []) : programs(), memory); }

  /** His program has stopped (run to its end: `done`, or stopped): the cards come back. */
  function programOver(done) {
    state.program = false;
    shelf.running(null);
    bubble.hide();
    lesson?.programOver();
    if (done) feats.note('program');
  }

  /** Start the dance (on = true), or end it: the robot stops, its lights go back and it tidies up. */
  function dance(on) {
    if (on === state.dancing) return;
    state.dancing = on;
    ui.dancing(on);
    warned.clear();
    if (on) {
      if (state.program) programOver(false);
      runner.start(DANCE.blocks, DANCE.beat);
      state.danceTick = loop.tick;                    // the runner's first step is the next one
      state.song = danceMusic(DANCE.id, DANCE.beat, STEP);
      hannes.say('success', 'dance', { icon: 'dance' });
    } else {
      lights.set(null);
      runner.start(TIDY);
      state.song?.end();                               // its last chord, on the next beat
      state.song = null;
    }
  }

  /** One physics step: the program or the buttons → motors, step the world, then the checks (wild, bump, driven squares, tipped over). */
  function step(tick) {
    const { input } = ui, pressing = input.forward || input.turn || input.arm || input.claw || input.boost || input.throw || input.tilt || input.drop;
    let jets = false;                                                     // the boost button counts (a program has no boost block)
    const tapped = ui.tapped('throw');                                    // the throw button went down since the last step (taken every step)
    const honked = ui.tapped('horn');                                     // …and the horn button
    if (ui.tapped('letgo') && hill.mark >= 0) { hill.letGo(); play('blip'); }   // the let-go button: the robot held on a mark rolls
    let fling = false;                                                    // …and throws now (not while a program runs: it has no throw block yet)
    state.tick = tick;
    const hand = lesson?.hand;                                            // Hannes's own part of a step, once its line is said: once per opening
    if (hand && hand.n !== handled) {
      handled = hand.n;
      if (hand.fresh) reset();                                            // (the robot back on the pad, the pins up)
      if (hand.runs) { setPace(hand.runs.slow); state.autoRun = true; }   // (and he lets it drive to his line by himself, on the snail or the hare)
    }
    if (pressing || state.dancing) state.used++;
    if (runner.running && !state.dancing && pressing) runner.stop();      // he takes over: his program, or the tidying up after a dance, stops
    if (runner.running) {
      runner.step();
      if (!runner.running && state.dancing) { dance(false); feats.note('dance'); }        // danced to the end
      else if (!runner.running && state.program) programOver(true);                      // his program ran to its end
    } else {
      if (state.program) programOver(false);                                             // stopped (■, or a button)
      const pace = paceOf(snail(), grab.creep ? GRAB.creep : 1);        // the speed switch; creeping while he aims at a toy
      // Hannes's run (Grip): one tap on the arrow and the robot drives itself to his line and lets go there – the same every
      // time, whatever his finger does after the tap (and no steering while it runs)
      const auto = lesson?.letGo != null;
      state.autoRun &&= auto;
      if (auto && input.forward > 0) state.autoRun = true;
      const forward = auto ? +(state.autoRun && look.look[lesson.letGo.axis] > lesson.letGo.at) : input.forward;
      drive(forward * pace, auto ? 0 : input.turn * HAND_SPIN * pace, false);
      if ((input.forward || input.turn) && !state.droveHimself) { state.droveHimself = true; hannes.did('driveTip'); }
      const there = !!input.arm && reach('arm', armButton(input.arm), servos[servo]?.key ?? null);   // up, or down to the floor
      state.held = there && on(servos[servo]?.n) ? state.held + 1 : 0;
      if (state.held === HELD_TICKS) diary.note('armLimit', input.arm > 0 ? 'up' : 'down');
      if (input.claw) reach('claw', input.claw > 0 ? Infinity : 0);                   // open or closed
      if (picker && state.arming && !input.arm) hannes.tip('tip', 'servoTip', { icon: 'armUp', target: pointAt(document.getElementById('servos')) });
      state.arming = !!input.arm;
      jets = !!input.boost;
      fling = tapped && throwers.arms.length > 0 && hasPower('throw');
      if (!pressing) warned.clear();                                     // a new press may warn again
    }

    boost(jets);
    if (honked && gadgets.horns) { gadgets.honk(); feel('honk'); feats.note('honk'); }
    const at = bot.main.translation();                 // the hall is lit everywhere but in the shade (its lesson): a solar cell fills only in the light
    state.light = tools.isOut('shade') ? lightAt(hall.shade, at.x, at.z) : 1;
    if (power.step(bot.work, state.light)) regain();
    if (table?.step(input.tilt)) bot.main.wakeUp();   // a robot asleep on the table wakes as it tilts
    if (tools.isOut('hill')) hill.step();                                 // the sand slows what rolls on it
    rival?.step(look.look);                                               // Hannes's car in the next lane (a race)
    w.step();
    balance.step();
    landed = tower?.step(!!input.drop) ?? null;
    bot.remember();
    rival?.bot.remember();
    if (lesson?.ghost) { const v = bot.main.linvel(); ghosts.note(snapshot, state.autoRun || !!(input.forward || input.turn), Math.hypot(v.x, v.z)); }
    noteToys();

    if (bot.isWild()) {
      RA.report('RA-F02', 'starter');
      reset();
      hannes.say('info', 'wild', { icon: 'reset' });
      return;
    }
    grabbed(grab.step());
    throws.released = 0;
    flung(tick, throwers.step(fling));
    draw(tick);
    for (const hit of range.step()) struck(tick, hit);
    trail(tick);
    if (toys.step(tick)) scored();
    prizeIn();
    mow(tick);
    if (geysir.step(bot, w.gravity)) thrown();
    played(playground.step(bot));
    flying();
    if (lesson || tools.shown) {                       // a lesson, or a measuring tool, watches the robot
      const seen = look.read(tick);
      lesson?.see(seen);
      if (lesson && lesson.toys !== setOut) stage();   // its next step brings other toys: they are set out
      tools.see(seen);
    }

    // a hard hit: the robot loses a lot of speed in one step
    const v = bot.main.linvel(), speed = Math.hypot(v.x, v.z);
    if (state.speed - speed > BUMP.drop && tick - state.bumpAt > BUMP.ticks) { state.bumpAt = tick; feel('bump'); }
    state.speed = speed;
    feats.step({ planet: state.planet, gains: power.gains, boosting: state.boosting });   // (the squares driven, too)

    const r = bot.main.rotation(), up = 1 - 2 * (r.x * r.x + r.z * r.z);      // how much the robot's top points up
    leaning(tick, heavy(tick, up));
    told(tick);

    // on its side for a while: Hannes points at the start-again button (once, until it stands again) – after the why
    // of "too heavy" or "it leans" has had time to be read, when that is what tipped it
    state.tipped = up < 0.35 ? state.tipped + 1 : 0;
    if (state.tipped === TIPPED_TICKS && !table?.angle) onTipped();       // (off the tilt table it tipped because it was meant to)
    if (state.tipped >= TIPPED_TICKS && !state.told && tick - state.heavyAt >= 2 * WHY.after) {
      state.told = true;
      hannes.say('tip', 'tipped', { icon: 'reset', target: pointAt(document.getElementById('reset')) });
    }
    if (up > 0.9) state.told = false;
    watch(feats);
  }
  const loop = createLoop({ step, hz: 1 / STEP });

  /**
   * The pens down (they draw) or up – the pen button (tapped: with a click, and only while it is awake; a pen without
   * power, Hannes says why) or a program's pen block.
   * @param {boolean} down
   * @param {boolean} [tapped]
   */
  function penDown(down, tapped = true) {
    if (tapped && !allow.button('pen')) return;
    pens.down(down);
    ui.pen(down);
    if (!tapped) return;
    feel('snap');
    const unpowered = pens.pens.find(p => !on(p.n));
    if (down && unpowered && !warned.has('pen')) {
      warned.add('pen');
      hannes.say('warning', 'noPowerPen', { icon: 'plug', target: plugTarget(unpowered.n) });
    }
  }

  /**
   * After every step: each pen's nib that touches the floor draws on (a lifted one ends its line); pens that drew nothing
   * while the robot drove a while: Hannes says why (no power – or it doesn't reach the floor, and a moment later what to
   * try).
   */
  function draw(tick) {
    pens.step();
    pens.pens.forEach((p, i) => (p.touching ? hall.ink.add(i, p.point.x, p.point.y, p.point.z, inks[i]) : hall.ink.lift(i)));
    if (pens.dry === 'power') explain(tick, 'noPowerPen', null, 'warning', { icon: 'plug', target: plugTarget(pens.pens[0].n) });
    else if (pens.dry === 'high') explain(tick, 'penHigh', 'penHighWhy', 'warning', { icon: 'penUp' });
  }

  /**
   * Hannes says a consequence (`key`, at `level`) and, a moment later, its why (see WHY) – unless he said the same one
   * in the last half minute. `why` may be a list: its why and what to try next, each a moment after the one before;
   * null when the line says it all. Returns true when he said it.
   */
  function explain(tick, key, why, level, options) {
    if (tick - (saidAt.get(key) ?? -Infinity) < WHY.again) return false;
    saidAt.set(key, tick);
    hannes.say(level, key, options);
    if (why !== null) whyNext(tick, [why].flat().map(line => ({ key: line, icon: 'bulb' })));
    return true;
  }

  /** The lines Hannes says next (each { key, …its options }, said as tips), the first a moment (WHY.after) after step `tick`. */
  function whyNext(tick, lines) {
    state.then = lines;
    state.whyAt = tick + WHY.after;
  }

  /**
   * After every step: is the picked servo straining to lift (src/sim/limbs.js strain)? While it does, its arm rattles
   * now and then (the shaking is drawn in frame); the first time in a while Hannes says it is too heavy (unless he is
   * telling how to stand up again), a moment later why, and – when a servo that has a stronger one was itself too weak
   * (limbs.js tooWeak) – the stronger one: still to come in a crate, or his to try. up = how upright the robot stands.
   * Returns true while the arm is being lifted.
   */
  function heavy(tick, up) {
    const j = servos[servo], { input } = ui;
    if (input.arm > 0 && !runner.running) state.liftAt = tick;
    const lifting = !!j?.lifts && on(j.n) && tick - state.liftAt < STRAIN.ticks;   // (a turntable or a wrist lifts nothing)
    if (lifting) state.lifted++;
    state.strain = strain(state.strain, { lifting, behind: lifting ? limbs.behind(j.key) : 0, up });
    if (tick >= state.whyAt) {
      const { key, ...options } = state.then.shift();
      hannes.say('tip', key, options);
      state.whyAt = state.then.length ? tick + WHY.after : Infinity;
    }
    if (state.strain < STRAIN.ticks) return lifting;
    if ((state.strain - STRAIN.ticks) % HEAVY.rattle === 0) feel('rattle');
    if (state.strain > STRAIN.ticks || state.told) return lifting;
    const pieces = new Set(hanging(built, j.key).map(b => b.key));
    const why = built.parts.some(p => pieces.has(p.group) && p.def.id === 'arm-long') ? 'tooHeavyLong' : 'tooHeavyFar';
    const stronger = STRONGER[partOf.get(j.n).def.id], weak = stronger && tooWeak({ behind: limbs.behind(j.key), up });
    const next = weak ? [why, locked(stronger.part) ? stronger.soon : stronger.now] : why;
    const said = explain(tick, 'tooHeavy', next, 'warning', { icon: 'weight', target: out => screenPoint(camera, shaking(j)[0].getWorldPosition(servoAt), out) });
    if (said) state.heavyAt = tick;
    return lifting;
  }

  /**
   * After every step: is the robot leaning far over on its wheels (src/sim/lean.js)? Half a second of it and
   * Hannes says so – laughing, in gold: a lean is a funny moment, not a telling-off (KID-REVIEW #12) – not while an arm
   * lifts (heavy() watches that), nor within half a minute of "too heavy" – and a moment later why: it was driven
   * fast, or its weight is far out. lifting = an arm is being lifted.
   */
  function leaning(tick, lifting) {
    state.lean = table?.angle ? 0 : lean(state.lean, { tilt: bot.tilt(), lifting });   // (on the tilted table the meter tells)
    if (state.lean !== LEAN.ticks || tick - state.heavyAt < WHY.again) return;
    const why = leanWhy({ moved: tick - state.movedAt < LEAN.moved, arm: servos.some(j => j.lifts) });
    if (explain(tick, 'lean', why, 'tip', { icon: 'lean', laugh: true, target: out => screenPoint(camera, main.position, out) })) state.heavyAt = tick;
  }

  /** Where a point of part n (in the part's own units, like its sparkPoint) is in the hall now, written into out (a Vector3). */
  function partPoint(n, point, out) {
    const p = partOf.get(n), body = built.bodies.find(b => b.key === p.group);
    out.set(point[0], point[1], point[2]).applyMatrix4(p.matrix).applyMatrix4(toBody.copy(body.frame).invert());
    return body.node.localToWorld(out);
  }

  /** Hannes says what the power did (an entry of POWER_SAYS) with a callout to part n, and later why (`why`: another why than the entry's). */
  function tell(tick, what, n, why = what.why) {
    explain(tick, what.key, why, what.level, { icon: what.icon, target: out => screenPoint(camera, partPoint(n, partOf.get(n).def.sparkPoint, partAt), out) });
  }

  /**
   * After every step: show and tell what the power model did in it (src/sim/power.js). A tripped fuse throws sparks and
   * smoke; a part on too strong a source that runs hot fizzes with a small puff; an empty source winds down; a source
   * that comes back zaps. A part that works for half a second on sagging or too weak power winds down too. Hannes
   * explains each (see explain).
   */
  function told(tick) {
    for (const e of power.events) {
      if (e.kind === 'trip') {
        const { def } = partOf.get(e.n);
        hall.fx.sparks(partPoint(e.n, def.sparkPoint, partAt));
        hall.fx.puff(partPoint(e.n, def.smokePoint, partAt));
        feel('overload');
        tell(tick, POWER_SAYS.trip, e.n);
      } else if (e.kind === 'overheat') {
        hall.fx.fizz(partPoint(e.n, partOf.get(e.n).def.sparkPoint, partAt));
        feel('hot');
        tell(tick, POWER_SAYS.overheat, e.n);
      } else if (e.kind === 'empty') {
        feel('sag');
        tell(tick, POWER_SAYS.empty, e.n, sourceOf.get(e.n).light ? 'powerEmptySolar' : POWER_SAYS.empty.why);
      } else if (e.kind !== 'cooled') feel('zap');       // a fuse is back, a source has woken
    }
    if (power.events.length) relight();
    let worst = null;                                    // the working part that gets the least of what it needs
    for (const u of power.users) if (u.work && (u.state === 'sag' || u.state === 'weak') && !(worst?.gain <= u.gain)) worst = u;
    state.faint = worst ? state.faint + 1 : 0;
    if (state.faint !== SAG_TICKS) return;
    feel('sag');
    tell(tick, POWER_SAYS[worst.state], worst.n, faintWhy(worst));
  }

  /**
   * The true why of part u working badly on its power ('sag' or 'weak'). A sag on a solar cell: it gives only a little
   * at a time (the car base's motor alone asks more of it); any other source sags only when several parts drink from
   * it at once (no part asks more than a battery gives – a unit test keeps it so).
   */
  function faintWhy(u) {
    const solar = u.state === 'sag' && u.from.some(s => s.live && s.light && s.load > s.capacity);
    return solar ? 'powerSagSolar' : POWER_SAYS[u.state].why;
  }

  const shakers = new Map();                          // the drawn pieces that shake with each servo (its disk and all on it)
  /** The nodes of servo joint j and everything hanging on it (worked out once per servo). */
  function shaking(j) {
    if (!shakers.has(j.key)) shakers.set(j.key, hanging(built, j.key).map(b => b.node));
    return shakers.get(j.key);
  }

  /**
   * One step of the boosters: while the boost button is held (and one of them has power) they push, with a whoosh when
   * they start. A robot with boosters gets Hannes's tip about the button when he lets go of the drive buttons.
   */
  function boost(held) {
    if (!boosters.jets.length) return;
    const blew = boosters.step(held && hasPower('boost'));
    if (blew) state.movedAt = state.tick;
    if (blew && !state.boosting) { feel('boost'); hannes.did('boostTip'); diary.tried('boost'); }
    state.boosting = blew;
    const driving = !!(ui.input.forward || ui.input.turn);
    if (state.driving && !driving) hannes.tip('tip', 'boostTip', { icon: 'jet', target: pointAt(document.querySelector('#drive [data-hold=boost]')) });
    state.driving = driving;
  }

  /**
   * What the claws did in this step (src/sim/grab.js events): a catch clunks and flashes its ring; every grab, drop and
   * missed grab goes to the play diary (a grab starts the row of misses again).
   */
  function grabbed(events) {
    for (const e of events) {
      if (e.kind === 'grab') { feel('snap'); aim.flash(e.tool); diary.ok('grabMiss', e.toy); }
      diary.note(GRAB_DIARY[e.kind], e.toy);
    }
  }

  /**
   * What the throwing arms did in this step (src/sim/throw.js events): a throw whooshes – with an empty cup Hannes says
   * where the balls are (his line runs to the rack); a ball let go is watched for where it comes down, and the trail
   * starts following it; a ball hopping into a cup pops.
   */
  function flung(tick, events) {
    for (const e of events) {
      if (e.kind === 'throw') {
        feel('fling');
        if (e.ball < 0) explain(tick, 'throwEmpty', null, 'tip', { icon: 'throw', target: out => screenPoint(camera, rackAt, out) });
      } else if (e.kind === 'release') {
        range.thrown(e.ball);
        throws.released++;
        hall.fx.trail.start();
        trailed = e.ball;
      } else play('pop', 0.5);
    }
  }

  /**
   * After every step: the trail follows the ball thrown last – a dot every other step while it flies, and its mark
   * where it comes down (src/scenes/range.js).
   */
  function trail(tick) {
    if (trailed < 0) return;
    const down = range.landed.find(l => l.ball === trailed);
    if (down) { hall.fx.trail.land(down.x, down.z); trailed = -1; return; }
    if (!range.flying(trailed)) { trailed = -1; return; }
    if (tick % 2) return;
    const { x, y, z } = toys.list[trailed].body.translation();
    hall.fx.trail.add(x, y, z);
  }

  /** A ball hit a target (src/sim/throw.js): it lights up with sparkles and a chime; Hannes cheers now and then. */
  function struck(tick, { kind, i }) {
    hall.fx.hit(kind, i);
    play('chime');
    explain(tick, kind === 'bin' ? 'throwBin' : 'throwRing', null, 'success', { icon: 'star' });
  }

  /** The screen point over flower i (written into out), or null when it is behind the camera. */
  function flowerPoint(i, out) {
    const f = lawn.flowers[i];
    return screenPoint(camera, flowerAt.set(f.x, GARDEN.flower.h, f.z), out);
  }

  /**
   * After every step: the garden (src/sim/garden.js). Each mower whose blade spins cuts what it goes over; a flower
   * hit looks shocked with an "Æ!", Hannes says why (slow down, go round – once in half a minute); a flower grows back
   * with a pop; a star makes the flowers sing. A mower over the bed that cuts nothing tells why after a while.
   */
  function mow(tick) {
    cutting.length = 0;
    for (let i = 0; i < mowers.length; i++) if (bladeOf(bot, mowers[i], blades[i])) cutting.push(blades[i]);
    lawn.step(tick, cutting);
    for (const e of lawn.events) {
      if (e.kind === 'cut') state.cutAt = tick;
      else if (e.kind === 'hit') {
        lawnLooks.hit(e.i);
        play('ouch');
        feel('bump');
        const at = flowerPoint(e.i, { x: 0, y: 0 });
        if (at) card.ouch(at);
        explain(tick, 'mowHit', 'mowHitWhy', 'warning', { icon: 'flower', target: out => flowerPoint(e.i, out) });
      } else if (e.kind === 'regrow') { lawnLooks.regrow(e.i); play('pop', 0.6); }
      else starred(e.stars);
    }
    idleMower(tick);
  }

  /**
   * A mower over the bed that has cut nothing for a while: without power Hannes says so (once, until it is fixed);
   * spinning but held too high, he says the blade doesn't reach the grass (once in half a minute).
   */
  function idleMower(tick) {
    let over = null;
    for (const m of mowers) {
      const t = bot.body(m.key).translation();
      if (t.x > lawn.x0 && t.x < lawn.x0 + lawn.cols * GARDEN.cell && t.z > lawn.z0 && t.z < lawn.z0 + lawn.rows * GARDEN.cell) over = m;
    }
    state.mowIdle = over && tick - state.cutAt > 1 ? state.mowIdle + 1 : 0;
    if (state.mowIdle !== IDLE_MOWER) return;
    if (!on(over.n)) {
      if (!warned.has('mower')) hannes.say('warning', 'noPowerMower', { icon: 'plug', target: plugTarget(over.n) });
      warned.add('mower');
    } else if (bot.body(over.key).translation().y >= GARDEN.grass) explain(tick, 'mowHigh', null, 'tip', { icon: 'mower' });
  }

  /** A star in the garden: the flowers sing, it feels like a win, Hannes cheers, the button's pips light and the save keeps it. */
  function starred(stars) {
    ui.garden(stars);
    card.stars(Math.max(garden.best, stars));
    lawnLooks.sing();
    play('sing');
    feel('win');
    hannes.say('success', STAR_SAYS[stars - 1], { icon: 'star' });
    garden.earned(stars);
  }

  /**
   * "Byrja" on the garden's card: the grass grows back and every flower stands, the robot stands in front of the garden
   * looking in, with the camera behind it, and Hannes says what to do – first that a mower was lent, when it was.
   */
  function toGarden(lent) {
    diary.opened('garden');                            // (the play diary: the garden's minutes, until he leaves the hall)
    lawn.reset();
    lawnLooks.show();
    ui.garden(0);
    reset(startSpot);
    ahead = rise = aside = 0;                                 // (the camera looks at the robot, not down the stopwatch's course)
    const yaw = startSpot.yaw;
    lookFrom({ x: -Math.sin(yaw) * BEHIND.back, y: BEHIND.up, z: -Math.cos(yaw) * BEHIND.back });
    if (lent) {
      hannes.say('success', 'mowLent', { icon: 'mower' });
      whyNext(state.tick, [{ key: 'mowStart', icon: 'flower' }]);
    } else hannes.say('info', 'mowStart', { icon: 'flower' });
  }

  /**
   * Every drawn frame while a blade has cut in the last few steps: a bit of grass flies out of each cutting mower's chute
   * (its smokePoint, thrown out sideways and up), with a leafy snip now and then.
   */
  function clippings() {
    if (loop.tick - state.cutAt > CLIPPING.ticks) return;
    for (const m of mowers) {
      const { def } = partOf.get(m.n);
      partPoint(m.n, def.smokePoint, chute);
      const b = bot.body(m.key).translation();
      push.set(chute.x - b.x, 0, chute.z - b.z).setLength(3 + clipRng.next() * 2);
      push.x += clipRng.range(-1, 1); push.z += clipRng.range(-1, 1); push.y = 3 + clipRng.next() * 3;
      lawnLooks.clip(chute, push);
    }
    if (loop.tick - state.snipAt >= CLIPPING.snip) { state.snipAt = loop.tick; play('snip', 0.5); }
  }

  /** The ball went into the goal: the goal's lights burst, it feels like a win and Hannes cheers. */
  function scored() {
    feats.note('goal');
    hall.fx.goal();
    feel('win');
    hannes.say('success', 'goal', { icon: 'star' });
  }

  /**
   * After every step: a prize he has just won drops into the hall a moment after it shows (one at a time), and lands on
   * its spot with a thump, sparkles and a chime – with calm motion it is just there, with the chime.
   */
  function prizeIn() {
    if (falling) {
      const { body, y } = falling;
      if (body.translation().y > y + DROP.land) return;
      falling = null;
      play('thump');
      feel('bump');
      hall.fx.prize();
      play('chime');
      return;
    }
    if (!coming.length || --dropWait > 0) return;
    const kind = coming.shift(), toy = hall.toys.find(t => t.kind === kind);
    arrived.add(kind);
    dropWait = DROP.wait;
    if (calm()) { play('chime'); return; }
    const body = toys.dropIn(kind, DROP.height);
    if (body) falling = { body, y: toy.pos[1] };
  }

  /** The Geysir threw the robot up: steam and a whoosh; the first time Hannes says what happened. */
  function thrown() {
    state.thrown = true;
    feats.note('geysir');
    hall.fx.geysir();
    feel('launch');
    if (!state.steamTold) { hannes.say('info', 'geysir', { icon: 'steam' }); diary.tried('geysir'); }
    state.steamTold = true;
  }

  /** The robot tipped the seesaw over or slid on the ice (src/sim/toys.js createPlayground): the first time in a visit Hannes says why. */
  function played(seen) {
    if (!seen || state.playTold.has(seen)) return;
    state.playTold.add(seen);
    hannes.say('info', seen, { icon: seen });
  }

  /**
   * After every step: is the robot flying – real air under every piece (a slow fall onto its side keeps something on
   * the ground, B-056) and a good way across (a drop off the ramp's lip is not a flight, B-081; src/sim/bigair.js)?
   * Then slow motion ("Vá!"). The Geysir's throw doesn't count (it has its own show); it ends when the robot is back
   * on the ground.
   */
  function flying() {
    const clearance = bot.clearance(), at = bot.main.translation();
    const big = air.see(clearance, at.x, at.z);
    if (clearance <= AIR.height && state.thrown && Math.abs(bot.main.linvel().y) < 1) state.thrown = false;
    if (!big || state.thrown) return;
    state.slow = SLOW.seconds;
    feats.note('air');
    hannes.say('success', 'wow', { icon: 'star' });
  }

  /** End any dance or tidying up at once (the robot is about to be put back, or he leaves the hall). */
  function halt() {
    dance(false);
    runner.stop();
  }

  /** Tell the play diary of the squares driven since it was last told. */
  function noteSquares() {
    diary.note('squares', '', feats.squares - state.noted);
    state.noted = feats.squares;
  }

  /**
   * A brand-new physics world (see buildHall): the robot back on its wheels at `at` ({ pos, yaw }) – arm up, claw as built,
   * nothing held, standing still, the pens as he left them (down or up) – and the toys in their places (a lesson's where it
   * set them out, the prizes he has won), the balls in their cups, the gravity he chose, and the props that are out (the
   * tilt table, the drop tower, the scale, the stopwatch's stand, the shade's posts) in it. The old world is freed.
   */
  function remake(at) {
    const old = w;
    ({ w, bot, hill, limbs, boosters, toys, playground, grab, throwers, range, throws, pens, feats } = hallOf(at, state.planet, prizes, staged, pens.drawing, sharing, propsNow()));
    old.dispose();
    servos = limbs.joints.arm;
    look = lookAtHall();
    stand = table = tower = scale = sail = sheet = null;     // (they stood in the old world)
    balance.forget();
    standsAt = null;
    landed = null;
    falling = null;
    trailed = -1;
    standing();
    putRival();
    power.reset();                                     // every power source full; the new robot is told what each part gets
    regain();
    relight();
    settleToys();
  }

  /**
   * Put the robot back on its wheels where it starts (the start pad, the tilt table – laid flat – or the stopwatch's
   * course while they are out – or at another spot { pos, yaw }: the garden's) in a new physics world, with every power
   * source full, the squares counter back to 0, the pens' lines gone, the toys in their places and the lesson back at
   * this visit's first step.
   */
  function reset(at = home()) {
    halt();
    noteSquares();
    remake(at);
    if (lesson?.ghost) ghosts.next(robotData);          // this run is over: it is the ghost beside the next
    hall.ink.clear();
    lesson?.again();                                   // in a lesson it goes back to this visit's first step
    tools.reset();
    air.reset();
    Object.assign(state, { autoRun: false, speed: 0, tipped: 0, told: false, noted: 0, thrown: false, slow: 0, strain: 0, lean: 0, whyAt: Infinity, faint: 0 });
    geysir.reset();
    play('blip');
  }

  /** The props of the hall a new world is made with now (see worldProps: a lesson's hall is the hall as built, free play his). */
  const propsNow = () => worldProps(hall.propLooks.table, arranged.props, { lesson: !!lesson, jumpTape: tools.isOut('jump') });

  /**
   * Brautasmiðja: he arranges the hall himself (src/ui/arrange.js). It opens on a fresh start – the robot parked where it
   * starts, every toy in its place – and while it is open the physics rests; when he is done, a new world from his hall.
   */
  function arrange() {
    if (lesson || arranging.isOpen) return;
    halt();
    reset();
    hum.set(0);
    arranging.open();
  }

  /** Every toy back in its place – the lesson's toys (its open step's) where it needs them. */
  function stage() {
    setOut = lesson?.toys ?? [];
    staged = lesson ? stageToys(setOut, built, lessonStart ?? spawn, hall.toys, standingHeight) : [];
    throwers.letGo();
    toys.tidy(staged);
    range.reset();
    throwers.fill();
  }

  /** "Raða aftur": every toy back in its place – a lesson's toys in the lesson's places (the robot stays where it is). */
  function tidyToys() {
    grab.letGo();
    throwers.letGo();
    toys.tidy(staged);
    range.reset();
    throwers.fill();
    play('success');
  }

  /** The arrows drive on the snail: the speed switch is on it, or this visit's try holds it there. */
  function snail() { return slow || snailTry; }

  /** The speed switch: the arrows drive slowly (on = true: the snail) or fast from the next step on – unless this visit's try holds it on the snail. */
  function setPace(on) {
    if (snailTry) return;
    if (on !== slow) { play('blip'); feel('snap'); }
    slow = on;
    ui.pace(on);
  }

  /**
   * The gravity switch: the world pulls with Earth's, the Moon's or Mars's gravity from the next step on (robot and
   * toys). tell = Hannes says a fact about that world.
   */
  function planet(key, tell = true) {
    w.setGravity(PLANETS[key]);
    state.planet = key;
    ui.gravity(key);
    if (tell) hannes.say('info', PLANET_SAYS[key], { icon: key });
    if (tell && key !== 'earth') diary.tried(key);
  }

  /**
   * True when plug ring i is awake: the plugs are, and the lesson gate lets him touch one of its wires (allow.wire – in
   * free play any; in a lesson only the step's own: its other rings are not shown).
   */
  const plugAwake = i => allow.button('plugs') && plugs[i].wires.some(k => allow.wire(built.robot.wires[k].from, built.robot.wires[k].to));

  /** Tap on plug ring i: pull plug i out, or push it back in (a side of wheels: one plug, every wheel of it stops). */
  function togglePlug(i) {
    if (!plugAwake(i)) return;
    const on = !wires.plugged(i);
    wires.plug(i, on);
    repower();
    relight();
    if (on) {
      feel('zap');
      warned.clear();
      hannes.say('success', 'powerBack', { icon: 'plug' });
    } else feel('snap');
  }

  /**
   * Slow motion: glide the pace (physics seconds per real second) down while slow motion lasts and back up after,
   * dt = real seconds since the last frame. It stops early when the robot is back on the ground.
   */
  function pace(dt) {
    if (state.slow > 0) state.slow = air.high ? state.slow - dt : 0;
    const want = state.slow > 0 ? (calm() ? SLOW.calm : SLOW.pace) : 1;
    state.pace += (want - state.pace) * (1 - Math.exp(-SLOW.ease * dt));
    if (Math.abs(want - state.pace) < 0.01) state.pace = want;
    return dt * state.pace;
  }

  /**
   * Draw every toy that moves (or has just stopped) between its last two poses; sleeping toys stay as drawn, and a prize
   * that is away is drawn at no size (once).
   */
  function drawToys(alpha) {
    toys.list.forEach(({ body, away }, i) => {
      const asleep = away || body.isSleeping();
      if (asleep && resting[i]) return;
      resting[i] = asleep;
      if (away) { hall.toyLooks.put(i, NOWHERE); return; }
      toyPoses.place(i, placer, asleep ? 1 : alpha);
      placer.updateMatrix();
      hall.toyLooks.put(i, placer.matrix);
    });
    hall.toyLooks.flush();
  }

  /**
   * Every drawn frame: each tool's ring and plumb line under where the tool is drawn now, in the colour of what closing
   * it would do, and the glow round the toy in reach (alpha: how far between the last two steps; dt: real seconds).
   */
  function drawAim(alpha, dt) {
    for (let i = 0; i < grab.tools.length; i++) {
      const tool = grab.tools[i], node = palms[i];
      gripAt.copy(tool.grip).applyQuaternion(node.quaternion).add(node.position);
      const state = tool.held >= 0 ? 'held' : tool.target < 0 ? 'idle' : tool.ready ? 'ready' : 'reach';
      aim.place(i, gripAt, tool.ground, tool.normal, state, dt);
    }
    if (grab.target >= 0) toyPoses.place(grab.target, shellPose, alpha);
    aim.glow(grab.target >= 0 ? hall.toyLooks.shape(grab.target) : null, shellPose, grab.ready ? 'ready' : 'reach', dt);
  }

  /**
   * Every drawn frame: the power meters (energy, what is asked of each source – or how long its fuse still rests), and
   * the robot's own lights, dim while the power sags or a source is tired, and almost dark while no source gives any
   * (or it has none at all).
   */
  function meters() {
    let live = false, dim = false;
    for (let i = 0; i < power.sources.length; i++) {
      const s = power.sources[i], over = s.load > s.capacity;
      live ||= s.live; dim ||= over || s.tired;
      ui.cell(i, s.left / s.full, s.rest ? s.rest / POWER.rest : s.load / s.capacity, s.rest ? 'rest' : s.tired ? 'tired' : over ? 'sag' : 'ok');
    }
    const shine = !live ? DIM.out : dim ? DIM.sag : 1;
    if (shine !== state.shine) lights.dim(state.shine = shine);
  }

  /**
   * Every drawn frame: each part on too strong a source glows orange at its sparkPoint, as hot as it is now
   * (on = false: every glow goes out, as he leaves the hall).
   */
  function heat(on = true) {
    let shown = 0;
    if (on) for (const u of power.users) {
      const level = heatOf(u);
      if (level > 0 && hall.fx.glow(shown, partPoint(u.n, partOf.get(u.n).def.sparkPoint, partAt), level)) shown++;
    }
    for (let i = shown; i < state.glows; i++) hall.fx.glow(i, null, 0);
    state.glows = shown;
  }

  /**
   * True while the robot is parked and may show its character by itself (src/gfx/character.js): it stands at rest,
   * upright, nothing drives it (no button, dance or program) and no lesson watches (a lesson's eyes belong elsewhere).
   */
  const parked = () => !lesson && !busy() && state.tipped === 0 && bot.main.isSleeping();

  /** True while he drives (a button held), the robot dances or runs his program. */
  function busy() {
    const { input } = ui;
    return state.dancing || state.program || !!(input.forward || input.turn || input.arm || input.claw || input.boost || input.throw || input.tilt || input.drop);
  }

  /**
   * The ghost of the run before (a lesson that keeps its first run: that one), drawn between its two steps for the time this run has been going – to the
   * robot's left, clear of it, with its small tag hung over it. @param {number} alpha
   */
  function drawGhost(alpha) {
    ghostDraw.set(ghosts.past);
    const at = ghosts.at();
    if (at) ghostDraw.place(at, alpha, home().yaw);
    const over = at && ghostDraw.over(above);
    ui.tagGhost(over ? screenPoint(camera, over, spot) : null);
  }

  /** Every drawn frame: run the physics steps that are due, draw between them, follow the robot, move the plug rings (while he arranges the hall: only that). */
  function frame(dt) {
    if (arranging.isOpen) { arranging.frame(dt); return; }
    const alpha = loop.advance(pace(dt));
    advance(calm() ? 0 : dt);                          // bay time (src/gfx/holo.js): the ghost's light and the pens' ink glint move with it
    state.song?.follow(loop.tick - state.danceTick + alpha);
    bot.sync(alpha);
    rival?.bot.sync(alpha);
    if (lesson?.ghost) drawGhost(alpha);
    const picked = userOf.get(servos[servo]?.n), faint = !!picked?.work && (picked.state === 'sag' || picked.state === 'weak');
    if ((state.strain >= STRAIN.ticks || faint) && !calm()) {   // a servo that strains, or moves on too little power, shakes its arm a little (drawn only)
      const off = HEAVY.shake * Math.sin((loop.tick + alpha) * STEP * HEAVY.hz * 2 * Math.PI);
      for (const node of shaking(servos[servo])) node.position.x += off;
    }
    gadgets.update(dt * state.pace, power.gains);
    character.update(dt, parked(), calm(), camera.position);
    drawToys(alpha);
    drawAim(alpha, dt);
    if (state.cutAt > loop.tick - 2) lawnLooks.show();   // tufts cut since the last frame
    clippings();
    follow.set(main.position.x, main.position.y + lift, main.position.z);
    if (hillView) follow.copy(HILL_VIEW.look);        // the hill's marks out: the camera looks at the slope's foot, not at the robot
    else if (seesawView) follow.set(hall.balance.at[0], hall.balance.pivot + seesawLook, hall.balance.at[1]);   // the lesson seesaw: its middle
    else if (ahead || rise || aside) {                  // looking ahead (up, aside): until the robot has gone that far along the way from its start – or only up or aside, all the time (the tilt table, the scale)
      const { pos: [hx, , hz] } = home(), gone = (follow.x - hx) * way.x + (follow.z - hz) * way.z;
      const k = ahead ? Math.min(Math.max(ahead - gone, 0), ahead) / ahead : 1;
      follow.addScaledVector(way, k * ahead);
      follow.y += k * rise;
      follow.x += k * aside * way.z; follow.z -= k * aside * way.x;   // (to the way's left)
    }
    orbit.follow(follow);
    ui.squares(feats.squares);
    ui.holding(hill.mark >= 0);                         // the let-go button shows while the robot is held on a mark
    tools.frame(dt, loop.tick + alpha);
    balance.frame(dt);
    meters();
    heat();
    if (state.dancing) ui.block(runner.block);
    if (state.program) shelf.block(runner.at, runner.round);
    if (bubble.speaking && runner.block?.b !== 'say') bubble.hide();
    if (bubble.speaking) bubble.place(screenPoint(camera, above.copy(main.position).setY(main.position.y + HEAD), spot));
    ui.air(boosters.level);
    for (let i = 0; i < plugs.length; i++) ui.placePlug(i, plugAwake(i) ? screenPoint(camera, wires.plugPoint(i, plugAt), spot) : null, wires.plugged(i));
    hum.set(bot.wheelSpeed());
  }
  frame(0);

  return /** @satisfies {Sealed} */ ({
    /** The hall is on screen: show the buttons, on Earth, a new visit's counts; Hannes says how to drive (when his manners allow: help.js). */
    enter() {
      planet('earth', false);
      deal();
      Object.assign(state, { used: 0, lifted: 0 });
      ui.show(true);
      hannes.tip('tip', 'driveTip', { icon: 'wheel' });
    },
    /** Back to the workshop: end any dance, tell the diary about the drive (and that the garden is left), hide the buttons, stop the hum, take away any message about the hall, put out any hot glow. */
    leave() {
      arranging.close();
      halt();
      card.close();
      heat(false);
      noteSquares();
      diary.closed('garden');
      diary.drive(robotData.id, { seconds: state.used * STEP, lift: state.lifted * STEP });
      ui.show(false);
      hum.set(0);
      hannes.hide();
    },
    /**
     * True while nothing moves: no dance and no slow motion, and the physics has put the robot and every toy to sleep
     * (the picture may be drawn calmly).
     */
    get still() { return !state.dancing && !state.program && state.pace === 1 && bot.main.isSleeping() && toys.still && (!tower || tower.phase === 'ready'); },
    /** True while he drives (a button held), the robot dances or runs his program: Hannes keeps his unasked tips back. */
    get busy() { return busy(); },
    /** The robot this drive was made for (the saved data), so the game can tell when his robot has changed. */
    robotData,
    /** The move its character plays by itself now ('' none: src/gfx/character.js). */
    get moving() { return character.moving; },
    /** True while the ghost of the run before is drawn (a lesson that keeps them). */
    get ghosted() { return ghostDraw.shown; },
    /** Where parts ns (their numbers) are in the hall now, as points: those this robot has (a lesson's pop is where parts come or go). @param {number[]} ns */
    pointsOf(ns) { return ns.filter(n => partOf.has(n)).map(n => partPoint(n, partOf.get(n).def.sparkPoint, new Vector3())); },
    /** A pop at these points – sparks, a thump and a chime: a lesson put parts on or took them off the robot in the hall. @param {Vector3[]} points */
    pop(points) {
      for (const p of points) hall.fx.sparks(p);
      play('thump');
      feel('bump');
      play('chime');
    },
    /**
     * A lesson watches this visit (src/ui/course.js), or none (null): its toys (the stage's, src/learn/stage.js) are set
     * out where it needs them – every other toy back in its place – its measuring tools set out (the tilt table too), the squares meter
     * starts at 0, and it sees a look after every physics step. Without a lesson, `has` = the measuring tools he has
     * for free play: a kit button for each, and the ones he put out last time are out again; `won` = the kinds of prize
     * toy he has won (the heavy bowling ball): in the hall in free play (a lesson sets out its own). A lesson asking for
     * a paced finish line (the stopwatch's) gets it laid first (pacedCourse: a short trial run behind the wipe).
     * @param {LessonWatch | null} watch
     * @param {Tools} [has]
     * @param {string[]} [won]
     * @param {string[]} [fresh] the prizes he won today: the first time he sees the hall after, each drops in
     * @param {boolean} [goingOn] the lesson's visit goes on with another robot (a step's ready robot put on in the hall): the speed switch stays as it is
     */
    async teach(watch, has = {}, won = [], fresh = [], goingOn = false) {
      // a paced line (the stopwatch's lesson): his robot test-driven, the line laid where it needs the try's seconds
      const paced = await pacedCourse(watch, built, courseStart).catch(e => { RA.report('RA-F03', 'trial run', e); return null; });
      course = paced ?? hall.finish;
      snailTry = !!paced?.slow;                                        // a try laid for the snail (3 seconds): driven on it, shown on the switch
      watch?.course(paced);
      arranging.close();
      lesson = watch;
      ghosts.for(watch?.ghost ? watch.id : '', watch?.ghostFirst);
      if (watch?.ghost) ghosts.next(robotData); else { ghostDraw.set(null); ui.tagGhost(null); }
      if ((watch?.id ?? '') !== trailOf) hall.fx.trail.clear();     // the last throws' dots stay from visit to visit of one lesson (or of free play)
      trailOf = watch?.id ?? '';
      deal();
      grab.letGo();
      if (watch) { noteSquares(); feats.reset(); state.noted = 0; }   // a lesson's visit measures from 0 (its check counts the same way)
      lessonStart = watch?.start ? clearAt(hall[watch.start].start) : null;
      if (watch && !goingOn) slow = false;                             // a lesson's visit starts on the hare (its steps may switch) – one that goes on with another robot keeps the switch
      ui.pace(snail(), snailTry);
      prizes = watch ? [] : won;
      sharing = watch?.share ?? [];
      if (!sameHall(builtWith, propsNow())) remake(spawn);         // a lesson's visit has the hall as built, free play his own
      toys.prizes(prizes);
      stage();
      coming = watch ? [] : fresh.filter(kind => won.includes(kind) && !arrived.has(kind));
      dropWait = DROP.wait;
      kit = watch ? {} : has;
      tools.set(watch ? watch.tools : Object.fromEntries(KIT.map(k => [k, k === 'clock' ? (kept.clock ? kit.clock : null) : !!kit[k] && kept[k]])), !!watch, course);
      tools.ui.kit(kit);
      for (const key of KIT) tools.ui.on(key, tools.isOut(key));
      const flag = watch?.flag ? flagSpot(built, home(), watch.flag) : null;   // (the tape's lesson: Hannes's flag drops as he comes in)
      if (flag) tools.plant(flag.at);
      watch?.planted(flag?.at ?? null);
      balance.teach(watch?.seesaw ?? null);
      standing();
      setRival(watch?.rival ?? '');
      ahead = rise = aside = 0;
      hillView = seesawView = false;
      ui.root.classList.toggle('measuring', !!watch && (tools.shown || !!watch.seesaw));   // (a lesson's tools count; the squares meter rests)
      if (watch?.seesaw) toSeesaw(watch.seesaw);                       // the lesson seesaw: the whole beam in the picture
      else if (table) toTable();                                            // on the tilt table, looking along its hinge
      else if (scale) toScale();                                       // on the scale
      else if (tower) toTower();                                       // in front of the drop tower, looking up it
      else if (tools.isOut('hill')) toHill();                          // the hill's marks: the slope's foot in the picture
      else if ((watch && tools.shown) || tools.isOut('clock') || tools.isOut('jump')) measureFromStart();   // the floor ahead, the flag, the course or the ramp in the picture
      else if (watch && throwers.arms.length) measureFromStart(THROWING);  // a throwing lesson: the arc in the picture
      else if (watch?.start === 'lane') measureFromStart(LANE_VIEW);      // the bowling lane: the pins in the picture
      else if (lessonStart) reset(lessonStart);                        // the lesson's own start
    },

    /** Where Hannes points in the hall (see onScreen). */
    onScreen,
    /** What shows later in the hall and is made ready with it (the servos' rings, the gadgets' puffs, the claws' aim marks). */
    later: () => [...glow.rings, ...gadgets.group.children, ...aim.meshes, ...(measuring() ? tools.meshes : []), ...balance.meshes],
    /** End this test drive for good: its robot, cables, buttons and physics world go (the hall itself stays). */
    dispose() {
      arranging.remove();
      tools.dispose();
      balance.dispose();
      shelf.remove();
      ui.remove();
      card.remove();
      gadgets.dispose();
      aim.dispose();
      lights.dispose();
      ghostDraw.dispose();
      disposeRobot(built.group);
      if (rivalBuilt) { hall.scene.remove(rivalBuilt.group); disposeRobot(rivalBuilt.group); }
      w.dispose();
    },
    frame,
    toGarden,
  });
}
