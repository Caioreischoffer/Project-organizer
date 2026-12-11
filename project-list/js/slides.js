// slides.js — the Slides view: one slide per ACTIVE project (arrows, dots, keyboard, swipe),
// plus the Done shelf underneath for finished projects.
import { state, save, STATUS, newId, activeProjects, doneProjects, setStatus } from "./data.js";
import { $, el, toast } from "./dom.js";
import { EMPTY_IDEAS_TEXT } from "./texts.js";
import { countUp } from "./countup.js";
import { blip } from "./sound.js";

const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const scrollBehavior = () => (reducedMotion() ? "instant" : "smooth");

// main.js gives us this function, so Edit buttons can open the form
// without slides.js importing main.js (that would be a circular import).
let onEdit = () => {};

// ---- idea filter (UI only, never saved) ----
const FILTER_MIN = 6;              // the All / Open / Done filter appears from this many ideas
const filters = new Map();         // project id -> "all" | "open" | "done"
const keepVisible = new Set();     // ideas ticked while a filter is on: stay visible until the filter changes

// small inline SVG icon, built with DOM methods (no innerHTML anywhere in the app)
const SVG = "http://www.w3.org/2000/svg";
function icon(paths) {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  for (const attrs of paths) {
    const path = document.createElementNS(SVG, "path");
    for (const [k, v] of Object.entries(attrs)) path.setAttribute(k, v);
    svg.append(path);
  }
  return svg;
}
const LINE = { fill: "none", stroke: "currentColor", "stroke-width": "2", "stroke-linecap": "round", "stroke-linejoin": "round" };
const PENCIL = [{ d: "M12 20h9", ...LINE }, { d: "M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z", ...LINE }];
const STAR = [{ d: "m12 2.5 2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9Z", fill: "currentColor" }];

// ============ One idea row ============
function ideaRow(p, idea, pct, filter) {
  const box = el("input", { type: "checkbox", checked: idea.done,
    ariaLabel: "Mark idea as done",
    onchange: () => {
      idea.done = box.checked;                         // 1. change the data
      if (filter !== "all") keepVisible.add(idea.id);  //    (don't make it vanish from a filtered list mid-tick)
      update();                                        // 2. save + redraw
      animateToggle(p.id, idea.id, idea.done, pct);    // 3. animate the NEW row (pct = % before the tick)
      blip(idea.done ? "tick" : "untick");             // 4. a little sound
    } });

  // inner .txt span: the outer span is a grid item (always a block), but the strike line
  // needs an INLINE element so it can follow the text across lines
  const body = el("span", { className: "body", title: "Double-click to edit",
    ondblclick: () => startEdit(p, idea, row) }, el("span", { className: "txt" }, idea.text));

  const actions = el("span", { className: "row-actions" },
    el("button", { type: "button", className: "x edit", ariaLabel: "Edit idea", title: "Edit idea",
      onclick: () => startEdit(p, idea, row) }, icon(PENCIL)),
    el("button", { type: "button", className: "x del", ariaLabel: "Delete idea", title: "Delete idea",
      onclick: () => { p.ideas = p.ideas.filter((i) => i.id !== idea.id); update(); } }, "×"));

  const row = el("li", { className: idea.done ? "done" : "" }, box, body, actions);
  row.dataset.ideaId = idea.id;   // so animateToggle / startEdit can find this row after a redraw
  return row;
}

// ============ Editing an idea in place ============
// The text turns into an input. Enter or clicking away = save, Escape = cancel.
function startEdit(p, idea, row) {
  const input = el("input", { className: "edit-idea", value: idea.text, maxLength: 200, ariaLabel: "Edit idea" });
  let finished = false;

  const finish = (keep) => {
    if (finished) return;          // Enter saves, then the redraw removes the input and fires blur: only once
    finished = true;
    const text = input.value.trim();
    if (keep && text && text !== idea.text) {
      idea.text = text;
      update();
      blip("confirm");
    } else {
      redraw();                    // nothing changed: just put the text back
    }
    // keyboard users land back on the same row's edit button
    document.querySelector(`[data-id="${CSS.escape(p.id)}"] [data-idea-id="${CSS.escape(idea.id)}"] .edit`)?.focus({ preventScroll: true });
  };

  input.addEventListener("keydown", (e) => {
    if (e.isComposing) return;     // typing with an IME (e.g. accents/Asian scripts): Enter confirms the character
    if (e.key === "Enter") { e.preventDefault(); finish(true); }
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); finish(false); }   // don't also trigger "back to balls"
  });
  input.addEventListener("blur", () => finish(true));

  row.classList.add("editing");
  row.querySelector(".body").replaceChildren(input);
  input.focus({ preventScroll: true });
  input.select();
}

