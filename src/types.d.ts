/* ---------------------------------------------------------------
   The shapes the game's data has, for the type check (npm run check).
   Nothing here runs and nothing here is built into the game: the code
   stays plain JavaScript, and its comments name these shapes, like
     @param {SavedRobot} robot
   so the checker can tell when a call passes the wrong thing, or calls
   a function that no longer exists. Files that start with the line
   // @ts-check are checked (see tsconfig.json).
   Everything here is shared by the whole game (no import needed).
   --------------------------------------------------------------- */

// The mark on the object a maker function (createBench, createModes …) returns:
//     return /** @satisfies {Sealed} */ ({ … });
// It tells the checker that the members written there are all there is, so asking for one that isn't (a method that
// was removed) is an error. Without it the checker treats an object made in JavaScript as open, where any name may be
// added later, and lets every name through.
type Sealed = ThisType<any>;

/** Three numbers [x, y, z]: a position or a direction, in the part's own units. */
type Vec3 = [number, number, number];

/* ---- the error log (src/errors.js: a plain script in the page, loaded before the game) ---- */

/** One line of the error log, as the grown-up menu shows it. */
type ErrorEntry = { code: string; detail: string; msg: string; where: string; n: number; first: string; last: string; build: string;
  /** Seconds into the page's life when it first happened, and the last steps he took before it ("41 tray", "58 canvas ×3"), oldest first – missing in an entry from before the trail. */
  t?: number; trail?: string[] };

/** The quiet error log (src/errors.js). Problems are written down with a code (RA-…), never shown to him. */
declare var RA: {
  build: string;
  version: string;
  home: string;
  codes: Record<string, [string, string]>;
  report(code: string, detail?: string | number, err?: unknown): void;
  guard<T, F = T>(code: string, detail: string, fn: () => T, fallback?: F): T | F;
  list(): ErrorEntry[];
  asText(): string;
  /** A step he took (a screen, a lesson step; taps are caught by the log itself): the trail an error comes with. */
  step(text: string): void;
  /** The last steps so far, oldest first ("41 tray"). */
  trail(): string[];
  clear(): void;
  started(): void;
  /** The game is about to start the page again itself: downloads cut off now are not problems. */
  leave(): void;
};

/** How problems are passed on to be logged: RA.report, or a fake one in the tests. */
type LogProblem = (code: string, detail?: string | number, err?: unknown) => void;

/* ---- a robot as saved (src/parts/robot.js has the full description) ---- */

/** Stripes on a part: a pattern key (STRIPES in src/parts/robot.js) and a gem colour key. */
type Stripe = { pattern: string; color: string };

/** A part's paint: colour keys (src/gfx/paint.js). A slot left out wears the part's own colour. */
type Paint = { main?: string; metal?: string; stripe?: Stripe | null; glow?: string };

/**
 * One part of a saved robot: its number n, which part it is, where it sits (on = [parent's n, socket id]), and – on a part
 * with a wheel motor – its gear ('fast' or 'strong', src/parts/gear.js; missing = the wheel as it always was).
 */
type SavedPart = { n: number; part: string; on?: [number, string]; turn?: number; paint?: Paint; gear?: string };

/** A power wire: from a power source's number to the number of a part that uses power. */
type Wire = { from: number; to: number };

/**
 * A robot as saved (in the save's `robots` list, the garage's bin and share codes). Only ids, never objects.
 * personality: the key he picked (src/parts/personality.js); missing → the one its id gives.
 */
type SavedRobot = { id?: string; v?: number; name?: string; personality?: string; parts: SavedPart[]; wires?: Wire[]; lastN?: number };

/* ---- a part definition (src/parts/registry.js; the standard is in PARTS.md) ---- */

/** A collider shape: box { size }, ball { r }, cylinder or capsule { r, h }, with an optional place and turn. */
type Collider = { type: string; size?: Vec3; r?: number; h?: number; pos?: Vec3; rot?: Vec3; friction?: number; pad?: boolean };

/** A place where another part snaps on. `link` = the moving piece it sits on (a servo's disk). */
type Socket = { id: string; pos: Vec3; normal: Vec3; size: string; link?: string };

/**
 * A moving piece of a part (a wheel, a servo's disk, a finger, a tentacle's segment) with its own physics body and
 * joint. `on` = the part's own moving piece it hangs from (a tentacle's next segment), else the part's fixed piece.
 */
