// @ts-check
/* ---------------------------------------------------------------
   A robot's character as a picture (D-149): its personality
   (src/parts/personality.js) shows in its face and in small moves.
     - the face: the brain's eye pills squint, slope and look aside
       (their group's scale, the pills' tilt, a small shift), and blink
       now and then; an eye screen's eyes (its userData.face and gaze:
       eyes() in src/gfx/paint.js) close their lids, curve into happy
       arcs, look away or wink. Only numbers on what is already there:
       no new material, shape or picture, so it costs nothing on the
       old iPad
     - moves (MOVES): a hop, a bounce, a peek away from the camera, a
       spin, a swagger with a wink, a yawn, a doze, a bow … each a
       short shape of time that lifts, turns, tips and squashes the
       whole drawn robot about its foot. The idle ones play by
       themselves while nobody touches anything (the owner says when:
       update's `idle`); a touch anywhere on the page stops them at once
       (they ease back in a blink) – and a dozing Syfjaður wakes with a
       start
     - the swig (a gulp of oil from the crane's can in the ring's corner,
       src/scenes/swig.js): each personality drinks its own way – Kátur
       tips its head back and burps, Feiminn turns away to drink and
       peeks back, Montinn chugs it in one go and flexes, Syfjaður sips
       so slowly it nods off and wakes with a start. Its move says when
       the can pours and when it swallows (glug!), so the can, the drops
       and the sounds keep time with it
     - moods (MOODS): for a moment the face shows how the robot feels –
       determined at the ring's bell, happy after a good push, dizzy
       (its eyes roll round) after a flip, proud or shy as it bows –
       blended over its own resting face, then back to it
   Purely a picture: it moves only the drawn robot (the group's own
   place, turn and size), never the physics, and the physics never
   waits for it. With calm motion only the face shows (no moves).
   --------------------------------------------------------------- */
import { Euler, Quaternion, Vector3 } from 'three/webgpu';
import { PERSONALITIES } from '../parts/personality.js';
import { play } from '../core/sound.js';
import { span, easeOut, smooth } from '../core/ease.js';

const EASE_BACK = 0.15;                  // seconds a stopped move takes to settle back to rest
const BLINK = { len: 0.14, gap: 2.5, more: 3 };   // a blink: how long, and the gap before the next (gap + up to `more` s)
const LOOK = { x: 0.08, y: 0.06 };       // how far the brain's eye pills shift when they look all the way aside or up

/** sin over a ∈ [a, b]: 0 → 1 → 0 (a bump), 0 outside. */
const bump = (t, a, b) => (t <= a || t >= b ? 0 : Math.sin(Math.PI * (t - a) / (b - a)));

/** A little swell at each swallow (times `at`, seconds): 0 between them, up to 1 in the middle of one. */
const gulps = (t, at) => at.reduce((sum, g) => sum + bump(t, g, g + 0.2), 0);
// when each swig's robot swallows (seconds into its move): Kátur in three big gulps, Feiminn in three quiet ones, Montinn
// in four quick ones, Syfjaður in two slow sips
const GLUGS = { gulp: [0.4, 0.7, 1], sneak: [0.75, 1.05, 1.35], chug: [0.3, 0.48, 0.66, 0.84], sip: [0.8, 1.35] };

/**
 * A pose: how the drawn robot is moved from where it stands (lift up, yaw = turn about up – its nose towards its +X –,
 * pitch = nose down, roll, squash = how tall, 1 as built) and its face (lid: a share of its resting lids; smile: added
 * to its resting smile; look [x, y] and how much it counts; wink: −1 / 1 shuts an eye).
 * @typedef {{ lift: number, yaw: number, pitch: number, roll: number, squash: number, lid: number, smile: number, lookX: number, lookY: number, looking: number, wink: number }} Pose
 */

/** A pose that changes nothing. @returns {Pose} */
const still = () => ({ lift: 0, yaw: 0, pitch: 0, roll: 0, squash: 1, lid: 1, smile: 0, lookX: 0, lookY: 0, looking: 0, wink: 0 });

