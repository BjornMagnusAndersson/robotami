/* ---------------------------------------------------------------
   Wiring mode ("Víra"): laying and pulling power wires by hand.
   - The "Víra" button opens it (one mode at a time, see modes.js).
     The robot turns into a see-through hologram and the turntable
     stops, so every port and cable can be seen: gold ports give power
     (sources), cyan ports take it (parts that use power). A ring on
     the screen marks each port – a big target for a finger.
   - Lay a wire: drag from a port; a cable follows the finger, its plug
     floating a little above it, and snaps onto a port of the other
     colour when it comes near. Let go there: the wire is laid, it
     zaps, the gold pulse runs and the part lights up. Or tap one port,
     then the other. Two ports of the same colour: Hannes explains.
   - Pull a wire out: tap its cable or its plug, then "Taka úr
     sambandi" – or grab the plug and drag it off (dropped on another
     cyan port, the wire moves there).
   - Every change goes through the workbench (src/workshop/bench.js):
     saved, undoable, the robot built again.
   In the whole workshop (any mode) the cables are drawn on the robot,
   and a part that needs power but has no wire blinks amber at its
   port; when wiring opens, Hannes points at the first such part – or,
   when the robot has no power source at all (nothing to wire from),
   says a battery goes on first, pointing at "Búið" (the way out to
   the build screen, which then opens on the Rafmagn tab) – or, with
   nothing missing, says all is plugged in (KID-REVIEW #15).
   A wire that comes with a change (a new part plugs itself in,
   src/workshop/edit.js plugIn) lays itself once the assembly show is
   over: its cable grows from the battery to the part, then it zaps.
   A side of wheels is one plug (src/parts/drive.js): one ring, on the
   side's plug wheel, and its other wheels are joined to that one by the
   Y-cable the game fits (they get a small marker, no ring). One wire
   laid there feeds the whole side – every wheel of it flares up – and
   pulling it out stops them all.
   In a lesson (the gate, src/learn/allow.js) only the ports of the
   wire its step lays are awake – the other rings sleep – and wires
   can't be pulled out.
   The page shows the robot's wire count (#wires[data-wires]) and each
   port ring's part, kind, plug count and the parts a plug there feeds
   (data-n, data-kind, data-wired, data-group).
   Styles in wires.css.
   --------------------------------------------------------------- */
import { Box3, Plane, Raycaster, Vector2, Vector3 } from 'three/webgpu';
import { uniform } from 'three/tsl';
import { T } from '../text/is.js';
import { iconSvg } from './icons.js';
import { play } from '../core/sound.js';
import { feel } from '../core/feel.js';
import { addWire, removeWire } from '../workshop/edit.js';
import { partOf, partBox } from '../workshop/select.js';
import { createWires, createLooseCable, setCableLit } from '../gfx/cable.js';
import { createPorts } from '../gfx/ports.js';
import { hologram } from '../gfx/holo.js';
import { createBurst } from '../gfx/burst.js';
import { span } from '../parts/wires.js';
import { smooth } from '../core/ease.js';
import { poweredParts, needsPower, needsBattery } from '../sim/power.js';
import { matesOf } from '../parts/drive.js';
import { pointAt } from './hannes.js';
import { allow } from '../learn/allow.js';

const TAP_PX = 12, TAP_MS = 500;       // a finger that moves less and lifts sooner than this tapped
const HIT = 48;                        // a finger this close (pixels) to a port's middle is on it (its ring is 96 wide)
const SNAP = 70;                       // a plug carried this close to a port of the other colour snaps on
const FLOAT = 56;                      // a carried plug floats this far above the finger (pixels)
const FILL = 0.75;                     // wiring brings the camera closer until the robot fills this much of the screen
const GROW = 0.7;                      // seconds a cable that came with a new part takes to lay itself
const SPARKS = { count: 30, life: 0.5, stagger: 0.05, speed: 6, drag: 1.4, gravity: 12, size: [0.45, 0.1], colours: [0xffd27a, 0xfff2c4], glow: true };
// what Hannes says about a part that has no wire, by the kind of power it uses
const NEED = { motor: 'needWireWheels', servo: 'needWireArm', claw: 'needWireClaw' };
const UP = new Vector3(0, 1, 0);

