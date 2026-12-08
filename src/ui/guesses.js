// @ts-check
/* ---------------------------------------------------------------
   The pictures of guesses and of what happened, shared by the guess
   card (src/ui/course.js) and the lab notebook (src/ui/notebook.js):
   line drawings in the hologram's style on a 100 × 80 grid, so he
   needs no reading to tell them apart.
   - A named choice has its own drawing (PICTURES: an arm straight out
     or on the side; a robot standing or tipped over; tries that knock
     the same each time or not; a car on two wheels standing or on its
     nose; weights up high or down low; a narrow car or a wide one; a
     heavy and a light ball falling; the three worlds; a robot on a
     scale getting heavier or lighter; a car landing on its wheels or
     on its side; a car holding on the steep tilt table, or lying
     beside it; a robot on the gold star, or bumping into a crate; a
     turn to the left or to the right; chapter 9's: a robot asleep or one
   still waving its arm; one zooming with a star or one steaming; a car
   racing or creeping; a car under the shade's sail rushing on or asleep).
   - Sendillinn's choices are squares of the lab's grid: the whole grid,
     small, as he sees it (the start square gold), with the square – a
     coloured one ('red': predict.squares has where) in its colour, a
     named one ('C4') gold, its column and row lit.
   - A numbered choice ('n3') shows that many things of the lesson's
     kind (`predict.pictures`: batteries, floor squares, clock ticks,
     pins, dominoes, crates on a seat) – a guess drawn as outlines, what happened filled in, so
     the two lie side by side like picture bars (LEARNING P3: robot
     first, then pictures, the number last and small). A tilt result
     shows as the meter shows it: a robot that held is the top notch
     with a star ("14 ★", src/sim/tilt.js notchShown).
   - A flag's guess ('f6') is the robot seen from the side on a row of
     floor squares with a flag that many squares ahead of its nose;
     what the tape measured is the same robot with that many squares
     filled gold – drawn to the same scale (12 squares fill the row),
     so near and far look near and far.
   --------------------------------------------------------------- */
import { ICONS } from './icons.js';
import { notchShown } from '../sim/tilt.js';
import { named, LAYOUT as LAB } from '../scenes/lab.js';
import { SQUARE } from '../logic/run.js';

const SERVO = '<rect x="30" y="38" width="40" height="30" rx="6"/><ellipse cx="50" cy="38" rx="14" ry="4"/><circle class="gold" cx="70" cy="53" r="5"/>';
const CAR = '<rect x="14" y="44" width="40" height="16" rx="5"/><circle class="f" cx="22" cy="64" r="6"/><circle class="f" cx="46" cy="64" r="6"/><rect x="24" y="30" width="20" height="14" rx="4"/>';
// chapter 3's cars: on one axle, seen from the side (its two wheels one behind the other); the tower car seen from the front
const AXLE = '<rect x="26" y="40" width="48" height="14" rx="5"/><rect x="34" y="26" width="18" height="14" rx="4"/><circle class="f" cx="50" cy="60" r="8"/>';
const FRONT = '<rect x="36" y="42" width="28" height="12" rx="4"/><rect x="40" y="30" width="20" height="12" rx="4"/>';
// chapter 7's: the heavy ball (filled) and the light one (a gold outline) over a floor, at heights (cy) each
const BALLS = (heavy, light) => `<path d="M4 71h92"/><circle class="f" cx="32" cy="${heavy}" r="9"/><circle class="gold" cx="68" cy="${light}" r="9"/>`;
// a world as on the gravity switch (its 48 × 48 icon, larger, in the middle)
const WORLD = key => `<g transform="translate(22 12) scale(1.18)">${ICONS[key]}</g>`;
// chapter 3's Lokaverk: the tilt table steep (its hinge and lip at the right, moved `x` along) with `car` on it, drawn
// level and turned with the table; a car on its plate by the lip
const STEEP = (x, car) => `<path d="M4 74h92"/><g transform="translate(${x} 0) rotate(-34 88 70)"><rect x="18" y="66" width="72" height="5" rx="2"/><rect x="84" y="58" width="5" height="8" rx="1"/>${car}</g>`;
const ON_PLATE = '<rect x="56" y="50" width="24" height="9" rx="3"/><rect x="62" y="40" width="12" height="10" rx="2"/><circle class="f" cx="60" cy="62" r="4"/><circle class="f" cx="76" cy="62" r="4"/>';
// a gold star (the meter's "held") with its middle at (cx, cy)
const STAR = (cx, cy) => `<path class="gold f" transform="translate(${cx - 60} ${cy - 34}) scale(.6)" d="M100 34l7 16 17 1-13 11 4 17-15-9-15 9 4-17-13-11 17-1Z"/>`;
// chapter 9's: Zzz over a robot (it sleeps); the shade's sail on its posts over a car
const ZZZ = '<path class="gold" d="M64 22h8l-8 9h8M76 10h7l-7 8h7"/>';
const SAIL = '<path d="M14 71V12M86 71V12"/><path class="thick" d="M14 12q36 8 72 0"/>';
// Gírval's guess pictures: a wheel on the floor with a small cog on its hub (Hratt), with nothing (no gear) or with a big cog
// (Sterkt) – in the colours they have on the robot's wheels and on the gear button (Hratt cyan, Sterkt gold), drawn with the
// gear button's own cog icons; tint = the cog's colour class ('' = the picture's cyan)
const COG_ON_WHEEL = (cog, scale, tint = '') => `<path d="M4 71h92"/><circle class="thick" cx="50" cy="48" r="23"/><g transform="translate(50 48) scale(${scale}) translate(-24 -24)">${tint ? cog.replaceAll('class="f"', `class="${tint} f"`) : cog}</g>`;
// a robot on the scale's platform, an arrow beside it (down: heavier, up: lighter)
const SCALE = arrow => `<path d="M4 71h92"/><rect x="18" y="62" width="50" height="7" rx="2"/><rect x="28" y="38" width="30" height="24" rx="5"/><path class="gold thick" d="${arrow}"/>`;

