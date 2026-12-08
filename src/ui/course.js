// @ts-check
/* ---------------------------------------------------------------
   The course on screen (Námsleið, LEARNING.md): the course map, the
   lesson bar, the guess card and the Hvers vegna card. The lessons
   themselves are data (src/learn/lessons/), played by the lesson
   engine (src/learn/engine.js) through the session
   (src/learn/session.js); this file shows them in the game.
   - Námskort (a button in the workshop, top right): the map – a holo
     panel with the chapter's stations on a glowing circuit line, a
     tick on every lesson he finished, the next one glowing gold. It
     opens scrolled to the chapter of the next lesson, that station
     chosen. Its card sits at the foot of the panel, always in sight
     (never scrolled away): the chosen station's name and a big
     "Byrja" (and, once finished, "Hvers vegna?" again); a tap on
     another station only moves the choice – the map stays put.
   - Byrja: behind the wipe (with the lesson's name) the lesson's robot
     goes on the pad and the first step's place opens; Hannes says the
     hook.
   - A lesson is a guided path (D-101): one step at a time, Hannes
     saying its one line and pointing at the one thing to touch; only
     what the step needs is awake (the lesson gate, src/learn/allow.js
     – every gated button sleeps meanwhile, src/ui/asleep.js). When a
     step is done the next opens by itself – going to the build
     screen, Víra or the test hall behind the wipe when it happens
     somewhere else. When Hannes has just said something to read (the
     hook, what happened) it stays up long enough for a slow reader
     (by its words, at least READ.least) before the step's line, a ring
     filling on his chip meanwhile – a tap on the chip or on Hannes
     means "read it" and goes on at once. A tap on
     Hannes during a step says the step again – after the line to
     read that came with it, when there was one.
   - The guess card (one tap, two or three big pictures) comes at the
     start of the step it belongs to; nothing else is awake until he
     has guessed. A flag's card (Málbandið): Hannes's flag already
     stands on the floor of the hall; the card asks how many squares
     away it is (three numbers, each the robot on its row of squares
     with the flag that far) and sits low, so the flag and the floor's
     squares stay in sight to count.
   - The lesson bar (top right where Námskort was): Hætta – the one way
     out while it runs: the lesson ends, his own robot is back, he is
     in the workshop with everything open again; nothing is lost and
     nothing is saved.
   - Done: Hannes says so (happy), and a moment later the Hvers vegna
     card opens by itself (a small looping drawing, two short lines,
     Orð dagsins, and – after a guess – its notebook page: his guess
     beside what happened). Its "Flott" is the one tap that ends the
     lesson: back to the map, with its new tick – after a chapter's
     Lokaverk first its own card (the chapter's name on a gold medal,
     "Þú kláraðir kaflann!" and what stays his), with its own Flott.
   - Rannsóknabók (on the map): every guess he made, with what happened
     (src/ui/notebook.js).
   - The hall (src/scenes/testdrive.js teach): the lesson's toys are set
     out, its check gets a look after every physics step, and "start
     again" goes back to the first step of the visit.
   - The lab (src/scenes/labrun.js teach): the lesson's gold star,
     crates and number strip are set out, its row of blocks is laid,
     and its check gets a look after every physics step.
   No scores, no timers, nothing locked (P11): every lesson of a
   chapter is open. Everything is DOM + SVG + CSS (course.css).
   --------------------------------------------------------------- */
import { T, lineOf } from '../text/is.js';
import { iconSvg, ICONS } from './icons.js';
import { play } from '../core/sound.js';
import { dayOf } from '../core/learn.js';
import { CHAPTERS, LESSONS, rewardAfter, nextLesson } from '../learn/course.js';
import { createSession } from '../learn/session.js';
import { allow } from '../learn/allow.js';
import { isDone } from '../learn/progress.js';
import { choicePicture, pictureSvg, setupsSvg } from './guesses.js';
import { createNotebook, pageHtml } from './notebook.js';
import { pointAt } from './hannes.js';
import { lull } from './asleep.js';
import { byCount } from '../text/count.js';

const W = T.lessons;
// A line Hannes has just said (the hook, what happened) holds the lesson this long before the step's line: a word a second
// (a 2nd-grader reads aloud about 60–100 words a minute, Hasbrouck & Tindal 2017; Icelandic words are long, silent
// reading is quicker), at least `least` – a ring on his chip shows the wait and a tap on the chip goes on at once. After
// a miss, which he saw happen and is already on his way from, just `least`.
const READ = { least: 2000, word: 1000 };
const DONE_MS = 1400;                    // the done moment (the sound, Hannes's happy line) plays this long before the Hvers vegna card opens

/** A button's inside: an icon and a word. */
const label = (icon, word) => `${iconSvg(icon)}<span>${word}</span>`;

/** Four icons (keys of ICONS) in the corners that come together round a gold star, and back (the jobs' drawings). @param {string[]} keys */
const aroundStar = keys => `${keys.map((k, i) => `<g class="w-in w-${i + 1}"><g transform="translate(${[[16, 10], [136, 10], [16, 66], [136, 66]][i].join(' ')}) scale(.9)">${ICONS[k]}</g></g>`).join('')}<path class="gold f w-star" d="M100 34l7 16 17 1-13 11 4 17-15-9-15 9 4-17-13-11 17-1Z"/>`;

/** The Kastari in a drawing, seen from the side on the floor (y 108) with its left side at x: housing, arm up and back, cup. */
const KASTARI = (x, tint = '') => `<path d="M4 108h192"/><g class="${tint}"><rect x="${x}" y="92" width="34" height="16" rx="4"/><path class="thick" d="M${x + 17} 94L${x + 6} 72"/><circle cx="${x + 5}" cy="67" r="6"/></g>`;

/**
 * A level beam with a block of dots on each side: left and right are [rows, columns] – a seat's crates, a row of dots for
 * each crate – so a beam in balance shows the same number of dots both sides, as 2 rows of 3 and 3 rows of 2. The sum
 * stands over each block.
 * @param {[number, number]} left
 * @param {[number, number]} right
 */
const equalOf = (left, right) => {
  /** One side's block of dots, centred on x, standing on the beam; k = its place in the show (the left first). */
  const side = ([rows, cols], x, k) => `<g class="w-dots w-p${k}">${Array.from({ length: rows * cols }, (_, i) =>
    `<circle class="gold f" cx="${x - ((cols - 1) * 14) / 2 + (i % cols) * 14}" cy="${70 - Math.floor(i / cols) * 14}" r="5"/>`).join('')}<text class="num" x="${x}" y="${66 - rows * 14}">${rows * cols}</text></g>`;
  return `<path class="thick" d="M14 82h172"/><path class="f" d="M100 84l-14 26h28Z"/>${side(left, 54, 0)}${side(right, 146, 1)}`;
};

/*
 * The Hvers vegna card's drawings (200 × 120, looping by themselves in course.css; still with calm motion): each shows
 * its lesson's one idea without words.
 */
