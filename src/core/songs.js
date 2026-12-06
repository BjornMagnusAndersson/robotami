// @ts-check
/* ---------------------------------------------------------------
   The songs: our own 80s synth tunes, written as text like a tracker
   (the music programs of the 80s and 90s). src/core/score.js reads
   them, src/core/music.js plays them on the band (src/core/band.js).

   A song:
     bpm        beats a minute (a dance's song takes its speed from the dance instead)
     level      how loud the whole song is (1 = as mixed)
     shift      move a part up or down: { arp: 12 } = the arp an octave higher
     sections   named parts of the song: { bars, chords, and a pattern per channel };
                `from: 'A'` = a copy of section A with changes
     order      the sections in the order they play ("I A A2 B")
     loop       where it goes round again (a number in order; 1 = skip the intro)
     rounds     how many times through before it ends (the music of a place; a dance plays until the dance ends)
     end        the last chord (and the lead's last note): the cadence that ends the song

   Patterns: 16 steps a bar (16th notes), bars split by '|'; a pattern
   shorter than its section repeats. A bar without spaces has one
   letter a step, one with spaces one word a step.
     kick snare hat crash   X loud, x normal, g soft, . nothing; hat: o = open
     bass arp               the chord's notes: 1 root, 3 third, 5 fifth, 7 seventh, 8 octave, 9 ninth,
                            0 the fifth under the root; - hold, . stop
     pad                    x play the chord, - hold, . stop
     lead                   notes by name (A4, C#5, Bb5), - hold, . stop
   chords: one name per equal share of the section ('C Am F G' over 4
   bars = one a bar): C, Cm, Cmaj7, Cm7, C7, Csus4, Csus2, Cadd9, Cm6, C7sus4.

   A dance's song has the dance's id. It has no lead: the robot's own
   notes are the lead (each with a harmony note under it), so the
   moves still play the tune.
   Every melody and progression here is written for this game. Common
   genre moves are used on purpose (I–vi–IV–V, i–VI–III–VII, the
   ♭VI–♭VII–I fanfare, a borrowed iv chord), never anyone's song.
   --------------------------------------------------------------- */

const FOUR = 'x...x...x...x...';                 // four on the floor
const BACKBEAT = '....x.......x...';             // snare on 2 and 4
const HOLD_BAR = 'x---------------';             // the pad holds one chord a bar