// chapter 6's: the Kastari seen from the side (its housing on the floor at the left, its arm up and back, the cup at its
// tip), a floor ring further on, a wall of crates between; a lightning bolt or a battery box behind the Kastari
const CATAPULT = '<path d="M4 71h92"/><rect x="4" y="58" width="22" height="13" rx="3"/><path class="thick" d="M15 60L8 44"/><circle cx="8" cy="40" r="4"/>';
/** The thrown ball, a gold dot with its middle at (cx, cy). */
const BALL = (cx, cy) => `<circle class="gold f" cx="${cx}" cy="${cy}" r="4"/>`;
const RING = '<ellipse class="gold" cx="72" cy="70" rx="12" ry="3"/>';
const WALL = '<rect x="38" y="51" width="10" height="20" rx="1"/>';
const BOLT = '<path class="gold f" d="M34 50l-7 10h5l-2 9 8-11h-5l2-8Z"/>';
const CRANE = `${CAR}<path class="thick" d="M44 34L84 14"/><rect x="80" y="0" width="16" height="16" rx="2"/><path d="M4 71h92"/>`;   // a car holding a crate far out on a long arm
// chapter 4's drawing cart from above, its front up: the body, a wheel on each side of its middle
const CART = '<rect x="32" y="20" width="36" height="46" rx="7"/><rect class="f" x="20" y="33" width="9" height="18" rx="2"/><rect class="f" x="71" y="33" width="9" height="18" rx="2"/>';
const BOX = '<rect x="28" y="56" width="10" height="15" rx="2"/><path class="f" d="M34 59l-3 5h3l-1 4 3-5h-3Z"/>';

/**
 * The named choices: out – a servo with its arm straight out of the top ring; side – the arm on the ring on its side;
 * stays – a robot holding a crate up on a long arm, standing; tips – the robot lying on its side, its wheels in the
 * air, the crate on the floor; same – three bars of pins the same height; differ – three bars of different heights;
 * stands – a car on one axle standing level, nose – the same car down on its nose; high – the tower car seen from the
 * front with a gold weight up on a post, low – the weight down low between its wheels; narrow – the tower car on
 * wheels close together, wide – its wheels out on arms; holds – a car standing on the steep tilt table and a star, falls –
 * the table steep and the car lying on its side beside it; goal – a robot on a square under a gold star, crate – a robot
 * against a crate, bump lines over it; left, right – a big arrow turning a quarter that way; slow – the snail pushing
 * the ball, fast – the hare; beach – the big beach ball, bowling – the heavy bowling ball; allStop – the robot with a
 * Zzz, armGoes – the robot with its arm swinging up; better – a robot rushing with a star, hot – a robot with steam
 * rising off it; faster – a car racing (long lines), slower – a car creeping (one short line, a snail's shell); goes – a
 * car rushing under the shade's sail, crawls – the car asleep under it; chapter 9's hill: further – a ball high on a slope and a
 * long gold arrow across the floor, equal – a high ball and a low one with two arrows of the same length; chapter 10's: stack –
 * a crate on top of another, up – a crate held up on a fork's tines over another; now – ▶ and the car right beside it, later
 * – ▶, an hourglass and the car; front – the start square with an arrow pointing away (as the robot starts), back – the arrow
 * pointing back; weight, speed, unsure – the weight's, the hare's and the question mark's icon (Sanngjörn prófun); chapter 6's: straight – the Kastari's ball flying on in a straight line, arc – in an arc down to the
 * floor; strong – a lightning bolt by the Kastari and a long arc, plain – a battery box and the same arc (the one that
 * throws further); short, in, long – an arc coming down before a floor ring, in it, past it; over – an arc over a wall
 * into the ring, bump – the ball hitting the wall; chapter 5's: shortArm, longArm – a car holding a crate up on a short
 * arm, on a long one; atFront, atBack – a car holding a crate far out, a weight on its front or its back; leftDown, rightDown, levelBeam – the seesaw's beam
 * with its left end down, its right end down, level; claw, gripper
 * – the claw's fingers or the Gripur's wide jaws over a crate; chapter 4's: square – a pen's line round a square, stairs –
 * a line going up in steps; frontPen, middlePen – the drawing cart from above, its pen (gold) on its front or in its
 * middle between the wheels. None of them hints at the answer.
 */