// ============ The All / Open / Done filter (only for long lists) ============
function filterBar(p, filter) {
  const doneN = p.ideas.filter((i) => i.done).length;
  const options = [["all", "All", p.ideas.length], ["open", "Open", p.ideas.length - doneN], ["done", "Done", doneN]];
  return el("div", { className: "seg seg-sm idea-filter", role: "group", ariaLabel: "Show ideas" },
    ...options.map(([value, label, n]) => {
      const b = el("button", { type: "button", onclick: () => {
        filters.set(p.id, value);
        keepVisible.clear();
        redraw();
        document.querySelector(`[data-id="${CSS.escape(p.id)}"] .idea-filter [data-value="${value}"]`)?.focus({ preventScroll: true });
      } }, label + " ", el("span", { className: "num" }, String(n)));
      b.dataset.value = value;
      b.setAttribute("aria-pressed", String(value === filter));
      return b;
    }));
}

// ============ Drawing one slide ============
function slideFor(p) {
  const st = STATUS[p.status] || STATUS.idea;
  const doneCount = p.ideas.filter((i) => i.done).length;
  const pct = p.ideas.length ? Math.round((doneCount / p.ideas.length) * 100) : 0;
  const filter = p.ideas.length >= FILTER_MIN ? (filters.get(p.id) || "all") : "all";

  // left side: name, status, description, buttons
  const info = el("div", {},
    el("span", { className: "status" }, st.label),
    el("h2", { tabIndex: -1 }, p.title),   // tabIndex -1: focus can be moved here from the Balls view
    el("p", { className: "desc" }, p.description || "No description yet."),
    el("p", { className: "meta" }, "Created " + p.created),
    el("div", { className: "actions" },
      el("button", { type: "button", className: "btn", onclick: () => onEdit(p.id) }, "Edit"),
      el("button", { type: "button", className: "btn ghost", onclick: () => markDone(p) }, icon(STAR), "Mark done")));

  // right side: the ideas list
  const shown = p.ideas.filter((i) => filter === "all" || keepVisible.has(i.id) || (filter === "open" ? !i.done : i.done));
  const list = el("ul", { className: "idea-list" }, ...shown.map((idea) => ideaRow(p, idea, pct, filter)));
  const emptyText = !p.ideas.length ? EMPTY_IDEAS_TEXT
    : filter === "open" ? "Nothing open. Nice work!" : "No done ideas yet.";

  const input = el("input", { placeholder: "New idea…", maxLength: 200, ariaLabel: "New idea" });
  const form = el("form", { className: "add-idea", onsubmit: (e) => {
      e.preventDefault();
      const text = input.value.trim();
      if (!text) return;
      p.ideas.push({ id: newId(), text, done: false });
      if (filter === "done") filters.set(p.id, "all");   // otherwise the new idea would be hidden
      update();
      setTimeout(() => document.querySelector(`[data-id="${CSS.escape(p.id)}"] .add-idea input`)?.focus(), 0);
    } },
    input, el("button", { className: "btn primary", type: "submit" }, "+ Idea"));

  const progress = el("div", { className: "progress" }, el("i", { style: `width:${pct}%` }));

  // "X of Y done": each number in its own <span class="num"> so it can count up
  const doneNum = el("span", { className: "num" });
  const totalNum = el("span", { className: "num" });
  countUp(doneNum, "done:" + p.id, doneCount);          // the key is unique per project
  countUp(totalNum, "total:" + p.id, p.ideas.length);

  const ideas = el("div", { className: "ideas" },
    el("h3", {}, "Ideas", el("span", {}, doneNum, " of ", totalNum, " done")),
    progress,
    p.ideas.length >= FILTER_MIN ? filterBar(p, filter) : "",
    shown.length ? list : el("p", { className: "no-ideas" }, emptyText),
    form);

  const card = el("article", { className: "card" }, info, ideas);
  card.style.setProperty("--s", st.color);
  const slide = el("section", { className: "slide", ariaLabel: p.title }, card);
  slide.dataset.id = p.id;
  return slide;
}

