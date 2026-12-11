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
let callbacks = { onPickField() {}, onOpen() {}, onSelect() {}, onReveal() {} };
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

// ---- the particle brain: thousands of tiny OUTLINED TRIANGLES floating on black ----
// One material draws all three kinds of triangles, as THREE.Points (one point = one triangle):
//   "brain": the shape of the brain. Colour = the field region it sits in (worked out in the
//            shader, so adding a field recolours it live). Brighter along the grooves (aGlow).
//   "skill": one triangle per sub-skill, colour/brightness/fill come from the data (aColor, aGlow, aFill).
//   "dust":  faint triangles drifting through space (aColor).
// Each point gets a random spin, size and drift from aSeed (x = angle, y = phase, z = size).
const TRI_GLSL = `
  // signed distance to an equilateral triangle (negative inside), by Inigo Quilez
  float sdTri(vec2 p, float r) {
    const float k = 1.7320508;
    p.x = abs(p.x) - r; p.y = p.y + r / k;
    if (p.x + k * p.y > 0.0) p = vec2(p.x - k * p.y, -k * p.x - p.y) / 2.0;
    p.x -= clamp(p.x, -2.0 * r, 0.0);
    return -length(p) * sign(p.y);
  }`;

function makeParticleMaterial(kind, shared) {
  const region = kind === "brain";
  return new THREE.ShaderMaterial({
    // dust keeps its own uFade: it stays when the brain fades back in star mode
    uniforms: { ...shared, ...(kind === "dust" ? { uFade: { value: 1 } } : {}), uSize: { value: kind === "skill" ? 0.075 : kind === "dust" ? 0.03 : 0.028 }, uHover: { value: -1 } },
    defines: region ? { REGION: 1 } : {},
    vertexShader: `
      uniform float uTime, uFade, uPx, uSize, uHover;
      uniform vec3 uColors[${MAX_REGIONS}]; uniform float uAmounts[${MAX_REGIONS}];
      uniform vec3 uAnchors[${ANCHORS.length}]; uniform int uCount;
      attribute vec3 aSeed; attribute vec3 aColor; attribute float aGlow; attribute float aFill; attribute float aIdx;
      varying vec3 vCol; varying float vBright; varying float vRot; varying float vPxSize; varying float vFill;
      ${REGION_GLSL}
      void main() {
        float ph = aSeed.y * 6.2832;
        vec3 p = position + ${kind === "dust" ? "0.08" : "0.012"} * vec3(sin(uTime * 0.5 + ph), sin(uTime * 0.43 + ph * 1.7), cos(uTime * 0.47 + ph * 2.3));
        vec4 view = modelViewMatrix * vec4(p, 1.0);
        float twinkle = 0.75 + 0.25 * sin(uTime * 1.6 + ph * 3.0);
        float hover = abs(aIdx - uHover) < 0.5 ? 1.0 : 0.0;
        #ifdef REGION
          int r = aIdx > 10.5 ? ${MAX_REGIONS - 1} : regionAt(position);   // aIdx = 11: brainstem
          float amt = uAmounts[r];
          vCol = uColors[r];
          vBright = aGlow * twinkle * (1.0 + amt * 1.6);
        #else
          vCol = aColor;
          vBright = aGlow * mix(twinkle, 1.0, 0.5) * (1.0 + hover * 1.5);
        #endif
        vBright *= uFade;
        vRot = aSeed.x * 6.2832 + uTime * 0.25 * (aSeed.y - 0.5);
        vFill = aFill;
        vPxSize = clamp(uSize * aSeed.z * (1.0 + hover * 0.8) * uPx / -view.z, 3.0, ${kind === "skill" ? "64.0" : "16.0"});
        gl_PointSize = vPxSize;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `
      varying vec3 vCol; varying float vBright; varying float vRot; varying float vPxSize; varying float vFill;
      ${TRI_GLSL}
      void main() {
        vec2 p = gl_PointCoord * 2.0 - 1.0; p.y = -p.y;
        float c0 = cos(vRot), s0 = sin(vRot);
        p = mat2(c0, s0, -s0, c0) * p;
        float d = sdTri(p, 0.62);
        float px = 2.0 / vPxSize;                                  // one screen pixel, in point space
        float line = 1.0 - smoothstep(0.7 * px, 1.9 * px, abs(d));  // a ~1.5px outline
        float inside = (1.0 - smoothstep(-px, px, d)) * vFill * 0.45;
        float a = max(line, inside);
        if (a < 0.01) discard;
        vec3 c = vCol * vBright * a;
        gl_FragColor = vec4(max(c, 0.0), 1.0);                     // additive: light adds up
      }`,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
}

// seeded random numbers: the same brain (and the same skill spots) on every visit
function rng(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }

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
  canvas.setAttribute("aria-label", "3D brain made of glowing triangles. Each coloured region is a field of knowledge and each bright triangle is a sub-skill; use the list in the panel to open one.");
  stage.prepend(canvas);

  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);
  camera.position.set(-4.2, 0.9, 1.3);         // same side as CAM_Main in the .blend: front of the brain on the right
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

  // Like Blender: draw everything into an HDR buffer in LINEAR light (transparent layers add up
  // correctly), then apply the AgX view transform ONCE to the finished image (OutputPass).
  // Tone-mapping every layer separately lifted each faint layer and washed the brain out.
  renderer.toneMapping = THREE.AgXToneMapping;
  composer = new EffectComposer(renderer);                 // half-float (HDR) buffers
  composer.addPass(new RenderPass(scene, camera));
  // bloom (like Blender's Glare node): only the brightest light (the white groove lines,
  // the glowing edges, the stars) bleeds out into a soft halo
  bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.55, 0.4, 2.4);  // strength, radius, threshold (the brain's light is HDR: lines/edges reach ~4)
  composer.addPass(bloom);
  composer.addPass(new OutputPass());                      // AgX + sRGB, once


  // uniforms shared by every particle material (one object: changing it changes them all)
  shared = {
    uTime: { value: 0 }, uFade: { value: 1 }, uPx: { value: 800 },
    uColors: { value: Array.from({ length: MAX_REGIONS }, () => STEM_COLOR.clone()) },
    uAmounts: { value: new Array(MAX_REGIONS).fill(0) },
    uAnchors: { value: ANCHORS.map((a) => a.clone()) },
    uCount: { value: 1 },
  };
  dust = makeDust(420);
  scene.add(dust);

  // the brain's SHAPE comes from Caio's Blender model (brain.glb); it is turned into particles.
  // If the file can't load, the brain generated in code (brain-model.js) is used the same way.
  brain = new THREE.Group();
  scene.add(brain);
  const ready = loadBlenderBrain()
    .catch(() => {
      const built = buildBrain();
      return [...built.folded, built.stem];
    })
    .then((geos) => {
      const shape = makeBrainParticles(geos, matchMedia("(max-width: 760px), (pointer: coarse)").matches ? 4500 : 7000);
      brainMat = shape.material;
      brain.add(shape);
      skillMat = makeParticleMaterial("skill", shared);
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
const STEM_COLOR = new THREE.Color(0x9a8cff);   // the brainstem belongs to no field: soft violet
let shared, dust, skillMat, skillPoints = null, skills = [], hoverSkill = -1, skillTip = null;

// ===== PART 2a: particles =====
// Sample points over the brain's surface (bigger triangles of the mesh get more points), push
// some a little inward for depth, and remember each point's spot for placing the sub-skills.
let pool = [];          // surface spots: { p, n } in brain space (used to place the sub-skills)
function makeBrainParticles(geos, total) {
  const rand = rng(11);
  const samplers = geos.map((g) => {
    const s = new MeshSurfaceSampler(new THREE.Mesh(g)).setRandomGenerator(rand).build();
    return { g, s, area: s.distribution.at(-1) };
  });
  const allArea = samplers.reduce((a, x) => a + x.area, 0);
  const pos = [], seed = [], glow = [], idx = [];
  const p = new THREE.Vector3(), n = new THREE.Vector3(), c = new THREE.Color();
  for (const { g, s, area } of samplers) {
    const count = Math.round(total * area / allArea);
    const stem = g.getAttribute("aRegion")?.getX(0) > 10.5;
    const hasSulci = !!g.getAttribute("color");
    for (let i = 0; i < count; i++) {
      s.sample(p, n, c);
      // grooves (Sulci) glow brighter, so the folds still read in the cloud of triangles
      const groove = hasSulci ? THREE.MathUtils.smoothstep(c.r, 0.55, 0.95) : 0.4;
      if (!stem) pool.push({ p: p.clone(), n: n.clone() });
      const depth = rand() < 0.75 ? 0 : rand() * 0.09;              // most on the surface, some inside
      pos.push(p.x - n.x * depth, p.y - n.y * depth, p.z - n.z * depth);
      seed.push(rand(), rand(), 0.6 + rand() * 0.9);
      glow.push((0.16 + groove * 0.5) * (0.7 + rand() * 0.6));
      idx.push(stem ? 11 : 0);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("aSeed", new THREE.Float32BufferAttribute(seed, 3));
  geo.setAttribute("aGlow", new THREE.Float32BufferAttribute(glow, 1));
  geo.setAttribute("aIdx", new THREE.Float32BufferAttribute(idx, 1));
  geo.setAttribute("aColor", new THREE.Float32BufferAttribute(new Float32Array(pos.length), 3));
  geo.setAttribute("aFill", new THREE.Float32BufferAttribute(new Float32Array(idx.length), 1));
  return new THREE.Points(geo, makeParticleMaterial("brain", shared));
}

// faint triangles drifting through the space around the brain (coloured in sync())
function makeDust(count) {
  const rand = rng(5), v = new THREE.Vector3();
  const pos = [], seed = [], glow = [], idx = [];
  for (let i = 0; i < count; i++) {
    v.randomDirection().multiplyScalar(2.2 + Math.pow(rand(), 0.7) * 9);
    pos.push(v.x, v.y, v.z);
    seed.push(rand(), rand(), 0.5 + rand() * 1.2);
    glow.push(0.12 + rand() * 0.3);
    idx.push(-2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("aSeed", new THREE.Float32BufferAttribute(seed, 3));
  geo.setAttribute("aGlow", new THREE.Float32BufferAttribute(glow, 1));
  geo.setAttribute("aIdx", new THREE.Float32BufferAttribute(idx, 1));
  geo.setAttribute("aColor", new THREE.Float32BufferAttribute(new Float32Array(count * 3), 3));
  geo.setAttribute("aFill", new THREE.Float32BufferAttribute(new Float32Array(count), 1));
  return new THREE.Points(geo, makeParticleMaterial("dust", shared));
}

// ---- one triangle per sub-skill ----
// Every leaf topic gets a spot inside its field's region. Inside the region, each top-level
// topic (Software, AI, Data…) gets its own patch, in a slightly different shade of the field
// colour, so the topics stay visibly separated. Brightness = level: dim outline (not started),
// brighter (learning), filled and glowing (mastered).
const LEVEL_GLOW = [1.1, 2.2, 4.0];
function buildSkills() {
  if (skillPoints) { brain.remove(skillPoints); skillPoints.geometry.dispose(); }
  skills = [];
  const n = state.fields.length;
  // which surface spots belong to which field (regions change when fields are added/removed)
  const byField = state.fields.map(() => []);
  for (const s of pool) {
    if (Math.abs(s.p.x) < 0.12 && Math.abs(s.n.x) > 0.75) continue;    // skip the hidden inner wall
    byField[regionOf(s.p.x, s.p.y, s.p.z, n)].push(s);
  }
  const pos = [], col = [], seed = [], glow = [], fill = [], idx = [];
  const rand = rng(23), c = new THREE.Color();
  state.fields.forEach((field, fi) => {
    const spots = byField[fi];
    const topics = field.children || [];
    const leaves = topics.map((t) => leavesOf(t));
    const total = leaves.reduce((a, l) => a + l.length, 0);
    if (!spots.length || !total) return;
    // order the spots around the region's centre (side view), so neighbours in the list are
    // neighbours on the brain; then cut the list into one slice per topic = one patch per topic
    const mid = spots.reduce((m, s) => m.add(s.p), new THREE.Vector3()).divideScalar(spots.length);
    spots.sort((a, b) => Math.atan2(a.p.y - mid.y, a.p.z - mid.z) - Math.atan2(b.p.y - mid.y, b.p.z - mid.z));
    let start = 0;
    topics.forEach((topic, ti) => {
      const list = leaves[ti];
      if (!list.length) return;
      const len = Math.max(1, Math.round(spots.length * list.length / total));
      const slice = spots.slice(start, start + len);
      start += len;
      const shade = c.set(field.color).offsetHSL((ti % 2 ? 1 : -1) * 0.025 * Math.ceil(ti / 2), 0, ((ti % 3) - 1) * 0.07);
      list.forEach((leaf, j) => {
        const s = slice[Math.min(slice.length - 1, Math.floor((j + rand()) * slice.length / list.length))] || spots[0];
        const lvl = leaf.level || 0;
        pos.push(s.p.x + s.n.x * 0.02, s.p.y + s.n.y * 0.02, s.p.z + s.n.z * 0.02);   // just above the surface
        col.push(shade.r, shade.g, shade.b);
        seed.push(rand(), rand(), 0.9 + rand() * 0.3);
        glow.push(LEVEL_GLOW[lvl]);
        fill.push(lvl === 2 ? 1 : 0);
        idx.push(skills.length);
        skills.push({ node: leaf, field, pos: new THREE.Vector3(pos.at(-3), pos.at(-2), pos.at(-1)) });
      });
    });
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("aColor", new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute("aSeed", new THREE.Float32BufferAttribute(seed, 3));
  geo.setAttribute("aGlow", new THREE.Float32BufferAttribute(glow, 1));
  geo.setAttribute("aFill", new THREE.Float32BufferAttribute(fill, 1));
  geo.setAttribute("aIdx", new THREE.Float32BufferAttribute(idx, 1));
  skillPoints = new THREE.Points(geo, skillMat);
  skillPoints.renderOrder = 3;
  brain.add(skillPoints);
}
const leavesOf = (node) => isLeaf(node) ? [node] : node.children.flatMap(leavesOf);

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
    // the Sulci colour stays as the vertex colour (high = inside a groove); the brainstem is marked aRegion = 11
    const count = g.attributes.position.count;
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
  camera.position.sub(controls.target).setLength(dist).add(controls.target);
  // world size -> pixels for the triangles: drawing-buffer height ÷ (2·tan(fov/2))
  shared.uPx.value = h * renderer.getPixelRatio() / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
}

// ===== PART 3: keeping the scene in step with the data =====
let shownKey = null;      // which view is on screen ("" = brain, otherwise the open node's id)
let sky = null;           // the current constellation
const leaving = [];       // constellations animating away
let fieldLabels = [];
let skillsKey = null;

export function sync() {
  // fields added/removed: the shader splits the brain into that many regions
  regionCount = state.fields.length;
  brainMat.uniforms.uCount.value = Math.max(regionCount, 1);
  const colors = brainMat.uniforms.uColors.value;
  state.fields.forEach((f, i) => colors[i].set(f.color));

  // sub-skill triangles + dust colours: rebuilt only when the data changed (not on navigation)
  const dataKey = JSON.stringify(state.fields);
  if (dataKey !== skillsKey) {
    skillsKey = dataKey;
    buildSkills();
    const dc = dust.geometry.getAttribute("aColor"), tint = new THREE.Color();
    for (let i = 0; i < dc.count; i++) {
      tint.set(state.fields[i % Math.max(1, state.fields.length)]?.color || "#8052ff");
      dc.setXYZ(i, tint.r, tint.g, tint.b);
    }
    dc.needsUpdate = true;
  }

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
      const sk = pickSkill();
      if (sk >= 0) { callbacks.onReveal(skills[sk].node.id); return; }   // a sub-skill triangle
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
// the sub-skill triangle nearest the mouse on screen (within 14px), or -1
function pickSkill() {
  if (sky || !skills.length) return -1;
  const W = stage.clientWidth, H = stage.clientHeight;
  const mx = (mouse.x + 1) / 2 * W, my = (1 - mouse.y) / 2 * H;
  let best = -1, bestD = 14 * 14;
  brain.updateMatrixWorld();
  skills.forEach((s, i) => {
    tmp.copy(s.pos).applyMatrix4(brain.matrixWorld).project(camera);
    if (tmp.z > 1) return;
    const dx = (tmp.x + 1) / 2 * W - mx, dy = (1 - tmp.y) / 2 * H - my, d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  });
  return best;
}

// a small name tag that follows the hovered sub-skill triangle
function showSkillTip(i) {
  if (!skillTip) {
    skillTip = el("div", { className: "label skill-tip" });
    skillTip.setAttribute("aria-hidden", "true");   // the panel lists the same topics for screen readers
    labelsLayer.append(skillTip);
  }
  if (i < 0) { skillTip.style.opacity = 0; return; }
  const s = skills[i], lvl = s.node.level || 0;
  if (skillTip.dataset.id !== s.node.id) {
    skillTip.dataset.id = s.node.id;
    skillTip.replaceChildren(el("i", { className: "lvl lvl-" + lvl }), el("span", {}, s.node.name),
      el("small", {}, `${LEVELS[lvl].label} · ${s.field.name}`));
    skillTip.style.setProperty("--c", s.field.color);
  }
  placeLabel(skillTip, brain.localToWorld(s.pos.clone()), 0.06);
  skillTip.style.opacity = 1;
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
  hoverSkill = !sky && mouseInside ? pickSkill() : -1;
  hoverRegion = !sky && mouseInside && hoverSkill < 0 ? pickRegion() : null;
  const pickedStar = sky && mouseInside ? pickStar() : null;
  const starHover = hoverStarId || pickedStar?.node.id || null;
  const regionLit = labelHover ?? hoverRegion;
  renderer.domElement.classList.toggle("pointing", hoverSkill >= 0 || (regionLit !== null && !sky) || (!!pickedStar && !pickedStar.isCentre));
  skillMat.uniforms.uHover.value = hoverSkill;
  showSkillTip(hoverSkill);
  if (!still) shared.uTime.value += dt;                       // drift + twinkle (frozen for reduced motion)

  // --- brain: home in brain mode; small, faint and pushed back in star mode ---
  if (sky) {
    if (!brainAway) {                                         // push away from where the camera looks
      const dir = camera.position.clone().sub(controls.target).normalize();
      // far behind and a bit above the constellation, faint: context without clutter
      // (very low fade: thousands of overlapping triangles add up, and AgX lifts very dark light)
      brainAway = { pos: dir.multiplyScalar(-6).add(new THREE.Vector3(0, 2.6, 0)), scale: 0.6, fade: 0.012 };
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

  controls.autoRotate = !sky && regionLit === null && hoverSkill < 0 && !still;
  controls.update();
  composer.render();          // the whole scene in linear HDR, then AgX once (see PART 2)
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
