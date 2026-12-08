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
   He also adds props from the tray (part 2): LAYOUT.arrange.spares are
   the props he can add – spare crates, pins, balls and cones (loose
   toys that wait out of the world, LAYOUT.spares), ramps and low
   walls (fixed shapes made when he adds one), and the throwing
   corner's kinds of target: bins (walls, like the corner's) and floor
   rings (a mark, no body) – a ball that lands in his bin or ring
   counts just as in the corner (hallFor gives the targets to
   src/sim/throw.js). A spare is in the hall
   only when his list has it; taking it out frees its place for the next.
   How much hall there is room for depends on the quality tier (see
   EXTRA): a moving toy weighs more than a fixed one. Up to three
   courses are kept (his hall on each, the one he is on saves itself:
   src/core/save.js); courseMap draws one from above.
   Pure: no drawing, no physics (unit-tested in Node).
   --------------------------------------------------------------- */

export const SQUARE = 2;          // a hall square is 2 units each way
export const SQUARES = 12;        // squares from the middle to the low walls (the hall is 25 × 25)
const WALL = SQUARES * SQUARE + 1;   // the low walls' inner faces (x and z = ±25)
const TOUCH = 0.01;               // props may touch, not overlap (units)
const UNDO = 40;                  // how many changes undo remembers
const WEIGHT = { moving: 2, fixed: 1 };   // what a prop weighs in the hall's load: each loose toy it is made of, or its fixed shapes as one
// how much more than the hall as built each quality tier has room for (in weights: a spare crate is 2, a ramp 1) – set
// from measuring (D-155): the physics step with every extra toy awake and a robot ploughing through them costs this PC
// about 0.035 ms a toy (all of them in a heap: the worst case), and the toys are instanced – one draw however many – so
// only the ramps and walls add draws (about two each, with the shadow). The floor (the 2015 iPad Pro, 30 fps, about five
// times slower than this PC) gets 12 more moving things: at worst 2–3 ms of its 33 ms frame; the better tiers the hall
// scales up to the most spare toys there are (56 moving things at ultra stay under 2 ms here)
export const EXTRA = { floor: 24, low: 40, medium: 64, high: 88, ultra: 112 };
const NUDGE = { drop: 1, turn: 3 };  // a prop dropped (turned) where it doesn't fit goes to the nearest square it fits on, this many squares away at most

/** Toy i of the hall: one of the hall's own (layout.toys), or after them one of the spares he may add (layout.spares). */
const toyOf = (layout, i) => (i < layout.toys.length ? layout.toys[i] : layout.spares[i - layout.toys.length]);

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
    const [w, d] = s.type === 'box' ? [s.size[0] / 2, s.size[2] / 2]
      : s.points ? [0, 2].map(k => Math.max(...s.points.map(pt => Math.abs(pt[k])))) : [s.r, s.r];
    const c = Math.abs(Math.cos(toy.yaw ?? 0)), n = Math.abs(Math.sin(toy.yaw ?? 0));
    hx = Math.max(hx, Math.abs(ax) + w * c + d * n);
    hz = Math.max(hz, Math.abs(az) + w * n + d * c);
  }
  return [hx, hz];
}

/**
 * The props' table, worked out once from the hall's layout: for each prop its id, kind, the toys and fixed shapes it
 * is made of (their places in layout.toys – after them layout.spares – and layout.statics, or for a spare fixed prop its
 * own `shapes`), whether it is a spare he may add (not in the hall as built), its middle at home (pivot [x, z]: the middle of the box
 * round all of it), half that box's size ([x, z]) and its home square.
 * @param {{ toys: any[], spares?: any[], statics: any[], arrange: { props: PropMade[], spares?: PropMade[] } }} layout
 */
export function propTable(layout) {
  const made = [...layout.arrange.props, ...(layout.arrange.spares ?? []).map(p => ({ ...p, spare: true }))];
  return made.map(({ id, kind, toys = [], statics = [], shapes = [], target = null, spare = false }) => {
    const lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
    /** Make the box reach round a floor box of middle (x, z) and half size (hx, hz). */
    const take = (x, z, hx, hz) => {
      lo[0] = Math.min(lo[0], x - hx); lo[1] = Math.min(lo[1], z - hz);
      hi[0] = Math.max(hi[0], x + hx); hi[1] = Math.max(hi[1], z + hz);
    };
    for (const i of toys) { const t = toyOf(layout, i); take(t.pos[0], t.pos[2], ...toyHalf(t)); }
    for (const s of [...statics.map(i => layout.statics[i]), ...shapes]) {
      // (a lump's points under the floor don't count: a ramp's shapes reach on under it past its feet)
      if (s.points) for (const [x, y, z] of s.points) { if (y >= 0) take(x, z, 0, 0); }
      else {
        // (a box turned about the up axis – a bin's walls – takes the floor its turned corners reach)
        const c = Math.abs(Math.cos(s.rot[1])), n = Math.abs(Math.sin(s.rot[1]));
        take(s.pos[0], s.pos[2], (s.size[0] * c + s.size[2] * n) / 2, (s.size[0] * n + s.size[2] * c) / 2);
      }
    }
    if (target && !shapes.length) take(0, 0, target.r, target.r);   // (a floor ring has no body: it takes the floor it lights)
    const pivot = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2], half = [(hi[0] - lo[0]) / 2, (hi[1] - lo[1]) / 2];
    return { id, kind, spare, toys, statics, shapes, target, pivot, half, home: /** @type {[number, number]} */ ([Math.round(pivot[0] / SQUARE), Math.round(pivot[1] / SQUARE)]) };
  });
}

