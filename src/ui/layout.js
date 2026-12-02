// @ts-check
/* ---------------------------------------------------------------
   The few layout numbers the code takes from the stylesheets. The
   stylesheets decide how big things are on each screen (an iPad, or a
   phone upright or sideways: src/ui/phone.css); code that places
   things itself – the round menu, the crate's badge, the camera that
   lifts the robot above the gift card or the test hall's buttons –
   reads them here instead of keeping its own copy.
   --------------------------------------------------------------- */

/**
 * A custom property (--name) of an element (default: the page) as a number: pixels for a length, 0 when it isn't
 * set. Lengths that are worked out from other values (calc, the safe areas) come out in pixels only when the
 * property is registered with @property (see delivery.css).
 */
export const cssNumber = (name, el = document.documentElement) => parseFloat(getComputedStyle(el).getPropertyValue(name)) || 0;