/**
 * Build wiring mode and wire it up. bench: the workbench; shop: the shop scene (turn, assembling, scene); camera and
 * orbit: the shop's camera and its control; hannes: the helper; modes: one mode at a time (modes.js); row: the
 * workshop's button row (the "Víra" button goes just before "Mála"). Returns { explain(), later(), update(dt) }: call update every frame in the
 * workshop. (It closes through modes, like every workshop mode.)
 */
export function createWiring({ bench, shop, camera, orbit, hannes, modes, row }) {
  const openButton = Object.assign(document.createElement('button'), { id: 'wireOpen' });
  openButton.dataset.allow = 'wires';
  row.querySelector('#paintOpen').before(openButton);
  const layer = Object.assign(document.createElement('div'), { id: 'wires', hidden: true });
  const unplug = Object.assign(document.createElement('button'), { id: 'unplug', hidden: true, innerHTML: iconSvg('unplug') + T.unplug });
  document.getElementById('stage').after(layer);        // over the 3D view, under Hannes and every button
  layer.after(unplug);                                  // "Taka úr sambandi" is a sibling, not in the layer: it lies over every button (wires.css), so none at the edge can hide it
  const canvas = document.querySelector('#stage canvas');

  // the hologram the robot turns into while wiring; `flash` lights up a part that has just got power
  const flash = uniform(0), flashAt = uniform(new Vector3()), flashReach = uniform(1);
  const see = hologram(flash, flashAt, flashReach, 0.45);
  const sparks = createBurst({ at: new Vector3(), ...SPARKS });
  shop.scene.add(sparks.sprite);

  let open = false;
  let cables = null, ports = null;     // the robot's cables and port markers as drawn now (made again with the robot)
  let rings = [];                      // per port a plug goes into: { n, kind, el, pos, dir (robot space), x, y (screen), seen, asleep }
  let chosen = null;                   // the ring tapped first (tap-tap), or null
  let picked = null;                   // the plug whose "Taka úr sambandi" button shows: { from, to, i (its cable) }, or null
  let press = null;                    // a finger down on a ring: { ring, x, y }
  let drag = null;                     // a cable being laid: { start (ring), want ('in'/'out'), wire (a plug picked up: { from, to }), cable, target }
  let touch = null;                    // a finger down on the 3D view: { x, y, time }
  let drawn = true;                    // the cables and markers can be seen (not during an assembly show)
  let praised = false;                 // Hannes has cheered the first wire
  let laid = [];                       // the cables of the robot as drawn now, as 'p from:to' (a plug) or 'y from:to' (a Y-cable link)
  let growing = null;                  // the cables laying themselves after the assembly show: { list (cable numbers), k (0–1) }, or null
  const kept = new Map();              // while the robot is a hologram: each part mesh's own material and shadow
  const at = new Vector3(), box = new Box3(), side = new Box3(), finger = new Vector2(), ray = new Raycaster(), plane = new Plane();

  /** The plug cables of the robot on the pad (cable i = plug i: { from, to, members, wires }, see src/gfx/cable.js). */
  const plugs = () => cables.cables.slice(0, cables.plugs);

  /** The number of the newest plug into part n's port, or -1 when none is in. */
  const plugInto = n => plugs().findLastIndex(c => c.to === n);

  /** The numbers of the parts that need power and get none (no wire from a source reaches them). */
  function unwired() {
    const powered = poweredParts(bench.built.robot);
    return new Set(bench.built.parts.filter(p => needsPower(p.def) && !powered.has(p.n)).map(p => p.n));
  }

  /**
   * Turn the robot's parts into the hologram (on) or give them their own paint back: the batches that draw it and its
   * parts' own meshes (src/parts/build.js); cables and port markers stay as they are.
   */
  function xray(on) {
    if (on) {
      const { group, batches } = bench.built;
      group.traverse(o => {
        if (!o.isMesh || (partOf(o) === null && !batches.includes(o))) return;
        kept.set(o, [o.material, o.castShadow]);
        o.material = see;
        o.castShadow = false;
      });
    } else {
      for (const [o, [material, shadow]] of kept) { o.material = material; o.castShadow = shadow; }
      kept.clear();
    }
  }

  /**
   * The robot on the pad was built (at the start, or again after a change – why, see bench.onChange): draw its cables
   * and port markers, make the port rings, and – while wiring – the hologram again. Wires that came with parts the
   * assembly show is bringing in (a part that plugged itself in) lay themselves once the show is over.
   * @param {Built} built
   * @param {Rebuilt} [why]
   */
  function dress(built, why) {
    kept.clear();
    cables = createWires(built);
    ports = createPorts(built);
    const keys = cables.cables.map(c => `${c.link ? 'y' : 'p'} ${c.from}:${c.to}`);
    const fresh = why === 'change' && shop.assembling ? keys.flatMap((key, i) => (laid.includes(key) ? [] : [i])) : [];
    laid = keys;
    growing = fresh.length ? { list: fresh, k: 0 } : null;
    const missing = unwired();
    drawn = !shop.assembling;
    cables.show(drawn); ports.show(drawn);
    layer.dataset.wires = built.robot.wires.length;
    for (const r of rings) r.el.remove();
    rings = ports.list.map(({ n, kind, members }) => {
      const part = built.parts.find(p => p.n === n);
      const el = Object.assign(document.createElement('button'), { className: 'w-port', hidden: true });
      Object.assign(el.dataset, { n, kind, group: members.join(' '), wired: plugs().filter(c => c[kind === 'out' ? 'from' : 'to'] === n).length });
      el.setAttribute('aria-label', `${T.parts[part.def.id] ?? ''} – ${kind === 'out' ? T.portOut : T.portIn}`);
      el.classList.toggle('dead', missing.has(n));
      layer.append(el);
      const ring = {
        n, kind, el, x: 0, y: 0, seen: false, asleep: false,
        pos: part.port.pos, dir: part.port.dir,
      };
      place(ring);                       // on its port at once: the next frame may be slow, and a finger may come first
      return ring;
    });
    // the ring chosen first (tap-tap) and a finger already down on a ring carry over to the new rings of the same ports
    // (a port that is gone lets go of them)
    if (chosen) chosen = again(chosen);
    if (press) { const ring = again(press.ring); press = ring && { ...press, ring }; }
    chosen?.el.classList.add('chosen');
    pick(-1);
    wake();
    if (open) xray(true);
  }

  /** Each port ring sleeps or wakes as the lesson gate says (a sleeping ring is out and deaf); a chosen ring that sleeps now is let go. */
  function wake() {
    ports.set(open, unwired(), allow.port);
    for (const r of rings) {
      r.asleep = !allow.port(r.n, r.kind);
      r.el.classList.toggle('asleep', r.asleep);
    }
    if (chosen?.asleep) choose(null);
    if (!allow.unplug) pick(-1);
  }

  /** The ring of the same port as ring r among the rings made now (after the robot was built again), or null. */
  const again = r => rings.find(q => q.n === r.n && q.kind === r.kind) ?? null;

  /** Put ring r over its port where it is on the screen now (hidden while the port is behind the camera). */
  function place(r) {
    ports.point(r.n, at).project(camera);
    const seen = at.z < 1, x = Math.round((at.x + 1) / 2 * innerWidth), y = Math.round((1 - at.y) / 2 * innerHeight);
    if (seen !== r.seen) { r.seen = seen; r.el.hidden = !seen; }
    if (x !== r.x || y !== r.y) { r.x = x; r.y = y; r.el.style.transform = `translate(${x}px, ${y}px)`; }
  }

  /** Show the "Taka úr sambandi" button for plug i (or take it away: -1). */
  function pick(i) {
    picked = i < 0 ? null : { from: plugs()[i].from, to: plugs()[i].to, i };
    unplug.hidden = !picked;
  }

  /** Choose a ring for tap-tap (or none: null): it glows, and the rings it can be wired to call. */
  function choose(ring) {
    chosen?.el.classList.remove('chosen');
    chosen = ring;
    chosen?.el.classList.add('chosen');
    layer.dataset.want = ring ? other(ring.kind) : '';
  }

  /** The other kind of port: power out ↔ power in. */
  const other = kind => (kind === 'out' ? 'in' : 'out');

  /** The ring nearest to screen point (x, y) within `reach` pixels – of one kind only, if given – or null. */
  function ringAt(x, y, reach, kind) {
    let best = null, near = reach;
    for (const r of rings) {
      const d = Math.hypot(r.x - x, r.y - y);
      if (r.seen && !r.asleep && d < near && (!kind || r.kind === kind)) { best = r; near = d; }
    }
    return best;
  }

  /**
   * Lay a wire between two rings (one gold, one cyan; in either order) – in a lesson only the wire its step lays.
   * Returns true when a new wire was laid: then it zaps, sparks fly at the plug, the part lights up and – the first
   * time – Hannes cheers.
   */
  function connect(a, b) {
    const [source, part] = a.kind === 'out' ? [a, b] : [b, a];
    const next = addWire(bench.robot, source.n, part.n);
    if (next === bench.robot || !allow.wire(source.n, part.n)) return false;
    bench.change(next);
    feel('zap');
    lightUp(part.n);
    if (!praised) hannes.say('success', 'powerBack', { icon: 'plug' });
    praised = true;
    return true;
  }

  /** Part n has just got power: sparks at its plug, and its hologram flares up for a moment – a whole side of wheels at once. */
  function lightUp(n) {
    side.makeEmpty();
    for (const m of matesOf(bench.built.robot, n)) side.union(partBox(bench.built.group, m, box));
    side.applyMatrix4(bench.built.group.matrixWorld);
    flashAt.value.copy(side.getCenter(at));
    flashReach.value = side.getSize(at).length() / 2 + 0.3;
    flash.value = 1;
    sparks.sprite.position.copy(ports.point(n, at));
    sparks.fire();
  }

  /** The cables that came with a new part grow dt seconds further from the battery; once there, the part zaps on. */
  function layItself(dt) {
    growing.k = Math.min(1, growing.k + dt / GROW);
    for (const i of growing.list) cables.grow(i, smooth(growing.k));
    if (growing.k < 1) return;
    lightUp(cables.cables[growing.list[0]].to);
    feel('zap');
    growing = null;
  }

  /** A tap on two ports of the same colour, or a plug let go on one: Hannes explains how wires go. */
  const sameKind = () => { play('beep'); hannes.say('tip', 'wireSame', { icon: 'plug' }); };

  /** A tap on a ring: the first of two (tap-tap), the second (lay a wire), or the same again (let go of it). */
  function tapRing(ring) {
    if (chosen === ring) { choose(null); pick(-1); play('beep'); return; }
    if (chosen && chosen.kind !== ring.kind) {
      const from = chosen;
      choose(null);
      if (!connect(from, ring)) play('beep');
      return;
    }
    if (chosen) { choose(null); sameKind(); return; }
    choose(ring);
    play('beep');
    // a cyan port with a plug in it: the newest of its plugs can be pulled out (when wires may be pulled out)
    pick(ring.kind === 'in' && allow.unplug ? plugInto(ring.n) : -1);
  }

  /** Where screen point (x, y) is in the robot's space, on the flat sheet facing the camera through robot-space point p. */
  function onSheet(x, y, p, out) {
    finger.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2);
    ray.setFromCamera(finger, camera);
    const group = bench.built.group;
    plane.setFromNormalAndCoplanarPoint(camera.getWorldDirection(out), group.localToWorld(at.copy(p)));
    return ray.ray.intersectPlane(plane, out) ? group.worldToLocal(out) : out.copy(p);
  }

  /** Start laying a cable from a ring (or, from a cyan ring with a plug in it, pick that plug up – when wires may be pulled out). */
  function startDrag(ring) {
    choose(null);
    const i = ring.kind === 'in' && allow.unplug ? plugInto(ring.n) : -1, plugged = i < 0 ? null : plugs()[i];
    const start = plugged ? rings.find(r => r.n === plugged.from && r.kind === 'out') : ring;
    const cable = createLooseCable();
    bench.built.group.add(cable.group);
    if (plugged) cables.show(false, i);
    drag = { start, want: other(start.kind), wire: plugged && { from: plugged.from, to: plugged.to }, cable, target: null };
    layer.dataset.want = drag.want;
    pick(-1);
    play('blip');
  }

  /** Move the cable being laid: its plug floats over the finger, or snaps onto a port of the other colour nearby. */
  function moveDrag(x, y) {
    const target = ringAt(x, y - FLOAT, SNAP, drag.want);
    if (target !== drag.target) {
      drag.target?.el.classList.remove('target');
      target?.el.classList.add('target');
      if (target) play('blip', 0.5);
      drag.target = target;
    }
    const { start } = drag;
    const points = target ? span(start.pos, start.dir, target.pos, target.dir) : span(start.pos, start.dir, onSheet(x, y - FLOAT, start.pos, new Vector3()), UP);
    drag.cable.set(points, !!target);
  }

  /**
   * The cable being laid is let go at screen point (x, y) (dropped = false: the finger was interrupted): lay the wire,
   * move or pull out a plug that was picked up – or, let go on a port of its own colour, Hannes explains.
   */
  function endDrag(dropped, x, y) {
    const { start, wire, cable, target } = drag;
    drag = null;
    cable.dispose();
    target?.el.classList.remove('target');
    layer.dataset.want = '';
    if (!dropped || (wire && target?.n === wire.to)) { cables.show(true); return; }   // interrupted, or put back where it was
    if (wire) {                                    // a plug picked up and let go: plugged in elsewhere, or pulled out
      const out = removeWire(bench.robot, wire.from, wire.to);
      bench.change(target ? addWire(out, wire.from, target.n) : out);
      if (target) { feel('zap'); lightUp(target.n); } else feel('pop');
      return;
    }
    if (target) { if (!connect(start, target)) play('beep'); return; }
    const same = ringAt(x, y - FLOAT, SNAP, start.kind);
    if (same && same !== start) sameKind();
  }

  /** How much of the screen the robot covers from where the camera is now: the larger of its width and height shares (0–1). */
  function cover() {
    box.setFromObject(bench.built.group);
    const x = [1, -1], y = [1, -1];                // the lowest and highest corner seen, across and up (-1 … 1)
    for (let i = 0; i < 8; i++) {
      at.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).project(camera);
      x[0] = Math.min(x[0], at.x); x[1] = Math.max(x[1], at.x); y[0] = Math.min(y[0], at.y); y[1] = Math.max(y[1], at.y);
    }
    return Math.max(x[1] - x[0], y[1] - y[0]) / 2;
  }

  /** Open or close wiring mode. */
  function setOpen(on) {
    if (on === open) return;
    open = on;
    if (on) modes.opened('wires', () => setOpen(false)); else modes.closed('wires');
    layer.hidden = !on;
    openButton.innerHTML = on ? iconSvg('done') + T.paintDone : iconSvg('plug') + T.wires;
    openButton.setAttribute('aria-pressed', on);
    shop.turn(!on);
    xray(on);
    setCableLit(on);
    ports.set(on, unwired(), allow.port);
    choose(null);
    pick(-1);
    if (!on) { if (drag) endDrag(false, 0, 0); return; }
    // come closer, so the ports are big enough for a finger – until the robot fills FILL of the screen
    const target = orbit.controls.target, away = camera.position.distanceTo(target);
    const closer = Math.max(cover() / FILL, orbit.controls.minDistance / away);
    if (closer < 0.95) orbit.zoomTo(away * closer);
    // Hannes says what is missing – or that nothing is
    const said = explain();
    hannes.say(said.level, said.key, said);
  }

  /** What Hannes says in wiring mode: what is missing for the robot's power (missingNow), or that everything is plugged in. */
  const explain = () => missingNow() ?? { level: 'success', key: 'allWired', icon: 'done' };

  /**
   * What is missing for the robot's power, as Hannes says it (pointing at where to fix it), or null when nothing is:
   * no power source at all → put a battery on (his line runs to "Búið", the way out to the build screen); else the first part without a wire
   * (his line runs to its port).
   * @returns {Said | null}
   */
  function missingNow() {
    if (needsBattery(bench.built.robot)) return { level: 'tip', key: 'goalBattery', icon: 'battery', target: pointAt(openButton) };
    const missing = unwired(), first = rings.find(r => missing.has(r.n))?.n;
    if (first === undefined) return null;
    /** Where the port of that part is on the screen now (its ring), or null while it can't be seen or has a wire. */
    const there = out => { const r = rings.find(q => q.n === first && q.kind === 'in'); return r?.seen && r.el.classList.contains('dead') ? Object.assign(out, { x: r.x, y: r.y }) : null; };
    return { level: 'tip', key: NEED[bench.built.parts.find(p => p.n === first).def.power] ?? 'needWire', icon: 'plug', target: there };
  }

  openButton.addEventListener('click', () => setOpen(!open));
  unplug.addEventListener('click', () => {
    if (!picked) return;
    const { from, to } = picked;
    choose(null);
    bench.change(removeWire(bench.robot, from, to));
    feel('pop');
  });

  // a finger on a port ring: a tap chooses it (tap-tap), a drag lays a cable (the nearest ring counts, as rings overlap)
  layer.addEventListener('pointerdown', e => {
    if (!e.isPrimary || !e.target.closest('.w-port') || drag) return;
    const ring = ringAt(e.clientX, e.clientY, HIT) ?? rings.find(r => r.el === e.target.closest('.w-port'));
    press = { ring, x: e.clientX, y: e.clientY };
  });
  addEventListener('pointermove', e => {
    if (!e.isPrimary || !open) return;
    if (press && !drag && Math.hypot(e.clientX - press.x, e.clientY - press.y) > TAP_PX) startDrag(press.ring);
    if (drag) moveDrag(e.clientX, e.clientY);
  });
  /** The finger lifted (dropped = true) or was interrupted: end the drag, or count a tap on the ring. */
  const lift = (e, dropped) => {
    if (!e.isPrimary || !press) return;
    const { ring } = press;
    press = null;
    if (drag) endDrag(dropped, e.clientX, e.clientY);
    else if (dropped && open) tapRing(ring);
  };
  addEventListener('pointerup', e => lift(e, true));
  addEventListener('pointercancel', e => lift(e, false));

  // the 3D view: a short tap on a cable (or its plug) picks its plug – on a Y-cable, the plug of its side; a tap
  // elsewhere lets go of what was chosen
  canvas.addEventListener('pointerdown', e => { touch = e.isPrimary ? { x: e.clientX, y: e.clientY, time: e.timeStamp } : null; });
  canvas.addEventListener('pointerup', e => {
    if (!open || !touch || !e.isPrimary || Math.hypot(e.clientX - touch.x, e.clientY - touch.y) > TAP_PX || e.timeStamp - touch.time > TAP_MS) return;
    finger.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2);
    ray.setFromCamera(finger, camera);
    const hit = allow.unplug ? ray.intersectObject(bench.built.group, true).find(h => wireOf(h) !== null) : null;
    const cable = hit ? cables.cables[wireOf(hit)] : null, i = !cable ? -1 : cable.link ? plugInto(cable.from) : wireOf(hit);
    choose(null);
    pick(i);
    if (i >= 0) play('beep');
  });

  bench.onChange(dress);
  allow.onChange(wake);
  dress(bench.built);
  openButton.innerHTML = iconSvg('plug') + T.wires;

  return /** @satisfies {Sealed} */ ({
    /** What Hannes says when asked in wiring mode (see explain above). */
    explain,
    /** Open wiring mode (a lesson starts there). */
    open() { if (!open) setOpen(true); },
    /** What wiring draws in the shop, also while it is hidden (made ready on the GPU ahead: main.js). */
    later: () => [...cables.objects, ...ports.objects, sparks.sprite],
    /**
     * Every frame in the workshop: hide cables and markers while an assembly show plays, then let new cables lay
     * themselves; let sparks fly; while wiring, fade the light-up, and move the port rings and the unplug button to
     * where they are on the screen.
     */
    update(dt) {
      if (drawn === shop.assembling) { drawn = !shop.assembling; cables.show(drawn); ports.show(drawn); }
      if (growing && drawn) layItself(dt);
      sparks.update(dt);
      if (!open) return;
      flash.value = Math.max(0, flash.value - dt * 1.4);
      for (const r of rings) place(r);
      if (picked) {
        cables.plugPoint(picked.i, at).project(camera);
        const x = Math.min(innerWidth - unplug.offsetWidth - 16, Math.max(16, (at.x + 1) / 2 * innerWidth + 40));
        const y = Math.min(innerHeight - unplug.offsetHeight - 16, Math.max(16, (1 - at.y) / 2 * innerHeight - unplug.offsetHeight - 40));
        unplug.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
      }
    },
  });
}

/** The number of the cable a raycast hit belongs to (its tube, a clip or its plug; see gfx/cable.js), or null. */
const wireOf = hit => hit.object.userData.wireAt?.(hit.faceIndex) ?? null;
