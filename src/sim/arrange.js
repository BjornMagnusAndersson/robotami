// @ts-check
/* ---------------------------------------------------------------
   Brautasmiðja (D-155): the test hall's props as data he can change.

   Some of the hall's things are his to move: the crate tower, the
   two lone crates, the bowling pins, the domino hook, the beach ball
   and the jump ramp (the props: LAYOUT.arrange in src/scenes/hall.js
   says which toys and fixed shapes each one is made of, and what the
   props must keep clear of – the start pad, the garden, the goal, the
   ramp hill, the measuring tools' places …). His hall is a list of
   placed props, { id, square: [i, j], turn }:
     square  the hall square the prop's middle stands on (square i, j
             has its middle at x = 2i, z = 2j; the hall is squares
             −12 to 12 each way)
     turn    how many quarter turns it is turned (0–3)
   A prop left out of the list is taken away (its toys are put away
   like a prize he hasn't won: out of the physics, not drawn).
   null instead of a list = the hall as built. A prop on its own home
   square, not turned, stands exactly where the hall puts it – the
   same numbers, so the default hall's physics is the hall's own
   (lessons' knife-edge tests depend on it); anywhere else its middle
   stands on the middle of its square.
   Lessons never use his list: they set out their own stage in the
   hall as built (src/scenes/testdrive.js).
   Pure: no drawing, no physics (unit-tested in Node).
   --------------------------------------------------------------- */

export const SQUARE = 2;          // a hall square is 2 units each way
export const SQUARES = 12;        // squares from the middle to the low walls (the hall is 25 × 25)
const WALL = SQUARES * SQUARE + 1;   // the low walls' inner faces (x and z = ±25)
const TOUCH = 0.01;               // props may touch, not overlap (units)
const UNDO = 40;                  // how many changes undo remembers
const NUDGE = { drop: 1, turn: 3 };  // a prop dropped (turned) where it doesn't fit goes to the nearest square it fits on, this many squares away at most

/** The 2D turn of a quarter turn count (0–3) as [cos, sin] – exact numbers, no rounding. */
const TURNS = [[1, 0], [0, 1], [-1, 0], [0, -1]];

/**
 * A point (x, z) from the prop's middle turned by `turn` quarter turns round the up axis, the way a yaw of turn × 90°
 * turns a thing in the game (three.js and the physics: x' = x cos + z sin, z' = −x sin + z cos).
 */
function spin(x, z, turn) {
  const [c, s] = TURNS[turn & 3];
  return [x * c + z * s, -x * s + z * c];
}

/**
 * The box a toy takes on the floor round its middle: half its size along x and z, turned by its yaw. A list of shapes
 * (a pin's post and belly): the biggest.
 * @returns {[number, number]}
 */
function toyHalf(toy) {
  const shapes = [toy.shape].flat();
  let hx = 0, hz = 0;
  for (const s of shapes) {
    const [ax, , az] = s.at ?? [0, 0, 0];
    const [w, d] = s.type === 'box' ? [s.size[0] / 2, s.size[2] / 2] : [s.r, s.r];
    const c = Math.abs(Math.cos(toy.yaw ?? 0)), n = Math.abs(Math.sin(toy.yaw ?? 0));
    hx = Math.max(hx, Math.abs(ax) + w * c + d * n);
    hz = Math.max(hz, Math.abs(az) + w * n + d * c);
  }
  return [hx, hz];
}

/**
 * The props' table, worked out once from the hall's layout: for each prop its id, kind, the toys and fixed shapes it
 * is made of (their places in layout.toys and layout.statics), its middle at home (pivot [x, z]: the middle of the box
 * round all of it), half that box's size ([x, z]) and its home square.
 * @param {{ toys: any[], statics: any[], arrange: { props: { id: string, kind: string, toys?: number[], statics?: number[] }[] } }} layout
 */
