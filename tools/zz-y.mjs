import '../src/parts/index.js';
import { buildRobot } from '../src/parts/build.js';
import { starterRobot } from '../src/parts/starter.js';
import { robotBox } from '../src/sim/robot.js';
const s = starterRobot();
const b = buildRobot({ ...s, parts: [...s.parts, { n: 7, part: 'cape', on: [2, 'back'], turn: 0 }] }, () => {});
console.log('box', JSON.stringify(robotBox(b)));
for (const body of b.bodies) for (const c of body.colliders) {
  const m = body.frame.clone().multiply(c.matrix); const e = m.elements;
  console.log(body.key, c.type, JSON.stringify(c.size ?? [c.r, c.h]), e[12].toFixed(2), e[13].toFixed(2), e[14].toFixed(2));
}
const cape = b.group.getObjectByName('cape'); cape.updateWorldMatrix(true, false);
console.log('cape at', cape.matrixWorld.elements.slice(12, 15).map(n => n.toFixed(2)));
import { Vector3, Matrix4 } from 'three/webgpu';
import { boneWay, across, BONES, DRAPE } from '../src/gfx/drape.js';
import { insideRobot } from '../src/parts/wires.js';
const place = cape.matrixWorld, down = new Vector3(0, -1, 0).transformDirection(place.clone().invert());
console.log('down local', down.toArray().map(n => n.toFixed(2)));
const joint = new Vector3(), way = new Vector3(), at = new Vector3(), side = new Vector3();
for (const [k, push] of [[0, 0.3], [1, 3], [2, 3], [3, 3]].entries ? [[0, 0.3], [1, 3], [2, 3], [3, 3]] : []) {
  boneWay(down, push, way);
  for (const f of [0.5, 1, 1.5]) for (const x of [-1.2, 0, 1.2]) {
    at.copy(joint).addScaledVector(way, 0.65 * f).add(across(way, x, side)).applyMatrix4(place);
    if (insideRobot(b, at, DRAPE.room) || at.y < 0.15) console.log('bone', k, 'f', f, 'x', x, 'at', at.toArray().map(n => n.toFixed(2)).join(','));
  }
  joint.addScaledVector(way, 0.65);
}
