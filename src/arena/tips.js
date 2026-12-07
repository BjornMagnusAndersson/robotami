// @ts-check
/* ---------------------------------------------------------------
   After a lost bout: one short tip from Hannes, chosen from what
   decided the bout (FIGHTS.md §3.9, D-115) – most of them something
   he can build, the way a thought-through build has a fair chance:
     flipped by a flipper that got under his front, and no Brynja
     there                       → a Brynja on the front (it rides up)
     flipped, and his robot tall and light
                                 → a Lóð low down (heavy and low is
                                   hard to tip)
     lay on its back and could not get up, with no arm
                                 → an arm (arms help you get up)
     his own flipper snapped on too little power and tipped nothing
                                 → a stronger battery (D-119)
     a wire popped out or a part came off and it stopped
                                 → the wires further in
     pushed or dragged out, lighter than the other robot
                                 → heavier is harder to push
     pushed out by a robot with more driven wheels, or its motors
     ran hot shoving              → more wheels push harder
   and otherwise the old "change the robot and try again".
   TIPS is data: the first rule that fits the bout's facts wins.
   In the corner break after a lost round there is no building – only
   the next round – so Hannes shouts to the robot from its corner, the
   way a boxer's corner does (CORNER, cornerTipFor): flipped by a
   flipper → watch out for it; tipped over → stay on its wheels;
   pushed out → push from the side; on points → back off and charge;
   otherwise → go on, you can do it. The build tips stay for the end
   of the fight.
   Words (and their icons' names) in src/text/is.js, T.hannes.tip….
   Pure: reads the bout's log, result and fight sheets only.
   --------------------------------------------------------------- */
import { tipAngle } from './read.js';

const SOON = 150;                // steps: lying down this soon after the other robot's snap counts as flipped by it
const STEADY = 30;               // degrees: a robot that leans this far backwards before it tips is steady already
const LIGHTER = 0.9;             // weighs less than this share of the other robot: it is the lighter one

/**
 * What decided a bout for robot `me` (0 or 1), from the bout's log (src/arena/bout.js), its result and the two fight
 * sheets (src/arena/read.js): { lost, how ('out', 'ko', 'points'), flipped (it lay on its side or back), byFlipper
 * (… soon after a snap of the other robot's flipper), snapSide (the side of it that snap came at: 'front', 'back',
 * 'side', or '' none), weak (its own flipper failed on too little power), broken (a wire popped out or a part came
 * off), hot (its motors ran hot), canLift (it has an arm that moves), armourFront (a Brynja on its front),
 * weights (its Lóð), steady (it leans STEADY° backwards before it tips), lighter, fewerWheels (fewer driven wheels than
 * the other robot) }.
 * @param {Record<string, any>[]} log
 * @param {{ winner: number, how: string }} result
 * @param {import('./read.js').Sheet[]} sheets
 * @param {number} me
 */
export function boutFacts(log, result, sheets, me) {
  const mine = log.filter(e => e.robot === me), theirs = log.filter(e => e.robot !== me);
  /** True when robot me's effect `fx` started in the bout. */
  const had = fx => mine.some(e => e.kind === 'fx' && e.fx === fx && e.on);
  const downs = mine.filter(e => e.kind === 'fx' && e.fx === 'flipped' && e.on).map(e => e.tick);
  const snaps = theirs.filter(e => e.kind === 'snap');
  const snap = snaps.filter(s => downs.some(t => t >= s.tick && t - s.tick <= SOON)).pop();
  const sheet = sheets[me];
  return {
    lost: result.winner !== me,
    how: result.how,
    flipped: downs.length > 0,
    byFlipper: !!snap,
    snapSide: snap?.side ?? '',
    weak: mine.some(e => e.kind === 'weak'),
    broken: had('unplug') || mine.some(e => e.kind === 'fx' && e.fx === 'loose' && !e.on),
    hot: had('hot'),
    canLift: sheet.arms.some(a => a.lifts),
    armourFront: [...sheet.armour.values()].includes('front'),
    weights: sheet.weights,
    steady: tipAngle(sheet, 0, -1) >= STEADY,
    lighter: sheet.mass < sheets[1 - me].mass * LIGHTER,
    fewerWheels: sheet.wheels < sheets[1 - me].wheels,
  };
}

/**
 * The tips, in the order they are tried: key (its words: T.hannes[key]), icon (src/ui/icons.js) and when(facts) –
 * true when it fits the bout (boutFacts).
 * @type {{ key: string, icon: string, when: (f: ReturnType<typeof boutFacts>) => boolean }[]}
 */
export const TIPS = [
  { key: 'tipWeak', icon: 'bolt', when: f => f.weak },
  { key: 'tipArmour', icon: 'armour', when: f => f.byFlipper && f.snapSide === 'front' && !f.armourFront },
  { key: 'tipLow', icon: 'weight', when: f => f.flipped && !f.steady && !f.weights },
  { key: 'tipArms', icon: 'arm', when: f => f.how === 'ko' && f.flipped && !f.canLift },
  { key: 'tipLow', icon: 'weight', when: f => f.byFlipper && !f.weights },
  { key: 'tipWires', icon: 'plug', when: f => f.broken },
  { key: 'tipHeavy', icon: 'weight', when: f => f.how === 'out' && f.lighter },
  { key: 'tipWheels', icon: 'wheel', when: f => f.hot || (f.how === 'out' && f.fewerWheels) },
  { key: 'fightWhy', icon: 'build', when: () => true },
];

/**
 * Hannes's tip after a bout robot `me` lost (null after a win): the first of TIPS that fits what decided it.
 * @param {Record<string, any>[]} log
 * @param {{ winner: number, how: string }} result
 * @param {import('./read.js').Sheet[]} sheets
 * @param {number} me
 */
export function tipFor(log, result, sheets, me) {
  const facts = boutFacts(log, result, sheets, me);
  return facts.lost ? TIPS.find(t => t.when(facts)) : null;
}

/**
 * Hannes's shouts from the corner in the break after a lost round (the robot fights the next one; nothing can be built
 * now), in the order they are tried: key (T.hannesSays), icon and when(facts) – as TIPS.
 * @type {{ key: string, icon: string, when: (f: ReturnType<typeof boutFacts>) => boolean }[]}
 */
export const CORNER = [
  { key: 'cornerFlipper', icon: 'warning', when: f => f.byFlipper },
  { key: 'cornerUp', icon: 'wheel', when: f => f.flipped },
  { key: 'cornerSide', icon: 'turnLeft', when: f => f.how === 'out' },
  { key: 'cornerCharge', icon: 'jump', when: f => f.how === 'points' },
  { key: 'cornerGo', icon: 'star', when: () => true },
];

/**
 * Hannes's shout from the corner after a round robot `me` lost (null after a won round): the first of CORNER that fits.
 * @param {Record<string, any>[]} log
 * @param {{ winner: number, how: string }} result
 * @param {import('./read.js').Sheet[]} sheets
 * @param {number} me
 */
export function cornerTipFor(log, result, sheets, me) {
  const facts = boutFacts(log, result, sheets, me);
  return facts.lost ? CORNER.find(t => t.when(facts)) : null;
}
