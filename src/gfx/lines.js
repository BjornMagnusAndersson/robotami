// @ts-check
/* ---------------------------------------------------------------
   Crisp lines in TSL materials (floor squares, markings, holograms):
   distance helpers shared by every procedural surface, so lines stay
   sharp and free of jaggies at any distance.
   --------------------------------------------------------------- */
import { abs, float, fract, fwidth, smoothstep } from 'three/tsl';

/** 1 within w of distance 0 (a line of half-width w along d = 0), with a soft edge one pixel wide: no jaggies. */
export const ink = (d, w) => {
  const fw = fwidth(d);
  return float(1).sub(smoothstep(float(w).sub(fw), float(w).add(fw), abs(d)));
};

/** Distance (units) from p to the nearest of a row of lines every `period` units, starting at `offset`. */
export const toLine = (p, period, offset = 0) => abs(fract(p.sub(offset).div(period).add(0.5)).sub(0.5)).mul(period);
