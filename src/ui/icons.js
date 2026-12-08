// @ts-check
/* ---------------------------------------------------------------
   Our own icon drawings, shared by Hannes and the buttons. Each is SVG
   on a 48 × 48 grid: lines take the current text colour; class "f"
   fills a shape with it, class "thick" draws a bolder line. The
   stylesheet sets the line width (see .icon in ui/drive.css and .h-icon in
   hannes.css). iconSvg(name) gives a whole <svg> ready for a button.
   --------------------------------------------------------------- */

/** The same shape drawn `count` times around the middle of a 48-unit icon (teeth of a gear, spokes of a wheel). */
const around = (shape, count) => Array.from({ length: count }, (_, i) => `<g transform="rotate(${i * 360 / count} 24 24)">${shape}</g>`).join('');

/**
 * A cog with its middle at (24, 24): `teeth` chunky teeth reaching out to radius `outer` from a body of radius `inner`, and a
 * round hole of radius `hole` (drawn filled: the body and teeth are one shape with the hole cut out, class "f" – or, filled =
 * false, only its outline in the line colour).
 */
function cog(outer, inner, teeth, hole, filled = true) {
  const step = (Math.PI * 2) / teeth, point = (r, a) => `${(24 + r * Math.sin(a)).toFixed(2)} ${(24 - r * Math.cos(a)).toFixed(2)}`;
  const rim = Array.from({ length: teeth }, (_, i) => {
    const a = i * step;
    return `${i ? 'L' : 'M'}${point(inner, a - step * 0.3)}L${point(outer, a - step * 0.18)}L${point(outer, a + step * 0.18)}L${point(inner, a + step * 0.3)}`;
  }).join('');
  return `<path${filled ? ' class="f"' : ''} fill-rule="evenodd" d="${rim}ZM${24 + hole} 24a${hole} ${hole} 0 1 0 ${-2 * hole} 0a${hole} ${hole} 0 1 0 ${2 * hole} 0Z"/>`;
}

/** The big cog (Sterkt's), also the gear icon: Gírval's card and every button that has no picture of its own. */
const BIG_COG = cog(21, 16.5, 12, 6);

/** A fat arrow pointing up, turned by `deg` degrees (90 = right, 180 = down, 270 = left). */
const arrow = deg => `<path class="f" transform="rotate(${deg} 24 24)" d="M24 5L42 24.5H31.5V42h-15V24.5H6Z"/>`;

/** The claw's palm and wrist, under its fingers. */
const palm = '<path d="M16 37h16v6H16ZM20 37v-4.5h8V37"/>';

/** A bowling pin standing with its middle at x (for the "tidy the toys" icon). */
const pin = x => `<path class="f" d="M${x} 44c-3.6 0-4-7-2-12.5s1.4-8 .3-10.5a3.6 3.6 0 1 1 3.4 0c-1.1 2.5-1.7 5 .3 10.5s1.6 12.5-2 12.5Z"/>`;

/** A magnifier: a round glass with a handle (the zoom button; its + or − goes in the glass). */
const lens = '<circle cx="20" cy="20" r="14.5"/><path class="thick" d="M31 31l11.5 11.5"/>';

/** A bare footprint pointing up, its heel's middle at 0, 0 (place it with a transform): the sole and four toes. */
const foot = '<path d="M0-8c4 0 5.5 4 5 8-.4 3-1.4 4.5-1.4 7 0 2.5-1.6 4-3.6 4s-3.6-1.5-3.6-4c0-3-1.4-5-1.4-8.5C-5-5.5-3-8 0-8Z"/><circle cx="-2.6" cy="-11.6" r="2.3"/><circle cx="1" cy="-12.6" r="1.8"/><circle cx="3.8" cy="-11.6" r="1.6"/><circle cx="5.8" cy="-9.6" r="1.35"/>';

/** A fat arrow that comes up from below and bends round to the left (turn left on the spot). */
const turn = '<path class="thick" d="M35 42V26a11 11 0 0 0-11-11h-7"/><path class="f" d="M19 3.5L5 15l14 11.5Z"/>';

/** A robot's head (a rounded box with ears and its antenna), for the personalities' faces. */
const head = '<rect x="7" y="14" width="34" height="31" rx="9"/><path d="M24 14V8.5M4 26v9M44 26v9"/><circle class="f" cx="24" cy="6.5" r="2.6"/>';

