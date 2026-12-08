// @ts-check
/* ---------------------------------------------------------------
   His own programs in the lab (Tæknistofan, D-106): a row of big icon
   blocks, run by the block runner (src/logic/run.js) on his robot on
   the lab's square grid. Pure: no page, no 3D, no physics.

   The blocks he has (the lab's first box of blocks, M3's slice):
     forward  ⬆ "fram" – forward that many squares (1–5)
     left     ↺ a quarter turn to the left
     right    ↻ a quarter turn to the right
     say      💬 a speech bubble with one of the ready lines (SAY)
     wait     ⏳ "bíða" – stand still 1–5 seconds (saved as the runner's
              own wait block: 2 beats of half a second a second)
     repeat   🔁 "aftur" – does the blocks inside it 2–9 times (the
              runner's own repeat block: { b: 'repeat', times, body }).
              No repeat inside a repeat (D-131).
     arm      the arm: up, half way (straight forward) or down to the
              floor (the runner's own arm block: { b: 'arm', to }) – a
              new one goes down (ARMS)
     claw     the claw: open or closed (the runner's own claw block:
              { b: 'claw', open }) – a new one opens
     pen      the pen arm's pen: down (it draws) or up (the runner's own
              pen block: { b: 'pen', down }) – a new one lifts it (the
              pen is down when the robot starts)
   The arm and claw blocks are in the box only for a robot that has
   that part – in free play from the start (D-177) – and the pen
   block for a robot with a pen arm (src/scenes/labrun.js offered).
   They are saved as the runner's own blocks ({ b: 'forward', squares }
   …), so the ids and fields are the runner's: NEVER rename one.

   His program is a list of blocks; edits make a new list (the old one
   is never changed – the screen keeps it for undo-free redraws and the
   save keeps the last one). A block's place in it (a Place) is a
   number – its place in the row – or [i, j]: place j inside the
   repeat at place i. On the screen the row is a line of cells
   (cellsOf): a repeat is its head, the blocks inside it (an empty one:
   a hole to drop a block in) and its end; a block let go before a
   cell goes to that cell's place.

   How long a row his robot can run goes with its brain: the brain's
   memory (MEMORY, by brain part id – data only, so a new brain, a
   memory chip later or a bigger top value is one line here). A repeat
   counts as one block, and the blocks inside it once each – however
   many times it does them (sizeOf): a loop saves memory. The row
   shows the empty places left; a full row takes no more blocks. A saved
   row longer than the brain's memory (made with Ofurheili, then the
   brain swapped back) is kept whole: the blocks past the memory wait,
   dimmed, and only the first ones run – nothing he made is lost.

   His programs are his, not a robot's: every robot can run every one.
   Each robot keeps the row he is building for it (`programs`, by robot
   id, saved at every edit), and the shelf (Forritin mín) keeps the
   programs he put on cards – at most MAX_PROGRAMS (like the garage's
   12 robots), with a bin of the last BIN_SIZE thrown away. A row he
   leaves (loading a card, Hreinsa) that is on no card goes to the bin:
   nothing he made is lost. The shelf operations are pure, like the
   garage's (src/workshop/garage.js): lists in, new lists out.

   plan() works out where a program should take the robot, square by
   square – the "map" the runner follows – so a test can check a real
   run against it, and the lab can tell when the robot slid off its way.
   outline() works out the lines a pen between the wheels draws on the
   way (chapter 4's shapes), and rectangleOf() whether they make one.
   --------------------------------------------------------------- */
import { SQUARE } from './run.js';
import { BIN_SIZE } from '../core/save.js';

/**
 * How many blocks a robot's brain remembers (the longest row it runs), by brain part id; a robot with no brain gets
 * Heili's. Steps planned: a third brain or upgrade with 30, then memory chips as rewards – never past `top` (today's top
 * value, not a limit built into the row, the save or the screen: they take any length).
 */
