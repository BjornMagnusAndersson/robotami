// @ts-check
/* ---------------------------------------------------------------
   Robot share codes: a robot as a short line of text that can be
   sent to someone (a message, an e-mail) and pasted into their game,
   where the robot joins their garage.

   A code is  R<version>.<data>  – for example "R1.fc3LDoIw…". The data is
   the robot written as plain text (below), packed with the browser's
   own deflate (CompressionStream 'deflate-raw') and written in
   base64url (letters, digits, - and _), so it survives being pasted
   anywhere. Like the save, a code holds only ids (part, socket,
   colour): a part the receiving game doesn't know stays in the data
   and falls off only when the robot is built (RA-S06). A code from
   another version of the code format can't be read (RA-S07).

   The text (version 1):  parts | wires | name
     parts: one per part, split by ';'  →  id,parent,socket,turn,main,metal,pattern,colour,glow
            (the root has no parent or socket; empty fields at the end are left off; the parts are numbered
            1, 2, 3 … in this order, so parents and wires point at those numbers). The root's line has
            one more field: the robot's personality (src/parts/personality.js – the one it shows, so it
            stays the same robot in another game). A game from before personalities reads nine fields
            and passes over it; a code from before them has none, and the robot gets the one its new id
            gives. After it, a part with a gear (src/parts/gear.js) has one more: its gear, on any part's
            line – so a wheel's line, which has no personality, keeps that field empty (…,,fast). A game
            from before gears reads the fields it knows and passes over this one: the wheel stays as it was.
     wires: 'from>to' split by ','
     name:  the rest (any letters: it is last, so it needs no escaping)
   Ids never hold , ; | or >, so the text needs no quotes – it packs much
   smaller than JSON (the starter robot's code: 193 characters, with its personality).
   Pure: nothing here draws or saves, so it is unit-tested in Node.
   --------------------------------------------------------------- */
import { ROBOT_VERSION } from '../parts/robot.js';
import { characterOf } from '../parts/personality.js';

export const CODE_VERSION = 1;
const MAX_CODE = 6000;               // characters: a code longer than this isn't one of ours
const MAX_DATA = 64000;              // bytes once unpacked (a damaged or made-up code can't blow up)
const MAX_PARTS = 100;               // parts in a code (more than any game version builds; the build caps it)
const NAME_LENGTH = 40;              // the longest name a code can carry (the game cuts names at 20)
const ID = /^[a-z0-9-]{1,40}$/;       // what a saved id (part, socket, colour, pattern) looks like

/** True for a plain object. */
const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);

/** True for text that looks like a saved id. */
const isId = v => typeof v === 'string' && ID.test(v);

/** A whole number above 0 from text, or null. */
const whole = s => (/^[1-9]\d{0,3}$/.test(s) ? Number(s) : null);

/**
 * A saved robot as the code's text (see the top of this file). Parts that look damaged are left out, and the parts
 * are numbered anew 1, 2, 3 … (a parent or wire pointing at a part that was left out is dropped too).
 * @param {SavedRobot} robot
 * @returns {string}
 */
export function pack(robot) {
  const parts = (Array.isArray(robot?.parts) ? robot.parts : []).filter(p => isObj(p) && Number.isInteger(p.n) && isId(p.part));
  const number = new Map(parts.map((p, i) => [p.n, i + 1]));
  const root = parts.find(p => !Array.isArray(p.on));
  const lines = parts.map(p => {
    const paint = isObj(p.paint) ? p.paint : {}, stripe = isObj(paint.stripe) ? paint.stripe : {};
    const on = Array.isArray(p.on) && number.has(p.on[0]) ? [number.get(p.on[0]), p.on[1], p.turn || ''] : ['', '', ''];
    return [p.part, ...on, paint.main, paint.metal, stripe.pattern, stripe.color, paint.glow, p === root ? characterOf(robot) : '', p.gear]
      .map(v => (v === undefined || v === null || (typeof v === 'string' && !isId(v)) ? '' : v)).join(',').replace(/,+$/, '');
  });
  const wires = (Array.isArray(robot?.wires) ? robot.wires : []).filter(w => number.has(w?.from) && number.has(w?.to)).map(w => `${number.get(w.from)}>${number.get(w.to)}`);
  return `${lines.join(';')}|${wires.join(',')}|${typeof robot?.name === 'string' ? robot.name.slice(0, NAME_LENGTH) : ''}`;
}

