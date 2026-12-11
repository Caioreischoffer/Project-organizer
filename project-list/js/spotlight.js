// spotlight.js — a soft cyan glow that follows the mouse over the dark background (Phase 3).
// The look is pure CSS (.spotlight in styles.css). This file only moves it.
import { $ } from "./dom.js";

export function initSpotlight() {
  const spot = $("spotlight");

  // Touch screens have no hovering cursor, so there's nothing to follow: stay hidden.
  // (CSS hides it too, with @media (hover:none).)
  if (!matchMedia("(hover: hover) and (pointer: fine)").matches) return;

  let x = 0, y = 0;
  let queued = false;   // is an update already waiting for the next frame?

  // pointermove can fire many times between two screen frames. Writing the CSS
  // variables every time would be wasted work, so we only remember the latest
  // position and write it ONCE per frame ("throttled with requestAnimationFrame").
  addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    x = e.clientX;
    y = e.clientY;
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      spot.style.setProperty("--x", x + "px");
      spot.style.setProperty("--y", y + "px");
      spot.classList.add("on");
    });
  }, { passive: true });

  // mouse left the window, or the window lost focus: fade the glow out
  document.documentElement.addEventListener("pointerleave", () => spot.classList.remove("on"));
  addEventListener("blur", () => spot.classList.remove("on"));
}
