// @ts-check
/* ---------------------------------------------------------------
   What he sees over the ring (styles in fight.css): he only watches,
   so there is little to press.
   - two name plates at the top: his robot in blue (left: its face,
     its name, a gold star and the bouts he has won) against the other
     robot in red;
   - under them three round lights (a fight is the best of three rounds): empty, then his colour or the other robot's as
     each round is decided, the round now on pulsing – no numbers to read;
   - at the entrance a title card for each robot as it lands in its
     corner: its face, its name with its personality's flavour ("…
     hinn Glaði", D-149) and its ring title in big gold letters
     (D-148), sliding in from its own side in its corner's colour;
   - the big words in the middle: the countdown 3, 2, 1, "Af stað!",
     "Lota 2!" before a next round, and the referee's count 1 … 5 in
     red, each number slamming in with a ring of light, while a robot
     lies on its side or back;
   - between two rounds the short corner break: a ring of light that
     fills up in about five seconds, and a tap anywhere goes on;
   - little bubbles over a robot: "Haha!" when it taunts, "Úff!" when
     it hangs over the edge, "Jei!" when it cheers, "Takk!" when it
     bows (placed every frame over the robot by the fight);
   - a round decided on points: the three robot judges raise their
     paddles one after the other, each in the colour of the robot it
     gives the round to, with the picture of what it judges on it
     (pushing, tipping over, knocking things off), and one short line
     why under them – he sees why that robot won;
   - after the bout a banner: a cup and "Sigur!" when his robot won,
     "Næstum!" when it didn't, and how it was decided under it;
   - the best moment again (src/gfx/replay.js): the picture gets black
     bars top and bottom like a film and a "winding back" badge with a
     blinking red dot – it reads without words;
   - the winner photo: a white flash and the ring frozen in a photo's
     white frame, its caption a belt (the new one, in its colours) and
     "Meistarabelti!" – or, after a lost bout, a star and "Næstum!";
   - a tap anywhere goes on past the replay, the photo or the corner break;
   - "Aftur!" (another bout), big and gold, once the bout is over, with
     the opponents beside it as pictures (tap one: it comes into the
     ring for the next bout), and the way back to the workshop, top
     right under the gear.
   The page tells the tests where the bout is: #fight's data-phase
   ('entrance', 'count', 'fight', 'round' (a round decided, the fight
   goes on), 'rest' (the corner break), 'over' (the fight is decided)),
   data-winner (0 his, 1 the other), data-rounds (the round lights:
   one character each, 0 his, 1 the other's, - not yet), data-rest (1
   in the corner break), data-swig (1 while his robot drinks its swig of
   oil), data-closeup (1 while the camera is close on a robot playing to the crowd), data-bells (the ring's bell rang so many times),
   data-confetti (the confetti cannons fired so many times),
   data-replay (1 while the best moment plays again), data-moment
   (what it shows: 'out', 'ko', 'points' – how his robot won the
   last round – or 'best'), data-photo (the
   opponent whose belt is in the photo, 'almost' after a lost bout) and
   data-judges (the judges' paddles on show: one character each, 0
   his, 1 the other's; empty when none), data-show (how much of the show the quality tier has room for:
   0 low, 1 middle, 2 high).
   --------------------------------------------------------------- */
import { T } from '../text/is.js';
import { iconSvg } from './icons.js';

/** What each of the three judges judges, as the picture on its paddle: pushing (Sókn), tipping and lifting (Stjórn), knocking things off (Brögð) – src/arena/bout.js judge(). */
const JUDGED = ['right', 'lean', 'unplug'];

/**
 * Build the ring's screen (hidden until the ring shows). onAgain() is called by "Aftur!", onBack() by the way back,
 * onPick(id) by an opponent's picture, onSkip() by a tap anywhere during the replay, the photo or the corner break. Returns { show(on),
 * plates(mine, foe, wins), title(side, card), big(text, kind), bubble(i, key), place(i, x, y), phase(name, winner),
 * rounds(winners, now), rest(on), restTime(share), swig(on), closeup(on), bell(), confetti(), level(n), judges(paddles, line), result(won, how), foes(list, current),
 * again(on), replay(on), photo(belt), flash(), remove() }.
 * @param {{ onAgain: () => void, onBack: () => void, onPick: (id: string) => void, onSkip: () => void }} handlers
 */
