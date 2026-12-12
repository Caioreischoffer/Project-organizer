// panel.js — the side panel, drawn from the data every time something changes.
//   Top: the progress path (Brain → field → topic…) + Back / Forward buttons.
//   Brain level: overall %, one row per field (new fields come from the "+ New field" button).
//   Inside a field/topic: description, %, its topics (open › or set a level), add/rename/delete.
import { state, percent, brainPercent, isLeaf, pathNodes, currentNode, currentField, LEVELS } from "./data.js";
import { $, el } from "./dom.js";

let actions = {};   // given by main.js: open, openField, home, back, forward, canForward, select, setLevel, add, rename, remove

const pctText = (n) => Math.round(percent(n)) + "%";
// replaceChildren, but skipping empty parts (otherwise `null` would show up as the text "null")
const fill = (parent, ...parts) => parent.replaceChildren(...parts.filter(Boolean));
const bar = (n, color) => {
  const b = el("div", { className: "bar" }, el("i"));
  b.firstChild.style.width = percent(n) + "%";
  if (color) b.style.setProperty("--c", color);
  return b;
};

// counts of levels among all the leaves inside a node (or the whole brain)
function levelCounts(nodes) {
  const c = [0, 0, 0];
  const walk = (n) => (isLeaf(n) && !n.children ? c[n.level || 0]++ : n.children?.forEach(walk));
  nodes.forEach(walk);
  return c;
}

// ===== the 3-step level switch (Not started / Learning / Mastered) =====
export function levelSwitch(node, big = false) {
  return el("div", { className: "levels" + (big ? " big" : ""), role: "group", ariaLabel: "Level for " + node.name },
    ...LEVELS.map((lv, i) => {
      const b = el("button", { type: "button", className: "lvl-btn", title: lv.label,
        onclick: () => actions.setLevel(node.id, i) },
        el("i", { className: "lvl lvl-" + i }), big ? lv.label : el("span", { className: "sr-only" }, lv.label));
      b.setAttribute("aria-pressed", String((node.level || 0) === i));
      b.dataset.key = "lvl-" + i;     // lets the study page put focus back here after a redraw
      return b;
    }));
}

// ===== inline rename (✎): the name turns into an input; Enter saves, Escape cancels =====
function startRename(node, holder) {
  const input = el("input", { className: "rename", value: node.name, maxLength: 80, ariaLabel: "Rename " + node.name });
  let done = false;
  const finish = (keep) => {
    if (done) return;
    done = true;
    if (keep && input.value.trim() && input.value.trim() !== node.name) actions.rename(node.id, input.value);
    else render();
  };
  input.addEventListener("keydown", (e) => {
    if (e.isComposing) return;
    if (e.key === "Enter") { e.preventDefault(); finish(true); }
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); finish(false); }
  });
  input.addEventListener("blur", () => finish(true));
  holder.replaceChildren(input);
  input.focus();
  input.select();
}

// small icon buttons for a row
const iconBtn = (label, text, onclick, cls = "") => el("button", { type: "button", className: "icon-btn " + cls, ariaLabel: label, title: label, onclick }, text);

// ===== one row in a list =====
function row(node, color) {
  const name = el("span", { className: "row-name" }, node.name);
  const tools = el("span", { className: "row-tools" },
    iconBtn("Rename " + node.name, "✎", () => startRename(node, name)),
    iconBtn("Delete " + node.name, "×", () => actions.remove(node.id), "danger"));
  const li = el("li", { className: "row" });
  li.dataset.id = node.id;
  li.style.setProperty("--c", color);

  if (isLeaf(node) && !node.children) {
    // a topic to study: click anywhere on it to open its study page; the level switch stays handy
    li.append(el("button", { type: "button", className: "row-main row-open", onclick: () => actions.open(node.id) },
        name, el("small", {}, LEVELS[node.level || 0].label)),
      levelSwitch(node), tools,
      iconBtn("Open the study page for " + node.name, "›", () => actions.open(node.id), "open"));
  } else {
    const n = node.children?.length || 0;
    li.append(
      el("button", { type: "button", className: "row-main row-open", onclick: () => actions.open(node.id) },
        name, el("small", {}, `${pctText(node)} · ${n} topic${n === 1 ? "" : "s"}`), bar(node, color)),
      tools,
      iconBtn("Open " + node.name, "›", () => actions.open(node.id), "open"));
  }
  return li;
}

