// @ts-check
/* ---------------------------------------------------------------
   Hannes's duet (D-175): the first show he ever sees in the robot
   theatre – two rows of blocks from the lab's own box (forward, turn,
   say, wait, Aftur, arm), nothing he could not build himself (D-177). It is
   played by the block runner (src/logic/run.js) like any row of his,
   on the lab's 9 × 9 grid (src/scenes/theatre.js), the two robots
   starting on the marks left and right, facing the audience.

   The choreography, on paper (columns -4 … 4 from the middle, rows
   -4 … 4 from the middle, rows grow towards the audience; A starts
   on the left mark, B on the right one; a robot is about 2½ squares
   wide, so neighbours need 3 squares between their middles):
     1  hello       A (-3,-3) and B (3,-3), facing the audience, a speech bubble each
     2  roll        both forward 2 → (∓3,-1), side by side
     3  face        A turns to the right, B to the left: face to face, 6 squares apart
     4  step aside  A back one row (-2), B forward three (+2): four rows apart, so they pass with room to spare
     5  cross       both forward 5: A → (2,-2) facing left, B → (-2,2) facing right – they have swapped sides
     6  line up     A turns round (two quarter turns); B turns back, steps one row back and turns to face A: now they
                    stand (2,-2) and (-2,1), facing, four squares apart – each robot's arm is on its left side, so the
                    two arms are on one line
     7  high five   both arms swing forward and meet in the middle (src/sim/show.js sees the touch: clink, stars, cheer)
                    while each says a line, then both arms go back up. Robots whose arms don't line up (another build)
                    say "Halló!" to each other in the same time instead and never touch
     8  party       a full spin each (Aftur 4 × a quarter turn), the other way round
     9  back        side by side in row 1 (A forward 3, B waits), facing the audience
   No square is shared at any moment (the crossing rows are four apart, a robot is under three squares wide) and every
   robot stays a square or more from the rim; tools/test/duet.test.mjs plays it with real robots to prove it. The show's
   bow follows.
   --------------------------------------------------------------- */

// short ways to write the blocks of the lab's box (src/logic/program.js PALETTE)
const say = line => ({ b: 'say', line });                       // a speech bubble with one of the ready lines (SAY)
const forward = squares => ({ b: 'forward', squares });         // drive forward
const left = () => ({ b: 'turn', dir: 'left', amount: 'quarter' });    // a quarter turn to the left
const right = () => ({ b: 'turn', dir: 'right', amount: 'quarter' });  // a quarter turn to the right
const arm = to => ({ b: 'arm', to });                           // the arm: up or half way (straight forward)
const wait = seconds => ({ b: 'wait', beats: seconds * 2 });    // stand still (a beat is half a second)
const spin = turn => ({ b: 'repeat', times: 4, body: [turn()] });   // Aftur 4 × a quarter turn: a whole spin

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
 * Hannes's duet as two programs for the block runner: [the robot on the left mark, the robot on the right mark]. Only blocks
 * from the lab's box (D-177): what he sees on the stage he can build himself.
 * highFive = both robots' arms meet (hasReadyArm for both): they swing their arms to meet and cheer; false = they greet each
 * other with a speech bubble each and a moment of quiet, in the same time, without touching.
 * @param {boolean} highFive
 * @returns {Block[][]}
 */
export function duetRows(highFive) {
  const meet = highFive ? [arm('middle'), say('yay'), arm('up')] : [say('hi'), wait(1)];
  const meetB = highFive ? [arm('middle'), say('fun'), arm('up')] : meet;
  return [
    [
      say('hi'),                                                   // 1 hello
      forward(2),                                                  // 2 roll
      left(),                                                      // 3 face
      left(), forward(1), wait(1), right(),                        // 4 step aside (the wait keeps time with B's longer drive)
      forward(5),                                                  // 5 cross
      left(), wait(1), left(),                                     // 6 line up
      ...meet,                                                     // 7 high five
      spin(left),                                                  // 8 party: a spin
      left(), forward(3),                                          // 9 back in row 1
    ],
    [
      say('wow'),                                                  // 1 hello
      forward(2),                                                  // 2 roll
      right(),                                                     // 3 face
      left(), forward(3), right(),                                 // 4 step aside
      forward(5),                                                  // 5 cross
      right(), forward(1), right(),                                // 6 line up
      ...meetB,                                                    // 7 high five
      spin(right),                                                 // 8 party: a spin the other way
      right(), wait(2),                                            // 9 back in row 1 (A drives its three squares meanwhile)
    ],
  ];
}