/**
 * The hall as built, as a list of placed props: every prop on its home square, not turned (the spares he may add
 * are not in it).
 * @param {ReturnType<typeof propTable>} table
 * @returns {Prop[]}
 */
export const homeProps = table => table.filter(e => !e.spare).map(({ id, home }) => ({ id, square: [home[0], home[1]], turn: 0 }));

/** True when a placed prop stands exactly as the hall puts it (its home square, not turned; a spare has no home). */
const atHome = (entry, prop) => !entry.spare && prop.turn === 0 && prop.square[0] === entry.home[0] && prop.square[1] === entry.home[1];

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
 * list, so their pictures and a lesson's toy numbers stay right). The spares he added are there too: their toys come after
 * the hall's own (all of them, the ones he didn't add `gone`), their fixed shapes after the hall's; `throwing` is the
 * throwing corner with his bins and rings (throwingFor).
 * @param {{ toys: any[], spares?: any[], statics: any[], throwing: any, arrange: any }} layout
 * @param {Prop[] | null} props
 */
export function hallFor(layout, props) {
  if (!props) return { statics: layout.statics, toys: layout.toys, throwing: layout.throwing };
  const table = propTable(layout), added = table.filter(e => e.spare && props.some(p => p.id === e.id));
  const toys = [...layout.toys, ...(added.some(e => e.toys.length) ? layout.spares.map(t => ({ ...t, gone: true })) : [])];
  const statics = [...layout.statics], dropped = new Set();
  for (const entry of table) {
    const prop = props.find(p => p.id === entry.id);
    if (!prop) {
      if (!entry.spare) for (const i of entry.toys) toys[i] = { ...layout.toys[i], gone: true };
      for (const i of entry.statics) dropped.add(i);
    } else if (!atHome(entry, prop)) {
      const { centre, turn } = placeOf(entry, prop);
      for (const i of entry.toys) toys[i] = { ...movedToy(entry, toyOf(layout, i), centre, turn), gone: false };
      for (const i of entry.statics) statics[i] = movedStatic(entry, layout.statics[i], centre, turn);
      for (const shape of entry.shapes) statics.push(movedStatic(entry, shape, centre, turn));
    }
  }
  return { statics: statics.filter((_, i) => !dropped.has(i)), toys, throwing: throwingFor(layout, table, props) };
}

/**
 * The throwing corner's targets with the bins and floor rings he added (the same scoring as the corner's own: src/sim/
 * throw.js): the hall's own first, then a slot for every spare bin and ring in the table's order – one he hasn't added is
 * a target of no size (r 0: nothing lands in it), so a slot's number is the same in the world and in its picture.
 * @param {{ throwing: any }} layout
 * @param {ReturnType<typeof propTable>} table
 * @param {Prop[]} props
 */
function throwingFor(layout, table, props) {
  const lists = { bin: [...layout.throwing.bins], ring: [...layout.throwing.rings] };
  for (const entry of table.filter(e => e.spare && e.target)) {
    const prop = props.find(p => p.id === entry.id);
    lists[entry.kind].push(prop ? { at: placeOf(entry, prop).centre, ...entry.target } : { at: [0, 0], r: 0, h: 0 });
  }
  return { ...layout.throwing, bins: lists.bin, rings: lists.ring };
}

/**
 * Where a prop's toys are drawn with its middle at centre ([x, z], anywhere: under his finger while he drags it), turned
 * `turn` and lifted `lift` units: [{ i, pos, yaw }] (i: the toy's place in layout.toys).
 * @param {{ toys: any[], spares?: any[] }} layout
 * @param {ReturnType<typeof propTable>[number]} entry
 * @param {number[]} centre
 * @param {number} turn
 * @param {number} [lift]
 */
