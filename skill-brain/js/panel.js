// panel.js — the side panel, drawn from the data every time something changes.
//   Brain level: overall %, one row per field, "add a field".
//   Inside a field/topic: breadcrumb, description, %, its topics (open › or set a level), add/rename/delete.
import { state, percent, brainPercent, isLeaf, pathNodes, currentNode, currentField, LEVELS, MAX_FIELDS } from "./data.js";
import { $, el } from "./dom.js";

let actions = {};   // given by main.js: open, openField, home, back, select, setLevel, add, addField, rename, remove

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
function levelSwitch(node, big = false) {
  return el("div", { className: "levels" + (big ? " big" : ""), role: "group", ariaLabel: "Level for " + node.name },
    ...LEVELS.map((lv, i) => {
      const b = el("button", { type: "button", className: "lvl-btn", title: lv.label,
        onclick: () => actions.setLevel(node.id, i) },
        el("i", { className: "lvl lvl-" + i }), big ? lv.label : el("span", { className: "sr-only" }, lv.label));
      b.setAttribute("aria-pressed", String((node.level || 0) === i));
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
  const li = el("li", { className: "row" + (state.selected === node.id ? " is-selected" : "") });
  li.dataset.id = node.id;
  li.style.setProperty("--c", color);

  if (isLeaf(node) && !node.children) {
    // a topic to tick: level switch + "break it down" (open it to add sub-topics)
    li.append(el("span", { className: "row-main" }, name, el("small", {}, LEVELS[node.level || 0].label)),
      levelSwitch(node), tools,
      iconBtn("Open " + node.name + " to add sub-topics", "›", () => actions.open(node.id), "open"));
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

  // breadcrumb: Brain › Technology › Software
  const crumbs = el("nav", { className: "crumbs", ariaLabel: "Where you are" },
    el("button", { type: "button", onclick: () => actions.home(), ariaCurrent: node ? null : "page" }, "Brain"),
    ...pathNodes().flatMap((n, i, all) => [
      el("span", { ariaHidden: "true" }, "›"),
      el("button", { type: "button", onclick: () => actions.open(n.id), ariaCurrent: i === all.length - 1 ? "page" : null }, n.name),
    ]));

  if (!node) {
    // ---------- the whole brain ----------
    const counts = levelCounts(state.fields);
    fill(panel, crumbs,
      el("h2", { tabIndex: -1 }, "Your brain"),
      el("div", { className: "big" }, el("span", { className: "num" }, Math.round(brainPercent()) + "%"),
        el("small", {}, `${counts[2]} mastered · ${counts[1]} learning · ${counts[0]} to start`)),
      bar({ children: state.fields }),
      el("p", { className: "hint" }, "Each glowing region is a field. Open one to see its roadmap."),
      el("h3", {}, "Fields"),
      el("ul", { className: "rows" }, ...state.fields.map((f) => row(f, f.color))),
      addForm(state.fields.length >= MAX_FIELDS ? `Up to ${MAX_FIELDS} fields` : "New field (e.g. Languages)",
        (name) => actions.addField(name), state.fields.length >= MAX_FIELDS));
    return;
  }

  // ---------- a field or topic ----------
  const leaf = isLeaf(node) && !node.children;
  const title = el("span", {}, node.name);
  const counts = levelCounts([node]);
  const kids = node.children || [];
  fill(panel, crumbs,
    el("div", { className: "head" },
      el("h2", { tabIndex: -1 }, title),
      el("span", { className: "head-tools" },
        iconBtn("Rename " + node.name, "✎", () => startRename(node, title)),
        iconBtn("Delete " + node.name, "×", () => actions.remove(node.id), "danger"))),
    node.note ? el("p", { className: "note" }, node.note) : null,
    el("div", { className: "big" }, el("span", { className: "num" }, pctText(node)),
      leaf ? el("small", {}, LEVELS[node.level || 0].label)
           : el("small", {}, `${counts[2]} mastered · ${counts[1]} learning · ${counts[0]} to start`)),
    bar(node, color),
    leaf ? levelSwitch(node, true) : null,
    el("h3", {}, leaf ? "Break it down" : `Topics (${kids.length})`),
    kids.length ? el("ul", { className: "rows" }, ...kids.map((k) => row(k, color)))
      : el("p", { className: "hint" }, leaf ? "Add sub-topics to split this into smaller steps. Its % will then come from them."
                                            : "No topics yet. Add the first one below."),
    addForm(`Add a topic to ${node.name}`, (name) => actions.add(node.id, name)),
    el("button", { type: "button", className: "btn ghost back", onclick: () => actions.back() }, "← Back"));
}

export function initPanel(acts) { actions = acts; }

// after a redraw, put keyboard focus somewhere sensible
export function focusTitle() { $("panel").querySelector("h2")?.focus({ preventScroll: true }); }
export function focusRow(id) {
  const r = $("panel").querySelector(`.row[data-id="${CSS.escape(id)}"]`);
  r?.scrollIntoView({ block: "nearest" });
  r?.querySelector('.lvl-btn[aria-pressed="true"], .row-open')?.focus({ preventScroll: true });
}
export const countAll = () => {
  const c = levelCounts(state.fields);
  return { total: c[0] + c[1] + c[2], mastered: c[2], learning: c[1] };
};