const PICTURES = {
  stack: '<path d="M4 71h92"/><rect x="35" y="41" width="30" height="30" rx="3"/><rect class="gold" x="35" y="10" width="30" height="30" rx="3"/>',
  up: '<path d="M4 71h92"/><rect x="35" y="41" width="30" height="30" rx="3"/><rect class="gold" x="35" y="2" width="30" height="24" rx="3"/><path class="thick" d="M30 28h40"/><path class="dash" d="M50 30v8"/>',
  now: `<g transform="translate(2 18) scale(.75)">${ICONS.play}</g><g transform="translate(40 0)">${CAR}</g><path d="M4 71h92"/>`,
  later: `<g transform="translate(0 2) scale(.6)">${ICONS.play}</g><g transform="translate(0 38) scale(.6)">${ICONS.hourglass}</g><g transform="translate(40 0)">${CAR}</g><path d="M4 71h92"/>`,
  front: '<rect class="dash" x="26" y="40" width="48" height="34" rx="2"/><path class="gold thick" d="M50 62V14"/><path class="gold f" d="M36 24l14-18 14 18Z"/>',
  back: '<rect class="dash" x="26" y="6" width="48" height="34" rx="2"/><path class="gold thick" d="M50 18v48"/><path class="gold f" d="M36 56l14 18 14-18Z"/>',
  out: `${SERVO}<rect class="gold f" x="46" y="6" width="8" height="32" rx="3"/>`,
  side: `${SERVO}<rect class="gold f" x="72" y="20" width="8" height="34" rx="3" transform="rotate(30 76 53)"/>`,
  stays: `${CAR}<path class="gold" d="M44 37L80 18"/><rect class="gold" x="74" y="6" width="14" height="14" rx="2"/><path d="M4 71h92"/>`,
  same: '<path d="M8 71h84"/><rect class="gold" x="18" y="30" width="14" height="41" rx="2"/><rect class="gold" x="43" y="30" width="14" height="41" rx="2"/><rect class="gold" x="68" y="30" width="14" height="41" rx="2"/><path class="dash" d="M10 26h80"/>',
  differ: '<path d="M8 71h84"/><rect class="gold" x="18" y="40" width="14" height="31" rx="2"/><rect class="gold" x="43" y="14" width="14" height="57" rx="2"/><rect class="gold" x="68" y="52" width="14" height="19" rx="2"/>',
  stands: `${AXLE}<path d="M4 71h92"/><path class="gold" d="M18 30l-6-4M82 30l6-4M50 14v-8"/>`,
  nose: `<g transform="rotate(16 50 60)">${AXLE}</g><path d="M4 71h92"/><path class="gold" d="M78 74l12-2M76 78l14 0"/>`,
  high: `${FRONT}<rect x="46" y="12" width="8" height="18"/><rect class="gold f" x="36" y="2" width="28" height="12" rx="3"/><circle class="f" cx="34" cy="62" r="8"/><circle class="f" cx="66" cy="62" r="8"/><path d="M4 71h92"/>`,
  low: `${FRONT}<rect class="gold f" x="38" y="54" width="24" height="10" rx="3"/><circle class="f" cx="30" cy="62" r="8"/><circle class="f" cx="70" cy="62" r="8"/><path d="M4 71h92"/>`,
  narrow: `${FRONT}<rect x="46" y="12" width="8" height="18"/><rect x="38" y="4" width="24" height="10" rx="3"/><circle class="gold f" cx="34" cy="62" r="8"/><circle class="gold f" cx="66" cy="62" r="8"/><path d="M4 71h92"/>`,
  wide: `${FRONT}<rect x="46" y="12" width="8" height="18"/><rect x="38" y="4" width="24" height="10" rx="3"/><path d="M36 50H14M64 50h22"/><circle class="gold f" cx="12" cy="62" r="8"/><circle class="gold f" cx="88" cy="62" r="8"/><path d="M4 71h92"/>`,
  heavy: `${BALLS(60, 24)}<path class="dash" d="M32 14v34"/>`,
  light: `${BALLS(24, 60)}<path class="dash" d="M68 14v34"/>`,
  together: `${BALLS(60, 60)}<path class="gold dash" d="M14 46h72"/>`,
  earth: WORLD('earth'),
  moon: WORLD('moon'),
  mars: WORLD('mars'),
  heavier: SCALE('M82 16v36M74 44l8 8 8-8'),
  lighter: SCALE('M82 52V16M74 24l8-8 8 8'),
  wheels: `${CAR}<path d="M4 71h92"/><path class="gold" d="M10 24q10-14 24-6M60 24q10-8 22 0"/>`,
  flip: `<g transform="rotate(90 40 52)">${CAR}</g><path d="M4 71h92"/><path class="gold" d="M70 30q10 6 6 18M80 22q14 10 8 28"/>`,
  holds: `${STEEP(0, ON_PLATE)}${STAR(24, 14)}`,
  falls: `${STEEP(-16, '')}<rect x="80" y="50" width="9" height="24" rx="3"/><rect x="89" y="56" width="9" height="12" rx="2"/><circle class="f" cx="76" cy="54" r="4"/><circle class="f" cx="76" cy="70" r="4"/><path class="gold" d="M58 24q12 2 16 16M64 14q18 4 22 24"/>`,
  goal: `<path d="M4 71h92"/><rect class="dash" x="14" y="62" width="40" height="9"/>${CAR}${STAR(34, 14)}`,
  crate: `<path d="M4 71h92"/>${CAR}<rect class="gold" x="58" y="34" width="32" height="32" rx="3"/><path class="gold" d="M58 24l-4-8M70 20v-9M82 24l4-8"/>`,
  allStop: `${CAR}<path d="M4 71h92"/>${ZZZ}`,
  armGoes: `${CAR}<path d="M4 71h92"/><path class="gold thick" d="M44 34L64 16"/><path class="gold" d="M72 10q10 6 8 18M80 4q14 10 10 28"/>`,
  better: `${CAR}<path d="M4 71h92"/><path class="gold" d="M2 46h8M0 54h10M4 62h6"/>${STAR(78, 22)}`,
  hot: `${CAR}<path d="M4 71h92"/><path class="gold thick" d="M24 26c-4-4 4-7 0-11M34 26c-4-4 4-7 0-11M44 26c-4-4 4-7 0-11"/>`,
  faster: `<g transform="translate(30 0)">${CAR}</g><path d="M4 71h92"/><path class="gold thick" d="M4 46h34M8 54h30M12 62h24"/>`,
  slower: `${CAR}<path d="M4 71h92"/><path class="gold" d="M4 54h6"/><path class="gold" d="M64 70a11 11 0 1 1 20 0M70 70a5 5 0 1 1 9 0"/><path class="gold" d="M60 70h32"/>`,
  goes: `${SAIL}<g transform="translate(18 0)">${CAR}</g><path d="M4 71h92"/><path class="gold thick" d="M20 50h8M22 58h10"/>`,
  crawls: `${SAIL}<g transform="translate(18 0)">${CAR}</g><path d="M4 71h92"/><g transform="translate(-6 10)">${ZZZ}</g>`,
  further: '<path d="M4 71h92"/><path class="f" d="M6 24l30 47H6Z"/><circle class="gold f" cx="15" cy="26" r="6"/><path class="gold thick" d="M42 62h46M80 54l8 8-8 8"/>',
  equal: '<path d="M4 71h92"/><path class="f" d="M6 24l30 47H6Z"/><circle class="gold f" cx="15" cy="26" r="6"/><circle class="gold f" cx="26" cy="46" r="6"/><path class="gold thick" d="M44 30h30M66 22l8 8-8 8M44 56h30M66 48l8 8-8 8"/>',
  left: '<path class="gold thick" d="M70 70V42q0-16-16-16H26"/><path class="gold f" d="M28 12L10 26l18 14Z"/>',
  right: '<path class="gold thick" d="M30 70V42q0-16 16-16h28"/><path class="gold f" d="M72 12l18 14-18 14Z"/>',
  slow: `<g transform="translate(8 22)">${ICONS.slow}</g><circle class="gold" cx="76" cy="58" r="13"/><path d="M4 71h92"/>`,
  fast: `<g transform="translate(8 22)">${ICONS.fast}</g><circle class="gold" cx="76" cy="58" r="13"/><path d="M4 71h92"/>`,
  beach: '<circle class="gold" cx="50" cy="44" r="26"/><path class="gold" d="M50 18c-11 8-11 44 0 52M50 18c11 8 11 44 0 52M24 38h52"/><path d="M4 71h92"/>',
  bowling: '<circle class="gold f" cx="50" cy="51" r="20"/><circle cx="43" cy="42" r="3"/><circle cx="53" cy="39" r="3"/><circle cx="52" cy="50" r="3.4"/><path d="M4 71h92"/>',
  tips: '<rect x="46" y="27" width="16" height="40" rx="5"/><circle class="f" cx="68" cy="35" r="6"/><circle class="f" cx="68" cy="59" r="6"/><rect x="32" y="37" width="14" height="20" rx="4"/><path class="gold" d="M38 62L20 59"/><rect class="gold" x="6" y="57" width="14" height="14" rx="2"/><path d="M4 71h92"/><path class="gold" d="M80 18q8 6 4 16M86 12q12 10 6 24"/>',
  straight: `${CATAPULT}<path class="gold dash" d="M20 38H86"/>${BALL(90, 38)}`,
  arc: `${CATAPULT}<path class="gold dash" d="M20 38Q54 -10 86 64"/>${BALL(88, 66)}`,
  strong: `${CATAPULT}${BOLT}<path class="gold dash" d="M20 38Q56 -12 88 64"/>${BALL(90, 66)}`,
  plain: `${CATAPULT}${BOX}<path class="gold dash" d="M20 38Q56 -12 88 64"/>${BALL(90, 66)}`,
  short: `${CATAPULT}${RING}<path class="gold dash" d="M20 38Q38 10 54 64"/>${BALL(56, 66)}`,
  in: `${CATAPULT}${RING}<path class="gold dash" d="M20 38Q50 0 72 64"/>${BALL(74, 66)}`,
  long: `${CATAPULT}${RING}<path class="gold dash" d="M20 38Q62 -14 90 64"/>${BALL(92, 66)}`,
  over: `${CATAPULT}${WALL}${RING}<path class="gold dash" d="M20 38Q50 -6 72 64"/>${BALL(74, 66)}`,
  shortArm: `${CAR}<path class="gold thick" d="M44 34L58 22"/><rect class="gold" x="54" y="6" width="16" height="16" rx="2"/><path d="M4 71h92"/>`,
  longArm: `${CAR}<path class="gold thick" d="M44 34L84 14"/><rect class="gold" x="80" y="0" width="16" height="16" rx="2"/><path d="M4 71h92"/>`,
  atFront: `${CRANE}<rect class="gold f" x="52" y="36" width="12" height="10" rx="2"/>`,
  atBack: `${CRANE}<rect class="gold f" x="4" y="36" width="12" height="10" rx="2"/>`,
  leftDown: '<path d="M4 71h92"/><path class="f" d="M50 52l-9 19h18Z"/><path class="gold thick" d="M10 60L90 40"/>',
  rightDown: '<path d="M4 71h92"/><path class="f" d="M50 52l-9 19h18Z"/><path class="gold thick" d="M10 40L90 60"/>',
  levelBeam: '<path d="M4 71h92"/><path class="f" d="M50 52l-9 19h18Z"/><path class="gold thick" d="M10 50H90"/><path class="gold dash" d="M10 40H90"/>',
  claw: '<path d="M4 71h92"/><rect x="30" y="45" width="40" height="26" rx="2"/><path class="gold thick" d="M42 12v22l6 6M58 12v22l-6 6"/><path d="M42 12h16M50 12V2"/>',
  gripper: '<path d="M4 71h92"/><rect x="30" y="45" width="40" height="26" rx="2"/><path class="gold thick" d="M24 16v38h6M76 16v38h-6"/><path d="M24 16h52M50 16V2"/>',
  bump: `${CATAPULT}${WALL}${RING}<path class="gold dash" d="M20 38Q32 26 40 42"/>${BALL(42, 46)}<path class="gold" d="M34 50l-5 4M36 56l-6 1M48 36l5-4"/>`,
  square: '<path class="gold thick" d="M30 66V18h40v48Z"/><circle class="f" cx="30" cy="66" r="5"/>',
  stairs: '<path class="gold thick" d="M12 68h19V52h19V36h19V20h19"/><circle class="f" cx="12" cy="68" r="5"/>',
  frontPen: `${CART}<path class="gold" d="M50 15v5"/><circle class="gold f" cx="50" cy="9" r="6"/>`,
  gFast: COG_ON_WHEEL(ICONS.cogSmall, 0.68),
  gNone: '<path d="M4 71h92"/><circle class="thick" cx="50" cy="48" r="23"/><circle class="f" cx="50" cy="48" r="3.5"/>',
  gStrong: COG_ON_WHEEL(ICONS.cogBig, 0.86, 'gold'),
  wSmall: '<path d="M4 71h92"/><circle cx="16" cy="65" r="6"/><path class="gold thick" d="M16 71h38"/><path class="gold dash" d="M54 64v12"/>',
  wBig: '<path d="M4 71h92"/><circle cx="16" cy="62" r="9"/><path class="gold thick" d="M16 71h57"/><path class="gold dash" d="M73 64v12"/>',
  wSame: '<path d="M4 38h92M4 71h92"/><circle cx="16" cy="31" r="7"/><path class="gold thick" d="M16 38h44"/><circle cx="16" cy="64" r="7"/><path class="gold thick" d="M16 71h44"/>',
  rSmall: `${CAR}<path d="M4 71h92"/><path class="gold thick" d="M60 50h30M64 58h26"/>`,
  rBig: '<rect x="14" y="38" width="40" height="14" rx="5"/><circle class="f" cx="24" cy="60" r="11"/><circle class="f" cx="46" cy="60" r="11"/><rect x="24" y="26" width="20" height="12" rx="4"/><path d="M4 71h92"/><path class="gold thick" d="M60 50h30M64 58h26"/>',
  rSame: `<g transform="translate(0 -22) scale(.7)">${CAR}</g><g transform="translate(0 6) scale(.7)">${CAR}</g><path d="M4 71h92"/><path class="gold thick" d="M64 24h26M64 52h26"/>`,
  lineAhead: '<path class="gold thick" d="M50 70V16"/><path class="gold f" d="M37 26l13-20 13 20Z"/>',
  curveLeft: '<path class="gold thick" d="M62 70Q62 38 36 24"/><path class="gold f" d="M24 32l4-22 16 16Z"/>',
  curveRight: '<path class="gold thick" d="M38 70Q38 38 64 24"/><path class="gold f" d="M76 32l-4-22-16 16Z"/>',
  smallWheels: `${CAR}<path d="M4 71h92"/>`,
  snailSwitch: `<g transform="translate(26 14) scale(1.1)">${ICONS.slow}</g><path d="M4 71h92"/>`,
  manyBatteries: '<path d="M4 71h92"/><rect x="14" y="38" width="20" height="33" rx="3"/><rect x="40" y="38" width="20" height="33" rx="3"/><rect x="66" y="38" width="20" height="33" rx="3"/><path class="gold f" d="M26 46l-8 11h6l-2 9 9-12h-6Z"/><path class="gold f" d="M52 46l-8 11h6l-2 9 9-12h-6Z"/><path class="gold f" d="M78 46l-8 11h6l-2 9 9-12h-6Z"/>',
  weight: `<g transform="translate(22 12) scale(1.18)">${ICONS.weight}</g>`,
  speed: `<g transform="translate(22 12) scale(1.18)">${ICONS.fast}</g>`,
  unsure: `<g transform="translate(22 12) scale(1.18)">${ICONS.unknown}</g>`,
  onFloor: `${CAR}<path d="M4 71h92"/><path class="gold thick" d="M58 66h12"/>`,
  onIce: `${CAR}<path d="M4 71h92"/><path class="gold thick" d="M58 66h34"/><path class="gold" d="M66 78l6-6M78 78l6-6M90 78l4-4"/>`,
  middlePen: `${CART}<circle class="dash" cx="50" cy="42" r="10"/><circle class="gold f" cx="50" cy="42" r="6"/>`,
};

