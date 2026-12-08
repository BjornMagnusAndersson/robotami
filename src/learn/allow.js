// @ts-check
/* ---------------------------------------------------------------
   The lesson gate: what he may do right now (D-101 – a lesson is a
   guided path, not a sandbox). One small description, published by
   the lesson being played (src/learn/session.js) step by step, and
   asked by the game in the one place each screen already decides what
   to show:
     parts    the part ids the tray shows (src/ui/build.js)
     sockets  'n:socket' – the free sockets that glow and take a part
     glow     { part id: ['n:socket', …] } – the free sockets whose ring glows green when that part is held: the
              best places for it (a hint, never a rule: every socket in `sockets` still takes it)
     remove   part numbers whose round menu offers "Taka af" (and that
              a part of their kind may be dropped on: it takes their place)
     swap     part numbers a part of their kind may be dropped on – it
              takes their place (swapPart in src/workshop/edit.js) – while
              "Taka af" stays asleep
     mirror   part numbers whose round menu offers "Spegla"
     turn     part numbers whose round menu offers "Snúa"
     info     part numbers whose round menu offers "Upplýsingar"
     gear     part numbers whose round menu offers the gear button (Gírval, src/parts/gear.js) and that may change
              their gear – a gear change reaches every wheel of the part's kind, so name them all
     wires    'from:to' – the wires that may be laid; only their ports
              wake in Víra (src/ui/wires.js)
     unplug   wires may be pulled out (in Víra and in the hall)
     blocks   the lab's blocks (src/logic/program.js PALETTE keys) its
              box shows; while it shows any, his row may be changed
              (blocks laid, moved, binned, their numbers chosen) – with
              none the row rests (src/ui/lab.js)
     buttons  the names of the buttons that are awake (BUTTONS): the
              workshop's row, Prófa, the hall's drive buttons, the
              lab's buttons, the wish star, the gift badge, Hannes's own
              tips
   A list names what is allowed; null allows anything. With no lesson
   the description is ALL (everything, as in free play – the game is
   exactly as it was). A step's description names only what it needs:
   everything it leaves out is asleep (NONE). Asleep things are not
   offered at all (hidden, or put out like a dark ring), never refused
   with a "no".
   The workbench (src/workshop/bench.js) asks fits() before every
   change of the robot, so nothing outside the step can happen even
   by a route a screen forgot.
   `allow` is the one gate of the running game; createAllow makes
   another (the tests). Pure: no page, no clock.
   --------------------------------------------------------------- */
import { mirrorSpot } from '../workshop/edit.js';

/**
 * The buttons a step can wake, by name. In the workshop: build, wires, paint, garage, course (Námskort), undo, weight,
 * test (Prófa), lab (Forrita: a lab lesson goes there by itself, so it sleeps in every lesson); in the hall: drive (the
 * arrow cross), pace (the Hægt/Hratt switch), arm (arm up / down and the servo picker), claw, dance, boost, horn, throw (the Kastari's), pen (the pen arm's: down or up), tilt (the tilt table's button), drop
 * (the drop tower's button), programs (his programs: the program button and its ▶ / ■), reset, tidy, arrange (Brautasmiðja: no lesson wakes it), garden, planets, plugs, back
 * (to the workshop – from the hall or the lab), mark1 / mark2 / mark3 (the three rolling marks on the hill, low to high: a tap sets
 * the robot on one) and letgo (the button that lets it go), supports (the seesaw's "Stoðir burt!") and seats (a tap on the seesaw's seats puts a crate on, a tap on a crate takes it off); in
 * the lab: run (▶ and ■), step (one block at a time – once chapter 2 is won), home (the robot back on the start square),
 * clear (Hreinsa and its ↶), flag (the guess flag), shelf (Forritin mín), theatre (the button to the stage); anywhere: wish (the star), gift (the crate's badge), hannes (his own tips and lines, besides the
 * lesson's), egg (the letter hunt: its hidden letters and its holder – no lesson wakes it, so they sleep in every lesson).
 */
export const BUTTONS = ['build', 'wires', 'paint', 'garage', 'course', 'undo', 'weight', 'test',
  'drive', 'pace', 'arm', 'claw', 'dance', 'programs', 'boost', 'horn', 'throw', 'pen', 'tilt', 'drop', 'reset', 'tidy', 'arrange', 'garden', 'planets', 'plugs', 'back', 'wish', 'gift', 'hannes', 'lab',
  'run', 'step', 'home', 'clear', 'flag', 'shelf', 'egg', 'mark1', 'mark2', 'mark3', 'letgo', 'supports', 'seats', 'theatre'];