export function propTable(layout) {
  return layout.arrange.props.map(({ id, kind, toys = [], statics = [] }) => {
    const lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
    /** Make the box reach round a floor box of middle (x, z) and half size (hx, hz). */
    const take = (x, z, hx, hz) => {
      lo[0] = Math.min(lo[0], x - hx); lo[1] = Math.min(lo[1], z - hz);
      hi[0] = Math.max(hi[0], x + hx); hi[1] = Math.max(hi[1], z + hz);
    };
    for (const i of toys) { const t = layout.toys[i]; take(t.pos[0], t.pos[2], ...toyHalf(t)); }
    for (const i of statics) {
      const s = layout.statics[i];
      // (a lump's points under the floor don't count: a ramp's shapes reach on under it past its feet)
      if (s.points) for (const [x, y, z] of s.points) { if (y >= 0) take(x, z, 0, 0); }
      else take(s.pos[0], s.pos[2], s.size[0] / 2, s.size[2] / 2);
    }
    const pivot = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2], half = [(hi[0] - lo[0]) / 2, (hi[1] - lo[1]) / 2];
    return { id, kind, toys, statics, pivot, half, home: /** @type {[number, number]} */ ([Math.round(pivot[0] / SQUARE), Math.round(pivot[1] / SQUARE)]) };
  });
}

/**
 * The hall as built, as a list of placed props: every prop on its home square, not turned.
 * @param {ReturnType<typeof propTable>} table
 * @returns {Prop[]}
 */
export const homeProps = table => table.map(({ id, home }) => ({ id, square: [home[0], home[1]], turn: 0 }));

/** True when a placed prop stands exactly as the hall puts it (its home square, not turned). */
const atHome = (entry, prop) => prop.turn === 0 && prop.square[0] === entry.home[0] && prop.square[1] === entry.home[1];

/**
 * Where a placed prop's middle stands ([x, z]) and how it is turned: its home spot at home, else the middle of its square.
 * @param {ReturnType<typeof propTable>[number]} entry
 * @param {Prop} prop
 */
export function placeOf(entry, prop) {
  const centre = atHome(entry, prop) ? entry.pivot : [prop.square[0] * SQUARE, prop.square[1] * SQUARE];
  return { centre, turn: prop.turn };
}

/**
 * The floor a prop takes with its middle at centre ([x, z]), turned `turn` quarter turns: { x: [from, to], z: [from, to] }.
 * @param {ReturnType<typeof propTable>[number]} entry
 * @param {number[]} centre
 * @param {number} turn
 */
export function rectAt(entry, centre, turn) {
  const [hx, hz] = turn & 1 ? [entry.half[1], entry.half[0]] : entry.half;
  return { x: [centre[0] - hx, centre[0] + hx], z: [centre[1] - hz, centre[1] + hz] };
}

/** True when two floor boxes overlap (more than touching). */
const overlaps = (a, b) => a.x[0] < b.x[1] - TOUCH && b.x[0] < a.x[1] - TOUCH && a.z[0] < b.z[1] - TOUCH && b.z[0] < a.z[1] - TOUCH;

/**
 * Can `prop` stand where it says, among the other props of `props` (itself left out)? '' = yes; else why not: 'out' (it
 * would reach past the low walls), 'blocked' (onto something fixed: the start pad, the goal …), 'taken' (onto another prop).
 * @param {ReturnType<typeof propTable>} table
 * @param {{ x: number[], z: number[] }[]} blocked the floor the props keep clear of (LAYOUT.arrange.blocked)
 * @param {Prop[]} props
 * @param {Prop} prop
 * @returns {'' | 'out' | 'blocked' | 'taken'}
 */
export function whyNot(table, blocked, props, prop) {
  const entry = table.find(e => e.id === prop.id);
  if (!entry) return 'blocked';
  const { centre, turn } = placeOf(entry, prop), r = rectAt(entry, centre, turn);
  if (r.x[0] < -WALL - TOUCH || r.x[1] > WALL + TOUCH || r.z[0] < -WALL - TOUCH || r.z[1] > WALL + TOUCH) return 'out';
  if (blocked.some(b => overlaps(r, b))) return 'blocked';
  for (const other of props) {
    if (other.id === prop.id) continue;
    const e = table.find(t => t.id === other.id);
    if (e && overlaps(r, rectAt(e, placeOf(e, other).centre, other.turn))) return 'taken';
  }
  return '';
}

/**
 * A toy of the hall moved with its prop: its middle `centre` ([x, z]) instead of the prop's home spot, turned `turn`
 * quarter turns round it, lifted `lift` units.
 */
function movedToy(entry, toy, centre, turn, lift = 0) {
  const [dx, dz] = spin(toy.pos[0] - entry.pivot[0], toy.pos[2] - entry.pivot[1], turn);
  return { ...toy, pos: [centre[0] + dx, toy.pos[1] + lift, centre[1] + dz], yaw: (toy.yaw ?? 0) + turn * Math.PI / 2 };
}

