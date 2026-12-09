/* Screenshot the built game, to look at it (open the PNG with Read afterwards). Run npm run build first.

     npm run shot                                 → tools/shot.png after the game is ready + 4 s
     npm run shot -- --wait=8000 --size=1366x1024 --webgl --start --drag=-600,0 --zoom=5 --menu --out=tools/x.png

   --loading takes the picture while the game is still starting (the processor slowed 5 times, so there is time), --wait
   ms after the page opens; --poke (with --old) pokes Hannes's orb there first, --before=ms after the page opens, and takes the picture --wait=ms
   after he answered.
   --webgl forces the WebGL 2 fallback; --old is the player's iPad as near as Chrome gets (tools/browser.mjs OLD_IPAD:
   1366×1024 at 2 screen pixels per CSS pixel, Safari 16's gaps – so the 'floor' tier – but a processor at full speed); --fps shows the live speed display; --tier=ultra (high, medium, low) holds that
   quality tier (a new device starts at medium otherwise); --start presses "Byrja" (and skips the
   opening show with a tap); --show presses "Byrja" and lets the opening show play (--wait=2500 is the middle of it;
   --calm turns reduced motion on for the page); --hall presses "Byrja" and then "Prófa" (the test hall); --ring presses
   "Byrja" and then "Bardagi" (the ring: the entrance, about 6 s, then 3 s of countdown and the bout – --wait=ms picks the moment); --foe=flippi:8 puts that opponent in the ring and makes 8 the next bout's seed; --belts=kubbur,flippi gives his robot those belts (src/arena/belts.js; /kubbur after it the next robot's); --hold=key:ms,key:ms… then holds drive buttons one after
   the other (keys: up down left right armUp armDown open close boost); --unplug=i taps plug ring i (before the holds);
   --dance=ms taps the dance button (after the holds) and lets the robot dance that long;
   --drag=dx,dy orbits the camera by dragging that many pixels;
   --zoom=N scrolls N steps closer (negative: further away);
   --name taps Hannes's name (it unfolds into its words; use with --start); --menu opens the grown-up menu (answering
   its gate's sum); --gate holds the gear and leaves the gate's sum unanswered; --until=selector waits (after --wait, up
   to 3 minutes) until that element shows and --after=ms more (--ring --until="#fight .f-judges": the judges' paddles); --see=selector (last of all) scrolls
   that element into the middle of whatever it scrolls in (--menu --see="[data-setting=reportHome]": the report switch);
   --wires presses "Byrja" and then "Víra" (wiring mode: the robot as a hologram, its ports and cables);
   --do="#paintOpen;@380,400;[data-key=ruby]" taps things in order after the start, half a second apart: a CSS selector
   taps that element, @x,y taps that point of the screen (e.g. a part of the robot), hold=key:ms holds a drive button, wait=ms waits,
   orbit=dx,dy and zoom=N move the camera as --drag and --zoom do (e.g. --build --do="orbit=-650,60;[data-tab=mover];[data-part=mover-wheel];@x,y;wait=1900":
   a wheel put on, seen from behind while its cable lays itself)
   (e.g. --hall --robot=mowerCar --do="#garden;#gardenGo;hold=up:900": into the garden, then drive). --start --build
   --do=#weightOpen turns the weight view on (the support shape, the centre of weight and its plumb line).
   --date=2026-12-15 moves the page's clock to that day (the game then shows the gifts waiting on it);
   --waiting=gift-octopus,… saves every other gift as opened already, so only those wait (with --date on or after their day).
   --wish=hill makes that Hannes's wish of the day (src/rewards/wishes.js), not told yet, in a save that knows Prófa
   already (so he says the wish 7 s after the opening show instead of "press Test"); --wish=hill:done – done already.
   --learned=s1-part,… saves those lessons as finished, and a notebook page for each one with a guess (the course map
   shows their ticks; use --do to open it, "#courseOpen;#notebookOpen" opens the notebook;
   --do="#courseOpen;[data-lesson=s1-part];#lessonWhyOpen" shows a finished lesson's Hvers vegna card).
   --build opens the build screen ("Smíða", after --start) and waits for the tray's pictures; --drag-part=id then picks
   that part up and holds it over the robot, snapped onto a socket (--socket=n:socket chooses which; none: floating free), for the picture;
   --drop then lets it go there (on a part of its kind: a swap) – the picture --wait ms into the assembly show.
   --robot=name puts another robot on the pad: an example build from tools/builds.mjs (crane, plateCar … hungryCar, lightningCar …) or a weird
   fuzz robot (fuzz:1:23, see tools/fuzz.mjs).
   --clip=x,y,w,h takes only that part of the picture (with a big --size, a close look at something small).
   --gear=fast (or strong) gives every wheel of the robot on the pad that gear (the cog on its hub; --learned=c8-hill opens the
   round menu's gear button).
   --mood=showoff gives the robot on the pad (the starter robot, or --robot's) that personality (cheerful, shy, showoff,
  sleepy: D-149) – its face, and its idle move about 4 s after the last touch (Syfjaður dozes off after 6 s); --move=ms
  waits (after --wait) for a robot to begin a move by itself (an idle move, an answer, a bow) and takes the picture that
  many ms into it (--mood=showoff --start --wait=0 --move=600: mid-swagger); --swig=ms (with --ring) waits for his robot's
  swig of oil (at the end of the entrance) and takes the picture that many ms into it (--ring --wait=0 --swig=1400);
  --swig=ms:n the n-th swig (2: in the first corner break); --crowd=ms (with --ring) waits for the close-up on a robot playing to the
  crowd (src/scenes/closeup.js) and takes the picture that many ms into it;
  --robots=N fills the garage with N robots first (new robots on every base and copies of the starter robot, each in
   its own colours and with a name); --garage presses "Byrja" and opens the garage ("Bílskúr"), and waits until every
   card has its picture.
   --lab presses "Byrja" and then "Forrita" (the lab); --program=N saves a row of N blocks for the robot first (forward,
  turns and say in turn; with --robot for that robot, else the starter robot), e.g. --robot=superBrain --program=15 --lab; --program=square: Aftur 4 × [⬆ 2, ↻]; --program=dash: ⬆ 5, ⬆ 5 (off the theatre's front);
  --shelf=N puts N programs on his shelf (tools/builds.mjs sampleShelf; --do=#labShelf opens it).
  --bands=count:2,… sets his bands in those math areas (a lesson runs at its band for them: --bands=count:2 and
  --do="#courseOpen;[data-lesson=c10-courier];#lessonGo" opens Sendillinn by the squares' names).
  --egg=m,a,… saves those letters of the letter hunt as found (src/rewards/egg.js; --egg=all: every one – the paint is his,
  and --do=#eggHolder plays the name's unfold again).
  --diary writes a sample diary first (tools/diary-sample.mjs: the mockup's week, 18–24 Jan 2027 – use it with
   --date=2027-01-21); the menu opens on Námsferill (the learning report): --report=week (or month) picks its tab,
   --all opens its "Sýna allt". --tab=settings|backup|device|about (with --menu) opens another tab of the menu;
   --licences is --tab=about with the licences loaded. --scroll=px scrolls the menu's tab down.
   Prints any logged error codes; with --menu also the version, graphics backend, quality tier and fps. */
