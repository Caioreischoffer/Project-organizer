// data.js — everything about the DATA: starter projects, status labels,
// loading/saving, and the one shared `state` object every file reads and changes.
// No DOM code here.

// ============ The starting data ============
// Used only the very first time (when nothing is saved yet).
const STARTER = [
  { id: "p1", title: "Personal Skill Tracker", status: "doing", created: "2026-11-26",
    description: "A 3D hologram brain split into big fields (Business, Technology, Society, Science, Health). Each field, sub-field and skill has a % made from milestones.",
    ideas: [
      { id: "i1", text: "Sci-fi hologram look", done: true },
      { id: "i2", text: "Add fields and milestones from inside the app", done: false },
      { id: "i3", text: "Click a lobe: camera zooms in, sub-fields appear as small glowing balls", done: false } ] },
  { id: "p2", title: "Project List", status: "doing", created: "2026-11-26",
    description: "A slide for every project with a short description and its own list of ideas. Add projects and ideas with buttons.",
    ideas: [
      { id: "i4", text: "Save to localStorage", done: true },
      { id: "i5", text: "Future: 3D skills map, small balls you zoom into and click to open a slide", done: false } ] },
  { id: "p3", title: "Espaço Zen", status: "doing", created: "2026-11-26",
    description: "Website and patient system for the therapy space.",
    ideas: [
      { id: "i6", text: "Top menu that opens a side bar: Services, About us, Courses & products, Reviews, Location & contacts, FAQ", done: false },
      { id: "i7", text: "\"Quero saber mais\" button", done: false } ] },
  { id: "p4", title: "Reverse Engineering", status: "idea", created: "2026-11-26",
    description: "Rebuild simplified clones of Spotify, Netflix and others to learn how they work, and study their system design.",
    ideas: [
      { id: "i8", text: "Spotify clone: playlists + player with my own music files", done: false },
      { id: "i9", text: "Netflix clone: catalog page, rows of posters, video player", done: false },
      { id: "i10", text: "Study each app's system design (how it streams, caches, recommends)", done: false } ] },
];

export const STATUS = {
  idea:   { label: "Idea",        color: "var(--idea)" },
  doing:  { label: "In progress", color: "var(--doing)" },
  done:   { label: "Done",        color: "var(--done)" },
  paused: { label: "Paused",      color: "var(--paused)" },
};

// ============ Saving and loading (localStorage) ============
const KEY = "caio-project-list";   // never change this, or saved projects disappear

function load() {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved) return JSON.parse(saved);
  } catch (e) { /* storage blocked: just use the starter list */ }
  return structuredClone(STARTER);
}

// ============ The shared state ============
// One object, shared by every module. Other files can't REASSIGN an imported
// variable (`projects = []` would throw), but they CAN change a property of an
// imported object (`state.projects = []` works). That's why it lives in here.
export const state = {
  projects: load(),
  current: 0,        // which slide is showing (an index into activeProjects(), not into projects)
  editingId: null,   // which project the form is editing (null = a new one)
};

export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state.projects)); } catch (e) {}
}

// ============ Small data helpers ============
// They create data values (ids, dates), not screen elements, so they live here.
export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
export const today = () => new Date().toISOString().slice(0, 10);

// Done projects live in their own area (the Done shelf / the sky); the rest are "active".
export const isDone = (p) => p.status === "done";

// Order of the active projects everywhere (slides, chips, stars): In progress first, then
// Ideas, then Paused. Array.sort is "stable", so inside each group the saved order is kept.
const STATUS_ORDER = { doing: 0, idea: 1, paused: 2 };
export const byStatus = (a, b) => (STATUS_ORDER[a.status] ?? 1) - (STATUS_ORDER[b.status] ?? 1);
export const activeProjects = () => state.projects.filter((p) => !isDone(p)).sort(byStatus);
export const doneProjects = () => state.projects.filter(isDone)
  .sort((a, b) => (a.doneAt || a.created).localeCompare(b.doneAt || b.created));   // oldest finish first

// Change a project's status. Finishing it stamps `doneAt` (an optional field: old data
// without it still works); reopening removes it.
export function setStatus(p, status) {
  if (status === "done" && p.status !== "done") p.doneAt = today();
  if (status !== "done") delete p.doneAt;
  p.status = status;
}