export const MEMORY = { brains: { brain: 12, 'brain-super': 20 }, none: 12, top: 50 };
export const MOST_SQUARES = 5;                  // "fram" goes 1 … 5 squares (the chooser's buttons)
export const MOST_SECONDS = 5;                  // "bíða" waits 1 … 5 seconds (the chooser's buttons)
export const TIMES = { fewest: 2, most: 9 };    // "aftur" does its blocks 2 … 9 times (the chooser's buttons; D-131)
/** The arm block's places, in the chooser's order: up, half way (straight forward), down to the floor (src/logic/run.js). */
export const ARMS = ['up', 'middle', 'floor'];
export const MAX_PROGRAMS = 12;                // programs on his shelf (Forritin mín), like the garage's 12 robots
const BEATS = 2;                                // the runner's beats in a second of waiting (a beat is half a second: src/logic/run.js)
const MOST_ROWS = 200;                          // the robots' rows a save keeps (one per robot: more robots than the garage holds)
/** The ready lines of the say block, in the chooser's order (their words: T.lab.say in src/text/is.js). */
export const SAY = ['hi', 'wow', 'yay', 'fun', 'haha', 'beep'];
/** The picture that goes with each ready line (on the block, in the chooser and in the speech bubble). */
export const EMOJI = { hi: '👋', wow: '🤩', yay: '🎉', fun: '😄', haha: '😂', beep: '🤖' };

/** A wait block that stands still `seconds` seconds. */
export const waitBlock = seconds => ({ b: 'wait', beats: seconds * BEATS });

/** The blocks in his box (the palette), in its order: each one's key and the block it puts in his row. */
export const PALETTE = [
  { key: 'forward', make: () => ({ b: 'forward', squares: 1 }) },
  { key: 'left', make: () => ({ b: 'turn', dir: 'left', amount: 'quarter' }) },
  { key: 'right', make: () => ({ b: 'turn', dir: 'right', amount: 'quarter' }) },
  { key: 'say', make: () => ({ b: 'say', line: SAY[0] }) },
  { key: 'wait', make: () => waitBlock(1) },
  { key: 'repeat', make: () => ({ b: 'repeat', times: TIMES.fewest, body: [] }) },
  { key: 'arm', make: () => ({ b: 'arm', to: 'floor' }) },
  { key: 'claw', make: () => ({ b: 'claw', open: true }) },
  { key: 'pen', make: () => ({ b: 'pen', down: false }) },
];

/** Which palette key a block of his row is ('forward', 'left', 'right', 'say', 'wait', 'repeat', 'arm', 'claw', 'pen'), or null for one the lab doesn't have. */
export function kindOf(block) {
  switch (block?.b) {
    case 'forward': return 'forward';
    case 'turn': return block.dir === 'left' ? 'left' : 'right';
    case 'say': return 'say';
    case 'wait': return 'wait';
    case 'repeat': return 'repeat';
    case 'arm': return 'arm';
    case 'claw': return 'claw';
    case 'pen': return 'pen';
    default: return null;
  }
}

/** True when a tap on a block of palette key `kind` in his row opens a chooser with something to choose (all but the turns). @param {string | null} kind */
export const choosable = kind => kind !== null && kind !== 'left' && kind !== 'right';

/** How many seconds a wait block waits (its beats are half seconds). */
export const secondsOf = block => block.beats / BEATS;

/** A number made whole and kept to 1 … most (not a number: 1). */
const whole = (v, most) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(most, Math.max(1, n)) : 1;
};

/**
 * One block as the lab keeps it, or null when it isn't one of his blocks (a damaged save, a block from a newer game):
 * the number of squares made a whole number 1 … MOST_SQUARES, a wait whole seconds 1 … MOST_SECONDS, an unknown line
 * the first one, an arm block's unknown place down to the floor, a claw block open unless it says closed, a pen block up
 * unless it says down, a repeat's times whole 2 … 9 and the blocks inside it kept clean – no repeat inside a repeat (inside:
 * this block is inside one).
 */