/**
 * @typedef {{ parts: string[] | null, sockets: string[] | null, glow: Record<string, string[]>, remove: number[] | null, mirror: number[] | null,
 *   turn: number[] | null, info: number[] | null, gear: number[] | null, swap: number[] | null, wires: string[] | null, unplug: boolean, blocks: string[] | null,
 *   buttons: string[] | null }} Allowed
 */

/** Free play: everything is allowed. @type {Allowed} */
export const ALL = Object.freeze({ parts: null, sockets: null, glow: {}, remove: null, mirror: null, turn: null, info: null, gear: null, swap: null, wires: null, unplug: true, blocks: null, buttons: null });

/** Nothing is allowed (what a lesson step starts from). @type {Allowed} */
export const NONE = Object.freeze({ parts: [], sockets: [], glow: {}, remove: [], mirror: [], turn: [], info: [], gear: [], swap: [], wires: [], unplug: false, blocks: [], buttons: [] });

/** A step's description – only what it names, the rest asleep. @param {Partial<Allowed>} step @returns {Allowed} */
export const only = step => ({ ...NONE, ...step });

/** True when `list` allows `key` (null allows anything). */
const has = (list, key) => list === null || list.includes(key);

/** The socket key of a saved part that sits on another ('n:socket'), or '' for the base. */
const seat = p => (Array.isArray(p.on) ? `${p.on[0]}:${p.on[1]}` : '');

/** A saved part as plain text without its turn, paint and gear (to tell what else changed). */
const bare = ({ turn: _t, paint: _p, gear: _g, ...rest }) => JSON.stringify(rest);

/**
 * True when the change of a robot from `before` to `after` (saved data) is allowed by `a`: every part put on is
 * allowed on its socket (or is the mirror twin of a part `a` lets him mirror), every part taken off may be (or goes
 * with the part it sits on, which may: Taka af takes what is on a part with it), a part
 * swapped for another (swapPart in edit.js) only where the old one may be swapped (or come off) and the new one is allowed, a turn
 * or new paint only where they are awake, every new wire is allowed, a wire pulled out only with unplug (one that goes
 * with a part taken off isn't pulled out) – and nothing else changes unless every part is allowed (free play).
 * @param {Allowed} a
 * @param {SavedRobot} before
 * @param {SavedRobot} after
 */
export function fits(a, before, after) {
  /** A robot's list (its parts or wires), without gaps – none when it has no list (a damaged save). */
  const list = v => (Array.isArray(v) ? v.filter(Boolean) : []);
  /** A robot's parts. */
  const parts = r => list(r.parts);
  /** A robot's wires. */
  const lines = r => list(r.wires);
  const was = new Map(parts(before).map(p => [p.n, p])), kept = new Set(parts(after).map(p => p.n));
  /** True when part p (not on the robot before) is the mirror twin of a part he may mirror. */
  const twin = p => (a.mirror ?? []).some(m => {
    const spot = mirrorSpot(before, m);
    return spot && `${spot[0]}:${spot[1]}` === seat(p) && was.get(m)?.part === p.part;
  });
  for (const p of parts(after)) {
    const old = was.get(p.n);
    if (!old) { if (!((has(a.parts, p.part) && has(a.sockets, seat(p))) || twin(p))) return false; continue; }
    if (old === p) continue;
    if (p.part !== old.part) {          // a swap: in its place, as it was turned, with new paint if it likes
      if (!(has(a.parts, p.part) && (has(a.swap, p.n) || has(a.remove, p.n))) || seat(p) !== seat(old) || p.turn !== old.turn) return false;
      continue;
    }
    if (a.parts !== null && bare(p) !== bare(old)) return false;
    if (p.turn !== old.turn && !has(a.turn, p.n)) return false;
    if (p.gear !== old.gear && !has(a.gear, p.n)) return false;
    if (JSON.stringify(p.paint) !== JSON.stringify(old.paint) && !has(a.buttons, 'paint')) return false;
  }
  /** True when part n may come off: it may itself, or it sits (through others) on a part that may and comes off too. */
  const off = n => has(a.remove, n) || (Array.isArray(was.get(n)?.on) && !kept.has(was.get(n).on[0]) && off(was.get(n).on[0]));
  for (const n of was.keys()) if (!kept.has(n) && !off(n)) return false;
  /** A wire as 'from:to'. */
  const key = w => `${w.from}:${w.to}`;
  const wired = new Set(lines(before).map(key)), wiring = new Set(lines(after).map(key));
  if ([...wiring].some(w => !wired.has(w) && !has(a.wires, w))) return false;
  return a.unplug || lines(before).every(w => wiring.has(key(w)) || !kept.has(w.from) || !kept.has(w.to));
}

