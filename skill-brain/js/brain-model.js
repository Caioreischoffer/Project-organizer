// brain-model.js — builds the brain shape in code (no Blender file needed).
// Output: Three.js geometries with two extra numbers per point:
//   aGroove: 0 on top of a fold, 1 deep in a groove  -> the glowing outlines
//   aRegion: 11 marks the brainstem (never a field); field regions are computed in the shader
import * as THREE from "three";

// ===== PART 1: noise =====
// Perlin noise: smooth random values in 3D. noise(x,y,z) is between about -1 and 1.
// Where it crosses 0 we draw a groove, so the grooves become wiggly lines, like brain folds.
const perm = new Uint8Array(512);
{
  let seed = 7;                                     // fixed seed: the same brain every time
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
}
const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const lerp = (a, b, t) => a + (b - a) * t;
function grad(h, x, y, z) {
  h &= 15;
  const u = h < 8 ? x : y, v = h < 4 ? y : (h === 12 || h === 14 ? x : z);
  return ((h & 1) ? -u : u) + ((h & 2) ? -v : v);
}
export function noise(x, y, z) {
  const X = Math.floor(x) & 255, Y = Math.floor(y) & 255, Z = Math.floor(z) & 255;
  x -= Math.floor(x); y -= Math.floor(y); z -= Math.floor(z);
  const u = fade(x), v = fade(y), w = fade(z);
  const A = perm[X] + Y, AA = perm[A] + Z, AB = perm[A + 1] + Z;
  const B = perm[X + 1] + Y, BA = perm[B] + Z, BB = perm[B + 1] + Z;
  return lerp(
    lerp(lerp(grad(perm[AA], x, y, z), grad(perm[BA], x - 1, y, z), u),
         lerp(grad(perm[AB], x, y - 1, z), grad(perm[BB], x - 1, y - 1, z), u), v),
    lerp(lerp(grad(perm[AA + 1], x, y, z - 1), grad(perm[BA + 1], x - 1, y, z - 1), u),
         lerp(grad(perm[AB + 1], x, y - 1, z - 1), grad(perm[BB + 1], x - 1, y - 1, z - 1), u), v), w);
}
const smoothstep = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };

// ===== PART 2: settings (play with these!) =====
const FOLD_FREQ = 3.7;    // more = more, thinner folds (lower = thick, rounded folds like the reference)
const FOLD_DEPTH = 0.075; // how deep the grooves go
const GROOVE_W = 0.13;    // width of the glowing groove line (in noise units)
const FOLD_ROUND = 0.34;  // how wide the rounded dip into a groove is
const WIGGLE = 0.38;      // how curvy the folds are
const SEGMENTS = [150, 104];   // mesh detail per half: enough for the wide folds, light for laptop GPUs

// ===== PART 3: field regions =====
// Each field gets an "anchor" direction on the brain; a point belongs to the nearest anchor.
// We compare MIRRORED points (|x|), so every region covers both halves, like real lobes.
// The first 5 match the classic lobes: frontal, parietal, temporal, occipital, cerebellum.
export const ANCHORS = [
  [0.35, 0.30, 0.90],   // frontal (front)
  [0.30, 0.95, -0.10],  // parietal (top)
  [0.95, -0.40, 0.25],  // temporal (side, low)
  [0.35, 0.15, -0.95],  // occipital (back)
  [0.35, -0.85, -0.55], // cerebellum (under the back)
  [0.20, 0.85, 0.55],   // top-front
  [0.95, 0.35, -0.20],  // side, middle
  [0.80, 0.50, 0.55],   // side, front-top
  [0.80, -0.10, -0.70], // side, back
  [0.60, -0.70, 0.45],  // underside, front
].map(([x, y, z]) => new THREE.Vector3(x, y, z).normalize());
export const BRAIN_R = new THREE.Vector3(0.95, 0.75, 1.05);   // rough overall size, to compare directions fairly

export function regionOf(x, y, z, count) {
  const dir = new THREE.Vector3(Math.abs(x) / BRAIN_R.x, (y + 0.05) / BRAIN_R.y, z / BRAIN_R.z).normalize();
  let best = 0, bestDot = -Infinity;
  for (let i = 0; i < Math.min(count, ANCHORS.length); i++) {
    const d = dir.dot(ANCHORS[i]);
    if (d > bestDot) { bestDot = d; best = i; }
  }
  return best;
}
// a point on the brain surface for each anchor (for the field labels)
export function anchorPoint(i, side = 1) {
  const a = ANCHORS[i];
  return new THREE.Vector3(a.x * BRAIN_R.x * side, a.y * BRAIN_R.y - 0.05, a.z * BRAIN_R.z).multiplyScalar(1.02);
}

// ===== PART 4: one hemisphere =====
const sylvianY = (z) => -0.05 - (z - 0.45) * 0.32;   // the big side groove above the temporal lobe
const centralZ = (y) => 0.05 - (y - 0.2) * 0.25;     // the groove between frontal and parietal

