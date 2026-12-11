// menu.js — the "⋯" menu in the header (Copy backup, Restore, Reset). Same as Constellation's.
// The browser does most of the work:
//   - popover="auto" + command="toggle-popover": opens/closes on click/Enter/Space,
//     closes on Escape or a click outside, and gives focus back to the button.
//   - focusgroup="menu": arrow keys move between items (we add a fallback below).
// This file adds what the browser doesn't: entering the menu from the keyboard,
// aria-expanded, Home/End, hover = focus, and closing after a command.
import { $ } from "./dom.js";

let trigger, menu, group;

const items = () => [...group.querySelectorAll("button")].filter((b) => !b.disabled);
const isOpen = () => menu.matches(":popover-open");

// Close the menu and put focus back on the ⋯ button.
// `delay` lets a checkbox item show its new ✓ for a moment before closing.
export function closeMenu({ delay = 0 } = {}) {
  setTimeout(() => {
    if (!isOpen()) return;
    trigger.focus({ preventScroll: true });
    menu.hidePopover();
  }, delay);
}

export function initMenu() {
  trigger = $("menuBtn");
  menu = $("appMenu");
  group = menu.querySelector("[focusgroup]");

  // Fallback 1: browsers without invoker commands use the older popovertarget attribute.
  if (!("commandForElement" in HTMLButtonElement.prototype)) {
    trigger.removeAttribute("command");
    trigger.removeAttribute("commandfor");
    trigger.setAttribute("popovertarget", "appMenu");
  }

  // Fallback 2: browsers without focusgroup get menu roles + arrow keys from us.
  if (!("focusGroup" in HTMLElement.prototype)) {
    group.setAttribute("role", "menu");
    group.querySelectorAll("button:not([role])").forEach((b) => b.setAttribute("role", "menuitem"));
    group.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      const list = items();
      const i = list.indexOf(document.activeElement);
      if (i < 0) return;
      e.preventDefault();
      list[(i + (e.key === "ArrowUp" ? -1 : 1) + list.length) % list.length].focus();
    });
  }

  // Home / End jump to the first / last item
  group.addEventListener("keydown", (e) => {
    if (e.key !== "Home" && e.key !== "End") return;
    e.preventDefault();
    const list = items();
    (e.key === "Home" ? list[0] : list[list.length - 1]).focus();
  });

  // Keyboard opens enter the menu (focus the first item); mouse opens don't.
  let enterOnOpen = false;
  trigger.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") enterOnOpen = true;   // the browser toggles; we just remember
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (isOpen()) items()[0]?.focus();
      else { enterOnOpen = true; trigger.click(); }               // one way to open: the button itself
    }
  });

  // "toggle" fires after the menu opened/closed: the right moment to move focus
  menu.addEventListener("toggle", (e) => {
    const open = e.newState === "open";
    trigger.setAttribute("aria-expanded", String(open));
    if (open && enterOnOpen) items()[0]?.focus();
    enterOnOpen = false;
  });

  // hover follows focus, so mouse and keyboard highlight the same item
  group.addEventListener("pointermove", (e) => {
    const item = e.target.closest("button");
    if (item && document.activeElement !== item) item.focus({ preventScroll: true });
  });

  // Tab (or a click) moved focus somewhere else: close
  document.addEventListener("focusin", (e) => {
    if (isOpen() && !menu.contains(e.target) && e.target !== trigger) menu.hidePopover();
  });

  // Browsers without anchor positioning: place the menu under the button ourselves.
  if (!CSS.supports("position-area: block-end")) {
    menu.addEventListener("toggle", (e) => {
      if (e.newState !== "open") return;
      const r = trigger.getBoundingClientRect();
      const w = menu.offsetWidth;
      menu.style.left = Math.max(8, Math.min(r.right - w, innerWidth - w - 8)) + "px";
      menu.style.top = r.bottom + 6 + "px";
    });
  }
}
