// scene.js — the 3D part: the hologram brain and the constellations of topic stars.
//   Brain mode (nothing open):   the brain; hover a region = it lights up in the field's colour.
//   Star mode (a field/topic open): the brain moves back and fades; the open topic sits in the
//   centre and its sub-topics float around it as stars joined by lines.
// The labels are HTML buttons placed over the canvas: readable, clickable, keyboard friendly.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { buildBrain, regionOf, anchorPoint, ANCHORS, BRAIN_R } from "./brain-model.js";
import { state, percent, isLeaf, leafCount, currentNode, currentField, LEVELS } from "./data.js";
import { el, reducedMotion } from "./dom.js";

const MAX_REGIONS = 12;                 // shader array size (10 fields + spare + brainstem slot 11)
const BRAIN_BLUE = new THREE.Color(0x2a7bff);
const EASE = 0.12;

let stage, labelsLayer, renderer, scene, camera, controls, clock;
let brain, brainMat, brainGeos, regionCount = 0, proxy;
let callbacks = { onPickField() {}, onOpen() {}, onSelect() {} };
const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();
let mouseInside = false;

// ===== PART 1: materials =====
// Dithering (tiny random ±½ colour step per pixel) hides banding in smooth dark gradients.
const DITHER = `
  float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  c += (n - 0.5) / 255.0;`;

// The brain: dark inside, glowing where the surface turns away from you (Fresnel) and along
// the grooves (aGroove). Each region can light up in its field colour (uAmounts[region]).
// The region is worked out PER PIXEL (nearest anchor, same rule as regionOf() in brain-model.js),
// so region borders are smooth curves instead of stair steps along the triangles.
function makeBrainMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColors: { value: Array.from({ length: MAX_REGIONS }, () => BRAIN_BLUE.clone()) },
      uAmounts: { value: new Array(MAX_REGIONS).fill(0) },
      uAnchors: { value: ANCHORS.map((a) => a.clone()) },
      uCount: { value: 1 },
      uFade: { value: 1 },
    },
    vertexShader: `
      attribute float aGroove; attribute float aRegion;
      varying vec3 vN; varying vec3 vV; varying vec3 vPos; varying float vGroove; varying float vStem;
      void main() {
        vec4 view = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-view.xyz);
        vPos = position;
        vGroove = aGroove; vStem = aRegion > 10.5 ? 1.0 : 0.0;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `
      uniform vec3 uColors[${MAX_REGIONS}]; uniform float uAmounts[${MAX_REGIONS}]; uniform float uFade;
      uniform vec3 uAnchors[${ANCHORS.length}]; uniform int uCount;
      varying vec3 vN; varying vec3 vV; varying vec3 vPos; varying float vGroove; varying float vStem;
      int regionAt(vec3 p) {
        vec3 d = normalize(vec3(abs(p.x) / ${BRAIN_R.x.toFixed(3)}, (p.y + 0.05) / ${BRAIN_R.y.toFixed(3)}, p.z / ${BRAIN_R.z.toFixed(3)}));
        int best = 0; float bestDot = -2.0;
        for (int i = 0; i < ${ANCHORS.length}; i++) {
          if (i >= uCount) break;
          float v = dot(d, uAnchors[i]);
          if (v > bestDot) { bestDot = v; best = i; }
        }
        return best;
      }
      void main() {
        int r = vStem > 0.5 ? ${MAX_REGIONS - 1} : regionAt(vPos);
        float amt = uAmounts[r];
        vec3 blue = vec3(0.16, 0.48, 1.0);
        vec3 col = mix(blue, uColors[r], amt);
        float edge = 1.0 - abs(dot(normalize(vN), normalize(vV)));   // 0 facing you, 1 at an edge
        float fres = pow(edge, 1.8);
        float line = pow(vGroove, 2.5);                              // glowing groove outlines
        float strength = 0.018 + fres * 0.5 + line * (0.32 + fres * 0.45);   // fold lines visible everywhere
        strength *= 1.0 + amt * 1.1;
        vec3 c = col * strength * uFade;
        ${DITHER}
        gl_FragColor = vec4(max(c, 0.0), 1.0);
      }`,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,              // inside surfaces glow too: the layered hologram look
  });
}

// A topic star: same idea, a glowing glass sphere in the field's colour.
function makeStarMaterial(color, boost) {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uBoost: { value: boost }, uAmount: { value: 0 }, uFade: { value: 0 } },
    vertexShader: `
      varying vec3 vN; varying vec3 vV;
      void main() {
        vec4 view = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal); vV = normalize(-view.xyz);
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `
      uniform vec3 uColor; uniform float uBoost; uniform float uAmount; uniform float uFade;
      varying vec3 vN; varying vec3 vV;
      void main() {
        float edge = 1.0 - abs(dot(normalize(vN), normalize(vV)));
        float strength = (0.2 + pow(edge, 2.0) * 1.3) * (1.0 + uAmount * 0.9) * uBoost;
        vec3 c = uColor * strength * uFade;
        ${DITHER}
        gl_FragColor = vec4(max(c, 0.0), 1.0);
      }`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  });
}

