// main.js — the starting point. Connects the header buttons, the ⋯ menu and the pop-ups
// (add/edit form, delete confirm, backup/restore), then starts every part of the app.
import { state, newId, today, setStatus, activeProjects } from "./data.js";
import { $, toast } from "./dom.js";
import { initSlides, render, update } from "./slides.js";
import { initViews } from "./views.js";
import { initSpotlight } from "./spotlight.js";
import { initSound, blip, isMuted, setMuted } from "./sound.js";
import { initMenu, closeMenu } from "./menu.js";

// ============ The add / edit form ============
function openForm(id = null) {
  state.editingId = id;
  const p = state.projects.find((x) => x.id === id);
  $("dialogTitle").textContent = p ? "Edit project" : "New project";
  $("fTitle").value = p ? p.title : "";
  $("fDesc").value = p ? p.description : "";
  $("fStatus").value = p ? p.status : "idea";
  $("deleteBtn").hidden = !p;
  $("projectDialog").showModal();
  $("fTitle").focus();
  blip("confirm");
}

$("addBtn").onclick = () => openForm();
$("cancelBtn").onclick = () => $("projectDialog").close();

$("projectForm").onsubmit = (e) => {
  e.preventDefault();
  const data = { title: $("fTitle").value.trim(), description: $("fDesc").value.trim() };
  const status = $("fStatus").value;
  if (!data.title) return;
  let p;
  if (state.editingId) {
    p = state.projects.find((x) => x.id === state.editingId);
    Object.assign(p, data);                                            // change the existing one
  } else {
    p = { id: newId(), created: today(), ideas: [], status: "idea", ...data };
    state.projects.push(p);                                            // add a new one at the end
  }
  setStatus(p, status);                                                // also stamps/removes doneAt
  // keep this project in view: new projects, and edited ones whose status moved them
  // (In progress always comes first, so changing the status can change its position)
  const i = activeProjects().indexOf(p);
  if (i >= 0) state.current = i;
  $("projectDialog").close();
  update();
  blip("confirm");
  toast(state.editingId ? "Saved" : "Project added");
};

// ============ Deleting (with "are you sure?") ============
$("deleteBtn").onclick = () => {
  const p = state.projects.find((x) => x.id === state.editingId);
  $("confirmText").textContent = `“${p.title}” and its ${p.ideas.length} ideas will be removed.`;
  $("confirmDialog").showModal();
};
$("confirmNo").onclick = () => $("confirmDialog").close();
$("confirmYes").onclick = () => {
  state.projects = state.projects.filter((x) => x.id !== state.editingId);
  $("confirmDialog").close();
  $("projectDialog").close();
  update();
  toast("Project deleted");
};

// ============ Backup and restore ============
$("backupBtn").onclick = async () => {
  closeMenu();
  try {
    await navigator.clipboard.writeText(JSON.stringify(state.projects, null, 2));
    blip("confirm");
    toast("Backup copied. Paste it somewhere safe.");
  } catch (e) {
    toast("Couldn't copy here. Try the file on your PC.");
  }
};
$("restoreBtn").onclick = () => { closeMenu(); $("fBackup").value = ""; $("restoreDialog").showModal(); };
$("restoreCancel").onclick = () => $("restoreDialog").close();
$("restoreForm").onsubmit = (e) => {
  e.preventDefault();
  try {
    const data = JSON.parse($("fBackup").value);
    if (!Array.isArray(data) || !data.every((p) => p.title && Array.isArray(p.ideas))) throw new Error();
    state.projects = data;
    state.current = 0;
    $("restoreDialog").close();
    update();
    blip("confirm");
    toast("Backup restored");
  } catch (err) {
    toast("That text isn't a valid backup");
  }
};

// ============ Sound: the "Sound" checkbox in the ⋯ menu + hover blips ============
function showSound() {
  $("soundItem").setAttribute("aria-checked", String(!isMuted()));   // ✓ = sound on
}
$("soundItem").onclick = () => {
  setMuted(!isMuted());
  showSound();
  blip("confirm");                // plays only when sound was just turned ON
  closeMenu({ delay: 300 });      // let the ✓ change be seen before the menu closes
};

// a soft blip when the mouse moves onto a button (once per button, not on every pixel)
let lastHovered = null;
document.addEventListener("pointerover", (e) => {
  if (e.pointerType !== "mouse") return;
  const target = e.target.closest("button");
  if (target === lastHovered) return;
  lastHovered = target;
  if (target && !target.disabled) blip("hover");
});

// ============ Start! ============
initSound();
showSound();
initMenu();
initSpotlight();
initSlides({ onEdit: openForm });   // give slides.js the function its Edit buttons call
render();
initViews();
