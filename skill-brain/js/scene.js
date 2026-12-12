// scene.js — the 3D part: the hologram brain and the constellations of topic stars.
//   Brain mode (nothing open):   the brain; hover a region = it lights up in the field's colour.
//   Star mode (a field/topic open): the brain moves back and fades; the open topic sits in the
//   centre and its sub-topics float around it as stars joined by lines.
// The labels are HTML buttons placed over the canvas: readable, clickable, keyboard friendly.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { MeshSurfaceSampler } from "three/addons/math/MeshSurfaceSampler.js";
import { buildBrain, regionOf, anchorPoint, ANCHORS, BRAIN_R } from "./brain-model.js";
import { state, percent, isLeaf, leafCount, currentNode, currentField, LEVELS } from "./data.js";
import { el, reducedMotion } from "./dom.js";

const MAX_REGIONS = 12;                 // shader array size (10 fields + spare + brainstem slot 11)
const EASE = 0.12;

let stage, labelsLayer, renderer, composer, bloom, scene, camera, controls, clock;
let brain, brainMat, regionCount = 0, proxy;
let callbacks = { onPickField() {}, onOpen() {} };
const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();
let mouseInside = false;

// ===== PART 1: materials =====
// Dithering (tiny random ±½ colour step per pixel) hides banding in smooth dark gradients.
const DITHER = `
  float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  c += (n - 0.5) / 255.0;`;

// Which field region a point belongs to: the nearest anchor (same rule as regionOf() in
// brain-model.js), worked out per pixel so borders are smooth curves. Shared by both brains.
const REGION_GLSL = `
  int regionAt(vec3 p) {
    vec3 d = normalize(vec3(abs(p.x) / ${BRAIN_R.x.toFixed(3)}, (p.y + 0.05) / ${BRAIN_R.y.toFixed(3)}, p.z / ${BRAIN_R.z.toFixed(3)}));
    int best = 0; float bestDot = -2.0;
    for (int i = 0; i < ${ANCHORS.length}; i++) {
      if (i >= uCount) break;
      float v = dot(d, uAnchors[i]);
      if (v > bestDot) { bestDot = v; best = i; }
    }
    return best;
  }`;

// uniforms both brain materials have: field colours, how lit each region is, region anchors, fade
function brainUniforms() {
  return {
    uColors: { value: Array.from({ length: MAX_REGIONS }, () => BRAIN_BLUE.clone()) },
    uAmounts: { value: new Array(MAX_REGIONS).fill(0) },
    uAnchors: { value: ANCHORS.map((a) => a.clone()) },
    uCount: { value: 1 },
    uFade: { value: 1 },
  };
}

// ---- Caio's "Brain Hologram" look, ported from skill-brain/hologram.js ----
// Same colours, glow, lines, neural pulses and scan band as createBrainHologram(); added for this
// app: the region under the mouse turns its field colour (uAmounts) and the brain can fade (uFade).
const HOLO = {
  background: 0x020814,          // deep navy, like hologram.js
  base: new THREE.Color("#1e7bff"),   // body tint
  rim: new THREE.Color("#b46bff"),    // violet edge glow
  line: new THREE.Color("#bff4ff"),   // glowing sulci lines
};
const uTime = { value: 0 };     // one clock for the brain, its sparkles and the dust

function makeHologramMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { ...brainUniforms(), uTime, uBase: { value: HOLO.base }, uRim: { value: HOLO.rim }, uLine: { value: HOLO.line } },
    vertexShader: `
      attribute float aSulci; attribute float aRegion;
      varying vec3 vNormal; varying vec3 vViewDir; varying vec3 vPos; varying float vMask; varying float vStem;
      void main() {
        vMask = aSulci;
        vPos = position;
        vStem = aRegion > 10.5 ? 1.0 : 0.0;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform float uTime; uniform vec3 uBase; uniform vec3 uRim; uniform vec3 uLine;
      uniform vec3 uColors[${MAX_REGIONS}]; uniform float uAmounts[${MAX_REGIONS}]; uniform float uFade;
      uniform vec3 uAnchors[${ANCHORS.length}]; uniform int uCount;
      varying vec3 vNormal; varying vec3 vViewDir; varying vec3 vPos; varying float vMask; varying float vStem;
      ${REGION_GLSL}
      void main() {
        // hovered/open field: its region's body, rim and lines take the field colour
        int r = vStem > 0.5 ? ${MAX_REGIONS - 1} : regionAt(vPos);
        float amt = uAmounts[r];
        vec3 base = mix(uBase, uColors[r], amt);
        vec3 rim = mix(uRim, uColors[r], amt);
        vec3 lineCol = mix(uLine, mix(uColors[r], vec3(1.0), 0.35), amt);

        vec3 n = normalize(vNormal);
        float facing = abs(dot(n, normalize(vViewDir)));
        float fres = pow(1.0 - facing, 2.2);

        // thin glowing lines along the baked sulci mask
        float line = smoothstep(0.78, 0.97, vMask);
        // neural pulses travelling through the folds
        float wave = sin(vPos.y * 9.0 - uTime * 2.2 + sin(vPos.x * 6.0 + vPos.z * 4.0) * 1.5);
        float pulse = smoothstep(0.75, 1.0, wave);
        // slow horizontal scan band
        float scan = smoothstep(0.06, 0.0, abs(fract(vPos.y * 0.6 - uTime * 0.12) - 0.5) - 0.44);

        vec3 body = mix(base * 0.35, rim, fres);
        vec3 col = body * (0.25 + fres * 1.6) * (1.0 + amt * 0.8)
                 + lineCol * line * (0.55 + pulse * 1.6)
                 + lineCol * scan * 0.12;

        float back = gl_FrontFacing ? 1.0 : 0.22;   // dim the far side so it reads as a shell
        float alpha = (0.05 + fres * 0.75 + line * 0.8) * back * uFade;
        gl_FragColor = vec4(col * alpha, alpha);
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,   // light adds up
  });
}

// sparkles and dust: round soft points that twinkle (pointsVertex/pointsFragment of hologram.js)
function makePointsMaterial(color) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime, uPixelRatio: { value: renderer.getPixelRatio() }, uColor: { value: new THREE.Color(color) }, uFade: { value: 1 } },
    vertexShader: `
      attribute float aSeed; attribute float aSize;
      uniform float uTime; uniform float uPixelRatio;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        p += normalize(position) * sin(uTime * 0.8 + aSeed * 40.0) * 0.006;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = aSize * uPixelRatio * (2.4 / -mv.z);
        vAlpha = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(uTime * 2.0 + aSeed * 90.0), 3.0);
      }`,
    fragmentShader: `
      uniform vec3 uColor; uniform float uFade;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.0, d) * vAlpha * uFade;
        gl_FragColor = vec4(uColor * a, a);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
}
function pointsGeometry(pos, seed, size) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("aSeed", new THREE.Float32BufferAttribute(seed, 1));
  g.setAttribute("aSize", new THREE.Float32BufferAttribute(size, 1));
  return g;
}
// floating dust + warm sparks around the brain (hologram.js makeDust; radii scaled to this scene's 2-unit brain)
function makeDust(count, color, rMin, rMax, size) {
  const pos = [], seed = [], sz = [], v = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    v.randomDirection().multiplyScalar(rMin + Math.random() * (rMax - rMin));
    pos.push(v.x, v.y * 0.7, v.z);
    seed.push(Math.random()); sz.push(size * (0.4 + Math.random()));
  }
  return new THREE.Points(pointsGeometry(pos, seed, sz), makePointsMaterial(color));
}
// sparkling points sampled on the cortex surface (5000, like hologram.js)
function makeSparkles(geos, total) {
  const pos = [], seed = [], sz = [], p = new THREE.Vector3(), nrm = new THREE.Vector3();
  const counts = geos.map((g) => g.attributes.position.count);
  const sum = counts.reduce((a, b) => a + b, 0);
  geos.forEach((g, gi) => {
    const sampler = new MeshSurfaceSampler(new THREE.Mesh(g)).build();
    const n = Math.round(total * counts[gi] / sum);
    for (let i = 0; i < n; i++) {
      sampler.sample(p, nrm);
      p.addScaledVector(nrm, 0.005);
      pos.push(p.x, p.y, p.z);
      seed.push(Math.random()); sz.push(1.5 + Math.random() * 3.5);
    }
  });
  return new THREE.Points(pointsGeometry(pos, seed, sz), makePointsMaterial("#9ff0ff"));
}

