// countup.js — animates a number inside an element: 0 → 4, or 2 → 3.
// One job only. Used by slides.js for the header and the "X of Y done" counts.

const DURATION = 600;   // milliseconds

// render() throws away old elements, so a new element can't know what number
// was on screen before. This Map remembers it: key -> last number shown.
//   e.g.  "projects" -> 4,  "done:p1" -> 2
const shown = new Map();

// ease-out: starts fast, slows down at the end (t goes 0 -> 1)
//   t = 0.5  ->  0.875   (already 87.5% of the way at half the time)
const easeOut = (t) => 1 - Math.pow(1 - t, 3);

const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// countUp(span, "projects", 4)
//   counts the number inside `node` from its last value (or 0 the first time) up/down to `to`
export function countUp(node, key, to) {
  const from = shown.get(key) ?? 0;   // ?? = "use 0 if there's nothing saved yet"
  shown.set(key, to);

  if (from === to || reducedMotion()) {   // nothing to animate, or the user asked for less motion
    node.textContent = to;
    return;
  }

  node.textContent = from;
  let start = null;

  function frame(now) {
    // render() replaced this element? Then a newer countUp owns this key: stop quietly.
    if (!node.isConnected) return;
    // Take the start time from the FIRST frame, so `start` and `now` come from the same
    // clock. (performance.now() can be a bit LATER than a frame's `now`, giving a
    // negative t, and ease-out turns a negative t into a wild negative number.)
    start ??= now;                                               // ??= : set only if still null
    const t = Math.min(Math.max((now - start) / DURATION, 0), 1); // kept between 0 and 1
    const value = Math.round(from + (to - from) * easeOut(t));
    node.textContent = value;
    shown.set(key, value);       // if a new change comes mid-count, it continues from HERE
    if (t < 1) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
