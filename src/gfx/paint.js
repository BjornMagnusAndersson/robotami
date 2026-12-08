// @ts-check
/* ---------------------------------------------------------------
   Paint: the gem colours and metals (keys are saved in robots – never
   rename one; see PARTS.md "Paint" in the notes) and the shared
   materials made from them. Every part asks for its materials here,
   so each colour exists once on the GPU however many parts use it.
   --------------------------------------------------------------- */
import { Color, MeshPhysicalNodeMaterial, MeshStandardNodeMaterial } from 'three/webgpu';
import {
  normalView, normalViewGeometry, positionGeometry, positionViewDirection, hash, vec2, vec3, float, floor, fract, dot, color, mix, step, smoothstep,
  mx_noise_float, materialEmissive, uv, userData,
} from 'three/tsl';
import { lively, motionTime as time } from './motion.js';   // every paint that moves by itself stands still with calm motion
import { bend } from './drape.js';
import { LETTERS, EGG_PAINT } from '../rewards/egg.js';

/** Chapter 10's own paint (Vélmennið vinnur): his once its Lokaverk is done (src/ui/paint.js) – never rename. */
export const CHAPTER_PAINT = 'blueprint-gold';

/**
 * Gem colours: candy paint over metal. The last row are special finishes that arrive as gifts
 * (src/rewards/gifts.js) – one that all six letters of the letter hunt unlock, and chapter 10's (CHAPTER_PAINT): each has its own recipe in FINISHES
 * below; its colour here is what a light shows.
 */
export const GEMS = {
  emerald: 0x11a66a, peridot: 0x9ccb2d, amber: 0xffaa00, citrine: 0xf2c200, topaz: 0xf08a24,
  ruby: 0xd3123f, garnet: 0x8e1b2e, 'rose-quartz': 0xf06a9e, amethyst: 0x8a4fd8, sapphire: 0x1f4fd1,
  aquamarine: 0x3fc6e0, turquoise: 0x1fb5a8, onyx: 0x17171c, pearl: 0xf2eee6,
  stardust: 0x1b2a8c, opal: 0xdff1f4, lava: 0xff5a1c, plasma: 0xff3df0, ice: 0xbfe9ff, aurora: 0x22d6a0, sunstone: 0xffa928,
  [EGG_PAINT]: 0xffc247,   // the letter hunt's own paint (src/rewards/egg.js): found, not given
  [CHAPTER_PAINT]: 0xf2b640,   // the engineer's gold (chapter 10's card): earned, not given
};

/**
 * Metals: [colour, roughness, shine]. Chrome, gold, cobalt, rose gold and the rainbow metal arrive as gifts.
 * shine (1 when left out) makes a mirror-smooth metal throw back more light than it gets: a true mirror of our
 * dim workshop would look almost black.
 */
export const METALS = {
  steel: [0xc8cdd3, 0.32], gunmetal: [0x4a5058, 0.4], titanium: [0x9aa3ae, 0.28], chrome: [0xe8ebee, 0.06, 2.2],
  brass: [0xc9a13b, 0.3], copper: [0xc46a3a, 0.3], bronze: [0x8c6a3b, 0.4], gold: [0xffc247, 0.22],
  cobalt: [0x2458e0, 0.24], 'rose-gold': [0xf0a08c, 0.22], rainbow: [0xc4b0ff, 0.16, 2.2],
};

/** The colours a robot's own lights (eyes, core ring, antenna tip) can have. Cyan is the one every robot starts with. */
export const GLOWS = { cyan: 0x3fd8ff, red: 0xff3526, lime: 0x7dff3a, pink: 0xff5fc8, violet: 0xa06bff, gold: 0xffc247 };

/** The servos' own colours, by number (1, 2, 3 …; src/sim/limbs.js numbers them). Never cyan first: that is power. */
const SERVO_COLORS = [GLOWS.pink, GLOWS.lime, GLOWS.gold, GLOWS.violet, GLOWS.red, GLOWS.cyan];

/**
 * The colour of servo number `number`: its glow on the robot and its button in the hall's picker (the program
 * blocks will name a servo by the same number and colour).
 * @param {number} number
 */
export const servoColor = number => SERVO_COLORS[(number - 1) % SERVO_COLORS.length];

const cache = new Map();