type Link = {
  pos: Vec3; axis: Vec3; joint: string; mass: number; collider: Collider[];
  limits?: [number, number]; speed?: number; strength?: number; on?: string;
};

/** What a part is made of when it is drawn: materials from its paint (lookOf in src/parts/build.js). */
type Look = ReturnType<typeof import('./parts/build.js').lookOf>;

/** Where a part blows something out (a booster's air, a blower's bubbles): from pos, along dir (a unit vector). */
type Nozzle = { pos: Vec3; dir: Vec3 };

/** A mower's blade in the hall as the garden sees it (src/sim/garden.js bladeOf): its middle, its axis (pointing up) and its radius. */
type Blade = { x: number; y: number; z: number; nx: number; ny: number; nz: number; r: number };

/** A part as its file describes it to PARTS.add: links, level, draw and stripeZones may be left out. */
type PartSpec = {
  id: string; family: string; tab?: string; power: string; mass: number; size: Vec3;
  level?: number; draw?: number; paint: Paint; stripeZones?: unknown[];
  capacity?: number; energy?: number; refill?: number; light?: boolean; ports?: number;
  sockets: Socket[]; collider: Collider[]; links?: Record<string, Link>;
  port?: Vec3; portDir?: Vec3; twinPorts?: { pos: Vec3; dir: Vec3 }[]; sparkPoint?: Vec3; smokePoint?: Vec3;
  hitZone?: { pos: Vec3; r: number; link?: string };
  mows?: { link: string; r: number };
  /** a throwing arm (the Kastari): its fling link and where a ball sits in its cup with the arm at rest (part units) */
  throws?: { link: string; seat: number[] };
  fork?: { link: string; seat: Vec3; ahead: Vec3 };
  /** a pen arm (the Pennaarmur): its pen link and the tip of its nib (part units, at rest) */
  pen?: { link: string; tip: Vec3 };
  keepClear?: Collider[];
  jet?: Nozzle; blower?: Nozzle; sways?: boolean; honks?: boolean; face?: boolean;
  /** ports = how many brain ports the robot uses (a brain lights that many port lights; 0 for a part on its own). */
  build(look: Look, ports?: number): import('three/webgpu').Object3D;
};

/** A part of the catalogue (PARTS.get): as its file describes it, with the defaults filled in. */
type PartDef = Readonly<PartSpec & { links: Record<string, Link>; level: number; draw: number; stripeZones: unknown[] }>;

/* ---- the save (src/core/save.js) ---- */

/** The grown-up menu's settings. */
type Settings = { sound: boolean; volume: number; music: boolean; musicVolume: number; vibration: number; reducedMotion: boolean; mathLevel: number; font: string };

/** Everything the game remembers: one JSON object in localStorage. */
type GameState = {
  version: number;
  settings: Settings;
  robots: SavedRobot[];
  recycled: SavedRobot[];
  lastBackup: string;
  gifts: { opened: string[] };
  help: Help;
  learning: Learning;
  garden: { stars: number };
  wishes: WishDay;
  fights: { bouts: number; won: number; foe: string; belts: Record<string, string[]>; adapt: Adapt };
  lab: { programs: Record<string, Block[]>; shelf: ProgramCard[]; bin: ProgramCard[] };
  egg: EggHunt;
  theatre: { seen: boolean };
  reportHome: ReportHome;
  hall: { props: HallProp[] | null; course: number; courses: (HallProp[] | null)[] };
};

/** A prop of his own test hall (Brautasmiðja, src/sim/arrange.js): which one, the square its middle stands on ([i, j]), its quarter turns (0–3). */
type HallProp = { id: string; square: number[]; turn: number };

/** The daily report to the owner (src/core/report-home.js): the grown-up's switch, the day ('YYYY-MM-DD') and time (ISO) it last went ('' = never), and where it goes: the pasted line address#secret ('' = nowhere; src/core/report-address.js). */
type ReportHome = { on: boolean; sent: string; at: string; address: string };

/** A block of a program (src/logic/run.js): its id `b` and its fields (forward: squares; turn: dir, amount; say: line …). */
type Block = { b: string; [field: string]: any };

/** A program on his shelf (Forritin mín) or in its bin (src/logic/program.js): its blocks. */
type ProgramCard = { blocks: Block[] };

/* ---- the course (src/learn/) ---- */

