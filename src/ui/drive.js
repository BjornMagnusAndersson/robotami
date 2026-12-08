// @ts-check
/* ---------------------------------------------------------------
   The drive buttons in the test hall (styles in drive.css; an iPad's layout – everything along the edges, the middle free,
   the rarely used buttons in a toolbox – in hall-hud.css; a phone's – the robot first, the arrows, arm and claw on the
   screen, everything else in one tray – in phone.css):
   - a cross of big arrows for the left thumb: hold to drive, let go
     to stop. Each button follows its own finger, so forward and left
     can be held together (two thumbs) – but one finger does it all.
   - the speed switch over the cross (a phone: one button in the cross's top-left corner that shows the chosen
     speed, a tap swaps it): a snail (Hægt: the
     arrows drive at half speed – for careful jobs) and a hare (Hratt:
     full speed); the chosen one glows. A stopwatch try that is driven
     on the snail holds it there: the snail shows with the arrows, the
     hare sleeps.
   - arm up / down and claw open / close for the right thumb: hold to
     move, let go and it stays where it is.
   - the servo picker beside the arm buttons (only for a robot with
     more than one servo): a big number button per servo in its own
     colour (servoColor); the arm buttons move the chosen one (D-062). A phone
     shows only the chosen one, a small chip: a tap goes on to the next servo.
   - the buttons the robot's parts add: boost (a booster, the part
     "Loftþota": hold it and the boosters blow; it shows how much air is
     left in the tank and fills up again when let go, src/sim/boost.js),
     pen (a pen arm, "Pennaarmur": a tap lifts the pen, another puts it
     down again; it glows while the pen draws), horn (a horn, "Flauta":
     a press honks once, however short – counted when the finger goes
     down), throw (a throwing arm, "Kastari": a press throws, src/sim/
     throw.js), tilt (only while the tilt table is out, src/sim/tilt.js:
     hold it and the table's far edge rises; "start again" lays it
     flat), drop (only while the drop tower is out, src/sim/drop.js: a
     press lifts the two balls and lets go) and let go (while the robot is
     held on a hill mark). Each one that is out gets its place in a row
     over the arm buttons from here (--slot, --xrow: placeExtras), nearest
     the thumb first; a phone places them its own way (phone.css).
   - his program button (only once he has a program; it and its row of
     cards: src/ui/programs.js) and the dance button: tap it and the robot
     does a ready-made dance (a program); tap again to stop. While it
     dances the hold buttons rest, and a round chip shows the block that
     is running.
   - a "start again" button (the robot back on its wheels on the start
     pad), a "tidy up" button (every toy back in its place), the
     Brautasmiðja button (he arranges the hall himself: src/ui/arrange.js;
     while he does, the drive buttons step aside), the garden
     button (opens the garden's card, src/ui/garden.js; three small
     pips under it light up with this round's stars) and the way back
     to the workshop, top right.
   - the toolbox (an iPad, src/ui/hall-hud.css; on a phone it is "more", src/ui/phone.css): the buttons he uses now
     and then – Brautasmiðja, the garden, tidy, dance, his programs and the
     measuring tools, and on a phone also the worlds, the horn and the magnifier – are folded into it: a tap
     opens them (an iPad: along the edge; a phone: a sheet that covers what is under it, which rests meanwhile),
     picking one or a tap anywhere else folds them. A lesson step about the worlds or the horn only opens a
     phone's tray by itself. It glows
     gold while something from it is out, and sleeps in a lesson that wakes
     none of them. While the robot dances, the dance button (now "stop")
     stands in its place.
   - the gravity switch: three planets – Earth, the Moon, Mars – the
     chosen one glows (bottom middle). It is folded to the chosen planet:
     a tap on it unfolds the other two, a tap on one of them picks it and
     folds them away (a lesson step that lets him choose a world keeps it
     unfolded, so each planet can be pointed at).
   - a meter: how many squares (reitir) the robot has driven.
   - the power meters, top left under Hannes: one small card per power
     source (src/sim/power.js) with its strength (⚡), its energy (Orka:
     a battery that empties) and how much is asked of it now (Afl: a
     bar with a mark where it is full – over the mark everything sags).
     A resting fuse shows a bar that counts down; an empty (tired) source
     goes grey with a sleepy Zzz.
   - a ring round each power plug on the robot: tap it to unplug the
     wire or plug it back in (the rings follow the plugs on screen). A
     side of wheels is one plug (its Y-cable feeds them all): one ring,
     and unplugged, the whole side stops.
   In a lesson only the buttons its step names are awake (the lesson
   gate, src/learn/allow.js; data-allow on each, src/ui/asleep.js): the
   others sleep, and a held button that goes to sleep is let go.
   Works with fingers and the mouse (pointer events).
   --------------------------------------------------------------- */