// ============ The Done shelf ============
function shelfCard(p) {
  const doneN = p.ideas.filter((i) => i.done).length;
  const card = el("li", { className: "done-card" },
    el("span", { className: "star" }, icon(STAR)),
    el("div", { className: "done-info" },
      el("h3", { tabIndex: -1 }, p.title),
      el("p", { className: "meta" }, `Finished ${p.doneAt || "earlier"} · ${doneN}/${p.ideas.length} ideas`)),
    el("div", { className: "done-actions" },
      el("button", { type: "button", className: "btn ghost", onclick: () => reopen(p) }, "Reopen"),
      el("button", { type: "button", className: "btn icon ghost", ariaLabel: "Edit " + p.title, title: "Edit",
        onclick: () => onEdit(p.id) }, icon(PENCIL))));
  card.dataset.id = p.id;
  return card;
}

function renderShelf() {
  const done = doneProjects().reverse();   // newest finish first
  $("doneShelf").hidden = !done.length;
  $("doneCount").textContent = done.length;
  $("doneList").replaceChildren(...done.map(shelfCard));
}

function markDone(p) {
  setStatus(p, "done");
  update();
  blip("open");
  toast("★ Moved to Done. It's a star in the sky now.");
}

function reopen(p) {
  setStatus(p, "doing");                               // back to In progress
  state.current = activeProjects().indexOf(p);
  update();
  blip("confirm");
  toast("Back in progress");
  openSlide(p.id);
  $("deck").scrollIntoView({ block: "center", behavior: scrollBehavior() });
}

// ============ Drawing everything ============
export function render() {
  const active = activeProjects();
  const deck = $("deck");
  if (!active.length) {
    const text = state.projects.length
      ? "Every project is done. Reopen one from the Done shelf, or start a new one."
      : "No projects yet. Press “+ New project” to start.";
    deck.replaceChildren(el("div", { className: "slide empty" }, el("p", {}, text)));
  } else {
    deck.replaceChildren(...active.map(slideFor));
  }
  state.current = Math.min(state.current, Math.max(active.length - 1, 0));

  $("dots").replaceChildren(...active.map((p, i) =>
    el("button", { type: "button", className: "dot", ariaLabel: "Go to " + p.title, title: p.title,
      onclick: () => goTo(i) })));
  renderShelf();

  // header: "4 projects · 3 in progress", the two numbers count up
  const { projects } = state;
  const doing = projects.filter((p) => p.status === "doing").length;
  const projectsNum = el("span", { className: "num" });
  const activeNum = el("span", { className: "num" });
  $("count").replaceChildren(projectsNum, projects.length === 1 ? " project · " : " projects · ", activeNum, " in progress");
  countUp(projectsNum, "projects", projects.length);
  countUp(activeNum, "active", doing);
  goTo(state.current, false);
}

// redraw from the data, keeping the same slide in view (no save)
function redraw() {
  const keep = state.current;
  render();
  goTo(keep, false);
}

// The core pattern: data already changed -> save -> redraw
export function update() {
  save();
  redraw();
  // tell other views (Balls) that the data changed, without slides.js knowing about them
  document.dispatchEvent(new Event("projects-changed"));
}

// ============ Tick animation ============
// render() builds brand-new elements that appear already in their FINAL state,
// so CSS has nothing to animate. The trick:
//   a) turn transitions OFF and jump the new row and bar back to their OLD state,
//   b) force the browser to apply that old state right now (a "reflow"),
//   c) turn transitions back ON and switch to the NEW state: CSS animates old -> new.
// Why OFF in step a)? render() already made the browser style the new elements in
// their final state (goTo reads deck.clientWidth). Without OFF, the browser would
// see "new -> old -> new", treat it as a reversal and cancel the animation.
function animateToggle(projectId, ideaId, done, pctBefore) {
  const slide = document.querySelector(`[data-id="${CSS.escape(projectId)}"]`);
  const row = slide?.querySelector(`[data-idea-id="${CSS.escape(ideaId)}"]`);
  const bar = slide?.querySelector(".progress i");
  if (!row || !bar) return;

  const box = row.querySelector("input");
  const pctNow = bar.style.width;

  row.classList.add("no-anim");           // a) transitions off...
  bar.classList.add("no-anim");
  row.classList.toggle("done", !done);    //    ...and back to how it looked before
  bar.style.width = pctBefore + "%";

  void row.offsetWidth;                   // b) reading a size forces the browser to apply the old state now

  row.classList.remove("no-anim");        // c) transitions on, then the new state:
  bar.classList.remove("no-anim");
  row.classList.toggle("done", done);     //    the line draws / retracts
  bar.style.width = pctNow;               //    the bar slides to its new width
  bar.classList.add("glow");              //    and glows for a moment
  if (done) box.classList.add("pop");     //    the box pops only when ticking

  // Keyboard users keep their place after the redraw. This must come LAST:
  // focus() also makes the browser apply styles, and if it ran before step a)
  // the browser would see "new -> old -> new" and cancel the animation.
  box.focus({ preventScroll: true });
}