/** His progress through the course (src/learn/progress.js): per lesson the times played to the end and the day first done; his band per math area. */
type Learning = {
  lessons: Record<string, { t: number; d: string }>; bands: Record<string, number>;
  pages: { l: string; d: string; g: string; r: string | number }[];
};

/**
 * The measuring tools in the test hall (src/scenes/measure.js): the tape (Málband), the stopwatch (Skeiðklukka) – how
 * it shows its time: 'ring' (a circle that fills) or 'seconds' (whole seconds) – and the tilt table with its tilt meter
 * (Hallaborð, src/sim/tilt.js), the drop tower (Fallturn, src/sim/drop.js), the scale (Vogin, src/sim/scale.js) and the
 * jump tape (it measures every jump off a ramp, src/sim/jump.js) and the rolling marks (three marks up the ramp hill's back
 * slope with the tape for how far a robot rolls, src/sim/roll.js) – false / null when not there; and, only in its
 * lesson (no kit button), the braking line with its tape (src/sim/brake.js) and the shade (Skugginn, src/sim/shade.js) and the ice laid over the braking straight's end (Grip).
 */
type Tools = { tape?: boolean; clock?: 'ring' | 'seconds' | null; table?: boolean; drop?: boolean; scale?: boolean; jump?: boolean; hill?: boolean; brake?: boolean; shade?: boolean; grip?: boolean };

/** A measuring tool's name (its kit button and its key in Tools). */
type ToolKey = 'tape' | 'clock' | 'table' | 'drop' | 'scale' | 'jump' | 'hill';

/**
 * What watches the test hall during a lesson (src/learn/session.js hall): its toys and tools, where the robot starts
 * ('' = the start pad, else a place of the hall's LAYOUT with its own start: 'lane'), the bins it has him fill (share: their
 * balls stay in them; [] = none: a sharing lesson), the seesaw it sets out (null: none: Vegasaltið), the paced finish line it asks for
 * (the seconds it may take, this visit's pick 0 … 1; null: none), the flag Hannes plants (its squares ahead of the
 * robot's front; 0: none), its look after every step, "start again", course(line): where the hall laid the finish line
 * (null: its own) and planted(at): where the hall planted the flag ({ x, z }). ghost: the runs stay as ghosts beside the next (ghostFirst: always the first
 * run); hand: what Hannes does with the hall for the open step once he has said its line (a step's fresh / runs), or null.
 */
type LessonWatch = {
  id: string; toys: LessonToy[]; tools: Tools; start: string; share: number[]; seesaw: LessonSeesaw | null; finish: { seconds: number[]; pick: number } | null; line: number; rival: string; flag: number; program: Block[] | null; letGo: { axis: 'fx' | 'fz', at: number } | null; ghost: boolean; ghostFirst: boolean; hand: { n: number; fresh: boolean; runs: { slow: boolean } | null } | null;
  see: (look: HallLook) => void; again: () => void; programOver: () => void; course: (line: any) => void; planted: (at: { x: number; z: number } | null) => void;
};

/**
 * The lesson seesaw a lesson sets out (src/sim/seesaw.js): the seats on each side, the crates Hannes puts on
 * ([[seat, count], …] per side) and the seats he may tap ('l3' / 'r2': side and seat).
 */
type LessonSeesaw = { seats: number; left: number[][]; right: number[][]; free: string[] };

/** Where a seesaw seat's tap areas go on the screen (src/ui/seesaw.js place): on – the seat is in view, its tile's middle and width, and how tall its crates look (on: it has some, standing over the tile). */
type SeatSpot = { on: boolean; x: number; y: number; w: number; crates: { on: boolean; h: number } };

/**
 * What watches the lab during a lesson (src/learn/session.js lab): the gold star's square ([column, row], or null), the
 * crates' squares, whether the number strip shows, the courier's squares (spots; drawn in colour: coloured), whether the
 * robot starts turned round (turned: facing down the screen, towards the camera), the row it
 * lays now, the square the open step asks for (asked), its look after every physics step, and who hears that a later
 * step opened (onStep: with the row it lays, the first time).
 */
type LabWatch = {
  goal: number[] | null; crates: number[][]; strip: boolean; delay: number; spots: number[][]; coloured: boolean; turned: boolean; row: Block[];
  readonly asked: number[] | null; see: (look: LabLook) => void; onStep: (fn: (row: Block[] | null) => void) => void;
};

