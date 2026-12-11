// dom.js — tiny helpers for the page. No data here.
export const $ = (id) => document.getElementById(id);

// el("p", { className: "meta" }, "hello") -> <p class="meta">hello</p>  (text is safe: no innerHTML)
export function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}

let toastTimer;
export function toast(msg) {
  const t = $("toast");
  t.textContent = msg;
  t.classList.add("on");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("on"), 1800);
}

export const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
