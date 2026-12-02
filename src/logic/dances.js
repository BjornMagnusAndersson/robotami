// @ts-check
/* ---------------------------------------------------------------
   Ready-made dances: programs for the block runner (src/logic/run.js),
   played by the dance button in the test hall. They are his first
   taste of programs: later he builds his own from the same blocks.

   A dance is { id, beat, blocks }: beat = physics steps per beat
   (32 = a little under two beats a second); every block starts on a
   half beat, so the notes in front of the moves make a tune.
   A dance must end on the square it began on, facing the same way,
   with the arm up and the claw closed (tools/test/dance.test.mjs
   checks it). Ids are never renamed.
   --------------------------------------------------------------- */

// short ways to write the blocks (see the list in src/logic/run.js)
const note = name => ({ b: 'beep', note: name });               // play a note
const lights = color => ({ b: 'lights', color });               // eyes, core ring and antenna tip in a gem colour
const forward = squares => ({ b: 'forward', squares });         // drive forward
const back = squares => ({ b: 'back', squares });               // drive backwards
const turn = (dir, amount) => ({ b: 'turn', dir, amount });     // turn on the spot
const arm = to => ({ b: 'arm', to });                           // arm up, middle or down
const claw = open => ({ b: 'claw', open });                     // claw open (true) or closed
const wait = beats => ({ b: 'wait', beats });                   // stand still
const repeat = (times, body) => ({ b: 'repeat', times, body }); // do the blocks in body that many times

export const DANCES = [
  {
    id: 'dance-1', beat: 32,
    blocks: [
      // wake up: two claw claps
      lights('citrine'),
      repeat(2, [note('C5'), claw(true), note('G5'), claw(false)]),
      // the wiggle: half a square forward and back, twice
      lights('peridot'),
      repeat(2, [note('E5'), forward(0.5), note('C5'), back(0.5)]),
      // robot ticks: a full turn in four quarter turns, the notes climbing
      lights('ruby'),
      note('C5'), turn('left', 'quarter'), note('E5'), turn('left', 'quarter'),
      note('G5'), turn('left', 'quarter'), note('C6'), turn('left', 'quarter'),
      // the wave: the arm goes half way down and up, three times
      lights('rose-quartz'),
      repeat(3, [note('A5'), arm('middle'), note('G5'), arm('up')]),
      // the shimmy: a little left, far right, back to the middle
      lights('amethyst'),
      note('E5'), turn('left', 'eighth'), note('G5'), turn('right', 'quarter'), note('E5'), turn('left', 'eighth'),
      // a step out, a clap, a step back
      lights('aquamarine'),
      note('D5'), forward(1), note('A5'), claw(true), note('A5'), claw(false), note('D5'), back(1),
      // the big spin, the other way round
      lights('sapphire'),
      note('G5'), note('C6'), turn('right', 'full'),
      // the bow: arm all the way down, a snap of the claw, up again
      lights('amber'),
      note('E5'), arm('down'), note('D5'), claw(true), note('D5'), claw(false), note('G5'), arm('up'),
      // ta-da: four notes climbing
      lights('citrine'),
      note('C5'), wait(0.5), note('E5'), wait(0.5), note('G5'), wait(0.5), note('C6'), wait(1.5),
    ],
  },
];