import { T } from '../text/is.js';
import { byCount } from '../text/count.js';
import { ICONS, iconSvg } from './icons.js';
import { servoColor } from '../gfx/paint.js';
import { allow } from '../learn/allow.js';
import { lull } from './asleep.js';
import { cssNumber } from './layout.js';

const MOST_CELLS = 4;                                    // the most power meters shown
const STEPS = 20;                                        // a meter's bars move in this many steps (the page changes only then)
const OVER = 1.5;                                        // the Afl bar is this many times the capacity long (the fuse's limit: src/sim/power.js)

// how fast the arrows drive with the speed switch on the snail (of full speed): half – the squares in a second halve
export const SLOW = 0.5;

/**
 * How fast the arrows drive now (of full speed): the speed switch's (slow: on the snail), or the grab help's creep
 * while the robot lines up to grab a toy (creep: GRAB.creep in src/sim/grab.js, or 1) when that is slower.
 * @param {boolean} slow
 * @param {number} creep
 */
export const paceOf = (slow, creep) => Math.min(slow ? SLOW : 1, creep);

// the buttons folded into the toolbox on an iPad (src/ui/hall-hud.css) and, with a few more, into a phone's "more" tray
// (src/ui/phone.css): a tap on one of them folds it again. The magnifier (it lives beside the gear) and the planets and
// the horn are in the tray only on a phone.
const FOLDED = '#arrangeOpen, #garden, #tidy, #dance, #programs, #measure [data-tool], #zoom, .planet, [data-hold=horn]';
const FOLDED_NAMES = ['arrange', 'garden', 'tidy', 'dance', 'programs'];   // their names in the lesson gate (the measuring tools have none: a lesson sets its tools out itself)
const PHONE_FOLDED_NAMES = ['planets', 'horn'];                            // …and the ones only a phone folds in

/** True when the page has its phone layout (src/ui/phone.css sets --phone). */
const onPhone = () => cssNumber('--phone') > 0;

// each hold button's name in the lesson gate (src/learn/allow.js BUTTONS)
const GATE = { up: 'drive', down: 'drive', left: 'drive', right: 'drive', armUp: 'arm', armDown: 'arm', open: 'claw', close: 'claw', boost: 'boost', horn: 'horn', throw: 'throw', tilt: 'tilt', drop: 'drop', letgo: 'letgo' };

/** A hold button: icon `name`, data-hold key, label for screen readers, its name in the lesson gate. */
const holdButton = (key, icon) => `<button class="hold" data-hold="${key}" data-allow="${GATE[key]}" aria-label="${T.drive[key]}">${iconSvg(icon)}</button>`;

/**
 * The robot's input from the hold buttons held now (`held`: 1 or 0 per key; a key not there: 0), counting only the buttons that are awake
 * (`awake(name)`: the lesson gate) – written into `input` ({ forward, turn, arm, claw } from -1 to 1, boost, throw,
 * tilt, drop and letgo 0 or 1) and returned.
 * @param {Record<string, number>} held
 * @param {(name: string) => boolean} awake
 * @param {{ forward: number, turn: number, arm: number, claw: number, boost: number, throw: number, tilt: number, drop: number, letgo: number }} input
 */
export function steer(held, awake, input) {
  /** A key's hold, while its button is awake. */
  const on = key => (awake(GATE[key]) ? held[key] ?? 0 : 0);
  input.forward = on('up') - on('down');
  input.turn = on('left') - on('right');
  input.arm = on('armUp') - on('armDown');
  input.claw = on('open') - on('close');
  input.boost = on('boost');
  input.throw = on('throw');
  input.tilt = on('tilt');
  input.drop = on('drop');
  input.letgo = on('letgo');
  return input;
}