// Patterns on a surface (flakes, glitter, cracks, swirls) are worked out from where the point sits on the shape as it
// was made (positionGeometry), so they stay stuck to the surface – also on a robot drawn as one skinned mesh, whose
// pieces move away from where they were glued (src/parts/build.js).

/** One material per key, made the first time it is asked for. */
function cached(key, make) {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key);
}

/**
 * Metal flake: every tiny cell of the surface gets its own slightly tilted normal, so the
 * paint under the clear coat sparkles as the robot turns. The clear coat itself stays smooth.
 */
const flakeNormal = (size, strength) => {
  const cell = floor(positionGeometry.mul(size));
  const n = dot(cell, vec3(1, 57, 113));
  const tilt = vec3(hash(n), hash(n.add(1)), hash(n.add(2))).sub(0.5).mul(strength);
  return normalView.add(tilt).normalize();
};

/**
 * Glitter: a few of the surface's tiny cells hold a round speck that flashes, each in its own rhythm.
 * size = cells per unit, amount = the share of cells with a speck (0–1). Returns a glow colour (bright enough to bloom).
 */
const glitter = (size, tint, amount) => {
  const grid = positionGeometry.mul(size), n = hash(dot(floor(grid), vec3(1, 57, 113)));
  const speck = float(1).sub(smoothstep(0.12, 0.42, fract(grid).sub(0.5).length()));
  const flash = time.mul(n.mul(3).add(1.5)).add(n.mul(40)).sin().mul(0.5).add(0.5).pow(4);
  return color(tint).mul(step(1 - amount, n)).mul(speck).mul(flash.mul(7).add(0.8));
};

/** Every colour of the rainbow in turn as t goes from 0 to 1 (and round again). */
export const rainbow = t => vec3(0, 0.33, 0.67).add(t).mul(Math.PI * 2).cos().mul(0.5).add(0.5);

/** How squarely the surface faces the eye: 1 = straight on, 0 = at its edge. Colours that depend on it shimmer as the robot turns. */
const facing = normalView.dot(positionViewDirection).clamp();

/**
 * The special finishes (gifts): what each changes on the ordinary gem coat. Keys as in GEMS.
 * They only add maths to the material: no pictures, nothing extra to draw.
 */
/** A thin line along every whole number of v (1 on the line, 0 off it): the grid of the blueprint gold. */
const gridLine = v => float(1).sub(smoothstep(0.03, 0.07, fract(v)));