/**
 * Every move, by name (PERSONALITIES name them): len = how long it lasts in seconds (Infinity: until stopped);
 * say = when (s) the robot says its line in its own voice (sound: another sound instead); pose(t, o, away) fills pose o
 * for time t – away = the way to turn its nose away from the camera (−1 or 1). A swig (src/scenes/swig.js) also says
 * when the can pours (pour: [from, to] s), when it swallows (glugs: s) and when steam puffs out of it (puff: s).
 * @type {Record<string, { len: number, say?: number, sound?: string, pour?: [number, number], glugs?: number[], puff?: number, pose: (t: number, o: Pose, away: number) => void }>}
 */
export const MOVES = {
  // a happy hop: crouch, jump, land with a squash
  hop: {
    len: 0.8, say: 0.12,
    /** Crouch, up in an arc, down with a squash. */
    pose(t, o) {
      o.squash = 1 - 0.13 * bump(t, 0, 0.16) + 0.08 * bump(t, 0.14, 0.56) - 0.12 * bump(t, 0.56, 0.8);
      o.lift = 0.9 * bump(t, 0.14, 0.56);
      o.smile = 0.3;
    },
  },
  // Kátur's idle: three little bounces, swaying side to side
  bounce: {
    len: 1.3,
    /** Three bounces that get smaller, with a sway. */
    pose(t, o) {
      const k = (t % 0.43) / 0.43, fade = 1 - 0.35 * span(t, 0, 1.3);
      o.lift = 0.3 * fade * Math.sin(Math.PI * k);
      o.squash = 1 + 0.05 * fade * Math.sin(Math.PI * k) - 0.06 * fade * bump(k, 0.85, 1);
      o.roll = 0.07 * Math.sin((2 * Math.PI * t) / 0.86) * fade;
    },
  },
  // Feiminn's idle: turns away from you, peeks back for a moment, and hides again
  peek: {
    len: 3,
    /** Away, a peek back at the camera, away again, then home. */
    pose(t, o, away) {
      const turned = 0.55 * easeOut(span(t, 0, 0.35)) - 0.43 * smooth(span(t, 1.1, 1.4)) + 0.43 * easeOut(span(t, 1.9, 2.05)) - 0.55 * smooth(span(t, 2.4, 3));
      const peeking = span(t, 1.1, 1.3) * (1 - span(t, 1.85, 1.95));
      o.yaw = away * turned;
      o.pitch = -0.06 * Math.min(1, turned / 0.3);
      o.squash = 1 - 0.05 * Math.min(1, turned / 0.3);
      o.lookX = -away * (peeking ? 1 : -0.6); o.lookY = peeking ? 0.1 : -0.6; o.looking = Math.min(1, turned / 0.1);
    },
  },
  // Feiminn's answer: shrinks back and turns away, looking down, then comes slowly back
  hide: {
    len: 1.7, say: 0.08,
    /** Quick away and small, slowly back. */
    pose(t, o, away) {
      const k = easeOut(span(t, 0, 0.25)) * (1 - smooth(span(t, 0.9, 1.7)));
      o.yaw = away * 0.7 * k; o.pitch = -0.1 * k; o.squash = 1 - 0.1 * k; o.lid = 1 - 0.3 * k;
      o.lookX = away * 0.8; o.lookY = -0.8; o.looking = k;
    },
  },
  // Montinn's answer: a fast spin on the spot, a little jump and a puffed-up wink
  spin: {
    len: 1.4, say: 0.85,
    /** One whole turn, a hop at its end, then puffed up with a wink. */
    pose(t, o) {
      o.yaw = 2 * Math.PI * smooth(span(t, 0.05, 0.85));
      o.lift = 0.35 * bump(t, 0.8, 1.05);
      o.squash = 1 + 0.07 * bump(t, 1, 1.4);
      o.pitch = -0.12 * bump(t, 1, 1.4);
      o.wink = span(t, 1, 1.05) * (1 - span(t, 1.3, 1.38));
    },
  },
  // Montinn's idle: chest out, a swagger left and right, a wink
  flex: {
    len: 2,
    /** Puffs up, sways its shoulders twice, winks, and settles. */
    pose(t, o) {
      const proud = smooth(span(t, 0, 0.35)) * (1 - smooth(span(t, 1.6, 2)));
      o.pitch = -0.14 * proud; o.squash = 1 + 0.07 * proud;
      o.yaw = 0.28 * Math.sin(Math.PI * 2 * span(t, 0.35, 1.45)) * proud;
      o.wink = span(t, 1.05, 1.1) * (1 - span(t, 1.4, 1.45));
      o.smile = 0.4 * proud;
    },
  },
  // Syfjaður's answer: stretches up into a yawn, then droops, eyes nearly shut, and comes round
  yawn: {
    len: 2.2, say: 0.05,
    /** Up and back with a big yawn, a droop, then back. */
    pose(t, o) {
      const up = smooth(span(t, 0, 0.6)) * (1 - span(t, 0.7, 1));
      const down = smooth(span(t, 0.8, 1.4)) * (1 - smooth(span(t, 1.6, 2.2)));
      o.squash = 1 + 0.08 * up - 0.05 * down; o.pitch = -0.13 * up + 0.2 * down;
      o.lid = 1 - 0.6 * up - 0.7 * down;
    },
  },
  // Syfjaður's idle: nods off – the head sinks, the lids close – and breathes slowly until something wakes it
  doze: {
    len: Infinity,
    /** Sinks in over 2.5 s, then breathes and sways slowly. */
    pose(t, o) {
      const k = smooth(span(t, 0, 2.5)), breath = Math.sin((2 * Math.PI * t) / 3.5);
      o.pitch = k * (0.16 + 0.025 * breath); o.squash = 1 - k * (0.03 - 0.015 * breath);
      o.roll = 0.03 * k * Math.sin((2 * Math.PI * t) / 7);
      o.lid = 1 - 0.88 * k; o.lookY = -1; o.looking = k;
    },
  },
  // woken with a start: a jolt up, eyes wide
  start: {
    len: 0.6, say: 0, sound: 'blip',
    /** A quick jump back and up, wide eyes that settle. */
    pose(t, o) {
      o.lift = 0.3 * bump(t, 0, 0.28); o.pitch = -0.14 * bump(t, 0, 0.35); o.squash = 1 + 0.08 * bump(t, 0, 0.3);
      o.lid = 1 + 0.6 * (1 - span(t, 0.2, 0.6));
    },
  },
  // the bows. Kátur: two quick happy nods
  bob: {
    len: 1.1, say: 0,
    /** Two nods. */
    pose(t, o) { o.pitch = 0.3 * (bump(t, 0, 0.45) + bump(t, 0.5, 0.95)); o.smile = 0.3; },
  },
  // Feiminn: a small slow dip, looking down
  dip: {
    len: 1.3, say: 0.3,
    /** A shallow nod, eyes down. */
    pose(t, o) { const k = bump(t, 0, 1.3); o.pitch = 0.2 * k; o.squash = 1 - 0.04 * k; o.lookY = -0.9; o.looking = k; },
  },
  // Montinn: a deep sweeping bow, held, then up with a wink
  sweep: {
    len: 1.9, say: 1.25,
    /** Down deep, hold, pop up proud and wink. */
    pose(t, o) {
      const down = smooth(span(t, 0, 0.45)) * (1 - easeOut(span(t, 1, 1.25)));
      o.pitch = 0.45 * down - 0.1 * bump(t, 1.2, 1.9); o.squash = 1 + 0.06 * bump(t, 1.2, 1.9);
      o.wink = span(t, 1.3, 1.35) * (1 - span(t, 1.7, 1.75));
    },
  },
  // Syfjaður: a slow bow that nods off at the bottom – and jolts awake
  droop: {
    len: 2.5, say: 0,
    /** Slowly down, eyes shut, a jolt back up. */
    pose(t, o) {
      const down = smooth(span(t, 0, 1)) * (1 - easeOut(span(t, 1.8, 2)));
      o.pitch = 0.36 * down - 0.1 * bump(t, 1.8, 2.3); o.lid = 1 - 0.9 * down + 0.4 * bump(t, 1.85, 2.5);
      o.lift = 0.2 * bump(t, 1.8, 2.1);
    },
  },
  // the swigs (src/scenes/swig.js: t = 0 when the can is over its head). Kátur: head back, three big gulps, eyes shut
  // with joy – then a burp that bounces it (a puff of steam), and a happy hop
  gulp: {
    len: 2.2, say: 1.6, sound: 'burp', pour: [0.3, 1.2], glugs: GLUGS.gulp, puff: 1.6,
    /** Back to drink, swallowing; upright, a burp with a toss of the head, a small hop. */
    pose(t, o) {
      const back = smooth(span(t, 0, 0.3)) * (1 - smooth(span(t, 1.2, 1.45)));
      o.pitch = -0.28 * back - 0.1 * bump(t, 1.55, 1.85);
      o.squash = 1 + 0.04 * gulps(t, GLUGS.gulp) - 0.1 * bump(t, 1.5, 1.62) + 0.1 * bump(t, 1.58, 1.9);
      o.lift = 0.22 * bump(t, 1.58, 1.95) + 0.12 * bump(t, 1.95, 2.2);
      o.lid = 1 - 0.55 * back;
      o.smile = 0.5 * back + bump(t, 1.5, 2.2);
    },
  },
  // Feiminn: turns away from you to drink, three quiet swallows, then peeks back, pleased, and turns home
  sneak: {
    len: 2.3, say: 1.75, pour: [0.6, 1.45], glugs: GLUGS.sneak,
    /** Away, head back, swallowing; upright, a peek back at the camera, home. */
    pose(t, o, away) {
      const turned = easeOut(span(t, 0, 0.35)) * (1 - smooth(span(t, 1.95, 2.3)));
      const back = smooth(span(t, 0.35, 0.6)) * (1 - smooth(span(t, 1.45, 1.65)));
      const peek = bump(t, 1.65, 2.05);
      o.yaw = away * (1.1 * turned - 0.5 * peek * turned);
      o.pitch = -0.22 * back;
      o.squash = 1 - 0.06 * turned + 0.03 * gulps(t, GLUGS.sneak);
      o.lid = 1 - 0.5 * back;
      o.smile = 0.7 * peek;
      o.lookX = -away; o.lookY = 0.1; o.looking = peek;
    },
  },
  // Montinn: tips right back and chugs it in four quick gulps, then puffs up and flexes with a wink
  chug: {
    len: 2.3, say: 1.95, pour: [0.2, 0.95], glugs: GLUGS.chug,
    /** Far back, quick swallows; upright and puffed up, a swagger, a wink, settles. */
    pose(t, o) {
      const back = smooth(span(t, 0, 0.2)) * (1 - smooth(span(t, 0.95, 1.15)));
      const proud = smooth(span(t, 1.1, 1.4)) * (1 - smooth(span(t, 2, 2.3)));
      o.pitch = -0.36 * back - 0.14 * proud;
      o.squash = 1 + 0.03 * gulps(t, GLUGS.chug) + 0.08 * proud;
      o.yaw = 0.3 * Math.sin(Math.PI * 2 * span(t, 1.3, 2)) * proud;
      o.wink = span(t, 1.75, 1.8) * (1 - span(t, 2.05, 2.1));
      o.lid = 1 - 0.4 * back;
      o.smile = 0.3 * back + 0.5 * proud;
    },
  },
  // Syfjaður: tips back so slowly, sips twice, its eyes close … it nods off over the can – and jolts awake
  sip: {
    len: 2.3, say: 1.97, sound: 'blip', pour: [0.55, 1.5], glugs: GLUGS.sip,
    /** Slowly back, two sips, lids shut, a nod forward, a jolt up with wide eyes. */
    pose(t, o) {
      const back = smooth(span(t, 0, 0.6)) * (1 - smooth(span(t, 1.45, 1.9)));
      const nod = smooth(span(t, 1.5, 1.95)) * (1 - easeOut(span(t, 1.95, 2.05)));
      o.pitch = -0.22 * back + 0.22 * nod - 0.12 * bump(t, 1.95, 2.25);
      o.lid = 1 - 0.85 * smooth(span(t, 0.4, 1.6)) * (1 - span(t, 1.95, 2)) + 0.5 * bump(t, 1.95, 2.3);
      o.lift = 0.25 * bump(t, 1.95, 2.2);
      o.squash = 1 + 0.025 * gulps(t, GLUGS.sip) + 0.07 * bump(t, 1.95, 2.2);
      o.lookY = -1; o.looking = nod;
    },
  },
};