/** What a lesson sees in the lab after a physics step (src/learn/look.js createLabLook). */
type LabLook = {
  tick: number; square: { c: number; r: number }; facing: number; number: number; onGoal: boolean; bumped: boolean;
  stack: number; lifted: boolean; running: boolean; ended: boolean; ran: Block[]; plan: { c: number; r: number };
};

/**
 * Where a lesson puts a toy (src/learn/stage.js): under the robot's tool (`height` over the floor, `ahead` further on),
 * `ahead` in front of its nose, or a spot in the hall.
 */
type LessonToy = { kind: string; at: 'tool' | 'front' | number[]; height?: number; ahead?: number; side?: number; up?: number };

/** A line Hannes says in a lesson step instead of its own (a hint, a spoilt try's): its key in the step lines, what he points at, its icon. */
type LessonLine = { say: string; point?: string; icon?: string };

/** One step of a lesson's guided path (src/learn/engine.js): see the top of src/learn/lessons/smidjan.js. */
type LessonStep = {
  say: string; place: 'build' | 'wires' | 'hall' | 'lab'; allow: Partial<import('./learn/allow.js').Allowed>; point?: string; icon?: string;
  done: { check: string } & Record<string, any>; guess?: boolean; after?: string | Record<string, string>; tally?: boolean; spoilt?: string | LessonLine; robot?: string; row?: Block[];
  pass?: number; back?: string; missed?: string | Record<string, string>; close?: string; loopless?: string; sweep?: boolean; hint?: LessonLine | LessonLine[];
  poor?: { part: string; best: string[]; line: LessonLine };
  slow?: { say: string; point?: string; icon?: string }; toys?: LessonToy[]; stage?: Partial<LessonRecord['stage']>; stays?: boolean; fresh?: boolean; runs?: { slow: boolean }; mark?: { slow: boolean };
};

/** One lesson as data (src/learn/lessons/, LEARNING.md §2): see the top of src/learn/lessons/smidjan.js. */
type LessonRecord = {
  id: string; chapter: string; tracks: string[]; kind: string; band: number; areas: string[]; minutes: number; idea: string; icon: string;
  stage: {
    robot: string; needs?: string; toys?: LessonToy[]; tools?: Tools; ghost?: boolean | 'first'; start?: string; finish?: number[]; line?: number; rival?: string; share?: number[]; seesaw?: LessonSeesaw;
    lab?: { goal?: number[]; crates?: number[][]; strip?: boolean; delay?: number; spots?: number[][]; coloured?: boolean; turned?: boolean };
  };
  predict?: { choose?: string[]; flag?: number[]; answer?: string; ranges?: Record<string, number[]>; squares?: Record<string, number[]>; pictures?: string; result: string };
  steps: LessonStep[]; words?: string; keep?: boolean; prize?: string;
  why: { anim: string };
  levels?: Record<number, Partial<LessonRecord>>;
  solve: any[][];
};

/** A lesson being played (src/learn/engine.js). */
type Lesson = ReturnType<typeof import('./learn/engine.js').createLesson>;

/** What the lesson engine tells the game when a lesson is done (src/learn/engine.js). */
type LessonResult = { visits: number; guess: string; result: string | number };

/** What a lesson sees in the test hall after a physics step (src/learn/look.js). */
type HallLook = {
  tick: number; up: number; x: number; z: number; fx: number; fz: number; arm: number; claw: number; ready: boolean; table: number; lean: number; slow: boolean;
  air: number; going: boolean; mark: number; rolling: number; planet: string; weight: number | null; drop: { heavy: number; light: number } | null;
  toys: { kind: string; x: number; y: number; z: number; up: number; held: boolean; base: number }[];
  servos: { n: number; powered: boolean; height: number }[];
  light: number;
  power: { users: PowerUser[]; sources: PowerSource[]; events: { kind: string; n: number }[] };
  throws: HallThrows;
  seesaw: SeesawLook | null;
  rival: { x: number; z: number } | null;
};

/** What a lesson sees of the lesson seesaw (src/sim/seesaw.js): where it is in its try, how far the right side is down (degrees), the tries so far, the steps it has lain tipped and held level, its crates. */
type SeesawLook = { phase: 'held' | 'free' | 'lifting'; down: number; tries: number; rest: number; level: number; crates: { left: number[]; right: number[] } };

/**
 * What the throwing arms and the throwing corner did on a physics step (src/scenes/testdrive.js, src/sim/throw.js): how
 * many balls were let go, where thrown balls touched down (the floor ring each came down in, −1: none) and the rings
 * and bins they lit, and how many balls lie in each bin now.
 */