function cleanBlock(d, inside = false) {
  switch (kindOf(d)) {
    case 'forward': return { b: 'forward', squares: whole(d.squares, MOST_SQUARES) };
    case 'left': case 'right': return { b: 'turn', dir: d.dir === 'left' ? 'left' : 'right', amount: 'quarter' };
    case 'say': return { b: 'say', line: SAY.includes(d.line) ? d.line : SAY[0] };
    case 'wait': return waitBlock(whole(d.beats / BEATS, MOST_SECONDS));
    case 'arm': return { b: 'arm', to: ARMS.includes(d.to) ? d.to : 'floor' };
    case 'claw': return { b: 'claw', open: d.open !== false };
    case 'pen': return { b: 'pen', down: d.down === true };
    case 'repeat': return inside ? null : {
      b: 'repeat', times: Math.max(TIMES.fewest, whole(d.times, TIMES.most)),
      body: Array.isArray(d.body) ? d.body.map(b => cleanBlock(b, true)).filter(b => b !== null) : [],
    };
    default: return null;
  }
}

/** How many blocks robot `robot` (saved robot data) can run: its brain's memory (MEMORY). */
export function memoryOf(robot) {
  const brain = robot?.parts?.find(p => Object.hasOwn(MEMORY.brains, p.part));
  return Math.min(MEMORY.top, brain ? MEMORY.brains[brain.part] : MEMORY.none);
}

/** His program from whatever was saved (anything): only blocks the lab knows – all of them, however many. */
export function cleanProgram(d) {
  if (!Array.isArray(d)) return [];
  return d.map(b => cleanBlock(b)).filter(b => b !== null);
}

/** How many blocks of the brain's memory a program takes: a repeat one, and the blocks inside it once each. */
export const sizeOf = blocks => blocks.reduce((n, b) => n + (b.b === 'repeat' ? 1 + b.body.length : 1), 0);

/**
 * The part of a program a brain that remembers `most` blocks runs: its first blocks as far as they fit (sizeOf) – a
 * repeat that only partly fits, with as many of its blocks as do.
 */
export function fit(blocks, most) {
  const out = [];
  let room = most;
  for (const b of blocks) {
    if (room <= 0) break;
    if (b.b === 'repeat') out.push(b.body.length < room ? b : { ...b, body: b.body.slice(0, room - 1) });
    else out.push(b);
    room -= sizeOf([b]);
  }
  return out;
}

/** A program with every repeat written out: the blocks one after another, as the robot does them. */
export const unroll = blocks => blocks.flatMap(b => (b.b === 'repeat' ? Array.from({ length: b.times }, () => unroll(b.body)).flat() : [b]));

/** The block at place `at` (a Place: see the top) of a program, or undefined. */
export const blockAt = (list, at) => (Array.isArray(at) ? list[at[0]]?.body?.[at[1]] : list[at]);

/** A Place as text ('3', or '3.1' inside a repeat): how the screen marks a block's cell. */
export const placeKey = at => (Array.isArray(at) ? `${at[0]}.${at[1]}` : String(at));

/** The list with `block` put in at place i (0 = first; past the end = last). */
const put = (list, i, block) => {
  const at = Math.max(0, Math.min(list.length, i));
  return [...list.slice(0, at), block, ...list.slice(at)];
};

/**
 * The program with `block` put in at place `at` (a Place: past the end = last), unless the brain's memory (`most`)
 * has no room for it. A repeat put inside a repeat goes right after that one (no repeat inside a repeat, D-131).
 */
export function insert(list, at, block, most) {
  if (sizeOf(list) + sizeOf([block]) > most) return list;
  if (!Array.isArray(at)) return put(list, at, block);
  const [i, j] = at;
  if (list[i]?.b !== 'repeat') return put(list, i, block);
  if (block.b === 'repeat') return put(list, i + 1, block);
  return list.map((b, k) => (k === i ? { ...b, body: put(b.body, j, block) } : b));
}

/** The program with the block at place `from` moved so it ends up at place `to` (counted in the program without it). */
export function move(list, from, to) {
  const block = blockAt(list, from);
  return block ? insert(remove(list, from), to, block, Infinity) : list;
}

/** The program without the block at place `at` (a repeat goes with the blocks inside it). */
export const remove = (list, at) => (Array.isArray(at)
  ? list.map((b, k) => (k === at[0] && b.b === 'repeat' ? { ...b, body: b.body.filter((_, m) => m !== at[1]) } : b))
  : list.filter((_, k) => k !== at));

/**
 * The program with the block at place `at` changed by `patch` (a field and its new value, e.g. { squares: 3 },
 * { beats: 4 }, { times: 5 }), kept clean.
 */