const FINISHES = {
  /** Night blue with twinkling stars. */
  stardust(m) { m.metalness = 0.6; m.normalNode = flakeNormal(90, 0.3); m.emissiveNode = glitter(24, 0xcfe0ff, 0.06); },
  /** Mother-of-pearl: milky white with soft rainbow colours that move as it turns. */
  opal(m) {
    m.metalness = 0.15; m.roughness = 0.22;
    const shift = facing.mul(1.3).add(mx_noise_float(positionGeometry.mul(1.4)).mul(0.35));
    m.colorNode = mix(color(GEMS.opal), rainbow(shift), 0.42);
  },
  /** Black rock with glowing cracks that breathe. */
  lava(m) {
    const crack = float(1).sub(smoothstep(0.015, 0.09, mx_noise_float(positionGeometry.mul(1.3)).abs()));
    m.metalness = 0; m.clearcoat = 0.25;
    m.colorNode = color(0x1d1513);
    m.roughnessNode = mix(float(0.8), float(0.35), crack);
    m.emissiveNode = mix(color(0xff3a08), color(0xffc23a), crack.pow(3)).mul(crack).mul(time.mul(1.3).sin().mul(0.4).add(1.6));
  },
  /** Dark glass with thin threads of pink and blue light that drift slowly inside. */
  plasma(m) {
    const swirl = mx_noise_float(positionGeometry.mul(1.1).add(vec3(0, time.mul(0.25), time.mul(0.1))));
    const thread = float(1).sub(swirl.mul(7).sin().abs()).pow(6);
    m.metalness = 0.2; m.roughness = 0.15;
    m.colorNode = color(0x1a0a33);
    m.emissiveNode = mix(color(0xff2ad4), color(0x2a9bff), swirl.mul(0.9).add(0.5).clamp()).mul(thread.mul(1.9).add(0.1));
  },
  /** Frosty pale blue, rough like snow, with glinting crystals. */
  ice(m) { m.metalness = 0.1; m.roughness = 0.36; m.normalNode = flakeNormal(40, 0.45); m.emissiveNode = glitter(28, 0xffffff, 0.04); },
  /** Northern lights: green and violet bands that drift slowly up the part. */
  aurora(m) {
    const wobble = mx_noise_float(positionGeometry.mul(0.9).add(vec3(time.mul(0.2), 0, 0))).mul(2.5);
    const wave = positionGeometry.y.mul(1.5).add(wobble).add(time.mul(0.6)).sin().mul(0.5).add(0.5);
    const band = mix(color(0x14e89a), color(0x8a3cff), wave);
    m.metalness = 0.5; m.roughness = 0.22;
    m.colorNode = band.mul(0.5);
    m.emissiveNode = band.mul(wave.sub(0.5).abs().mul(0.7).add(0.06));
  },
  /** Golden orange full of glitter. */
  sunstone(m) { m.metalness = 0.75; m.roughness = 0.24; m.normalNode = flakeNormal(70, 0.35); m.emissiveNode = glitter(24, 0xffe9a8, 0.07); },
  /**
   * Magnað gull (the letter hunt): shiny gold with thin slanting stripes in the six letters' colours, one after the
   * other, a gleam that sweeps along them and a little glitter.
   */
  [EGG_PAINT](m) {
    const along = positionGeometry.y.mul(2.4).add(positionGeometry.x.mul(1.4)).add(positionGeometry.z.mul(1.0));
    const k = fract(along), which = floor(along).mod(LETTERS.length);
    const line = smoothstep(0.39, 0.43, k).mul(float(1).sub(smoothstep(0.57, 0.61, k)));      // a stripe in the middle of each band
    const tint = LETTERS.slice(1).reduce((c, l, i) => mix(c, color(l.colour), step(i + 0.5, which)), /** @type {any} */ (color(LETTERS[0].colour)));
    const gleam = along.mul(0.9).sub(time.mul(1.7)).sin().mul(0.5).add(0.5).pow(6);
    m.metalness = 0.85; m.roughness = 0.2;
    m.normalNode = flakeNormal(80, 0.28);
    m.colorNode = mix(color(GEMS[EGG_PAINT]), tint, line.mul(0.8));
    m.emissiveNode = tint.mul(line).mul(gleam.mul(2.4).add(0.3)).add(color(0xffd27a).mul(gleam.mul(0.2))).add(glitter(26, 0xfff2c0, 0.05));
  },
  /**
   * Teikningagull (chapter 10's paint, CHAPTER_PAINT): deep polished gold with an engineer's fine grid of thin glowing
   * cyan lines on it, like a blueprint – a gleam sweeps along the lines now and then.
   */
  [CHAPTER_PAINT](m) {
    const p = positionGeometry.mul(2.6);
    const grid = gridLine(p.x).max(gridLine(p.y)).max(gridLine(p.z));
    const gleam = p.x.add(p.y).mul(0.6).sub(time.mul(1.4)).sin().mul(0.5).add(0.5).pow(8);
    m.metalness = 0.9; m.roughness = 0.18;
    m.normalNode = flakeNormal(90, 0.18);
    m.colorNode = mix(color(GEMS[CHAPTER_PAINT]), color(0x3fd8ff), grid.mul(0.55));
    m.emissiveNode = color(0x3fd8ff).mul(grid).mul(gleam.mul(2.2).add(0.3));
  },
};

/** A new gem coat material (see gem). */
function gemCoat(key) {
  const m = new MeshPhysicalNodeMaterial({
    color: GEMS[key] ?? GEMS.emerald, metalness: 0.35, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.03,
  });
  m.normalNode = flakeNormal(160, 0.12);
  m.clearcoatNormalNode = normalViewGeometry;
  if (Object.hasOwn(FINISHES, key)) FINISHES[key](m);
  return m;
}

/** The gem coat: tinted metallic base with sparkling flakes under a glossy clear coat (car paint), or a special finish. */
export const gem = key => cached('gem:' + key, () => gemCoat(key));

/**
 * A metal: steel, brass … with a faint brushed roughness variation so highlights aren't flat.
 * The rainbow metal is every colour at once: which one shows depends on how the surface faces the eye.
 */
export const metal = key => cached('metal:' + key, () => bareMetal(key));