// soft round glow, drawn pixel by pixel with dithering (no rings)
function haloTexture() {
  const size = 256, c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d"), img = g.createImageData(size, size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const d = Math.hypot(x - size / 2 + 0.5, y - size / 2 + 0.5) / (size / 2);
    const f = Math.max(0, 1 - d), i = (y * size + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
    img.data[i + 3] = Math.min(255, (0.5 * f * f * f + Math.random() / 255) * 255);
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
let halo;

// deep-space background stars (same as Constellation)
function starLayer(count, near, far, size, opacity) {
  const pos = new Float32Array(count * 3), col = new Float32Array(count * 3);
  const tints = [new THREE.Color(0xbfd8ff), new THREE.Color(0xffffff), new THREE.Color(0xffe2c0)];
  const v = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    v.randomDirection().multiplyScalar(near + Math.random() * (far - near));
    pos.set([v.x, v.y, v.z], i * 3);
    const c = tints[i % 3].clone().multiplyScalar(0.35 + Math.random() * 0.65);
    col.set([c.r, c.g, c.b], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return new THREE.Points(geo, new THREE.PointsMaterial({ size, vertexColors: true, transparent: true,
    opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
}

// ===== PART 2: setup =====
export function init(stageEl, cbs) {
  stage = stageEl;
  callbacks = cbs;
  labelsLayer = el("div", { className: "labels" });
  stage.append(labelsLayer);

  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });   // throws without WebGL
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  const canvas = renderer.domElement;
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "3D hologram brain. Each glowing region is a field of knowledge; use the list in the panel to open one.");
  stage.prepend(canvas);

  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);
  camera.position.set(4.3, 0.7, 1.1);          // from the left side, front of the brain on the left
  clock = new THREE.Clock();
  halo = haloTexture();

  controls = new OrbitControls(camera, canvas);
  controls.target.set(0, -0.1, 0);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.minDistance = 2.4;
  controls.maxDistance = 9;
  controls.autoRotateSpeed = 0.45;

  scene.add(starLayer(1800, 14, 30, 0.05, 0.75), starLayer(140, 10, 18, 0.11, 1));

  // the brain
  brainMat = makeBrainMaterial();
  const built = buildBrain();
  brainGeos = built.folded;
  brain = new THREE.Group();
  for (const g of brainGeos) brain.add(new THREE.Mesh(g, brainMat));
  brain.add(new THREE.Mesh(built.stem, brainMat));
  scene.add(brain);

  // invisible, simple, never-moving shapes for the mouse "laser" (layer 1 is never drawn)
  proxy = new THREE.Group();
  const ell = (rx, ry, rz, x, y, z) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), new THREE.MeshBasicMaterial());
    m.scale.set(rx, ry, rz); m.position.set(x, y, z); m.layers.set(1);
    return m;
  };
  proxy.add(ell(0.64, 0.72, 1.04, 0.31, -0.02, 0), ell(0.64, 0.72, 1.04, -0.31, -0.02, 0), ell(0.6, 0.28, 0.34, 0, -0.46, -0.66));
  brain.add(proxy);
  raycaster.layers.set(1);

  new ResizeObserver(resize).observe(stage);
  resize();
  listen(canvas);
  sync();
  requestAnimationFrame(loop);
}

let visibleAspect = 1.3;   // width ÷ height of the free area next to the panel (set in resize)
function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  // centre the 3D in the free space next to the panel (right of it on desktop, above it on phones)
  const panel = document.getElementById("panel");
  const header = document.querySelector(".topbar");
  const wide = w > 760;
  const shiftX = wide && panel ? (panel.offsetLeft + panel.offsetWidth) / 2 : 0;
  // phones: the free area is between the title (top) and the panel (bottom sheet)
  const freeTop = !wide && header ? header.offsetHeight : 0;
  const freeBottom = !wide && panel ? panel.offsetTop : h;
  const shiftY = !wide ? h / 2 - (freeTop + freeBottom) / 2 : 0;
  if (shiftX || shiftY) camera.setViewOffset(w, h, -shiftX, shiftY, w, h);
  else camera.clearViewOffset();
  camera.updateProjectionMatrix();
  // The brain seen from the side is ~1.5× wider than tall. If the free area is narrower than
  // that (phones: only the part between title and panel is free), stand farther back so it fits.
  visibleAspect = wide ? (w - shiftX * 2) / h : w / Math.max(1, freeBottom - freeTop);
  const dist = 4.45 * Math.max(1, (wide ? 1.3 : 1.8) / visibleAspect);   // phones: extra room for the labels
  controls.maxDistance = Math.max(9, dist * 1.5);
  camera.position.sub(controls.target).setLength(dist).add(controls.target);
}

