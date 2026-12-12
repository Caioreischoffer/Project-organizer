// main.js — starts Skill Brain and connects the panel, the 3D scene and the header menu.
// Pattern (same as Constellation): change the data -> save -> redraw panel + scene.
import { state, save, find, pathTo, setLevel, addChild, addField, rename, remove, resetToStarter, brainPercent, editStudy, MAX_FIELDS } from "./data.js";
import { $, toast } from "./dom.js";
import { initPanel, render as renderPanel, focusTitle, focusRow, countAll } from "./panel.js";
import { initStudy, render as renderStudy } from "./study.js";
import { initMenu, closeMenu } from "./menu.js";

let scene = null;   // the 3D module, once it has loaded (the panel works without it)

// ============ redraw ============
function header() {
  const c = countAll();
  $("count").textContent = `${Math.round(brainPercent())}% overall · ${state.fields.length} fields · ${c.total} topics`;
}
function refresh() {           // redraw only (navigation)
  renderPanel();
  renderStudy();
  header();
  scene?.sync();
}
function update() {            // data changed: save + redraw
  save();
  refresh();
}

// ============ navigation ============
// Back / Forward work like a browser: going back (or jumping to an earlier step of the path)
// remembers where you were, so Forward can take you down again. Going somewhere new forgets it.
const forwardStack = [];
function go(path) {
  const cur = state.path;
  const upward = path.length < cur.length && path.every((id, i) => cur[i] === id);
  if (upward) forwardStack.push(cur.slice());
  else forwardStack.length = 0;
  state.path = path;
  refresh();
  focusTitle();
}
const nav = {
  home() { go([]); },
  openField(id) { nav.open(id); },
  open(id) { go(pathTo(id)); },   // a topic with no sub-topics opens its study page
  back() { if (state.path.length) go(state.path.slice(0, -1)); },
  forward() {
    const path = forwardStack.pop();
    if (!path) return;
    state.path = path.filter((id) => find(id));   // skip anything deleted meanwhile
    refresh();
    focusTitle();
  },
  canForward: () => forwardStack.length > 0,
};

// ============ editing ============
const edit = {
  setLevel(id, level) { setLevel(id, level); update(); focusRow(id); },
  add(parentId, name) {
    const child = addChild(parentId, name);
    if (!child) return;
    update();
    toast(`Added “${child.name}”`);
    $("panel").querySelector(".add input")?.focus();
  },
  addField(name) {
    const f = addField(name);
    if (!f) return;
    update();
    toast(`New field: ${f.name}. The brain now has ${state.fields.length} regions.`);
  },
  rename(id, name) { rename(id, name); update(); },
  // the study page: change its roadmap / tips / notes. Notes save quietly (no redraw while typing).
  study(id, change, redraw = true) {
    editStudy(id, change);
    if (redraw) update(); else save();
  },
  remove(id) {
    const hit = find(id);
    if (!hit) return;
    const n = hit.node.children?.length || 0;
    $("confirmText").textContent = n
      ? `“${hit.node.name}” and everything inside it (${n} topic${n === 1 ? "" : "s"}) will be removed.`
      : `“${hit.node.name}” will be removed.`;
    pendingDelete = id;
    $("confirmDialog").showModal();
  },
};
let pendingDelete = null;
$("confirmNo").onclick = () => $("confirmDialog").close();
$("confirmYes").onclick = () => {
  remove(pendingDelete);
  $("confirmDialog").close();
  update();
  focusTitle();
  toast("Removed");
};

// Escape = one step back (unless typing or a dialog is open)
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || e.target.closest("input, textarea, dialog, [popover]")) return;
  if (document.querySelector("dialog[open]")) return;
  if (state.path.length) nav.back();
});

// ============ ⋯ menu: backup / restore / reset ============
$("backupBtn").onclick = async () => {
  closeMenu();
  try {
    await navigator.clipboard.writeText(JSON.stringify(state.fields, null, 2));
    toast("Backup copied. Paste it somewhere safe.");
  } catch (e) { toast("Couldn't copy here."); }
};
$("restoreBtn").onclick = () => { closeMenu(); $("fBackup").value = ""; $("restoreDialog").showModal(); };
$("restoreCancel").onclick = () => $("restoreDialog").close();
const validNode = (n) => n && typeof n.name === "string" && (!n.children || (Array.isArray(n.children) && n.children.every(validNode)));
$("restoreForm").onsubmit = (e) => {
  e.preventDefault();
  try {
    const data = JSON.parse($("fBackup").value);
    if (!Array.isArray(data) || !data.every(validNode)) throw new Error();
    state.fields = data;
    state.path = [];
    $("restoreDialog").close();
    update();
    toast("Backup restored");
  } catch (err) { toast("That text isn't a valid backup"); }
};
$("resetBtn").onclick = () => { closeMenu(); $("resetDialog").showModal(); };
$("resetNo").onclick = () => $("resetDialog").close();
$("resetYes").onclick = () => { resetToStarter(); $("resetDialog").close(); update(); toast("Back to the starter roadmap"); };

// ============ "+ New field" (top right): adds a field to the brain and to the path ============
$("newFieldBtn").onclick = () => {
  if (state.fields.length >= MAX_FIELDS) { toast(`Up to ${MAX_FIELDS} fields`); return; }
  $("fNewField").value = "";
  $("newFieldDialog").showModal();
};
$("newFieldCancel").onclick = () => $("newFieldDialog").close();
$("newFieldForm").onsubmit = (e) => {
  e.preventDefault();
  const name = $("fNewField").value.trim();
  if (!name) return;
  $("newFieldDialog").close();
  edit.addField(name);
};

// ============ start ============
initMenu();
initPanel({ ...nav, ...edit });
initStudy({ ...nav, ...edit });
refresh();

// The 3D brain loads separately: if WebGL or the network is missing, the panel still works.
import("./scene.js")
  .then(async (mod) => {
    // init loads brain.glb (Caio's Blender model) first, so wait for it
    await mod.init($("stage"), { onPickField: nav.openField, onOpen: nav.open });
    scene = mod;
    $("stageMsg").hidden = true;
  })
  .catch(() => {
    $("stageMsg").textContent = "The 3D brain can't start here (no WebGL, or offline). Everything works from the panel.";
  });