const ANIMS = {
  // a part comes down onto a glowing ring, clicks, lifts off and comes back
  snap: '<ellipse class="w-ring" cx="100" cy="92" rx="34" ry="9"/><g class="w-drop"><rect x="78" y="40" width="44" height="34" rx="8"/><circle class="f" cx="100" cy="57" r="6"/></g><path class="w-flash gold" d="M58 92h-14M156 92h-14M100 110v8"/>',
  // a door swings round its hinge, and beside it an arm swings round a servo's axis the same way
  hinge: '<path class="gold dash" d="M40 14v96"/><rect class="w-door" x="40" y="20" width="44" height="84" rx="3"/><circle cx="146" cy="78" r="16"/><circle class="gold f" cx="146" cy="78" r="5"/><g class="w-arm"><rect class="gold" x="141" y="22" width="10" height="56" rx="4"/></g>',
  // two fingers close across a pin, then lift it
  grip: '<g class="w-lift"><rect x="92" y="34" width="16" height="66" rx="8"/><g class="w-left"><path class="gold thick" d="M70 30v40l14 8"/></g><g class="w-right"><path class="gold thick" d="M130 30v40l-14 8"/></g><path d="M70 30h60M100 30V8"/></g><path d="M20 108h160"/>',
  // power runs from the battery along the wire into the servo, which turns
  pulse: '<rect x="14" y="44" width="46" height="30" rx="6"/><path class="f" d="M40 50l-8 9h6l-3 8 9-10h-6Z"/><path class="w-wire" d="M60 59C100 59 110 90 140 80"/><path class="w-run gold" d="M60 59C100 59 110 90 140 80"/><circle cx="156" cy="76" r="16"/><g class="w-turn"><rect class="gold" x="152" y="34" width="8" height="42" rx="3"/></g>',
  // a seesaw: a weight slides out on one side and tips it; a weight on the other side brings it level
  seesaw: '<path class="f" d="M100 92l-14 22h28Z"/><g class="w-plank"><rect x="20" y="84" width="160" height="8" rx="4"/><rect class="gold w-load" x="132" y="64" width="20" height="20" rx="3"/><rect class="w-weight" x="36" y="64" width="20" height="20" rx="3"/></g>',
  // four things he learned click together: a servo, an arm, a wire and a balance – and a star
  // a tape unrolls over the floor squares and they light up one by one: 1, 2, 3 …
  tape: `<path d="M10 92h180"/><g class="w-sq">${[0, 1, 2, 3, 4, 5].map(i => `<rect class="w-s${i}" x="${16 + i * 28}" y="66" width="24" height="24" rx="2"/>`).join('')}</g><g class="w-unroll"><rect class="gold" x="10" y="54" width="180" height="8" rx="3"/></g><circle class="gold f" cx="16" cy="58" r="9"/>`,
  // a clock hand goes round, a square lighting at each tick
  clock: `<circle cx="62" cy="60" r="44"/><g class="w-hand"><path class="gold thick" d="M62 60V24"/></g><circle class="gold f" cx="62" cy="60" r="5"/>${[0, 1, 2].map(i => `<rect class="w-t${i}" x="${128 + i * 22}" y="48" width="18" height="18" rx="2"/>`).join('')}`,
  // a notebook page: a pencil mark for the guess, then a bar grows up to it
  page: '<rect x="40" y="10" width="120" height="100" rx="6"/><path d="M100 10v100"/><path class="gold dash" d="M110 50h40"/><rect class="w-bar gold" x="120" y="50" width="18" height="52" rx="2"/><path class="gold" d="M60 40l20-14M56 60h28M56 74h28"/>',
  // a robot drives at a row of pins: a gold arc hops robot → pin → pin, each pin toppling as the arc reaches it
  hop: `<path d="M8 104h184"/><rect x="12" y="72" width="36" height="22" rx="5"/><circle class="f" cx="21" cy="98" r="5"/><circle class="f" cx="39" cy="98" r="5"/>${[0, 1, 2].map(i =>
    `<rect class="w-pin w-p${i}" x="${88 + i * 36}" y="58" width="12" height="46" rx="6"/><path class="gold w-arc w-p${i}" d="M${52 + i * 36} 56q19 -28 38 0"/>`).join('')}`,
  // the same push twice: a slow ball (one short gold speed line) rolls up and knocks one pin; a fast ball (long speed
  // lines) gets there sooner and knocks all three
  speed: `<path d="M8 54h184M8 112h184"/><g class="w-ball w-slow"><circle class="f" cx="22" cy="44" r="10"/><path class="gold" d="M2 44h6"/></g><g class="w-ball w-fast"><circle class="f" cx="22" cy="102" r="10"/><path class="gold" d="M-22 102h26M-16 94h20M-16 110h20"/></g>${[0, 1, 2].map(i =>
    `<rect class="w-pin ${i ? '' : 'w-late'}" x="${140 + i * 18}" y="26" width="9" height="28" rx="4"/><rect class="w-pin w-p${i}" x="${140 + i * 18}" y="84" width="9" height="28" rx="4"/>`).join('')}`,
  // the same push for both: the big light ball bounces back off the first pin; the heavy ball rolls on through them all
  heavy: `<path d="M8 54h184M8 112h184"/><g class="w-ball w-bounce"><circle cx="24" cy="38" r="16"/><path d="M24 22c-6 4-6 28 0 32M8 34h32"/></g><g class="w-ball w-plough"><circle class="gold f" cx="24" cy="101" r="11"/></g>${[0, 1, 2].map(i =>
    `<rect class="w-pin ${i ? '' : 'w-wobble'}" x="${140 + i * 18}" y="26" width="9" height="28" rx="4"/><rect class="w-pin w-p${i}" x="${140 + i * 18}" y="84" width="9" height="28" rx="4"/>`).join('')}`,
  // three tries as bars that grow to different heights: one try alone could be any of them
  tries: `<path d="M20 108h160"/>${[[40, 40], [88, 78], [136, 24]].map(([x, h], i) => `<rect class="gold w-bar w-p${i}" x="${x}" y="${108 - h}" width="24" height="${h}" rx="2"/>`).join('')}`,
  // a row of dominoes: the first three topple onto each other, the fourth stands past a gap too long to reach (a gold ✕)
  domino: `<path d="M8 104h184"/>${[20, 50, 80, 146, 176].map((x, i) => `<rect class="${i < 3 ? `w-fall w-p${i}` : ''}" x="${x}" y="56" width="10" height="48" rx="2"/>`).join('')}<path class="gold thick w-gap" d="M133 80l10 10M143 80l-10 10"/>`,
  // the tilt table rises from its hinge (right); the tower car on it with its gold centre of weight leans, and as the
  // dot passes over its lower wheel it tips over the lip
  tilt: '<path d="M8 112h184"/><g class="w-table"><rect x="40" y="100" width="136" height="8" rx="2"/><rect x="168" y="88" width="8" height="12" rx="2"/><g class="w-bot"><rect x="124" y="88" width="40" height="10" rx="3"/><rect x="134" y="56" width="20" height="32" rx="3"/><rect class="gold" x="130" y="40" width="28" height="14" rx="3"/><circle class="gold f" cx="144" cy="62" r="5"/></g></g><circle class="f" cx="176" cy="108" r="4"/>',
  // two feet are a line: a box on two dots rocks over; three feet make a triangle (shaded): a box on it stands
  legs: '<path d="M8 104h184"/><path class="gold" d="M26 104h48"/><circle class="gold f" cx="26" cy="104" r="5"/><circle class="gold f" cx="74" cy="104" r="5"/><g class="w-rock"><rect x="38" y="56" width="24" height="44" rx="4"/></g><path class="gold f w-tri" d="M118 104l32-26 32 26Z"/><circle class="gold f" cx="118" cy="104" r="5"/><circle class="gold f" cx="182" cy="104" r="5"/><circle class="gold f" cx="150" cy="78" r="5"/><rect x="138" y="46" width="24" height="44" rx="4"/>',
  // two cars on the same slope: the gold weight up high tips its car over; down low, the other car stays
  low: '<path d="M6 108l86-28M108 108l86-28"/><g class="w-tipper"><rect x="34" y="72" width="30" height="10" rx="3" transform="rotate(-18 49 77)"/><rect x="45" y="44" width="6" height="28" transform="rotate(-18 48 72)"/><rect class="gold f" x="38" y="34" width="20" height="12" rx="3" transform="rotate(-18 48 40)"/></g><g transform="rotate(-18 151 90)"><rect x="136" y="78" width="30" height="10" rx="3"/><rect class="gold f" x="140" y="68" width="22" height="10" rx="3"/></g>',
  // a narrow car and a wide one on the same slope: the narrow one tips, the wide one's feet hold it
  wide: '<path d="M6 108l86-28M108 108l86-28"/><g class="w-tipper"><g transform="rotate(-18 48 82)"><rect x="40" y="46" width="16" height="30" rx="3"/><circle class="gold f" cx="42" cy="80" r="5"/><circle class="gold f" cx="54" cy="80" r="5"/></g></g><g transform="rotate(-18 151 92)"><rect x="143" y="56" width="16" height="30" rx="3"/><path d="M143 84h-24M159 84h24"/><circle class="gold f" cx="117" cy="90" r="5"/><circle class="gold f" cx="185" cy="90" r="5"/></g>',
  // the Lokaverk: the tower car's gold weight comes down from its head onto its plate, then the table rises steep and it
  // holds – a star
  final: '<path d="M8 112h184"/><g class="w-table"><rect x="40" y="100" width="136" height="8" rx="2"/><rect x="168" y="88" width="8" height="12" rx="2"/><rect x="124" y="88" width="40" height="10" rx="3"/><rect x="134" y="56" width="20" height="32" rx="3"/><rect class="gold f w-load" x="130" y="40" width="28" height="14" rx="3"/></g><path class="gold f w-star" d="M60 18l7 16 17 1-13 11 4 17-15-9-15 9 4-17-13-11 17-1Z"/>',
  // three odd robots – a wheel on the head, three arms, sideways – all roll up to the same gold flag
  weird: '<path d="M8 108h184"/><path class="gold" d="M178 108V30"/><path class="gold f" d="M178 30l-20 8 20 8Z"/><g class="w-go w-p0"><rect x="14" y="80" width="26" height="20" rx="4"/><circle cx="27" cy="72" r="8"/></g><g class="w-go w-p1"><rect x="52" y="80" width="22" height="20" rx="4"/><path d="M52 84l-10-12M74 84l10-12M63 80V64"/></g><g class="w-go w-p2"><rect x="92" y="70" width="18" height="30" rx="4"/><circle class="f" cx="101" cy="104" r="4"/></g>',
  // two balls side by side, a heavy one and a light one, drop from the top of their tubes and land together (the ticks
  // on the way are the same for both)
  galileo: `<path d="M8 112h184"/><path d="M48 112V8h104v104M100 8v104"/>${[30, 52, 74, 96].map(y => `<path class="dash" d="M56 ${y}h8M136 ${y}h8"/>`).join('')}<g class="w-ball"><circle class="f" cx="74" cy="20" r="9"/><circle class="gold" cx="126" cy="20" r="9"/></g>`,
  // Earth, the Moon and Mars, a gold pull arrow over each (long, short, between), and a ball falling onto each: fast on
  // Earth, slowest onto the Moon
  worlds: `${/** @type {[string, number, number][]} */ ([['earth', 40, 30], ['moon', 100, 12], ['mars', 160, 20]]).map(([key, x, pull], i) =>
    `<g transform="translate(${x - 18} 84) scale(.75)">${ICONS[key]}</g><path class="gold thick" d="M${x} ${78 - pull}v${pull}"/><path class="gold" d="M${x - 5} 73l5 6 5-6"/><circle class="f w-ball w-p${i}" cx="${x}" cy="12" r="6"/>`).join('')}`,
  // a robot on the scale: under it the world's pull arrow shrinks (Earth → the Moon) and the dial's needle falls with it
  scale: '<path d="M8 112h184"/><rect x="24" y="88" width="80" height="10" rx="3"/><rect x="44" y="56" width="40" height="32" rx="6"/><circle class="f" cx="54" cy="94" r="3"/><circle class="f" cx="74" cy="94" r="3"/><g class="w-pull"><path class="gold thick" d="M64 100v12"/></g><circle cx="152" cy="54" r="30"/><path class="dash" d="M152 84v28"/><g class="w-needle"><path class="gold thick" d="M152 54V30"/></g><circle class="gold f" cx="152" cy="54" r="5"/>',
  // the jump ramp: a short arc that lands near it (Earth) and a long, high one that floats far (the Moon)
  arcs: `<path d="M8 104h184"/><path class="f" d="M8 104l40-24v24Z"/><path class="w-fly w-p0" d="M48 80q16-18 34 24"/><path class="gold w-fly w-p1" d="M48 80q58-74 128 24"/><g transform="translate(70 4) scale(.5)">${ICONS.earth}</g><g transform="translate(164 4) scale(.5)">${ICONS.moon}</g>`,
  // the braking straight on Earth, Mars and the Moon (a world on each lane): each robot lets go at the dashed line and
  // slides – a little way on Earth, more than twice as far on Mars; on the Moon it slides into the hall's wall (a burst)
  // and its gold tape runs on through it to a ghost of the robot: the hall is too small
  brake: `<path class="dash" d="M40 4v112"/><rect class="f" x="146" y="4" width="6" height="112" rx="2"/>${/** @type {[string, number, number][]} */ ([['earth', 34, 24], ['mars', 72, 60], ['moon', 110, 106]]).map(([key, y, d], i) =>
    `<g transform="translate(0 ${y - 24}) scale(.42)">${ICONS[key]}</g><path d="M22 ${y}h124"/><path class="gold thick w-tape" d="M40 ${y - 7}h${d}"/><g class="w-slide w-p${i}"><rect x="24" y="${y - 12}" width="16" height="9" rx="3"/><circle class="f" cx="28" cy="${y - 2}" r="2.5"/><circle class="f" cx="36" cy="${y - 2}" r="2.5"/></g>`).join('')}<path class="gold dash w-tape" d="M152 103h18"/><rect class="dash w-tape" x="170" y="98" width="16" height="9" rx="3"/><path class="gold f w-tape" d="M149 88l3 7 7-2-4 6 6 4-7 1 1 7-5-5-5 5 1-7-7-1 6-4-4-6 7 2Z"/>`,
  // two robots jump: the light one turns over in the air and lands on its back; the one with a gold weight low at its
  // back lands on its wheels
  steady: '<path d="M8 108h184"/><g class="w-flip"><rect x="26" y="34" width="40" height="16" rx="5"/><rect x="40" y="18" width="12" height="16" rx="3"/><circle class="f" cx="34" cy="54" r="5"/><circle class="f" cx="58" cy="54" r="5"/></g><g class="w-land"><rect x="126" y="34" width="40" height="16" rx="5"/><rect x="140" y="18" width="12" height="16" rx="3"/><rect class="gold f" x="128" y="26" width="12" height="8" rx="2"/><circle class="f" cx="134" cy="54" r="5"/><circle class="f" cx="158" cy="54" r="5"/></g>',
  // chapter 2's: Hannes's blocks (up, a left turn, up) light one by one beside the path, each square lighting as the
  // robot reaches it – exactly what the blocks say
  literal: `${[0, 1, 2].map(i => `<rect class="w-blk w-p${i * 2}" x="14" y="${10 + i * 36}" width="30" height="30" rx="5"/>`).join('')}
    <path class="gold" d="M29 32V16M23 22l6-6 6 6M29 104V88M23 94l6-6 6 6M36 68v-8q0-6-6-6h-10M24 50l-4 4 4 4"/>
    ${[[146, 90], [146, 64], [146, 38], [120, 38], [94, 38]].map(([x, y], i) => `<rect class="w-sq w-p${i}" x="${x}" y="${y}" width="22" height="22" rx="2"/>`).join('')}
    <path class="gold f" d="M105 22l3 7 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1Z"/>`,
  // a ⬆ block and the squares ahead: the robot hops square by square, each lighting as it lands, to the star
  steps: `<rect class="gold" x="14" y="14" width="40" height="36" rx="6"/><path class="gold" d="M34 42V22M27 29l7-7 7 7"/>
    ${[0, 1, 2, 3, 4].map(i => `<rect class="w-sq w-p${i}" x="${24 + i * 34}" y="78" width="30" height="30" rx="3"/>`).join('')}
    <g class="w-bot"><rect class="f" x="30" y="84" width="18" height="18" rx="4"/></g><path class="gold f" d="M163 58l3 7 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1Z"/>`,
  // the number line 0 … 6: a hop of three, then three more – it lands on six
  line: `<path d="M10 92h180"/>${[0, 1, 2, 3, 4, 5, 6].map(n => `<path d="M${16 + n * 28} 86v12"/><text class="num" x="${16 + n * 28}" y="116">${n}</text>`).join('')}
    <path class="gold w-hop w-p0" d="M16 84q42-56 84 0"/><path class="gold w-hop w-p1" d="M100 84q42-56 84 0"/>`,
  // a whole turn in four quarters: the quarters fill one by one as the arrow turns a quarter at a time
  quarters: `${['M100 60V16A44 44 0 0 1 144 60Z', 'M100 60h44A44 44 0 0 1 100 104Z', 'M100 60v44A44 44 0 0 1 56 60Z', 'M100 60H56A44 44 0 0 1 100 16Z']
    .map((d, i) => `<path class="w-sq w-p${i}" d="${d}"/>`).join('')}<g class="w-turn"><path class="gold thick" d="M100 60V26M90 36l10-10 10 10"/></g>`,
  // a dance as a pattern: left, right, left, right – the blocks come in one by one, the last one gold
  pattern: `${[0, 1, 2, 3].map(i => `<g class="w-in w-p${i}"><rect class="${i % 2 ? 'gold' : ''}" x="${12 + i * 46}" y="36" width="38" height="44" rx="6"/>
    <path class="${i % 2 ? 'gold' : ''}" d="${i % 2 ? `M${24 + i * 46} 66v-8q0-6 6-6h8M${34 + i * 46} 48l4 4-4 4` : `M${38 + i * 46} 66v-8q0-6-6-6h-8M${28 + i * 46} 48l-4 4 4 4`}"/></g>`).join('')}`,
  // the plan (dashed) goes up and turns to the star; the gold trail follows it – and runs on past the star into the
  // crates, right where the wrong number is
  // chapter 9's: a battery's two wires – gold pulses run to the arm (it swings) and stop at the pulled-out plug on the
  // wheel's wire (the wheel stays still)
  path: '<rect x="14" y="44" width="46" height="30" rx="6"/><path class="f" d="M40 50l-8 9h6l-3 8 9-10h-6Z"/><path class="w-wire" d="M60 52C96 52 110 34 140 34"/><path class="w-run gold" d="M60 52C96 52 110 34 140 34"/><circle cx="156" cy="30" r="12"/><g class="w-turn"><rect class="gold" x="152" y="2" width="8" height="28" rx="3"/></g><path class="w-wire" d="M60 66C80 66 88 84 98 88"/><rect class="gold" x="98" y="82" width="12" height="12" rx="2"/><path class="w-wire" d="M118 92C126 94 132 96 140 96"/><circle class="f" cx="156" cy="96" r="14"/>',
  // a lightning battery's pulses race along its wire into a wheel that glows hotter and hotter – steam puffs off it
  hot: '<rect x="14" y="44" width="46" height="30" rx="6"/><path class="gold f" d="M42 47l-12 13h8l-4 10 13-14h-8Z"/><path class="w-wire" d="M60 59C96 59 110 80 136 80"/><path class="w-run gold" d="M60 59C96 59 110 80 136 80"/><circle class="w-heat gold f" cx="156" cy="80" r="16"/><path class="w-steam gold" d="M146 54c-4-4 4-7 0-11M156 54c-4-4 4-7 0-11M166 54c-4-4 4-7 0-11"/>',
  // one battery's meter fills a segment per part that drinks from it – the sixth runs past the dashed line: too many
  share: `<rect x="10" y="40" width="40" height="28" rx="6"/><path class="f" d="M34 45l-8 8h6l-3 7 8-9h-6Z"/>${[0, 1, 2, 3, 4, 5].map(i => `<rect class="w-sq w-p${i}${i === 5 ? ' gold' : ''}" x="${60 + i * 22}" y="44" width="18" height="22" rx="3"/>`).join('')}<path class="gold dash" d="M168 32v46"/><path d="M60 96h102"/>`,
  // the sun's rays fall on a solar panel and gold pulses run from it along the wire to a wheel
  sun: '<circle class="gold f" cx="30" cy="28" r="11"/><path class="gold w-ray" d="M30 6v6M30 44v6M8 28h6M46 28h6M14 12l4 4M42 40l4 4M14 44l4-4M42 16l4-4"/><path class="gold dash w-ray" d="M42 42L66 60M50 36L84 56"/><rect x="60" y="60" width="44" height="10" rx="2" transform="rotate(-12 82 65)"/><path d="M82 70v14"/><path class="w-wire" d="M104 74C130 74 140 94 158 94"/><path class="w-run gold" d="M104 74C130 74 140 94 158 94"/><circle class="f" cx="174" cy="94" r="14"/>',
  // chapter 9's hill: two balls let go from a low mark and a high one – the high one rolls on far out along the floor, the low one
  // stops soon; a gold tape lies under each roll
  hill: '<path d="M6 104h188"/><path class="f" d="M10 34v70h70Z"/><g class="w-roll w-lo"><circle class="gold f" cx="61" cy="75" r="7"/></g><g class="w-roll w-hi"><circle class="gold f" cx="27" cy="41" r="7"/></g><path class="gold thick w-tapes" d="M84 111h94M84 117h38"/>',
  // the program's three runs (▶ over them) knock the same pins – three gold bars, all as tall; beside them three runs
  // by hand, three bars of different heights
  same: `<path d="M8 108h184"/><path class="dash" d="M100 12v96"/><path class="gold f" d="M38 14l14 9-14 9Z"/>${[0, 1, 2].map(i => `<rect class="gold w-bar w-p${i}" x="${14 + i * 26}" y="48" width="18" height="60" rx="2"/>`).join('')}${[64, 30, 48].map((h, i) => `<rect class="w-bar w-p${i}" x="${114 + i * 26}" y="${108 - h}" width="18" height="${h}" rx="2"/>`).join('')}`,
  bug: '<path class="dash" d="M60 104V44H120"/><path class="gold f" d="M120 32l3 7 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1Z"/><path class="gold thick w-trail" d="M60 104V44H160"/><rect x="164" y="24" width="28" height="28" rx="3"/><rect x="164" y="56" width="28" height="28" rx="3"/><path class="gold w-bang" d="M150 30l8 8M158 30l-8 8"/>',
  // the stacking program as a strip of its moves – arm down, forward, arm forward, forward, arm down – coming in one by
  // one, the last one gold (LEARNING 67: the arm's moves as a strip of icons)
  stacker: `${['armDown', 'up', 'armHalf', 'armDown'].map((k, i) => `<g class="w-in w-p${i}"><rect class="${i === 3 ? 'gold' : ''}" x="${12 + i * 46}" y="36" width="38" height="44" rx="6"/>
    <g transform="translate(${15 + i * 46} 42) scale(.67)">${ICONS[k]}</g></g>`).join('')}`,
  // a race over the floor: a car on small wheels leaps off first but the car on big wheels catches it and reaches the gold
  // finish line first (LEARNING 54)
  wheels: '<path d="M8 40h184M8 92h184"/><path class="gold dash" d="M172 20v92"/><g class="w-small"><rect x="14" y="26" width="30" height="12" rx="4"/><circle class="f" cx="22" cy="42" r="5"/><circle class="f" cx="36" cy="42" r="5"/></g><g class="w-big"><rect x="14" y="76" width="30" height="12" rx="4"/><circle class="gold f" cx="22" cy="94" r="9"/><circle class="gold f" cx="38" cy="94" r="9"/></g>',
  // a lopsided car (one big wheel, one small) and a mirror line: the big wheel's twin appears on the other side, the two match
  mirror: '<path class="gold dash" d="M100 8v104"/><rect x="62" y="40" width="76" height="40" rx="8"/><circle class="gold f" cx="62" cy="60" r="16"/><circle class="f" cx="138" cy="60" r="8"/><g class="w-twin"><circle class="gold f" cx="138" cy="60" r="16"/></g>',
  // Gírval (LEARNING 57): a small cyan cog turns the big gold one – three quick turns of the small cog for one slow turn of the big
  cogs: `<g transform="translate(17.64 27.84) scale(1.424)"><g class="w-fast">${ICONS.cogSmall}</g></g><g transform="translate(65.2 9.2) scale(2.2)"><g class="w-slow">${ICONS.cogBig.replaceAll('class="f"', 'class="gold f"')}</g></g>`,
  // a signal from the Earth to Mars: the dot of light crawls along the long way between them (LEARNING 69)
  signal: `<g transform="translate(4 36)">${ICONS.earth}</g><g transform="translate(148 36)">${ICONS.mars}</g><path class="w-wire" d="M54 60C84 20 118 20 146 60"/><path class="w-run gold" d="M54 60C84 20 118 20 146 60"/>`,
  // the big job breaks into its small steps: the crate, the arm down, the arm forward, driving – coming together round a
  // gold star (LEARNING 73)
  job: aroundStar(['crate', 'armDown', 'armHalf', 'up']),
  // the squares' names (LEARNING 68): a grid of 5 × 4 squares, letters under it and numbers beside it – column C lights up from
  // its letter, then row 4 from its number, and where they cross C4 lights gold
  cross: `${[0, 1, 2, 3, 4].flatMap(i => [0, 1, 2, 3].map(j => `<rect x="${60 + i * 20}" y="${10 + j * 20}" width="18" height="18" rx="2"/>`)).join('')}
    <rect class="gold w-col" x="100" y="10" width="18" height="78" rx="2"/><rect class="gold w-row" x="60" y="10" width="98" height="18" rx="2"/>
    <rect class="gold f w-meet" x="100" y="10" width="18" height="18" rx="2"/>
    ${[...'ABCDE'].map((l, i) => `<text class="num${i === 2 ? ' w-l' : ''}" x="${69 + i * 20}" y="108">${l}</text>`).join('')}
    ${[4, 3, 2, 1].map((n, j) => `<text class="num${n === 4 ? ' w-n' : ''}" x="46" y="${24 + j * 20}">${n}</text>`).join('')}`,
  // chapter 6's (the Kastari, seen from the side at the left): a ball's arc draws itself – over it a steady arrow
  // forward, and beside it an arrow down that grows as the ball flies: forward, while the Earth pulls it down
  fling: `${KASTARI(10)}<path class="gold w-fly" pathLength="260" d="M20 62Q96 -14 172 104"/><path class="gold thick" d="M70 18h52M114 11l9 7-9 7"/><g class="w-pull"><path class="gold thick" d="M156 34v34"/><path class="gold" d="M149 62l7 9 7-9"/></g>`,
  // the same throw twice: on a battery box a short arc; on a lightning pack a long one, landing far further
  farther: `${KASTARI(10)}<path class="w-fly w-p0" pathLength="260" d="M20 62Q56 12 92 104"/><path class="gold w-fly w-p1" pathLength="260" d="M20 62Q104 -28 184 104"/><rect x="70" y="20" width="14" height="20" rx="3"/><path class="gold f" d="M150 6l-11 15h7l-4 12 12-16h-7l3-11Z"/>`,
  // the first throw comes down short of the ring; the Kastari drives nearer (the arrow along the floor) and the next
  // throw lands in it
  aim: `<ellipse class="gold" cx="150" cy="106" rx="22" ry="5"/>${KASTARI(10)}<path class="w-fly w-p0" pathLength="260" d="M20 62Q58 10 96 104"/><path class="gold thick" d="M36 116h34M64 110l7 6-7 6"/>${KASTARI(56, 'gold')}<path class="gold w-fly w-p1" pathLength="260" d="M66 62Q108 4 150 104"/>`,
  // a ball's arc goes up over a wall and comes down into the ring behind it
  over: `<ellipse class="gold" cx="160" cy="106" rx="22" ry="5"/><rect x="86" y="70" width="20" height="38" rx="2"/><path d="M86 89h20"/>${KASTARI(10)}<path class="gold w-fly" pathLength="260" d="M20 62Q92 -26 160 104"/>`,
  // chapter 5's: a crate slides out along the arm, and the gold arrow at its joint grows – further out is harder to
  // hold: the arm is a lever (LEARNING 33)
  lever: '<path d="M8 108h184"/><rect x="18" y="74" width="54" height="24" rx="5"/><circle class="f" cx="30" cy="102" r="6"/><circle class="f" cx="60" cy="102" r="6"/><rect x="58" y="56" width="128" height="8" rx="4"/><circle class="gold f" cx="58" cy="60" r="7"/><g class="w-load"><rect class="gold" x="68" y="36" width="20" height="20" rx="3"/></g><g class="w-pull"><path class="gold thick" d="M40 50V22"/><path class="gold" d="M33 28l7-9 7 9"/></g>',
  // a crane with a crate far out on its arm tips forward onto its front wheel; a weight drops onto its back and it stands
  // level again – the counterweight (LEARNING 34)
  counter: '<path d="M8 108h184"/><g class="w-bot"><rect x="26" y="74" width="54" height="24" rx="5"/><circle class="f" cx="38" cy="102" r="6"/><circle class="f" cx="68" cy="102" r="6"/><rect x="74" y="56" width="96" height="8" rx="4"/><circle class="gold f" cx="76" cy="60" r="7"/><rect class="gold" x="150" y="66" width="22" height="22" rx="3"/><rect class="w-weight" x="30" y="52" width="22" height="20" rx="3"/></g>',
  // each tool lifts what it fits: the claw's fingers round a pin, the Gripur's wide jaws round a crate (LEARNING 36)
  tools: '<path d="M8 108h184"/><g class="w-lift"><rect x="45" y="50" width="12" height="56" rx="6"/><path class="gold thick" d="M34 28v32l11 8M68 28v32l-11 8"/><path d="M34 28h34M51 28V8"/></g><g class="w-lift w-p1"><rect x="124" y="64" width="40" height="42" rx="3"/><path d="M124 85h40"/><path class="gold thick" d="M114 40v52h10M174 40v52h-10"/><path d="M114 40h60M144 40V8"/></g>',
  // a crate on the fork comes along high and is set down on the middle of the one below – the gold line through
  // their middles (LEARNING 37)
  stack: '<path d="M8 108h184"/><rect x="80" y="72" width="40" height="36" rx="3"/><path class="gold dash" d="M100 8v100"/><g class="w-set"><rect class="gold" x="80" y="34" width="40" height="36" rx="3"/><path class="thick" d="M76 72h52M76 72V20"/></g>',
  // arm, counterweight and grip come together round a gold star: a crane (LEARNING 40)
  crane: aroundStar(['arm', 'weight', 'clawClose', 'crate']),
  // chapter 4's: Hannes's eight blocks (forward, a right turn, four times over) fade, one Aftur holding the two of them
  // with a gold 4 takes their place, and the same square draws itself beside them (LEARNING 25)
  loop: `${[0, 1, 2, 3, 4, 5, 6, 7].map(i => `<g class="w-many"><rect x="${8 + (i % 4) * 24}" y="${10 + Math.floor(i / 4) * 26}" width="20" height="20" rx="4"/>
    <path class="${i % 2 ? 'gold' : ''}" d="${i % 2 ? `M${14 + (i % 4) * 24} ${24 + Math.floor(i / 4) * 26}v-4q0-4 4-4h5M${21 + (i % 4) * 24} ${13 + Math.floor(i / 4) * 26}l3 3-3 3` : `M${18 + (i % 4) * 24} ${26 + Math.floor(i / 4) * 26}v-12M${14 + (i % 4) * 24} ${18 + Math.floor(i / 4) * 26}l4-4 4 4`}"/></g>`).join('')}
    <g class="w-few"><rect class="gold" x="8" y="70" width="92" height="40" rx="8"/><rect x="16" y="80" width="20" height="20" rx="4"/><path d="M26 96V84M22 88l4-4 4 4"/>
    <rect x="42" y="80" width="20" height="20" rx="4"/><path class="gold" d="M48 94v-4q0-4 4-4h5M55 83l3 3-3 3"/><text class="num" x="82" y="97">4</text></g>
    <path class="gold w-fly" pathLength="260" d="M130 96V36H190V96Z"/>`,
  // two pens on one cart, one program: the pen on its front swings round every corner (the ears), the pen in its middle
  // draws the square (the robot's own way)
  ears: '<path class="w-fly" pathLength="260" d="M70 70V10A20 20 0 0 1 90 30H150A20 20 0 0 1 130 50V110A20 20 0 0 1 110 90H50A20 20 0 0 1 70 70"/><path class="gold thick w-fly w-p1" pathLength="260" d="M70 90V30H130V90Z"/>',
  // the number line 0 … 6: three hops of two – it lands on six, three times two (LEARNING 26)
  times: `<path d="M10 92h180"/>${[0, 1, 2, 3, 4, 5, 6].map(n => `<path d="M${16 + n * 28} 86v12"/><text class="num" x="${16 + n * 28}" y="116">${n}</text>`).join('')}
    ${[0, 1, 2].map(i => `<path class="gold w-hop w-p${i}" d="M${16 + i * 56} 84q28-44 56 0"/>`).join('')}`,
  // a rectangle two squares long and one wide: its sides light gold one after another, each with its length (LEARNING 29)
  perimeter: `<path class="dash" d="M70 34v40"/>${[['M30 74V34', 18, 60, 1], ['M30 34h80', 70, 26, 2], ['M110 34v40', 122, 60, 1], ['M110 74H30', 70, 94, 2]]
    .map(([d, x, y, n], i) => `<path class="gold thick w-side w-p${i}" pathLength="100" d="${d}"/><text class="num w-p${i}" x="${x}" y="${y}">${n}</text>`).join('')}<text class="num" x="164" y="60">= 6</text>`,
  // Sanngjörn prófun: two set-ups side by side, the batteries on the right one only (always glowing: one difference). First the
  // left one drives on the snail and the right one on the hare too (two glows: not fair); then the left one speeds up to the
  // hare as well (one glow: a fair test, a gold star)
  fair: `<path class="dash" d="M100 6v108"/>${[8, 106].map(x => `<g transform="translate(${x} 4)"><rect x="12" y="30" width="56" height="26" rx="7"/><circle class="f" cx="26" cy="62" r="8"/><circle class="f" cx="54" cy="62" r="8"/><rect x="26" y="8" width="26" height="22" rx="5"/></g>`).join('')}
    <g class="w-glow w-g1" transform="translate(112 8)">${[0, 1].map(i => `<g transform="translate(${i * 22} 0)"><rect class="gold" x="1" y="3" width="16" height="22" rx="3"/><path class="gold f" d="M10 8l-4 7h4l-1 6 5-8h-4Z"/></g>`).join('')}</g>
    <g transform="translate(26 80) scale(.75)"><g class="w-s1">${ICONS.slow}</g><g class="w-s2">${ICONS.fast}</g></g>
    <g transform="translate(124 80) scale(.75)">${ICONS.fast}</g>
    <rect class="gold w-glow w-g2" x="18" y="76" width="64" height="40" rx="8"/><rect class="gold w-glow w-g2" x="116" y="76" width="64" height="40" rx="8"/>
    <path class="gold f w-ok" d="M100 34l7 16 17 1-13 11 4 17-15-9-15 9 4-17-13-11 17-1Z" transform="translate(100 66) scale(.75) translate(-100 -56)"/>`,
  // two bins and a pile of balls dealt out one by one, a ball to each bin in turn: both bins end with the same (LEARNING 70)
  deal: `${[22, 112].map(x => `<path d="M${x} 44v54q0 10 10 10h46q10 0 10-10V44"/>`).join('')}${[[44, 98], [136, 98], [66, 98], [158, 98], [55, 78], [147, 78]]
    .map(([x, y], i) => `<circle class="gold f w-dealt w-p${i}" cx="${x}" cy="${y}" r="9"/>`).join('')}`,
  // a level beam with its crates as dots – each side a block of rows × columns (a seat's crates, one row for each crate): both blocks have the same number of dots (LEARNING 35)
  equal: equalOf([2, 3], [3, 2]),
  equal2: equalOf([1, 4], [2, 2]),
  equal3: equalOf([3, 4], [2, 6]),
  combine: '<g class="w-in w-1"><circle cx="40" cy="40" r="14"/></g><g class="w-in w-2"><rect x="146" y="26" width="10" height="34" rx="4"/></g><g class="w-in w-3"><path d="M30 88q20-16 40 0"/></g><g class="w-in w-4"><path d="M140 96l14-20 14 20Z"/></g><path class="gold f w-star" d="M100 34l7 16 17 1-13 11 4 17-15-9-15 9 4-17-13-11 17-1Z"/>',
};