type HallThrows = {
  released: number; landed: { ball: number; x: number; z: number; ring: number }[]; hits: { kind: 'ring' | 'bin'; i: number; ball: number }[]; bins: number[];
};

/** The rolling marks' layout (LAYOUT.roll in src/scenes/hall.js): see src/sim/roll.js. */
type RollLayout = {
  x: number; yaw: number; pitch: number; lift: number; foot: number; slow: number;
  marks: { z: number; y: number }[]; sand: { x: number[]; z: number[] };
};

/** A part that uses power, as the power model has it now (src/sim/power.js createPower users). */
type PowerUser = { n: number; level: number; draw: number; state: string; gain: number; work: number; heat: number; cool: number };

/** A power source, as the power model has it now (src/sim/power.js createPower sources). */
type PowerSource = { n: number; level: number; capacity: number; full: number; left: number; load: number; rest: number; tired: boolean; live: boolean; light: boolean };

/** A lesson's check (src/learn/checks.js): it hears changes and looks, and is done once it saw the job done. */
type Check = {
  readonly done: boolean; readonly result: number | string; edit(e: any): void; visit(): void; see(look: any): void; again?(): void;
  readonly spoilt?: boolean; readonly short?: boolean; readonly near?: boolean; readonly loopless?: boolean;
};

/**
 * Hannes's wish of the day (src/rewards/wishes.js): the day it is for ('2026-12-03', '' none yet), the wish's id ('' none
 * today), whether it is done and whether Hannes has told it that day; the wishes done lately (newest last) and how many
 * were done in all.
 */
type WishDay = { day: string; id: string; done: boolean; told: boolean; past: string[]; n: number };

/**
 * The letter hunt (src/rewards/egg.js): the ids of the letters he has found (in the order he found them), the play
 * sessions since his last find or Hannes's last hint, and the letter Hannes hinted at last ('' none yet).
 */
type EggHunt = { found: string[]; since: number; hinted: string };
/** What the opponents have seen him win with (src/arena/answers.js): per opponent his last winning trick; his lost bouts in a row against an opponent that answered, with this robot (sig = its parts). */
type Adapt = { seen: Record<string, string>; row: { foe: string; sig: string; lost: number } };

/** What the test hall can see for sure that he did (src/sim/feats.js). */
type Feats = ReturnType<typeof import('./sim/feats.js').createFeats>;

/**
 * One day of the play diary (src/core/diary.js): the date ('2026-12-02') and its notes – per 'kind:detail', how many
 * times (or the sum) and the time of day it last happened ('14:05').
 */
type DiaryDay = { day: string; notes: Record<string, [number, string]> };

/** Why the robot on the pad was built again (src/workshop/bench.js): his edit, an undo, or put on the pad (the start, the garage). */
type Rebuilt = 'change' | 'undo' | 'show';

/** A robot's facts for the learning report (src/workshop/facts.js). */
type RobotFacts = ReturnType<typeof import('./workshop/facts.js').robotFacts>;

/**
 * One episode the learning watcher keeps open (src/core/learn.js): its idea (k), robot id (r), the day it opened (d),
 * the day of its entry in a day line (on) and where (i), the line that opened it (by), what showed the problem (b),
 * tries so far (t), the hint shown last (h: a key, or ''), asked for help (a), set aside for another robot (s).
 */
type Episode = { k: string; r: string; d: string; on: string; i: number; by: string; b: Record<string, any>; t: number; h: string; a: number; s: number };

/** What the learning watcher keeps between days: each idea's stage days [met, solved, known] ('' = not yet), the open episodes, every part id ever used. */
type LearnMind = { ideas: Record<string, string[]>; open: Episode[]; seen: string[] };

/**
 * One day of the learning report, in a line (src/core/diary.js, src/core/learn.js): the day, minutes per room, sessions,
 * the episodes [idea, outcome, how, tries, flags, since, by], part ids used for the first time, experiments,
 * build → test → change loops, robots made, the stuck moments [kind, count], Hannes's goals [shown, done].
 */
type DayLine = {
  d: string; min: Record<string, number>; s: number; ep: [string, string, string, number, string, string, string][];
  new: string[]; ex: string[]; loops: number; robots: number; hard: [string, number][]; goals: [number, number]; old?: number;
};

