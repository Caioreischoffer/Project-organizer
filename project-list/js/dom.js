// dom.js — tiny helpers for working with the page (the DOM). No data here.

// $("deck") is short for document.getElementById("deck")
export const $ = (id) => document.getElementById(id);

// Creates an HTML element in one line:
//   el("p", { className: "meta" }, "hello")  ->  <p class="meta">hello</p>
// Text children become text nodes, so it's safe like textContent (no innerHTML).
export function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

// Shows a short message at the bottom of the screen for 1.8 seconds.
let toastTimer;
export function toast(msg) {
  const t = $("toast");
  t.textContent = msg;
  t.classList.add("on");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("on"), 1800);
}