/** One thing of each kind, drawn in a 14 × 18 box at (0, 0): a battery, a floor square, a clock tick, a pin, a domino, a tilt-meter notch, a ball. */
const THINGS = {
  battery: '<rect x="1" y="3" width="12" height="15" rx="2"/><path d="M5 1h4"/><path class="f" d="M8 6l-3 5h3l-1 4 3-5H7Z"/>',
  square: '<rect x="1" y="3" width="12" height="12" rx="1"/>',
  clock: '<circle cx="7" cy="9" r="6"/><path d="M7 9V5M7 9l3 2"/>',
  pin: '<path d="M7 1.5a2 2 0 0 1 1.6 3.2c-.6.9-.2 2.3.6 4.3s1.3 6.5-2.2 7.5c-3.5-1-3-5.5-2.2-7.5s1.2-3.4.6-4.3A2 2 0 0 1 7 1.5Z"/>',
  domino: '<rect x="3.5" y="1.5" width="7" height="15" rx="1.5"/><circle class="f" cx="7" cy="6" r="1"/><circle class="f" cx="7" cy="12" r="1"/>',
  notch: '<path d="M1.5 16.5h11L1.5 6Z"/>',
  ball: '<circle cx="7" cy="10" r="6"/><path d="M3.6 8q1-3.4 4.4-3.8"/>',
  seat: '<rect x="1.5" y="4" width="11" height="11" rx="2"/><path d="M1.5 9.5h11"/>',
};
const ROW = 6, CAP = 18;                 // things in a row; at most this many drawn (the number stays beside them)

