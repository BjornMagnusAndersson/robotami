// @ts-check
/* ---------------------------------------------------------------
   What he sees over the ring (styles in fight.css): he only watches,
   so there is little to press.
   - two name plates at the top: his robot in blue (left: its face,
     its name, a gold star and the bouts he has won) against the other
     robot in red;
   - at the entrance a title card for each robot as it lands in its
     corner: its face, its name with its personality's flavour ("…
     hinn Glaði", D-149) and its ring title in big gold letters
     (D-148), sliding in from its own side in its corner's colour;
   - the big words in the middle: the countdown 3, 2, 1, "Af stað!",
     and the referee's count 1 … 5 in red, each number slamming in
     with a ring of light, while a robot lies on its side or back;
   - little bubbles over a robot: "Haha!" when it taunts, "Úff!" when
     it hangs over the edge, "Jei!" when it cheers, "Takk!" when it
     bows (placed every frame over the robot by the fight);
   - after the bout a banner: a cup and "Sigur!" when his robot won,
     "Næstum!" when it didn't, and how it was decided under it;
   - "Aftur!" (another bout), big and gold, once the bout is over, with
     the opponents beside it as pictures (tap one: it comes into the
     ring for the next bout), and the way back to the workshop, top
     right under the gear.
   The page tells the tests where the bout is: #fight's data-phase
   ('entrance', 'count', 'fight', 'over'), data-winner (0 his, 1
   the other), data-bells (the ring's bell rang so many times) and
   data-show (how much of the show the quality tier has room for:
   0 low, 1 middle, 2 high).
   --------------------------------------------------------------- */
import { T } from '../text/is.js';
import { iconSvg } from './icons.js';

/**
 * Build the ring's screen (hidden until the ring shows). onAgain() is called by "Aftur!", onBack() by the way back,
 * onPick(id) by an opponent's picture. Returns { show(on), plates(mine, foe, wins), title(side, card), big(text, kind),
 * bubble(i, key), place(i, x, y), phase(name, winner), bell(), level(n), result(won, how), foes(list, current),
 * again(on), remove() }.
 * @param {{ onAgain: () => void, onBack: () => void, onPick: (id: string) => void }} handlers
 */
