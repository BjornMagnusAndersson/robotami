// @ts-check
/* ---------------------------------------------------------------
   The pictures of guesses and of what happened, shared by the guess
   card (src/ui/course.js) and the lab notebook (src/ui/notebook.js):
   line drawings in the hologram's style on a 100 × 80 grid, so he
   needs no reading to tell them apart.
   - A named choice has its own drawing (PICTURES: an arm straight out
     or on the side; a robot standing or tipped over; tries that knock
     the same each time or not; a car on two wheels standing or on its
     nose; weights up high or down low; a narrow car or a wide one).
   - A numbered choice ('n3') shows that many things of the lesson's
     kind (`predict.pictures`: batteries, floor squares, clock ticks,
     pins, dominoes) – a guess drawn as outlines, what happened filled in, so
     the two lie side by side like picture bars (LEARNING P3: robot
     first, then pictures, the number last and small).
   - A flag's guess ('f6') is the robot seen from the side on a row of
     floor squares with a flag that many squares ahead of its nose;
     what the tape measured is the same robot with that many squares
     filled gold – drawn to the same scale (12 squares fill the row),
     so near and far look near and far.
   --------------------------------------------------------------- */

const SERVO = '<rect x="30" y="38" width="40" height="30" rx="6"/><ellipse cx="50" cy="38" rx="14" ry="4"/><circle class="gold" cx="70" cy="53" r="5"/>';
const CAR = '<rect x="14" y="44" width="40" height="16" rx="5"/><circle class="f" cx="22" cy="64" r="6"/><circle class="f" cx="46" cy="64" r="6"/><rect x="24" y="30" width="20" height="14" rx="4"/>';
// chapter 3's cars: on one axle, seen from the side (its two wheels one behind the other); the tower car seen from the front
const AXLE = '<rect x="26" y="40" width="48" height="14" rx="5"/><rect x="34" y="26" width="18" height="14" rx="4"/><circle class="f" cx="50" cy="60" r="8"/>';
const FRONT = '<rect x="36" y="42" width="28" height="12" rx="4"/><rect x="40" y="30" width="20" height="12" rx="4"/>';

/**
 * The named choices: out – a servo with its arm straight out of the top ring; side – the arm on the ring on its side;
 * stays – a robot holding a crate up on a long arm, standing; tips – the robot lying on its side, its wheels in the
 * air, the crate on the floor; same – three bars of pins the same height; differ – three bars of different heights;
 * stands – a car on one axle standing level, nose – the same car down on its nose; high – the tower car seen from the
 * front with a gold weight up on a post, low – the weight down low between its wheels; narrow – the tower car on
 * wheels close together, wide – its wheels out on arms. None of them hints at the answer.
 */
const PICTURES = {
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
  tips: '<rect x="46" y="27" width="16" height="40" rx="5"/><circle class="f" cx="68" cy="35" r="6"/><circle class="f" cx="68" cy="59" r="6"/><rect x="32" y="37" width="14" height="20" rx="4"/><path class="gold" d="M38 62L20 59"/><rect class="gold" x="6" y="57" width="14" height="14" rx="2"/><path d="M4 71h92"/><path class="gold" d="M80 18q8 6 4 16M86 12q12 10 6 24"/>',
};

/** One thing of each kind, drawn in a 14 × 18 box at (0, 0): a battery, a floor square, a clock tick, a pin, a domino, a tilt-meter notch. */
const THINGS = {
  battery: '<rect x="1" y="3" width="12" height="15" rx="2"/><path d="M5 1h4"/><path class="f" d="M8 6l-3 5h3l-1 4 3-5H7Z"/>',
  square: '<rect x="1" y="3" width="12" height="12" rx="1"/>',
  clock: '<circle cx="7" cy="9" r="6"/><path d="M7 9V5M7 9l3 2"/>',
  pin: '<path d="M7 1.5a2 2 0 0 1 1.6 3.2c-.6.9-.2 2.3.6 4.3s1.3 6.5-2.2 7.5c-3.5-1-3-5.5-2.2-7.5s1.2-3.4.6-4.3A2 2 0 0 1 7 1.5Z"/>',
  domino: '<rect x="3.5" y="1.5" width="7" height="15" rx="1.5"/><circle class="f" cx="7" cy="6" r="1"/><circle class="f" cx="7" cy="12" r="1"/>',
  notch: '<path d="M1.5 16.5h11L1.5 6Z"/>',
};
const ROW = 6, CAP = 18;                 // things in a row; at most this many drawn (the number stays beside them)

/**
 * `n` things of `kind` in rows of ROW (at most CAP), as SVG inside a 100 × 80 picture; filled = what happened (solid
 * gold), else a guess (outlines). The number itself, small, under them.
 * @param {string} kind
 * @param {number} n
 * @param {boolean} filled
 */
function things(kind, n, filled) {
  const shown = Math.min(n, CAP), cols = Math.min(shown, ROW), rows = Math.ceil(shown / ROW) || 1, x0 = 50 - (cols * 16) / 2;
  const items = Array.from({ length: shown }, (_, i) =>
    `<g class="${filled ? 'gold solid' : ''}" transform="translate(${x0 + (i % ROW) * 16} ${40 - rows * 10 + Math.floor(i / ROW) * 20})">${THINGS[kind]}</g>`).join('');
  return `${items}<text x="50" y="77" class="num">${n}</text>`;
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
 * The picture of choice `choice` of a lesson's guess (`predict` of its record): its own drawing, a flag that many
 * squares ahead ('f6'), or that many things ('n3').
 * @param {NonNullable<LessonRecord['predict']>} predict
 * @param {string} choice
 */
export const choicePicture = (predict, choice) => PICTURES[choice] ?? (predict.flag ? lane(+choice.slice(1), false) : things(predict.pictures, +choice.slice(1), false));

/**
 * The picture of what happened (a lesson's result, src/learn/engine.js RESULTS): the drawing of the choice that
 * happened, the squares the tape measured (a flag's guess), or that many things, filled in.
 * @param {NonNullable<LessonRecord['predict']>} predict
 * @param {string | number} result
 */
export const resultPicture = (predict, result) => (typeof result !== 'number' ? PICTURES[result] ?? ''
  : predict.flag ? lane(result, true) : things(predict.pictures, result, true));

/**
 * His tries as picture bars (a lesson's tally, src/learn/engine.js): a gold bar per try, as tall as what it measured
 * (pins: ten fill it), its number under it – the first chart of his own (LEARNING P15).
 * @param {number[]} counts
 */
export function tallyPicture(counts) {
  const most = Math.max(10, ...counts), w = 100 / counts.length;
  return `<path d="M2 62h96"/>${counts.map((n, i) => {
    const h = 56 * n / most, x = i * w + w / 2;
    return `<rect class="gold solid" x="${x - 6}" y="${62 - h}" width="12" height="${h}" rx="2"/><text x="${x}" y="78" class="num">${n}</text>`;
  }).join('')}`;
}

/** A whole <svg> for a picture made by choicePicture, resultPicture or tallyPicture (styled by .l-pic in course.css). @param {string} inside */
export const pictureSvg = inside => `<svg class="l-pic" viewBox="0 0 100 80" aria-hidden="true">${inside}</svg>`;