/**
 * How many things of `kind` stand for `n`, and the number written under them: the tilt meter's result as the meter
 * shows it (a robot that held: the top notch and a star), else n itself.
 * @param {string} kind
 * @param {number} n
 */
function counted(kind, n) {
  if (kind !== 'notch') return { count: n, text: String(n) };
  const { notch, held } = notchShown(n);
  return { count: notch, text: held ? `${notch} ★` : String(notch) };
}

/**
 * `n` things of `kind` in rows of ROW (at most CAP), as SVG inside a 100 × 80 picture; filled = what happened (solid
 * gold), else a guess (outlines). The number itself, small, under them.
 * @param {string} kind
 * @param {number} n
 * @param {boolean} filled
 */
function things(kind, n, filled) {
  const { count, text } = counted(kind, n), shown = Math.min(count, CAP), cols = Math.min(shown, ROW), rows = Math.ceil(shown / ROW) || 1, x0 = 50 - (cols * 16) / 2;
  const items = Array.from({ length: shown }, (_, i) =>
    `<g class="${filled ? 'gold solid' : ''}" transform="translate(${x0 + (i % ROW) * 16} ${40 - rows * 10 + Math.floor(i / ROW) * 20})">${THINGS[kind]}</g>`).join('');
  return `${items}<text x="50" y="77" class="num">${text}</text>`;
}