/**
 * A robot (saved-robot data without an id: the garage gives it one) from the code's text. Throws when it isn't a
 * robot at all (no parts). Strange entries are left out; unknown ids stay (the build drops them, RA-S06).
 * @param {string} text
 * @returns {SavedRobot}
 */
export function unpack(text) {
  const [lines = '', wireText = '', ...name] = String(text).split('|');
  const parts = [];
  let personality = '';
  for (const [i, line] of lines.split(';').slice(0, MAX_PARTS).entries()) {
    const [part, parent, socket, turn, main, metal, pattern, color, glow, mood, gear] = line.split(',');
    if (!isId(part)) continue;
    const p = { n: i + 1, part };
    if (parent || socket) {
      if (!whole(parent) || !isId(socket)) continue;               // a parent that makes no sense: the part can't sit anywhere
      Object.assign(p, { on: [whole(parent), socket], turn: ['1', '2', '3'].includes(turn) ? Number(turn) : 0 });
    } else if (isId(mood)) personality ||= mood;                   // (the root's line: a newer game's key stays, as a part's does)
    p.paint = {};
    if (isId(main)) p.paint.main = main;
    if (isId(metal)) p.paint.metal = metal;
    p.paint.stripe = isId(pattern) && isId(color) ? { pattern, color } : null;
    if (isId(glow)) p.paint.glow = glow;
    if (isId(gear)) p.gear = gear;                                 // (a gear this game doesn't know is dropped when the robot is built)
    parts.push(p);
  }
  if (!parts.length) throw new Error('no parts');
  const wires = wireText.split(',').map(w => w.split('>').map(whole)).filter(([from, to]) => from && to).map(([from, to]) => ({ from, to }));
  return { v: ROBOT_VERSION, name: name.join('|').slice(0, NAME_LENGTH), ...(personality && { personality }), parts, wires, lastN: parts.at(-1).n };
}

/** Bytes → base64url text (no padding). @param {Uint8Array} bytes */
function toText(bytes) {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Base64url text → bytes (throws on letters that don't belong). @param {string} text */
function toBytes(text) {
  const s = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, c => c.charCodeAt(0));
}

/**
 * Pack bytes with deflate (raw), or unpack them (unpack = true); unpacking stops beyond MAX_DATA bytes.
 * @param {Uint8Array<ArrayBuffer>} bytes
 * @param {boolean} [unpack]
 * @returns {Promise<Uint8Array<ArrayBuffer>>}
 */
async function deflate(bytes, unpack = false) {
  const stream = new Blob([bytes]).stream().pipeThrough(unpack ? new DecompressionStream('deflate-raw') : new CompressionStream('deflate-raw'));
  const reader = stream.getReader(), chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX_DATA) { reader.cancel(); throw new Error('too big'); }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  return out;
}

/** The share code of a saved robot (a promise of text like "R1.fc3L…"). @param {SavedRobot} robot */
export async function encodeRobot(robot) {
  return `R${CODE_VERSION}.${toText(await deflate(new TextEncoder().encode(pack(robot))))}`;
}

/**
 * The robot in a share code (a promise of saved-robot data without an id). Spaces and line breaks in the pasted
 * text are ignored, and so is anything before the code (e.g. "Here is my robot: R1.…"). Rejects with an Error
 * saying why when the text holds no code ('no code'), a code from another version of the format ('code version N':
 * a newer game), or a damaged one.
 * @param {string} text
 * @returns {Promise<SavedRobot>}
 */
export async function decodeRobot(text) {
  const found = String(text ?? '').replace(/\s+/g, '').slice(0, MAX_CODE + 40).match(/R(\d{1,3})\.([A-Za-z0-9_-]+)$/);
  if (!found || found[2].length > MAX_CODE) throw new Error('no code');
  if (Number(found[1]) !== CODE_VERSION) throw new Error(`code version ${found[1]}`);
  const bytes = await deflate(toBytes(found[2]), true);
  return unpack(new TextDecoder().decode(bytes));
}