/** A new metal material (see metal). */
function bareMetal(key) {
  const [hex, rough, shine = 1] = METALS[key] ?? METALS.steel;
  const m = new MeshStandardNodeMaterial({ metalness: 1, roughness: rough });
  m.roughnessNode = float(rough).add(mx_noise_float(positionGeometry.mul(vec3(40, 2, 40))).mul(0.06));
  m.colorNode = (key === 'rainbow' ? mix(rainbow(facing.mul(1.1).add(positionGeometry.y.mul(0.22))), vec3(1), 0.2) : color(hex)).mul(shine);
  return m;
}

/** Glowing parts (eyes, lights, the tip of an antenna). Strength > 1 makes them bloom. */
export const glow = (hex, strength = 4) => cached(`glow:${hex}:${strength}`, () =>
  new MeshStandardNodeMaterial({ color: 0x000000, emissive: hex, emissiveIntensity: strength, roughness: 0.4 }));

/** A glow that breathes: brighter and dimmer about every 1.5 seconds (the marker round a chosen part). */
export const pulse = hex => cached('pulse:' + hex, () => {
  const m = new MeshStandardNodeMaterial({ color: 0x000000, roughness: 0.4 });
  m.emissiveNode = color(hex).mul(time.mul(4).sin().mul(1.5).add(4));
  return m;
});

/**
 * The light of a row of lamps with a wave chasing along it (the light bar): how bright a lamp is depends on where it
 * sits along the row (x on the shape as it was made; a lamp every `pitch` units) and on the time. The colour is the
 * material's own glow colour, so a robot's copy of it can be recoloured and put out (src/gfx/eyeglow.js).
 */
export const chase = (hex, pitch = 0.4) => cached(`chase:${hex}:${pitch}`, () => {
  const m = new MeshStandardNodeMaterial({ color: 0x000000, emissive: hex, emissiveIntensity: 6, roughness: 0.3 });
  const wave = positionGeometry.x.div(pitch).round().mul(1.25).sub(time.mul(5)).sin().mul(0.5).add(0.5).pow(3);
  m.emissiveNode = materialEmissive.mul(mix(float(0.6), wave, lively).add(0.12));           // calm motion: every lamp shines steadily
  return m;
});

/**
 * The face of an eye screen: two round eyes of light with dark pupils and a glint, on a w × h screen (units; drawn on
 * a shape's 0–1 picture coordinates). They blink now and then, wander a little by themselves (with calm motion they
 * are open and look straight ahead), and look the way the
 * mesh's own userData.gaze says (a Vector2 from −1 to 1: x = to the screen's own +X side, y = up) – so each screen
 * looks its own way with one shared material. Its userData.face (a Vector3) is the robot's face now (its personality,
 * src/gfx/character.js): x = how open the lids are (1 wide open), y = how much the eyes curve into happy arcs "^ ^"
 * (their pupils hidden), z = a wink (−1 the eye on the screen's −X side shut, 1 the other). The colour is the
 * material's own glow colour, like chase().
 */
export const eyes = (hex, w, h) => cached(`eyes:${hex}:${w}:${h}`, () => {
  const m = new MeshStandardNodeMaterial({ color: 0x000000, emissive: hex, emissiveIntensity: 2.2, roughness: 0.3 });
  const p = uv().sub(0.5).mul(vec2(w, h));
  const wander = vec2(time.mul(0.63).sin().mul(time.mul(0.21).add(1).sin()), time.mul(0.47).sin().mul(0.6)).mul(0.4);
  const look = /** @type {any} */ (userData('gaze', 'vec2')).mul(lively).add(wander).clamp(-1, 1).mul(vec2(0.075, 0.06));
  const face = /** @type {any} */ (userData('face', 'vec3')), lids = float(face.x), arcs = float(face.y), wink = float(face.z);
  const blink = smoothstep(0.93, 0.985, float(1).sub(fract(time.div(3.7)).sub(0.5).abs().mul(2)));   // 1 for a moment every 3.7 s (open at time 0: calm motion)
  const open = float(1).sub(blink.mul(0.9)).mul(lids.max(0.06));
  /**
   * One eye, its middle x units from the screen's: the lit round (a band arching over a happy eye; shut in a wink), the
   * dark pupil where it looks, a glint on the pupil.
   */
  const eye = x => {
    const lid = open.mul(float(1).sub(wink.mul(Math.sign(x)).clamp(0, 1).mul(0.92)));
    const q = p.sub(vec2(x, 0)), s = vec2(q.x, q.y.div(lid));
    const arc = mix(float(1), smoothstep(0.17, 0.195, s.sub(vec2(0, -0.13)).length()), arcs);   // a happy eye: its lower part taken away
    const white = float(1).sub(smoothstep(0.2, 0.225, s.length())).mul(arc);
    const pupil = smoothstep(0.105, 0.125, q.sub(look).length());
    const glint = float(1).sub(smoothstep(0.02, 0.035, q.sub(look).sub(vec2(0.035, 0.04)).length()));
    return white.mul(mix(pupil.mul(0.97).add(0.03).add(glint), float(1), arcs));
  };
  const lit = eye(-0.29).add(eye(0.29));
  const lines = step(0.5, fract(uv().y.mul(24))).mul(0.2).add(0.8);                           // fine screen lines
  m.emissiveNode = materialEmissive.mul(lit.mul(lines).add(0.035));
  return m;
});

