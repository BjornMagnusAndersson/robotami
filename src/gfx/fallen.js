// @ts-check
/* ---------------------------------------------------------------
   Parts knocked off a robot in a fight, as drawn. A part bolted on (src/sim/robot.js drop) becomes a loose piece in the
   physics, but in the picture it is still a group inside its robot's body node (the skinned batches use it as a bone).
   So it is drawn where its loose piece lies by working out where it has to be inside that node to stand where the piece
   stands. Whatever moves the robot's drawing – the physics' nodes (sync, the replay, the photo's hop) and the character
   (a taunt, a bow, the squash of a landing moves the whole group) – must be followed by `place`, or the part rides along
   with its robot like a part still bolted on. Where each piece lies is remembered here, so it stays put also while no
   bout is there to ask (the next round's world is being made), and until `mend`.
   --------------------------------------------------------------- */
import { Matrix4, Quaternion, Vector3 } from 'three/webgpu';
import { pieceOf } from '../parts/build.js';

/**
 * The memory of the parts that came off: where each one's drawn group sat on its robot (to put it back) and where its
 * loose piece lay last. Returns { note(built, debris), place(), mend(builts) }.
 */
export function createFallen() {
  /** @type {Map<import('three/webgpu').Object3D, { built: Built, was: Matrix4, lie: Matrix4 }>} */
  const lying = new Map();
  const into = new Matrix4(), at = new Vector3(), turn = new Quaternion(), ONE = new Vector3(1, 1, 1);
  return {
    /**
     * Take note of where each part of the robot `built` that came off lies now (debris: { n (the part), body (its loose
     * piece) }, the robot's own list). The first time, also how the part sat on its robot.
     * @param {Built} built
     * @param {{ n: number, body: any }[]} debris
     */
    note(built, debris) {
      for (const d of debris) {
        const part = built.parts.find(p => p.n === d.n), piece = part && pieceOf(built, part);
        if (!piece) continue;
        let entry = lying.get(piece);
        if (!entry) lying.set(piece, entry = { built, was: new Matrix4().compose(piece.position, piece.quaternion, piece.scale), lie: new Matrix4() });
        const t = d.body.translation(), r = d.body.rotation();
        entry.lie.compose(at.set(t.x, t.y, t.z), turn.set(r.x, r.y, r.z, r.w), ONE);
      }
    },
    /**
     * Draw every part noted where its loose piece lies: its place inside its robot's body node is worked out from where
     * the node is in the world now. Call it last, after everything that moves the robot's drawing. The place is set as
     * it is (a squashed robot makes a turned piece's place a skew one, which a position, turn and size cannot say).
     */
    place() {
      for (const [piece, { lie, was }] of lying) {
        piece.parent.updateWorldMatrix(true, false);
        into.copy(piece.parent.matrixWorld).invert().multiply(lie).multiply(was);
        piece.matrixAutoUpdate = false;
        piece.matrix.copy(into);
        piece.matrixWorldNeedsUpdate = true;
      }
    },
    /**
     * The parts that came off the robots `builts` (all, when none are told) go back on them, as drawn.
     * @param {Built[]} [builts]
     */
    mend(builts) {
      for (const [piece, { built, was }] of lying) {
        if (builts && !builts.includes(built)) continue;
        piece.matrixAutoUpdate = true;
        was.decompose(piece.position, piece.quaternion, piece.scale);
        lying.delete(piece);
      }
    },
  };
}
