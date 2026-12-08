// @ts-check
/* ---------------------------------------------------------------
   How long a line Hannes has just said stays up before the lesson goes on (src/ui/course.js reading): a word a second
   (a 2nd-grader reads aloud about 60–100 words a minute, Hasbrouck & Tindal 2017; Icelandic words are long, silent reading
   is quicker), at least `least` – a ring on his chip shows the wait and a tap on the chip goes on at once. After a miss,
   which he saw happen and is already on his way from, just `least`. One place for the numbers: the page and the lesson
   walk (tools/lesson-walk.mjs) both ask it. Pure.
   --------------------------------------------------------------- */

export const READ = { least: 2000, word: 1000 };

/**
 * How long a line of `text` stays up for a slow reader (ms): READ.word a word, at least READ.least – after a miss just READ.least.
 * @param {string} text
 * @param {boolean} [missed]
 */
export const readMs = (text, missed = false) => (missed ? READ.least : Math.max(READ.least, text.split(/\s+/).filter(w => /\p{L}/u.test(w)).length * READ.word));