// ===== PART 3: keeping the scene in step with the data =====
let shownKey = null;      // which view is on screen ("" = brain, otherwise the open node's id)
let sky = null;           // the current constellation
const leaving = [];       // constellations animating away
let fieldLabels = [];

export function sync() {
  // fields added/removed: the shader splits the brain into that many regions
  regionCount = state.fields.length;
  brainMat.uniforms.uCount.value = Math.max(regionCount, 1);
  const colors = brainMat.uniforms.uColors.value;
  state.fields.forEach((f, i) => colors[i].set(f.color));

  buildFieldLabels();

  const node = currentNode();
  const key = node ? node.id : "";
  if (key !== shownKey) {
    // a different view: the old constellation flies away, a new one appears
    if (sky) { sky.leaving = true; leaving.push(sky); }
    sky = node ? buildSky(node, currentField()) : null;
    shownKey = key;
  } else if (sky) {
    // same view, data changed (level, rename, add, delete): rebuild without the entrance animation
    disposeSky(sky);
    sky = buildSky(node, currentField(), true);
  }
}

// ---- field labels (brain mode) ----
function buildFieldLabels() {
  for (const l of fieldLabels) l.el.remove();
  fieldLabels = state.fields.map((f, i) => {
    const pct = Math.round(percent(f));
    const b = el("button", { type: "button", className: "label field-label",
      onclick: () => callbacks.onPickField(f.id),
      onpointerenter: () => { labelHover = i; },
      onpointerleave: () => { labelHover = null; },
      onfocus: () => { labelHover = i; },
      onblur: () => { labelHover = null; } },
      el("i"), el("span", {}, f.name), el("small", {}, pct + "%"));
    b.style.setProperty("--c", f.color);
    labelsLayer.append(b);
    return { el: b, index: i };
  });
}
let labelHover = null;

// ---- a constellation: the open node in the centre, its children around it ----
function buildSky(node, field, instant = false) {
  const color = field?.color || "#4fd6ff";
  const group = new THREE.Group();
  scene.add(group);
  const s = { node, group, stars: [], lines: null, leaving: false, t: instant ? 1 : 0 };

  // lay the children out on rings in the plane facing the camera
  camera.updateMatrixWorld();
  const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
  const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
  const fwd = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 2);
  const centre = controls.target.clone();
  const kids = node.children || [];
  const n = kids.length;
  const R = Math.min(0.72 + n * 0.035, 1.12);                     // ring size (fits next to the panel)

  const addStar = (child, pos, size, isCentre) => {
    const pct = percent(child) / 100;
    const mesh = new THREE.Mesh(sphereGeo, makeStarMaterial(color, isCentre ? 1.3 : 0.55 + pct * 0.9));
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, color, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false }));
    const hit = new THREE.Mesh(sphereGeo, hitMat);
    hit.layers.set(1);
    hit.position.copy(pos);
    hit.scale.setScalar(size * 1.6 + 0.05);
    group.add(mesh, glow, hit);
    const label = starLabel(child, isCentre, color);
    const star = { node: child, mesh, glow, hit, pos, size, pct, isCentre, label, delay: isCentre ? 0 : 0.08 + s.stars.length * 0.035, amount: 0 };
    hit.userData.star = star;
    s.stars.push(star);
    return star;
  };

  addStar(node, centre.clone(), 0.1, true);
  const linePts = [];
  kids.forEach((child, i) => {
    const ring = n > 10 && i % 2 ? 0.62 : 1;                       // many children: two rings
    const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
    const depth = Math.sin(i * 2.3) * 0.25;
    const pos = centre.clone()
      .addScaledVector(right, Math.cos(a) * R * Math.min(1.3, Math.max(0.75, visibleAspect)) * ring)   // narrower on phones
      .addScaledVector(up, -Math.sin(a) * R * 0.8 * ring)
      .addScaledVector(fwd, depth * 0.6);
    // bigger star = more inside it; the smallest topics are small stars
    const size = isLeaf(child) ? 0.035 : Math.min(0.045 + Math.log2(1 + leafCount(child)) * 0.012, 0.09);
    addStar(child, pos, size, false);
    linePts.push(centre.x, centre.y, centre.z, pos.x, pos.y, pos.z);
  });
  const lg = new THREE.BufferGeometry();
  lg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(linePts), 3));
  s.lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false }));
  group.add(s.lines);
  if (instant) for (const st of s.stars) st.delay = 0;
  return s;
}
const sphereGeo = new THREE.SphereGeometry(1, 32, 24);
const hitMat = new THREE.MeshBasicMaterial();

