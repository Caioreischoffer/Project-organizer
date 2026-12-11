// balls.js — the Balls view (Phase 6): one glowing 3D hologram ball per project.
//   colour = status · size = number of ideas · hover = grow + glow + name + idea "moons"
//   click = the camera flies to the ball, then views.js opens that project's slide.
// Loaded only when the Balls view is first opened (it pulls in Three.js, ~600 KB).
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { STATUS, isDone, byStatus } from "./data.js";
import { $, el } from "./dom.js";
import { blip } from "./sound.js";

const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// ===== PART 1: settings =====
const MIN_R = 0.28, MAX_R = 0.75;   // ball radius limits
const R_PER_IDEA = 0.06;            // each idea makes the ball a bit bigger
const BOB = 0.12;                   // how far a ball floats up/down
const MAX_MOONS = 24;
const EASE = 0.12;                  // hover easing: value += (target - value) * EASE
const FLY_MS = 800;
const MOVE_MS = 1400;               // a ball travelling between the pedestal and the sky

const radiusFor = (p) => isDone(p)
  ? Math.min(0.24, 0.13 + p.ideas.length * 0.015)   // done projects: small bright stars
  : Math.min(MAX_R, MIN_R + p.ideas.length * R_PER_IDEA);

// Status colour straight from the CSS tokens (one source of truth: styles.css)
function statusColor(status) {
  const cssVar = (STATUS[status] || STATUS.idea).color.slice(4, -1);   // "var(--idea)" -> "--idea"
  return getComputedStyle(document.documentElement).getPropertyValue(cssVar).trim() || "#4fd6ff";
}

// ===== PART 2: layout = points spread evenly on a flattened sphere (Fibonacci spiral) =====
// Same index -> same place, so balls don't jump around between visits.
function layoutRadius(n) { return n <= 1 ? 0 : 1.1 + Math.sqrt(n) * 0.55; }
function layout(n) {
  const R = layoutRadius(n);
  return Array.from({ length: n }, (_, i) => {
    if (n === 1) return new THREE.Vector3();
    const y = 1 - ((i + 0.5) / n) * 2;          // from 1 down to -1
    const ring = Math.sqrt(1 - y * y);           // radius of the circle at that height
    const angle = i * 2.39996;                   // golden angle: never lines up, always spreads out
    return new THREE.Vector3(Math.cos(angle) * ring * R, y * R * 0.6, Math.sin(angle) * ring * R);
  });
}

// The sky: done projects in a gentle zig-zag arc above and behind the pedestal,
// like the stars of a constellation. Oldest finish on the left.
function skyHeight(clusterR) { return clusterR * 0.6 + MAX_R + 1.2; }
function skyLayout(n, clusterR) {
  const y0 = skyHeight(clusterR);
  const width = Math.max(2.5, n * 1.15);
  return Array.from({ length: n }, (_, i) => {
    const t = n === 1 ? 0.5 : i / (n - 1);
    return new THREE.Vector3(
      (t - 0.5) * width,
      y0 + Math.sin(t * Math.PI) * 0.55 + Math.sin(i * 1.9) * 0.4,   // arc + zig-zag
      -1.4 - Math.cos(i * 1.3) * 0.7);
  });
}

// ===== PART 3: materials =====
const time = { value: 0 };   // shared by every ball's shader