/**
 * Paint that waves like cloth in the wind: the gem coat or metal of colour `key`, on a sheet `length` long along Z
 * (sheet() in shapes.js) that is held along its +Z end – the further from there, the more it sways from side to side.
 * One per colour and length; only the picture moves (the shape itself and its box stay).
 */
export const waving = (key, length) => cached(`waving:${key}:${length}`, () => {
  const m = Object.hasOwn(GEMS, key) ? gemCoat(key) : bareMetal(key), free = positionGeometry.z.negate().add(length / 2).div(length);
  const sway = free.mul(5.5).sub(time.mul(4.2)).add(positionGeometry.y.mul(1.4)).sin().mul(free).mul(0.15);
  m.positionNode = positionGeometry.add(vec3(sway, 0, 0));
  return m;
});


/**
 * Paint for a cape's cloth: the gem coat or metal of colour `key` on cloth `length` long that hangs and swings (the bend
 * in src/gfx/drape.js: it reads its mesh's own userData.swing, so each cape swings its own way with one shared material).
 * One per colour and length; only the picture moves.
 */
export const swinging = (key, length) => cached(`swinging:${key}:${length}`, () => {
  const m = Object.hasOwn(GEMS, key) ? gemCoat(key) : bareMetal(key);
  m.positionNode = bend(length);
  return m;
});

/** Black rubber for tyres – or, with a colour, matte rubber of that colour (a free wheel's grey hub). */
export const rubber = (hex = 0x141416) => cached(`rubber:${hex}`, () => new MeshStandardNodeMaterial({ color: hex, roughness: 0.85 }));

const INK_LIGHT = 0.5;            // ink is at least this light (HSL), so a dark paint (onyx, garnet) still glows on the floor
const inkColor = new Color(), inkHsl = { h: 0, s: 0, l: 0 };
/**
 * The colour (a number) a pen painted `key` draws with (the Pennaarmur's ink: its main paint) – a gem's or a metal's
 * colour, lifted to INK_LIGHT if it is darker. An unknown key draws in ruby.
 * @param {string} key
 */
export function inkOf(key) {
  inkColor.setHex(GEMS[key] ?? METALS[key]?.[0] ?? GEMS.ruby).getHSL(inkHsl);
  return inkColor.setHSL(inkHsl.h, inkHsl.s, Math.max(INK_LIGHT, inkHsl.l)).getHex();
}

/** Glossy black glass (visors, screens). */
export const glass = () => cached('glass', () =>
  new MeshPhysicalNodeMaterial({ color: 0x05070a, metalness: 0, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.02 }));

/**
 * The materials a part paints itself with: main (gem coat or bare metal), metal (joints, trim), stripe (the
 * stripes' gem, or null for none), `pattern`, the stripes' pattern key (see src/gfx/stripes.js) – and `glow`, the
 * colour (a number) of the part's own lights, for parts that have some (the brain's eyes) – and `keys`, the colour
 * keys of main and stripe (null: no stripes), for a part that makes its own kind of paint from them (a flag's cloth).
 * @param {Paint} paint
 */
export const lookOf = paint => ({
  keys: { main: paint.main, stripe: paint.stripe?.color ?? null },
  main: Object.hasOwn(GEMS, paint.main) ? gem(paint.main) : metal(paint.main),
  metal: metal(paint.metal),
  stripe: paint.stripe ? gem(paint.stripe.color) : null,
  pattern: paint.stripe?.pattern ?? null,
  glow: GLOWS[paint.glow] ?? GLOWS.cyan,
});
