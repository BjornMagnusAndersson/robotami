/* ---------------------------------------------------------------
   The drive buttons in the test hall (styles in drive.css):
   - a cross of big arrows for the left thumb: hold to drive, let go
     to stop. Each button follows its own finger, so forward and left
     can be held together (two thumbs) – but one finger does it all.
   - arm up / down and claw open / close for the right thumb: hold to
     move, let go and it stays where it is.
   - a "start again" button (the robot back on its wheels on the start
     pad) and the way back to the workshop, top right under the gear.
   - a meter: how many squares (reitir) the robot has driven.
   - a ring round each power plug on the robot: tap it to unplug the
     wire or plug it back in (the rings follow the plugs on screen).
   Works with fingers and the mouse (pointer events).
   --------------------------------------------------------------- */
import { T } from '../text/is.js';
import { iconSvg } from './icons.js';

/** A hold button: icon `name`, data-hold key, label for screen readers. */
const holdButton = (key, icon) => `<button class="hold" data-hold="${key}" aria-label="${T.drive[key]}">${iconSvg(icon)}</button>`;

/**
 * Build the drive buttons (hidden until the hall shows). onReset() is called by the start-again button, onBack()
 * by the workshop button, onPlug(i) by a tap on plug ring i.
 * Returns { input, show(on), squares(n), plugs(count), placePlug(i, point | null, plugged) }: input = { forward,
 * turn, arm, claw } from -1 to 1, kept up to date while buttons are held (the game reads it every physics step).
 */
export function createDriveUI({ onReset, onBack, onPlug }) {
  const root = document.createElement('div');
  root.id = 'drive';
  root.innerHTML = `
<div class="pad">${holdButton('up', 'up')}${holdButton('left', 'left')}<span class="hub">${iconSvg('wheel')}</span>${holdButton('right', 'right')}${holdButton('down', 'down')}</div>
<div class="acts">
  <span class="cap">${T.drive.arm}</span><span class="cap">${T.drive.claw}</span>
  ${holdButton('armUp', 'armUp')}${holdButton('open', 'clawOpen')}
  ${holdButton('armDown', 'armDown')}${holdButton('close', 'clawClose')}
</div>
<div class="corner">
  <button id="back" class="word">${iconSvg('shop')}<span>${T.drive.back}</span></button>
  <button id="reset" aria-label="${T.drive.reset}">${iconSvg('reset')}</button>
</div>
<div id="odometer" data-squares="0">${iconSvg('wheel')}<b>0</b><span>${T.drive.squares}</span></div>
<div class="plugs"></div>`;
  document.getElementById('stage').after(root);

  const held = { up: 0, down: 0, left: 0, right: 0, armUp: 0, armDown: 0, open: 0, close: 0 };
  const input = { forward: 0, turn: 0, arm: 0, claw: 0 };
  /** Work out the robot's input from the buttons held now. */
  function update() {
    input.forward = held.up - held.down;
    input.turn = held.left - held.right;
    input.arm = held.armUp - held.armDown;
    input.claw = held.open - held.close;
  }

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
    });
    button.addEventListener('pointerup', release);
    button.addEventListener('pointercancel', release);
    button.addEventListener('lostpointercapture', release);
    button.addEventListener('contextmenu', e => e.preventDefault());   // no menu on a long press
  }
  root.querySelector('#reset').addEventListener('click', onReset);
  root.querySelector('#back').addEventListener('click', onBack);

  const odometer = root.querySelector('#odometer'), count = odometer.querySelector('b'), word = odometer.querySelector('span');
  const plugLayer = root.querySelector('.plugs');
  let rings = [];                                        // per plug: { el, x, y, plugged } as last shown

  return {
    input,

    /** Show or hide the buttons. Hiding lets go of everything (nothing keeps driving in the workshop). */
    show(on) {
      root.classList.toggle('on', on);
      if (on) return;
      for (const k of Object.keys(held)) held[k] = 0;
      for (const b of root.querySelectorAll('.hold.on')) b.classList.remove('on');
      update();
    },

    /** Show how many whole squares the robot has driven (changes the page only when the number changes). */
    squares(n) {
      if (String(n) === odometer.dataset.squares) return;
      odometer.dataset.squares = n;
      count.textContent = n;
      word.textContent = n % 10 === 1 && n % 100 !== 11 ? T.drive.square : T.drive.squares;   // 1, 21 … reitur
    },

    /** Make one tap ring per power plug. */
    plugs(n) {
      plugLayer.innerHTML = Array.from({ length: n }, (_, i) => `<button class="plug" data-wire="${i}" aria-label="${T.drive.plug}"></button>`).join('');
      rings = [...plugLayer.children].map((el, i) => {
        el.addEventListener('click', () => onPlug(i));
        return { el, x: Infinity, y: Infinity, plugged: null };
      });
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