export function createFightUI({ onAgain, onBack, onPick, onSkip }) {
  const root = document.createElement('div');
  root.id = 'fight';
  root.innerHTML = `
<div class="f-plates">
  <div class="f-plate f-blue"><i class="f-face"></i><b class="f-mine"></b><span class="f-wins" aria-label="${T.fight.wins}">${iconSvg('star')}<i></i></span></div>
  <div class="f-vs">${iconSvg('bolt')}</div>
  <div class="f-plate f-red"><b class="f-foe"></b><i class="f-face"></i></div>
</div>
<div class="f-rounds" role="img" aria-label="${T.fight.rounds}"><i></i><i></i><i></i></div>
<div class="f-title" hidden><span class="f-name"><i class="f-face"></i><span></span></span><strong></strong></div>
<div class="f-big" aria-live="polite"></div>
<span class="f-bubble" hidden></span><span class="f-bubble" hidden></span>
<div class="f-replay" hidden><span class="f-rec" aria-label="${T.fight.replay}">${iconSvg('rewind')}<i></i></span></div>
<div class="f-photo" hidden><div class="f-shot"><span class="f-caption"><span class="f-badge"></span><b></b></span></div></div>
<div class="f-rest" hidden role="img" aria-label="${T.fight.rest}">${iconSvg('hourglass')}</div>
<div class="f-flash"></div>
<button class="f-skip" aria-label="${T.fight.skip}" hidden></button>
<div class="f-judges" hidden role="img" aria-label="${T.fight.judges}"><div class="f-bench">${JUDGED.map(icon => `<span class="f-judge"><span class="f-paddle">${iconSvg(icon)}</span>${iconSvg('robot')}</span>`).join('')}</div><b></b></div>
<div class="f-result" hidden><span class="f-cup">${iconSvg('trophy')}</span><b></b><span class="f-how"></span></div>
<div class="f-foes" role="group" aria-label="${T.fight.pick}" hidden></div>
<button id="again" class="big" hidden>${iconSvg('reset')}<span>${T.fight.again}</span></button>
<button id="ringBack" class="word">${iconSvg('shop')}<span>${T.drive.back}</span></button>`;
  document.getElementById('stage').after(root);
  const $ = sel => root.querySelector(sel);
  const bigText = $('.f-big'), result = $('.f-result'), judges = $('.f-judges'), again = $('#again'), card = $('.f-title'), foes = $('.f-foes');
  const bubbles = [...root.querySelectorAll('.f-bubble')];
  const replay = $('.f-replay'), photo = $('.f-photo'), flash = $('.f-flash'), skip = $('.f-skip'), rest = $('.f-rest');
  const lights = [...root.querySelectorAll('.f-rounds i')];
  again.addEventListener('click', onAgain);
  skip.addEventListener('click', onSkip);
  $('#ringBack').addEventListener('click', onBack);
  foes.addEventListener('click', e => {
    const b = /** @type {HTMLElement} */ (e.target).closest('button');
    if (b && !b.classList.contains('on')) onPick(b.dataset.foe);
  });
  for (const b of bubbles) b.addEventListener('animationend', () => { b.hidden = true; });
  let shown = '', bells = 0, confetti = 0;              // the big words on show (the page changes only when they do); the bells rung; the confetti fired

  /** The tap-anywhere layer is there while the replay, the photo or the corner break shows. */
  const tapLayer = () => { skip.hidden = replay.hidden === true && photo.hidden === true && rest.hidden === true; };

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
    /** The confetti cannons fired (counted for the tests). */
    confetti() { root.dataset.confetti = String(++confetti); },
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
    /**
     * The judges of a round decided on points: paddles = who each of the three gives it to (0 his robot, 1 the other; in
     * the order of JUDGED), line = why, in words; null hides them.
     * @param {number[] | null} paddles
     * @param {string} [line]
     */
    judges(paddles, line = '') {
      judges.hidden = !paddles;
      root.dataset.judges = paddles ? paddles.join('') : '';
      if (!paddles) return;
      [...judges.querySelectorAll('.f-judge')].forEach((j, k) => { /** @type {HTMLElement} */ (j).dataset.w = String(paddles[k]); });
      judges.querySelector('b').textContent = line;
      repop(judges, 'in');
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
    /**
     * The round lights: winners = who won each of the three rounds (0 his robot, 1 the other, −1 not played yet), now =
     * the round being fought (0 … 2; −1 none: the fight is over) – its light pulses.
     * @param {number[]} winners
     * @param {number} now
     */
    rounds(winners, now) {
      lights.forEach((l, i) => { l.dataset.w = String(winners[i]); l.classList.toggle('now', i === now); });
      root.dataset.rounds = winners.map(w => (w < 0 ? '-' : w)).join('');
    },
    /** The corner break between two rounds (on): a ring of light fills up, and a tap anywhere goes on; or (off) it is over. */
    rest(on) {
      rest.hidden = !on;
      root.dataset.rest = on ? '1' : '';
      if (on) rest.style.setProperty('--p', '0');
      tapLayer();
    },
    /** His robot drinks its swig of oil (on) or has done (for the tests). */
    swig(on) { root.dataset.swig = on ? '1' : ''; },
    /** The camera is close on a robot playing to the crowd (on) or has gone back (for the tests). */
    closeup(on) { root.dataset.closeup = on ? '1' : ''; },
    /** How much of the corner break has gone (0 … 1): the ring of light. */
    restTime(share) { rest.style.setProperty('--p', share.toFixed(3)); },
    /** Show "Aftur!" and the opponents (on) or hide them. */
    again(on) { again.hidden = foes.hidden = !on; },
    /**
     * The best moment again (on): the film bars and the badge, and a tap anywhere goes on; or (off) back to the bout.
     * moment = what it shows (for the tests): how his robot won the last round ('out', 'ko', 'points': the moment that
     * decided it) or 'best' (his best moment of a lost fight).
     * @param {boolean} on
     * @param {string} [moment]
     */
    replay(on, moment = '') {
      replay.hidden = !on;
      tapLayer();
      root.dataset.replay = on ? '1' : '';
      root.dataset.moment = on ? moment : '';
    },
    /**
     * The photo: the picture frozen in a white frame with its caption – belt = the opponent whose belt is new (its belt
     * in its colours, "Meistarabelti!"), '' after a lost bout (a star, "Næstum!"); null takes the photo away. A tap anywhere
     * goes on.
     * @param {string | null} belt
     */
    photo(belt) {
      photo.hidden = belt === null;
      tapLayer();
      root.dataset.photo = belt === null ? '' : belt || 'almost';
      if (belt === null) return;
      const badge = photo.querySelector('.f-badge');
      badge.className = `f-badge ${belt ? `belt-${belt}` : ''}`;
      badge.innerHTML = iconSvg(belt ? 'belt' : 'star');
      photo.querySelector('b').textContent = belt ? T.fight.belt : T.fight.lost;
      repop(photo.querySelector('.f-shot'), 'in');
    },
    /** The camera's flash: the screen goes white for a blink. */
    flash() { repop(flash, 'go'); },
    /** Take the screen off the page for good. */
    remove() { root.remove(); },
  };
}
