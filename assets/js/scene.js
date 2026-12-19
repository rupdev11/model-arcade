import * as THREE from "../vendor/three.module.min.js";

const VERT = `
uniform float uTime;
uniform float uMixA;
uniform float uMixB;
uniform float uBreath;
uniform float uPixelRatio;
uniform float uSize;
uniform vec2 uParallax;

attribute vec3 aB;
attribute vec3 aC;
attribute float aScale;
attribute float aSeed;

varying vec3 vColor;
varying float vAlpha;

void main() {
  vec3 p = mix(position, aB, uMixA);
  p = mix(p, aC, uMixB);

  vec3 n = mix(mix(normalize(position), normalize(aB), uMixA), normalize(aC), uMixB);
  p += n * sin(uTime * 0.45 + aSeed * 6.283185) * 0.05 * uBreath;
  p.xy += uParallax;

  vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;

  float dist = max(-mvPosition.z, 0.1);
  gl_PointSize = min(uSize * (0.7 + aScale * 0.9) * (12.0 / dist) * uPixelRatio, 4.5 * uPixelRatio);

  vec3 cool = vec3(0.811765, 0.847059, 0.811765);
  vec3 warm = vec3(0.909804, 0.643137, 0.309804);
  vColor = mix(cool, warm, step(0.85, aScale)) * (0.78 + aSeed * 0.22);
  float depthFade = 1.0 - smoothstep(5.6, 9.2, dist) * 0.8;
  vAlpha = 0.34 * (0.45 + 0.55 * aSeed) * depthFade;
}
`;

const FRAG = `
varying vec3 vColor;
varying float vAlpha;

void main() {
  float d = length(gl_PointCoord - vec2(0.5));
  if (d > 0.5) discard;
  float f = 1.0 - smoothstep(0.22, 0.5, d);
  float a = f * vAlpha;
  if (a < 0.004) discard;
  gl_FragColor = vec4(vColor, a);
}
`;

const TAU = Math.PI * 2;
const COOL_HEX = 0xcfd8cf;
const AMBER_HEX = 0xe8a44f;
const CAMERA_Z = 6.2;

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sub(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function cross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function norm(a) {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}

// Inverted density table so the disc keeps crisp concentric bands instead of a uniform scatter.
function makeBandRadius() {
  const bands = [0.2, 0.37, 0.53, 0.68, 0.82, 0.94];
  const width = 0.024;
  const steps = 512;
  const cdf = new Float32Array(steps + 1);
  let acc = 0;
  for (let i = 1; i <= steps; i++) {
    const rho = i / steps;
    let d = 0.14;
    for (let b = 0; b < bands.length; b++) {
      const t = (rho - bands[b]) / width;
      d += Math.exp(-t * t);
    }
    acc += d;
    cdf[i] = acc;
  }
  for (let i = 0; i <= steps; i++) cdf[i] /= acc;

  return (u) => {
    let lo = 1;
    let hi = steps;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cdf[mid] < u) lo = mid + 1;
      else hi = mid;
    }
    const a = cdf[lo - 1];
    const b = cdf[lo];
    return (lo - 1 + (b > a ? (u - a) / (b - a) : 0)) / steps;
  };
}

function buildGeometry(count) {
  const rand = makeRng(0x51ed270b);
  const A = new Float32Array(count * 3);
  const B = new Float32Array(count * 3);
  const C = new Float32Array(count * 3);
  const scale = new Float32Array(count);
  const seed = new Float32Array(count);
  const bandRadius = makeBandRadius();

  const golden = Math.PI * (3 - Math.sqrt(5));
  const kR = 1.55;
  const kr = 0.55;
  const tube = 0.42;
  const p = 2;
  const q = 3;
  const E = 1e-3;

  const knot = (u) => {
    const w = kR + kr * Math.cos(q * u);
    return [w * Math.cos(p * u), w * Math.sin(p * u), kr * Math.sin(q * u)];
  };

  for (let i = 0; i < count; i++) {
    const k = i * 3;

    const y = 1 - ((i + 0.5) / count) * 2;
    const ring = Math.sqrt(Math.max(0, 1 - y * y));
    const th = i * golden;
    const ar = 2.05 + (rand() * 2 - 1) * 0.08;
    A[k] = Math.cos(th) * ring * ar;
    A[k + 1] = y * ar;
    A[k + 2] = Math.sin(th) * ring * ar;

    const u = (i / count) * TAU;
    const c0 = knot(u);
    const cp = knot(u + E);
    const cm = knot(u - E);
    const tan = norm(sub(cp, cm));
    const d2 = [
      cp[0] - 2 * c0[0] + cm[0],
      cp[1] - 2 * c0[1] + cm[1],
      cp[2] - 2 * c0[2] + cm[2],
    ];
    const dT = dot(d2, tan);
    const nrm = norm([d2[0] - tan[0] * dT, d2[1] - tan[1] * dT, d2[2] - tan[2] * dT]);
    const bin = cross(tan, nrm);
    const v = i * 2.399963 + rand() * 0.6;
    const off = tube * (0.86 + 0.14 * rand());
    const cv = Math.cos(v) * off;
    const sv = Math.sin(v) * off;
    B[k] = c0[0] + nrm[0] * cv + bin[0] * sv;
    B[k + 1] = c0[1] + nrm[1] * cv + bin[1] * sv;
    B[k + 2] = c0[2] + nrm[2] * cv + bin[2] * sv;

    const cr = bandRadius((i + 0.5) / count) * 2.5;
    const ca = i * 2.399963229728653;
    C[k] = Math.cos(ca) * cr;
    C[k + 1] = (rand() - 0.5) * 0.02;
    C[k + 2] = Math.sin(ca) * cr;

    scale[i] = rand();
    seed[i] = rand();
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(A, 3));
  geo.setAttribute("aB", new THREE.BufferAttribute(B, 3));
  geo.setAttribute("aC", new THREE.BufferAttribute(C, 3));
  geo.setAttribute("aScale", new THREE.BufferAttribute(scale, 1));
  geo.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
  return geo;
}

