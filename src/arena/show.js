// @ts-check
/* ---------------------------------------------------------------
   Hannes the ring announcer (FIGHTS.md §10 "Tone": a bout is a
   comical show, Hannes a hyped announcer). He watches what happens
   in the bout and calls out the big moments – as event keys in the
   bout's log ('say', key: his words are T.hannesSays[key] in
   src/text/is.js); the picture shows and plays them:
     annHello  the countdown starts: welcome to the ring
     annBang   a big crash
     annFlip   a robot goes over onto its side or back
     annUp     … and gets up again by itself
     annTeeter a robot hangs over the edge, its wheels half over: will it
               fall? (the picture slows down for it)
     annClose  a robot hung over the edge – and came back
     annCrane  the referee's crane comes for a robot that can't get up
     annLoose  a piece is knocked off a robot
     annUnplug a robot's wire is knocked or pulled out
     annFlat   a tyre goes flat
   At most one call every `gap` steps, so he doesn't chatter (a flip
   and the crane, the big moments, always get in). Counts steps only:
   the same bout gives the same calls.
   --------------------------------------------------------------- */

/** The announcer's numbers: steps between calls; an edge distance (units) under which a robot hangs over the edge, and over which it is safely back. */
export const ANNOUNCE = { gap: 90, over: 0.2, back: 1.5 };

/**
 * Make the announcer of a bout. note(robot, event) = into the bout's log. Returns { step(tick, events, sights, hard) }:
 * after every step of the bout – tick = the bout's step, events = what happened in it (the bout's events; the calls are
 * added to them), sights = how the two robots are (src/arena/brain.js), hard = whether it had a big crash.
 * @param {(robot: number, event: Record<string, any>) => void} note
 */
export function createAnnouncer(note) {
  let last = -Infinity;
  const hanging = [false, false];                  // each robot hung over the edge just now

  /** Call out `key` about robot i (unless he spoke just now; `always`: the big moments get in anyway). */
  function say(tick, i, key, always = false) {
    if (!always && tick - last < ANNOUNCE.gap) return;
    last = tick;
    note(i, { kind: 'say', key });
  }

  return {
    /**
     * @param {number} tick
     * @param {Record<string, any>[]} events
     * @param {{ edge: number }[]} sights
     * @param {boolean} hard
     */
    step(tick, events, sights, hard) {
      if (tick === 0) say(tick, 0, 'annHello', true);
      for (let k = 0, n = events.length; k < n; k++) {        // (only this step's own events: calls are added after them)
        const e = events[k];
        if (e.kind === 'crane' && e.what === 'hook') say(tick, e.robot, 'annCrane', true);
        else if (e.kind === 'fx' && e.fx === 'flipped') say(tick, e.robot, e.on ? 'annFlip' : 'annUp', e.on);
        else if (e.kind === 'fx' && e.fx === 'loose' && !e.on && e.parts) say(tick, e.robot, 'annLoose');
        else if (e.kind === 'fx' && e.on && (e.fx === 'unplug' || e.fx === 'flat')) say(tick, e.robot, e.fx === 'unplug' ? 'annUnplug' : 'annFlat');
      }
      if (hard) say(tick, 0, 'annBang');
      sights.forEach((s, i) => {
        if (s.edge < ANNOUNCE.over && !hanging[i]) { hanging[i] = true; say(tick, i, 'annTeeter'); }
        else if (hanging[i] && s.edge > ANNOUNCE.back) { hanging[i] = false; say(tick, i, 'annClose'); }
      });
    },
  };
}

/**
 * What the picture does for each show note of a robot (`{ kind: 'show', what }` in the bout's log; src/scenes/fight.js
 * plays it): bubble = the little speech bubble (T.fight.bubbles), act = a move of its personality (`taunt`), bow = it
 * bows, mood = its face for a moment (`MOOD_S` there), glance = its eye screen looks at the part the note names. A
 * note with no entry here would show an empty bubble: tools/test/fight-humor.test.mjs checks that every note the
 * bouts can make has one.
 * @type {Record<string, { bubble?: string, act?: 'taunt', bow?: boolean, mood?: string, glance?: boolean }>}
 */
export const SHOWN = {
  taunt: { bubble: 'taunt', act: 'taunt', mood: 'happy' },
  cheer: { bubble: 'cheer', mood: 'happy' },
  bow: { bubble: 'bow', bow: true, mood: 'proud' },
  faceoff: { act: 'taunt', mood: 'determined' },
  comeon: { bubble: 'comeon', mood: 'determined' },
  feint: { bubble: 'feint', mood: 'happy' },
  hunt: { glance: true },
  pop: { bubble: 'pop', mood: 'happy' },
  crowd: { bubble: 'crowd', act: 'taunt', mood: 'happy' },
  stare: { bubble: 'stare', mood: 'determined' },
  angry: { bubble: 'angry', mood: 'determined' },
  fired: { bubble: 'fired', act: 'taunt', mood: 'determined' },
};
