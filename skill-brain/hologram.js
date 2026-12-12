// Brain hologram — embeddable Three.js module.
// Usage: import { createBrainHologram } from './hologram.js';
//        createBrainHologram(document.querySelector('#brain'), { modelUrl: 'brain-draco.glb' });
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { MeshSurfaceSampler } from 'three/addons/math/MeshSurfaceSampler.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const DEFAULTS = {
  modelUrl: 'brain-draco.glb',
  dracoPath: 'https://www.gstatic.com/draco/versioned/decoders/1.5.7/',
  background: '#020814',      // set to null for a transparent canvas (bloom is then disabled)
  baseColor: '#1e7bff',       // body tint
  rimColor: '#b46bff',        // violet edge glow
  lineColor: '#bff4ff',       // glowing sulci lines
  bloomStrength: 0.55,
  bloomRadius: 0.4,
  bloomThreshold: 0.4,
  autoRotateSpeed: 0.6,
  interactive: true,          // drag to rotate
  surfaceParticles: 5000,
  dustParticles: 500,
};

const hologramVertex = /* glsl */`
  attribute vec4 color;
  varying vec3 vNormal;
  varying vec3 vViewDir;
  varying vec3 vPos;
  varying float vMask;
  void main() {
    vMask = color.r;
    vPos = position;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vViewDir = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;

const hologramFragment = /* glsl */`
  uniform float uTime;
  uniform vec3 uBase;
  uniform vec3 uRim;
  uniform vec3 uLine;
  varying vec3 vNormal;
  varying vec3 vViewDir;
  varying vec3 vPos;
  varying float vMask;
  void main() {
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

    vec3 body = mix(uBase * 0.35, uRim, fres);
    vec3 col = body * (0.25 + fres * 1.6)
             + uLine * line * (0.55 + pulse * 1.6)
             + uLine * scan * 0.12;

    float back = gl_FrontFacing ? 1.0 : 0.22;   // dim the far side so it reads as a shell
    float alpha = (0.05 + fres * 0.75 + line * 0.8) * back;
    gl_FragColor = vec4(col * alpha, alpha);
  }
`;

const pointsVertex = /* glsl */`
  attribute float aSeed;
  attribute float aSize;
  uniform float uTime;
  uniform float uPixelRatio;
  varying float vAlpha;
  void main() {
    vec3 p = position;
    p += normalize(position) * sin(uTime * 0.8 + aSeed * 40.0) * 0.006;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = aSize * uPixelRatio * (2.4 / -mv.z);
    vAlpha = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(uTime * 2.0 + aSeed * 90.0), 3.0);
  }
`;

const pointsFragment = /* glsl */`
  uniform vec3 uColor;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.0, d) * vAlpha;
    gl_FragColor = vec4(uColor * a, a);
  }