export function change(list, at, patch) {
  const was = blockAt(list, at);
  const next = was && cleanBlock({ ...was, ...patch }, Array.isArray(at));
  if (!next) return list;
  if (!Array.isArray(at)) return list.map((b, k) => (k === at ? next : b));
  return list.map((b, k) => (k === at[0] ? { ...b, body: b.body.map((x, m) => (m === at[1] ? next : x)) } : b));
}

/**
 * His row as the screen draws it: a cell per block in order – a repeat as its head, the blocks inside it and its end
 * (an empty one: a hole between them, to drop a block in). Each cell has its kind ('block', 'head', 'in', 'hole',
 * 'end'), its block (not the hole's and the end's), `n` – its place in the brain's memory (the hole and the end take
 * none: −1) – and `at`: the place a block let go before it goes to (its own place; the hole's and the end's are inside
 * the repeat, at its start and its end).
 * @returns {{ kind: 'block' | 'head' | 'in' | 'hole' | 'end', at: number | [number, number], block?: Block, n: number }[]}
 */
export function cellsOf(blocks) {
  /** @type {ReturnType<typeof cellsOf>} */
  const cells = [];
  let n = 0;
  blocks.forEach((b, i) => {
    if (b.b !== 'repeat') { cells.push({ kind: 'block', at: i, block: b, n: n++ }); return; }
    cells.push({ kind: 'head', at: i, block: b, n: n++ });
    b.body.forEach((inner, j) => cells.push({ kind: 'in', at: [i, j], block: inner, n: n++ }));
    if (!b.body.length) cells.push({ kind: 'hole', at: [i, 0], n: -1 });
    cells.push({ kind: 'end', at: [i, b.body.length], n: -1 });
  });
  return cells;
}

/** The place a block let go before cell g of `cells` (cellsOf) goes to – after the last one (g past the end): the row's end. */
export const placeBefore = (cells, g, blocks) => cells[g]?.at ?? blocks.length;

/** The square (column c, row r – whole numbers, 0 = the middle square) that floor point x, z lies in. */
export const squareOf = (x, z) => ({ c: Math.round(x / SQUARE), r: Math.round(z / SQUARE) });

/**
 * Where the program should take the robot: from `start` { x, z, heading } (heading in radians, 0 = towards +Z,
 * growing to the left, as the runner counts it) the pose after every block that moves it, in order – the first
 * entry is the start itself. Only the moves count; say and wait stay where they are; a repeat does its blocks again (unroll).
 * @returns {{ x: number, z: number, heading: number }[]}
 */
export function plan(blocks, start) {
  const poses = [{ ...start }];
  let { x, z, heading } = start;
  for (const block of unroll(blocks)) {
    if (block.b === 'forward') {
      x += Math.sin(heading) * block.squares * SQUARE;
      z += Math.cos(heading) * block.squares * SQUARE;
    } else if (block.b === 'turn') heading += (block.dir === 'left' ? 1 : -1) * Math.PI / 2;
    else continue;
    poses.push({ x, z, heading });
  }
  return poses;
}

// the way "forward" goes on the lab's grid after that many quarter turns to the left: [columns, rows] per square
const WAYS = [[0, -1], [-1, 0], [0, 1], [1, 0]];

/**
 * What a pen right between the robot's wheels (the drawing cart's) draws when the robot does `blocks`, in floor squares:
 * each side from one square's middle to the next that it goes along with its pen down – once, however often it goes
 * there – as a 'c,r c,r' key. It starts on square 0, 0 with its pen down; a pen block lifts it or puts it down; a repeat
 * does its blocks again (unroll). Only the shape counts, so where it starts and which way it faces don't matter.
 * @param {Block[]} blocks
 * @returns {Set<string>}
 */
export function outline(blocks) {
  const lines = new Set();
  let c = 0, r = 0, way = 0, down = true;
  for (const b of unroll(blocks)) {
    if (b.b === 'turn') way = (way + (b.dir === 'left' ? 1 : 3)) % 4;
    else if (b.b === 'pen') down = b.down;
    else if (b.b === 'forward') {
      for (let i = 0; i < b.squares; i++) {
        const from = `${c},${r}`;
        c += WAYS[way][0];
        r += WAYS[way][1];
        if (down) lines.add([from, `${c},${r}`].sort().join(' '));
      }
    }
  }
  return lines;
}

