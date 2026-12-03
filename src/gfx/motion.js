// @ts-check
/* ---------------------------------------------------------------
   The clock of everything a material moves by itself: the special
   paints (aurora, plasma, lava, glitter), breathing glows, the light
   bar's chase light, the eye screens' eyes, waving flags, the cables'
   gold pulses and the crate's light. It is the renderer's time – or,
   with calm motion (reduced motion in the settings or on the device),
   it stands still at 0, so all of them hold one steady picture.
   --------------------------------------------------------------- */
import { time, uniform } from 'three/tsl';

/** 1 = things move by themselves, 0 = calm motion: they stand still (materials may also fade a movement out with it). */
export const lively = uniform(1);

/** The time materials move by, in seconds: it runs while lively and is 0 with calm motion. */
export const motionTime = time.mul(lively);

/** Calm motion on or off (main.js tells it every frame, from its one calm test). */
export function setMotionCalm(calm) { lively.value = calm ? 0 : 1; }
