// @ts-check
/* ---------------------------------------------------------------
   The learning watcher behind the parents' report (Námsferill, D-080).
   It doesn't count clicks: it watches for episodes – a problem he met
   on one robot, and what he did about it. An episode is closed as
   fixed only when the robot itself shows it: its facts after a change
   (src/workshop/facts.js – the weight view's verdict, the power asked
   per source, which parts have a wire, how hard an arm's load is to
   hold) no longer have the problem. Where it can, the next drive in
   the hall confirms it.

   The ideas (IDEAS below): balance, power share, a wire is the way,
   arm load, energy, too strong. Each has the lines of Hannes that open
   it (the problem met), the lines that are hints, the facts that show
   the problem (`base`), the test for a fix and how it was fixed, and
   what the next drive must show to confirm it.
   Every episode notes: after how many tries (changes and drives in
   between), whether a hint of Hannes's was on screen first (`h`),
   whether he asked for help, whether it was fixed on a later day than
   it opened, whether he went another way than the hint said (own).
   Undo never counts: a problem gone by undo is 'undone', and a fix
   undone again (before the next drive) is taken back.
   Each idea has stages that only move forward (LEARNING §5): met
   (kynntist), solved (leysti), known (notar sjálfur: solved without a
   hint, or used without a problem, on a later day than it was met).
   Beside the episodes, facts of the day: new part ids used for the
   first time ever, experiments, build → test → change loops, Hannes's
   goals shown and done, and getting it in the end after misses: a part
   onto a ring ('snap'), a toy into the claw ('grip', signal 14) – kept
   at it (Þrautseigja), never a claim of understanding.

   What it writes: `mind` ({ ideas, open, seen }, kept by the diary)
   and today's day line (line(): ep, new, ex, loops, goals). An entry
   in ep is [idea, outcome, how, tries, flags, since, by]: outcome
   'met' · 'fixed' · 'confirmed' · 'known' · 'undone'; flags letters
   h (hint shown) a (asked for help) l (a later day) o (his own way)
   s (set aside for another robot); since = the day it opened (when
   earlier); by = the line (or 'red') that opened it.
   The course's lessons (src/learn/): a finished lesson adds its idea
   (lesson()) – one of the ideas above (a wire, balance) or one of the
   course's own (IDEAS with no problem lines: parts, axis, lifter,
   design) – as met and solved, with an entry [idea, 'lesson', lesson
   id, visits to the hall, 'h' when Hannes gave a hint]. Its check saw
   him do it (src/learn/checks.js), so "solved" is true; "known" waits
   for a later day (a warm-up, or using it without a problem). Later
   lessons may add skills with a range after a dot ('plus.20') and a
   flag letter for how he worked (e.g. 'y' one change at a time) – no
   change to the stored format.
   Pure: events in, data out. No clock of its own – now() is passed in
   (the day and the minute), nothing is drawn or saved here, and the
   game never reads any of it back.
   --------------------------------------------------------------- */
import { POWER } from '../sim/power.js';

/**
 * The watcher's numbers: `keep` days an episode stays open; at most `open` episodes; `loop` minutes for build → test
 * → change and the drive's `loopDrive` seconds; a fix of balance makes the weight `lower` (× its height) or the shape
 * `wider` (× its area); an arm's load `lighter` (×); `misses` before getting it (a snap, a grip) counts as kept at it.
 */
export const LEARN = { keep: 7, open: 12, loop: 20, loopDrive: 10, small: 3, lower: 0.85, wider: 1.2, lighter: 0.75, misses: 3 };

/** The largest of a list of numbers (0 for none). @param {number[]} list */
const most = list => Math.max(0, ...list);
/** How far over its capacity the most loaded source would be at full use (1 = all it can give). */
const share = f => most(f.sources.map(s => s.need / s.cap));
/** How hard an arm's load is for its servo: the load over the servo's strength (a Kraftservó holds twice as much). */
const effort = a => a.load / a.strength;
/** The arm (servo) whose load is hardest for it, or undefined when no arm lifts. */
const heaviest = f => f.arms.filter(a => a.lifts).sort((a, b) => effort(b) - effort(a))[0];
/**
 * The servo an arm-load episode (base b) follows, now: the same servo (its number), or a stronger servo put in its place
 * (the same socket of the same part) that carries about the load it had – a Servó swapped for a Kraftservó, the arm put
 * back. Undefined when neither lifts anything.
 */