const LANE = { x: 21, floor: 68, room: 77, most: 12 };   // the flag pictures: the robot's nose at x, the floor's top, the row's length for `most` squares

/**
 * The robot on its row of floor squares, seen from the side and facing right (its nose at LANE.x), with `n` squares
 * ahead of it marked: a flag standing at the end of the n-th (the guess) – or, filled = what the tape measured, the n
 * squares filled gold. The number, small, over the end of them.
 * @param {number} n
 * @param {boolean} filled
 */
function lane(n, filled) {
  const { x, floor, room, most } = LANE, w = room / Math.max(most, n), end = x + n * w;
  const robot = `<rect x="${x - 20}" y="${floor - 22}" width="19" height="13" rx="4"/><rect x="${x - 15}" y="${floor - 33}" width="11" height="11" rx="3"/><circle class="gold f" cx="${x - 7}" cy="${floor - 28}" r="2"/><circle class="f" cx="${x - 16}" cy="${floor - 4}" r="3.5"/><circle class="f" cx="${x - 5}" cy="${floor - 4}" r="3.5"/>`;
  const squares = Array.from({ length: Math.max(most, n) }, (_, i) =>
    `<rect class="${i < n ? `gold${filled ? ' solid' : ''}` : ''}" x="${(x + i * w + 0.8).toFixed(1)}" y="${floor + 1}" width="${(w - 1.6).toFixed(1)}" height="6" rx="1" stroke-width="1.5"/>`).join('');
  const marker = filled ? `<path class="gold thick" d="M${end.toFixed(1)} ${floor - 6}v14"/>`
    : `<path class="gold" d="M${end.toFixed(1)} ${floor}V${floor - 44}"/><path class="gold f" d="M${end.toFixed(1)} ${floor - 44}l-15 6 15 6Z"/>`;
  return `<path d="M2 ${floor}h96"/>${squares}${robot}${marker}<text x="${Math.min(end, 90).toFixed(1)}" y="${floor - (filled ? 12 : 50)}" class="num">${n}</text>`;
}