// ===== add form =====
function addForm(placeholder, onAdd, disabled = false) {
  const input = el("input", { placeholder, maxLength: 80, ariaLabel: placeholder, disabled });
  return el("form", { className: "add", onsubmit: (e) => {
      e.preventDefault();
      if (input.value.trim()) onAdd(input.value);
    } },
    input, el("button", { type: "submit", className: "btn primary", disabled }, "+ Add"));
}

// ===== the whole panel =====
export function render() {
  const panel = $("panel");
  const node = currentNode();
  const field = currentField();
  const color = field?.color || "var(--holo)";
  panel.style.setProperty("--c", color);
  // a topic with no sub-topics has its own full study page (study.js): the card steps aside
  panel.hidden = !!node && isLeaf(node) && !node.children;
  if (panel.hidden) return;

  // the progress path: how far into the brain you are. Brain → Business → Finance, one step per
  // level on a vertical line, lit in the field's colour. Click any earlier step to jump back to it.
  const steps = [{ name: "Brain", go: () => actions.home(), color: "var(--holo)" },
    ...pathNodes().map((n) => ({ name: n.name, go: () => actions.open(n.id), color }))];
  const path = el("nav", { className: "path", ariaLabel: "How far into the brain you are" },
    el("ol", {}, ...steps.map((s, i) => {
      const current = i === steps.length - 1;
      const li = el("li", { className: "step" + (current ? " is-current" : "") },
        current ? el("span", { className: "step-name", ariaCurrent: "step" }, s.name)
                : el("button", { type: "button", className: "step-name", onclick: s.go }, s.name));
      li.style.setProperty("--c", s.color);
      return li;
    })));

  // Back = one level up; Forward = back down to where you came from
  const navBtns = el("div", { className: "nav-btns" },
    el("button", { type: "button", className: "btn ghost", disabled: !node, onclick: () => actions.back() }, "← Back"),
    el("button", { type: "button", className: "btn ghost", disabled: !actions.canForward(), onclick: () => actions.forward() }, "Forward →"));

  if (!node) {
    // ---------- the whole brain ----------
    const counts = levelCounts(state.fields);
    fill(panel, path, navBtns,
      el("h2", { tabIndex: -1 }, "Your brain"),
      el("div", { className: "big" }, el("span", { className: "num" }, Math.round(brainPercent()) + "%"),
        el("small", {}, `${counts[2]} mastered · ${counts[1]} learning · ${counts[0]} to start`)),
      bar({ children: state.fields }),
      el("p", { className: "hint" }, "Each glowing region is a field. Open one to go into the brain."),
      el("h3", {}, "Fields"),
      state.fields.length ? el("ul", { className: "rows" }, ...state.fields.map((f) => row(f, f.color)))
        : el("p", { className: "hint" }, "No fields yet. Add one with “+ New field” at the top."));
    return;
  }

  // ---------- a field or a topic with sub-topics (leaves get the study page instead) ----------
  const title = el("span", {}, node.name);
  const counts = levelCounts([node]);
  const kids = node.children || [];
  fill(panel, path, navBtns,
    el("div", { className: "head" },
      el("h2", { tabIndex: -1 }, title),
      el("span", { className: "head-tools" },
        iconBtn("Rename " + node.name, "✎", () => startRename(node, title)),
        iconBtn("Delete " + node.name, "×", () => actions.remove(node.id), "danger"))),
    node.note ? el("p", { className: "note" }, node.note) : null,
    el("div", { className: "big" }, el("span", { className: "num" }, pctText(node)),
      el("small", {}, `${counts[2]} mastered · ${counts[1]} learning · ${counts[0]} to start`)),
    bar(node, color),
    el("h3", {}, `Topics (${kids.length})`),
    kids.length ? el("ul", { className: "rows" }, ...kids.map((k) => row(k, color)))
      : el("p", { className: "hint" }, "No topics yet. Add the first one below."),
    addForm(`Add a topic to ${node.name}`, (name) => actions.add(node.id, name)));
}

export function initPanel(acts) { actions = acts; }

// after a redraw, put keyboard focus somewhere sensible (the study page's title when it's open)
export function focusTitle() {
  document.querySelector("#study:not([hidden]) h2, #panel:not([hidden]) h2")?.focus({ preventScroll: true });
}
export function focusRow(id) {
  const r = document.querySelector(`#panel .row[data-id="${CSS.escape(id)}"]`);
  r?.scrollIntoView({ block: "nearest" });
  r?.querySelector('.lvl-btn[aria-pressed="true"], .row-open')?.focus({ preventScroll: true });
}
export const countAll = () => {
  const c = levelCounts(state.fields);
  return { total: c[0] + c[1] + c[2], mastered: c[2], learning: c[1] };
};