const servoOf = (f, b) => f.arms.find(a => a.lifts && (a.n === b.s || (a.at === b.at && a.strength > strengthOf(b) && a.load >= LEARN.lighter * b.l)));
/** The strength of the servo an arm-load episode began with (an episode kept from before servos had one: 1). */
const strengthOf = b => b.k ?? 1;
/** How many of a part id a robot has. */
const count = (f, id) => f.ids.filter(i => i === id).length;
/** The parts that have power (numbers). */
const poweredOf = f => f.users.filter(n => !f.unpowered.includes(n));

/**
 * The ideas. opens: the lines (keys of T.hannesSays, or 'red' = taken to the hall with the weight view red) that are
 * the problem met; hints: lines that tell what to do (suggests: what a hint's fix would be, for "his own way");
 * base(facts, by): what shows the problem in the facts (null: the facts don't show it – met only, nothing to fix);
 * fix(base, facts): how it was fixed ('' = not fixed); seen(drive, said): the next drive confirms it.
 */
export const IDEAS = {
  balance: {
    opens: ['tipped', 'lean', 'red'],
    hints: ['tipsRest', 'tipsArm', 'goalBalance', 'weightTip', 'leanFast', 'leanFar'],
    base: f => (f.verdict === 'green' ? null : { v: f.verdict, h: f.height, a: f.area, n: f.ids.length }),
    fix: (b, f) => (!(b.v === 'red' ? f.verdict !== 'red' : f.verdict === 'green') ? ''
      : f.height <= LEARN.lower * b.h ? 'lower' : f.area >= LEARN.wider * b.a ? 'wider' : f.ids.length < b.n ? 'fewer' : 'moved'),
    seen: (d, said) => d.seconds >= 20 && d.lift >= 1 && !said.has('tipped') && !said.has('lean'),
  },
  powerShare: {
    opens: ['powerFuse', 'powerSag'],
    hints: ['powerFuseWhy', 'powerSagWhy', 'powerSagSolar'],
    suggests: { powerFuseWhy: ['bigger', 'second'] },
    base: (f, by) => {
      const limit = by === 'powerFuse' ? POWER.trip : 1;
      return share(f) > limit ? { limit, s: f.sources.length, c: most(f.sources.map(s => s.cap)) } : null;
    },
    fix: (b, f) => (share(f) > b.limit ? '' : f.sources.length > b.s ? 'second' : most(f.sources.map(s => s.cap)) > b.c ? 'bigger' : 'fewer'),
    seen: (d, said) => d.seconds >= 15 && !said.has('powerFuse') && !said.has('powerSag'),
  },
  wire: {
    opens: ['noPowerWheels', 'noPowerArm', 'noPowerClaw', 'noPowerBoost', 'needWireWheels', 'needWireArm', 'needWireClaw', 'needWire'],
    hints: ['noPowerWheels', 'noPowerArm', 'noPowerClaw', 'noPowerBoost', 'needWireWheels', 'needWireArm', 'needWireClaw', 'needWire', 'goalWire', 'goalBattery'],
    base: f => (f.unpowered.length ? { u: f.unpowered } : null),
    fix: (b, f) => (b.u.some(n => f.users.includes(n)) && !b.u.some(n => f.unpowered.includes(n)) ? 'wired' : ''),
  },
  armLoad: {
    opens: ['tooHeavy'],
    hints: ['tooHeavyLong', 'tooHeavyFar', 'strongServoSoon', 'strongServoTry'],
    suggests: { tooHeavyLong: ['shorter'], strongServoTry: ['stronger'] },
    // the arm that strained is the one followed (servoOf): another arm put on, or this one taken off, fixes nothing; it is
    // fixed when its load is a lighter task for its servo – a lighter or nearer load, or a stronger servo
    base: f => {
      const a = heaviest(f);
      return a ? { s: a.n, at: a.at, l: a.load, k: a.strength, g: count(f, 'arm-long'), n: f.ids.length } : null;
    },
    fix: (b, f) => {
      const a = servoOf(f, b);
      if (!a || effort(a) > LEARN.lighter * (b.l / strengthOf(b))) return '';
      return a.strength > strengthOf(b) ? 'stronger' : count(f, 'arm-long') < b.g ? 'shorter' : f.ids.length < b.n ? 'lighter' : 'nearer';
    },
    seen: (d, said) => d.lift >= 1 && !said.has('tooHeavy'),
  },
  energy: {
    opens: ['powerEmpty'],
    hints: ['powerEmptyWhy'],
    base: f => ({ e: most(f.sources.map(s => s.energy)) }),
    fix: (b, f) => (most(f.sources.map(s => s.energy)) > b.e ? 'bigger' : ''),
  },
  powerLevel: {
    opens: ['powerHot'],
    hints: ['powerHotWhy'],
    suggests: { powerHotWhy: ['weaker'] },
    base: f => (f.hot.length ? { k: f.hot.length } : null),
    fix: (_, f) => (f.hot.length ? '' : 'weaker'),
  },
  // the course's own ideas (course: true): met and solved by finishing their lesson (lesson()); no problem opens them
  parts: { course: true, opens: [], hints: [], base: () => null, fix: () => '' },
  axis: { course: true, opens: [], hints: [], base: () => null, fix: () => '' },
  lifter: { course: true, opens: [], hints: [], base: () => null, fix: () => '' },
  design: { course: true, opens: [], hints: [], base: () => null, fix: () => '' },
  measure: { course: true, opens: [], hints: [], base: () => null, fix: () => '' },
  predict: { course: true, opens: [], hints: [], base: () => null, fix: () => '' },
  momentum: { course: true, opens: [], hints: [], base: () => null, fix: () => '' },
  fairTest: { course: true, opens: [], hints: [], base: () => null, fix: () => '' },
  tries: { course: true, opens: [], hints: [], base: () => null, fix: () => '' },
  chain: { course: true, opens: [], hints: [], base: () => null, fix: () => '' },
  program: { course: true, opens: [], hints: [], base: () => null, fix: () => '' },
  numberLine: { course: true, opens: [], hints: [], base: () => null, fix: () => '' },
  turns: { course: true, opens: [], hints: [], base: () => null, fix: () => '' },
  pattern: { course: true, opens: [], hints: [], base: () => null, fix: () => '' },
  gravity: { course: true, opens: [], hints: [], base: () => null, fix: () => '' },
  solar: { course: true, opens: [], hints: [], base: () => null, fix: () => '' },
  height: { course: true, opens: [], hints: [], base: () => null, fix: () => '' },
  loop: { course: true, opens: [], hints: [], base: () => null, fix: () => '' },
  times: { course: true, opens: [], hints: [], base: () => null, fix: () => '' },
  perimeter: { course: true, opens: [], hints: [], base: () => null, fix: () => '' },
  pivot: { course: true, opens: [], hints: [], base: () => null, fix: () => '' },
  flight: { course: true, opens: [], hints: [], base: () => null, fix: () => '' },
  throwPower: { course: true, opens: [], hints: [], base: () => null, fix: () => '' },
  divide: { course: true, opens: [], hints: [], base: () => null, fix: () => '' },
  lever: { course: true, opens: [], hints: [], base: () => null, fix: () => '' },
  circle: { course: true, opens: [], hints: [], base: () => null, fix: () => '' },
  wheelSize: { course: true, opens: [], hints: [], base: () => null, fix: () => '' },
  symmetry: { course: true, opens: [], hints: [], base: () => null, fix: () => '' },
  speed: { course: true, opens: [], hints: [], base: () => null, fix: () => '' },
  friction: { course: true, opens: [], hints: [], base: () => null, fix: () => '' },
  gears: { course: true, opens: [], hints: [], base: () => null, fix: () => '' },
};