export const ICONS = {
  smile: '<circle cx="24" cy="24" r="18"/><circle class="f" cx="17.5" cy="20" r="2.4"/><circle class="f" cx="30.5" cy="20" r="2.4"/><path d="M15.5 28Q24 37 32.5 28"/>',
  bulb: '<path d="M18.5 29.6A12 12 0 1 1 29.5 29.6V34H18.5Z"/><path d="M19.5 39.5h9M22 44h4M24 34V24l-3.5-3.5M24 24l3.5-3.5"/>',
  check: '<circle cx="24" cy="24" r="19"/><path class="thick" d="M14.5 24.5l7 7L34 17"/>',
  warning: '<path d="M24 6.5L43.5 40h-39Z"/><path class="thick" d="M24 18.5V28"/><circle class="f" cx="24" cy="34" r="2.6"/>',
  bolt: '<path class="f" d="M27.5 4.5L10.5 27H22l-3 16.5L37.5 20H26Z"/>',
  plug: '<path d="M19 17V7M29 17V7M13 17h22v7a11 11 0 0 1-22 0ZM24 35v3.5q0 5 5 5h9"/>',
  wheel: `<circle class="thick" cx="24" cy="24" r="18"/><circle cx="24" cy="24" r="5"/>${around('<path d="M24 19v-8.5"/>', 5)}`,
  gear: BIG_COG,
  // Gírval (a gear for a wheel): no cog yet (the outline of one), Hratt's small cog (a few teeth, quick) and Sterkt's big
  // cog (many teeth, strong) – the gear button's three faces (as big as the round menu's other icons), and the guess pictures
  cogNone: cog(19.5, 14.5, 10, 5, false),
  cogSmall: cog(17, 12.5, 8, 4.5),
  cogBig: BIG_COG,
  brush: '<path d="M41 7a4.2 4.2 0 0 1 0 6L26 28l-6-6L35 7a4.2 4.2 0 0 1 6 0Z"/><path class="f" d="M17.5 24.5l6 6C23 37 17.5 41.5 7 41.5c4.5-4 3.5-10 10.5-17Z"/>',
  star: '<path class="f" d="M24 6l4.4 12.6 13.3.4-10.6 8.1 3.8 12.8L24 32.3l-10.9 7.6 3.8-12.8L6.3 19l13.3-.4Z"/>',
  // Hannes's wish of the day: a star with two twinkles (its star fills in once the wish is done: wish.css)
  wish: '<path class="w-star" d="M21 11l3.5 9.8 10.4.3-8.2 6.3 3 10-8.7-6-8.7 6 3-10-8.2-6.3 10.4-.3Z"/><path d="M38 5v8M34 9h8M40 30v6M37 33h6"/>',
  // drive buttons
  up: arrow(0), right: arrow(90), down: arrow(180), left: arrow(270),
  // the arm: a shoulder and an arm with a gripper, and which way it goes
  armUp: '<circle cx="14" cy="38" r="5.5"/><path class="thick" d="M14 32.5V18"/><path d="M8.5 6v6a5.5 5.5 0 0 0 11 0V6"/><path class="thick" d="M36 42V12M28.5 19.5L36 12l7.5 7.5"/>',
  armDown: '<circle cx="10" cy="13" r="5.5"/><path class="thick" d="M15.5 13H28"/><path d="M42 7.5h-6a5.5 5.5 0 0 0 0 11h6"/><path class="thick" d="M24 25v17M16.5 34.5L24 42l7.5-7.5"/>',
  // half way: the arm straight forward (the program block's "Armur fram"), an arrow along it
  armHalf: '<circle cx="9" cy="32" r="5.5"/><path class="thick" d="M14.5 32H28"/><path d="M42 26.5h-6a5.5 5.5 0 0 0 0 11h6"/><path class="thick" d="M8 12h28M28.5 4.5L36 12l-7.5 7.5"/>',
  // the claw: fingers spread out, or pressed together (arrows pushing in)
  clawOpen: `${palm}<path class="thick" d="M18.5 32.5L8 18V6M29.5 32.5L40 18V6"/>`,
  clawClose: `${palm}<path class="thick" d="M20.5 32.5V8M27.5 32.5V8"/><path d="M3.5 20h9M8.5 15.5l4.5 4.5-4.5 4.5M44.5 20h-9M39.5 15.5L35 20l4.5 4.5"/>`,
  // the pen arm: a fat marker drawing a wavy line (down), or lifted off a dotted floor with an arrow up (up)
  penDown: '<path d="M19 4h10v19l-5 9-5-9Z"/><path d="M19 11h10"/><path class="thick" d="M5 41c5-5 9-5 13-2s9 4 13 0 7-3 12 0"/>',
  penUp: '<path d="M13 3h10v17l-5 9-5-9Z"/><path d="M13 10h10"/><path d="M5 42h38" stroke-dasharray="3 5"/><path class="thick" d="M37 33V9M30.5 15.5L37 9l6.5 6.5"/>',
  // programs: dance (two notes), stop, turn on the spot, wait
  dance: '<path class="thick" d="M17 35V11.5l20-4.5v23.5"/><path class="thick" d="M17 19.5L37 15"/><ellipse class="f" cx="12" cy="35.5" rx="6" ry="4.8"/><ellipse class="f" cx="32" cy="31" rx="6" ry="4.8"/>',
  stop: '<rect class="f" x="10" y="10" width="28" height="28" rx="6"/>',
  turnLeft: turn,
  turnRight: `<g transform="matrix(-1 0 0 1 48 0)">${turn}</g>`,
  wait: '<rect class="f" x="11" y="9" width="9" height="30" rx="3.5"/><rect class="f" x="28" y="9" width="9" height="30" rx="3.5"/>',
  // start again: a round arrow
  reset: '<path class="thick" d="M38.5 26A14.5 14.5 0 1 1 33 12.6"/><path class="f" d="M36.5 3.5l1.5 14-14-1.5Z"/><circle class="f" cx="24" cy="26" r="4"/>',
  // the test hall's toys: put them all back (three pins standing, with a sparkle); the Geysir's steam
  tidy: `${pin(9)}${pin(22)}${pin(35)}<path class="f" d="M41 1.5l1.5 4 4 1.5-4 1.5-1.5 4-1.5-4-4-1.5 4-1.5Z"/>`,
  // the garden: a flower (round head with petals on a stem with a leaf), and a mower (a dome with a cap on a boom, grass under it)
  flower: `${Array.from({ length: 6 }, (_, i) => `<circle class="f" transform="rotate(${i * 60} 24 17)" cx="24" cy="7.5" r="5"/>`).join('')}<circle cx="24" cy="17" r="5"/><path class="thick" d="M24 26v18"/><path class="f" d="M24 38c-2-6-8-8-13-7 1 5 7 8 13 7Z"/>`,
  mower: '<path class="thick" d="M3 17h10l8 7"/><path class="f" d="M8 35a16 11 0 0 1 32 0Z"/><circle class="f" cx="24" cy="21" r="3.2"/><path class="thick" d="M6 38h36"/><path d="M11 46l2-5M19 46l2-5M27 46l2-5M35 46l2-5"/>',
  horn: '<circle cx="10" cy="26" r="6"/><path d="M16 23l15-9v24l-15-9Z"/><path class="thick" d="M37 19l6-4M38 26h7M37 33l6 4"/>',
  throw: '<path d="M5 41h24v-5H5Z"/><path d="M13 36l4-6 4 6"/><path class="thick" d="M17 30L31 14"/><circle cx="35" cy="10" r="5"/><path d="M41 18c3 5 3 11 1 17M35 24c1 3 1 7 0 10"/>',
  jet: '<path d="M4 15h13l9 6v6l-9 6H4Z"/><path d="M10 15v18"/><path class="thick" d="M32 24h12M31 14.5l9-4.5M31 33.5l9 4.5"/>',
  sun: `<circle class="f" cx="24" cy="24" r="8.5"/>${around('<path class="thick" d="M24 3.5v6"/>', 8)}`,
  steam: '<path d="M7 43h34"/><path class="thick" d="M15 36c-4-4.5 4-8 0-12.5s4-8 0-12.5M24 36c-4-4.5 4-8 0-12.5s4-8 0-12.5M33 36c-4-4.5 4-8 0-12.5s4-8 0-12.5"/>',
  // the gravity switch: Earth (land on a globe), the Moon (craters), Mars (an ice cap and dunes)
  earth: '<circle cx="24" cy="24" r="18.5"/><path class="f" d="M13.5 11.5c4.5-2.5 10-1.5 11 2.5s-3 5.5-2 9.5-4 6.5-7.5 3.5-1-6-3.5-8.5.2-5.3 2-7Z"/><path class="f" d="M30 26.5c3.5-1.2 7.5.2 7.3 3.4s-3.3 6.6-6.3 7.6-3.4-3-2.4-6-1.1-4 1.4-5Z"/>',
  moon: '<circle cx="24" cy="24" r="18.5"/><circle cx="17.5" cy="18" r="4.5"/><circle cx="29.5" cy="30" r="6"/><circle class="f" cx="31" cy="14.5" r="2.2"/><circle class="f" cx="15.5" cy="31.5" r="2"/>',
  mars: '<circle cx="24" cy="24" r="18.5"/><path class="f" d="M16 8.2a18.5 18.5 0 0 1 16 0c-2.5 3.6-13.5 3.6-16 0Z"/><path d="M6.5 26.5q8.8-5.5 17.5 0t17.5 0M10 34q7-3.5 14 0t14 0"/><circle class="f" cx="16" cy="18.5" r="2.4"/>',
  // the workshop: a house with a gear in it
  shop: '<path class="thick" d="M5 22L24 7l19 15"/><path d="M10 18.5V42h28V18.5"/><circle cx="24" cy="30" r="5.5"/><path d="M24 21v3M24 36v3M15 30h3M30 30h3"/>',
  // the paint screen: done, the whole robot, its three tabs (gem coat, metal, stripes) and a lock on colours earned later
  done: '<path class="thick" d="M9 25l10 10 20-23"/>',
  // close a panel (the grown-up menu's X)
  close: '<path class="thick" d="M12 12l24 24M36 12L12 36"/>',
  robot: '<rect x="9" y="15" width="30" height="24" rx="7"/><circle class="f" cx="18" cy="27" r="3.2"/><circle class="f" cx="30" cy="27" r="3.2"/><path d="M24 15V8M3.5 24v8M44.5 24v8"/><circle class="f" cx="24" cy="6.5" r="3"/>',
  main: '<path d="M14 8h20l9 11-19 22L5 19Z"/><path d="M5 19h38M14 8l5 11 5 22 5-22 5-11M19 19l5-11 5 11"/>',
  metal: '<path d="M24 5l16.5 9.5v19L24 43 7.5 33.5v-19Z"/><circle cx="24" cy="24" r="7"/>',
  stripe: '<rect x="7" y="7" width="34" height="34" rx="8"/><path class="thick" d="M18.5 8v32M29.5 8v32"/>',
  lock: '<rect class="f" x="10" y="21" width="28" height="21" rx="5"/><path class="thick" d="M16 21v-6a8 8 0 0 1 16 0v6"/>',
  // the robot's own lights (a paint tab that a gift brings): a glowing eye
  glow: '<path d="M4 24Q24 2 44 24Q24 46 4 24Z"/><circle class="f" cx="24" cy="24" r="7"/>',
  // the build screen: build (a wrench), undo (an arrow going back), and the round menu on a part: turn it a quarter
  // (a round arrow round a square), mirror it (a butterfly's wings either side of a dashed line), take it off (it
  // lifts off its spot), what it is (i)
  build: '<path d="M30.5 6.5a9.5 9.5 0 0 0-8.7 13.2L7.7 33.8a4.4 4.4 0 0 0 6.3 6.3l14.1-14.1a9.5 9.5 0 0 0 13.2-8.7l-5.6 5.6-5.8-1.1-1.1-5.8Z"/>',
  undo: '<path class="thick" d="M15 18.5h16.5a10.5 10.5 0 0 1 0 21H20"/><path class="f" d="M18 7L4.5 18.5 18 30Z"/>',
  spin: '<rect x="17" y="17" width="14" height="14" rx="3"/><path class="thick" d="M38.5 26A14.5 14.5 0 1 1 34 13"/><path class="f" d="M41.5 5.5l-.5 13.5-12.5-5Z"/>',
  mirror: `<path d="M24 4v40" stroke-dasharray="3 4.5"/>${[0, 1].map(m => `<g${m ? ' transform="matrix(-1 0 0 1 48 0)"' : ''}><path class="f" d="M19.5 22.5C14 13 5 9 4.5 15s4.5 9 15 7.5Z"/><path class="f" d="M19.5 26C11 25.5 7 30 9.5 34.5s8 1 10-8.5Z"/></g>`).join('')}`,
  remove: '<path d="M8 41h32" stroke-dasharray="4 4"/><rect class="f" x="14.5" y="20" width="19" height="14" rx="3.5"/><path class="thick" d="M24 15V4.5M17.5 10.5L24 4l6.5 6.5"/>',
  info: '<circle cx="24" cy="24" r="19"/><circle class="f" cx="24" cy="14.5" r="2.8"/><path class="thick" d="M24 21.5V35"/>',
  // the tray's tabs: a brain chip, a battery, a car (the bases), an arm swinging on its servo (with the way it swings),
  // and a weight for the info card
  arm: '<circle cx="13" cy="35" r="7.5"/><circle class="f" cx="13" cy="35" r="2.6"/><path class="thick" d="M18.5 29.5L30 18"/><path d="M41 27.5A28 28 0 0 0 21.5 7"/><path class="f" d="M42.6 33.6l-6.2-5.3 8.6-1.4Z"/><path class="f" d="M15 6.2l6.9-4.1-.5 8.8Z"/>',
  brain: '<rect x="12" y="12" width="24" height="24" rx="4"/><circle cx="24" cy="24" r="5"/><path d="M18 12V5.5M24 12V5.5M30 12V5.5M18 42.5V36M24 42.5V36M30 42.5V36M12 18H5.5M12 24H5.5M12 30H5.5M42.5 18H36M42.5 24H36M42.5 30H36"/>',
  battery: '<rect x="4.5" y="14" width="35" height="20" rx="4"/><path class="thick" d="M43.5 20.5v7"/><path class="f" d="M25 16.5l-10 9.5h6.5l-3 6 10.5-9.5h-6.5Z"/>',
  car: '<path d="M4.5 31v-8.5l7-7.5h17l8.5 7.5h6.5V31Z"/><path d="M15 15.5v7h20"/><circle class="f" cx="13" cy="33.5" r="5.5"/><circle class="f" cx="35" cy="33.5" r="5.5"/>',
  weight: '<path class="thick" d="M17 19.5a7 7 0 1 1 14 0"/><path class="f" d="M13.5 18h21l5 24h-31Z"/>',
  // a car tipping onto one side, an arrow turning over: "it leans!"
  lean: '<path class="thick" d="M3 44h42"/><g transform="rotate(-25 38 40)"><path d="M7 31v-8l7-7.5h16l8 7.5h6V31Z"/><circle class="f" cx="15" cy="34.5" r="5"/><circle class="f" cx="37" cy="34.5" r="5"/></g><path d="M5 22a20 20 0 0 1 8-13"/><path class="f" d="M9.5 5.5l7.5 1.5-5 5.5Z"/>',
  // the tilt table: a plate rising from its hinge on the floor, a ram pushing it up, an arrow: up it goes
  tilt: '<path class="thick" d="M3 44h42"/><path class="thick" d="M42 41L8 22"/><circle class="f" cx="42" cy="41" r="3"/><path d="M20 43l-4-16"/><path d="M8 4v10M3.5 8.5L8 4l4.5 4.5"/>',
  // the drop tower: two balls side by side in a frame, falling to a floor (motion lines over them)
  drop: '<path class="thick" d="M4 44h40"/><path d="M8 44V4M40 44V4M8 4h32"/><circle class="f" cx="17" cy="33" r="5.5"/><circle cx="31" cy="33" r="5.5"/><path d="M17 12v10M31 12v10"/>',
  // the scale: a platform on a foot with a round dial on a post, its needle
  scale: '<path class="thick" d="M3 44h42"/><rect x="5" y="34" width="38" height="6" rx="2"/><path d="M24 34v-6"/><circle cx="24" cy="17" r="11"/><path class="thick" d="M24 17l6-6"/>',
  // the hill's marks: a slope with a ball at its top, a dotted roll down it and out along the floor; let go: a ball with an arrow down the slope
  hill: '<path class="thick" d="M3 44h42"/><path class="f" d="M5 14l30 30H5Z"/><circle cx="11" cy="9" r="5"/><path d="M18 12l24 26" stroke-dasharray="3 4"/>',
  letgo: '<circle class="f" cx="15" cy="15" r="9"/><path class="thick" d="M25 25l15 15M42 28v14H28"/>',
  // the seesaw: a plank tipped on a little stand, a crate riding its high end
  seesaw: '<path class="thick" d="M3 44h42"/><path class="f" d="M24 31l-6.5 13h13Z"/><path class="thick" d="M4 37L44 23"/><rect class="f" x="31" y="12" width="10" height="10" rx="2" transform="rotate(-19 36 17)"/>',
  // the seesaw's supports going out: a level plank on its stand, a block under each end with an arrow pushing it away
  supports: '<path class="thick" d="M3 22h42"/><path class="f" d="M24 22l-5 9h10Z"/><rect class="f" x="4" y="28" width="9" height="14" rx="2"/><rect class="f" x="35" y="28" width="9" height="14" rx="2"/><path class="thick" d="M3 46h42"/><path d="M16 36h-6M32 36h6"/>',
  // a crate on a seat (the seesaw lesson's guess pictures use it too)
  seat: '<rect class="f" x="12" y="14" width="24" height="22" rx="4"/><path class="thick" d="M6 42h36"/><path d="M12 25h24"/>',
  // ice: a six-armed snowflake
  ice: around('<path class="thick" d="M24 24V5"/><path d="M19.5 9.5L24 13l4.5-3.5"/>', 6),
  // a jump off a ramp: the ramp, a dotted arc through the air, a landing mark
  jump: '<path class="thick" d="M3 44h42"/><path class="f" d="M3 44l15-10v10Z"/><path d="M18 33q12-26 26 7" stroke-dasharray="3 4"/><path class="thick" d="M38 44l6-4"/>',
  // wiring: a plug pulled out (a plug with a stroke through it)
  unplug: '<path d="M19 17V7M29 17V7M13 17h22v7a11 11 0 0 1-22 0ZM24 35v3.5q0 5 5 5h9"/><path class="thick" d="M7 7l34 34"/>',
  // the delivery crate: a chunky box with a lid, seen from a corner
  crate: '<path d="M6 16l18-9 18 9v18l-18 9-18-9Z"/><path d="M6 16l18 9 18-9M24 25v18"/><path class="thick" d="M15 11.5l18 9"/>',
  // Brautasmiðja: a crate lifted over the hall's squares, with a short drop line under it (he moves the hall's things)
  cone: '<path d="M24 5l9.5 32h-19Z"/><rect class="f" x="8" y="37" width="32" height="6" rx="2"/><path class="thick" d="M19.5 21h9M17.5 29h13"/>',
  ramp: '<path d="M4 42h40"/><path class="f" d="M6 42l31-19.5V42Z"/><path class="thick" d="M37 22.5l5 3.5V42"/>',
  // Brautasmiðja's throwing targets: a tub with a ball dropping into it; a glowing ring flat on the floor with a dot in its middle
  bin: '<ellipse cx="24" cy="25" rx="14" ry="4.5"/><path class="f" d="M10 25l3.5 15q10.5 4.5 21 0L38 25"/><circle class="f" cx="24" cy="9" r="5"/><path d="M24 16.5v4" stroke-dasharray="1.5 2.5"/>',
  ring: '<ellipse class="thick" cx="24" cy="35" rx="19" ry="8.5"/><ellipse cx="24" cy="35" rx="9" ry="3.8"/><circle class="f" cx="24" cy="8" r="5"/><path d="M24 15.5v9" stroke-dasharray="1.5 2.5"/>',
  wall: '<rect x="4" y="19" width="40" height="22" rx="3.5"/><path d="M4 30h40M17 19v11M31 19v11M10.5 30v11M24 30v11M37.5 30v11"/>',
  arrange: '<path d="M3 36l21-9 21 9-21 9Z"/><path d="M13.5 31.5l21 9M34.5 31.5l-21 9"/><path class="f" d="M15 10.5l9-4.5 9 4.5v9.5l-9 4.5-9-4.5Z"/><path d="M24 27v3" stroke-dasharray="1.5 2.5"/>',
  // the hall back the way it was built: its squares with a round arrow over them
  hallBack: '<path d="M3 36l21-9 21 9-21 9Z"/><path d="M13.5 31.5l21 9M34.5 31.5l-21 9"/><path class="thick" d="M33.5 17A10 10 0 1 1 28 7.6"/><path class="f" d="M31.5 1.5l1.5 11.5-11.5-1.5Z"/>',
  // a parcel (Sendillinn): a box with a lid, a ribbon down its middle and a bow on top
  parcel: '<rect x="9" y="21" width="30" height="21" rx="2.5"/><rect x="6" y="15" width="36" height="7" rx="2"/><path class="thick" d="M24 15v27"/><path d="M24 15c-3-6-11-9-11-4s7 4 11 4c4 0 11 0 11-4s-8-2-11 4Z"/>',
  // the garage: the building with its roll-up door; a new robot (+), copy (two cards), share (out of a box), the
  // recycle bin (Ruslið), throw away (Henda: an arrow down into an open bin), back, a code (</>), paste (a clipboard),
  // the name machine (two wheels and a lever), a pencil (the name) and a robot this game doesn't know (?)
  garage: '<path class="thick" d="M4 21L24 7l20 14"/><path d="M9 18v24h30V18"/><path d="M15 42V25h18v17M15 30.5h18M15 36h18"/>',
  plus: '<path class="thick" d="M24 9v30M9 24h30"/>',
  copy: '<rect x="15" y="15" width="25" height="27" rx="5"/><path d="M33 15v-4a5 5 0 0 0-5-5H13a5 5 0 0 0-5 5v19a5 5 0 0 0 5 5h2"/>',
  share: '<path d="M16 20h-5v22h26V20h-5"/><path class="thick" d="M24 31V5M16.5 12.5L24 5l7.5 7.5"/>',
  trash: '<path d="M7 12h34M19 12V7h10v5M11.5 12l2.5 30h20l2.5-30M20 19v16M28 19v16"/>',
  toss: '<path d="M7 24h34M11.5 24l2 19h21l2-19M20 30v7M28 30v7"/><path class="thick" d="M24 3v15M17 11.5l7 7 7-7"/>',
  back: '<path class="thick" d="M40 24H10M20 13L9 24l11 11"/>',
  code: '<path class="thick" d="M15 14L5 24l10 10M33 14l10 10-10 10M27.5 9l-7 30"/>',
  paste: '<rect x="9" y="8" width="30" height="36" rx="5"/><rect class="f" x="17" y="4" width="14" height="8" rx="3"/><path d="M16 22h16M16 29h16M16 36h10"/>',
  slots: '<rect x="3" y="11" width="35" height="27" rx="5"/><path d="M15 11v27M26 11v27M38 20h5V9"/><circle class="f" cx="43" cy="7" r="3.5"/><path class="thick" d="M7 22h4M18.5 22h4M30 22h4"/><path d="M7 29h4M18.5 29h4M30 29h4"/>',
  pencil: '<path d="M32 7l9 9-24 24-11 2 2-11Z"/><path d="M27 12l9 9"/>',
  unknown: '<circle cx="24" cy="24" r="19"/><path class="thick" d="M17.5 19a6.5 6.5 0 1 1 9.5 5.8c-2 1-3 2.4-3 4.7v1"/><circle class="f" cx="24" cy="36.5" r="2.8"/>',
  // the magnifier button: a tap goes nearer (+) or further away (−)
  zoomIn: `${lens}<path class="thick" d="M20 13v14M13 20h14"/>`,
  zoomOut: `${lens}<path class="thick" d="M13 20h14"/>`,
  // a sleepy Z, z, z rising: "have a rest" (an empty battery, a robot standing still)
  sleep: '<path class="thick" d="M6 26h14L6 42h14"/><path d="M24 15h10L24 27h10M37 5h7l-7 8h7"/>',
  // the course map: stations on a circuit line, the last one a star (src/ui/course.js)
  course: '<path class="thick" d="M8 38h9l7-12h8l8-14"/><circle class="f" cx="8" cy="38" r="4.5"/><circle class="f" cx="24" cy="26" r="4.5"/><path class="f" d="M40 4.5l2.2 5.3 5.3.4-4.1 3.5 1.3 5.4-4.7-2.9-4.7 2.9 1.3-5.4-4.1-3.5 5.3-.4Z"/>',
  // the lab notebook: an open book with a pencil line on its page; his guess (a pencil); what happened (an eye)
  book: '<path d="M24 12C18 7 10 7 4 9v29c6-2 14-2 20 3 6-5 14-5 20-3V9c-6-2-14-2-20 3ZM24 12v29"/><path class="thick" d="M9 17q5-1.5 10 0M29 17q5-1.5 10 0"/>',
  pencil2: '<path d="M33 6l9 9-23 23-11 2 2-11Z"/><path class="f" d="M8 40l2-10 8 8Z"/>',
  eye: '<path d="M3 24Q24 4 45 24Q24 44 3 24Z"/><circle class="f" cx="24" cy="24" r="7"/>',
  // a ghost: a sheet with a wavy hem and two eyes (the faint copy of a run before, in the test hall)
  ghost: '<path d="M9 43V22a15 15 0 0 1 30 0v21l-5-4.5-5 4.5-5-4.5-5 4.5-5-4.5Z"/><circle class="f" cx="19" cy="22" r="2.8"/><circle class="f" cx="29" cy="22" r="2.8"/>',
  // a tape measure: its round case and the tape pulled out, with ticks; a stopwatch: a round face, a hand, a button
  tape: '<rect x="4" y="12" width="26" height="26" rx="7"/><circle cx="17" cy="25" r="5.5"/><circle class="f" cx="17" cy="25" r="1.6"/><path d="M30 33h14v5H30"/><path d="M35 33v2.5M40 33v2.5"/><path d="M14 12v-3h8v3"/>',
  clock: '<circle cx="24" cy="27" r="16"/><path class="thick" d="M24 27V17M24 27l7 5"/><path class="thick" d="M20 6h8M24 6v5"/>',
  // a toolbox: a lidded box with a handle and a latch (the measuring tools folded into one button on an upright phone)
  toolbox: '<path d="M17 13V9.5A2.5 2.5 0 0 1 19.5 7h9A2.5 2.5 0 0 1 31 9.5V13"/><rect x="4" y="13" width="40" height="29" rx="6"/><path d="M4 26h40"/><rect class="f" x="20" y="22" width="8" height="9" rx="2"/>',
  // skip to the next lesson: a fat arrow into a bar
  next: '<path class="f" d="M6 11l20 13L6 37Z"/><path class="f" d="M24 11l14 13-14 13Z"/><rect class="f" x="38" y="10" width="5" height="28" rx="2"/>',
  // the boxing ring: a platform seen from the front with its four posts and two ropes; a cup for the winner
  boxing: '<path class="f" d="M3 41l7-7h28l7 7Z"/><path d="M7 37V12M41 37V12M13 32V15M35 32V15"/><path d="M7 19l6-3h22l6 3M7 26l6-3h22l6 3"/><circle class="f" cx="7" cy="10" r="3"/><circle class="f" cx="41" cy="10" r="3"/>',
  // a championship belt seen from the front (src/arena/belts.js): a strap bending round, a big round plate with a star
  // and a small plate each side; its colours come from the stylesheet (.belt-<opponent>: --strap, --plate, --jewel)
  belt: '<path class="f b-strap" d="M2 18.5q22 7 44 0v12q-22 7-44 0Z"/><circle class="f b-plate" cx="8.5" cy="25" r="4.6"/><circle class="f b-plate" cx="39.5" cy="25" r="4.6"/><circle class="f b-plate" cx="24" cy="25" r="13"/><path class="f b-jewel" d="M24 16.5l2.4 5.7 6.1.4-4.7 3.9 1.5 6L24 29.2l-5.3 3.3 1.5-6-4.7-3.9 6.1-.4Z"/>',
  // the best moment again (the replay's frame): two triangles pointing back, like a tape winding back
  rewind: '<path class="f" d="M23 11L4 24l19 13ZM44 11L25 24l19 13Z"/>',
  // the winner photo: a camera with a big lens and a flash on top
  camera: '<rect x="4" y="14" width="40" height="27" rx="6"/><circle cx="24" cy="27.5" r="8"/><path d="M15 14l3-6h12l3 6"/><circle class="f" cx="37" cy="20.5" r="2"/>',
  trophy: '<path d="M15 6h18v10a9 9 0 0 1-18 0Z"/><path d="M15 9H8q0 9 8 10M33 9h7q0 9-8 10"/><path class="thick" d="M24 25v8"/><path class="f" d="M15 36h18v6H15Z"/>',
  // Brynja (the armour wedge): a robot's body seen from the side with a plate sloping from its front down to a round
  // lip on the floor (Hannes's tip after a flip, src/arena/tips.js)
  armour: '<path d="M2 44h44"/><rect x="26" y="14" width="16" height="22" rx="4"/><path class="f" d="M27 18L8 38.5a3 3 0 0 0 2 5h17Z"/><circle class="f" cx="35" cy="40" r="4"/>',
  // the lab (src/ui/lab.js): run (a fat triangle), the guess flag on its pole, a speech bubble, and three blocks in a
  // row snapped together with a play mark (the way into the lab)
  play: '<path class="f" d="M13 7.5Q13 5 15.3 6.3L40 21.8Q42.3 24 40 26.2L15.3 41.7Q13 43 13 40.5Z"/>',
  // the step button (one block at a time): a step taken – the foot behind faint, the one in front bright
  step: `<g class="f" stroke-width="1.2" opacity=".45" transform="translate(16 31) rotate(-8) scale(-1 1)">${foot}</g><g class="f" stroke-width="1.2" transform="translate(31 19) rotate(8)">${foot}</g>`,
  flag: '<path class="thick" d="M12 44V5"/><path class="f" d="M14 6h24l-6 8.5 6 8.5H14Z"/><path d="M5 44h14"/>',
  say: '<path d="M6 11a6 6 0 0 1 6-6h24a6 6 0 0 1 6 6v15a6 6 0 0 1-6 6H22l-10 9v-9a6 6 0 0 1-6-6Z"/><circle class="f" cx="16" cy="18.5" r="2.6"/><circle class="f" cx="24" cy="18.5" r="2.6"/><circle class="f" cx="32" cy="18.5" r="2.6"/>',
  blocks: '<rect x="3" y="17" width="13" height="13" rx="3"/><rect x="18" y="17" width="13" height="13" rx="3"/><rect x="33" y="17" width="12" height="13" rx="3"/><path class="f" d="M7.5 20.5l5 3-5 3Z"/><path d="M16 23.5h2M31 23.5h2"/><path class="thick" d="M9 38h30"/><path d="M9 10h30" stroke-dasharray="3 4"/>',
  // the robot theatre (src/ui/theatre.js): a stage under a scalloped valance, its curtains tied back at the sides and a
  // star in the middle
  theatre: '<path class="f" d="M3 5h42v6c-3.5 3-7 3-10.5 0-3.5 3-7 3-10.5 0-3.5 3-7 3-10.5 0-3.5 3-7 3-10.5 0Z"/>' +
    '<path class="f" d="M4 12h10c-1 9 .5 15 5 19-3.5 1.5-5.5 5-6 9H4Z"/><path class="f" d="M44 12H34c1 9-.5 15-5 19 3.5 1.5 5.5 5 6 9h9Z"/>' +
    '<path class="f" d="M24 19l2.4 4.8 5.3.8-3.8 3.7.9 5.3-4.8-2.5-4.8 2.5.9-5.3-3.8-3.7 5.3-.8Z"/><path class="thick" d="M2 43.5h44"/>',
  // the bowling alley (src/learn/lessons/keiluhollin.js): one pin hit by a speed-lined ball, three bars of different
  // heights (tries), dominoes toppling in a row, the big ball with its slices
  pin: `${pin(30)}<circle class="f" cx="12" cy="36" r="7"/><path d="M2 24h8M4 29h5"/>`,
  bars: '<path d="M5 43h38"/><rect class="f" x="8" y="22" width="8" height="21" rx="1.5"/><rect class="f" x="20" y="10" width="8" height="33" rx="1.5"/><rect class="f" x="32" y="28" width="8" height="15" rx="1.5"/>',
  domino: '<path d="M2 44h44"/><rect class="f" x="4" y="22" width="6" height="22" rx="1.5" transform="rotate(40 10 44)"/><rect class="f" x="15" y="22" width="6" height="22" rx="1.5" transform="rotate(20 21 44)"/><rect x="26" y="22" width="6" height="22" rx="1.5"/><rect x="37" y="22" width="6" height="22" rx="1.5"/>',
  ball: '<circle cx="24" cy="24" r="18"/><path d="M24 6c-8 6-8 30 0 36M24 6c8 6 8 30 0 36M7 19h34"/>',
  // the heavy bowling ball: three finger holes, sitting heavy on the floor
  heavyBall: '<circle class="thick" cx="24" cy="25" r="16.5"/><circle class="f" cx="18.5" cy="17.5" r="2.7"/><circle class="f" cx="26.5" cy="15.5" r="2.7"/><circle class="f" cx="25.5" cy="24.5" r="3.1"/><path class="thick" d="M8 45h32"/>',
  // the drive speed switch: a snail (slow, careful) and a running hare with speed lines (fast)
  slow: '<path class="thick" d="M4 39h27c5 0 8.5-3 9.5-8l.8-4"/><circle class="thick" cx="19.5" cy="27" r="11"/><path d="M19.5 27a3 3 0 1 1 3-3 6.5 6.5 0 1 1-6.5-6.5"/><path d="M40.5 27l-3-9M43.5 27l1.3-9"/><circle class="f" cx="37" cy="16.5" r="2.2"/><circle class="f" cx="45" cy="16.5" r="2.2"/>',
  fast: '<ellipse class="f" cx="24" cy="29" rx="12.5" ry="7"/><circle class="f" cx="37.5" cy="22.5" r="5.5"/><path class="thick" d="M34 18L27 5.5M38.5 17.5L37.5 4.5M34 33.5l9.5 6M16 33.5l-7.5 7"/><path d="M2 21h6M1 27h5M2 33h6"/>',
  // the wait block (bíða): an hourglass with sand run half way down
  hourglass: '<path class="thick" d="M10 5h28M10 43h28"/><path d="M14 6c0 10 7 13 7 18s-7 8-7 18h20c0-10-7-13-7-18s7-8 7-18Z"/><path class="f" d="M18.5 13h11c-1 3.5-5.5 6-5.5 8.5 0-2.5-4.5-5-5.5-8.5ZM16.5 40c.5-4 5.5-7 7.5-7.5 2 .5 7 3.5 7.5 7.5Z"/>',
  // the robot home to the start square: a little robot standing on the lab's start square (a floor tile seen from the
  // front, its arrow pointing ahead), a curved arrow bringing it back
  startSquare: '<path d="M3.5 45L9 31h30l5.5 14Z"/><path class="f" d="M24 34.5l4.5 6h-9Z"/><rect x="15" y="12" width="18" height="15" rx="4"/><circle class="f" cx="20.5" cy="19.5" r="2.2"/><circle class="f" cx="27.5" cy="19.5" r="2.2"/><path d="M24 12V8.5"/><circle class="f" cx="24" cy="6.5" r="2.4"/><path class="thick" d="M41 23a10 10 0 0 0-4.5-14.5"/><path class="f" d="M39.5 3.5l-1.5 9.5-6.5-6Z"/>',
  // Hreinsa (clear the row): a broom sweeping, with dust flying
  sweep: '<g transform="rotate(32 24 24)"><path class="thick" d="M24 1v20"/><rect class="f" x="17" y="20" width="14" height="6" rx="2"/><path d="M18 27l-5 16q11 3 22 0l-5-16"/><path d="M22 28l-2.5 14M26 28l2.5 14"/></g><circle class="f" cx="7" cy="40" r="2.4"/><circle class="f" cx="4" cy="33" r="1.8"/><circle class="f" cx="12" cy="45" r="1.6"/>',
  // his programs (Forritin mín): two cards, the front one with a path drawn on it from a start square to a dot
  programs: '<rect x="13" y="4" width="28" height="31" rx="5"/><rect class="f" x="6" y="12" width="29" height="32" rx="5" fill-opacity=".2"/><path class="thick" d="M14 38V28h13v-9"/><circle class="f" cx="27" cy="18" r="3.6"/><path d="M10.5 35h7v6h-7Z"/>',
  // the personalities (D-149): a robot's head with four faces – Kátur's happy arc eyes and big smile, Feiminn's eyes
  // looking away and down with a small wobbly mouth and a blush, Montinn's wink and open grin with a sparkle,
  // Syfjaður's shut eyes, small round mouth and its Zzz
  cheerful: `${head}<path class="thick" d="M13.5 28q4-5.5 8 0M26.5 28q4-5.5 8 0"/><path class="f" d="M15 33h18q-1.5 8-9 8t-9-8Z"/>`,
  shy: `${head}<circle class="f" cx="14.5" cy="29" r="2.6"/><circle class="f" cx="25" cy="29" r="2.6"/><path d="M18 37q2-2 4 0t4 0"/><path d="M31 34l2.5-2.5M35 34.5l2.5-2.5"/>`,
  showoff: `${head}<path class="thick" d="M13 27.5h8"/><circle class="f" cx="31" cy="26.5" r="3.4"/><path class="f" d="M14 32.5h20q-1.5 8.5-10 8.5t-10-8.5Z"/><path class="f" d="M41 0l1.5 3.7 3.7 1.5-3.7 1.5-1.5 3.8-1.5-3.8-3.7-1.5 3.7-1.5Z"/>`,
  sleepy: `${head}<path class="thick" d="M13 27q4 4 8 0M27 27q4 4 8 0"/><circle cx="24" cy="36" r="2.6"/><path d="M32 1h6.5L32 8.5h6.5M40 9h4l-4 4.5h4"/>`,
  // the repeat block (Aftur): two arrows chasing each other round a loop
  repeat: '<path class="thick" d="M8 29v-6a9 9 0 0 1 9-9h15"/><path class="f" d="M30 5l11 9-11 9Z"/><path class="thick" d="M40 19v6a9 9 0 0 1-9 9H16"/><path class="f" d="M18 25L7 34l11 9Z"/>',
};

/** A whole <svg> element (as text) drawing icon `name`, for a button. Hidden from screen readers (the button has a label). */
export const iconSvg = name => `<svg class="icon" viewBox="0 0 48 48" aria-hidden="true">${ICONS[name]}</svg>`;
