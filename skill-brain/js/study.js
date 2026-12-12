// study.js — the study page: a full page that opens over the 3D when I go into a topic with
// no sub-topics (a "leaf", like "Statistics for data"). It's my study place for that topic:
//   - a ROADMAP like roadmap.sh: big steps down a glowing line, small items branching left and
//     right. Click an item to tick it. "Edit roadmap" adds / removes steps and items.
//   - TIPS (short advice) and my NOTES (saved as I type).
// Drawn from the data every time something changes, like the panel.
import { state, isLeaf, pathNodes, currentNode, currentField, studyOf, studyProgress, LEVELS } from "./data.js";
import { $, el, reducedMotion } from "./dom.js";
import { levelSwitch } from "./panel.js";

let actions = {};     // from main.js: home, open, back, forward, canForward, setLevel, study, add, rename, remove
let shownId = null;   // the topic on screen (to play the entrance only when a new topic opens)
let editing = false;  // "Edit roadmap" mode
let notesTimer = 0;

const iconBtn = (label, text, onclick) =>
  el("button", { type: "button", className: "icon-btn danger", ariaLabel: label, title: label, onclick }, text);

// a small "type + Add" form; `key` lets focus come back to it after a redraw
function miniForm(placeholder, key, onAdd) {
  const input = el("input", { placeholder, maxLength: 120, ariaLabel: placeholder });
  input.dataset.key = key;
  return el("form", { className: "add mini", onsubmit: (e) => {
      e.preventDefault();
      if (input.value.trim()) onAdd(input.value.trim().slice(0, 120));
    } },
    input, el("button", { type: "submit", className: "btn" }, "+ Add"));
}

// ===== the roadmap: steps down the middle, items branching left (odd) and right (even) =====
function roadmap(node, study) {
  const id = node.id;
  if (!study.steps.length && !editing) {
    return el("div", { className: "rm-empty" },
      el("p", { className: "hint" }, "No roadmap yet. Split this topic into steps, from the basics to the advanced parts."),
      el("button", { type: "button", className: "btn", onclick: () => { editing = true; render(); focusKey("new-step"); } }, "Start a roadmap"));
  }
  const steps = study.steps.map((s, si) => {
    // items stay in reading order in the HTML; CSS grid puts even ones left, odd ones right
    const cells = s.items.map((it, ii) => {
      const key = `item-${si}-${ii}`;
      const btn = el("button", { type: "button", className: "rm-item" + (it.done ? " is-done" : ""),
          onclick: () => actions.study(id, (st) => { st.steps[si].items[ii].done = !st.steps[si].items[ii].done; }) },
        el("i", { className: "tick", ariaHidden: "true" }), el("span", {}, it.text));
      btn.setAttribute("aria-pressed", String(!!it.done));
      btn.dataset.key = key;
      return el("div", { className: "rm-cell " + (ii % 2 ? "side-r" : "side-l") }, btn,
        editing ? iconBtn("Remove " + it.text, "×", () => actions.study(id, (st) => st.steps[si].items.splice(ii, 1))) : null);
    });
    const done = s.items.filter((i) => i.done).length;
    const title = el("div", { className: "rm-title" },
      el("h4", {}, s.title),
      s.items.length ? el("small", { className: "num" }, `${done}/${s.items.length}`) : null,
      editing ? iconBtn("Remove step " + s.title, "×", () => actions.study(id, (st) => st.steps.splice(si, 1))) : null);
    title.style.setProperty("--rows", Math.max(1, Math.ceil(s.items.length / 2)));   // the box spans its items' rows
    return el("li", { className: "rm-step" + (s.items.length && done === s.items.length ? " is-done" : "") },
      title, ...cells,
      editing ? el("div", { className: "rm-add" },
        miniForm(`Add an item to ${s.title}`, `new-item-${si}`, (text) => actions.study(id, (st) => st.steps[si].items.push({ text, done: false })))) : null);
  });
  return el("div", { className: "rm-wrap" },
    el("ol", { className: "roadmap" + (editing ? " is-editing" : "") }, ...steps),
    editing ? miniForm("Add a step (e.g. Basics)", "new-step", (title) => actions.study(id, (st) => st.steps.push({ title, items: [] }))) : null);
}

// ===== tips + notes (the side column) =====
function tips(node, study) {
  return el("section", { className: "study-card" },
    el("h3", {}, "Tips"),
    study.tips.length
      ? el("ul", { className: "tips" }, ...study.tips.map((t, i) => el("li", {}, el("span", {}, t),
          iconBtn("Remove tip", "×", () => actions.study(node.id, (st) => st.tips.splice(i, 1))))))
      : el("p", { className: "hint" }, "Advice for yourself: what helped, what to avoid, good resources."),
    miniForm("Add a tip", "new-tip", (text) => actions.study(node.id, (st) => st.tips.push(text))));
}