/** A fixed shape of the hall moved with its prop (see movedToy): a lump's points, or a box's middle and its turn. */
function movedStatic(entry, shape, centre, turn) {
  /** One point [x, y, z] moved. */
  const move = ([x, y, z]) => {
    const [dx, dz] = spin(x - entry.pivot[0], z - entry.pivot[1], turn);
    return [centre[0] + dx, y, centre[1] + dz];
  };
  if (!shape.points) return { ...shape, pos: move(shape.pos), rot: [shape.rot[0], shape.rot[1] + turn * Math.PI / 2, shape.rot[2]] };
  const points = shape.points.map(move);
  const lo = [0, 1, 2].map(k => Math.min(...points.map(p => p[k]))), hi = [0, 1, 2].map(k => Math.max(...points.map(p => p[k])));
  return { ...shape, points, size: hi.map((h, k) => h - lo[k]), pos: hi.map((h, k) => (h + lo[k]) / 2) };
}

/**
 * The hall's fixed shapes and toys for his list of props (`props`; null = the hall as built): the props he moved stand
 * where he put them, the ones he took away are gone (their toys `gone`: put away, not drawn), every other thing is the
 * hall's own (the very same objects). Returns { statics, toys } in the hall's order (the toys keep their places in the
 * list, so their pictures and a lesson's toy numbers stay right).
 * @param {{ toys: any[], statics: any[], arrange: any }} layout
 * @param {Prop[] | null} props
 */
export function hallFor(layout, props) {
  if (!props) return { statics: layout.statics, toys: layout.toys };
  const toys = [...layout.toys], statics = [...layout.statics], dropped = new Set();
  for (const entry of propTable(layout)) {
    const prop = props.find(p => p.id === entry.id);
    if (!prop) {
      for (const i of entry.toys) toys[i] = { ...layout.toys[i], gone: true };
      for (const i of entry.statics) dropped.add(i);
    } else if (!atHome(entry, prop)) {
      const { centre, turn } = placeOf(entry, prop);
      for (const i of entry.toys) toys[i] = movedToy(entry, layout.toys[i], centre, turn);
      for (const i of entry.statics) statics[i] = movedStatic(entry, layout.statics[i], centre, turn);
    }
  }
  return { statics: statics.filter((_, i) => !dropped.has(i)), toys };
}

/**
 * Where a prop's toys are drawn with its middle at centre ([x, z], anywhere: under his finger while he drags it), turned
 * `turn` and lifted `lift` units: [{ i, pos, yaw }] (i: the toy's place in layout.toys).
 * @param {{ toys: any[] }} layout
 * @param {ReturnType<typeof propTable>[number]} entry
 * @param {number[]} centre
 * @param {number} turn
 * @param {number} [lift]
 */
export function toysAt(layout, entry, centre, turn, lift = 0) {
  return entry.toys.map(i => {
    // (at home – placeOf gives the pivot itself – the hall's own numbers, untouched)
    const toy = centre === entry.pivot && turn === 0 && !lift ? layout.toys[i] : movedToy(entry, layout.toys[i], centre, turn, lift);
    return { i, pos: toy.pos, yaw: toy.yaw };
  });
}

/**
 * The props a new world of the hall is made with: none while a lesson watches (lesson: the hall as built – a lesson sets
 * out its own stage, never in his hall), else his (props; null: the hall as built) – with the jump ramp at home while the
 * jump tape is out (jumpTape: its tape lies from the ramp's lip there).
 * @param {ReturnType<typeof propTable>} table
 * @param {Prop[] | null} props
 * @param {{ lesson: boolean, jumpTape: boolean }} now
 * @returns {Prop[] | null}
 */
export function worldProps(table, props, { lesson, jumpTape }) {
  if (lesson || !props || !jumpTape) return lesson ? null : props;
  return [...props.filter(p => p.id !== 'jump'), ...homeProps(table).filter(p => p.id === 'jump')];
}

/** True when two lists of props are the same hall (the same props, on the same squares, turned the same, in any order). */
export function sameHall(a, b) {
  if (!a || !b) return a === b;
  if (a.length !== b.length) return false;
  return a.every(p => b.some(q => q.id === p.id && q.square[0] === p.square[0] && q.square[1] === p.square[1] && q.turn === p.turn));
}

/**
 * His list as kept in the save, checked: a list of { id, square: [i, j], turn } with sensible values (whole squares
 * within the hall, a turn 0–3, each id once). Anything else – a save from before Brautasmiðja, a damaged value – is
 * null: the hall as built. A prop this version doesn't know is kept (a save from a newer version): the hall leaves it out.
 * @param {unknown} v
 * @returns {Prop[] | null}
 */