/**
 * Build the course's screens and wire them up. game: { state, persist() }; bench: the workbench; hannes: the helper;
 * modes: one workshop mode at a time; build, wiring: the build screen and wiring mode (each with open(); the build
 * screen also points at a part and at a free socket: pointAtPart(n), pointAtSocket(n, socket)); here(): where he is ('shop', 'hall' or 'lab'); go(name, whileCovered):
 * go to a place (whileCovered runs behind the wipe); cover(name, fn): the wipe with a name over the screen while fn runs;
 * hallSpot(name, out): the screen spot of a thing in the test hall ('finish', 'flag', 'ring', 'tape', 'pins', 'crate') written into out, or null.
 * Returns { active, hall(), lab(), kit(), won(), wonToday(), measuring(), explain() } (see each).
 * @param {{ game: Game, bench: Bench, hannes: any, modes: Modes, build: { open(): void, pointAtPart(n: number): any, pointAtSocket(n: number, socket: string): any },
 *   wiring: { open(): void }, here: () => string, go: (name: string, whileCovered?: () => void) => Promise<void>,
 *   cover: (name: string, fn: () => void) => Promise<void>, hallSpot: (name: string, out: { x: number, y: number }) => ({ x: number, y: number } | null) }} options
 */
export function createCourse({ game, bench, hannes, modes, build, wiring, here, go, cover, hallSpot }) {
  /** His progress in the save (read each time: an imported backup replaces the state). */
  const learning = () => game.state.learning;
  const openButton = Object.assign(document.createElement('button'), { id: 'courseOpen', innerHTML: label('course', W.map) });
  openButton.dataset.allow = 'course';
  const map = Object.assign(document.createElement('section'), { id: 'course', className: 'panel', hidden: true });
  const bar = Object.assign(document.createElement('div'), { id: 'lessonBar', hidden: true });
  const guessCard = Object.assign(document.createElement('section'), { id: 'lessonGuess', className: 'panel', hidden: true });
  const setsCard = Object.assign(document.createElement('section'), { id: 'lessonSets', className: 'panel', hidden: true });
  const whyCard = Object.assign(document.createElement('section'), { id: 'lessonWhy', className: 'panel', hidden: true });
  document.getElementById('gear').before(openButton, map, bar, guessCard, setsCard, whyCard);
  const notebook = createNotebook({ game });

  let picked = '';                         // the station chosen on the map
  let line = Promise.resolve();            // the page's work for the steps, one after another (a step waits for the one before)
  let ending = false;                      // Hætta (or Flott) was pressed: the page does nothing more for the lesson's steps
  let whyTimer = 0;                        // the Hvers vegna card waiting to open after the done moment (cleared when the lesson ends)
  let chapterNext = null;                  // the chapter whose card comes after this Hvers vegna card (a Lokaverk just done), or null
  /** @type {Said | null} */
  let told = null;                         // the last line Hannes said for him to read (the hook, what happened) – for the step it came with
  /** @type {(() => void) | null} */
  let skip = null;                         // ends the wait while he reads (a tap on Hannes), while there is one

  /**
   * Where Hannes points for a step's `point` (src/learn/lessons/smidjan.js): a tile in the tray, a part on the robot, a
   * free socket on it ('socket:<part n>:<socket>'), a port in Víra, a thing in the test hall ('hall:finish', 'hall:flag', 'hall:ring', 'hall:tape', 'hall:pins', 'hall:crate'), or a button (a CSS selector) – a callout
   * target, found again every frame (the screens make their elements anew), or null for nothing.
   * @param {string | null} point
   */
  function where(point) {
    if (!point) return null;
    const [kind, a, b] = point.split(':');
    if (kind === 'part') return build.pointAtPart(Number(a));
    if (kind === 'socket') return build.pointAtSocket(Number(a), b);
    if (kind === 'hall') return out => hallSpot(a, out);
    const selector = kind === 'tile' ? `#build [data-part="${a}"]` : kind === 'port' ? `.w-port[data-n="${a}"][data-kind="${b}"]` : point;
    return out => { const el = document.querySelector(selector); return el ? pointAt(el)(out) : null; };
  }

  /**
   * Hannes says a lesson's line – loud: the lesson is what he chose, so he hears it even from a calm Hannes. A step's
   * line points at its one thing; it and a line to read (the hook, what happened: no point) stay until the next line –
   * the line to read is remembered for the step it comes with (told).
   */
  function say(level, key, { point, ...options } = /** @type {any} */ ({})) {
    if (point === undefined && level !== 'success') told = { level, key, icon: options.icon };
    hannes.say(level, key, { ...options, loud: true, ...(level !== 'success' && { seconds: 0 }), ...(point !== undefined && { target: where(point) }) });
  }

  /** How long line `key` stays up for a slow reader: READ.word a word, at least READ.least (ms) – after a miss just READ.least. @param {string} key @param {boolean} missed */
  const readMs = (key, missed) => (missed ? READ.least :Math.max(READ.least, lineOf(key).split(/\s+/).filter(w => /\p{L}/u.test(w)).length * READ.word));

  /** Wait while he reads line `key` (readMs; a ring on Hannes's chip counts it down) – or until he taps Hannes or his chip (skip). @param {string} key @param {boolean} [missed] @returns {Promise<void>} */
  function reading(key, missed = false) {
    return new Promise(done => {
      /** The wait is over: the ring goes, on. */
      const end = () => { clearTimeout(timer); if (skip === end) { skip = null; hannes.wait(0); } done(); };
      const ms = readMs(key, missed), timer = window.setTimeout(end, ms);
      skip = end;
      hannes.wait(ms, end);
    });
  }

  const session = createSession({ game, bench, say, onStep: stepped, onDone: done, today: () => dayOf(new Date()) });

  // every gated button on the page sleeps or wakes with the gate (the hall's buttons do their own: src/ui/drive.js)
  allow.onChange(() => lull());

  /**
   * The measuring tools he has for free play in the test hall: those of every lesson he has finished (their stage's
   * tools as they run at his band – the stopwatch in whole seconds from band 2).
   * @returns {Tools}
   */
  const kit = () => Object.assign({}, ...CHAPTERS.flatMap(c => c.lessons).filter(l => isDone(learning(), l.id)).map(l => session.plan(l.id).stage.tools ?? {}));

  /** The prize toys he has won (the heavy bowling ball): those of every lesson he has finished that has one. */
  const won = () => CHAPTERS.flatMap(c => c.lessons).filter(l => l.prize && isDone(learning(), l.id)).map(l => l.prize);

  /** The prize toys he won today (their lesson first finished today): they drop into the hall the first time he sees it. */
  const wonToday = () => CHAPTERS.flatMap(c => c.lessons).filter(l => l.prize && learning().lessons[l.id]?.d === dayOf(new Date())).map(l => l.prize);

  /* ---- the map ---- */

  /**
   * Draw the map: its head, per chapter its name and stations (ticks on finished lessons, the next one gold) in the part
   * that scrolls, and the card at its foot (filled by pick).
   */
  function drawMap() {
    /** True once he finished lesson id. */
    const done = id => isDone(learning(), id);
    map.innerHTML = `<div class="c-head"><h2>${iconSvg('course')}${W.mapTitle}</h2><button id="notebookOpen">${label('book', W.notebook.title)}</button><button class="panel-x" aria-label="${W.stop}">${iconSvg('close')}</button></div>
      <div class="c-map">${CHAPTERS.map(c => {
        const next = c.lessons.find(l => !done(l.id));
        return `<div class="c-chapter"><b>${W.chapters[c.id].name}</b><small>${W.chapters[c.id].intro}</small></div>
          <div class="c-line">${c.lessons.map((l, i) => {
            const cls = [done(l.id) && 'done', l === next && 'next', rewardAfter(l.id) && 'final'].filter(Boolean).join(' ');
            return `<button class="c-station ${cls}" data-lesson="${l.id}" aria-label="${W[l.id].title}">${iconSvg(l.icon)}<span>${c.letter}${c.first + i}</span>${done(l.id) ? `<i>${iconSvg('done')}</i>` : ''}</button>`;
          }).join('')}</div>`;
      }).join('')}</div>
      <div class="c-card" hidden></div>`;
  }

  /**
   * Choose station `id` ('' for none): only its station lights (the map stays as it is, scrolled where it was) and the
   * card at the foot shows its name (and "Lokaverk" for a chapter's final job: its last lesson, when the chapter ends with a card), Byrja, and Hvers vegna? once finished.
   * @param {string} id
   */
  function pick(id) {
    picked = id;
    for (const el of map.querySelectorAll('.c-station')) el.classList.toggle('picked', /** @type {HTMLElement} */ (el).dataset.lesson === id);
    const box = /** @type {HTMLElement} */ (map.querySelector('.c-card')), l = LESSONS.get(id);
    box.hidden = !l;
    if (!l) return;
    box.innerHTML = `<div class="c-title">${iconSvg(l.icon)}<div>${rewardAfter(id) ? `<small>${W.final}</small>` : ''}<b>${W[id].title}</b></div></div>
      <div class="c-buttons">${isDone(learning(), id) ? `<button id="lessonWhyOpen">${label('unknown', W.why)}</button>` : ''}
      <button id="lessonGo" class="big">${label('right', W.start)}</button></div>`;
  }

  /**
   * Open or close the map (a workshop mode of its own: other modes close). Opened, the next lesson is chosen – the one
   * after `after` (the lesson just finished) when he hasn't done it, else the first gold station – and its chapter
   * scrolled to the top of the map.
   * @param {boolean} on
   * @param {string} [after]
   */
  function showMap(on, after = '') {
    map.hidden = !on;
    openButton.setAttribute('aria-pressed', String(on));
    if (!on) { modes.closed('course'); return; }
    modes.opened('course', () => showMap(false));
    drawMap();
    const following = after && nextLesson(after), id = following && !isDone(learning(), following.id) ? following.id
      : /** @type {HTMLElement | null} */ (map.querySelector('.c-station.next'))?.dataset.lesson ?? '';
    pick(id);
    const line = map.querySelector(`[data-lesson="${id}"]`)?.parentElement, list = /** @type {HTMLElement} */ (map.querySelector('.c-map'));
    if (line) list.scrollTop = /** @type {HTMLElement} */ (line.previousElementSibling).offsetTop;
  }

  map.addEventListener('click', e => {
    const el = /** @type {HTMLElement} */ (e.target), station = /** @type {HTMLElement | null} */ (el.closest('[data-lesson]'));
    if (el.closest('.panel-x')) { play('blip'); showMap(false); return; }
    if (el.closest('#notebookOpen')) { play('blip'); notebook.open(); return; }
    if (station) { play('blip'); pick(station.dataset.lesson); return; }
    if (el.closest('#lessonGo')) { play('success'); begin(picked); return; }
    if (el.closest('#lessonWhyOpen')) { play('blip'); showWhy(LESSONS.get(picked), null); }
  });
  openButton.addEventListener('click', () => { play('blip'); showMap(map.hidden); });

  /* ---- a lesson ---- */

  /** Open the workshop screen of a step's place ('build' or 'wires'). @param {string} place */
  const openScreen = place => (place === 'build' ? build.open() : wiring.open());

  /** True when `place` (a step's) is one of the places with physics: the test hall or the lab. @param {string} place */
  const away = place => place === 'hall' || place === 'lab';

  /**
   * Start lesson `id`: the map closes; behind the wipe the lesson's robot goes on the pad and the first step's place
   * opens (the test hall or the lab, or the build screen or Víra under a wipe with the lesson's name); Hannes says the
   * hook.
   * @param {string} id
   */
  async function begin(id) {
    showMap(false);
    const first = session.plan(id).steps[0].place;
    /** Behind the wipe: the lesson begins, its robot on the pad, its screen open. */
    const start = () => {
      document.body.dataset.lesson = id;
      session.begin(id);
      if (!away(first)) openScreen(first);
    };
    /** The wipe has lifted (made below). */
    let opened = () => {};
    line = new Promise(resolve => { opened = resolve; });   // the first step waits for the wipe to lift
    showBar();
    await (away(first) ? go(first, start) : cover(W[id].title, start));
    opened();
  }

  /**
   * Go where a step happens, if he isn't there: the test hall or the lab, or the build screen or Víra (from the hall or
   * the lab behind the wipe).
   * @param {string} place
   */
  async function reach(place) {
    if (away(place)) { if (here() !== place) await go(place); return; }
    if (here() !== 'shop') await go('shop', () => openScreen(place));
    else if (modes.now !== place) openScreen(place);
  }

  /**
   * A step opened (or its guess was made): when the page has done the steps before, it waits while he reads what
   * Hannes has just said (`read`: the hook, what happened – reading), goes to the step's place, then shows the guess
   * card or says the step's line. When the step is somewhere else he goes there at once and reads there (a wait where
   * he stands would be dead time with his buttons asleep; there the next screen shows what the line is about – the
   * unwired port blinking in Víra), after a try that fell short (`back`) for only as long as the floor: he saw it happen.
   * @param {Lesson} lesson
   * @param {boolean} read
   * @param {boolean} back
   */
  function stepped(lesson, read, back) {
    const step = lesson.step, phase = lesson.phase, toRead = read ? told : null;
    if (!read) told = null;                // (a step that opened without one: nothing to say again before its line)
    /** Still the same lesson, step and phase (he may have stopped, or the step be done already). */
    const still = () => !ending && session.lesson === lesson && lesson.step === step && lesson.phase === phase;
    line = line.then(async () => {
      const leaving = away(step.place) ? here() !== step.place : modes.now !== step.place;   // the step is somewhere else
      if (toRead && !leaving) await reading(toRead.key);
      if (!still()) return;
      await reach(step.place);
      if (!still()) return;
      if (toRead && leaving) await reading(toRead.key, back);
      if (!still()) return;
      setsCard.hidden = !(step.card && phase === 'step');
      if (step.card && phase === 'step') showSets(lesson);
      if (phase === 'guess') showGuess(lesson); else lesson.tellStep();
    });
  }

  /**
   * The lesson is done (saved already): the bar goes, the done moment plays (Hannes has just said so), then the Hvers
   * vegna card opens by itself – his guess beside what happened – and its Flott ends the lesson.
   */
  function done() {
    const lesson = session.lesson;
    chapterNext = rewardAfter(lesson.record.id);
    play('success');
    bar.hidden = true;
    whyTimer = window.setTimeout(() => showWhy(LESSONS.get(lesson.record.id), lesson), DONE_MS);
  }

  /**
   * End the lesson (Hætta, or Flott once done): behind the wipe the gate opens, his own robot is back, he is in the
   * workshop with no screen open; then `then` – the map, or nothing.
   * @param {(() => void) | null} [then]
   */
  async function end(then = null) {
    ending = true;
    chapterNext = null;
    told = null;
    skip?.();
    clearTimeout(whyTimer);
    bar.hidden = guessCard.hidden = setsCard.hidden = whyCard.hidden = true;
    hannes.hide();
    /** Behind the wipe: the lesson's screen closes, the lesson ends. */
    const back = () => { modes.close(); session.stop(); delete document.body.dataset.lesson; };
    await (here() !== 'shop' ? go('shop', back) : cover('', back));
    ending = false;
    line = Promise.resolve();
    then?.();
  }

  /** Show the lesson bar (a round icon button, top right beside the magnifier): Hætta, the way out while it runs. */
  function showBar() {
    bar.hidden = false;
    bar.innerHTML = `<button data-act="stop" aria-label="${W.stop}">${iconSvg('close')}</button>`;
  }

  bar.addEventListener('click', e => {
    if (!/** @type {HTMLElement} */ (e.target).closest('[data-act=stop]') || !session.lesson) return;
    play('blip');
    end();
  });

  /**
   * The guess: the card – the question and a big picture button per choice (its band's words and pictures).
   * @param {Lesson} lesson
   */
  function showGuess(lesson) {
    const { predict } = lesson.record, text = name => lineOf(lesson.key(name));
    /** A choice's words: its own – or, a flag's distance, that many squares ('5 reitir': the lesson's [one, many] pair). */
    const words = c => (predict.flag ? byCount(W[lesson.record.id].squares, +c.slice(1)).replace('{n}', c.slice(1)) : text(`choices.${c}`));
    guessCard.innerHTML = `<h2>${W.guess}</h2>${predict.test ? setupsSvg(predict.test) : ''}<p>${text('ask')}</p><div class="l-choices">${lesson.choices.map(c =>
      `<button data-choice="${c}">${pictureSvg(choicePicture(predict, c))}<span>${words(c)}</span></button>`).join('')}</div>`;
    guessCard.classList.toggle('low', !!predict.flag || !!lesson.record.stage.seesaw);   // (the flag and the floor's squares – the seesaw and its crates – stay in sight above it)
    guessCard.hidden = false;
  }

  /**
   * The set-ups card (a step's `card`): Hannes's test as two columns – every row of it a button. A row that differs lights
   * up on both sides when he taps it; one that is the same only shows its "=" (the open step's check hears the taps).
   * @param {Lesson} lesson
   */
  function showSets(lesson) {
    setsCard.innerHTML = setupsSvg(lesson.record.predict.test, { tappable: true });
    setsCard.hidden = false;
  }

  setsCard.addEventListener('click', e => {
    const row = /** @type {HTMLElement} */ (e.target).closest('[data-row]'), lesson = session.lesson;
    const kind = row && lesson ? lesson.tap(/** @type {HTMLElement} */ (row).dataset.row) : '';
    if (!kind) return;
    play(kind === 'differs' ? 'success' : 'blip');
    row.classList.add(kind === 'differs' ? 'on' : 'same');
  });

  // a tap on a choice is his guess: the step opens
  guessCard.addEventListener('click', e => {
    const choice = /** @type {HTMLElement} */ (e.target).closest('[data-choice]')?.getAttribute('data-choice'), lesson = session.lesson;
    if (!choice || !lesson || lesson.phase !== 'guess') return;
    play('blip');
    guessCard.hidden = true;
    lesson.choose(choice);
  });

  /**
   * The Hvers vegna card of lesson `l`: its drawing, its two lines, Orð dagsins – and, after a lesson with a guess just
   * played (`played`), how the guess went (never "wrong": a surprise means we know more). Its two lines are those of the
   * band just played (a lesson's `words` may say them with its own numbers).
   * @param {LessonRecord} l
   * @param {Lesson | null} played
   */
  function showWhy(l, played) {
    const w = W[l.id], anim = played?.record.why.anim ?? l.why.anim, why = [0, 1].map(i => (played ? lineOf(played.key(`why.${i}`)) : w.why[i])), page = played?.guess ? pageHtml({ l: l.id, d: '', g: played.guess, r: played.result }, played.tally) : '';
    whyCard.innerHTML = `<svg class="l-anim w-${anim}" viewBox="0 0 200 120" aria-hidden="true">${ANIMS[anim]}</svg>
      <div class="l-why"><h2>${W.why}</h2><p>${why[0]}</p><p>${why[1]}</p>${page}
      <p class="l-word"><small>${W.word}</small><b>${w.word}</b></p></div>
      <button class="big" data-act="ok">${label('done', W.ok)}</button>`;
    whyCard.hidden = false;
  }

  /**
   * The chapter's own card, after its Lokaverk (in the Hvers vegna card's place): a gold medal with the chapter's icon,
   * "Þú kláraðir kaflann!", the card's title (its own, or the chapter's name) and what stays his (a prize: its icon beside
   * the words, as its button looks) – and Flott.
   * @param {{ id: string, icon: string, prize?: string }} chapter
   */
  function showChapter(chapter) {
    const c = W.chapters[chapter.id];
    play('success');
    whyCard.innerHTML = `<svg class="l-anim w-medal" viewBox="0 0 200 120" aria-hidden="true"><circle class="gold w-ring" cx="100" cy="60" r="50"/><circle cx="100" cy="60" r="40"/>
      <g transform="translate(70 30) scale(1.25)">${ICONS[chapter.icon]}</g>${[[26, 22], [174, 22], [20, 96], [180, 96]].map(([x, y], i) =>
        `<g transform="translate(${x - 50} ${y - 28}) scale(.5)"><path class="gold f w-spark w-p${i % 3}" d="M100 34l7 16 17 1-13 11 4 17-15-9-15 9 4-17-13-11 17-1Z"/></g>`).join('')}</svg>
      <div class="l-why"><h2>${W.chapterDone}</h2><p class="l-chapter">${c.title ?? c.name}</p><p${chapter.prize ? ' class="l-prize"' : ''}>${chapter.prize ? iconSvg(chapter.prize) : ''}${c.card}</p></div>
      <button class="big" data-act="ok">${label('done', W.ok)}</button>`;
    whyCard.hidden = false;
  }

  // Flott: after a lesson just done it ends the lesson (back to the map, its new tick) – after a Lokaverk the chapter's
  // card comes first; opened from the map it only closes
  whyCard.addEventListener('click', e => {
    if (!/** @type {HTMLElement} */ (e.target).closest('[data-act=ok]')) return;
    play('blip');
    if (chapterNext && session.lesson?.phase === 'done') { showChapter(chapterNext); chapterNext = null; return; }
    whyCard.hidden = true;
    if (session.lesson?.phase === 'done') { const id = session.lesson.record.id; end(() => showMap(true, id)); }
  });

  return /** @satisfies {Sealed} */ ({
    /** True while a lesson runs. */
    get active() { return session.active; },
    /**
     * He goes into the test hall: what watches it there (testdrive.js teach) – the lesson's toys, its check and "start
     * again" – as a new visit; or null without a lesson.
     */
    hall: () => session.hall(),
    /** He goes into the lab: what the lesson sets out there (labrun.js teach), as a new visit; or null without a lesson. */
    lab: () => session.lab(),
    kit,
    won,
    wonToday,
    /** True when a measuring tool may come out in the test hall now: the lesson running sets one out, or he has one. */
    measuring() {
      const tools = session.lesson ? { ...session.lesson.record.stage, ...session.lesson.step?.stage }.tools ?? {} : kit();
      return !!(tools.tape || tools.clock || tools.table || tools.drop || tools.scale || tools.jump || tools.hill || tools.brake || tools.shade);
    },
    /**
     * What Hannes says when asked during a lesson (a tap on his face): while he reads a line, that line – and the wait is
     * over (he has read it: the step's line comes now); during a step that came with a line to read, that line again,
     * then (after its reading time) the step's own; else the open step's line again, pointing at its one thing – or the
     * guess's question, or the idea once done (else null).
     * @returns {Said | null}
     */
    explain() {
      const lesson = session.lesson;
      if (!lesson) return null;
      const again = told && { ...told, fresh: true };
      if (skip) { skip(); return again; }
      const { phase, line, step } = lesson;
      if (again && phase === 'step') {
        reading(again.key).then(() => { if (!ending && session.lesson === lesson && lesson.step === step && lesson.phase === 'step') lesson.tellStep(); });
        return again;
      }
      const key = lesson.key(phase === 'done' ? 'done' : phase === 'guess' ? 'ask' : `steps.${line.say}`);
      const point = phase === 'step' ? line.point ?? null : null;
      return { level: 'info', key, icon: line?.icon ?? lesson.step?.icon ?? lesson.record.icon, fresh: true, target: where(point) };
    },
  });
}
