// data.js — the skill tree: fields > topics > sub-topics > ... (any depth).
// Only DATA here: loading, saving, the % roll-up and the edit operations. No DOM, no 3D.
//
// A node:  { id, name, note?, color? (fields only), level? (leaves: 0|1|2), children? [], study? }
//   level 0 = not started (0%), 1 = learning (50%), 2 = mastered (100%)
//   a node WITH children ignores `level`: its % is the average of its children (recursion)
//   study (leaves): { steps: [{ title, items: [{ text, done }] }], tips: [string], notes: string }
import { STARTER_FIELDS } from "./roadmap.js";
import { STUDY_STARTERS } from "./study-starters.js";

const KEY = "caio-skill-brain";
export const MAX_FIELDS = 10;
export const LEVELS = [
  { label: "Not started", short: "Not started", pct: 0 },
  { label: "Learning", short: "Learning", pct: 50 },
  { label: "Mastered", short: "Mastered", pct: 100 },
];
// colours for new fields (the first unused one is picked)
const PALETTE = ["#ffa23a", "#ffe14d", "#5ee38a", "#b98bff", "#ff6b81", "#4fd6ff", "#ff8fd8", "#9be15d", "#6aa8ff", "#ffd166"];

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// give every node of a starter tree an id (recursion: a node, then all its children)
function withIds(node) {
  return { id: newId(), ...node, children: node.children?.map(withIds) };
}

function load() {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved) return JSON.parse(saved);
  } catch (e) { /* storage blocked: use the starter */ }
  return STARTER_FIELDS.map(withIds);
}

// The shared state (other modules change its properties, never reassign it)
export const state = {
  fields: load(),
  path: [],          // ids from a field down to the node being looked at; [] = whole brain
};

export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state.fields)); } catch (e) {}
}
save();   // the first visit stores the starter, so ids stay the same next time

// ============ reading the tree ============
export const isLeaf = (node) => !node.children || node.children.length === 0;

// The % of a node (0..100). Leaves: from their level. Parents: average of their children.
export function percent(node) {
  if (isLeaf(node)) return node.children ? 0 : LEVELS[node.level || 0].pct;   // empty branch = 0
  const sum = node.children.reduce((acc, child) => acc + percent(child), 0);
  return sum / node.children.length;
}
export const brainPercent = () =>
  state.fields.length ? state.fields.reduce((a, f) => a + percent(f), 0) / state.fields.length : 0;

// how many tickable topics (leaves) are inside a node; used for the size of a star
export function leafCount(node) {
  if (isLeaf(node)) return 1;
  return node.children.reduce((a, c) => a + leafCount(c), 0);
}

// find a node by id anywhere in the tree, with its parent and its field
export function find(id, nodes = state.fields, parent = null, field = null) {
  for (const node of nodes) {
    const f = field || node;
    if (node.id === id) return { node, parent, field: f };
    if (node.children) {
      const hit = find(id, node.children, node, f);
      if (hit) return hit;
    }
  }
  return null;
}

// ids from the field down to `id` (e.g. [technology, software, web]); [] if not found
export function pathTo(id, nodes = state.fields, trail = []) {
  for (const node of nodes) {
    if (node.id === id) return [...trail, node.id];
    if (node.children) {
      const found = pathTo(id, node.children, [...trail, node.id]);
      if (found.length) return found;
    }
  }
  return [];
}

// the nodes along state.path (field first)
export const pathNodes = () => state.path.map((id) => find(id)?.node).filter(Boolean);
export const currentNode = () => pathNodes().at(-1) || null;   // null = the whole brain
export const currentField = () => pathNodes()[0] || null;

// ============ changing the tree (callers then save + redraw) ============
export function setLevel(id, level) {
  const hit = find(id);
  if (hit && isLeaf(hit.node)) hit.node.level = level;
}

export function rename(id, name) {
  const hit = find(id);
  if (hit && name.trim()) hit.node.name = name.trim().slice(0, 80);
}

// add a topic under `parentId` (a leaf that gets a child becomes a branch: its level is dropped)
export function addChild(parentId, name) {
  const hit = find(parentId);
  if (!hit || !name.trim()) return null;
  const child = { id: newId(), name: name.trim().slice(0, 80), level: 0 };
  hit.node.children ||= [];
  delete hit.node.level;
  hit.node.children.push(child);
  return child;
}

export function addField(name) {
  if (!name.trim() || state.fields.length >= MAX_FIELDS) return null;
  const used = new Set(state.fields.map((f) => f.color));
  const color = PALETTE.find((c) => !used.has(c)) || PALETTE[state.fields.length % PALETTE.length];
  const field = { id: newId(), name: name.trim().slice(0, 40), color, children: [] };
  state.fields.push(field);
  return field;
}

export function remove(id) {
  const hit = find(id);
  if (!hit) return;
  if (!hit.parent) state.fields = state.fields.filter((f) => f.id !== id);
  else hit.parent.children = hit.parent.children.filter((c) => c.id !== id);
  // stop looking at something that no longer exists
  const at = state.path.indexOf(id);
  if (at >= 0) state.path = state.path.slice(0, at);
}

export function resetToStarter() {
  state.fields = STARTER_FIELDS.map(withIds);
  state.path = [];
}

// ============ the study page of a topic (roadmap steps, tips, notes) ============
// Reading: my saved study, else a copy of the starter for that name, else empty. Nothing is
// stored until I change something (so starters improve for every topic I haven't touched yet).
const emptyStudy = () => ({ steps: [], tips: [], notes: "" });
export function studyOf(node) {
  if (node.study) return node.study;
  const starter = STUDY_STARTERS[node.name];
  return starter ? { notes: "", ...structuredClone(starter) } : emptyStudy();
}
// Changing: the first change stores the study on the node; then `change` edits it.
export function editStudy(id, change) {
  const hit = find(id);
  if (!hit) return;
  hit.node.study ||= studyOf(hit.node);
  change(hit.node.study);
}
// how many roadmap items are ticked
export function studyProgress(study) {
  const items = study.steps.flatMap((s) => s.items);
  return { done: items.filter((i) => i.done).length, total: items.length };
}