export function createFightUI({ onAgain, onBack, onPick }) {
  const root = document.createElement('div');
  root.id = 'fight';
  root.innerHTML = `
<div class="f-plates">
  <div class="f-plate f-blue"><i class="f-face"></i><b class="f-mine"></b><span class="f-wins" aria-label="${T.fight.wins}">${iconSvg('star')}<i></i></span></div>
  <div class="f-vs">${iconSvg('bolt')}</div>
  <div class="f-plate f-red"><b class="f-foe"></b><i class="f-face"></i></div>
</div>
<div class="f-title" hidden><span class="f-name"><i class="f-face"></i><span></span></span><strong></strong></div>
<div class="f-big" aria-live="polite"></div>
<span class="f-bubble" hidden></span><span class="f-bubble" hidden></span>
<div class="f-result" hidden><span class="f-cup">${iconSvg('trophy')}</span><b></b><span class="f-how"></span></div>
<div class="f-foes" role="group" aria-label="${T.fight.pick}" hidden></div>
<button id="again" class="big" hidden>${iconSvg('reset')}<span>${T.fight.again}</span></button>
<button id="ringBack" class="word">${iconSvg('shop')}<span>${T.drive.back}</span></button>`;
  document.getElementById('stage').after(root);
  const $ = sel => root.querySelector(sel);
  const bigText = $('.f-big'), result = $('.f-result'), again = $('#again'), card = $('.f-title'), foes = $('.f-foes');
  const bubbles = [...root.querySelectorAll('.f-bubble')];
  again.addEventListener('click', onAgain);
  $('#ringBack').addEventListener('click', onBack);
  foes.addEventListener('click', e => {
    const b = /** @type {HTMLElement} */ (e.target).closest('button');
    if (b && !b.classList.contains('on')) onPick(b.dataset.foe);
  });
  for (const b of bubbles) b.addEventListener('animationend', () => { b.hidden = true; });
  let shown = '', bells = 0;                            // the big words on show (the page changes only when they do); the bells rung

  /** Start element el's animation `name` again (a new word, a new bubble, the next title card). */
  function repop(el, name) {
    el.classList.remove(name);
    void el.offsetWidth;
    el.classList.add(name);
  }

  return {
    /** Show the screen (the ring is on the screen) or hide it. */
    show(on) { root.classList.toggle('on', on); },
    /**
     * The name plates: each robot's name and face (mine, foe: { name, face – a personality key, its icon }), and how
     * many bouts he has won.
     * @param {{ name: string, face: string }} mine
     * @param {{ name: string, face: string }} foe
     * @param {number} wins
     */
    plates(mine, foe, wins) {
      $('.f-mine').textContent = mine.name;
      $('.f-foe').textContent = foe.name;
      $('.f-blue .f-face').innerHTML = iconSvg(mine.face);
      $('.f-red .f-face').innerHTML = iconSvg(foe.face);
      $('.f-wins i').textContent = String(wins);
    },
    /**
     * The entrance's title card for side 0 (his robot, blue) or 1 (the other, red): its face, its name with its
     * flavour, and its ring title; side −1 (or no card) hides it.
     * @param {number} side
     * @param {{ face: string, name: string, title: string }} [about]
     */
    title(side, about) {
      card.hidden = side < 0 || !about;
      if (card.hidden) return;
      card.dataset.side = String(side);
      card.querySelector('.f-face').innerHTML = iconSvg(about.face);
      card.querySelector('.f-name span').textContent = about.name;
      card.querySelector('strong').textContent = about.title;
      repop(card, 'in');
    },
    /** The ring's bell rang (counted for the tests). */
    bell() { root.dataset.bells = String(++bells); },
    /** How much of the show the quality tier has room for now (0 low, 1 middle, 2 high; for the tests). @param {number} n */
    level(n) { if (root.dataset.show !== String(n)) root.dataset.show = String(n); },
    /** The big words in the middle ('' = none); kind 'count' (the countdown), 'go', or 'ko' (the knock-out count, red). */
    big(text, kind = 'count') {
      if (text + kind === shown) return;
      shown = text + kind;
      bigText.textContent = text;
      bigText.dataset.kind = kind;
      bigText.classList.remove('pop');
      if (text) repop(bigText, 'pop');
    },
    /** A bubble over robot i for a moment: key 'taunt', 'close', 'cheer' or 'bow' (T.fight.bubbles). */
    bubble(i, key) {
      const b = bubbles[i];
      b.textContent = T.fight.bubbles[key];
      b.dataset.kind = key;
      b.hidden = false;
      repop(b, 'pop');
    },
    /** Where robot i's bubble points: a screen point (CSS pixels), or x = null while the robot can't be seen. */
    place(i, x, y) {
      const b = bubbles[i];
      b.classList.toggle('away', x === null);
      if (x === null) return;
      b.style.setProperty('--x', `${Math.round(x)}px`);
      b.style.setProperty('--y', `${Math.round(y)}px`);
    },
    /** Where the bout is ('entrance', 'count', 'fight', 'over'), and who won (0 his robot, 1 the other; for the tests and the styles). */
    phase(name, winner = -1) {
      root.dataset.phase = name;
      if (winner >= 0) root.dataset.winner = String(winner); else delete root.dataset.winner;
    },
    /** The banner after a bout: won = his robot won, how = 'out' | 'ko' | 'points'; null hides it. */
    result(won, how = '') {
      result.hidden = won === null;
      if (won === null) return;
      result.classList.toggle('f-won', won);
      result.querySelector('b').textContent = won ? T.fight.won : T.fight.lost;
      result.querySelector('.f-how').textContent = T.fight.how[how] ?? '';
    },
    /**
     * The opponents beside "Aftur!": list = [{ id, name, picture (a promise of an image address) }], current = the one
     * in the ring now (ringed; a tap on another brings that one in). The buttons are made the first time.
     * @param {{ id: string, name: string, picture: Promise<string | null> }[]} list
     * @param {string} current
     */
    foes(list, current) {
      if (!foes.children.length) {
        foes.innerHTML = list.map(f => `<button class="f-pick" data-foe="${f.id}" aria-label="${f.name}">${iconSvg('robot')}<img alt="" hidden></button>`).join('');
        list.forEach(f => f.picture.then(url => {
          const img = /** @type {HTMLImageElement | null} */ (foes.querySelector(`[data-foe="${f.id}"] img`));
          if (!url || !img) return;
          img.src = url;
          img.hidden = false;
          img.previousElementSibling.remove();          // (the robot icon was only there until the picture came)
        }));
      }
      for (const b of foes.children) b.classList.toggle('on', /** @type {HTMLElement} */ (b).dataset.foe === current);
    },
    /** Show "Aftur!" and the opponents (on) or hide them. */
    again(on) { again.hidden = foes.hidden = !on; },
    /** Take the screen off the page for good. */
    remove() { root.remove(); },
  };
}
