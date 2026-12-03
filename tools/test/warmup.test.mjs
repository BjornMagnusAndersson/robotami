/* Unit tests for the renderer's line and its warm-up helpers (src/gfx/line.js), with stand-ins for the renderer:
   jobs take turns; everything() counts hidden, inside-hidden, loose and unseen things in for the moment of the listing
   only; warm() points the renderer at its picture (with a depth buffer) and back, and a frame drawn meanwhile draws
   from the renderer's own state; settle() draws again until a drawing needed no new program, and leaves the
   renderer's own way of making programs as it was. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Scene, Group, Mesh, BoxGeometry, MeshBasicNodeMaterial } from 'three/webgpu';
import { inTurn, everything, warm, plainly, settle } from '../../src/gfx/line.js';

/** A small mesh. */
const box = () => new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicNodeMaterial());

/** A stand-in renderer: its picture, outputs, context and depth/stencil switches, and a backend that makes programs. */
function fakeRenderer({ webgpu = true } = {}) {
  const r = {
    target: null, outputs: null, contextNode: 'own context', depth: false, stencil: false,
    getRenderTarget() { return r.target; },
    setRenderTarget(t) { r.target = t; },
    getMRT() { return r.outputs; },
    setMRT(m) { r.outputs = m; },
    backend: { isWebGPUBackend: webgpu, made: [], createRenderPipeline(object, promises) { r.backend.made.push({ object, promises }); } },
  };
  return r;
}

test('jobs in the line run one at a time, in the order asked, also after one fails', async () => {
  const log = [];
  /** A job that takes a while, logging when it starts and ends. */
  const job = (name, ms, fail = false) => async () => {
    log.push(`${name}+`);
    await new Promise(done => setTimeout(done, ms));
    log.push(`${name}-`);
    if (fail) throw new Error(name);
  };
  const a = inTurn(job('a', 20, true)), b = inTurn(job('b', 1)), c = inTurn(() => 'c');
  await assert.rejects(a);
  assert.equal(await c, 'c');
  await b;
  assert.deepEqual(log, ['a+', 'a-', 'b+', 'b-']);
});

test('everything() counts hidden, inside-hidden, loose and unseen things in while listing, then puts all back', () => {
  const scene = new Scene(), crate = box(), piece = new Group(), light = box(), gift = box(), far = box();
  crate.visible = false;                                // hidden itself
  piece.visible = false;                                // a light inside a hidden piece
  piece.add(light);
  scene.add(crate, piece, far);
  const during = everything(scene, [crate, light, gift], () => ({
    shown: [crate.visible, piece.visible, light.visible],
    gift: gift.parent === scene,
    culled: [far, crate, light, gift].some(o => o.frustumCulled),
  }));
  assert.deepEqual(during, { shown: [true, true, true], gift: true, culled: false });
  assert.deepEqual([crate.visible, piece.visible, light.visible], [false, false, true]);
  assert.equal(gift.parent, null);
  assert.ok([far, crate, light].every(o => o.frustumCulled));
});

test('everything() puts all back when the listing fails', () => {
  const scene = new Scene(), crate = box(), gift = box();
  crate.visible = false;
  scene.add(crate);
  assert.throws(() => everything(scene, [crate, gift], () => { throw new Error('no'); }));
  assert.equal(crate.visible, false);
  assert.equal(gift.parent, null);
  assert.equal(crate.frustumCulled, true);
});

test('warm() compiles for its picture with its depth buffer, and frames drawn meanwhile draw plainly', async () => {
  const r = fakeRenderer(), picture = { depthBuffer: true, stencilBuffer: false };
  let finish, seen = null;
  const compiling = warm(r, picture, () => {
    seen = { depth: r.depth, stencil: r.stencil };
    r.setRenderTarget(picture);
    r.setMRT('pass outputs');
    r.contextNode = 'pass context';
    return new Promise(done => { finish = done; });
  });
  assert.deepEqual(seen, { depth: true, stencil: false });
  assert.equal(r.depth, false, 'the depth switch is the renderer\'s own again as soon as the compile has listed its work');
  let frame = null;
  plainly(r, () => { frame = { target: r.target, outputs: r.outputs, context: r.contextNode }; });
  assert.deepEqual(frame, { target: null, outputs: null, context: 'own context' });
  assert.deepEqual([r.target, r.outputs, r.contextNode], [picture, 'pass outputs', 'pass context'], 'the compile goes on where it was');
  finish();
  await compiling;
  assert.deepEqual([r.target, r.outputs, r.contextNode], [null, null, 'own context']);
  plainly(r, () => { frame = r.target; });
  assert.equal(frame, null);
});

test('settle() draws until a drawing needs no new program; the programs are built on the side', async () => {
  const r = fakeRenderer(), own = r.backend.createRenderPipeline, ready = new Set();
  const draws = [];
  // a drawing of three things, where the third only shows up once the first two are ready (an effect reading a pass)
  await settle(r, () => {
    const wanted = ready.has('a') && ready.has('b') ? ['a', 'b', 'c'] : ['a', 'b'];
    const drawn = [];
    for (const name of wanted) {
      if (ready.has(name)) { drawn.push(name); continue; }
      r.backend.createRenderPipeline(name, null);
      const handed = r.backend.made.at(-1).promises;
      assert.ok(Array.isArray(handed), 'a list was handed in: built on the side');
      handed.push(Promise.resolve().then(() => ready.add(name)));
    }
    draws.push(drawn);
  });
  assert.deepEqual(draws, [[], ['a', 'b'], ['a', 'b', 'c']]);
  assert.equal(r.backend.createRenderPipeline, own, 'the renderer makes programs its own way again');
});

test('settle() on WebGL 2: programs built while the page waits (Safari 16) are built after the drawing, a frame between slow ones', async () => {
  const r = fakeRenderer({ webgpu: false }), ready = new Set(), log = [];
  globalThis.requestAnimationFrame = done => setTimeout(() => { log.push('frame'); done(); }, 1);
  r.backend.createRenderPipeline = name => {        // three.js on Safari 16: the program is linked on the spot (here 20 ms)
    for (const end = performance.now() + 20; performance.now() < end;);
    log.push(name);
    ready.add(name);
  };
  const draws = [], steps = [];
  await settle(r, () => {
    const wanted = ready.has('a') && ready.has('b') ? ['a', 'b', 'c'] : ['a', 'b'];
    for (const name of wanted) if (!ready.has(name)) r.backend.createRenderPipeline(name, null);
    draws.push(wanted.filter(name => ready.has(name)));
  }, k => steps.push(k));
  delete globalThis.requestAnimationFrame;
  assert.deepEqual(draws, [[], ['a', 'b'], ['a', 'b', 'c']], 'nothing is built inside a drawing: what was asked for shows in the next');
  assert.deepEqual(log, ['a', 'frame', 'b', 'c'], 'the page gets a frame between two slow builds');
  assert.ok(steps.length === 3 && steps.every((k, i) => k > (steps[i - 1] ?? 0) && k < 1), `the bar moves with each program (${steps})`);
});