export const SONGS = {
  // the dance button's dance (dance-1): bright C major, the robot plays the tune. Its notes (C D E G A) fit every
  // chord here – that is why the fifth chord is Gsus4 (G C D) and not G: a C over G's B would rub
  'dance-1': {
    bpm: 112.5, level: 1,
    sections: {
      A: {
        bars: 4, chords: 'C Am F Gsus4', kick: FOUR, snare: BACKBEAT, hat: '..x...x...x...x.',
        crash: 'X...............|................|................|................',
        bass: '1.8.1.8.1.8.1.8.', pad: HOLD_BAR,
      },
      B: {
        from: 'A', chords: 'F Gsus4 Am Dm7', hat: 'xgxgxgxgxgxgxgxg', crash: '................', arp: '1358135813581358',
        bass: '1.8.1.8.1.8.5.8.',
        snare: '....x.......x...|....x.......x...|....x.......x...|....x.....x.xgXX',
      },
      A2: {
        from: 'A', hat: '..o...o...o...o.', arp: '1358853113588531',
        bass: '1.8.1.8.1.8.1.8.|1.8.1.8.1.8.1.8.|1.8.1.8.1.8.1.8.|1.8.1.8.1.8.5.3.',
      },
      B2: {
        from: 'B', hat: 'g.x.g.o.g.x.g.o.', kick: 'x...x...x...x...|x...x...x...x...|x...x...x...x...|x...x...x...x.x.',
      },
    },
    order: 'A B A2 B2', loop: 2,
    end: { chord: 'C' },
  },

  // the test hall: upbeat A minor with its own tune (i–VI–III–VII, then VI–VII–III–V back home)
  hall: {
    bpm: 118, level: 1, rounds: 3, shift: { arp: 12 },
    sections: {
      I: {
        bars: 2, chords: 'Am F', hat: 'g.x.g.x.g.x.g.x.', pad: HOLD_BAR, arp: '1358135813581358',
        bass: '1...............|1.......5...8...',
      },
      A: {
        bars: 4, chords: 'Am F C G', kick: FOUR, snare: '....X.......X...', hat: 'g.x.g.x.g.x.g.x.', pad: HOLD_BAR,
        crash: 'X...............|................|................|................',
        bass: '1.18.1.81.18.1.8',
        lead: 'A4 - C5 - E5 - - - D5 - C5 - D5 - E5 -|F5 - - - E5 - C5 - - - A4 - C5 - - -|'
          + 'G4 - C5 - E5 - - - D5 - C5 - D5 - G5 -|D5 - - - - - B4 - D5 - - - . . . .',
      },
      A2: {
        from: 'A', crash: '................', arp: '1358135813581358',
        lead: 'A4 - C5 - E5 - - - D5 - C5 - D5 - E5 -|F5 - - - E5 - C5 - - - A4 - C5 - - -|'
          + 'G4 - C5 - E5 - - - D5 - C5 - D5 - G5 -|D5 - - - B4 - G4 - B4 - D5 - G5 - - -',
        snare: '....X.......X...|....X.......X...|....X.......X...|....X.......XgXX',
      },
      B: {
        from: 'A', chords: 'F G C E', hat: 'xgxgxgxgxgxgxgxg', arp: '1358853113588531',
        lead: 'C6 - - - A5 - - - F5 - - - A5 - C6 -|B5 - - - G5 - - - D5 - - - G5 - B5 -|'
          + 'E5 - - - G5 - - - C6 - - - B5 - G5 -|G#5 - - - - - - - B5 - - - G#5 - E5 -',
        snare: '....X.......X...|....X.......X...|....X.......X...|....X...X.X.XXXX',
      },
    },
    order: 'I A A2 B', loop: 1,
    end: { chord: 'Am', lead: 'A5' },
  },

  // the workshop radio: calm F major, a slow lilt, the borrowed B♭ minor for a bittersweet moment
  radio: {
    // soft: the gentle lead (a hollow square, filtered low); the tune sits an octave lower than the other songs, in
    // short phrases with room to breathe, and there's no fast arpeggio – a calm radio, nothing that whines on and on
    bpm: 90, level: 0.75, rounds: 2, soft: true,
    sections: {
      A: {
        bars: 4, chords: 'Fmaj7 Am7 Bbmaj7 Bbm6', kick: 'x.....g.x.......', snare: '....g.......g...', hat: 'g.x.g.x.g.x.g.x.',
        bass: '1--.5--.8--.5--.', pad: HOLD_BAR,
        lead: 'A3 - - . C4 - - . E4 - - - - . . .|G4 - - . E4 - - . C4 - - - . . D4 -|'
          + 'D4 - - - - . . . F4 - - . A4 - - .|G4 - - - - . . . F4 - - . Db4 - - .',
      },
      B: {
        from: 'A', chords: 'Dm7 Gm7 C7sus4 C7',
        lead: 'F4 - - . A4 - - . C5 - - . A4 - - .|Bb4 - - . A4 - - . G4 - - . F4 - - .|'
          + 'F4 - - - - . . . G4 - - . Bb4 - - .|E4 - - - - . . . G4 - - . Bb4 - A4 -',
      },
      A2: {
        from: 'A',
        lead: 'C5 - - . A4 - - . E4 - - - - . . .|E4 - - . G4 - - . C5 - - - . . B4 -|'
          + 'A4 - - - - . . . F4 - - . D4 - - .|Db4 - - - - . . . F4 - - . G4 - - .',
      },
    },
    order: 'A B A2 B', loop: 0,
    end: { chord: 'Fmaj7', lead: 'A4' },
  },

  // fanfare: the robot is assembled (♭VI – ♭VII – I, with a snare roll)
  built: {
    bpm: 132, level: 1, rounds: 1, shift: { arp: 12 },
    sections: {
      F: {
        bars: 1, chords: 'Ab Bb', kick: 'x.......x.......', snare: 'g.g.g.g.xgxgXxXX', bass: '1.1.1.1.1.1.1.1.',
        pad: 'x-------x-------', arp: '1358135813581358', lead: 'Eb5 - Eb5 - Ab5 - - - F5 - F5 - Bb5 - - -',
      },
    },
    order: 'F',
    end: { chord: 'C', lead: 'C6' },
  },

  // fanfare: a gift is out of the crate (IV – V – I, sparkling)
  gift: {
    bpm: 140, level: 1, rounds: 1, shift: { arp: 12 },
    sections: {
      G: {
        bars: 1, chords: 'F G', kick: FOUR, snare: '............x.xX', hat: 'xgxgxgxgxgxgxgxg', bass: '1.8.1.8.1.8.1.8.',
        pad: 'x-------x-------', arp: '1358135813581358', lead: 'A5 - - - C6 - - - B5 - - - D6 - - -',
      },
    },
    order: 'G',
    end: { chord: 'Cadd9', lead: 'E6' },
  },

  // fanfare: the letter hunt is complete and its name unfolds (I – V – vi – IV, then up to a long bright I)
  magnus: {
    bpm: 132, level: 1, rounds: 1, shift: { arp: 12 },
    sections: {
      M: {
        bars: 2, chords: 'C G Am F', kick: FOUR, snare: '....x.......x.xX', hat: 'xgxgxgxgxgxgxgxg', bass: '1.8.1.8.1.8.1.8.',
        pad: 'x-------x-------', arp: '1358135813581358', crash: 'X...............|................',
        lead: 'E5 - G5 - C6 - - - B5 - G5 - D6 - - -|C6 - E6 - A5 - - - F5 - A5 - C6 - D6 -',
      },
    },
    order: 'M',
    end: { chord: 'Cadd9', lead: 'E6' },
  },

  // fanfare: Hannes's wish of the day came true (I – vi – IV – V, a little twinkle that climbs and lands high)
  wish: {
    bpm: 136, level: 1, rounds: 1, shift: { arp: 12 },
    sections: {
      W: {
        bars: 1, chords: 'C Am F G', kick: 'x...x...x...x...', hat: '..x...x...x...x.', bass: '1...1...1...1...',
        pad: 'x---x---x---x---', arp: '1358135813581358', lead: 'G5 . C6 . E6 . C6 . A5 . C6 . D6 - B5 -',
      },
    },
    order: 'W',
    end: { chord: 'C', lead: 'C6' },
  },

  // fanfare: his robot lands in its corner at the ring's entrance – the hero's jingle (♭VI – ♭VII – I, climbing high)
  entrance: {
    bpm: 128, level: 1, rounds: 1, shift: { arp: 12 },
    sections: {
      E: {
        bars: 1, chords: 'Ab Bb', kick: 'x.......x.......', snare: '....x.......xgXX', hat: 'xgxgxgxgxgxgxgxg', bass: '1.1.1.1.1.1.1.1.',
        pad: 'x-------x-------', arp: '1358135813581358', crash: 'X...............', lead: 'C5 - - Eb5 - - Ab5 - C6 - - - D6 - - -',
      },
    },
    order: 'E',
    end: { chord: 'C', lead: 'E6' },
  },

  // fanfare: the other robot lands in its corner – the comic villain's jingle (i – ♭VI, ending hanging on V: dun dun DUN)
  rival: {
    bpm: 120, level: 1, rounds: 1, shift: { arp: 12 },
    sections: {
      R: {
        bars: 1, chords: 'Cm Ab', kick: 'x.......x.......', snare: '....x.......xXXX', hat: 'x.x.x.x.x.x.x.x.', bass: '1.1.1.1.1.1.1.1.',
        pad: 'x-------x-------', arp: '1358135813581358', lead: 'G4 - . G4 - . C5 - Eb5 - - - C5 - Ab4 -',
      },
    },
    order: 'R',
    end: { chord: 'G', lead: 'G4' },
  },
};

// the music of each place (the keys of document.body.dataset.place)
export const PLACE_SONGS = { shop: 'radio', hall: 'hall', lab: 'radio', ring: 'hall' };   // (the lab hears the workshop's radio: it goes on as he walks over)