import { openChrome, newPage, waitReady, start, settled, holdDrive, holdGear, orbit, zoom, openBuild, sweepSockets, OLD_IPAD } from './browser.mjs';
import '../src/parts/index.js';
import { freshState, KEY } from '../src/core/save.js';
import { starterRobot } from '../src/parts/starter.js';
import { bases, newRobot } from '../src/workshop/garage.js';
import { withPaint } from '../src/workshop/repaint.js';
import { BUILDS, POWER_BUILDS, dashRow, sampleRow, sampleShelf, squareRow } from './builds.mjs';
import { randomRobot } from './fuzz.mjs';
import { canGearPart } from '../src/parts/gear.js';
import { PARTS } from '../src/parts/registry.js';
import { sampleBook } from './diary-sample.mjs';
import { GIFTS, dayOf } from '../src/rewards/gifts.js';
import { freshWishes } from '../src/rewards/wishes.js';
import { freshHelp } from '../src/core/help.js';
import { LESSONS } from '../src/learn/course.js';
import { LETTERS } from '../src/rewards/egg.js';

const COATS = ['ruby', 'sapphire', 'amethyst', 'citrine', 'turquoise', 'onyx', 'pearl', 'garnet', 'emerald', 'topaz', 'aquamarine', 'rose-quartz'];
const NAMES = ['Bolta-Bjartur', 'Skrúfu-Sóley', 'Neista-Kalli', 'Króm-Lóa', 'Túrbó-Tóti', 'Gír-Gunna', 'Segul-Siggi', 'Píp-Palli', 'Þrumu-Rúna', 'Kubba-Dóri', 'Stál-Stína', 'Vél-Valdi'];

