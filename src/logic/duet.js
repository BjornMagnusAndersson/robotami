// @ts-check
/* ---------------------------------------------------------------
   Hannes's duet (D-175): the first show he ever sees in the robot
   theatre – two rows of blocks from the lab's own box (forward, turn,
   say, wait, Aftur, arm), nothing he could not build himself (D-177). It is
   played by the block runner (src/logic/run.js) like any row of his,
   on the lab's 9 × 9 grid (src/scenes/theatre.js), the two robots
   starting on the marks left and right, facing the audience. Each row comes in three acts
   (src/sim/show.js): a robot starts the next act only when both have finished the one before,
   so the high five begins with both standing face to face, whatever their speeds.

   The choreography, on paper (columns -4 … 4 from the middle, rows
   -4 … 4 from the middle, rows grow towards the audience; A starts
   on the left mark, B on the right one; a robot is about 2½ squares
   wide, so neighbours need 3 squares between their middles):
     1  hello       A (-3,-3) and B (3,-3), facing the audience, a speech bubble each
     2  roll        both forward 2 → (∓3,-1), side by side
     3  face        A turns to the right, B to the left: face to face, 6 squares apart
     4  step aside  A back one row (-2), B forward three (+2): four rows apart, so they pass with room to spare
     5  cross       A forward to column a, B forward to column b = a - n: they have swapped sides (n = 4: a = 2, b = -2)
     6  line up     A turns round (two quarter turns); B turns back, steps back to row m rows in front of A's and turns
                    to face A: now they stand n columns apart, facing, each robot's arm on the side that meets the
                    other's (src/logic/highfive.js measures n and m from the two robots' hands; the ready robots:
                    n = 4, m = 3, the hands on one line). End of act 1
     7  high five   both arms swing half way forward and the hands meet (src/sim/show.js sees the touch: clink, stars, cheer)
                    while each says a line, then both arms go back up. Robots that can't meet their hands
                    say "Halló!" to each other in the same time instead and never touch. End of act 2
     8  party       a full spin each (Aftur 4 × a quarter turn), the other way round
     9  back        side by side in row 1 (A forward 3, B forward 3 - m), facing the audience
   No square is shared at any moment (the crossing rows are four apart, a robot is under three squares wide) and every
   robot stays a square or more from the rim; tools/test/duet.test.mjs plays it with real robots to prove it. The show's
   bow follows.
   --------------------------------------------------------------- */
import { MOST_SQUARES } from './program.js';

// short ways to write the blocks of the lab's box (src/logic/program.js PALETTE)
const say = line => ({ b: 'say', line });                       // a speech bubble with one of the ready lines (SAY)
const forward = squares => ({ b: 'forward', squares });         // drive forward
const left = () => ({ b: 'turn', dir: 'left', amount: 'quarter' });    // a quarter turn to the left
const right = () => ({ b: 'turn', dir: 'right', amount: 'quarter' });  // a quarter turn to the right
const arm = to => ({ b: 'arm', to });                           // the arm: up or half way (straight forward)
const wait = seconds => ({ b: 'wait', beats: seconds * 2 });    // stand still (a beat is half a second)
const spin = turn => ({ b: 'repeat', times: 4, body: [turn()] });   // Aftur 4 × a quarter turn: a whole spin

/** A drive of any number of squares, in the blocks the lab has (it drives 1 … MOST_SQUARES squares at a time): a long way is two blocks. */
const drive = squares => (squares > MOST_SQUARES ? [forward(MOST_SQUARES), forward(squares - MOST_SQUARES)] : [forward(squares)]);

/** How the ready robots stand for their high five (and every pair that greets instead): n columns apart, B m rows in front of A. */
export const READY = { n: 4, m: 3 };

/**
 * Hannes's duet as two programs for the block runner, each in three acts: [the robot on the left mark's acts, the robot
 * on the right mark's] – the approach and lining up, the high five (or the greeting), the party and the way back. Only
 * blocks from the lab's box (D-177): what he sees on the stage he can build himself.
 * five = how the robots stand for a high five (their hands meet: src/logic/highfive.js plan): { n, m } = n columns apart,
 * B m rows in front of A; null = they greet each other with a speech bubble each and a moment of quiet, in the same time,
 * without touching, standing as the ready robots do.
 * @param {{ n: number, m: number } | null} five
 * @returns {Block[][][]}
 */
export function duetActs(five) {
  const { n, m } = five ?? READY;
  const a = Math.ceil(n / 2), b = a - n;                          // the columns they cross to
  const meetA = five ? [arm('middle'), say('yay'), arm('up')] : [say('hi'), wait(1)];
  const meetB = five ? [arm('middle'), say('fun'), arm('up')] : meetA;
  return [
    [
      [
        say('hi'),                                                 // 1 hello
        forward(2),                                                // 2 roll
        left(),                                                    // 3 face
        left(), forward(1), right(),                               // 4 step aside
        ...drive(a + 3),                                           // 5 cross
        left(), left(),                                            // 6 line up
      ],
      meetA,                                                       // 7 high five
      [spin(left), left(), forward(3)],                            // 8 party: a spin; 9 back in row 1
    ],
    [
      [
        say('wow'),                                                // 1 hello
        forward(2),                                                // 2 roll
        right(),                                                   // 3 face
        left(), forward(3), right(),                               // 4 step aside
        ...drive(3 - b),                                           // 5 cross
        right(), forward(4 - m), right(),                          // 6 line up
      ],
      meetB,                                                       // 7 high five
      [spin(right), right(), ...(m < 3 ? [forward(3 - m)] : [])],  // 8 party: a spin the other way; 9 back in row 1
    ],
  ];
}

/** The duet's acts as one row each (the way a child would build it in the lab): every robot's acts one after the other. @param {{ n: number, m: number } | null} five */
export const duetRows = five => duetActs(five).map(acts => acts.flat());