// the HTML label of a star: name + % (+ the level of a leaf), a real button
function starLabel(node, isCentre, color) {
  const pct = Math.round(percent(node));
  const leaf = isLeaf(node);
  const kids = node.children?.length || 0;
  const detail = isCentre ? `${pct}%`
    : leaf ? `${LEVELS[node.level || 0].label} · ${pct}%`
    : `${pct}% · ${kids} topic${kids === 1 ? "" : "s"}`;
  const b = el("button", { type: "button", className: "label star-label" + (isCentre ? " is-centre" : "") + (leaf && !isCentre ? " is-leaf" : ""),
    onclick: () => { if (!isCentre) (leaf ? callbacks.onSelect : callbacks.onOpen)(node.id); },
    onpointerenter: () => { hoverStarId = node.id; },
    onpointerleave: () => { hoverStarId = null; },
    onfocus: () => { hoverStarId = node.id; },
    onblur: () => { hoverStarId = null; } },
    leaf && !isCentre ? el("i", { className: "lvl lvl-" + (node.level || 0) }) : null,
    el("span", {}, node.name), el("small", {}, detail));
  if (isCentre) b.tabIndex = -1;
  b.dataset.id = node.id;
  b.style.setProperty("--c", color);
  labelsLayer.append(b);
  return b;
}
let hoverStarId = null;

function disposeSky(s) {
  for (const st of s.stars) { st.mesh.material.dispose(); st.glow.material.dispose(); st.label.remove(); }
  s.lines.geometry.dispose(); s.lines.material.dispose();
  scene.remove(s.group);
}

// ===== PART 4: mouse =====
let hoverRegion = null;
function listen(canvas) {
  const toMouse = (e) => {
    const r = canvas.getBoundingClientRect();
    mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  };
  canvas.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") { toMouse(e); mouseInside = true; } });
  canvas.addEventListener("pointerleave", () => { mouseInside = false; });
  let downAt = null;
  canvas.addEventListener("pointerdown", (e) => { downAt = [e.clientX, e.clientY]; });
  canvas.addEventListener("pointerup", (e) => {
    if (!downAt) return;
    const moved = Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]);
    downAt = null;
    if (moved > 6) return;                                   // a drag (rotate), not a click
    toMouse(e);
    if (!sky) {
      const i = pickRegion();
      if (i !== null && state.fields[i]) callbacks.onPickField(state.fields[i].id);
    } else {
      const st = pickStar();
      if (st && !st.isCentre) (isLeaf(st.node) ? callbacks.onSelect : callbacks.onOpen)(st.node.id);
    }
  });
}

function pickRegion() {
  raycaster.setFromCamera(mouse, camera);
  const hit = raycaster.intersectObject(proxy, true)[0];
  if (!hit) return null;
  const p = brain.worldToLocal(hit.point.clone());
  return regionOf(p.x, p.y, p.z, state.fields.length);
}
function pickStar() {
  if (!sky) return null;
  raycaster.setFromCamera(mouse, camera);
  const hit = raycaster.intersectObjects(sky.stars.map((s) => s.hit), false)[0];
  return hit ? hit.object.userData.star : null;
}

// ===== PART 5: the animation loop =====
const tmp = new THREE.Vector3();
const brainHome = { pos: new THREE.Vector3(), scale: 1, fade: 1 };
let brainAway = null;

