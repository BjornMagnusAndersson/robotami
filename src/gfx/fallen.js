// @ts-check
/* ---------------------------------------------------------------
   Parts knocked off a robot in a fight, as drawn. A part bolted on (src/sim/robot.js drop) becomes a loose piece in the
   physics, but in the picture it is still a group inside its robot's body node (the skinned batches use it as a bone).
   So it is drawn where its loose piece lies by working out, every time the robot's nodes have been placed, where it has
   to be inside that node to stand where the piece stands. Whatever moves the nodes (the live fight, the replay, the
   photo's hop) must call `place` afterwards, or the part rides along with its robot like a part still bolted on.
   --------------------------------------------------------------- */
import { Matrix4, Quaternion, Vector3 } from 'three/webgpu';
import { pieceOf } from '../parts/build.js';

/**
 * The memory of where each part's drawn group sat on its robot before it came off (to put it back). Returns
 * { place(built, debris), mend() }.
 */
export function createFallen() {
  const lying = new Map(), lie = new Matrix4(), into = new Matrix4(), at = new Vector3(), turn = new Quaternion(), ONE = new Vector3(1, 1, 1);
  return {
    /**
     * Draw every part of the robot `built` that came off (debris: { n (the part), body (its loose piece) }, the robot's
     * own list) where its loose piece lies now: its shapes sat on the body that carried them as the piece did when it came
     * off. Call it after the robot's body nodes are placed.
     * @param {Built} built
     * @param {{ n: number, body: any }[]} debris
     */
    place(built, debris) {
      for (const d of debris) {
        const part = built.parts.find(p => p.n === d.n), piece = part && pieceOf(built, part);
        if (!piece) continue;
        if (!lying.has(piece)) lying.set(piece, piece.matrix.clone());
        const t = d.body.translation(), r = d.body.rotation();
        lie.compose(at.set(t.x, t.y, t.z), turn.set(r.x, r.y, r.z, r.w), ONE);
        piece.parent.updateWorldMatrix(true, false);
        into.copy(piece.parent.matrixWorld).invert().multiply(lie).multiply(lying.get(piece));
        into.decompose(piece.position, piece.quaternion, piece.scale);
      }
    },
    /** Every part that came off goes back on its robot, as drawn. */
    mend() {
      for (const [piece, was] of lying) was.decompose(piece.position, piece.quaternion, piece.scale);
      lying.clear();
    },
  };
}
