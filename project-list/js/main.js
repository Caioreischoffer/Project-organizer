// main.js — the starting point. Connects the header buttons and the pop-ups
// (add/edit form, delete confirm, backup/restore, mute), then starts every part of the app.
import { state, newId, today } from "./data.js";
import { $, toast } from "./dom.js";
import { initSlides, render, update } from "./slides.js";
import { initViews } from "./views.js";
import { initSpotlight } from "./spotlight.js";
import { initSound, blip, isMuted, setMuted } from "./sound.js";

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
  const data = { title: $("fTitle").value.trim(), description: $("fDesc").value.trim(), status: $("fStatus").value };
  if (!data.title) return;
  if (state.editingId) {
    Object.assign(state.projects.find((x) => x.id === state.editingId), data);   // change the existing one
  } else {
    state.projects.push({ id: newId(), created: today(), ideas: [], ...data });  // add a new one at the end
    state.current = state.projects.length - 1;
  }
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
  try {
    await navigator.clipboard.writeText(JSON.stringify(state.projects, null, 2));
    blip("confirm");
    toast("Backup copied. Paste it somewhere safe.");
  } catch (e) {
    toast("Couldn't copy here. Try the file on your PC.");
  }
};
$("restoreBtn").onclick = () => { $("fBackup").value = ""; $("restoreDialog").showModal(); };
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

// ============ Sound: mute button + hover blips ============
function showMute() {
  const muted = isMuted();
  $("muteBtn").setAttribute("aria-pressed", String(muted));   // pressed = muted; the label stays "Mute sounds"
  $("iconSound").hidden = muted;
  $("iconMuted").hidden = !muted;
}
$("muteBtn").onclick = () => {
  setMuted(!isMuted());
  showMute();
  blip("confirm");   // plays only when sound was just turned ON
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
showMute();
initSpotlight();
initSlides({ onEdit: openForm });   // give slides.js the function its Edit buttons call
render();
initViews();