/**
 * The moods a face can show for a moment (mood()): lid = how open its eyes are (1 wide open), smile, tilt (as in
 * PERSONALITIES' eyes: − inner ends down, determined or cocky; + outer ends down, worried or shy) and look [x, y] –
 * or roll: the eyes roll round and round (dizzy).
 * @type {Record<string, { lid: number, smile: number, tilt: number, look?: [number, number], roll?: boolean }>}
 */
export const MOODS = {
  determined: { lid: 0.55, smile: 0, tilt: -0.3, look: [0, 0] },
  happy: { lid: 0.9, smile: 1, tilt: 0, look: [0, 0.2] },
  dizzy: { lid: 0.8, smile: 0, tilt: 0.15, roll: true },
  proud: { lid: 0.7, smile: 0.6, tilt: -0.15, look: [0, 0.35] },
  shy: { lid: 0.75, smile: 0.25, tilt: 0.15, look: [0.6, -0.6] },
};
const MOOD_EASE = 6;                     // a mood comes and goes in about 1/6 s
const ROLL = 9;                          // dizzy eyes roll round this fast (radians a second)

const REST = Object.freeze(still());                     // the pose at rest
const FIELDS = Object.keys(REST);
const UP = new Vector3(0, 1, 0);

let touches = 0;                                         // touches on the page so far: a new one stops every robot's idle move
if (typeof addEventListener === 'function') addEventListener('pointerdown', () => { touches++; }, { passive: true, capture: true });