// ============ Moving between slides ============
export function goTo(i, smooth = true) {
  const count = activeProjects().length;
  if (!count) return;
  state.current = Math.max(0, Math.min(i, count - 1));
  const deck = $("deck");
  // every slide is exactly as wide as the deck, so slide N starts at N × width
  // (smooth scrolling is motion too, so reduced motion jumps instead)
  const behavior = smooth && !reducedMotion() ? "smooth" : "instant";
  scrollTarget = state.current * deck.clientWidth;   // remember where WE are scrolling to
  deck.scrollTo({ left: scrollTarget, behavior });
  markNav();
}

// While a scroll started by goTo() is still on its way, the browser can report the old
// position (e.g. a scrollsnapchange on a slow device). Ignore those reports until the deck
// arrives, unless the user grabs the deck themselves.
let scrollTarget = null;

// Called by the Balls view: show this project's slide, let it "arrive", move focus to its title.
export function openSlide(projectId) {
  const i = activeProjects().findIndex((p) => p.id === projectId);
  if (i < 0) return;
  goTo(i, false);
  const slide = document.querySelector(`#deck [data-id="${CSS.escape(projectId)}"]`);
  if (!slide) return;
  slide.classList.remove("arrive");
  void slide.offsetWidth;                 // restart the animation if it ran before (same trick as Phase 1)
  slide.classList.add("arrive");
  slide.querySelector("h2")?.focus({ preventScroll: true });
}

// Called by the Balls view for a done project (a star): bring its shelf card into view.
export function openDoneCard(projectId) {
  const card = document.querySelector(`#doneList [data-id="${CSS.escape(projectId)}"]`);
  if (!card) return;
  card.scrollIntoView({ block: "center", behavior: "instant" });
  card.classList.remove("arrive");
  void card.offsetWidth;
  card.classList.add("arrive");
  card.querySelector("h3")?.focus({ preventScroll: true });
}

// Which slide is in view? Used after a swipe or a scroll by hand.
function syncFromScroll() {
  const deck = $("deck");
  if (!deck.clientWidth) return;          // view hidden (Balls is showing): its scroll means nothing
  if (scrollTarget !== null) {
    if (Math.abs(deck.scrollLeft - scrollTarget) > 2) return;   // our scroll hasn't arrived yet
    scrollTarget = null;
  }
  const i = Math.round(deck.scrollLeft / deck.clientWidth);
  state.current = Math.max(0, Math.min(i, activeProjects().length - 1));
  markNav();
}

function markNav() {
  [...$("dots").children].forEach((d, i) => d.setAttribute("aria-current", String(i === state.current)));
  $("prev").disabled = state.current === 0;
  $("next").disabled = state.current >= activeProjects().length - 1;
}

// ============ Setup: connect buttons, keys, swipe and resize ============
export function initSlides(options) {
  onEdit = options.onEdit;

  $("prev").onclick = () => goTo(state.current - 1);
  $("next").onclick = () => goTo(state.current + 1);

  document.addEventListener("keydown", (e) => {
    if (e.target.closest("input, textarea, select, dialog, [popover]")) return;   // don't steal typing / menus
    if ($("slidesView").hidden || document.querySelector("dialog[open]")) return;
    if (e.key === "ArrowRight") goTo(state.current + 1);
    if (e.key === "ArrowLeft") goTo(state.current - 1);
  });

  // When you swipe or scroll by hand, work out which slide is in view.
  // Modern browsers fire "scrollsnapchange" once the deck settles on a slide.
  // Others (Firefox, Safari for now) get the old way: wait until scrolling pauses for 80 ms.
  const deck = $("deck");
  // the user takes over (swipe, wheel, drag): trust the scroll position again
  for (const type of ["pointerdown", "wheel", "touchstart"]) {
    deck.addEventListener(type, () => { scrollTarget = null; }, { passive: true });
  }
  if ("onscrollsnapchange" in HTMLElement.prototype) {
    deck.addEventListener("scrollsnapchange", syncFromScroll);
  } else {
    let scrollTimer;
    deck.addEventListener("scroll", () => {
      clearTimeout(scrollTimer);
      scrollTimer = setTimeout(syncFromScroll, 80);
    });
  }

  // if the window changes size (or the view is shown again), line the current slide up again
  new ResizeObserver(() => { if (deck.clientWidth) goTo(state.current, false); }).observe(deck);
}