function notes(node, study) {
  const status = el("small", { className: "notes-status", role: "status" });
  const area = el("textarea", { className: "notes", value: study.notes || "", ariaLabel: "My notes on " + node.name,
    placeholder: "What I learned, questions, links, examples…" });
  area.dataset.key = "notes";
  area.addEventListener("input", () => {
    status.textContent = "…";
    clearTimeout(notesTimer);
    const id = node.id, text = area.value;
    // typing shouldn't redraw the page (the cursor would jump): save quietly after a short pause
    pendingNotes = () => { actions.study(id, (st) => { st.notes = text; }, false); status.textContent = "Saved"; };
    notesTimer = setTimeout(flushNotes, 400);
  });
  return el("section", { className: "study-card notes-card" },
    el("div", { className: "notes-head" }, el("h3", {}, "My notes"), status), area);
}

// a gentle nudge when the ticks and the level don't match
function nudge(node, prog) {
  const lv = node.level || 0;
  let text = null, to = null;
  if (prog.total && prog.done === prog.total && lv < 2) { text = "Every step is ticked."; to = 2; }
  else if (prog.done > 0 && lv === 0) { text = "You've started."; to = 1; }
  if (to === null) return null;
  return el("p", { className: "nudge" }, text + " ",
    el("button", { type: "button", className: "link-btn", onclick: () => actions.setLevel(node.id, to) }, `Mark it as ${LEVELS[to].label}`));
}

// ===== the whole page =====
export function render() {
  const page = $("study");
  const node = currentNode();
  const isStudy = !!node && isLeaf(node) && !node.children;
  // notes still waiting for their pause are saved first, so a redraw never loses them
  clearTimeout(notesTimer);
  flushNotes();
  if (!isStudy) {
    page.hidden = true; shownId = null; editing = false;
    return;
  }

  // remember focus so a redraw (tick an item, add a tip) doesn't lose your place
  const focusedKey = page.contains(document.activeElement) ? document.activeElement.dataset.key : null;
  const entering = shownId !== node.id;
  if (entering) editing = false;
  shownId = node.id;

  const color = currentField()?.color || "var(--holo)";
  page.style.setProperty("--c", color);
  const study = studyOf(node);
  const prog = studyProgress(study);

  // header: Back · Brain › Technology › Data › Statistics · Forward
  const crumbs = [{ name: "Brain", go: () => actions.home() }, ...pathNodes().map((n) => ({ name: n.name, go: () => actions.open(n.id) }))];
  const top = el("header", { className: "study-top" },
    el("button", { type: "button", className: "btn ghost", onclick: () => actions.back() }, "← Back"),
    el("nav", { className: "crumbs", ariaLabel: "How far into the brain you are" },
      el("ol", {}, ...crumbs.map((c, i) => el("li", {}, i === crumbs.length - 1
        ? el("span", { ariaCurrent: "page" }, c.name)
        : el("button", { type: "button", onclick: c.go }, c.name))))),
    el("button", { type: "button", className: "btn ghost", disabled: !actions.canForward(), onclick: () => actions.forward() }, "Forward →"));

  const pct = prog.total ? Math.round((prog.done / prog.total) * 100) : 0;
  const progBar = el("div", { className: "bar" }, el("i"));
  progBar.firstChild.style.width = pct + "%";

  const head = el("div", { className: "study-head" },
    el("p", { className: "eyebrow" }, "Study place"),
    el("h2", { id: "studyTitle", tabIndex: -1 }, node.name),
    node.note ? el("p", { className: "note" }, node.note) : null,
    levelSwitch(node, true),
    el("div", { className: "study-prog" },
      el("small", { className: "num" }, prog.total ? `${prog.done} of ${prog.total} roadmap items done` : "No roadmap items yet"),
      progBar),
    nudge(node, prog));

  const main = el("section", { className: "study-card roadmap-card" },
    el("div", { className: "card-head" },
      el("h3", {}, "Roadmap"),
      study.steps.length || editing
        ? el("button", { type: "button", className: "btn ghost small", ariaPressed: String(editing),
            onclick: () => { editing = !editing; render(); } }, editing ? "Done editing" : "Edit roadmap")
        : null),
    roadmap(node, study));

  const breakDown = el("section", { className: "study-card break" },
    el("h3", {}, "Too big? Break it down"),
    el("p", { className: "hint" }, "Split it into sub-topics: it becomes a constellation of its own, and its % comes from them."),
    el("form", { className: "add", onsubmit: (e) => {
        e.preventDefault();
        const v = e.target.elements[0].value.trim();
        if (v) actions.add(node.id, v);
      } },
      el("input", { placeholder: `Add a sub-topic to ${node.name}`, maxLength: 80, ariaLabel: `Add a sub-topic to ${node.name}` }),
      el("button", { type: "submit", className: "btn" }, "+ Add")));

  page.replaceChildren(el("div", { className: "study-inner" },
    top, head,
    el("div", { className: "study-grid" }, main,
      el("div", { className: "study-side" }, tips(node, study), notes(node, study), breakDown))));

  page.hidden = false;
  if (entering) {
    // wait for the camera to finish diving into the star, then fade the page in
    page.classList.remove("entering");
    void page.offsetWidth;                // restart the CSS animation
    if (!reducedMotion()) page.classList.add("entering");
    page.scrollTop = 0;
  }
  if (focusedKey) focusKey(focusedKey);
}

// notes typed in the last 400 ms are saved before leaving the page
let pendingNotes = null;
function flushNotes() { pendingNotes?.(); pendingNotes = null; }

function focusKey(key) {
  $("study").querySelector(`[data-key="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
}

export function initStudy(acts) { actions = acts; }
