// views.js — switches between the Slides view and the Balls view, and builds the
// project buttons ("chips") under the 3D stage. balls.js (and Three.js) is only
// downloaded the first time the Balls view opens.
import { state, activeProjects, doneProjects, isDone } from "./data.js";
import { $, el } from "./dom.js";
import { goTo, openSlide, openDoneCard } from "./slides.js";
import { blip } from "./sound.js";

const KEY = "caio-project-list-view";       // remembers the last view (not part of the project data)
const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

let current = "slides";
let balls = null;          // the balls.js module, once loaded and started
let loading = null;        // the download in progress (so two clicks don't load it twice)
let cameFrom = null;       // project id, when Slides was opened by clicking a ball

// ============ loading the 3D view (once) ============
function loadBalls() {
  loading ??= import("./balls.js")
    .then((mod) => {
      mod.init($("stage"), { onOpen: openFromBall });
      $("stageMsg").hidden = true;
      balls = mod;
      return mod;
    })
    .catch(() => {
      // no WebGL, or Three.js couldn't download (offline): the buttons below still work
      $("stageMsg").textContent = "The 3D view can't start here (no WebGL, or offline). Use the project buttons below.";
      $("stageHint").hidden = true;
      return null;
    });
  return loading;
}

// ============ the project buttons ============
function renderChips() {
  // active projects first, then the done ones (they're the stars in the sky)
  $("chips").replaceChildren(...[...activeProjects(), ...doneProjects()].map((p) => {
    const done = p.ideas.filter((i) => i.done).length;
    const color = `var(--${p.status in { idea: 1, doing: 1, done: 1, paused: 1 } ? p.status : "idea"})`;
    const chip = el("button", { type: "button", className: isDone(p) ? "chip is-done" : "chip",
      onclick: () => openProject(p.id),
      onfocus: () => balls?.highlight(p.id),
      onblur: () => balls?.highlight(null),
      onpointerenter: () => balls?.highlight(p.id),
      onpointerleave: () => balls?.highlight(null) },
      el("i"), el("span", {}, p.title), el("small", {}, `${done}/${p.ideas.length}`));
    chip.style.setProperty("--c", color);
    chip.dataset.id = p.id;
    return el("li", {}, chip);
  }));
}

// click a chip: fly to its ball first (if the 3D view runs), then open the slide
function openProject(id) {
  if (balls) balls.flyTo(id).then(() => openFromBall(id));
  else openFromBall(id);
}

function openFromBall(id) {
  const p = state.projects.find((x) => x.id === id);
  cameFrom = id;
  blip("open");
  setView("slides", { instant: true });   // no cross-fade: the slide's own "arrive" animation plays
  if (p && isDone(p)) openDoneCard(id);   // a star: show it on the Done shelf
  else openSlide(id);
}

// ============ switching views ============
export async function setView(name, opts = {}) {
  const apply = () => {
    current = name;
    document.body.dataset.view = name;     // CSS: Balls = full-page 3D, no page scroll
    $("slidesView").hidden = name !== "slides";
    $("ballsView").hidden = name !== "balls";
    $("viewSlides").setAttribute("aria-pressed", String(name === "slides"));
    $("viewBalls").setAttribute("aria-pressed", String(name === "balls"));

    if (name === "balls") {
      renderChips();
      balls?.show(state.projects, { returnFrom: opts.returnFrom });
      // the "back" button just disappeared: put keyboard focus on the project we came from
      if (opts.returnFrom) $("chips").querySelector(`[data-id="${CSS.escape(opts.returnFrom)}"]`)?.focus({ preventScroll: true });
      cameFrom = null;
    } else {
      balls?.hide();
      $("backToBalls").hidden = !cameFrom;
      goTo(state.current, false);
    }
  };

  try { localStorage.setItem(KEY, name); } catch (e) {}

  // a short cross-fade between the views where the browser supports View Transitions
  if (!opts.instant && document.startViewTransition && !reducedMotion()) {
    const vt = document.startViewTransition(apply);
    // A fast second click starts a new transition and SKIPS this one. The views still switch
    // (apply still runs), but `ready` rejects; catch it so it isn't a console error.
    vt.ready.catch(() => {});
  } else {
    apply();
  }

  // First visit to Balls: the view is already showing "Starting hologram…".
  // Download Three.js now, then draw the balls (if the user is still on this view).
  if (name === "balls" && !balls) {
    await loadBalls();
    if (current === "balls") balls?.show(state.projects, { returnFrom: opts.returnFrom });
  }
}

// projects changed (add, edit, delete, restore): refresh the Balls view if it's showing
function refresh() {
  if (current !== "balls") return;
  renderChips();
  balls?.show(state.projects, { keepCamera: true });
}

export function initViews() {
  $("viewSlides").onclick = () => { if (current !== "slides") { cameFrom = null; setView("slides"); } };
  $("viewBalls").onclick = () => { if (current !== "balls") setView("balls"); };
  $("backToBalls").onclick = () => setView("balls", { returnFrom: cameFrom });

  // Escape on a slide you opened from a ball = back to the balls
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || current !== "slides" || !cameFrom) return;
    if (document.querySelector("dialog[open]")) return;   // Escape closes the dialog instead
    setView("balls", { returnFrom: cameFrom });
  });

  document.addEventListener("projects-changed", refresh);

  let saved = null;
  try { saved = localStorage.getItem(KEY); } catch (e) {}
  setView(saved === "slides" ? "slides" : "balls", { instant: true });   // Balls is the main view (Context.md)
}