/**
 * The rectangle that drawn sides `lines` (outline) make, as [long, short] sides in squares – or null when they make no
 * rectangle: every side of its outline drawn, and nothing else (a square: two the same).
 * @param {Set<string>} lines
 * @returns {number[] | null}
 */
export function rectangleOf(lines) {
  const sides = [...lines].map(line => line.split(' ').map(sq => sq.split(',').map(Number)));
  if (!sides.length) return null;
  const cs = sides.flat().map(e => e[0]), rs = sides.flat().map(e => e[1]);
  const [c0, c1, r0, r1] = [Math.min(...cs), Math.max(...cs), Math.min(...rs), Math.max(...rs)];
  const w = c1 - c0, h = r1 - r0;
  /** True when a side ([from, to] squares) runs along an edge of the rectangle (both its ends on the same edge). @param {number[][]} side */
  const along = ([a, b]) => (a[0] === b[0] && (a[0] === c0 || a[0] === c1)) || (a[1] === b[1] && (a[1] === r0 || a[1] === r1));
  // a rectangle's outline has 2 × (w + h) sides; that many, all along its edges (each once: lines is a set), is all of it
  return w > 0 && h > 0 && lines.size === 2 * (w + h) && sides.every(along) ? [Math.max(w, h), Math.min(w, h)] : null;
}

/**
 * How a run went, for Hannes to say (src/scenes/labrun.js): real = the square the robot stopped on, path = the plan's
 * poses (plan()), flag = the square he guessed (null: no guess), onGrid(square) = true when a square is on the grid.
 *   'right'  it stopped on his flag
 *   'slid'   the plan ends on his flag but the robot stopped elsewhere: he guessed right, the robot slid
 *   'near'   one square from his flag;  'miss' further
 *   'wall'   (no flag) the program leads off the grid: the rim stopped it
 *   'drift'  (no flag) it stopped off the square the plan ends on: it slid
 *   'ok'     (no flag) it stopped where the plan ends
 * @param {{ c: number, r: number }} real
 * @param {{ x: number, z: number }[]} path
 * @param {{ c: number, r: number } | null} flag
 * @param {(square: { c: number, r: number }) => boolean} onGrid
 */
export function verdict(real, path, flag, onGrid) {
  const end = path.at(-1), want = squareOf(end.x, end.z);
  const wall = !path.every(p => onGrid(squareOf(p.x, p.z)));
  /** How many squares apart two squares are (diagonal steps count as one). */
  const apart = (a, b) => Math.max(Math.abs(a.c - b.c), Math.abs(a.r - b.r));
  if (flag) {
    if (apart(real, flag) === 0) return 'right';
    if (apart(want, flag) === 0 && !wall) return 'slid';
    return apart(real, flag) === 1 ? 'near' : 'miss';
  }
  if (wall) return 'wall';
  return apart(real, want) === 0 ? 'ok' : 'drift';
}

/* ---- his programs: each robot's row, the shelf (Forritin mín) and its bin ---- */

/** The lab's part of a fresh save: no rows, an empty shelf, an empty bin. @returns {GameState['lab']} */
export const freshLab = () => ({ programs: {}, shelf: [], bin: [] });

/** True when two programs are the same blocks in the same order. */
export const sameProgram = (a, b) => a.length === b.length && JSON.stringify(a) === JSON.stringify(b);

/** The place of the card on `shelf` that holds this very program, or −1. */
export const cardOf = (shelf, blocks) => shelf.findIndex(card => sameProgram(card.blocks, blocks));

/** A card from whatever was saved: { blocks } (its blocks kept clean), or null when it isn't one. */
const cleanCard = d => (d && typeof d === 'object' && Array.isArray(d.blocks) ? { blocks: cleanProgram(d.blocks) } : null);

/** Cards from whatever was saved: only cards, at most `most`. */
const cleanCards = (d, most) => (Array.isArray(d) ? d.map(cleanCard).filter(c => c !== null).slice(0, most) : []);

