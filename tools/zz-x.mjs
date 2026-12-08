import '../src/parts/index.js';
import { buildRobot } from '../src/parts/build.js';
import { starterRobot } from '../src/parts/starter.js';
import { BUILDS } from './builds.mjs';
const dress = (robot, extra) => ({ ...robot, parts: [...robot.parts, ...extra] });
const s = starterRobot();
const cases = {
  starterCape: dress(s, [{ n: 7, part: 'cape', on: [2, 'back'], turn: 0 }]),
  starterShort: dress(s, [{ n: 7, part: 'cape-short', on: [2, 'back'], turn: 0 }]),
  starterBand: dress(s, [{ n: 7, part: 'mask-band', on: [2, 'front'], turn: 0 }]),
  starterHood: dress(s, [{ n: 7, part: 'mask-hood', on: [2, 'front'], turn: 0 }]),
  starterVisor: dress(s, [{ n: 7, part: 'mask-visor', on: [2, 'front'], turn: 0 }]),
  capeTop: dress(s, [{ n: 7, part: 'cape', on: [1, 'front'], turn: 0 }]),
  capeTurn: dress(s, [{ n: 7, part: 'cape', on: [2, 'back'], turn: 1 }]),
  capeOnTop: { id: 'x', v: 1, name: '', wires: [], parts: [{ n: 1, part: 'chassis-plate' }, { n: 2, part: 'cape', on: [1, 'top'], turn: 0 }] },
};
for (const [name, r] of Object.entries(cases)) {
  const b = buildRobot(r, (c, d, e) => console.log('REPORT', c, d, e?.message));
  const p = b.parts.find(p => p.n === 7 || p.def.id === 'cape');
  const pushes = []; b.group.traverse(o => { if (o.userData.pushes) pushes.push(o.userData.pushes.map(n => n.toArray().map(q => q.toFixed(2)).join('|')).join('  ')); });
  console.log(name, 'spacer', JSON.stringify(p.spacer), 'push', [...new Set(pushes)].join(','));
}