function buildRing(radius) {
  const segments = 220;
  const pos = new Float32Array(segments * 3);
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * TAU;
    pos[i * 3] = Math.cos(a) * radius;
    pos[i * 3 + 1] = Math.sin(a) * radius;
    pos[i * 3 + 2] = 0;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  return geo;
}

function buildHorizonGrid() {
  const cells = 24;
  const span = 8;
  const half = span / 2;
  const step = span / cells;
  const cool = new THREE.Color(COOL_HEX);
  const pos = [];
  const col = [];
  const alphaAt = (x, z) => Math.max(0, Math.min(1, (half - Math.hypot(x, z)) / (half * 0.45)));

  for (let axis = 0; axis < 2; axis++) {
    for (let i = 0; i <= cells; i++) {
      const c = -half + i * step;
      for (let j = 0; j < cells; j++) {
        const a = -half + j * step;
        const b = a + step;
        const x0 = axis === 0 ? c : a;
        const z0 = axis === 0 ? a : c;
        const x1 = axis === 0 ? c : b;
        const z1 = axis === 0 ? b : c;
        pos.push(x0, 0, z0, x1, 0, z1);
        col.push(cool.r, cool.g, cool.b, alphaAt(x0, z0), cool.r, cool.g, cool.b, alphaAt(x1, z1));
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 4));
  return geo;
}

export function initField(canvas) {
  const parent = canvas.parentElement;
  if (!parent) return;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  } catch {
    return;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearAlpha(0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 60);
  camera.position.set(0, 0.4, CAMERA_Z);
  camera.lookAt(0, 0, 0);

  const count = window.innerWidth < 820 ? 6500 : 14000;
  const geometry = buildGeometry(count);
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const uniforms = {
    uTime: { value: 0 },
    uMixA: { value: 0 },
    uMixB: { value: 0 },
    uBreath: { value: reduce ? 0 : 1 },
    uPixelRatio: { value: renderer.getPixelRatio() },
    uSize: { value: 1.2 },
    uParallax: { value: new THREE.Vector2() },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.NormalBlending,
  });

  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false; // morph targets leave shape A's bounds
  points.renderOrder = 3;

  const cloud = new THREE.Group();
  let spin = 0.55;
  cloud.rotation.set(0.4, spin, 0);
  cloud.add(points);

  const stage = new THREE.Group();
  stage.add(cloud);

  const ringDefs = [
    { radius: 2.6, opacity: 0.18, color: COOL_HEX, tilt: 1.3, yaw: 0.3, rate: 0.012, counter: 0.55 },
    { radius: 2.85, opacity: 0.18, color: AMBER_HEX, tilt: 0.62, yaw: 2.1, rate: 0.018, counter: 0.85 },
    { radius: 3.1, opacity: 0.14, color: COOL_HEX, tilt: -0.88, yaw: -0.7, rate: 0.026, counter: 1.15 },
  ];

  // A circle cannot show spin about its own normal, so each ring precesses through yaw instead.
  const rings = ringDefs.map((def, i) => {
    const pivot = new THREE.Group();
    pivot.rotation.x = def.tilt;
    pivot.rotation.y = def.yaw;
    const loop = new THREE.LineLoop(
      buildRing(def.radius),
      new THREE.LineBasicMaterial({
        color: def.color,
        transparent: true,
        opacity: def.opacity,
        depthWrite: false,
      })
    );
    loop.renderOrder = 1;
    pivot.add(loop);
    stage.add(pivot);
    return { ...def, pivot };
  });

  const core = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(0.42, 0)),
    new THREE.LineBasicMaterial({
      color: AMBER_HEX,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    })
  );
  core.rotation.set(0.3, 0.6, 0);
  core.renderOrder = 2;

  const grid = new THREE.LineSegments(
    buildHorizonGrid(),
    new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.06,
      depthWrite: false,
    })
  );
  grid.position.set(0, -2.4, -3);
  grid.renderOrder = 0;

  stage.add(core);
  scene.add(stage, grid);

  function resize() {
    const w = Math.max(1, parent.clientWidth);
    const h = Math.max(1, parent.clientHeight);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const aspect = camera.aspect;
    stage.scale.setScalar(Math.min(0.94, 0.44 + aspect * 0.32));
    const shift = aspect > 1.05 ? Math.min(1, (aspect - 1.05) / 0.35) * 0.85 : 0;
    stage.position.x = shift;
    grid.position.x = shift * 0.6;
    uniforms.uPixelRatio.value = renderer.getPixelRatio();
  }

  resize();
  renderer.render(scene, camera);
  canvas.classList.add("is-ready");

  let running = false;
  let raf = 0;
  let t = 0;
  let tTarget = 0;
  let tilt = 0.4;
  let mx = 0;
  let my = 0;
  let elapsed = 0;
  let statsAccum = 0;
  let statsFrames = 0;
  let fps = 0;

  const par = uniforms.uParallax.value;
  const parTarget = new THREE.Vector2();
  const clock = new THREE.Clock();

  const ro = new ResizeObserver(() => {
    resize();
    if (!running) renderer.render(scene, camera);
  });
  ro.observe(parent);

  if (reduce) {
    window.addEventListener("pagehide", (e) => {
      if (!e.persisted) ro.disconnect();
    });
    return;
  }

  function readScroll() {
    tTarget = Math.min(2, Math.max(0, window.scrollY / (window.innerHeight * 1.6)));
  }

  function onMove(e) {
    mx = (e.clientX / window.innerWidth) * 2 - 1;
    my = (e.clientY / window.innerHeight) * 2 - 1;
  }

  function onLeave() {
    mx = 0;
    my = 0;
  }

  function frame() {
    raf = 0;
    if (!running) return;
    const raw = clock.getDelta();
    const dt = Math.min(raw, 0.05);
    const kp = 1 - Math.exp(-dt * 2.45);
    const ks = 1 - Math.exp(-dt * 3.71);

    t += (tTarget - t) * ks;
    uniforms.uMixA.value = Math.min(t, 1);
    uniforms.uMixB.value = Math.max(0, t - 1);

    parTarget.set(-mx * 0.22, my * 0.22);
    par.lerp(parTarget, kp);

    elapsed += dt;
    spin += 0.03 * dt;
    cloud.rotation.y = spin;
    tilt += (0.4 + my * 0.06 + uniforms.uMixB.value * 0.55 - tilt) * kp;
    cloud.rotation.x = tilt;

    for (let i = 0; i < rings.length; i++) {
      const r = rings[i];
      r.pivot.rotation.y = r.yaw + r.rate * elapsed - spin * r.counter;
    }
    core.rotation.set(elapsed * 0.11, elapsed * 0.17, 0.3);

    camera.position.z = CAMERA_Z - 0.25 * t;
    camera.lookAt(0, 0, 0);
    uniforms.uTime.value = elapsed;

    renderer.render(scene, camera);

    // Raw deltas, not the clamped dt, so the reported fps reflects real frame cost.
    statsAccum += raw;
    statsFrames += 1;
    if (statsAccum >= 1) {
      const sample = statsFrames / statsAccum;
      fps = fps ? fps * 0.6 + sample * 0.4 : sample;
      canvas.dispatchEvent(
        new CustomEvent("fieldstats", { detail: { fps: Math.round(fps), points: count } })
      );
      statsAccum = 0;
      statsFrames = 0;
    }

    raf = requestAnimationFrame(frame);
  }

  function start() {
    if (running) return;
    running = true;
    statsAccum = 0;
    statsFrames = 0;
    clock.getDelta();
    raf = requestAnimationFrame(frame);
  }

  function stop() {
    running = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }

  function onHide(e) {
    if (e.persisted) return;
    stop();
    io.disconnect();
    ro.disconnect();
    window.removeEventListener("scroll", readScroll);
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("blur", onLeave);
    document.documentElement.removeEventListener("pointerleave", onLeave);
  }

  readScroll();

  const io = new IntersectionObserver(
    (entries) => {
      if (entries[entries.length - 1].isIntersecting) start();
      else stop();
    },
    { threshold: 0.01 }
  );
  io.observe(canvas);

  window.addEventListener("scroll", readScroll, { passive: true });
  window.addEventListener("pointermove", onMove, { passive: true });
  window.addEventListener("blur", onLeave);
  document.documentElement.addEventListener("pointerleave", onLeave);
  window.addEventListener("pagehide", onHide);

  start();
}