/** Days older than 13 weeks, merged into one line per week (src/core/diary.js): its Monday (w), days played (n), the sums, episodes per 'idea:outcome'. */
type WeekLine = Omit<DayLine, 'd' | 'ep' | 'old'> & { w: string; n: number; ep: Record<string, number> };

/** The whole diary (version 2, src/core/diary.js): detailed days, day lines, week lines, the learning watcher's mind, the day a v1 diary was copied. */
type DiaryBook = LearnMind & { v: number; detail: DiaryDay[]; days: DayLine[]; weeks: WeekLine[]; v1: string };

/** How much Hannes helps (src/core/help.js): the grown-up's level, whether he rests, how often he did each tip's thing himself. */
type Help = { level: string; rest: boolean; done: Record<string, number> };

/** What one session remembers about Hannes's unasked tips: the keys that came already, when the last came (seconds). */
type TipSession = { shown: Set<string>; last: number };

/** What the ?fps line and the grown-up menu show about drawing. */
type DrawInfo = {
  backend: string; tier: string; ceiling: string; fps: number; mb?: number; cpu?: number; calm?: number; calls?: number; triangles?: number;
  screen?: string; small?: boolean; startSeconds?: number | null;   // the screen (CSS px × ratio), a small iPad, how long the start took
  old?: boolean; floats?: boolean | null; lost?: number;              // Safari 16 or older; WebGL 2 can draw into half floats (null on WebGPU); graphics lost
};

/** The game as the screens share it (made in src/main.js): the state and how to save it. */
type Game = {
  state: GameState;
  persist(): void;
  replaceState(next: GameState): void;
  info(): DrawInfo;
  saveTimer?: ReturnType<typeof setTimeout>;
  physics?: Promise<typeof import('./sim/world.js') | null> | null;
};

/* ---- the workshop's shared pieces (each is whatever its maker returns) ---- */

/** A placed part of a robot: where it sits (matrix, in robot space) and the key of the rigid group it moves with. */
type PlacedPart = {
  n: number; def: PartDef; paint: Paint; matrix: import('three/webgpu').Matrix4; group: string; spacer: Spacer | null; gear?: string;
};

/** A part of a built robot: placed, with its power port in robot space and the way its cable leaves it (src/parts/robot.js portAt), or null. */
type BuiltPart = PlacedPart & { port: { pos: import('three/webgpu').Vector3; dir: import('three/webgpu').Vector3 } | null };

/** The spacer a part sits on where it would sink into its parent: its height and its socket's size (src/parts/seat.js). */
type Spacer = { height: number; size: string };

/** A robot as built: its cleaned data, its three.js group, its parts and bodies (src/parts/build.js). */
type Built = ReturnType<typeof import('./parts/build.js').buildRobot>;

/**
 * A joint that moves a part, as the motion arrow shows it (src/workshop/motion.js), in the robot group's space: the
 * body that turns, its kind, pivot and axis, how far it can turn each way (radians), the way out to the farthest point of
 * what turns, the arc's radius and how far along the axis it lies.
 */
type Joint = {
  key: string; kind: string; pivot: import('three/webgpu').Vector3; axis: import('three/webgpu').Vector3;
  lo: number; hi: number; out: import('three/webgpu').Vector3; radius: number; along: number;
};

/** The workbench: his robot on the pad and the one way to change it (src/workshop/bench.js). */
type Bench = ReturnType<typeof import('./workshop/bench.js').createBench>;

/** One workshop mode at a time (src/ui/modes.js). */
type Modes = ReturnType<typeof import('./ui/modes.js').createModes>;

/** The mechanics shop scene (src/scenes/shop.js). */
type Shop = Awaited<ReturnType<typeof import('./scenes/shop.js').createShop>>;

/** A quality tier: how sharp the picture and its effects are drawn (src/gfx/quality.js). */
type Tier = (typeof import('./gfx/quality.js').TIERS)[number];
/** A screen, for the quality tiers' memory budget (gfx/quality.js): CSS size, pixel ratio, memory in GB if known. */
type Device = { width: number, height: number, dpr: number, memory?: number, old?: boolean };

/** The orbit camera control of a place (src/gfx/camera.js). */
type Orbit = ReturnType<typeof import('./gfx/camera.js').createOrbit>;