`;

export function createBrainHologram(container, options = {}) {
  const cfg = { ...DEFAULTS, ...options };
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const transparent = cfg.background == null;

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: transparent, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.setAttribute('aria-label', 'Rotating holographic 3D brain');
  renderer.domElement.setAttribute('role', 'img');
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  if (!transparent) scene.background = new THREE.Color(cfg.background);

  const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 50);
  camera.position.set(2.6, 0.55, 2.4);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.enableZoom = false;
  controls.enableRotate = cfg.interactive;
  controls.minPolarAngle = Math.PI * 0.25;
  controls.maxPolarAngle = Math.PI * 0.7;
  controls.autoRotate = !reduceMotion.matches;
  controls.autoRotateSpeed = cfg.autoRotateSpeed;

  const uniforms = {
    uTime: { value: 0 },
    uBase: { value: new THREE.Color(cfg.baseColor) },
    uRim: { value: new THREE.Color(cfg.rimColor) },
    uLine: { value: new THREE.Color(cfg.lineColor) },
  };
  const holoMat = new THREE.ShaderMaterial({
    uniforms, vertexShader: hologramVertex, fragmentShader: hologramFragment,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
  });

  const pointUniforms = (color) => ({
    uTime: uniforms.uTime,
    uPixelRatio: { value: renderer.getPixelRatio() },
    uColor: { value: new THREE.Color(color) },
  });
  const pointsMat = (color) => new THREE.ShaderMaterial({
    uniforms: pointUniforms(color), vertexShader: pointsVertex, fragmentShader: pointsFragment,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });

  const root = new THREE.Group();
  scene.add(root);

  // floating dust + warm sparks around the brain (like the reference bokeh)
  function makeDust(count, color, rMin, rMax, size) {
    const pos = new Float32Array(count * 3), seed = new Float32Array(count), sz = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const v = new THREE.Vector3().randomDirection().multiplyScalar(rMin + Math.random() * (rMax - rMin));
      pos.set([v.x, v.y * 0.7, v.z], i * 3);
      seed[i] = Math.random(); sz[i] = size * (0.4 + Math.random());
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    g.setAttribute('aSize', new THREE.BufferAttribute(sz, 1));
    return new THREE.Points(g, pointsMat(color));
  }
  const dust = makeDust(cfg.dustParticles, '#5fe8ff', 0.9, 2.2, 6);
  const sparks = makeDust(14, '#ff8a3d', 1.0, 1.9, 22);
  scene.add(dust, sparks);

  const draco = new DRACOLoader().setDecoderPath(cfg.dracoPath);
  const loader = new GLTFLoader().setDRACOLoader(draco);
  const ready = new Promise((resolve, reject) => {
    loader.load(cfg.modelUrl, (gltf) => {
      const model = gltf.scene;
      const meshes = [];
      model.traverse((o) => { if (o.isMesh) { o.material = holoMat; meshes.push(o); } });

      // centre and normalise to ~1.6 units long
      const box = new THREE.Box3().setFromObject(model);
      const size = box.getSize(new THREE.Vector3()), centre = box.getCenter(new THREE.Vector3());
      const s = 1.6 / Math.max(size.x, size.y, size.z);
      model.position.sub(centre).multiplyScalar(s);
      model.scale.setScalar(s);
      root.add(model);
      model.updateMatrixWorld(true);

      // sparkling points sampled on the cortex surface
      const total = cfg.surfaceParticles;
      const pos = new Float32Array(total * 3), seed = new Float32Array(total), sz = new Float32Array(total);
      const p = new THREE.Vector3(), nrm = new THREE.Vector3();
      const areas = meshes.map((m) => m.geometry.attributes.position.count);
      const sum = areas.reduce((a, b) => a + b, 0);
      let k = 0;
      meshes.forEach((m, mi) => {
        const sampler = new MeshSurfaceSampler(m).build();
        const n = mi === meshes.length - 1 ? total - k : Math.round(total * areas[mi] / sum);
        for (let i = 0; i < n && k < total; i++, k++) {
          sampler.sample(p, nrm);
          p.addScaledVector(nrm, 0.004).applyMatrix4(m.matrixWorld);
          pos.set([p.x, p.y, p.z], k * 3);
          seed[k] = Math.random(); sz[k] = 1.5 + Math.random() * 3.5;
        }
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
      g.setAttribute('aSize', new THREE.BufferAttribute(sz, 1));
      root.add(new THREE.Points(g, pointsMat('#9ff0ff')));
      resolve(model);
    }, undefined, reject);
  });

  // post-processing
  let composer = null;
  if (!transparent) {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    composer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), cfg.bloomStrength, cfg.bloomRadius, cfg.bloomThreshold));
    composer.addPass(new OutputPass());
  }

  function resize() {
    const w = Math.max(1, container.clientWidth), h = Math.max(1, container.clientHeight);
    renderer.setSize(w, h, false);
    composer?.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(container);
  resize();

  // pause when off-screen
  let visible = true;
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
  io.observe(container);

  reduceMotion.addEventListener('change', (e) => { controls.autoRotate = !e.matches; });

  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    if (!visible) return;
    const dt = clock.getDelta();
    const speed = reduceMotion.matches ? 0.15 : 1;
    uniforms.uTime.value += dt * speed;
    const t = uniforms.uTime.value;
    root.position.y = Math.sin(t * 0.8) * 0.025;   // gentle hover
    dust.rotation.y = t * 0.03; sparks.rotation.y = -t * 0.02;
    controls.update();
    composer ? composer.render() : renderer.render(scene, camera);
  });

  return {
    ready,
    renderer, scene, camera, controls, uniforms, get composer() { return composer; },
    dispose() {
      renderer.setAnimationLoop(null);
      ro.disconnect(); io.disconnect(); controls.dispose();
      scene.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); });
      composer?.dispose(); renderer.dispose(); draco.dispose();
      renderer.domElement.remove();
    },
  };
}