/** The date as 'YYYY-MM-DD' (the device's own day). @param {Date} at */
export const dayOf = at => `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`;

/** A day ('YYYY-MM-DD') as a number of days, so two days can be subtracted. @param {string} day */
export const dayNumber = day => Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10)) / 86400000;

/** An empty mind: no idea met, nothing open, no part used yet. @returns {LearnMind} */
export const freshMind = () => ({ ideas: {}, open: [], seen: [] });

/** An empty day line for `day` (see DayLine in src/types.d.ts). @param {string} day @returns {DayLine} */
export const freshLine = day => ({ d: day, min: {}, s: 0, ep: [], new: [], ex: [], loops: 0, robots: 0, hard: [], goals: [0, 0] });

/**
 * How much a robot changed, from its facts before and after: parts put on or taken off (by id) plus wires made or
 * taken away – a part only turned or moved counts as 1; 0 = nothing that matters (only paint).
 * @param {RobotFacts} a
 * @param {RobotFacts} b
 */
function sizeOf(a, b) {
  if (a.shape === b.shape) return 0;
  const left = [...a.ids];
  let size = 0;
  for (const id of b.ids) { const i = left.indexOf(id); if (i >= 0) left.splice(i, 1); else size++; }
  return Math.max(1, size + left.length + Math.abs(a.wires - b.wires));
}

