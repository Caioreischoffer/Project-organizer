// slides.js — the Slides view: draws one slide per project and handles
// moving between them (arrows, dots, keyboard, swipe).
import { state, save, STATUS, newId } from "./data.js";
import { $, el } from "./dom.js";
import { EMPTY_IDEAS_TEXT } from "./texts.js";
import { countUp } from "./countup.js";
import { blip } from "./sound.js";

const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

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
    el("h2", { tabIndex: -1 }, p.title),   // tabIndex -1: focus can be moved here from the Balls view
    el("p", { className: "desc" }, p.description || "No description yet."),
    el("p", { className: "meta" }, "Created " + p.created),
    el("div", { className: "actions" },
      el("button", { className: "btn", onclick: () => onEdit(p.id) }, "Edit")));

  // right side: the ideas list
  const list = el("ul");
  for (const idea of p.ideas) {
    const box = el("input", { type: "checkbox", checked: idea.done,
      ariaLabel: "Mark idea as done",
      onchange: () => {
        idea.done = box.checked;                         // 1. change the data
        update();                                        // 2. save + redraw (same as before)
        animateToggle(p.id, idea.id, idea.done, pct);    // 3. animate the NEW row (pct = % before the tick)
        blip(idea.done ? "tick" : "untick");             // 4. a little sound
      } });
    const row = el("li", { className: idea.done ? "done" : "" },
      box,
      // inner .txt span: the outer span is a grid item (always a block), but the
      // strike line needs an INLINE element so it can follow the text across lines
      el("span", {}, el("span", { className: "txt" }, idea.text)),
      el("button", { className: "x", ariaLabel: "Delete idea", title: "Delete idea",
        onclick: () => { p.ideas = p.ideas.filter((i) => i.id !== idea.id); update(); } }, "×"));
    row.dataset.ideaId = idea.id;   // so animateToggle can find this row after the redraw
    list.append(row);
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

  // "X of Y done": each number in its own <span class="num"> so it can count up
  const doneNum = el("span", { className: "num" });
  const totalNum = el("span", { className: "num" });
  countUp(doneNum, "done:" + p.id, doneCount);          // the key is unique per project
  countUp(totalNum, "total:" + p.id, p.ideas.length);

  const ideas = el("div", { className: "ideas" },
    el("h3", {}, "Ideas", el("span", {}, doneNum, " of ", totalNum, " done")),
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

  // header: "4 projects · 3 in progress", the two numbers count up
  const active = projects.filter((p) => p.status === "doing").length;
  const projectsNum = el("span", { className: "num" });
  const activeNum = el("span", { className: "num" });
  $("count").replaceChildren(projectsNum, projects.length === 1 ? " project · " : " projects · ", activeNum, " in progress");
  countUp(projectsNum, "projects", projects.length);
  countUp(activeNum, "active", active);
  goTo(state.current, false);
}

// The core pattern: data already changed -> save -> redraw (same slide stays in view)
export function update() {
  save();
  const keep = state.current;
  render();
  goTo(keep, false);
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
// All steps happen in the same moment, so the row can never get stuck in the
// old state. The data is already saved; this only changes how it looks.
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
  if (!state.projects.length) return;
  state.current = Math.max(0, Math.min(i, state.projects.length - 1));
  const deck = $("deck");
  // every slide is exactly as wide as the deck, so slide N starts at N × width
  // (smooth scrolling is motion too, so reduced motion jumps instead)
  const behavior = smooth && !reducedMotion() ? "smooth" : "instant";
  deck.scrollTo({ left: state.current * deck.clientWidth, behavior });
  markNav();
}

// Called by the Balls view: show this project's slide, let it "arrive", move focus to its title.
export function openSlide(projectId) {
  const i = state.projects.findIndex((p) => p.id === projectId);
  if (i < 0) return;
  goTo(i, false);
  const slide = document.querySelector(`[data-id="${CSS.escape(projectId)}"]`);
  if (!slide) return;
  slide.classList.remove("arrive");
  void slide.offsetWidth;                 // restart the animation if it ran before (same trick as Phase 1)
  slide.classList.add("arrive");
  slide.querySelector("h2")?.focus({ preventScroll: true });
}

// Which slide is in view? Used after a swipe or a scroll by hand.
function syncFromScroll() {
  const deck = $("deck");
  if (!deck.clientWidth) return;          // view hidden (Balls is showing): its scroll means nothing
  const i = Math.round(deck.scrollLeft / deck.clientWidth);
  state.current = Math.max(0, Math.min(i, state.projects.length - 1));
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
    if ($("slidesView").hidden || document.querySelector("dialog[open]")) return;
    if (e.key === "ArrowRight") goTo(state.current + 1);
    if (e.key === "ArrowLeft") goTo(state.current - 1);
  });

  // When you swipe or scroll by hand, work out which slide is in view.
  // Modern browsers fire "scrollsnapchange" once the deck settles on a slide.
  // Others (Firefox, Safari for now) get the old way: wait until scrolling pauses for 80 ms.
  const deck = $("deck");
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