/** n robots for the garage: the bases first (each with a brain), then copies of the starter robot, all in other coats. */
function garageOf(n) {
  return Array.from({ length: n }, (_, i) => {
    const robot = i < bases().length ? newRobot(bases()[i].id, { id: '', name: '' }) : starterRobot();
    return { ...withPaint(robot, robot.parts.map(p => p.n), { main: COATS[i % COATS.length] }), id: `r${String(i).padStart(3, '0')}`, name: NAMES[i % NAMES.length] };
  });
}

const arg = (name, fallback) => (process.argv.find(a => a.startsWith(`--${name}=`)) || '').slice(name.length + 3) || fallback;
const flag = name => process.argv.includes(`--${name}`);
const [width, height] = flag('old') ? [OLD_IPAD.width, OLD_IPAD.height] : arg('size', '1180x820').split('x').map(Number);
const out = arg('out', 'tools/shot.png');

const chrome = await openChrome();
try {
  const page = await newPage(chrome.browser, { ...(flag('old') && { ...OLD_IPAD, cpu: 1 }), ...(flag('loading') && { cpu: 5 }), width, height, date: arg('date') });
  const query = [flag('webgl') && 'webgl', flag('fps') && 'fps', arg('tier') && `tier=${arg('tier')}`].filter(Boolean).join('&');
  if (flag('calm')) await page.emulateMedia({ reducedMotion: 'reduce' });
  if (arg('robots') || arg('robot') || arg('gear') || arg('mood') || arg('waiting') || arg('wish') || arg('learned') || arg('program') || arg('shelf') || arg('egg') || arg('bands') || arg('foe') || arg('belts')) {   // the save is written from another page of the site, before the game opens
    await page.goto(chrome.url + 'manifest.webmanifest');
    const one = arg('robot')?.startsWith('fuzz:') ? randomRobot(arg('robot').slice(5)).data : (BUILDS[arg('robot')] ?? POWER_BUILDS[arg('robot')])?.();
    const robots = (arg('robot') || arg('gear') || arg('mood') ? [{ ...(one ?? starterRobot()), id: 'r000', name: 'Prufa' }] : arg('robots') ? garageOf(Number(arg('robots'))) : [])
      .map(r => (arg('mood') ? { ...r, personality: arg('mood') } : r))
      .map(r => (arg('gear') ? { ...r, parts: r.parts.map(p => (canGearPart(PARTS.get(p.part)) ? { ...p, gear: arg('gear') } : p)) } : r));
    const waiting = arg('waiting', '').split(',');
    const state = { ...freshState(), robots, ...(arg('waiting') && { gifts: { opened: GIFTS.map(g => g.id).filter(id => !waiting.includes(id)) } }) };
    if (arg('program')) state.lab.programs[arg('robot') ? 'r000' : 'starter'] = arg('program') === 'square' ? squareRow() : arg('program') === 'dash' ? dashRow() : sampleRow(Number(arg('program')));
    if (arg('shelf')) state.lab.shelf = sampleShelf(Number(arg('shelf')));
    if (arg('foe')) { const [foe, bouts = '0'] = arg('foe').split(':'); state.fights = { ...state.fights, bouts: Number(bouts), foe }; }
    if (arg('belts')) state.fights.belts = Object.fromEntries(arg('belts').split('/').map((list, i) => [robots[i]?.id ?? 'starter', list.split(',')]));
    if (arg('bands')) state.learning.bands = Object.fromEntries(arg('bands').split(',').map(p => p.split(':')).map(([area, band]) => [area, Number(band)]));
    if (arg('egg')) state.egg.found = arg('egg') === 'all' ? LETTERS.map(l => l.id) : arg('egg').split(',');
    for (const id of arg('learned', '').split(',').filter(Boolean)) {
      state.learning.lessons[id] = { t: 1, d: '2026-12-04', s: 0 };
      const { predict } = LESSONS.get(id);                // a lesson with a guess also gets a notebook page: the first choice guessed, the last happened (a flag: 7 squares measured)
      const last = predict?.choose?.at(-1), r = predict?.flag ? 7 : predict?.ranges ? predict.ranges[last][0] : predict?.answer ?? last;
      if (predict) state.learning.pages.push({ l: id, d: '2026-12-04', g: predict.choose?.[0] ?? 'f6', r });
    }
    if (arg('wish')) {
      const [id, done] = arg('wish').split(':');
      state.wishes = { ...freshWishes(), day: arg('date') || dayOf(new Date()), id, done: done === 'done' };
      state.help = { ...freshHelp(), done: { pressTest: 2 } };
    }
    await page.evaluate(([key, text]) => { localStorage.clear(); localStorage.setItem(key, text); }, [KEY, JSON.stringify(state)]);
  }
  if (flag('diary')) {                                   // a sample diary, written the same way
    await page.goto(chrome.url + 'manifest.webmanifest');
    await page.evaluate(text => localStorage.setItem('robotami.diary', text), JSON.stringify(sampleBook()));
  }
  await page.goto(chrome.url + (query ? '?' + query : ''));
  if (!flag('loading')) await waitReady(page);
  else if (flag('poke')) {                               // Hannes's orb on the loading screen, poked (the toy: src/ui/toy.js)
    await page.waitForTimeout(Number(arg('before', 6000)));
    // the processor back at full speed for the picture: slowed, the busy page draws its next frame only after the poke's
    // sparks and faces are over
    await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: 1 });
    const b = await page.locator('#toy .toy-home').boundingBox({ timeout: 10000 });   // (bounded: once the game is ready the toy is gone)
    await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);   // (a finger: --old is a touch screen)
    await page.waitForFunction(() => document.getElementById('toy').dataset.pokes);   // the busy page answers within a second or so
  }
  if (flag('start') || flag('hall') || flag('ring') || flag('show') || flag('wires') || flag('garage') || flag('lab')) await start(page, flag('show'));
  if (flag('garage')) {
    await page.click('#garageOpen');
    await page.waitForFunction(() => [...document.querySelectorAll('#garage .gr-card:not(.gr-unknown) img')].every(img => !img.hidden && img.complete), null, { timeout: 60000 }).catch(() => {});
  }
  if (flag('wires')) {
    await page.waitForTimeout(800);                      // the camera ends its glide out from the opening show first
    await page.click('#wireOpen');
  }
  if (flag('hall')) {
    await page.click('#test');
    await settled(page, 'hall');
  }
  if (flag('ring')) {
    await page.click('#ringOpen');
    await settled(page, 'ring');
  }
  if (flag('lab')) {
    await page.click('#labOpen');
    await settled(page, 'lab');
  }
  if (arg('unplug')) await page.click(`#drive .plug[data-plug="${arg('unplug')}"]`);
  for (const [key, ms] of (arg('hold', '') ? arg('hold').split(',') : []).map(h => h.split(':'))) await holdDrive(page, key, Number(ms));
  if (arg('dance')) {
    await page.click('#dance');
    await page.waitForTimeout(Number(arg('dance')));
  }
  if (flag('name')) await page.click('#hannesName');
  if (flag('build') || arg('drag-part')) await openBuild(page);
  for (const step of arg('do', '').split(';').filter(Boolean)) {
    if (step.startsWith('@')) await page.mouse.click(...step.slice(1).split(',').map(Number));
    else if (step.startsWith('hold=')) await holdDrive(page, ...step.slice(5).split(':').map((v, i) => (i ? Number(v) : v)));
    else if (step.startsWith('wait=')) await page.waitForTimeout(Number(step.slice(5)));
    else if (step.startsWith('orbit=')) await orbit(page, ...step.slice(6).split(',').map(Number));
    else if (step.startsWith('zoom=')) await zoom(page, Number(step.slice(5)));
    else await page.click(step);
    await page.waitForTimeout(500);
  }
  const [dx, dy] = arg('drag', '0,0').split(',').map(Number);
  if (dx || dy) await orbit(page, dx, dy);
  await zoom(page, Number(arg('zoom', 0)));
  if (arg('drag-part')) {
    const found = await sweepSockets(page, arg('drag-part'));
    const at = arg('socket') === 'none' ? [width * 0.62, height * 0.2] : found.get(arg('socket')) ?? [...found.values()][0];
    console.log('sockets:', [...found.keys()].join(' '));
    if (at) await page.mouse.move(...at, { steps: 4 });
    if (flag('drop')) await page.mouse.up();
  }
  await page.waitForTimeout(Number(arg('wait', 4000)));
  if (arg('until')) {                                    // then waits (up to 3 minutes) until that element shows, and `--after` ms more
    await page.locator(arg('until')).first().waitFor({ state: 'visible', timeout: 180000 }).catch(() => console.log(`${arg('until')} never showed`));
    await page.waitForTimeout(Number(arg('after', 0)));
  }
  if (arg('swig')) {                                     // the ring: that many ms into his robot's n-th swig of oil
    const [ms, n = '1'] = arg('swig').split(':'), swigging = on => page.waitForFunction(v => (document.getElementById('fight')?.dataset.swig ?? '') === v, on ? '1' : '', { timeout: 120000, polling: 16 });
    for (let i = 1; i < Number(n); i++) await swigging(true).then(() => swigging(false));
    await swigging(true).catch(() => console.log('no swig began'));
    await page.waitForTimeout(Number(ms));
  }
  if (arg('crowd')) {                                    // the ring: that many ms into the first close-up on a robot playing to the crowd
    await page.waitForFunction(() => document.getElementById('fight')?.dataset.closeup === '1', null, { timeout: 170000, polling: 16 }).catch(() => console.log('no close-up began'));
    await page.waitForTimeout(Number(arg('crowd')));
  }
  if (arg('move')) {                                     // a robot moving by itself (its character): that many ms into the move
    await page.waitForFunction(() => document.body.dataset.move, null, { timeout: 30000, polling: 16 }).catch(() => console.log('no move began'));
    await page.waitForTimeout(Number(arg('move')));
  }
  if (flag('menu') || flag('gate')) await holdGear(page, { answer: flag('menu') });
  if (flag('menu')) {
    if (arg('report')) await page.click(`#report [data-view="${arg('report')}"]`);
    if (flag('all')) for (const summary of await page.locator('#report details summary').all()) await summary.click();
    if (arg('tab') || flag('licences')) await page.click(`#menu [data-tab="${arg('tab', 'about')}"]`);
    if (flag('licences')) await page.waitForSelector('#licences .lc-entry, #licences .lc-list p');
    await page.locator('#menu .mn-body').evaluate((el, y) => { el.scrollTop = y; }, Number(arg('scroll', 0)));
    await page.waitForTimeout(300);
  }
  if (arg('see')) {
    await page.locator(arg('see')).first().evaluate(el => el.scrollIntoView({ block: 'center' }));
    await page.waitForTimeout(300);
  }
  await page.screenshot({ path: out, ...(arg('clip') && { clip: Object.fromEntries(arg('clip').split(',').map((v, i) => [['x', 'y', 'width', 'height'][i], Number(v)])) }) });
  const info = await page.evaluate(() => ({ menu: document.getElementById('menuInfo').textContent, errors: RA.list().map(e => `${e.code} ${e.detail} ${e.msg}`) }));
  console.log(out, '|', await page.evaluate(() => document.getElementById('status').textContent) || 'ready', flag('menu') ? '| ' + info.menu : '',
    flag('fps') ? '| ' + await page.evaluate(() => document.getElementById('fps')?.textContent) : '');
  console.log('errors:', info.errors.length ? info.errors : 'none', page.errors.length ? page.errors.slice(0, 5) : '');
} finally { await chrome.close(); }