/**
 * The lab's part of a save from whatever was stored (anything): each robot's row by its id (cleanProgram), the shelf and
 * the bin. A save from before the shelf has none: its robots' rows (the ones with blocks, each once) go onto the shelf,
 * so a program he made for one robot is there for all of them – all of them, even past MAX_PROGRAMS (nothing he made is
 * lost; only saving a new card stops at the limit).
 * @returns {GameState['lab']}
 */
export function cleanLab(d) {
  const lab = freshLab();
  if (!d || typeof d !== 'object') return lab;
  if (d.programs && typeof d.programs === 'object' && !Array.isArray(d.programs)) {
    for (const [id, list] of Object.entries(d.programs).slice(0, MOST_ROWS)) if (/^[\w-]{1,40}$/.test(id)) lab.programs[id] = cleanProgram(list);
  }
  if (Array.isArray(d.shelf)) lab.shelf = cleanCards(d.shelf, MOST_ROWS);
  else for (const blocks of Object.values(lab.programs)) if (blocks.length && cardOf(lab.shelf, blocks) < 0) lab.shelf.push({ blocks });
  lab.bin = cleanCards(d.bin, BIN_SIZE);
  return lab;
}

/**
 * Put program `blocks` on a new card at the end of the shelf. Returns { shelf, at } (at = its card's place) – the same
 * shelf when a card holds it already (`at` that card) – or { why }: 'empty' (no blocks to keep), 'full' (MAX_PROGRAMS).
 * @param {ProgramCard[]} shelf
 * @param {Block[]} blocks
 * @returns {{ shelf?: ProgramCard[], at?: number, why?: 'empty' | 'full' }}
 */
export function saveCard(shelf, blocks) {
  if (!blocks.length) return { why: 'empty' };
  const had = cardOf(shelf, blocks);
  if (had >= 0) return { shelf, at: had };
  if (shelf.length >= MAX_PROGRAMS) return { why: 'full' };
  return { shelf: [...shelf, { blocks: [...blocks] }], at: shelf.length };
}

/**
 * The bin with program `blocks` put in it (newest first; only the last BIN_SIZE stay) – unless it has no blocks, a card on
 * `shelf` holds it, or it is the bin's newest already: then the same bin. The row he leaves goes here.
 * @param {ProgramCard[]} shelf
 * @param {ProgramCard[]} bin
 * @param {Block[]} blocks
 */
export function setAside(shelf, bin, blocks) {
  if (!blocks.length || cardOf(shelf, blocks) >= 0 || (bin[0] && sameProgram(bin[0].blocks, blocks))) return bin;
  return [{ blocks: [...blocks] }, ...bin].slice(0, BIN_SIZE);
}

/**
 * Throw card i into the bin (newest first; only the last BIN_SIZE stay). Returns { shelf, bin }.
 * @param {ProgramCard[]} shelf
 * @param {ProgramCard[]} bin
 * @param {number} i
 */
export function throwCard(shelf, bin, i) {
  if (!shelf[i]) return { shelf, bin };
  return { shelf: shelf.filter((_, k) => k !== i), bin: [shelf[i], ...bin].slice(0, BIN_SIZE) };
}

/**
 * Fetch program j back from the bin onto the end of the shelf. Returns { shelf, bin, at } (at = its card's place; a card
 * that holds it already: that one, and it leaves the bin) – or { why: 'full' }.
 * @param {ProgramCard[]} shelf
 * @param {ProgramCard[]} bin
 * @param {number} j
 * @returns {{ shelf?: ProgramCard[], bin?: ProgramCard[], at?: number, why?: 'full' }}
 */
export function restoreCard(shelf, bin, j) {
  if (!bin[j]) return { shelf, bin, at: -1 };
  const saved = saveCard(shelf, bin[j].blocks);
  return saved.why ? { why: 'full' } : { shelf: saved.shelf, bin: bin.filter((_, k) => k !== j), at: saved.at };
}

/**
 * Take program `blocks` back out of the bin (the newest one with these blocks) – he undid the Hreinsa that put it there.
 * @param {ProgramCard[]} bin
 * @param {Block[]} blocks
 */
export function takeBack(bin, blocks) {
  const j = bin.findIndex(card => sameProgram(card.blocks, blocks));
  return j < 0 ? bin : bin.filter((_, k) => k !== j);
}
