/* ---------------------------------------------------------------
   Deliveries: the gifts that wait in the crate in the workshop
   (which gifts, and from when: src/rewards/gifts.js; the crate itself
   and its opening show: src/scenes/crate.js).
   - While a gift is waiting, the crate stands on the pad beside the robot with a
     round badge floating over it that says how many are in it. If the
     crate is outside the picture (the camera turned away), the badge
     waits at the screen's edge and the camera glides over for a look
     when Hannes points the crate out.
   - A tap on the crate or the badge opens the oldest gift: it is saved
     as opened at once (so nothing can be lost), its paints and its
     parts are unlocked, a robot it gives joins his garage, the camera
     glides over, Hannes unpacks it with a little show (a tap skips it),
     and a card says what it is, with "Prófa núna" (brings the new robot
     onto the pad; fits the new part on his robot in place of the part
     of its kind he has – his Servó, his Hjól – with what the gift
     brings along, or, when he has none, opens the build tray on it; or
     opens the paint panel on the new paint) and "Flott!".
   - Gifts he missed are all there, one after the other; nothing expires.
   The day is read from the iPad's clock here, in the UI – never in the
   simulation. It is looked at again whenever the game comes back to
   the front, so a gift arrives overnight in a game left open.
   Styles: delivery.css.
   --------------------------------------------------------------- */
import { Raycaster, Vector2, Vector3 } from 'three/webgpu';
import { T } from '../text/is.js';
import { iconSvg } from './icons.js';
import { pointAt } from './hannes.js';
import { cssNumber } from './layout.js';
import { paintChip } from './paint.js';
import { PARTS } from '../parts/registry.js';
import { READY } from '../parts/ready.js';
import { freshId } from '../workshop/garage.js';
import { createCrate, giftToken } from '../scenes/crate.js';
import { waitingGifts, openGift, dayOf, wrapped, giftRobot, giftPart, giftPaint } from '../rewards/gifts.js';
import { diary } from '../core/diary.js';
import { feel } from '../core/feel.js';
import { play } from '../core/sound.js';
import { playFanfare } from '../core/music.js';

const TAP_PX = 12, TAP_MS = 500;     // a finger that moves less and lifts sooner than this tapped
const EDGE = 64;                     // the badge stays this far (pixels) inside the screen's sides (top and bottom: delivery.css)
const GLANCE_MS = 3500;              // how long the camera looks at a crate that was outside the picture

/**
 * Build the crate, its badge and the gift card, and wire them up.
 * game: { state, persist() }; shop: the workshop (scene, cratePlace, view); camera and orbit (src/gfx/camera.js);
 * hannes: the helper; paint: the paint screen; build: the build screen; garage: the garage (a gift's robot joins it);
 * pictures: the picture maker
 * (src/workshop/pictures.js); modes: one workshop mode at a time (modes.js); prepare(object): a
 * promise that the object's materials are ready to be drawn (so a new paint doesn't stutter the show); calm(): true
 * for calm motion.
 * Returns { count, busy, remind(), update(dt) }.
 */
