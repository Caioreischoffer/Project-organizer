// slides.js — the Slides view: draws one slide per project and handles
// moving between them (arrows, dots, keyboard, swipe).
import { state, save, STATUS, newId } from "./data.js";
import { $, el } from "./dom.js";
import { EMPTY_IDEAS_TEXT } from "./texts.js";
// main.js gives us this function, so the Edit button can open the form
// without slides.js importing main.js (that would be a circular import).
let onEdit = () => {};

// ============ Drawing one slide ============
function slideFor(p) {
  const st = STATUS[p.status] || STATUS.idea;
  const doneCount = p.ideas.filter((i) => i.done).length;
  const pct = p.ideas.length ? Math.round((doneCount / p.ideas.length) * 100) : 0;

  // left side: name, status, description, buttons
  const info = el("div", {},
    el("span", { className: "status" }, st.label),
    el("h2", {}, p.title),
    el("p", { className: "desc" }, p.description || "No description yet."),
    el("p", { className: "meta" }, "Created " + p.created),
    el("div", { className: "actions" },
      el("button", { className: "btn", onclick: () => onEdit(p.id) }, "Edit")));

  // right side: the ideas list
  const list = el("ul");
  for (const idea of p.ideas) {
    const box = el("input", { type: "checkbox", checked: idea.done,
      ariaLabel: "Mark idea as done",
      onchange: () => { idea.done = box.checked; update(); } });
    list.append(el("li", { className: idea.done ? "done" : "" },
      box,
      el("span", {}, idea.text),
      el("button", { className: "x", ariaLabel: "Delete idea", title: "Delete idea",
        onclick: () => { p.ideas = p.ideas.filter((i) => i.id !== idea.id); update(); } }, "×")));
  }

  const input = el("input", { placeholder: "New idea…", maxLength: 200, ariaLabel: "New idea" });
  const form = el("form", { className: "add-idea", onsubmit: (e) => {
      e.preventDefault();
      const text = input.value.trim();
      if (!text) return;
      p.ideas.push({ id: newId(), text, done: false });
      update();
      setTimeout(() => document.querySelector(`[data-id="${p.id}"] .add-idea input`)?.focus(), 0);
    } },
    input, el("button", { className: "btn primary", type: "submit" }, "+ Idea"));

  const progress = el("div", { className: "progress" }, el("i", { style: `width:${pct}%` }));

  const ideas = el("div", { className: "ideas" },
    el("h3", {}, "Ideas", el("span", {}, `${doneCount} of ${p.ideas.length} done`)),
    progress,
    p.ideas.length ? list : el("p", { className: "no-ideas" }, EMPTY_IDEAS_TEXT),
    form);

  const card = el("article", { className: "card" }, info, ideas);
  card.style.setProperty("--s", st.color);
  const slide = el("section", { className: "slide", ariaLabel: p.title }, card);
  slide.dataset.id = p.id;
  return slide;
}

// ============ Drawing everything ============
export function render() {
  const { projects } = state;
  const deck = $("deck");
  if (!projects.length) {
    deck.replaceChildren(el("div", { className: "slide empty" },
      el("p", {}, "No projects yet. Press “+ Add project” to start.")));
  } else {
    deck.replaceChildren(...projects.map(slideFor));
  }
  state.current = Math.min(state.current, Math.max(projects.length - 1, 0));

  $("dots").replaceChildren(...projects.map((p, i) =>
    el("button", { className: "dot", ariaLabel: "Go to " + p.title, title: p.title,
      onclick: () => goTo(i) })));

  const active = projects.filter((p) => p.status === "doing").length;
  $("count").textContent = `${projects.length} projects · ${active} in progress`;
  goTo(state.current, false);
}

// The core pattern: data already changed -> save -> redraw (same slide stays in view)
export function update() {
  save();
  const keep = state.current;
  render();
  goTo(keep, false);
}

// ============ Moving between slides ============
export function goTo(i, smooth = true) {
  if (!state.projects.length) return;
  state.current = Math.max(0, Math.min(i, state.projects.length - 1));
  const deck = $("deck");
  // every slide is exactly as wide as the deck, so slide N starts at N × width
  deck.scrollTo({ left: state.current * deck.clientWidth, behavior: smooth ? "smooth" : "instant" });
  markNav();
}

function markNav() {
  [...$("dots").children].forEach((d, i) => d.setAttribute("aria-current", String(i === state.current)));
  $("prev").disabled = state.current === 0;
  $("next").disabled = state.current >= state.projects.length - 1;
}

// ============ Setup: connect buttons, keys, swipe and resize ============
export function initSlides(options) {
  onEdit = options.onEdit;

  $("prev").onclick = () => goTo(state.current - 1);
  $("next").onclick = () => goTo(state.current + 1);

  document.addEventListener("keydown", (e) => {
    if (e.target.closest("input, textarea, select, dialog")) return;   // don't steal typing
    if (e.key === "ArrowRight") goTo(state.current + 1);
    if (e.key === "ArrowLeft") goTo(state.current - 1);
  });

  // when you swipe or scroll by hand, work out which slide is in view
  let scrollTimer;
  $("deck").addEventListener("scroll", () => {
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(() => {
      const deck = $("deck");
      const i = Math.round(deck.scrollLeft / (deck.clientWidth || 1));
      state.current = Math.max(0, Math.min(i, state.projects.length - 1));
      markNav();
    }, 80);
  });

  // if the window changes size, line the current slide up again
  new ResizeObserver(() => goTo(state.current, false)).observe($("deck"));
}
