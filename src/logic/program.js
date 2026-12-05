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
   They are saved as the runner's own blocks ({ b: 'forward', squares }
   …), so the ids and fields are the runner's: NEVER rename one.

   His program is a list of blocks; edits make a new list (the old one
   is never changed – the screen keeps it for undo-free redraws and the
   save keeps the last one).

   How long a row his robot can run goes with its brain: the brain's
   memory (MEMORY, by brain part id – data only, so a new brain, a
   memory chip later or a bigger top value is one line here). The row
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
export const MAX_PROGRAMS = 12;                 // programs on his shelf (Forritin mín), like the garage's 12 robots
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
];

/** Which palette key a block of his row is ('forward', 'left', 'right', 'say', 'wait'), or null for one the lab doesn't have. */
export function kindOf(block) {
  switch (block?.b) {
    case 'forward': return 'forward';
    case 'turn': return block.dir === 'left' ? 'left' : 'right';
    case 'say': return 'say';
    case 'wait': return 'wait';
    default: return null;
  }
}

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
 * the first one.
 */
function cleanBlock(d) {
  switch (kindOf(d)) {
    case 'forward': return { b: 'forward', squares: whole(d.squares, MOST_SQUARES) };
    case 'left': case 'right': return { b: 'turn', dir: d.dir === 'left' ? 'left' : 'right', amount: 'quarter' };
    case 'say': return { b: 'say', line: SAY.includes(d.line) ? d.line : SAY[0] };
    case 'wait': return waitBlock(whole(d.beats / BEATS, MOST_SECONDS));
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
  return d.map(cleanBlock).filter(b => b !== null);
}

/** The program with `block` put in at place i (0 = first; past the end = last), unless it holds `most` blocks already. */
export function insert(list, i, block, most) {
  if (list.length >= most) return list;
  const at = Math.max(0, Math.min(list.length, i));
  return [...list.slice(0, at), block, ...list.slice(at)];
}

/** The program with block `from` moved so it ends up at place `to` (counted in the list without it). */
export function move(list, from, to) {
  if (from < 0 || from >= list.length) return list;
  const rest = list.filter((_, k) => k !== from);
  return [...rest.slice(0, Math.max(0, Math.min(rest.length, to))), list[from], ...rest.slice(Math.max(0, Math.min(rest.length, to)))];
}

/** The program without block i. */
export const remove = (list, i) => list.filter((_, k) => k !== i);

/** The program with block i changed by `patch` (a field and its new value, e.g. { squares: 3 }, { beats: 4 }), kept clean. */
export function change(list, i, patch) {
  if (i < 0 || i >= list.length) return list;
  const next = cleanBlock({ ...list[i], ...patch });
  return next ? list.map((b, k) => (k === i ? next : b)) : list;
}

/** The square (column c, row r – whole numbers, 0 = the middle square) that floor point x, z lies in. */
export const squareOf = (x, z) => ({ c: Math.round(x / SQUARE), r: Math.round(z / SQUARE) });

/**
 * Where the program should take the robot: from `start` { x, z, heading } (heading in radians, 0 = towards +Z,
 * growing to the left, as the runner counts it) the pose after every block that moves it, in order – the first
 * entry is the start itself. Only the moves count; say and wait stay where they are.
 * @returns {{ x: number, z: number, heading: number }[]}
 */
export function plan(blocks, start) {
  const poses = [{ ...start }];
  let { x, z, heading } = start;
  for (const block of blocks) {
    if (block.b === 'forward') {
      x += Math.sin(heading) * block.squares * SQUARE;
      z += Math.cos(heading) * block.squares * SQUARE;
    } else if (block.b === 'turn') heading += (block.dir === 'left' ? 1 : -1) * Math.PI / 2;
    else continue;
    poses.push({ x, z, heading });
  }
  return poses;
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
 * A copy of card i, right after it. Returns { shelf, at } (at = the copy's place) or { why: 'full' }.
 * @param {ProgramCard[]} shelf
 * @param {number} i
 * @returns {{ shelf?: ProgramCard[], at?: number, why?: 'full' }}
 */
export function copyCard(shelf, i) {
  if (!shelf[i]) return { shelf, at: i };
  if (shelf.length >= MAX_PROGRAMS) return { why: 'full' };
  return { shelf: [...shelf.slice(0, i + 1), { blocks: [...shelf[i].blocks] }, ...shelf.slice(i + 1)], at: i + 1 };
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