/**
 * Sendillinn's square for choice `key` of a lesson's guess (src/scenes/lab.js): a coloured one (predict.squares: its
 * [column, row], drawn in colour `key`) or a named one ('C4': gold, its column and row lit) – else null.
 * @param {NonNullable<LessonRecord['predict']>} predict
 * @param {string} key
 */
function squareOf(predict, key) {
  const at = predict.squares?.[key];
  if (at) return { c: at[0], r: at[1], tint: key, cross: false };
  const square = named(key);
  return square && { ...square, tint: 'gold', cross: true };
}

/**
 * The lab's grid, small, as he sees it from the camera's side: every square a faint outline, the start square gold with
 * the robot's way as an arrow, and `square` (squareOf) filled in its colour, a ring round it – a named square's column and
 * row lit, its name under the grid.
 * @param {{ c: number, r: number, tint: string, cross: boolean }} square
 * @param {string} key
 */
function gridPicture(square, key) {
  const size = 2 * LAB.grid + 1, cell = 7, x0 = 50 - (size * cell) / 2;
  /** The top left corner of square (c, r) in the picture. */
  const corner = (c, r) => [x0 + (c + LAB.grid) * cell, 2 + (r + LAB.grid) * cell];
  const cells = Array.from({ length: size * size }, (_, k) => {
    const c = (k % size) - LAB.grid, r = Math.floor(k / size) - LAB.grid, [x, y] = corner(c, r);
    const lit = square.cross && (c === square.c || r === square.r);
    return `<rect class="${lit ? 'gold solid' : 'dim'}" x="${x + 0.6}" y="${y + 0.6}" width="${cell - 1.2}" height="${cell - 1.2}" stroke-width="0.8"/>`;
  }).join('');
  const [sx, sy] = corner(0, LAB.spawn.pos[2] / SQUARE), [tx, ty] = corner(square.c, square.r);
  return `${cells}<rect class="gold" x="${sx + 0.6}" y="${sy + 0.6}" width="${cell - 1.2}" height="${cell - 1.2}" stroke-width="1.4"/>`
    + `<path class="gold f" d="M${sx + 3.5} ${sy + 1.4}l2.6 4h-5.2Z"/>`
    + `<rect class="${square.tint} f" x="${tx - 1}" y="${ty - 1}" width="${cell + 2}" height="${cell + 2}" rx="1.5" stroke-width="1"/>`
    + `<rect class="${square.tint}" x="${tx - 4}" y="${ty - 4}" width="${cell + 8}" height="${cell + 8}" rx="3" stroke-width="1.6"/>`
    + (square.cross ? `<text x="50" y="78" class="num">${key}</text>` : '');
}

/** The drawing of choice `key` of a lesson's guess: its own (PICTURES), or Sendillinn's square on the small grid – else undefined. */
const drawing = (predict, key) => {
  const square = squareOf(predict, key);
  return square ? gridPicture(square, key) : PICTURES[key];
};

/**
 * The picture of choice `choice` of a lesson's guess (`predict` of its record): its own drawing, a flag that many
 * squares ahead ('f6'), a square's name ('C4'), or that many things ('n3').
 * @param {NonNullable<LessonRecord['predict']>} predict
 * @param {string} choice
 */
export const choicePicture = (predict, choice) => drawing(predict, choice) ?? (predict.flag ? lane(+choice.slice(1), false) : things(predict.pictures, +choice.slice(1), false));

/**
 * The picture of what happened (a lesson's result, src/learn/engine.js RESULTS): the drawing of the choice that
 * happened (a square's name: the small grid), the squares the tape measured (a flag's guess), or that many things, filled in – also for a numbered
 * choice that is the answer ('n8').
 * @param {NonNullable<LessonRecord['predict']>} predict
 * @param {string | number} result
 */
