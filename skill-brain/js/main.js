// main.js — starts Skill Brain and connects the panel, the 3D scene and the header menu.
// Pattern (same as Constellation): change the data -> save -> redraw panel + scene.
import { state, save, find, pathTo, setLevel, addChild, addField, rename, remove, resetToStarter, brainPercent } from "./data.js";
import { $, toast } from "./dom.js";
import { initPanel, render as renderPanel, focusTitle, focusRow, countAll } from "./panel.js";
import { initMenu, closeMenu } from "./menu.js";

let scene = null;   // the 3D module, once it has loaded (the panel works without it)

// ============ redraw ============
function header() {
  const c = countAll();
  $("count").textContent = `${Math.round(brainPercent())}% overall · ${state.fields.length} fields · ${c.total} topics`;
}
function refresh() {           // redraw only (navigation)
  renderPanel();
  header();
  scene?.sync();
}
function update() {            // data changed: save + redraw
  save();
  refresh();
}

// ============ navigation ============
const nav = {
  home() { state.path = []; state.selected = null; refresh(); focusTitle(); },
  openField(id) { nav.open(id); },
  open(id) { state.path = pathTo(id); state.selected = null; refresh(); focusTitle(); },
  select(id) {                 // a leaf star was clicked: highlight its row in the panel
    state.selected = id;
    refresh();
    focusRow(id);
  },
  reveal(id) {                 // a sub-skill triangle on the brain was clicked: open its parent, select it
    state.path = pathTo(id).slice(0, -1);
    nav.select(id);
  },
  back() {
    if (state.selected) state.selected = null;
    else state.path = state.path.slice(0, -1);
    refresh();
    focusTitle();
  },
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
    $("panel").querySelector(".add input")?.focus();
  },
  rename(id, name) { rename(id, name); update(); },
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
  if (state.path.length || state.selected) nav.back();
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
    state.selected = null;
    $("restoreDialog").close();
    update();
    toast("Backup restored");
  } catch (err) { toast("That text isn't a valid backup"); }
};
$("resetBtn").onclick = () => { closeMenu(); $("resetDialog").showModal(); };
$("resetNo").onclick = () => $("resetDialog").close();
$("resetYes").onclick = () => { resetToStarter(); $("resetDialog").close(); update(); toast("Back to the starter roadmap"); };

// ============ start ============
initMenu();
initPanel({ ...nav, ...edit });
refresh();

// The 3D brain loads separately: if WebGL or the network is missing, the panel still works.
import("./scene.js")
  .then(async (mod) => {
    // init loads brain.glb (Caio's Blender model) first, so wait for it
    await mod.init($("stage"), { onPickField: nav.openField, onOpen: nav.open, onSelect: nav.select, onReveal: nav.reveal });
    scene = mod;
    $("stageMsg").hidden = true;
  })
  .catch(() => {
    $("stageMsg").textContent = "The 3D brain can't start here (no WebGL, or offline). Everything works from the panel.";
  });