export function toysAt(layout, entry, centre, turn, lift = 0) {
  return entry.toys.map(i => {
    // (at home – placeOf gives the pivot itself – the hall's own numbers, untouched)
    const toy = centre === entry.pivot && turn === 0 && !lift ? toyOf(layout, i) : movedToy(entry, toyOf(layout, i), centre, turn, lift);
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

/** What a prop weighs in the hall's load: each loose toy it is made of counts WEIGHT.moving, a fixed prop WEIGHT.fixed. */
export const weightOf = entry => entry.toys.length * WEIGHT.moving + (entry.statics.length || entry.shapes.length || entry.target ? WEIGHT.fixed : 0);

/** The load of a hall: what its props weigh together (a prop this version doesn't know weighs nothing). */
export const loadOf = (table, props) => props.reduce((sum, p) => { const entry = table.find(e => e.id === p.id); return sum + (entry ? weightOf(entry) : 0); }, 0);

/**
 * Is there room in the hall at quality tier `tier` (a name: 'floor' … 'ultra'; one it doesn't know counts as the floor,
 * the safe side) for one more spare prop of kind `kind` ('' = the lightest one there is)? The hall as built always has
 * room for itself; a hall that is already over (the tier went down) has none, and keeps everything it has.
 * @param {ReturnType<typeof propTable>} table
 * @param {Prop[]} props
 * @param {string} tier
 * @param {string} [kind]
 */
export function hasRoom(table, props, tier, kind = '') {
  const spares = table.filter(e => e.spare && (!kind || e.kind === kind));
  const lightest = Math.min(...spares.map(weightOf));
  const limit = loadOf(table, homeProps(table)) + (EXTRA[tier] ?? EXTRA.floor);
  return loadOf(table, props) + lightest <= limit;
}

/** The first spare prop of kind `kind` that is not in his hall (its id), or '' when they are all out (he can't add more of that kind). */
export function freeSpare(table, props, kind) {
  return table.find(e => e.spare && e.kind === kind && !props.some(p => p.id === e.id))?.id ?? '';
}

/**
 * His three courses as kept in the save, checked: a list of three, each a list of props (see cleanProps) or null (the hall
 * as built). Anything else – a save from before the courses – is three times the hall as built.
 * @param {unknown} v
 * @returns {(Prop[] | null)[]}
 */
export function cleanCourses(v) {
  const list = Array.isArray(v) ? v : [];
  return [0, 1, 2].map(i => cleanProps(list[i]));
}

/**
 * A course seen from above for its picture: each prop as a box on the floor ({ kind, x: [from, to], z: [from, to] } in
 * hall units, as the prop stands now), his props – or the hall as built (props null).
 * @param {ReturnType<typeof propTable>} table
 * @param {Prop[] | null} props
 */
export function courseMap(table, props) {
  return (props ?? homeProps(table)).flatMap(prop => {
    const entry = table.find(e => e.id === prop.id);
    if (!entry) return [];
    const { centre, turn } = placeOf(entry, prop);
    return [{ kind: entry.kind, ...rectAt(entry, centre, turn) }];
  });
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
 * add(kind, square), remove(id), home(), undo() }: move, turn, add and remove return '' when done, else why not (see whyNot;
 * add also: 'full' – no more room at this quality tier, 'none' – no spare of that kind left).
 * @param {ReturnType<typeof propTable>} table
 * @param {{ x: number[], z: number[] }[]} blocked
 * @param {Prop[] | null} props
 * @param {() => string} [tier] the quality tier's name now (how much hall there is room for: hasRoom); none: room for any
 */
export function createArrangement(table, blocked, props, tier = () => 'ultra') {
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
    /** His hall with `prop` in its place (a spare just added: after the others). */
    const put = prop => (now.some(p => p.id === prop.id) ? now.map(p => (p.id === prop.id ? prop : p)) : [...now, prop]);
    if (!why) return keep(put(changed));
    const near = [];
    for (let di = -reach; di <= reach; di++) for (let dj = -reach; dj <= reach; dj++) if (di || dj) near.push([di, dj]);
    near.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
    for (const [di, dj] of near) {
      const tried = { ...changed, square: [changed.square[0] + di, changed.square[1] + dj] };
      if (!whyNot(table, blocked, others, tried)) return keep(put(tried));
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
    /**
     * Add a spare prop of kind `kind` (from the tray) with its middle on square [i, j] (or the nearest one it fits on).
     * @param {string} kind
     * @param {number[]} square
     */
    add(kind, square) {
      const id = freeSpare(table, now, kind);
      if (!id) return 'none';
      return hasRoom(table, now, tier(), kind) ? place({ id, square: [square[0], square[1]], turn: 0 }, NUDGE.drop) : 'full';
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
/** @typedef {{ id: string, kind: string, toys?: number[], statics?: number[], shapes?: any[], target?: { r: number, h?: number } | null, spare?: boolean }} PropMade */