function loop() {
  requestAnimationFrame(loop);
  const dt = Math.min(clock.getDelta(), 0.05);
  const still = reducedMotion();
  const k = still ? 1 : EASE;
  const t = clock.elapsedTime;

  // --- hover ---
  hoverRegion = !sky && mouseInside ? pickRegion() : null;
  const pickedStar = sky && mouseInside ? pickStar() : null;
  const starHover = hoverStarId || pickedStar?.node.id || null;
  const regionLit = labelHover ?? hoverRegion;
  renderer.domElement.classList.toggle("pointing", (regionLit !== null && !sky) || (!!pickedStar && !pickedStar.isCentre));

  // --- brain: home in brain mode; small, faint and pushed back in star mode ---
  if (sky) {
    if (!brainAway) {                                         // push away from where the camera looks
      const dir = camera.position.clone().sub(controls.target).normalize();
      // far behind and a bit above the constellation, faint: context without clutter
      brainAway = { pos: dir.multiplyScalar(-6).add(new THREE.Vector3(0, 2.6, 0)), scale: 0.6, fade: 0.05 };
    }
  } else brainAway = null;
  const target = brainAway || brainHome;
  brain.position.lerp(target.pos, k);
  brain.scale.setScalar(THREE.MathUtils.lerp(brain.scale.x, target.scale, k));
  const u = brainMat.uniforms;
  u.uFade.value = THREE.MathUtils.lerp(u.uFade.value, target.fade, k);
  const openField = sky ? state.fields.indexOf(currentField()) : -1;
  for (let i = 0; i < MAX_REGIONS; i++) {
    const want = i === regionLit || i === openField ? 1 : 0;
    u.uAmounts.value[i] = THREE.MathUtils.lerp(u.uAmounts.value[i], want, k);
  }

  // --- field labels: shown in brain mode, on the side facing the camera ---
  const side = camera.position.x >= 0 ? 1 : -1;
  for (const fl of fieldLabels) {
    const p = anchorPoint(fl.index, side);
    const facing = tmp.copy(p).normalize().dot(camera.position.clone().sub(p).normalize());
    placeLabel(fl.el, brain.localToWorld(p.clone()));
    const vis = sky ? 0 : facing > -0.1 ? 1 : 0.35;
    fl.el.style.opacity = vis;
    fl.el.style.pointerEvents = sky ? "none" : "auto";
    fl.el.tabIndex = sky ? -1 : 0;
    fl.el.classList.toggle("lit", fl.index === regionLit);
  }

  // --- constellations ---
  if (sky) animateSky(sky, dt, still, starHover, t);
  for (let i = leaving.length - 1; i >= 0; i--) {
    const s = leaving[i];
    animateSky(s, dt, still, null, t);
    if (s.t <= 0) { disposeSky(s); leaving.splice(i, 1); }
  }

  controls.autoRotate = !sky && regionLit === null && !still;
  controls.update();
  renderer.render(scene, camera);
}

const easeOut = (x) => 1 - Math.pow(1 - x, 3);
function animateSky(s, dt, still, hoverId, t) {
  s.t = still ? (s.leaving ? 0 : 1) : Math.min(Math.max(s.t + (s.leaving ? -dt * 3 : dt * 1.6), 0), 1);
  for (const st of s.stars) {
    const local = still ? s.t : Math.min(Math.max((s.t - st.delay) / 0.6, 0), 1);   // staggered entrance
    const appear = easeOut(local);
    const lit = st.node.id === hoverId || st.node.id === state.selected ? 1 : 0;
    st.amount = still ? lit : st.amount + (lit - st.amount) * EASE;
    const bob = still || st.isCentre ? 0 : Math.sin(t * 0.8 + st.delay * 40) * 0.03;
    st.mesh.position.copy(st.pos).y += bob;
    st.mesh.scale.setScalar(st.size * appear * (1 + 0.3 * st.amount));
    st.mesh.material.uniforms.uFade.value = appear;
    st.mesh.material.uniforms.uAmount.value = st.amount;
    st.glow.position.copy(st.mesh.position);
    st.glow.scale.setScalar(st.size * (st.isCentre ? 9 : 6) * appear);
    st.glow.material.opacity = (0.25 + 0.5 * st.pct + 0.4 * st.amount) * appear;
    placeLabel(st.label, st.mesh.position, st.size);
    st.label.style.opacity = appear;
    st.label.style.pointerEvents = s.leaving ? "none" : "auto";
    st.label.classList.toggle("lit", lit === 1);
  }
  s.lines.material.opacity = 0.32 * easeOut(s.t);
}

// put an HTML label just above a 3D point
function placeLabel(label, worldPos, size = 0) {
  tmp.copy(worldPos);
  tmp.y += size * 1.2;
  tmp.project(camera);
  const behind = tmp.z > 1;
  const W = stage.clientWidth, half = label.offsetWidth / 2 + 6;
  // keep the label on screen: near an edge it slides inward instead of being cut off
  const x = Math.min(Math.max(((tmp.x + 1) / 2) * W, half), W - half);
  label.style.translate = `${x}px ${((1 - tmp.y) / 2) * stage.clientHeight}px`;
  label.hidden = behind;
}