/** The icon that stands for a program block (src/logic/run.js) while it runs. */
function blockIcon(block) {
  switch (block.b) {
    case 'forward': return 'up';
    case 'back': return 'down';
    case 'turn': return block.dir === 'left' ? 'turnLeft' : 'turnRight';
    case 'arm': return block.to === 'up' ? 'armUp' : 'armDown';
    case 'claw': return block.open ? 'clawOpen' : 'clawClose';
    case 'pen': return block.down ? 'penDown' : 'penUp';
    default: return 'wait';
  }
}

/**
 * Build the drive buttons (hidden until the hall shows). onReset() is called by the start-again button, onBack()
 * by the workshop button, onPlug(i) by a tap on plug ring i, onDance() by the dance button, onTidy() by the tidy-up
 * button, onGravity(key) by a planet of the gravity switch ('earth', 'moon', 'mars'), onServo(i) by servo i's button
 * in the picker (0, 1 …), onGarden() by the garden button, onPace(slow) by the speed switch (true: the snail), onPen() by
 * the pen button, onArrange() by the Brautasmiðja button (src/ui/arrange.js).
 * Returns { input, root, show(on), pace(slow), squares(n), dancing(on), block(b), gravity(key), servos(count), servo(i), limbs(arms, claws),
 * boosters(count), horns(count), pens(count), pen(down), throwers(count), tapped(key), tilting(on), dropping(on), holding(on), air(level), plugs(groups), placePlug(i, point | null, plugged), tagGhost(point | null), cells(levels),
 * cell(i, orka, load, state), garden(stars) }:
 * input = { forward, turn, arm, claw } from -1 to 1 and boost, throw, tilt, drop and letgo (0 or 1), kept up to date while buttons
 * are held (the game reads it every physics step).
 */