export function createDelivery({ game, shop, camera, orbit, hannes, paint, build, garage, pictures, modes, prepare, calm }) {
  const crate = createCrate(shop.cratePlace);
  shop.scene.add(crate.group);
  prepare(crate.group);                // hidden until a gift waits: made ready on the GPU ahead

  const badge = Object.assign(document.createElement('button'), { id: 'crateBadge', hidden: true });
  badge.dataset.allow = 'gift';                      // (asleep in a lesson: src/ui/asleep.js)
  badge.innerHTML = `${iconSvg('crate')}<b></b>`;
  const card = Object.assign(document.createElement('section'), { id: 'giftCard', className: 'panel', hidden: true });
  card.innerHTML = `<div class="g-what"><div class="g-pics"></div><p id="giftText" role="status"></p></div>
<div class="g-buttons"><button id="giftTry"></button><button id="giftOk" class="big">${iconSvg('done')}${T.giftOk}</button></div>`;
  document.getElementById('gear').before(badge, card);
  const number = badge.querySelector('b'), pics = card.querySelector('.g-pics'), text = card.querySelector('#giftText');
  const tryIt = card.querySelector('#giftTry');
  const canvas = document.querySelector('#stage canvas');

  const raycaster = new Raycaster(), spot = new Vector2(), point = new Vector3();
  const aim = crate.over(new Vector3(), 0.4);          // where the camera looks during the show: between the crate and the gift
  let waiting = [];                 // the gifts in the crate now, oldest first
  let gift = null;                  // the gift being unpacked or shown on the card
  let arrived = null;               // the robot the gift gave, as it joined his garage (null: it gave none)
  let next = null;                  // the next gift in the crate, made ready ahead of the tap: { gift, token, ready (a promise) }
  let touch = null;                 // a finger down on the 3D view: { x, y, time }
  let badgeX = -1, badgeY = -1;     // where the badge was last put (pixels)
  const clear = { top: 0, bottom: 0 }; // how far the badge stays from the top and the bottom of the screen (pixels, delivery.css)
  /** Read how far the badge stays from the top and the bottom (again when the screen turns). */
  const measure = () => { clear.top = cssNumber('--badge-top'); clear.bottom = cssNumber('--badge-bottom'); };
  measure();
  addEventListener('resize', measure);
  // what happens at each moment of the crate's show (see open() in scenes/crate.js)
  const MOMENTS = { pop: () => feel('pop'), up: () => play('sparkle'), shown: showCard };

  /**
   * Look at the calendar: which gifts wait now? Shows or takes away the crate and sets the badge's number. The
   * oldest gift's model is built and its materials made ready right away, so the show starts the moment he taps
   * (and the picture of its part, if it has one, is drawn for the card).
   */
  function refresh() {
    waiting = waitingGifts(game.state.gifts.opened, dayOf(new Date()));
    number.textContent = waiting.length;
    badge.setAttribute('aria-label', `${T.crate}: ${waiting.length}`);
    if (!waiting.length) { next = null; crate.hide(); return; }
    crate.show(!!waiting[0].big, wrapped(waiting[0]));
    if (next?.gift === waiting[0]) return;
    const token = giftToken(waiting[0]);
    next = { gift: waiting[0], token, ready: prepare(token) };
    for (const { slot, key } of waiting[0].gives) if (slot === 'part') pictures.of(PARTS.get(key), true);   // its parts' pictures for the card, drawn ahead too
    if (waiting[0].brings) pictures.of(PARTS.get(waiting[0].brings), true);
  }

  /** A picture of a part for the card: the build tray's picture of it. */
  function partChip(id) {
    const chip = document.createElement('i');
    chip.className = 'b-pic g-part';
    chip.innerHTML = '<img alt="" draggable="false" hidden>';
    pictures.into(PARTS.get(id), chip.querySelector('img'));
    return chip;
  }

  /** A picture of a whole robot for the card (saved-robot data), big. */
  function robotChip(data) {
    const chip = document.createElement('i');
    chip.className = 'b-pic g-robot';
    chip.innerHTML = '<img alt="" draggable="false" hidden>';
    const img = chip.querySelector('img');
    pictures.robot(data).then(url => { if (url) { img.src = url; img.hidden = false; } });
    return chip;
  }

  /**
   * Open the oldest waiting gift: save it as opened, unlock its paints and its parts, put the robot it gives into his
   * garage, and start the show.
   */
  function open() {
    if (!crate.waiting || !next) return;
    gift = next.gift;
    openGift(game.state, gift.id);
    const robot = giftRobot(gift);
    arrived = robot ? { ...READY[robot](), id: freshId(), name: T.readyRobots[robot] } : null;
    if (arrived) garage.receive(arrived);
    diary.note('gift', gift.id);
    game.persist();
    hannes.did('delivery');
    modes.close();
    paint.unlocked();
    build.unlocked();
    crate.open(next.token, calm(), moment => MOMENTS[moment]());
    next.ready.finally(crate.release);
    orbit.follow(aim);
    orbit.makeRoom(0, cssNumber('--card-room'));
    hannes.say('info', 'unpack', { icon: 'crate', seconds: 3 });
    if (!calm()) feel('rattle');
  }

  /** The show is over: the card says what the gift is, with a picture of each thing in it. */
  function showCard() {
    playFanfare('gift');
    const chips = gift.gives.filter(unlock => unlock.slot !== 'robot').map(unlock => (unlock.slot === 'part' ? partChip(unlock.key) : paintChip(unlock.slot, unlock.key)));
    if (gift.brings) chips.splice(1, 0, partChip(gift.brings));       // what it brings along, beside its part
    if (arrived) {                                    // a robot: its picture, and its parts small beside it
      const small = document.createElement('span');
      small.className = 'g-small';
      small.append(...chips);
      pics.replaceChildren(robotChip(arrived), small);
    } else pics.replaceChildren(...chips);
    tryIt.innerHTML = `${iconSvg(arrived ? 'robot' : giftPart(gift) ? 'build' : 'brush')}${T.giftTry}`;
    text.textContent = T.gifts[gift.id] ?? '';
    card.classList.toggle('big', !!gift.big);
    card.hidden = false;
  }

  /** Close the card: the crate shuts (and leaves when it is empty) and the camera goes back to the robot. */
  function closeCard() {
    card.hidden = true;
    gift = null;
    refresh();
    crate.close(waiting.length > 0);
    orbit.follow(shop.view.target);
    orbit.makeRoom(0, 0);
  }

  /** True when the point (x, y) of the screen (pixels) is on the crate. */
  function onCrate(x, y) {
    spot.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2);
    raycaster.setFromCamera(spot, camera);
    return raycaster.ray.intersectsBox(crate.hit);
  }

  badge.addEventListener('click', open);
  card.querySelector('#giftOk').addEventListener('click', closeCard);
  tryIt.addEventListener('click', () => {
    const robot = arrived, part = giftPart(gift), given = gift, { slot, key } = gift.gives[0];
    closeCard();
    if (robot) garage.bringOut(robot.id);
    else if (part) { if (!build.fit(part, giftPaint(given, PARTS.get(part).paint), given.brings)) build.show(part); }
    else paint.show(slot, key);
  });
  // the 3D view: a short tap on the crate opens it; a tap anywhere while it is being unpacked skips the show
  canvas.addEventListener('pointerdown', e => { touch = e.isPrimary ? { x: e.clientX, y: e.clientY, time: e.timeStamp } : null; });
  canvas.addEventListener('pointerup', e => {
    if (!touch || !e.isPrimary || document.body.dataset.place !== 'shop') return;
    if (Math.hypot(e.clientX - touch.x, e.clientY - touch.y) > TAP_PX || e.timeStamp - touch.time > TAP_MS) return;
    if (crate.waiting) { if (onCrate(e.clientX, e.clientY)) open(); } else crate.skip();
  });
  // back at the front (the next morning, in a game left open): look at the calendar again
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !gift) refresh(); });
  refresh();

  return /** @satisfies {Sealed} */ ({
    /** How many gifts are waiting in the crate. */
    get count() { return waiting.length; },
    /** True while a gift is being unpacked or shown (the picture is then drawn at full speed). */
    get busy() { return crate.busy; },
    /**
     * Hannes points at the crate, if a gift is waiting in it (not while he paints or wires, and only when his manners
     * allow: src/core/help.js). When the crate is outside the picture (the camera turned away), the camera glides over
     * for a look at it and back to the robot (not with calm motion). False when Hannes was still talking (the caller
     * tries again a little later: main.js whenQuiet), true otherwise.
     */
    remind() {
      if (!crate.waiting || modes.now) return true;
      if (!hannes.tip('tip', 'delivery', { icon: 'crate', target: pointAt(badge) })) return !hannes.talking();
      if (calm() || Math.abs(crate.over(point, 0).project(camera).x) < 0.85) return true;
      orbit.follow(aim);
      setTimeout(() => { if (!gift) orbit.follow(shop.view.target); }, GLANCE_MS);
      return true;
    },
    /** Every frame in the workshop: move the crate's show along and keep the badge over the crate (or at the screen's edge). */
    update(dt) {
      crate.update(dt, calm());
      if (badge.hidden === crate.waiting) badge.hidden = !crate.waiting;
      if (!crate.waiting) return;
      crate.over(point, 1.5).project(camera);
      // kept inside the screen, clear of Hannes and the gear at the top and of the button row at the bottom
      const x = Math.round(Math.min(innerWidth - EDGE, Math.max(EDGE, ((point.x + 1) / 2) * innerWidth)));
      const y = Math.round(Math.min(innerHeight - clear.bottom, Math.max(clear.top, ((1 - point.y) / 2) * innerHeight)));
      if (x !== badgeX || y !== badgeY) { badgeX = x; badgeY = y; badge.style.transform = `translate(${x}px, ${y}px)`; }
    },
  });
}
