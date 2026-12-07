// @ts-check
/* ---------------------------------------------------------------
   Hannes's duet (D-175): the first show he ever sees in the robot
   theatre – two rows of the lab's own blocks (forward, turn, say,
   lights, beep, wait, arm), so it says "you can make this too". It is
   played by the block runner (src/logic/run.js) like any row of his,
   on the lab's 9 × 9 grid (src/scenes/theatre.js), the two robots
   starting on the marks left and right, facing the audience.

   The choreography, on paper (columns -4 … 4 from the middle, rows
   -4 … 4 from the middle, rows grow towards the audience; A starts
   on the left mark, B on the right one; a robot is about 2½ squares
   wide, so neighbours need 3 squares between their middles):
     1  hello       A (-3,-3) and B (3,-3), facing the audience: lights, a speech bubble each
     2  roll        both forward 2 → (∓3,-1), side by side
     3  face        A turns to the right, B to the left: face to face, 6 squares apart; a call and an answer in notes
     4  step aside  A back one row (-2), B forward three (+2): four rows apart, so they pass with room to spare
     5  cross       both forward 5: A → (2,-2) facing left, B → (-2,2) facing right – they have swapped sides
     6  line up     A turns round (two quarter turns); B turns back, steps one row back and turns to face A: now they
                    stand (2,-2) and (-2,1), facing, four squares apart – each robot's arm is on its left side, so the
                    two arms are on one line
     7  high five   both arms swing forward and meet in the middle (src/sim/show.js sees the touch: clink, stars, cheer),
                    then both arms go back up. Robots whose arms don't line up (another build) greet each other with
                    lights and notes in the same time instead and never touch
     8  party       lights change, a rising tune, a full spin each, the other way round
     9  back        side by side in row 1 (A forward 3, B waits), facing the audience, lights amber
   No square is shared at any moment (the crossing rows are four apart, a robot is under three squares wide) and every
   robot stays a square or more from the rim; tools/test/duet.test.mjs plays it with real robots to prove it. The show's
   bow follows.
   --------------------------------------------------------------- */

// short ways to write the blocks (see the list in src/logic/run.js)
const lights = color => ({ b: 'lights', color });               // eyes, core ring and antenna tip in a gem colour
const note = name => ({ b: 'beep', note: name });               // play a note
const say = line => ({ b: 'say', line });                       // a speech bubble with one of the ready lines (SAY in src/logic/program.js)
const forward = squares => ({ b: 'forward', squares });         // drive forward
const left = () => ({ b: 'turn', dir: 'left', amount: 'quarter' });    // a quarter turn to the left
const right = () => ({ b: 'turn', dir: 'right', amount: 'quarter' });  // a quarter turn to the right
const arm = to => ({ b: 'arm', to });                           // the arm: up or half way (straight forward)
const wait = seconds => ({ b: 'wait', beats: seconds * 2 });    // stand still (a beat is half a second)
const notes = (...names) => names.map(note);                    // a little tune (each note takes a quarter of a second)

/**
 * True when a robot is the ready robot (in any paint, with any battery): a short arm with a claw on a servo on the left ear of a
 * brain on the car with three wheels, and no other part. Two of them face to face, four squares apart and three rows out of line,
 * meet with their arms (duetRows).
 * @param {SavedRobot} robot
 */
export function hasReadyArm(robot) {
  /** The part of the robot with number n. */
  const part = n => robot.parts.find(p => p.n === n);
  /** True when part p is part `host` 's, on its socket, turned `turn` times. */
  const sits = (p, host, socket, turn) => part(p?.on?.[0])?.part === host && p.on[1] === socket && p.turn === turn;
  const servo = robot.parts.find(p => p.part === 'servo-disk');
  const arm = robot.parts.find(p => p.part === 'arm-short' && p.on[0] === servo?.n && sits(p, 'servo-disk', 'horn', 0));
  const claws = robot.parts.filter(p => p.on?.[0] === arm?.n);
  return !!arm && sits(servo, 'brain', 'left', 3) && sits(part(servo.on[0]), 'chassis-car3', 'top', 0)
    && claws.length === 1 && claws[0].part === 'claw' && claws[0].on[1] === 'end' && claws[0].turn === 1
    && robot.parts.length === 6;                        // (chassis, brain, battery, servo, arm, claw: anything more may be in the way)
}

/**
 * Hannes's duet as two programs for the block runner: [the robot on the left mark, the robot on the right mark].
 * highFive = both robots' arms meet (hasReadyArm for both): they swing their arms to meet; false = a greeting with
 * lights and notes, in the same time, without touching.
 * @param {boolean} highFive
 * @returns {Block[][]}
 */
export function duetRows(highFive) {
  const meet = highFive ? [arm('middle'), arm('up')] : [lights('aquamarine'), ...notes('C6', 'G5', 'C6')];
  return [
    [
      lights('citrine'), say('hi'),                                // 1 hello
      forward(2),                                                  // 2 roll
      left(), ...notes('E5', 'G5'),                                // 3 face (a call …)
      left(), forward(1), ...notes('C5', 'C5', 'C5'), right(),     // 4 step aside (the notes keep time with B's longer drive)
      forward(5),                                                  // 5 cross
      left(), ...notes('E5', 'E5'), left(),                        // 6 line up
      ...meet,                                                     // 7 high five
      lights('ruby'), ...notes('C5', 'E5', 'G5', 'C6'),            // 8 party: a rising tune, a spin
      left(), left(), left(), left(),
      left(), forward(3),                                          // 9 back in row 1
      lights('amber'),
    ],
    [
      lights('peridot'), say('yay'),                               // 1 hello
      forward(2),                                                  // 2 roll
      right(), ...notes('G5', 'E5'),                               // 3 face (… and the answer)
      left(), forward(3), right(),                                 // 4 step aside
      forward(5),                                                  // 5 cross
      right(), forward(1), right(),                                // 6 line up
      ...meet,                                                     // 7 high five
      lights('sapphire'), ...notes('G5', 'C6', 'E5', 'G5'),        // 8 party: a rising tune, a spin the other way
      right(), right(), right(), right(),
      right(), wait(2),                                            // 9 back in row 1 (A drives its three squares meanwhile)
      lights('amber'),
    ],
  ];
}
