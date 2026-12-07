// @ts-check
/* ---------------------------------------------------------------
   Ring titles (D-148): at its entrance every robot is announced with
   a fun title under its name – "Stálhnefinn", "Þrumuhjólið" … (the
   words are T.fight.titles in src/text/is.js). His robots get one
   picked by their id, so a robot keeps its title when it is renamed,
   repainted or rebuilt; the opponents have their own
   (T.fight.foeTitles). Later the name machine picks it with the name.
   Its name comes with its personality's flavour (D-149): "Kubbur hinn
   Stórkostlegi" (T.personalities.titles) – and a robot he never named
   is called by its personality ("Kátur").
   --------------------------------------------------------------- */
import { T } from '../text/is.js';
import { PERSONALITIES, characterOf } from '../parts/personality.js';

/** A small number from text (the same text always gives the same number). */
function hashOf(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * The ring title of a robot: an opponent's own (foe = its roster id), else one of the titles picked by the robot's id.
 * @param {{ id?: string }} robot
 * @param {string | null} [foe]
 */
export function titleOf(robot, foe = null) {
  if (foe && T.fight.foeTitles[foe]) return T.fight.foeTitles[foe];
  const all = T.fight.titles;
  return all[hashOf(robot.id ?? '') % all.length];
}

/**
 * A robot's name in the ring: its own (an opponent's: foe = its roster id), or – he never named it – its personality's
 * ("Kátur").
 * @param {SavedRobot} robot
 * @param {string | null} [foe]
 */
export const ringName = (robot, foe = null) => (foe ? T.fight.foes[foe] : robot.name || T.personalities.names[characterOf(robot)]);

/**
 * The flavour its personality gives its name ("hinn Glaði", "hinn Stórkostlegi" …).
 * @param {SavedRobot} robot
 */
export const flavourOf = robot => T.personalities.titles[PERSONALITIES[characterOf(robot)].title];