/**
 * Make a watcher. mind: what it keeps between days (the diary stores it; see freshMind); line(): today's day line,
 * where the day's episodes and facts go; now(): the clock (the day and the minute).
 * @param {{ mind: LearnMind, line: () => DayLine, now: () => Date }} options
 */
export function createLearner({ mind, line, now }) {
  /** @type {Map<string, RobotFacts>} */
  const facts = new Map();                 // robot id → its facts as last seen (this session)
  /** @type {Map<string, number[]>} */
  const powered = new Map();               // robot id → the parts that had power when it was last driven or shown
  let current = '';                        // the robot on the pad (and in the hall)
  let wireHint = false;                    // a wire line was on screen since the robot on the pad was last driven or shown
  let fixes = [];                          // fixes since the robot's last drive: { ep, i (its entry), day, staged } (undo may take them back; the next drive may confirm them)
  let goal = null;                         // the goal Hannes showed last, not done yet: { key, r }
  let loop = null;                         // the last change: { r, at (minute), drove (a drive since) }
  const misses = { snap: 0, grip: 0 };     // misses since it last worked: parts let go away from every ring, grabs at a toy that didn't catch it
  /** @type {Set<string> | null} */
  let said = null;                         // the problem lines said during the drive going on now (null: not in the hall)
  /** @type {Episode[]} */
  let before = [];                         // the episodes open when this drive began (it is a try for them)

  /** Today, as 'YYYY-MM-DD'. */
  const today = () => dayOf(now());
  /** The clock in whole minutes (for build → test → change). */
  const minute = () => Math.floor(now().getTime() / 60000);

  /** Add an entry to today's line; returns where it is. */
  function entry(idea, outcome, how = '', tries = 0, flags = '', since = '', by = '') {
    const ep = line().ep;
    ep.push([idea, outcome, how, tries, flags, since, by]);
    return ep.length - 1;
  }

  /** Idea k moved to stage i (0 met, 1 solved, 2 known) today, unless it is there already; returns true when it moved. */
  function stage(k, i) {
    const s = (mind.ideas[k] ??= ['', '', '']);
    if (s[i]) return false;
    s[i] = today();
    return true;
  }

  /** Open episodes of idea k on robot r. */
  const openOf = (k, r) => mind.open.filter(ep => ep.k === k && ep.r === r);

  /** Drop episodes open longer than LEARN.keep days (their 'met' entry stays on its day), and the oldest past LEARN.open. */
  function expire() {
    const t = dayNumber(today());
    mind.open = mind.open.filter(ep => t - dayNumber(ep.d) < LEARN.keep).slice(-LEARN.open);
  }

  /**
   * He met a problem (line `by`, an opener of idea k) on the current robot: the idea is met; an episode opens when the
   * robot's facts show the problem (one per idea and robot; met again on a later day, today's line gets it again).
   * Met where the facts don't show it (it tipped off a ramp), today's line notes it once.
   */
  function meet(k, by) {
    const f = facts.get(current);
    if (!f) return;
    expire();
    stage(k, 0);
    const d = today(), was = openOf(k, current)[0], base = IDEAS[k].base(f, by);
    if (was) {
      if (was.on !== d) { was.on = d; was.i = entry(k, 'met', '', 0, '', was.d, by); }
    } else if (base) mind.open.push({ k, r: current, d, on: d, i: entry(k, 'met', '', 0, '', '', by), by, b: base, t: 0, h: '', a: 0, s: 0 });
    else if (!line().ep.some(e => e[0] === k)) entry(k, 'met', '', 0, '', '', by);
  }

  /** Close episode ep as `outcome` with how it was fixed; writes its entry. Returns the fix record. */
  function close(ep, outcome, how) {
    mind.open.splice(mind.open.indexOf(ep), 1);
    const d = today(), later = ep.d !== d, hint = !!ep.h;
    const own = hint && !!IDEAS[ep.k].suggests?.[ep.h] && !IDEAS[ep.k].suggests[ep.h].includes(how);
    const flags = (hint ? 'h' : '') + (ep.a ? 'a' : '') + (later && outcome !== 'undone' ? 'l' : '') + (own ? 'o' : '') + (ep.s ? 's' : '');
    /** @type {DayLine['ep'][number]} */
    const value = [ep.k, outcome, how, ep.t, flags, later ? ep.d : '', ep.by];
    let i = ep.i;
    if (ep.on === d) line().ep[i] = value; else i = entry(...value);
    /** @type {number[]} */
    const staged = [];
    if (outcome !== 'undone') {
      if (stage(ep.k, 1)) staged.push(1);
      if (!hint && dayNumber(d) > dayNumber(mind.ideas[ep.k][0]) && stage(ep.k, 2)) staged.push(2);
    }
    return { ep, i, day: d, staged };
  }

  /**
   * The robot shown changed (not by undo): open episodes on it that its facts no longer show are fixed (a wire fixed
   * this way is not "used without a problem" at the next drive).
   */
  function check(r, f) {
    for (const ep of mind.open.filter(e => e.r === r)) {
      const how = IDEAS[ep.k].fix(ep.b, f);
      if (!how) { ep.t++; continue; }
      fixes.push(close(ep, 'fixed', how));
      if (ep.k === 'wire') powered.set(r, poweredOf(f));
    }
  }

  /** An undo on robot r: fixes since the last drive whose problem is back are taken back; problems gone by undo are 'undone'. */
  function undone(r, f) {
    for (const fix of fixes.filter(x => x.ep.r === r && !IDEAS[x.ep.k].fix(x.ep.b, f))) {
      fixes.splice(fixes.indexOf(fix), 1);
      if (fix.day === today()) line().ep[fix.i][1] = 'undone';
      for (const i of fix.staged) mind.ideas[fix.ep.k][i] = '';
      mind.open.push({ ...fix.ep, on: fix.day, i: fix.i, t: fix.ep.t + 1 });    // that try didn't stick
    }
    for (const ep of mind.open.filter(e => e.r === r && IDEAS[e.k].fix(e.b, f))) close(ep, 'undone', '');
  }

  /** Part ids he has never used before: noted as new today (counted = true) or only remembered (a robot just shown). */
  function newParts(f, counted) {
    for (const id of new Set(f.ids)) {
      if (mind.seen.includes(id)) continue;
      mind.seen.push(id);
      if (counted) line().new.push(id);
    }
  }

  /** An experiment, once a day: kind ('lift' an arm turned to lift, 'moon', 'mars', 'geysir', 'boost' …). */
  function tried(kind) {
    const ex = line().ex;
    if (!ex.includes(kind)) ex.push(kind);
  }

  return /** @satisfies {Sealed} */ ({
    /**
     * The robot on the pad was built: id, its facts (robotFacts), and why – 'change' (his edit), 'undo', or 'show' (put
     * on the pad: the start, the garage). A change is checked against the open episodes, counts towards a
     * build → test → change loop, notes new parts, experiments (an arm turned to lift) and a goal done.
     * @param {string} id
     * @param {RobotFacts} f
     * @param {Rebuilt} why
     */
    robot(id, f, why) {
      if (why === 'show') {
        if (current && id !== current) for (const ep of mind.open) if (ep.r === current) ep.s = 1;
        current = id;
        facts.set(id, f);
        powered.set(id, poweredOf(f));
        wireHint = false;
        newParts(f, false);
        return;
      }
      if (current !== id) {                // his first change gave the ready robot an id of its own: the same robot
        for (const ep of mind.open) if (ep.r === current) ep.r = id;
        if (facts.has(current)) facts.set(id, facts.get(current));
        if (powered.has(current)) powered.set(id, powered.get(current));
        if (loop?.r === current) loop.r = id;
        if (goal?.r === current) goal.r = id;
        current = id;
      }
      const was = facts.get(id);
      facts.set(id, f);
      if (why === 'undo') { undone(id, f); return; }
      if (f.gears && !id.startsWith('lesson-') && mind.ideas.gears?.[0] && dayNumber(today()) > dayNumber(mind.ideas.gears[0]) && stage('gears', 2)) entry('gears', 'known', 'geared');   // a gear on his own robot on a later day than the lesson: used by himself
      const size = was ? sizeOf(was, f) : 1;
      if (!size) return;
      check(id, f);
      const at = minute();
      if (loop?.r === id && loop.drove && at - loop.at <= LEARN.loop && size <= LEARN.small) line().loops++;
      loop = { r: id, at, drove: false };
      newParts(f, true);
      if (was && f.arms.some(a => a.lifts && was.arms.some(w => w.n === a.n && !w.lifts))) tried('lift');
      if (goal?.r === id && f.goal !== goal.key) { line().goals[1]++; goal = null; }
    },

    /** Hannes said the line with this key (a problem happened, whether he could show it or rested). @param {string} key */
    said(key) {
      said?.add(key);
      for (const [k, idea] of Object.entries(IDEAS)) if (idea.opens.includes(key)) meet(k, key);
    },

    /**
     * A line was on screen (he could read it): a hint marks the open episodes of its idea on this robot (a lesson's
     * line – 'lessons.…' – marks every one: a fix during a lesson is never "without a hint"); a goal is counted as shown
     * (once, until it is done or another goal is shown).
     * @param {string} key
     */
    shown(key) {
      if (key.startsWith('lessons.')) for (const ep of mind.open) if (ep.r === current) ep.h ||= key;   // a lesson's line guides whatever is open
      for (const [k, idea] of Object.entries(IDEAS)) {
        if (!idea.hints.includes(key)) continue;
        for (const ep of openOf(k, current)) ep.h = key;
        if (k === 'wire') wireHint = true;
      }
      if (/^goal[A-Z]/.test(key) && goal?.key !== key) { line().goals[0]++; goal = { key, r: current }; }
    },

    /** He asked Hannes for help (woke him, or "explain again"): the open episodes on this robot note it. */
    asked() { for (const ep of mind.open) if (ep.r === current) ep.a = 1; },

    /** He went into the test hall: problems said from now on belong to this drive; a robot the weight view calls red has met its balance. */
    hall() {
      said = new Set();
      before = [...mind.open];
      if (facts.get(current)?.verdict === 'red') meet('balance', 'red');
    },

    /**
     * He left the hall after driving robot `id`: seconds he drove or moved it, and seconds it lifted with power. It
     * confirms the fixes made since the last drive (when the drive shows them), counts a try for what was open before it,
     * may close a loop, a goal "go and drive", and shows a wire used without a problem: a part that has power now and
     * hadn't when it was last driven or shown, wired with no wire line on screen, on a later day than wires were met.
     * @param {string} id
     * @param {{ seconds: number, lift: number }} drive
     */
    drive(id, drive) {
      const problems = said ?? new Set();
      said = null;
      for (const fix of fixes.filter(x => x.ep.r === id)) {
        if (fix.day === today() && IDEAS[fix.ep.k].seen?.(drive, problems)) line().ep[fix.i][1] = 'confirmed';
      }
      fixes = fixes.filter(x => x.ep.r !== id);
      for (const ep of mind.open) if (ep.r === id && before.includes(ep)) ep.t++;
      if (loop?.r === id && drive.seconds >= LEARN.loopDrive) loop.drove = true;
      if (goal?.key === 'goalDrive' && goal.r === id) { line().goals[1]++; goal = null; }
      const f = facts.get(id);
      if (!f) return;
      const had = powered.get(id) ?? [], fresh = poweredOf(f).filter(n => !had.includes(n)), met = mind.ideas.wire?.[0];
      if (fresh.length && !wireHint && met && dayNumber(today()) > dayNumber(met)) {
        entry('wire', 'known', 'wired');
        stage('wire', 1);
        stage('wire', 2);
      }
      powered.set(id, poweredOf(f));
      wireHint = false;
    },

    /** A miss: 'snap' – a part let go away from every ring; 'grip' – the claw closed on a toy in reach and didn't catch it. @param {'snap' | 'grip'} [what] */
    missed(what = 'snap') { misses[what]++; },

    /**
     * It worked (what: 'snap' – part `id` snapped onto a ring; 'grip' – the claw caught toy `id`): after LEARN.misses
     * misses or more, that he kept at it is today's.
     * @param {'snap' | 'grip'} what
     * @param {string} [id]
     */
    got(what, id = '') {
      if (misses[what] >= LEARN.misses) entry(what, 'fixed', id, misses[what]);
      misses[what] = 0;
    },

    tried,

    /**
     * He finished lesson `id` (src/learn/lessons/), whose idea is `idea`: the idea is met and solved today (its check saw
     * him do it), and today's line gets [idea, 'lesson', id, visits]. A lesson is a guided path (Hannes leads every
     * step), so it never carries a hint flag: the report says he finished it, never that he found it out himself.
     * @param {string} idea
     * @param {string} id
     * @param {{ visits: number }} result
     */
    lesson(idea, id, { visits }) {
      stage(idea, 0);
      stage(idea, 1);
      entry(idea, 'lesson', id, visits);
    },
  });
}
