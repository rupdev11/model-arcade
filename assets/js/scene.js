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
  gl_PointSize = min(uSize * (0.7 + aScale * 0.9) * (12.0 / dist) * uPixelRatio, 8.0 * uPixelRatio);

  vec3 cool = vec3(0.811765, 0.847059, 0.811765);
  vec3 warm = vec3(0.909804, 0.643137, 0.309804);
  float warmMix = step(0.82, aScale); // 18 percent of points get the amber tint
  vColor = mix(cool, warm, warmMix) * (0.78 + aSeed * 0.22);
  vAlpha = 0.55 * (0.55 + 0.45 * aSeed);
}
`;

const FRAG = `
varying vec3 vColor;
varying float vAlpha;

void main() {
  float d = length(gl_PointCoord - vec2(0.5));
  if (d > 0.5) discard;
  float f = 1.0 - smoothstep(0.06, 0.5, d);
  float a = f * f * vAlpha;
  if (a < 0.004) discard;
  gl_FragColor = vec4(vColor, a);
}
`;

const TAU = Math.PI * 2;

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

function buildGeometry(count) {
  const rand = makeRng(0x51ed270b);
  const A = new Float32Array(count * 3);
  const B = new Float32Array(count * 3);
  const C = new Float32Array(count * 3);
  const scale = new Float32Array(count);
  const seed = new Float32Array(count);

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
    const ar = 2.05 + (rand() * 2 - 1) * 0.14;
    A[k] = Math.cos(th) * ring * ar;
    A[k + 1] = y * ar;
    A[k + 2] = Math.sin(th) * ring * ar;

    const u = (i / count) * TAU;
    // tangent and curvature normal give the frame for the tube offset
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

    const cr = 2.5 * Math.sqrt((i + 0.5) / count);
    const ca = i * 2.399963;
    const cx = Math.cos(ca) * cr;
    const cz = Math.sin(ca) * cr;
    C[k] = cx;
    C[k + 1] = Math.sin(cx * 1.6) * 0.16 + Math.cos(cz * 1.4) * 0.16 + (rand() - 0.5) * 0.1;
    C[k + 2] = cz;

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
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 60);
  camera.position.set(0, 0.4, 7.6);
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
    uSize: { value: 1.55 },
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
  points.frustumCulled = false; // morph shapes leave shape A's bounds

  const group = new THREE.Group();
  let spin = 0.55;
  group.rotation.set(0.4, spin, 0);
  group.add(points);
  scene.add(group);

  function resize() {
    const w = Math.max(1, parent.clientWidth);
    const h = Math.max(1, parent.clientHeight);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    group.scale.setScalar(Math.min(1, 0.62 + camera.aspect * 0.4));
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
    const dt = Math.min(clock.getDelta(), 0.05);
    const kp = 1 - Math.exp(-dt * 2.45);
    const ks = 1 - Math.exp(-dt * 3.71);

    t += (tTarget - t) * ks;
    uniforms.uMixA.value = Math.min(t, 1);
    uniforms.uMixB.value = Math.max(0, t - 1);

    parTarget.set(-mx * 0.25, my * 0.25);
    par.lerp(parTarget, kp);

    spin += 0.03 * dt;
    group.rotation.y = spin;

    tilt += (0.4 + my * 0.06 + uniforms.uMixB.value * 0.55 - tilt) * kp;
    group.rotation.x = tilt;

    uniforms.uTime.value += dt;
    renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  }

  function start() {
    if (running) return;
    running = true;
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