/**
 * A gate: what is allowed now (ALL until a lesson sets a step), the questions the screens ask, and who wants to hear
 * when it changes.
 */
export function createAllow() {
  /** @type {Allowed} */
  let now = ALL;
  /** @type {Set<() => void>} */
  const heard = new Set();
  const spent = new Set();       // buttons used up for this try (spend): asleep until the next step or "start again" sets the gate anew
  return /** @satisfies {Sealed} */ ({
    /** The description in force. */
    get now() { return now; },
    /** True while a lesson holds the gate (anything is not allowed). */
    get held() { return now !== ALL; },
    /** A lesson step's description (only what it names), or null for free play again; the listeners hear it. @param {Partial<Allowed> | null} step */
    set(step) {
      now = step ? only(step) : ALL;
      spent.clear();
      for (const fn of heard) fn();
    },
    /** True when the tray may show part `id`. @param {string} id */
    part: id => has(now.parts, id),
    /**
     * True when a lesson step names part `id` itself: the lesson lends it, so the tray shows it even while it is still kept
     * back from him (a chapter he hasn't begun – its Lokaverk may be the first lesson he plays). @param {string} id
     */
    lends: id => now.parts !== null && now.parts.includes(id),
    /** True when the free socket `socket` of part n may take a part. @param {number} n @param {string} socket */
    socket: (n, socket) => has(now.sockets, `${n}:${socket}`),
    /** True when the free socket `socket` of part n is a best place for part `id` (its ring glows green). @param {string} id @param {number} n @param {string} socket */
    best: (id, n, socket) => !!now.glow[id]?.includes(`${n}:${socket}`),
    /** True when the round menu on part n may offer `what` ('turn' | 'mirror' | 'remove' | 'info' | 'gear'). @param {'turn' | 'mirror' | 'remove' | 'info' | 'gear'} what @param {number} n */
    act: (what, n) => has(now[what], n),
    /** True when a part of its kind may be dropped on part n, taking its place (swap – or it may come off). @param {number} n */
    swap: n => has(now.swap, n) || has(now.remove, n),
    /** True when a tap on part n may open its round menu (it offers something). @param {number} n */
    tap: n => ['turn', 'mirror', 'remove', 'info', 'gear'].some(what => has(now[what], n)),
    /** True when a wire from part `from` to part `to` may be laid. @param {number} from @param {number} to */
    wire: (from, to) => has(now.wires, `${from}:${to}`),
    /** True when the port of part n ('out' gives power, 'in' takes it) is awake: an end of a wire he may lay, or any with unplug. @param {number} n @param {'in' | 'out'} kind */
    port: (n, kind) => now.unplug || now.wires === null || now.wires.some(w => w.split(':')[kind === 'out' ? 0 : 1] === String(n)),
    /** True when wires may be pulled out. */
    get unplug() { return now.unplug; },
    /** True when the lab's box may show block `key` (a PALETTE key, src/logic/program.js). @param {string} key */
    block: key => has(now.blocks, key),
    /** True when his row in the lab may be changed: the box shows a block (or all of them). */
    get edits() { return now.blocks === null || now.blocks.length > 0; },
    /** True when the button called `name` (BUTTONS) is awake. @param {string} name */
    button: name => (has(now.buttons, name) && !spent.has(name)) || (name === 'reset' && spent.size > 0),
    /**
     * A try is one go (a program's ▶: it drives from where the robot stands, so a second ▶ from half way is no try): while a
     * lesson holds the gate, button `name` sleeps until the next step or "start again" – and "start again" is awake meanwhile,
     * the one way on. Free play is not touched. @param {string} name
     */
    spend(name) {
      if (now === ALL || spent.has(name)) return;
      spent.add(name);
      for (const fn of heard) fn();
    },
    /** True when this change of the robot is allowed now (fits). @param {SavedRobot} before @param {SavedRobot} after */
    edit: (before, after) => fits(now, before, after),
    /** Call fn() every time the description changes; returns the way to stop hearing it. @param {() => void} fn */
    onChange(fn) { heard.add(fn); return () => heard.delete(fn); },
  });
}

/** The running game's gate (src/learn/session.js sets it; the screens and the workbench ask it). */
export const allow = createAllow();