export function resultPicture(predict, result) {
  const n = typeof result === 'number' ? result : /^n\d+$/.test(result) ? +result.slice(1) : null;   // (a numbered answer: 'n8')
  if (n === null) return drawing(predict, result) ?? '';
  return predict.flag ? lane(n, true) : things(predict.pictures, n, true);
}

/**
 * His tries as picture bars (a lesson's tally, src/learn/engine.js): a gold bar per try, as tall as what it measured
 * (pins: ten fill it), its number under it – the first chart of his own (LEARNING P15). kind: what the tries count
 * (the lesson's `predict.pictures`: a tilt try that held is the top notch's bar, "14 ★").
 * With `marks` (one per bar: { slow, batteries }) each bar carries two small icons under it – the snail or the hare, and its
 * battery boxes – so the numbers say which run was which; the bars then stand a little higher on the picture.
 * @param {number[]} counts
 * @param {string} [kind]
 * @param {{ slow: boolean, batteries: number }[]} [marks]
 */
export function tallyPicture(counts, kind = '', marks = []) {
  const bars = counts.map(n => counted(kind, n)), most = Math.max(10, ...bars.map(b => b.count)), w = 100 / counts.length;
  const base = marks.length ? 52 : 62;
  return `<path d="M2 ${base}h96"/>${bars.map(({ count, text }, i) => {
    const h = (base - 6) * count / most, x = i * w + w / 2, m = marks[i];
    const icons = m ? `<g transform="translate(${x - 16} ${base + 2}) scale(.27)">${ICONS[m.slow ? 'slow' : 'fast']}</g>${Array.from({ length: m.batteries }, (_, k) => `<g transform="translate(${x - 1 + k * 6.2} ${base + 3}) scale(.45)">${THINGS.battery}</g>`).join('')}` : '';
    return `<rect class="gold solid" x="${x - 6}" y="${base - h}" width="12" height="${h}" rx="2"/>${icons}<text x="${x}" y="78" class="num">${text}</text>`;
  }).join('')}`;
}

/** A whole <svg> for a picture made by choicePicture, resultPicture or tallyPicture (styled by .l-pic in course.css). @param {string} inside */
export const pictureSvg = inside => `<svg class="l-pic" viewBox="0 0 100 80" aria-hidden="true">${inside}</svg>`;

// Sanngjörn prófun's two runs on the guess card, on a 200 × 124 grid: two set-ups side by side (the left in the middle of the left half, the
// right in the middle of the right half) in rows – the robot, its extra batteries, its speed – and under them the pins each knocked
const SETUP = { left: 50, right: 150, rows: [{ key: 'robot', y: 2 }, { key: 'weight', y: 32 }, { key: 'speed', y: 62 }], row: 28, pins: 96 };
/** What each row draws for a run's set-up (its middle at cx, the row's top at y): the robot, its battery boxes (as many as it really had), the snail or the hare. */
const SETUP_ROWS = {
  robot: (cx, y) => `<g transform="translate(${cx - 18.7} ${y - 13.5}) scale(.55)">${CAR}</g>`,
  weight: (cx, y, run) => Array.from({ length: run.batteries }, (_, i) => `<g transform="translate(${cx + (i - (run.batteries - 1) / 2) * 14 - 6} ${y + 5}) scale(.9)">${THINGS.battery}</g>`).join(''),
  speed: (cx, y, run) => `<g transform="translate(${cx - 14} ${y}) scale(.58)">${ICONS[run.slow ? 'slow' : 'fast']}</g>`,
};

/**
 * The two runs Hannes showed, as a picture for the guess card (src/ui/course.js): each side its robot with the battery boxes it really
 * had and the snail or the hare it ran on; under each the pins it knocked (ten in a row, the knocked ones gold). `lit` = the rows
 * that differ: both sides glow.
 * @param {{ pins: number, slow: boolean, batteries: number }[]} runs  the left and the right run
 * @param {string[]} [lit]
 */
export function setupsSvg(runs, lit = []) {
  const { left, right, rows, row } = SETUP;
  const strips = rows.map(({ key, y }) => {
    return `<g class="row${lit.includes(key) ? ' on' : ''}"><rect class="hit" x="2" y="${y}" width="196" height="${row}" rx="6"/>${SETUP_ROWS[key](left, y, runs[0])}${SETUP_ROWS[key](right, y, runs[1])}</g>`;
  }).join('');
  const knocked = [left, right].map((cx, side) => Array.from({ length: 10 }, (_, i) =>
    `<g class="${i < runs[side].pins ? 'gold solid' : 'dim'}" transform="translate(${cx - 46 + i * 9.4} ${SETUP.pins}) scale(.66)">${THINGS.pin}</g>`).join('')).join('');
  return `<svg class="l-pic l-sets" viewBox="0 0 200 124" aria-hidden="true"><path class="dash dim" d="M100 2v120"/>${strips}${knocked}</svg>`;
}