// The code-generated brain (backup if brain.glb can't load): dark inside, glowing where the
// surface turns away from you (Fresnel) and along the grooves (aGroove).
function makeBrainMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: brainUniforms(),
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
      ${REGION_GLSL}
      void main() {
        int r = vStem > 0.5 ? ${MAX_REGIONS - 1} : regionAt(vPos);
        float amt = uAmounts[r];
        vec3 col = mix(vec3(0.16, 0.48, 1.0), uColors[r], amt);
        float edge = 1.0 - abs(dot(normalize(vN), normalize(vV)));
        float fres = pow(edge, 1.8);
        float line = pow(vGroove, 2.5);
        float strength = (0.018 + fres * 0.5 + line * (0.32 + fres * 0.45)) * (1.0 + amt * 1.1);
        vec3 c = col * strength * uFade;
        ${DITHER}
        gl_FragColor = vec4(max(c, 0.0), 1.0);
      }`,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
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
  canvas.setAttribute("aria-label", "3D hologram brain. Each region is a field of knowledge and lights up in its colour on hover; use the list in the panel to open one.");
  stage.prepend(canvas);

  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);
  camera.position.set(-4.2, 0.9, 1.3);         // same side as CAM_Main in the .blend: front of the brain on the right
  clock = new THREE.Clock();
  halo = haloTexture();

  controls = new OrbitControls(camera, canvas);
  controls.target.copy(HOME_TARGET);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.minDistance = 2.4;
  controls.maxDistance = 9;
  controls.autoRotateSpeed = 0.45;

  scene.add(starLayer(1800, 14, 30, 0.05, 0.75), starLayer(140, 10, 18, 0.11, 1));

  // render setup = hologram.js: navy background, plain sRGB output (no tone mapping), bloom
  scene.background = new THREE.Color(HOLO.background);
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.55, 0.4, 0.4);   // strength, radius, threshold (hologram.js)
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  // floating cyan dust + a few warm orange sparks around the brain (hologram.js)
  dust = makeDust(500, "#5fe8ff", 1.1, 2.75, 6);
  sparks = makeDust(14, "#ff8a3d", 1.25, 2.4, 22);
  scene.add(dust, sparks);

  // the brain: Caio's Blender model (brain.glb) with the hologram.js shader + surface sparkles;
  // if the file can't load, the brain generated in code (brain-model.js) is used instead
  brain = new THREE.Group();
  holo = new THREE.Group();          // the visible brain; bobs gently inside `brain` (hologram.js hover)
  brain.add(holo);
  scene.add(brain);
  const ready = loadBlenderBrain()
    .catch(() => {
      brainMat = makeBrainMaterial();
      const built = buildBrain();
      return [...built.folded, built.stem];
    })
    .then((geos) => {
      for (const g of geos) holo.add(new THREE.Mesh(g, brainMat));
      sparkles = makeSparkles(geos, matchMedia("(max-width: 760px), (pointer: coarse)").matches ? 3000 : 5000);
      holo.add(sparkles);
      buildProxy(geos);
      raycaster.layers.set(1);
      new ResizeObserver(resize).observe(stage);
      resize();
      listen(canvas);
      sync();
      requestAnimationFrame(loop);
    });
  return ready;
}
const BRAIN_BLUE = new THREE.Color(0x2a7bff);
let holo, sparkles, dust, sparks;

// ===== PART 2b: Caio's Blender brain =====
// brain.glb = the 4 meshes of "3D Brain Hologram.blend" (hemispheres, cerebellum, brainstem)
// exported with their 'Sulci' colour attribute (high = inside a groove).
async function loadBlenderBrain() {
  const { GLTFLoader } = await import("three/addons/loaders/GLTFLoader.js");
  const gltf = await new GLTFLoader().loadAsync("./brain.glb");
  gltf.scene.updateMatrixWorld(true);
  const parts = [];
  gltf.scene.traverse((o) => { if (o.isMesh) parts.push(o); });
  if (!parts.length) throw new Error("no meshes in brain.glb");

  // Blender's brain faces +Y (glTF -Z); this scene's front is +Z: turn it around.
  const turn = new THREE.Matrix4().makeRotationY(Math.PI);
  const geos = parts.map((m) => {
    const g = m.geometry.clone();
    g.applyMatrix4(m.matrixWorld);
    g.applyMatrix4(turn);
    // the Sulci colour -> one number per point (aSulci); the brainstem is marked aRegion = 11
    const col = g.getAttribute("color");
    const count = g.attributes.position.count;
    const sulci = new Float32Array(count);
    if (col) for (let i = 0; i < count; i++) sulci[i] = col.getX(i);
    g.setAttribute("aSulci", new THREE.BufferAttribute(sulci, 1));
    g.setAttribute("aRegion", new THREE.BufferAttribute(new Float32Array(count).fill(/stem/i.test(m.name) ? 11 : 0), 1));
    g.userData.name = m.name;
    return g;
  });

  // fit it to this scene's size: hemispheres 2 units long, centred (same frame as the field anchors)
  const box = new THREE.Box3();
  geos.filter((g) => /hemisphere/i.test(g.userData.name)).forEach((g) => { g.computeBoundingBox(); box.union(g.boundingBox); });
  if (box.isEmpty()) geos.forEach((g) => { g.computeBoundingBox(); box.union(g.boundingBox); });
  const size = box.getSize(new THREE.Vector3()), centre = box.getCenter(new THREE.Vector3());
  const k = 2 / size.z;
  const fit = new THREE.Matrix4().makeScale(k, k, k).multiply(new THREE.Matrix4().makeTranslation(-centre.x, -centre.y + 0.02 / k, -centre.z));
  geos.forEach((g) => g.applyMatrix4(fit));

  brainMat = makeHologramMaterial();

  return geos;
}
// invisible, simple, never-moving ellipsoids around each brain part, for the mouse "laser"
// (layer 1 is never drawn). Fitted to whatever brain was loaded.
function buildProxy(geos) {
  proxy = new THREE.Group();
  for (const g of geos) {
    g.computeBoundingBox();
    if (g.getAttribute("aRegion")?.getX(0) > 10.5) continue;           // not the brainstem
    // ×1.1: an ellipsoid inside the box is smaller than the mesh near its corners; a bit bigger
    // so a click anywhere on the visible brain counts
    const s = g.boundingBox.getSize(new THREE.Vector3()).multiplyScalar(0.55);
    const c = g.boundingBox.getCenter(new THREE.Vector3());
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), new THREE.MeshBasicMaterial());
    m.scale.copy(s); m.position.copy(c); m.layers.set(1);
    proxy.add(m);
  }
  brain.add(proxy);
}

let visibleAspect = 1.3;   // width ÷ height of the free area next to the panel (set in resize)
function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  composer?.setSize(w, h);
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
  homeDist = dist;
  if (!dive) camera.position.sub(controls.target).setLength(dist).add(controls.target);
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
    // a different view: dive into the clicked spot (deeper) or pull out (back), then show it
    const first = shownKey === null;                      // page just loaded: no flight
    const deeper = state.path.length > shownDepth;
    const focus = deeper ? focusFor(node) : null;
    shownKey = key;
    shownDepth = state.path.length;
    if (first) finishSwap(); else startDive(deeper, focus);
  } else if (sky) {
    // same view, data changed (level, rename, add, delete): rebuild without the entrance animation
    // (also mid-flight: during the dive's first half there is no sky yet, and finishSwap builds fresh)
    disposeSky(sky);
    sky = buildSky(node, currentField(), true);
  }
}
let shownDepth = 0;

// ===== the "going into the brain" transition =====
// Phase 1 (in): the camera flies INTO the clicked region/star while the old view fades away.
// Phase 2 (out of it): the new view is built, and the camera keeps moving forward onto it from
// farther back, so it feels like one continuous flight. Going back does the reverse: the camera
// pulls back, then comes out of the brain/star it was in. Reduced motion: an instant swap.
let dive = null, lastPick = null;
const DIVE_IN = 0.55, DIVE_OUT = 0.8;   // seconds
const easeIn = (x) => x * x * x;

// where to fly into: the exact spot that was clicked, else that topic's star, else its field region
function focusFor(node) {
  if (lastPick && performance.now() - lastPick.at < 1500) return lastPick.point.clone();
  const st = sky?.stars.find((s) => s.node.id === node?.id);
  if (st) return st.mesh.getWorldPosition(new THREE.Vector3());
  const fi = state.fields.indexOf(node);
  if (!sky && fi >= 0) return brain.localToWorld(anchorPoint(fi, labelSide));
  return controls.target.clone();
}

function startDive(deeper, focus) {
  lastPick = null;
  if (sky) { sky.leaving = true; leaving.push(sky); sky = null; }    // the old constellation fades out now
  if (reducedMotion()) { finishSwap(); dive = null; return; }
  const dir = camera.position.clone().sub(controls.target).normalize();
  dive = { t: 0, phase: 1, deeper, dir,
    fromPos: camera.position.clone(), fromTarget: controls.target.clone(),
    focus: focus || controls.target.clone() };
  controls.enabled = false;
}

// build the view that is open now (or the brain), and put the brain where it belongs, faded
function finishSwap() {
  const node = currentNode();
  sky = node ? buildSky(node, currentField()) : null;
  snapBrain = true;
}
let snapBrain = false;

function animateDive(dt) {
  dive.t += dt;
  if (dive.phase === 1) {
    const e = easeIn(Math.min(dive.t / DIVE_IN, 1));
    if (dive.deeper) {
      // fly into the focus point
      controls.target.lerpVectors(dive.fromTarget, dive.focus, e);
      camera.position.lerpVectors(dive.fromPos, dive.focus, e * 0.85);
    } else {
      // pull back
      camera.position.copy(dive.fromTarget).addScaledVector(dive.dir, homeDist * (1 + e * 1.4));
    }
    if (dive.t >= DIVE_IN) {
      // phase 2: standard view again (same direction), new view built, camera starts off-distance
      controls.target.copy(HOME_TARGET);
      camera.position.copy(HOME_TARGET).addScaledVector(dive.dir, homeDist * (dive.deeper ? 2.2 : 0.35));
      camera.lookAt(controls.target);
      camera.updateMatrixWorld();
      finishSwap();
      if (!sky) brainMat.uniforms.uFade.value = 0;                   // back at the brain: it fades in
      dive.phase = 2; dive.t = 0;
    }
  } else {
    const e = easeOut(Math.min(dive.t / DIVE_OUT, 1));
    const from = dive.deeper ? 2.2 : 0.35;
    camera.position.copy(HOME_TARGET).addScaledVector(dive.dir, homeDist * (from + (1 - from) * e));
    if (dive.t >= DIVE_OUT) { dive = null; controls.enabled = true; }
  }
  camera.lookAt(controls.target);
}
const HOME_TARGET = new THREE.Vector3(0, -0.1, 0);
let labelSide = -1;      // -1..1: which half of the brain the field labels sit on (follows the camera)
let homeDist = 4.45;

// ---- field labels (brain mode) ----
function buildFieldLabels() {
  for (const l of fieldLabels) l.el.remove();
  fieldLabels = state.fields.map((f, i) => {
    // name only: the % lives in the card
    const b = el("button", { type: "button", className: "label field-label", ariaLabel: `Open ${f.name}`,
      onclick: () => callbacks.onPickField(f.id),
      onpointerenter: () => { labelHover = i; },
      onpointerleave: () => { labelHover = null; },
      onfocus: () => { labelHover = i; },
      onblur: () => { labelHover = null; } },
      el("i"), el("span", {}, f.name));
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
    onclick: () => { if (!isCentre) callbacks.onOpen(node.id); },   // a leaf opens its study page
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
    if (dive) return;                                        // mid-flight: ignore clicks
    toMouse(e);
    if (!sky) {
      const i = pickRegion();
      if (i !== null) lastPick = { point: lastHit.clone(), at: performance.now() };   // fly into this exact spot
      if (i !== null && state.fields[i]) callbacks.onPickField(state.fields[i].id);
    } else {
      const st = pickStar();
      if (st && !st.isCentre) {
        // any star (topic or leaf) is a dive: fly into it, then show its constellation / study page
        lastPick = { point: st.mesh.getWorldPosition(new THREE.Vector3()), at: performance.now() };
        callbacks.onOpen(st.node.id);
      }
    }
  });
}

const lastHit = new THREE.Vector3();
function pickRegion() {
  raycaster.setFromCamera(mouse, camera);
  const hit = raycaster.intersectObject(proxy, true)[0];
  if (!hit) return null;
  lastHit.copy(hit.point);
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
  // hologram.js animation: shader time (slowed, not stopped, for reduced motion), gentle hover, drifting dust
  uTime.value += dt * (still ? 0.15 : 1);
  const ht = uTime.value;
  holo.position.y = Math.sin(ht * 0.8) * 0.03;
  dust.rotation.y = ht * 0.03; sparks.rotation.y = -ht * 0.02;

  // --- the dive between views (camera flight) ---
  if (dive) animateDive(dt);

  // --- hover (not while flying) ---
  hoverRegion = !sky && !dive && mouseInside ? pickRegion() : null;
  const pickedStar = sky && !dive && mouseInside ? pickStar() : null;
  const starHover = hoverStarId || pickedStar?.node.id || null;
  const regionLit = labelHover ?? hoverRegion;   // this region turns its field colour
  renderer.domElement.classList.toggle("pointing", (regionLit !== null && !sky) || (!!pickedStar && !pickedStar.isCentre));

  // --- brain: home in brain mode; small, faint and pushed back in star mode ---
  if (sky) {
    if (!brainAway) {                                         // push away from where the camera looks
      const dir = camera.position.clone().sub(controls.target).normalize();
      // far behind and a bit above the constellation, faint: context without clutter
      brainAway = { pos: dir.multiplyScalar(-6).add(new THREE.Vector3(0, 2.6, 0)), scale: 0.6, fade: 0.05 };
    }
  } else if (!(dive && dive.phase === 1)) brainAway = null;     // mid-flight: stays where it is until the swap
  const target = brainAway || brainHome;
  if (snapBrain) {                                            // the swap: jump while invisible
    brain.position.copy(target.pos); brain.scale.setScalar(target.scale); snapBrain = false;
  }
  brain.position.lerp(target.pos, k);
  brain.scale.setScalar(THREE.MathUtils.lerp(brain.scale.x, target.scale, k));
  const u = brainMat.uniforms;
  // flying INTO the brain: it fades away around the camera
  const fadeTo = dive && dive.phase === 1 && dive.deeper && !brainAway ? 0 : target.fade;
  u.uFade.value = THREE.MathUtils.lerp(u.uFade.value, fadeTo, k);
  sparkles.material.uniforms.uFade.value = u.uFade.value;     // the surface sparkles fade with the brain
  const openField = sky ? state.fields.indexOf(currentField()) : -1;
  for (let i = 0; i < MAX_REGIONS; i++) {
    const want = i === regionLit || i === openField ? 1 : 0;
    u.uAmounts.value[i] = THREE.MathUtils.lerp(u.uAmounts.value[i], want, k);
  }

  // --- field labels: shown in brain mode, on the side facing the camera ---
  // As the brain turns, each label GLIDES over the top to the other half (labelSide goes smoothly
  // from -1 to 1) instead of jumping, and fades a little when it's on the far side.
  labelSide = THREE.MathUtils.smoothstep(camera.position.x / homeDist, -0.45, 0.45) * 2 - 1;
  const hideLabels = !!sky || !!dive;
  for (const fl of fieldLabels) {
    const p = anchorPoint(fl.index, labelSide);
    const facing = tmp.copy(p).normalize().dot(camera.position.clone().sub(p).normalize());
    placeLabel(fl.el, brain.localToWorld(p.clone()));
    const vis = hideLabels ? 0 : 0.35 + 0.65 * THREE.MathUtils.smoothstep(facing, -0.35, 0.1);
    fl.el.style.opacity = vis.toFixed(3);
    fl.el.style.pointerEvents = hideLabels ? "none" : "auto";
    fl.el.tabIndex = hideLabels ? -1 : 0;
    fl.el.classList.toggle("lit", fl.index === regionLit);
  }

  // --- constellations ---
  if (sky) animateSky(sky, dt, still, starHover, t);
  for (let i = leaving.length - 1; i >= 0; i--) {
    const s = leaving[i];
    animateSky(s, dt, still, null, t);
    if (s.t <= 0) { disposeSky(s); leaving.splice(i, 1); }
  }

  controls.autoRotate = !sky && !dive && regionLit === null && !still;
  if (!dive) controls.update();                               // the dive moves the camera itself
  composer.render();          // scene -> bloom -> sRGB (same chain as hologram.js)
}

const easeOut = (x) => 1 - Math.pow(1 - x, 3);
function animateSky(s, dt, still, hoverId, t) {
  s.t = still ? (s.leaving ? 0 : 1) : Math.min(Math.max(s.t + (s.leaving ? -dt * 3 : dt * 1.6), 0), 1);
  for (const st of s.stars) {
    const local = still ? s.t : Math.min(Math.max((s.t - st.delay) / 0.6, 0), 1);   // staggered entrance
    const appear = easeOut(local);
    const lit = st.node.id === hoverId ? 1 : 0;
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