/**
 * The character of a built robot, as a picture: its face, its moves (see the top of this file). key = its
 * personality; free = the robot stands where the physics puts it (the test hall: its drawn group is moved about its
 * main body, the way that faces; else about where the group stands now, facing its own +Z – the workshop's pad).
 * Returns { key, moving, set(key, answer, calm), bow(calm), act(move, calm), stop(), mood(name, seconds), update(dt, idle, calm, eye) }.
 * @param {Built} built
 * @param {string} key
 * @param {{ free?: boolean }} [options]
 */
export function createCharacter(built, key, { free = false } = {}) {
  const node = built.group, main = built.bodies[0].node;
  const rest = node.position.clone();                    // where the group stands at rest (the hall: at the world's middle)
  const pillGroups = [];                                 // the brain's eye pills: { group, home, pills: [{ mesh, side, turn }] }
  node.traverse(o => {
    if (o.name === 'eyes') pillGroups.push({ group: o, home: o.position.clone(), pills: o.children.map(mesh => ({ mesh, side: Math.sign(mesh.position.x), turn: mesh.rotation.z })) });
  });
  const screens = built.lights.filter(mesh => mesh.name === 'eyeScreen');
  const pose = still(), held = still();                 // the pose now; the pose a stopped move eases back from
  const pivot = new Vector3(), at = new Vector3(), toEye = new Vector3(), ahead = new Vector3();
  const turn = new Quaternion(), facing = new Quaternion(), local = new Quaternion(), euler = new Euler(0, 0, 0, 'YXZ');
  let p = PERSONALITIES[key];
  let name = '', moveT = 0, said = false;                // the move playing ('' none), how far it has come, whether it spoke yet
  let asked = false;                                     // the move playing was asked for (an answer, a bow): a touch doesn't stop it
  let back = 0;                                          // seconds of easing back left (a stopped move)
  let quiet = 0, due = p.idle.wait;                      // seconds left alone with no move playing; how many the next idle move waits for
  let blinkAt = 2, clock = 0, moved = true, away = 1;
  let seen = touches;                                    // the touches it has answered
  let mood = MOODS.happy, moodLeft = 0, moodK = 0;        // the mood on its face, seconds it has left, how much it shows (0–1)

  /** He touched something: an idle move stops at once (a dozing robot wakes with a start); the next one waits again. */
  function touch() {
    quiet = 0; due = p.idle.wait;
    if (name && MOVES[name].len === Infinity && moveT > 1) begin('start', true);
    else if (!asked) stop();
  }

  /** Start move `next` (asked: he asked for it); its line, if it has one, comes as it plays. */
  function begin(next, ask) {
    name = next; asked = ask; moveT = 0; said = false; back = 0;
  }

  /** Stop the move playing: it eases back to rest from where it is. */
  function stop() {
    if (!name) return;
    Object.assign(held, pose);
    name = ''; back = EASE_BACK;
  }

  /** Which way is away from the camera at `eye` (world): −1 or 1 (the nose turns towards the robot's −X or +X). */
  function awayFrom(eye) {
    node.parent.updateWorldMatrix(true, false);
    node.parent.worldToLocal(toEye.copy(eye)).sub(pivot).applyQuaternion(local.copy(facing).invert());
    return toEye.x > 0 ? -1 : 1;
  }

  /** The pose for this frame: the move playing (its line when its time comes), or a stopped one easing back. */
  function advance(dt) {
    Object.assign(pose, REST);
    if (name) {
      const move = MOVES[name];
      moveT += dt;
      if (!said && move.say !== undefined && moveT >= move.say) {
        said = true;
        if (move.sound) play(move.sound, 0.5); else play(p.voice.sound, 0.75, p.voice.pitch);
      }
      if (moveT >= move.len) name = ''; else move.pose(moveT, pose, away);
    } else if (back > 0) {
      back = Math.max(0, back - dt);
      for (const f of FIELDS) pose[f] = REST[f] + (held[f] - REST[f]) * (back / EASE_BACK);
    }
  }

  /** Put the drawn robot where the pose says: lifted, turned, tipped and squashed about its foot. */
  function place() {
    const moving = pose.lift || pose.yaw || pose.pitch || pose.roll || pose.squash !== 1;
    if (!moving && !moved) return;
    moved = !!moving;
    if (!moving) {                                       // at rest: exactly as built
      node.position.copy(rest); node.quaternion.identity(); node.scale.set(1, 1, 1);
      return;
    }
    // the turn in the robot's own frame (yaw, then nose down, then roll), seen from the group's parent
    turn.copy(facing).multiply(local.setFromEuler(euler.set(pose.pitch, pose.yaw, pose.roll))).multiply(local.copy(facing).invert());
    const wide = 1 / Math.sqrt(pose.squash);
    node.scale.set(wide, pose.squash, wide);
    node.quaternion.copy(turn);
    // its place = pivot + lift + turn · (scale ⊙ (rest − pivot)): the group moves with the robot's foot
    at.copy(rest).sub(pivot).multiply(node.scale).applyQuaternion(turn);
    node.position.copy(pivot).add(at);
    node.position.y += pose.lift;
  }

  /**
   * The face: the pills' squint, slope, shift, wink and blink; the eye screens' lids, arcs, wink and gaze (in the hall
   * the gaze adds to where they look into the robot's turns: src/gfx/gadgets.js sets that every frame first).
   */
  function face(dt) {
    clock += dt;
    if (clock > blinkAt + BLINK.len) blinkAt = clock + BLINK.gap + (Math.sin(clock * 12.9898) * 0.5 + 0.5) * BLINK.more;
    const blink = clock > blinkAt && clock < blinkAt + BLINK.len ? 0.15 : 1;
    moodLeft -= dt;
    moodK += Math.sign((moodLeft > 0 ? 1 : 0) - moodK) * Math.min(Math.abs((moodLeft > 0 ? 1 : 0) - moodK), dt * MOOD_EASE);
    const k = moodK, own = 1 - k;                         // (the mood's share of the face, and its own resting face's)
    const lid = Math.max(0.06, (p.eyes.lid * own + mood.lid * k) * pose.lid), smile = Math.min(1, p.eyes.smile * own + mood.smile * k + pose.smile);
    const tilt = p.eyes.tilt * own + mood.tilt * k;
    const [wantX, wantY] = mood.roll ? [0.9 * Math.cos(clock * ROLL), 0.9 * Math.sin(clock * ROLL)] : mood.look;
    const restX = p.eyes.look[0] * own + wantX * k, restY = p.eyes.look[1] * own + wantY * k, lookX = restX + (pose.lookX - restX) * pose.looking, lookY = restY + (pose.lookY - restY) * pose.looking;
    for (const { group, home, pills } of pillGroups) {
      group.scale.y = Math.min(1.25, lid * (1 - 0.35 * smile)) * blink;
      group.position.set(home.x + lookX * LOOK.x, home.y + lookY * LOOK.y + 0.04 * smile, home.z);
      for (const pill of pills) {
        pill.mesh.rotation.z = pill.turn - pill.side * tilt;
        pill.mesh.scale.x = 1 - 0.9 * Math.max(0, pose.wink * pill.side);
      }
    }
    for (const screen of screens) {
      const gaze = screen.userData.gaze, turning = free && dt > 0 && !pose.looking;
      screen.userData.face.set(lid, smile, pose.wink);
      gaze.set(Math.max(-1, Math.min(1, lookX + (turning ? gaze.x : 0))), Math.max(-1, Math.min(1, lookY + (turning ? gaze.y : 0))));
    }
  }

  return /** @satisfies {Sealed} */ ({
    /** Its personality now. */
    get key() { return key; },
    /** The move playing now ('' while it stands as it is). */
    get moving() { return name; },
    /**
     * A new personality (he picked one): its face at once; answer = it answers in character – its move, or with calm
     * motion only its line.
     * @param {string} next
     * @param {boolean} [answer]
     * @param {boolean} [calm]
     */
    set(next, answer = true, calm = false) {
      key = next; p = PERSONALITIES[key]; quiet = 0; due = p.idle.wait;
      if (!answer) return;
      if (calm) play(p.voice.sound, 0.75, p.voice.pitch);
      else begin(p.answer, true);
    },
    /** Its bow, in its own way (its personality's) – with calm motion, none. @param {boolean} [calm] */
    bow(calm = false) { if (!calm) begin(p.bow.move, true); },
    /**
     * Play move `name` (one of MOVES: the ring asks for its entrance pose and its taunt) – with calm motion, none.
     * @param {string} name
     * @param {boolean} [calm]
     */
    act(name, calm = false) { if (!calm && MOVES[name]) begin(name, true); },
    /** Stop the move playing now (he tapped past a swig): it eases back to rest in a blink. */
    stop,
    /**
     * Show mood `name` (one of MOODS) on its face for `seconds`, then its own face again (calm motion too: a face is no
     * motion).
     * @param {string} name
     * @param {number} seconds
     */
    mood(name, seconds) { mood = MOODS[name]; moodLeft = seconds; },
    /**
     * Every frame: dt = seconds; idle = it may move by itself now (nobody touches anything, nothing else needs his eyes);
     * calm = motion is calm (no moves at all); eye = the camera's place in the world (to turn away from it).
     * @param {number} dt
     * @param {boolean} idle
     * @param {boolean} calm
     * @param {Vector3} eye
     */
    update(dt, idle, calm, eye) {
      if (free) {                                        // the hall: about the main body, the way it faces (its yaw)
        pivot.copy(main.position);
        ahead.set(0, 0, 1).applyQuaternion(main.quaternion);
        facing.setFromAxisAngle(UP, Math.atan2(ahead.x, ahead.z));
      } else pivot.copy(rest);
      if (seen !== touches) { seen = touches; touch(); }
      if (calm || (!idle && name && !asked)) stop();
      if (!idle || calm) { quiet = 0; due = p.idle.wait; }
      else if (!name && (quiet += dt) >= due) { begin(p.idle.move, false); quiet = 0; due = p.idle.every; }
      if (name && moveT === 0) away = awayFrom(eye);
      advance(dt);
      place();
      face(dt);
    },
  });
}