export function createDriveUI({ onReset, onBack, onPlug, onDance, onTidy, onGravity, onServo, onGarden, onPace, onPen, onArrange }) {
  const root = document.createElement('div');
  root.id = 'drive';
  root.innerHTML = `
<div class="pad" role="group"><div class="paces">${['slow', 'fast'].map(key => `<button class="pace" data-pace="${key}" data-allow="pace" aria-pressed="false" aria-label="${T.drive.pace}: ${T.drive[key]}">${iconSvg(key)}</button>`).join('')}</div>${holdButton('up', 'up')}${holdButton('left', 'left')}<span class="hub" data-allow="drive">${iconSvg('wheel')}</span>${holdButton('right', 'right')}${holdButton('down', 'down')}</div>
<div class="acts">
  <button id="dance" class="word" aria-pressed="false" data-allow="dance">${iconSvg('dance')}<span>${T.drive.dance}</span></button>
  <svg id="nowBlock" class="icon" viewBox="0 0 48 48" aria-hidden="true"></svg>
  <button id="pen" data-allow="pen" aria-pressed="true" aria-label="${T.drive.pen}" hidden>${iconSvg('penDown')}</button>
  ${holdButton('boost', 'jet')}${holdButton('horn', 'horn')}${holdButton('tilt', 'tilt')}${holdButton('drop', 'drop')}${holdButton('letgo', 'letgo')}${holdButton('throw', 'throw')}
  <span class="cap" data-limb="arm" data-allow="arm">${T.drive.arm}</span><span class="cap" data-limb="claw" data-allow="claw">${T.drive.claw}</span>
  ${holdButton('armUp', 'armUp')}${holdButton('open', 'clawOpen')}
  ${holdButton('armDown', 'armDown')}${holdButton('close', 'clawClose')}
  <div id="servos" role="group" aria-label="${T.drive.servo}" data-allow="arm" hidden></div>
</div>
<div class="corner">
  <button id="back" class="word" data-allow="back">${iconSvg('shop')}<span>${T.drive.back}</span></button>
  <div class="pair"><button id="arrangeOpen" data-allow="arrange" aria-label="${T.arrange.open}">${iconSvg('arrange')}</button><button id="garden" data-allow="garden" aria-label="${T.garden.open}">${iconSvg('flower')}<span class="gd-round">${iconSvg('star').repeat(3)}</span></button><button id="tidy" data-allow="tidy" aria-label="${T.drive.tidy}">${iconSvg('tidy')}</button><button id="reset" data-allow="reset" aria-label="${T.drive.reset}">${iconSvg('reset')}</button></div>
</div>
<button id="toolbox" aria-expanded="false" aria-label="${T.drive.toolbox}">${iconSvg('toolbox')}</button>
<div id="gravity" role="group" data-allow="planets" aria-label="${T.drive.gravity}">${Object.keys(T.planets).map(key =>
  `<button class="planet" data-planet="${key}" aria-pressed="false">${iconSvg(key)}<span>${T.planets[key]}</span></button>`).join('')}</div>
<div id="gauges"><div id="odometer" data-squares="0">${iconSvg('wheel')}<b>0</b><span>${byCount(T.drive.squares, 0)}</span></div><div id="cells" role="group" aria-label="${T.drive.power}"></div></div>
<div class="plugs" data-allow="plugs"></div>
<div class="ghost-tag" hidden>${iconSvg('ghost')}<span>${T.drive.ghost}</span></div>`;
  document.getElementById('stage').after(root);

  const held = { up: 0, down: 0, left: 0, right: 0, armUp: 0, armDown: 0, open: 0, close: 0, boost: 0, horn: 0, throw: 0, tilt: 0, drop: 0, letgo: 0 };
  const input = { forward: 0, turn: 0, arm: 0, claw: 0, boost: 0, throw: 0, tilt: 0, drop: 0, letgo: 0 };
  // presses that must never be lost, however short (a quick tap can fall between two physics steps on a slow iPad):
  // counted when the finger goes down, taken by the game at its next step (tapped)
  const taps = { throw: 0, letgo: 0, horn: 0 };
  /** Work out the robot's input from the buttons held now (the awake ones). */
  const update = () => steer(held, allow.button, input);

  for (const button of root.querySelectorAll('.hold')) {
    const key = button.dataset.hold;
    let finger = null;                                     // the pointer holding this button
    /** Let go of this button (finger lifted, slid off the screen, or taken by the system). */
    const release = e => {
      if (e.pointerId !== finger) return;
      finger = null; held[key] = 0; button.classList.remove('on'); update();
    };
    button.addEventListener('pointerdown', e => {
      e.preventDefault();
      if (finger !== null) return;
      finger = e.pointerId;
      button.setPointerCapture(finger);
      held[key] = 1; button.classList.add('on'); update();
      if (key in taps && allow.button(GATE[key])) taps[key]++;
    });
    button.addEventListener('pointerup', release);
    button.addEventListener('pointercancel', release);
    button.addEventListener('lostpointercapture', release);
    button.addEventListener('contextmenu', e => e.preventDefault());   // no menu on a long press
  }
  /** Let go of every hold button (nothing keeps driving when the buttons go away or rest). */
  function letGo() {
    for (const k of Object.keys(held)) held[k] = 0;
    for (const b of root.querySelectorAll('.hold.on')) b.classList.remove('on');
    update();
  }

  /** The lesson gate changed: the buttons sleep or wake as it says, and a held button that sleeps now is let go. */
  function gateChanged() {
    lull(root);
    for (const b of /** @type {NodeListOf<HTMLElement>} */ (root.querySelectorAll('.hold.on'))) {
      if (allow.button(b.dataset.allow)) continue;
      held[b.dataset.hold] = 0;
      b.classList.remove('on');
    }
    planetSwitch.classList.toggle('open', lessonPlanets());
    root.classList.toggle('lesson', allow.held);
    toolbox.classList.toggle('asleep', !foldedNames().some(allow.button));   // (nothing in it is awake: it sleeps too)
    const lessonTray = onTray();                          // a phone: a step about the tray's buttons only opens the tray itself
    if (lessonTray) unfoldTools(true);
    else if (trayOpenedByLesson) unfoldTools(false);
    trayOpenedByLesson = lessonTray;
    update();
  }
  const quiet = allow.onChange(gateChanged);
  lull(root);

  const danceButton = root.querySelector('#dance'), danceIcon = danceButton.querySelector('svg'), danceWord = danceButton.querySelector('span');
  const nowBlock = root.querySelector('#nowBlock');
  let shown = null;                                      // the block the chip shows
  danceButton.addEventListener('click', onDance);
  root.querySelector('#reset').addEventListener('click', onReset);
  root.querySelector('#tidy').addEventListener('click', onTidy);
  root.querySelector('#garden').addEventListener('click', onGarden);
  root.querySelector('#arrangeOpen').addEventListener('click', onArrange);
  const pips = [...root.querySelectorAll('#garden .gd-round .icon')];
  const planets = [...root.querySelectorAll('.planet')];
  const planetSwitch = root.querySelector('#gravity');
  /** True while a lesson step lets him choose a world: the switch stays unfolded then, so each planet can be pointed at. */
  const lessonPlanets = () => allow.held && allow.button('planets');
  // a tap on the chosen planet unfolds the switch (.open), a tap on any planet folds it again – folded it shows only the
  // chosen planet (drive.css)
  for (const b of planets) {
    b.addEventListener('click', () => {
      const unfold = b.getAttribute('aria-pressed') === 'true' && !planetSwitch.classList.contains('open');
      onGravity(b.dataset.planet);
      planetSwitch.classList.toggle('open', unfold || lessonPlanets());
    });
  }
  // the toolbox (an iPad, src/ui/hall-hud.css) or "more" (a phone, src/ui/phone.css): the buttons he uses now and then are folded
  // into it – a tap opens them, picking one (or a tap anywhere else) folds them again.
  const toolbox = root.querySelector('#toolbox');
  let trayOpenedByLesson = false;                        // the tray was opened by a lesson step (it stays open as long as the step lasts)
  /** The names in the lesson gate of the buttons the toolbox holds on this screen. */
  const foldedNames = () => (onPhone() ? [...FOLDED_NAMES, ...PHONE_FOLDED_NAMES] : FOLDED_NAMES);
  /** True while a lesson step on a phone is about the tray's own buttons (the planets, the horn) and not about driving: the tray stays open for it. */
  const onTray = () => onPhone() && allow.held && PHONE_FOLDED_NAMES.some(allow.button) && !allow.button('drive');
  /** Open the toolbox (on) or fold it; opening it lets go of every hold button (a phone's tray covers them). @param {boolean} on */
  const unfoldTools = on => {
    if (on) letGo();
    root.classList.toggle('tools', on);
    toolbox.setAttribute('aria-expanded', String(on));
  };
  toolbox.addEventListener('click', () => unfoldTools(!root.classList.contains('tools')));
  /** Picking something from the toolbox folds it again (not while a lesson step keeps the tray open). @param {Event} e */
  const foldPicked = e => { if ((/** @type {Element} */ (e.target)).closest(FOLDED) && !onTray()) unfoldTools(false); };
  /** A finger down anywhere but on the toolbox or what is in it folds the toolbox. @param {Event} e */
  const foldAway = e => { if (!(/** @type {Element} */ (e.target)).closest(`#toolbox, ${FOLDED}`) && !onTray()) unfoldTools(false); };
  document.addEventListener('click', foldPicked);
  document.addEventListener('pointerdown', foldAway, true);
  root.classList.toggle('lesson', allow.held);
  toolbox.classList.toggle('asleep', !foldedNames().some(allow.button));
  if (onTray()) { unfoldTools(true); trayOpenedByLesson = true; }
  root.querySelector('#back').addEventListener('click', onBack);
  const paces = [...root.querySelectorAll('.pace')];
  // a phone shows only the chosen speed's button (outside a lesson), so a tap on it swaps the speed: one switch, not two
  for (const b of paces) {
    b.addEventListener('click', () => {
      const slow = /** @type {HTMLElement} */ (b).dataset.pace === 'slow';
      onPace(onPhone() && !allow.held && b.getAttribute('aria-pressed') === 'true' ? !slow : slow);
    });
  }

  const odometer = root.querySelector('#odometer'), count = odometer.querySelector('b'), word = odometer.querySelector('span');
  const picker = root.querySelector('#servos'), boost = root.querySelector('[data-hold=boost]'), horn = root.querySelector('[data-hold=horn]');
  const tilter = root.querySelector('[data-hold=tilt]'), dropper = root.querySelector('[data-hold=drop]'), thrower = root.querySelector('[data-hold=throw]'), letter = root.querySelector('[data-hold=letgo]');
  boost.hidden = horn.hidden = tilter.hidden = dropper.hidden = thrower.hidden = letter.hidden = true;
  const penButton = /** @type {HTMLButtonElement} */ (root.querySelector('#pen'));
  penButton.addEventListener('click', onPen);
  // the buttons that come and go with the robot's parts, nearest the right thumb first (an iPad puts the ones that are out
  // in a row over the arm buttons: each gets --slot and --xrow here, hall-hud.css places it)
  const extras = [thrower, tilter, dropper, letter, penButton, boost, horn];
  let placed = '';                                       // which extras were out when they were last placed
  /** Give the extras that are out their places in the row (three to a row): called whenever one comes or goes. */
  function placeExtras() {
    const out = extras.filter(el => !el.hidden && !(el === horn && onPhone()));   // (a phone folds the horn into its tray)
    const now = out.map(el => el.id || el.dataset.hold).join();
    if (now === placed) return;
    placed = now;
    out.forEach((el, i) => { el.style.setProperty('--slot', String(i % 3)); el.style.setProperty('--xrow', String(Math.floor(i / 3))); el.dataset.row = String(Math.floor(i / 3)); el.dataset.at = String(i); });
  }
  const plugLayer = root.querySelector('.plugs'), cellBox = root.querySelector('#cells'), tag = /** @type {HTMLElement} */ (root.querySelector('.ghost-tag'));
  let cells = [];                                        // per power meter: its element and its two bars' (orka, load), and what they show now (o, l, state)
  let rings = [];                                        // per plug: { el, x, y, plugged } as last shown

  return {
    input,

    /** The buttons' layer (other screen pieces of the hall go in it, so they show and hide with it). */
    root,

    /** Take the buttons off the page (the test drive is ending); they no longer hear the lesson gate. */
    remove() { quiet(); document.removeEventListener('pointerdown', foldAway, true); document.removeEventListener('click', foldPicked); root.remove(); },

    /** Show or hide the buttons. Hiding lets go of everything (nothing keeps driving in the workshop). */
    show(on) {
      root.classList.toggle('on', on);
      if (!on) { letGo(); unfoldTools(false); }
    },

    /**
     * The robot starts dancing (on = true) or stops: while it dances the dance button turns into "stop", the hold
     * buttons rest (and are let go), and the chip shows the running block.
     */
    dancing(on) {
      root.classList.toggle('dancing', on);
      danceButton.setAttribute('aria-pressed', on);
      danceIcon.innerHTML = ICONS[on ? 'stop' : 'dance'];
      danceWord.textContent = on ? T.drive.danceStop : T.drive.dance;
      shown = null;
      nowBlock.innerHTML = '';
      if (on) letGo();
    },

    /** Show the program block that is running now in the chip (touches the page only when the block changes). */
    block(b) {
      if (b === shown || !b) return;                       // between two blocks the last one stays
      shown = b;
      nowBlock.innerHTML = ICONS[blockIcon(b)];
      nowBlock.dataset.block = b.b;
    },

    /**
     * Mark the chosen speed on the speed switch (slow: the snail, else the hare); held: a lesson's try holds it there,
     * so the chosen one shows with the arrows even while the lesson's gate puts the switch to sleep (still deaf to fingers).
     * @param {boolean} slow
     * @param {boolean} [held]
     */
    pace(slow, held = false) {
      for (const b of paces) {
        const chosen = (/** @type {HTMLElement} */ (b).dataset.pace === 'slow') === slow;
        b.setAttribute('aria-pressed', String(chosen));
        b.classList.toggle('held', held && chosen);
      }
    },

    /** Mark the chosen world on the gravity switch ('earth', 'moon' or 'mars'). */
    gravity(key) {
      for (const b of planets) b.setAttribute('aria-pressed', b.dataset.planet === key);
      root.dataset.planet = key;
    },

    /** Show how many whole squares the robot has driven (changes the page only when the number changes). */
    squares(n) {
      if (String(n) === odometer.dataset.squares) return;
      odometer.dataset.squares = n;
      count.textContent = n;
      word.textContent = byCount(T.drive.squares, n);         // 1, 21 … reitur; 0, 2, 11 … reitir
    },

    /** Make the servo picker: one button per servo (numbers 1 … count, each in its colour); fewer than 2: no picker. */
    servos(count) {
      picker.hidden = count < 2;
      picker.dataset.count = String(count);
      picker.innerHTML = count < 2 ? '' : Array.from({ length: count }, (_, i) =>
        `<button class="servo" data-servo="${i}" aria-pressed="false" aria-label="${T.drive.servo} ${i + 1}">${i + 1}</button>`).join('');
      for (const b of picker.querySelectorAll('button')) {
        const i = Number(b.dataset.servo);
        b.style.setProperty('--servo', `#${servoColor(i + 1).toString(16).padStart(6, '0')}`);
        // a phone shows only the chosen servo's button (a small chip): a tap on it goes on to the next one
        b.addEventListener('click', () => onServo(onPhone() && b.getAttribute('aria-pressed') === 'true' ? (i + 1) % count : i));
      }
    },

    /** Mark servo i (0, 1 …) as the chosen one in the picker. */
    servo(i) {
      for (const b of picker.querySelectorAll('button')) b.setAttribute('aria-pressed', String(Number(b.dataset.servo) === i));
    },

    /**
     * Make the power meters: one per power source, given each one's strength (levels: ⚡ 1–3). At most MOST_CELLS
     * are shown (a robot with more batteries than that is a joke robot: the first ones tell the story).
     */
    cells(levels) {
      cellBox.innerHTML = levels.slice(0, MOST_CELLS).map(level => `<div class="cell" data-state="ok" data-orka="${STEPS}" data-load="0">
  <span class="c-lv">${iconSvg('bolt').repeat(level)}</span>
  <span class="c-orka"><i></i></span>${iconSvg('sleep')}
  <span class="c-afl"><i></i></span></div>`).join('');
      cells = [...cellBox.children].map(el => ({ el, orka: el.querySelector('.c-orka i'), load: el.querySelector('.c-afl i'), o: STEPS, l: 0, state: 'ok' }));
    },

    /**
     * Show power meter i: orka = its energy (0–1 of full), load = what is asked of it (0 = nothing, 1 = all it can
     * give; more = sagging) – or, while its fuse rests, how much of the rest is left (1 → 0) – and state: 'ok',
     * 'sag', 'rest' (the fuse) or 'tired' (empty: the parts crawl). Touches the page only when what it shows changes.
     */
    cell(i, orka, load, state) {
      const c = cells[i];
      if (!c) return;
      const o = Math.ceil(orka * STEPS - 1e-6), l = Math.round(Math.min(load, OVER) / OVER * STEPS);
      if (o === c.o && l === c.l && state === c.state) return;
      c.o = o; c.l = l; c.state = state;
      c.el.dataset.state = state; c.el.dataset.orka = String(o); c.el.dataset.load = String(l);
      c.orka.style.transform = `scaleX(${o / STEPS})`;
      c.load.style.transform = `scaleX(${l / STEPS})`;
    },

    /** Light the garden button's pips for the stars of this round (0–3). */
    garden(stars) { pips.forEach((pip, i) => pip.classList.toggle('on', i < stars)); },

    /**
     * Show the arm buttons and their caption only for a robot with an arm joint (arms > 0: a servo or turntable), the
     * claw's only for one with a claw (claws > 0) – else they would do nothing. Their places stay empty, so nothing
     * else moves.
     */
    limbs(arms, claws) {
      for (const el of root.querySelectorAll('[data-limb=arm], [data-hold=armUp], [data-hold=armDown]')) el.classList.toggle('gone', arms < 1);
      for (const el of root.querySelectorAll('[data-limb=claw], [data-hold=open], [data-hold=close]')) el.classList.toggle('gone', claws < 1);
    },
    /** Show the boost button for a robot with boosters (count > 0), or take it away. */
    boosters(count) { boost.hidden = count < 1; placeExtras(); },
    /** Show the horn button for a robot with horns (count > 0), or take it away. */
    horns(count) { horn.hidden = count < 1; placeExtras(); },
    /** Show the pen button for a robot with pen arms (count > 0), or take it away. */
    pens(count) { penButton.hidden = count < 1; placeExtras(); },
    /** The pen button shows the pen down (it draws: lit) or up. @param {boolean} down */
    pen(down) {
      if (penButton.getAttribute('aria-pressed') === String(down)) return;
      penButton.setAttribute('aria-pressed', String(down));
      penButton.innerHTML = iconSvg(down ? 'penDown' : 'penUp');
    },
    /**
     * True when button `key` (one whose presses are counted: throw, letgo, horn) went down since this was last asked – the press
     * is taken, so each one counts once.
     * @param {'throw' | 'letgo' | 'horn'} key
     */
    tapped(key) {
      const any = taps[key] > 0;
      taps[key] = 0;
      return any;
    },
    /** Show the throw button for a robot with throwing arms (count > 0), or take it away. */
    throwers(count) { thrower.hidden = count < 1; placeExtras(); },
    /** Show the tilt button while the tilt table is out (on), or take it away (let go). @param {boolean} on */
    tilting(on) {
      tilter.hidden = !on;
      placeExtras();
      if (!on) { held.tilt = 0; tilter.classList.remove('on'); update(); }
    },
    /** Show the let-go button while the robot is held on a hill mark (on), or take it away. @param {boolean} on */
    holding(on) { if (letter.hidden === on) { letter.hidden = !on; placeExtras(); } },
    /** Show the drop button while the drop tower is out (on), or take it away (let go). @param {boolean} on */
    dropping(on) {
      dropper.hidden = !on;
      placeExtras();
      if (!on) { held.drop = 0; dropper.classList.remove('on'); update(); }
    },

    /**
     * Show how much air is left in the boosters' tank (level from 0 to 1) on the boost button: it fills from the
     * bottom, and rests dimmed while the tank is empty. Touches the page only when the level shown changes.
     */
    air(level) {
      const shown = String(Math.round(level * 20) / 20);
      if (boost.dataset.air === shown) return;
      boost.dataset.air = shown;
      boost.style.setProperty('--air', shown);
    },

    /** Make one tap ring per power plug; groups: per plug, the numbers of the parts it feeds (a side of wheels: all of them). */
    plugs(groups) {
      plugLayer.innerHTML = groups.map((group, i) => `<button class="plug" data-plug="${i}" data-group="${group.join(' ')}" aria-label="${T.drive.plug}"></button>`).join('');
      rings = [...plugLayer.children].map((el, i) => {
        el.addEventListener('click', () => onPlug(i));
        return { el, x: Infinity, y: Infinity, plugged: null };
      });
    },

    /** The little "Síðast" tag hangs at screen point { x, y } (over the ghost run), or goes away (null). Touches the page only for changes. */
    tagGhost(point) {
      if (tag.hidden !== !point) tag.hidden = !point;
      if (point) tag.style.transform = `translate(${Math.round(point.x)}px, ${Math.round(point.y)}px)`;
    },

    /** Move plug ring i to screen point { x, y } (or hide it: null), marked as plugged in or out. Touches the page only for changes. */
    placePlug(i, point, plugged) {
      const ring = rings[i];
      if (ring.el.hidden !== !point) ring.el.hidden = !point;
      if (!point) return;
      if (Math.abs(point.x - ring.x) + Math.abs(point.y - ring.y) > 0.5) {
        ring.x = point.x; ring.y = point.y;
        ring.el.style.transform = `translate(${Math.round(ring.x)}px, ${Math.round(ring.y)}px)`;
      }
      if (ring.plugged !== plugged) { ring.plugged = plugged; ring.el.classList.toggle('out', !plugged); }
    },
  };
}