function hemisphere(side) {
  const geo = new THREE.SphereGeometry(1, ...SEGMENTS);
  const pos = geo.attributes.position;
  const groove = new Float32Array(pos.count);
  const R = new THREE.Vector3(0.6, 0.7, 1.0);
  const c = new THREE.Vector3(side * 0.31, 0, 0);
  const p = new THREE.Vector3(), n = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    // sphere seam faces the middle (hidden in the gap) for both halves
    p.set(pos.getX(i) * side, pos.getY(i), pos.getZ(i));   // SphereGeometry's seam is at -x
    n.copy(p);                                            // direction from the hemisphere centre
    p.multiply(R).add(c);

    // --- the big shape ---
    if (p.y < -0.32) p.y = -0.32 + (p.y + 0.32) * 0.45;                    // flatter bottom
    if (p.z < -0.55) p.y *= 1 - (-p.z - 0.55) * 0.35;                       // tapering back
    if (p.z > 0.55) p.y *= 1 - (p.z - 0.55) * 0.18;                         // rounder front
    const temporal = smoothstep(0.05, -0.3, p.y) * smoothstep(-0.55, -0.1, p.z) * smoothstep(0.75, 0.3, p.z);
    p.y -= 0.17 * temporal;                                                  // temporal lobe hangs lower
    p.x += side * 0.07 * temporal;
    const medial = side * p.x < 0.04;
    if (medial) p.x = side * 0.04;                                           // flat inner wall

    // --- the folds ---
    const ox = noise(p.x * 1.3 + 11, p.y * 1.3, p.z * 1.3) * WIGGLE;
    const oy = noise(p.x * 1.3, p.y * 1.3 + 23, p.z * 1.3) * WIGGLE;
    const oz = noise(p.x * 1.3, p.y * 1.3, p.z * 1.3 + 37) * WIGGLE;
    const v = Math.abs(noise((p.x + ox) * FOLD_FREQ, (p.y + oy) * FOLD_FREQ, (p.z + oz) * FOLD_FREQ));
    let g = 1 - smoothstep(0, GROOVE_W, v);                                  // 1 in a groove
    // smooth dip: round fold tops AND round groove bottoms (a sharp crease made jagged, "electric" edges)
    const dip = 1 - smoothstep(0, FOLD_ROUND, v);
    let push = -FOLD_DEPTH * dip * dip;

    // anatomical grooves (outer side only)
    const outer = smoothstep(0.2, 0.42, Math.abs(p.x));
    if (p.z > -0.45 && p.z < 0.7) {
      const s = 1 - smoothstep(0, 0.045, Math.abs(p.y - sylvianY(p.z)));
      push -= 0.09 * s * outer; g = Math.max(g, s * outer);
    }
    if (p.y > sylvianY(p.z)) {
      const s = 1 - smoothstep(0, 0.035, Math.abs(p.z - centralZ(p.y)));
      push -= 0.05 * s; g = Math.max(g, s * 0.9);
    }
    if (medial) { push *= 0.3; g *= 0.4; }

    n.multiply(new THREE.Vector3(1 / R.x, 1 / R.y, 1 / R.z)).normalize();   // ellipsoid normal
    p.addScaledVector(n, push);
    pos.setXYZ(i, p.x, p.y, p.z);
    groove[i] = g;
  }
  geo.setAttribute("aGroove", new THREE.BufferAttribute(groove, 1));
  return geo;
}

// ===== PART 5: cerebellum (fine horizontal folds) and brainstem =====
function cerebellum() {
  const geo = new THREE.SphereGeometry(1, 96, 64);
  const pos = geo.attributes.position;
  const groove = new Float32Array(pos.count);
  const R = new THREE.Vector3(0.6, 0.27, 0.34);
  const c = new THREE.Vector3(0, -0.46, -0.66);
  const p = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    n.set(pos.getX(i), pos.getY(i), pos.getZ(i));
    p.copy(n).multiply(R).add(c);
    const wob = noise(p.x * 4, p.y * 4, p.z * 4) * 0.7;
    const stripe = Math.abs(Math.sin(p.y * 62 + p.z * 8 + wob));             // 0 on thin lines
    let g = 1 - smoothstep(0, 0.35, stripe);
    let push = -0.016 * g;
    const mid = 1 - smoothstep(0, 0.05, Math.abs(p.x));                      // split in the middle
    push -= 0.04 * mid; g = Math.max(g, mid);
    n.multiply(new THREE.Vector3(1 / R.x, 1 / R.y, 1 / R.z)).normalize();
    p.addScaledVector(n, push);
    pos.setXYZ(i, p.x, p.y, p.z);
    groove[i] = g * 0.55;   // fine folds: dimmer lines than the big brain
  }
  geo.setAttribute("aGroove", new THREE.BufferAttribute(groove, 1));
  return geo;
}

function brainstem() {
  // a soft, tapered shape (a stretched sphere, thinner at the bottom), not a pipe
  const geo = new THREE.SphereGeometry(1, 40, 30);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const taper = 0.75 + 0.25 * (y + 1) / 2;                                 // thinner at the bottom
    pos.setXYZ(i, pos.getX(i) * 0.12 * taper, y * 0.34, pos.getZ(i) * 0.13 * taper);
  }
  geo.rotateX(0.3);
  geo.translate(0, -0.66, -0.27);
  geo.setAttribute("aGroove", new THREE.BufferAttribute(new Float32Array(pos.count), 1));
  geo.setAttribute("aRegion", new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count).fill(11), 1));
  return geo;
}

// ===== PART 6: build every piece =====
// The field regions are worked out per pixel in the shader (scene.js), so they can change
// whenever fields are added. Only the brainstem is marked (aRegion = 11: never a field).
export function buildBrain() {
  const folded = [hemisphere(1), hemisphere(-1), cerebellum()];
  for (const g of folded) {
    g.computeVertexNormals();
    g.setAttribute("aRegion", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count), 1));
  }
  const stem = brainstem();
  stem.computeVertexNormals();
  return { folded, stem };
}