export function cleanProps(v) {
  if (!Array.isArray(v)) return null;
  const seen = new Set(), out = [];
  for (const p of v.slice(0, 200)) {
    if (!p || typeof p.id !== 'string' || !/^[a-z0-9-]{1,40}$/.test(p.id) || seen.has(p.id) || !Array.isArray(p.square)) continue;
    const [i, j] = p.square;
    if (!Number.isInteger(i) || !Number.isInteger(j) || Math.abs(i) > SQUARES || Math.abs(j) > SQUARES) continue;
    seen.add(p.id);
    out.push({ id: p.id, square: [i, j], turn: Number.isInteger(p.turn) ? p.turn & 3 : 0 });
  }
  return out;
}

/**
 * His hall's props while he changes them (the Brautasmiðja mode), with undo. Starts from `props` (null: the hall as
 * built). Every change is checked first: a prop moved or turned where it can't stand (off the hall, onto something
 * fixed, onto another prop) goes to the nearest square it fits on (NUDGE), and if none is near it changes nothing and
 * says why. Returns { props, isHome, canUndo, move(id, square), turn(id),
 * remove(id), home(), undo() }: move, turn and remove return '' when done, else why not (see whyNot).
 * @param {ReturnType<typeof propTable>} table
 * @param {{ x: number[], z: number[] }[]} blocked
 * @param {Prop[] | null} props
 */
export function createArrangement(table, blocked, props) {
  const home = homeProps(table);
  let now = (props ?? home).map(p => ({ ...p, square: [...p.square] }));
  /** @type {Prop[][]} */
  const past = [];

  /**
   * Make his hall `now` with `changed` (a prop: moved or turned) in place of its old self – on the nearest square it fits
   * on, at most `reach` squares from where he put it. Returns '' when done, else why it can't stand there (whyNot).
   */
  function place(changed, reach) {
    const others = now.filter(p => p.id !== changed.id), why = whyNot(table, blocked, others, changed);
    if (!why) return keep(now.map(p => (p.id === changed.id ? changed : p)));
    const near = [];
    for (let di = -reach; di <= reach; di++) for (let dj = -reach; dj <= reach; dj++) if (di || dj) near.push([di, dj]);
    near.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
    for (const [di, dj] of near) {
      const tried = { ...changed, square: [changed.square[0] + di, changed.square[1] + dj] };
      if (!whyNot(table, blocked, others, tried)) return keep(now.map(p => (p.id === changed.id ? tried : p)));
    }
    return why;
  }

  /** Make `next` his hall (undo remembers the one before). Returns ''. */
  function keep(next) {
    past.push(now);
    if (past.length > UNDO) past.shift();
    now = next;
    return '';
  }

  return /** @satisfies {Sealed} */ ({
    /** His props now (a fresh list after every change). */
    get props() { return now; },
    /** True when his hall is the hall as built (every prop at home, not turned, none taken away). */
    get isHome() { return sameHall(now, home); },
    /** True when there is a change to take back. */
    get canUndo() { return past.length > 0; },
    /**
     * Put prop `id` on square [i, j] (its middle there; turned as it was).
     * @param {string} id
     * @param {number[]} square
     */
    move(id, square) {
      const prop = now.find(p => p.id === id);
      if (!prop) return 'blocked';
      if (prop.square[0] === square[0] && prop.square[1] === square[1]) return '';
      return place({ ...prop, square: [square[0], square[1]] }, NUDGE.drop);
    },
    /** Turn prop `id` a quarter turn on its square (or the nearest one it fits on turned). @param {string} id */
    turn(id) {
      const prop = now.find(p => p.id === id);
      return prop ? place({ ...prop, turn: (prop.turn + 1) & 3 }, NUDGE.turn) : 'blocked';
    },
    /** Take prop `id` away. @param {string} id */
    remove(id) { return now.some(p => p.id === id) ? keep(now.filter(p => p.id !== id)) : 'blocked'; },
    /** "Raða aftur": every prop back home (undo takes it back too). */
    home() { return this.isHome ? '' : keep(home.map(p => ({ ...p, square: [...p.square] }))); },
    /** Take back the last change. Returns true when there was one. */
    undo() {
      const last = past.pop();
      if (!last) return false;
      now = last;
      return true;
    },
  });
}

/** @typedef {HallProp} Prop */
