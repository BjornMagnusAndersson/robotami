/* Unit tests for the power-port markers (src/gfx/ports.js, D-089): in wiring mode every marker shows and is drawn over
   everything, so no camera angle hides one; outside it only the blinking ones (a part without a wire) show, and the
   robot hides them like any other part of it (depth-tested) – one switch on the shared materials, no second copy. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../src/parts/index.js';
import { buildRobot } from '../../src/parts/build.js';
import { starterRobot } from '../../src/parts/starter.js';
import { createPorts } from '../../src/gfx/ports.js';

/** Every material the markers of `ports` draw with now, and whether each marker shows. */
function looks(ports) {
  const materials = new Set(), shown = [];
  for (const group of ports.objects) {
    shown.push(group.visible);
    group.traverse(o => { if (o.material) materials.add(o.material); });
  }
  return { materials: [...materials], shown };
}

test('port markers: over everything in wiring mode, hidden behind the robot outside it – the same materials', () => {
  const data = starterRobot();
  data.wires = data.wires.filter(w => w.to !== 6);           // the claw has no wire: its marker blinks
  const ports = createPorts(buildRobot(data, () => {}));
  const claw = ports.list.findIndex(p => p.n === 6);

  ports.set(false, new Set([6]));
  const outside = looks(ports);
  assert.deepEqual(outside.shown, outside.shown.map((_, i) => i === claw), 'outside wiring mode only the blinking claw port shows');
  assert.ok(outside.materials.every(m => m.depthTest), 'and the robot hides it where it is in front (depth-tested)');

  ports.set(true, new Set([6]));
  const wiring = looks(ports);
  assert.ok(wiring.shown.every(Boolean), 'in wiring mode every port shows');
  assert.ok(wiring.materials.every(m => !m.depthTest), 'drawn over everything');
  assert.deepEqual(new Set(wiring.materials), new Set(outside.materials), 'with the same materials, switched (no second copy)');

  ports.set(false, new Set([6]));
  assert.ok(looks(ports).materials.every(m => m.depthTest), 'and back behind the robot when wiring mode closes');
});