/** How Hannes shows a message (say, tip): its icon, a screen point for the callout line, how long, what plays with it. */
type SayOptions = {
  icon?: string;
  target?: ((out: { x: number; y: number }) => { x: number; y: number } | void | null) | null;
  seconds?: number;
  act?: () => void;
  /** An explanation of what is chosen on the screen now: waking Hannes asks the screen afresh rather than repeating it. */
  fresh?: boolean;
  /** Said even while Hannes is calm (resting): the robot can't go anywhere until it is fixed (D-089). */
  loud?: boolean;
  /** Said with a laughing face (something funny happened, not something wrong: the robot leans far over, KID-REVIEW #12). */
  laugh?: boolean;
};

/** A message Hannes says: its level (info, tip, success, warning, overload), its words (a key of T.hannesSays) and how. */
type Said = SayOptions & { level: string; key: string };

/** Hannes, the helper (src/ui/hannes.js). */
type Hannes = ReturnType<typeof import('./ui/hannes.js').createHannes>;

/** How the picture pipeline is tuned for a place: light-shaft colour and density, bloom, reflections (src/gfx/pipeline.js). */
type PlaceLook = { rays: number; shafts: number; bloom: number; ssr: number };

/** A test drive in the hall: his robot in physics, driven by the buttons (src/scenes/testdrive.js). */
type TestDrive = Awaited<ReturnType<typeof import('./scenes/testdrive.js').createTestDrive>>;

/** A lab session: his robot on the lab's grid, run by his program of blocks (src/scenes/labrun.js). */
type LabRun = Awaited<ReturnType<typeof import('./scenes/labrun.js').createLabRun>>;

/** A fight in the ring: his robot against another in a bout he watches (src/scenes/fight.js). */
type Fight = Awaited<ReturnType<typeof import('./scenes/fight.js').createFight>>;

/** A visit to the theatre: two robots playing their programs on its stage (src/scenes/showrun.js). */
type ShowRun = Awaited<ReturnType<typeof import('./scenes/showrun.js').createShowRun>>;

/**
 * A place the game can be in (src/main.js): the shop, the test hall, the lab, the ring or the theatre, as its scene file
 * made it, with the picture's look and the camera control – and, in the hall, the lab, the ring and the theatre, the
 * physics, the session with his robot (a test drive, a lab session, a fight, a show) and how to start one; fresh = a new
 * session every visit.
 */
type Place = {
  scene: import('three/webgpu').Scene;
  sun: import('three/webgpu').DirectionalLight;
  view: Shop['view'];
  update(time: number, dt: number, reducedMotion: boolean, eye: import('three/webgpu').Vector3): void;
  stirs?(): boolean;
  setTier?(tier: Tier): void;
  later?(): import('three/webgpu').Object3D[];
  relight(renderer: any, onStep?: (k: number) => void): Promise<void>;
  look: PlaceLook;
  orbit: Orbit;
  physics?: typeof import('./sim/world.js');
  drive?: TestDrive | LabRun | Fight | ShowRun | null;
  start?(robotData: SavedRobot): Promise<TestDrive | LabRun | Fight | ShowRun>;
  fresh?: boolean;
};

/** The test hall as a place: its session is always a test drive. */
type HallPlace = Place & { drive?: TestDrive | null };

/** The lab as a place: its session is always a lab session. */
type LabPlace = Place & { drive?: LabRun | null };

/** The theatre as a place: a new show every visit (fresh). */
type TheatrePlace = Place & { drive?: ShowRun | null };

/* ---- the page, as this game uses it ---- */

// A lookup by a selector like '#paintOpen' or '.p-page button' finds an HTML element (with its style, dataset, hidden
// and sizes), not a bare Element: the game's pages are HTML. A lookup by a plain tag name ('line', 'b') still gets
// that tag's own kind of element, as the browser's own description says.
type NotATag<S> = S extends keyof HTMLElementTagNameMap | keyof SVGElementTagNameMap ? never : S;
interface ParentNode {
  querySelector<S extends string, E extends HTMLElement = HTMLElement>(selectors: NotATag<S>): E | null;
  querySelectorAll<S extends string, E extends HTMLElement = HTMLElement>(selectors: NotATag<S>): NodeListOf<E>;
}

// An attribute or a style property may be given a number or true/false: the browser writes it as text by itself
// (aria-pressed="true", --cols: 5).
interface Element {
  setAttribute(qualifiedName: string, value: string | number | boolean): void;
}
interface CSSStyleDeclaration {
  setProperty(property: string, value: string | number | null, priority?: string): void;
}
