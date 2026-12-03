// @ts-check
/* ---------------------------------------------------------------
   The whole part catalogue: importing this file registers every part
   (one file per family, see PARTS.md). Import it once, before
   building robots.
   --------------------------------------------------------------- */
import './chassis.js';
import './brain.js';
import './power.js';
import './mover.js';
import './tool.js';
import './look.js';

export { PARTS } from './registry.js';