// The hologram look: see-through, glowing edges (Fresnel), colours ADD like light.
// uAmount: 0 = resting, 1 = hovered (brighter).
// No scan lines: on big, close spheres they became thick dark stripes that looked like a glitch.
// Dithering: smooth dark gradients can show visible "steps" (banding) on 8-bit screens; adding a
// tiny random value (±half a colour step) per pixel hides the steps without being visible itself.
// `boost` > 1 makes a sphere brighter: a dim white hologram looks grey next to saturated colours.
function hologramMaterial(color, boost = 1) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: time, uAmount: { value: 0 }, uColor: { value: new THREE.Color(color) }, uBoost: { value: boost } },
    vertexShader: `
      varying vec3 vNormal; varying vec3 vView; varying float vY;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vec4 view = viewMatrix * world;
        vNormal = normalize(normalMatrix * normal);
        vView = normalize(-view.xyz);
        vY = position.y;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `
      uniform float uTime; uniform float uAmount; uniform vec3 uColor; uniform float uBoost;
      varying vec3 vNormal; varying vec3 vView; varying float vY;
      void main() {
        float edge = 1.0 - abs(dot(normalize(vNormal), vView));   // 0 facing you, 1 at the rim
        float glow = pow(edge, 2.0);
        float strength = (0.14 + glow * 1.25) * (1.0 + uAmount * 0.9);
        vec3 color = uColor * strength * uBoost;
        float noise = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
        color += (noise - 0.5) / 255.0;                             // dithering against banding
        gl_FragColor = vec4(max(color, 0.0), 1.0);
      }`,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
}

// A soft round light texture, drawn once on a small canvas, used as each ball's halo.
// Drawn pixel by pixel with a smooth falloff + dithering, so the glow fades out without rings.
function haloTexture() {
  const size = 256, c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d");
  const img = g.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x - size / 2 + 0.5, y - size / 2 + 0.5) / (size / 2);   // 0 centre, 1 edge
      const fall = Math.max(0, 1 - d);
      const a = 0.5 * fall * fall * fall + Math.random() / 255;                        // smooth + dither
      const i = (y * size + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
      img.data[i + 3] = Math.min(255, a * 255);
    }
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ===== PART 4: the scene (built once) =====
let stage, renderer, scene, camera, controls, clock, raycaster, halo;
const sphereGeo = new THREE.SphereGeometry(1, 40, 28);   // shared by every ball (scaled per ball)
const moonGeo = new THREE.SphereGeometry(0.045, 12, 8);
const hitMat = new THREE.MeshBasicMaterial();           // never drawn (layer 1 only)
const world = new THREE.Group();                         // balls + hitboxes
const moonGroup = new THREE.Group();
let stars, links;
let onOpen = () => {};

export function init(stageEl, options) {
  stage = stageEl;
  onOpen = options.onOpen;
  // Throws if the browser can't make a WebGL context; views.js catches it and shows a message.
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  // The canvas fills the whole page now. On 2× screens that's 4× the pixels, so cap at 1.5×:
  // still sharp, much less work for laptop GPUs.
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  const canvas = renderer.domElement;
  canvas.setAttribute("role", "img");   // text alternative; the project buttons below are the keyboard way in
  stage.prepend(canvas);

  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
  clock = new THREE.Clock();
  halo = haloTexture();

  controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.autoRotateSpeed = 0.5;

  raycaster = new THREE.Raycaster();
  raycaster.layers.set(1);              // the "laser" only sees the invisible hitboxes

  // deep-space background: many tiny far stars + a few brighter near ones
  stars = new THREE.Group();
  stars.add(starLayer(1800, 14, 30, 0.05, 0.75), starLayer(140, 10, 18, 0.11, 1));

  // constellation lines between the done stars (positions are filled in every frame)
  links = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: statusColor("done"),
    transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false }));

  scene.add(world, moonGroup, stars, links);

  new ResizeObserver(resize).observe(stage);
  listen(canvas);
}

// `count` background stars spread in a shell between `near` and `far`, each slightly tinted
// (bluish, white or warm) and with its own brightness, like a real night sky.
function starLayer(count, near, far, size, opacity) {
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const tints = [new THREE.Color(0xbfd8ff), new THREE.Color(0xffffff), new THREE.Color(0xffe2c0)];
  const v = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    v.randomDirection().multiplyScalar(near + Math.random() * (far - near));
    pos.set([v.x, v.y, v.z], i * 3);
    const c = tints[i % 3].clone().multiplyScalar(0.35 + Math.random() * 0.65);   // random brightness
    col.set([c.r, c.g, c.b], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return new THREE.Points(geo, new THREE.PointsMaterial({ size, vertexColors: true, transparent: true,
    opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
}

function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  if (!w || !h) return;                  // view hidden
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}

// ===== PART 5: one ball per project =====
let balls = [];   // { p, mesh, glow, hit, home, from, moveStart, r, color, phase, speed, amount, star }
let clusterR = 0;
let skyY = 0, doneCount = 0;
const lastHome = new Map();   // id -> where the ball was last time, so a moved ball can fly to its new place

function clear() {
  for (const d of balls) {
    world.remove(d.mesh, d.glow, d.hit);
    d.mesh.material.dispose();
    d.glow.material.dispose();
  }
  balls = [];
  clearMoons();
}

function build(projects) {
  clear();
  // active projects on the pedestal, done projects up in the sky (oldest finish first)
  const active = projects.filter((p) => !isDone(p)).sort(byStatus);   // same order as the slides
  const done = projects.filter(isDone)
    .sort((a, b) => (a.doneAt || a.created).localeCompare(b.doneAt || b.created));
  clusterR = layoutRadius(active.length);
  skyY = skyHeight(clusterR);
  doneCount = done.length;
  const homes = new Map();
  layout(active.length).forEach((v, i) => homes.set(active[i].id, v));
  skyLayout(done.length, clusterR).forEach((v, i) => homes.set(done[i].id, v));

  [...active, ...done].forEach((p, i) => {
    const r = radiusFor(p);
    const color = statusColor(p.status);
    const home = homes.get(p.id);
    // Was this ball somewhere else last time (e.g. it was just finished or reopened)? Fly it over.
    const prev = lastHome.get(p.id);
    const from = prev && prev.distanceTo(home) > 0.01 && !reducedMotion() ? prev.clone() : null;

    const mesh = new THREE.Mesh(sphereGeo, hologramMaterial(color, p.status === "idea" ? 1.7 : 1));   // white ideas: brighter
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, color, transparent: true,
      opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false }));

    // Invisible hitbox on layer 1: it stays at HOME and never grows, and it's big enough to
    // cover the whole float range. So a hovered ball can't grow or drift out from under the
    // mouse and cause a flicker (the skill-brain lesson).
    const hit = new THREE.Mesh(sphereGeo, hitMat);
    hit.layers.set(1);
    hit.position.copy(home);
    hit.scale.setScalar(r + BOB);
    hit.userData.id = p.id;

    world.add(mesh, glow, hit);
    balls.push({ p, mesh, glow, hit, home, from, moveStart: null, r, color, star: isDone(p),
      phase: i * 1.7, speed: 0.6 + ((i * 37) % 10) / 25, amount: 0 });
  });

  // remember where everything is now (and forget deleted projects)
  lastHome.clear();
  for (const d of balls) lastHome.set(d.p.id, d.home.clone());

  links.visible = done.length > 1;
  stage.querySelector("canvas").setAttribute("aria-label",
    `3D view: ${active.length} active projects and ${done.length} finished projects up in the sky. ` +
    "Use the project buttons below to open one.");
}

// where the camera sits to see the pedestal (and the sky, if there are stars)
function homeView() {
  const top = doneCount ? skyY + 1 : clusterR * 0.6 + MAX_R;
  const bottom = -(clusterR * 0.6 + MAX_R + 0.2);
  const midY = (top + bottom) / 2;
  const span = Math.max(top - bottom, clusterR * 2 + 1.5, doneCount * 1.15);
  // the header and the bottom panel cover part of the page, so stand a bit farther back
  const dist = Math.max(4.5, span * 1.45 + 2.2) / Math.min(1, camera.aspect * 1.1);
  return { pos: new THREE.Vector3(0, midY + dist * 0.22, dist), target: new THREE.Vector3(0, midY + 0.15, 0) };
}
let savedView = null;   // where we were when we flew in, so "back" returns there

// ===== PART 6: hover (mouse, or keyboard focus on a project button) =====
let hoveredId = null;
let focusId = null;         // from the project buttons (keyboard / touch)
let mouseInside = false;
const mouse = new THREE.Vector2();

export function highlight(id) { focusId = id; }

function pick() {
  raycaster.setFromCamera(mouse, camera);
  const hits = raycaster.intersectObjects(balls.map((d) => d.hit), false);
  return hits.length ? hits[0].object.userData.id : null;
}

function setHovered(id) {
  if (id === hoveredId) return;
  hoveredId = id;
  clearMoons();
  const d = balls.find((b) => b.p.id === id);
  if (d) { makeMoons(d); blip("hover"); }
  renderer.domElement.classList.toggle("pointing", !!d);
  showTag(d);
}

// the floating name tag (HTML on top of the canvas, text via textContent)
const tag = () => $("ballTag");
function showTag(d) {
  const t = tag();
  if (!d) { t.classList.remove("on"); return; }
  const done = d.p.ideas.filter((i) => i.done).length;
  t.replaceChildren(d.star ? "★ " + d.p.title : d.p.title,
    el("small", {}, (d.star ? "done · " : "") + `${done}/${d.p.ideas.length} ideas`));
  t.style.setProperty("--c", d.color);
  t.classList.add("on");
}

// ===== PART 7: moons = this project's ideas, orbiting the hovered ball =====
let moons = [];   // { mesh, radius, tilt, offset, speed }
let moonMats = [];
function clearMoons() {
  for (const m of moons) moonGroup.remove(m.mesh);
  for (const mat of moonMats) mat.dispose();
  moons = [];
  moonMats = [];
}
function makeMoons(d) {
  const done = new THREE.MeshBasicMaterial({ color: d.color, transparent: true, opacity: 1,
    blending: THREE.AdditiveBlending, depthWrite: false });
  const todo = new THREE.MeshBasicMaterial({ color: d.color, transparent: true, opacity: 0.28,
    blending: THREE.AdditiveBlending, depthWrite: false });
  moonMats = [done, todo];
  const ideas = d.p.ideas.slice(0, MAX_MOONS);
  ideas.forEach((idea, i) => {
    const mesh = new THREE.Mesh(moonGeo, idea.done ? done : todo);   // done ideas = brighter moons
    moonGroup.add(mesh);
    moons.push({ mesh, d,
      radius: d.r * 1.28 + 0.22 + (i % 3) * 0.09,
      tilt: 0.25 + (i % 4) * 0.12,
      offset: (i / ideas.length) * Math.PI * 2,
      speed: 0.7 + (i % 5) * 0.08 });
  });
}

// ===== PART 8: flying the camera =====
let flight = null;   // { fromPos, fromTarget, toPos, toTarget, start, resolve }
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

function fly(toPos, toTarget) {
  return new Promise((resolve) => {
    flight = { fromPos: camera.position.clone(), fromTarget: controls.target.clone(),
      toPos, toTarget, start: null, resolve };
    controls.enabled = false;
  });
}

// Fly to a ball, resolve when the camera has arrived (instantly with reduced motion).
export function flyTo(id) {
  const d = balls.find((b) => b.p.id === id);
  if (!d || !renderer) return Promise.resolve();
  savedView = { pos: camera.position.clone(), target: controls.target.clone() };
  if (reducedMotion()) return Promise.resolve();
  const dir = camera.position.clone().sub(d.home).normalize();
  const toPos = d.home.clone().addScaledVector(dir, d.r * 3.2 + 0.5);
  return fly(toPos, d.home.clone());
}

function stepFlight(now) {
  if (!flight) return;
  flight.start ??= now;   // start from the first frame: same clock as `now` (Phase 2 lesson)
  const t = Math.min(Math.max((now - flight.start) / FLY_MS, 0), 1);
  const e = easeInOut(t);
  camera.position.lerpVectors(flight.fromPos, flight.toPos, e);
  controls.target.lerpVectors(flight.fromTarget, flight.toTarget, e);
  if (t >= 1) {
    const done = flight.resolve;
    flight = null;
    controls.enabled = true;
    done();
  }
}

// ===== PART 9: show / hide =====
let running = false, rafId = 0;

// show(projects, { returnFrom: id, keepCamera: true })
export function show(projects, opts = {}) {
  build(projects);
  resize();
  const home = homeView();
  const back = savedView || home;
  const from = balls.find((b) => b.p.id === opts.returnFrom);
  controls.minDistance = 1.2;
  controls.maxDistance = home.pos.length() * 2.2;

  if (from && !reducedMotion()) {
    // start close to the ball we came from, then fly back out
    const dir = back.pos.clone().sub(from.home).normalize();
    camera.position.copy(from.home).addScaledVector(dir, from.r * 3.2 + 0.5);
    controls.target.copy(from.home);
    fly(back.pos.clone(), back.target.clone());
  } else if (!opts.keepCamera) {
    flight = null;
    controls.enabled = true;
    camera.position.copy(from ? back.pos : home.pos);
    controls.target.copy(from ? back.target : home.target);
  }
  setHovered(null);
  if (!running) {
    running = true;
    step(performance.now());     // draw the first frame right away
    rafId = requestAnimationFrame(loop);
  }
}

export function hide() {
  running = false;               // stop drawing while hidden: no wasted GPU/battery
  cancelAnimationFrame(rafId);
  mouseInside = false;
  focusId = null;
  setHovered(null);
}

// ===== PART 10: the animation loop =====
const tmp = new THREE.Vector3();
const tmp2 = new THREE.Vector3();

// connect the stars in the order they were finished
function updateLinks() {
  if (!links.visible) return;
  const pts = balls.filter((d) => d.star).flatMap((d) => [d.mesh.position.x, d.mesh.position.y, d.mesh.position.z]);
  const geo = links.geometry;
  const attr = geo.getAttribute("position");
  if (!attr || attr.array.length !== pts.length) {
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pts), 3));
  } else {
    attr.array.set(pts);
    attr.needsUpdate = true;
  }
  geo.computeBoundingSphere();
}
function loop(now) {
  if (!running) return;
  step(now);
  rafId = requestAnimationFrame(loop);
}

function step(now) {
  const still = reducedMotion();
  const t = clock.getElapsedTime();
  if (!still) time.value = t;    // scan lines stand still with reduced motion

  const mousePick = mouseInside && !flight ? pick() : null;
  setHovered(focusId ?? mousePick);

  for (const d of balls) {
    const target = d.p.id === hoveredId ? 1 : 0;
    d.amount = still ? target : d.amount + (target - d.amount) * EASE;   // the easing from the prompt

    // travelling between pedestal and sky? (start time from the first frame: same clock as `now`)
    let base = d.home;
    if (d.from) {
      d.moveStart ??= now;
      const k = Math.min(Math.max((now - d.moveStart) / MOVE_MS, 0), 1);
      base = tmp2.copy(d.from).lerp(d.home, easeInOut(k));
      if (k >= 1) d.from = null;
    }

    // gentle float: up/down + a tiny drift, each ball with its own speed and offset (stars float less)
    const amp = d.star ? BOB * 0.35 : BOB;
    const bob = still ? 0 : Math.sin(t * d.speed + d.phase) * amp;
    const drift = still ? 0 : Math.sin(t * d.speed * 0.5 + d.phase) * 0.05;
    d.mesh.position.set(base.x + drift, base.y + bob, base.z - drift);
    d.mesh.scale.setScalar(d.r * (1 + 0.28 * d.amount));             // grow
    d.mesh.material.uniforms.uAmount.value = d.amount;                // glow brighter
    d.glow.position.copy(d.mesh.position);
    // stars get a bigger halo and twinkle slowly
    const twinkle = d.star && !still ? 0.12 * Math.sin(t * 1.3 + d.phase * 2) : 0;
    d.glow.scale.setScalar(d.r * ((d.star ? 5 : 3) + 1.2 * d.amount));
    d.glow.material.opacity = (d.star ? 0.5 : 0.28) + twinkle + 0.5 * d.amount;
  }
  updateLinks();

  for (const m of moons) {
    const a = (still ? 0 : t * m.speed) + m.offset;
    const grow = Math.max(m.d.amount, 0.001);                       // moons grow in with the hover
    tmp.set(Math.cos(a) * m.radius, Math.sin(a) * m.radius * m.tilt, Math.sin(a) * m.radius);
    m.mesh.position.copy(m.d.mesh.position).add(tmp);
    m.mesh.scale.setScalar(grow);
  }

  // keep the name tag above the hovered ball
  const d = balls.find((b) => b.p.id === hoveredId);
  if (d) {
    tmp.copy(d.mesh.position);
    tmp.y += d.r * 1.3 + 0.15;
    tmp.project(camera);
    tag().style.translate = `${((tmp.x + 1) / 2) * stage.clientWidth}px ${((1 - tmp.y) / 2) * stage.clientHeight}px`;
  }

  if (!still) stars.rotation.y = t * 0.01;
  stepFlight(now);
  controls.autoRotate = !hoveredId && !flight && !still;   // slow drift when idle
  controls.update();
  renderer.render(scene, camera);
}

// ===== PART 11: mouse / touch =====
function listen(canvas) {
  const toMouse = (e) => {
    const r = canvas.getBoundingClientRect();
    mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  };
  canvas.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return;   // touch has no hover
    toMouse(e);
    mouseInside = true;
  });
  canvas.addEventListener("pointerleave", () => { mouseInside = false; });

  let downAt = null;
  canvas.addEventListener("pointerdown", (e) => { downAt = [e.clientX, e.clientY]; });
  canvas.addEventListener("pointerup", (e) => {
    if (!downAt || flight) return;
    const moved = Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]);
    downAt = null;
    if (moved > 6) return;                  // that was a drag (rotate), not a click
    toMouse(e);
    const id = pick();
    if (id) flyTo(id).then(() => onOpen(id));
  });
}
