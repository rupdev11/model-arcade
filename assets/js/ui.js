const SCRAMBLE_CHARS = "/\\<>{}[]_=+*#%&";
const SCRAMBLE_MS = 700;
const REVEAL_MS = 120;
const BUSY_MS = 900;
const BUSY_MS_LITE = 150;
const ODO_MAX = 9999;
const MAGNET_RADIUS = 130;
const MAGNET_PULL = 6;
const LABEL_PULL = 9;

const WORDS = {
  subject: [
    "a patient octopus", "a quiet cartographer", "a stubborn moth", "a tired lighthouse keeper",
    "a small brass compass", "an overbooked librarian", "a wandering kettle", "a careful heron",
    "a retired weather balloon", "a nervous typewriter",
  ],
  action: [
    "sorting paper moons", "counting borrowed rain", "rewriting the tide table", "folding tomorrow into squares",
    "teaching a radio to hum", "keeping the last lamp warm", "measuring the weight of noon", "drawing maps of the ceiling",
    "waiting for the kettle to agree", "stacking unread afternoons",
  ],
  detail: [
    "by the light they give off", "with the patience of a slow clock", "until the room sounds finished",
    "one small correction at a time", "for no one in particular", "in a hand that never shakes",
    "before the tea goes cold", "as if the answer were nearby", "without leaving a mark",
    "and nothing else in the house notices",
  ],
};

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const finePointer = () => window.matchMedia("(pointer: fine)").matches;
const pick = (list, rng) => list[Math.floor(rng() * list.length)];
const setText = (node, value) => { if (node) node.textContent = value; };

function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function initDecode() {
  if (reducedMotion()) return;
  const title = document.querySelector("h1.decode");
  if (!title) return;
  const lines = [...title.querySelectorAll(".line")];
  if (!lines.length) return;

  const run = () => {
    if (title.dataset.decoded) return;
    title.dataset.decoded = "1";
    title.style.position = "relative";
    const range = document.createRange();
    const overlays = [];

    for (const line of lines) {
      const text = line.textContent.trim();
      if (!text) continue;
      const cs = getComputedStyle(line);
      const overlay = document.createElement("span");
      overlay.setAttribute("aria-hidden", "true");
      overlay.textContent = text;
      Object.assign(overlay.style, {
        position: "absolute", left: `${line.offsetLeft}px`, top: `${line.offsetTop}px`,
        fontFamily: "var(--mono)", fontSize: cs.fontSize, lineHeight: cs.lineHeight,
        letterSpacing: "0px", whiteSpace: "pre", pointerEvents: "none",
      });
      title.append(overlay);
      range.selectNodeContents(line);
      const textWidth = range.getBoundingClientRect().width;
      const monoWidth = overlay.getBoundingClientRect().width;
      // fit the monospace overlay to the serif text width so the scramble never spills off-screen
      if (textWidth > 0 && monoWidth > textWidth) {
        overlay.style.fontSize = `${parseFloat(cs.fontSize) * (textWidth / monoWidth)}px`;
      }
      line.style.opacity = "0";
      overlays.push({ overlay, line, text });
    }
    if (!overlays.length) return;

    const start = performance.now();
    const frame = (now) => {
      const t = Math.min(1, (now - start) / SCRAMBLE_MS);
      for (const item of overlays) {
        const locked = Math.floor(t * item.text.length);
        let out = item.text.slice(0, locked);
        for (let i = locked; i < item.text.length; i++) {
          const ch = item.text[i];
          out += ch === " " ? " " : SCRAMBLE_CHARS[Math.floor(Math.random() * SCRAMBLE_CHARS.length)];
        }
        item.overlay.textContent = out;
      }
      if (t < 1) { requestAnimationFrame(frame); return; }
      for (const item of overlays) {
        item.overlay.remove();
        item.line.style.transition = `opacity ${REVEAL_MS}ms ease-out`;
        item.line.style.opacity = "1";
      }
    };
    requestAnimationFrame(frame);
  };

  const kick = () => (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(run, run);
  if (document.readyState === "complete") kick();
  else window.addEventListener("load", kick, { once: true });
}

function initReveal() {
  const masks = [...document.querySelectorAll(".reveal-mask")];
  if (!masks.length) return;
  if (reducedMotion() || !("IntersectionObserver" in window)) {
    masks.forEach((mask) => mask.classList.add("in"));
    return;
  }
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add("in");
      observer.unobserve(entry.target);
    }
  }, { threshold: 0.4 });
  masks.forEach((mask) => observer.observe(mask));
}

function initMagnetic() {
  if (reducedMotion() || !finePointer()) return;
  const items = [...document.querySelectorAll(".magnetic")].map((el) => ({
    el, label: el.querySelector(".btn-label"), rect: null, x: 0, y: 0, tx: 0, ty: 0,
  }));
  if (!items.length) return;

  let pointer = null;
  let frame = 0;
  let dirty = true;

  const measure = () => {
    for (const item of items) item.rect = item.el.getBoundingClientRect();
    dirty = false;
  };
  const clear = (item) => {
    item.x = item.y = item.tx = item.ty = 0;
    item.el.style.transform = "";
    item.el.style.transition = "";
    if (item.label) item.label.style.transform = "";
  };
  const aim = () => {
    for (const item of items) {
      const r = item.rect;
      const gap = Math.hypot(
        Math.max(r.left - pointer.x, 0, pointer.x - r.right),
        Math.max(r.top - pointer.y, 0, pointer.y - r.bottom),
      );
      const pull = Math.max(0, 1 - gap / MAGNET_RADIUS);
      const dx = pointer.x - (r.left + r.width / 2);
      const dy = pointer.y - (r.top + r.height / 2);
      const len = Math.hypot(dx, dy) || 1;
      item.tx = (dx / len) * MAGNET_PULL * pull;
      item.ty = (dy / len) * MAGNET_PULL * pull;
    }
  };
  const render = () => {
    frame = 0;
    if (dirty || !items[0].rect) measure();
    if (pointer) aim();
    let moving = false;
    for (const item of items) {
      item.x += (item.tx - item.x) * 0.18;
      item.y += (item.ty - item.y) * 0.18;
      const settled = Math.abs(item.tx - item.x) < 0.05 && Math.abs(item.ty - item.y) < 0.05;
      if (settled) { item.x = item.tx; item.y = item.ty; }
      if (!item.tx && !item.ty && Math.abs(item.x) < 0.02 && Math.abs(item.y) < 0.02) { clear(item); continue; }
      const spread = LABEL_PULL / MAGNET_PULL;
      item.el.style.transition = "none";
      item.el.style.transform = `translate3d(${item.x.toFixed(2)}px, ${item.y.toFixed(2)}px, 0)`;
      if (item.label) {
        item.label.style.transform = `translate3d(${(item.x * spread).toFixed(2)}px, ${(item.y * spread).toFixed(2)}px, 0)`;
      }
      if (!settled) moving = true;
    }
    if (moving) frame = requestAnimationFrame(render);
  };
  const schedule = () => { if (!frame) frame = requestAnimationFrame(render); };
  const cancel = () => {
    pointer = null;
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    items.forEach(clear);
  };
  const remeasure = () => { dirty = true; schedule(); };

  window.addEventListener("pointermove", (event) => {
    pointer = { x: event.clientX, y: event.clientY };
    schedule();
  }, { passive: true });
  document.documentElement.addEventListener("pointerleave", cancel, { passive: true });
  window.addEventListener("blur", cancel);
  window.addEventListener("scroll", remeasure, { passive: true });
  window.addEventListener("resize", remeasure, { passive: true });
}

function initOdometer() {
  const input = document.getElementById("counterInput");
  const odo = document.getElementById("odo");
  const sr = document.getElementById("odoSr");
  if (!input || !odo) return;
  const digits = [];

  const makeDigit = () => {
    const digit = document.createElement("span");
    digit.className = "digit";
    const strip = document.createElement("span");
    strip.className = "strip";
    strip.innerHTML = Array.from({ length: 11 }, (_, i) => `<span>${i % 10}</span>`).join("");
    digit.append(strip);
    return { digit, strip };
  };
  const sync = () => {
    const tokens = Math.min(ODO_MAX, Math.max(0, Math.round(input.value.trim().length / 4)));
    const text = String(tokens).padStart(2, "0");
    while (digits.length < text.length) {
      const fresh = makeDigit();
      odo.prepend(fresh.digit);
      digits.unshift(fresh);
    }
    while (digits.length > text.length) digits.shift().digit.remove();
    for (let i = 0; i < text.length; i++) digits[i].strip.style.transform = `translateY(-${text[i]}em)`;
    setText(sr, `${tokens} tokens, roughly`);
  };

  input.addEventListener("input", sync);
  sync();
}

function composeSample(seed) {
  const rng = makeRng(seed);
  const subject = pick(WORDS.subject, rng);
  return `${subject[0].toUpperCase()}${subject.slice(1)} ${pick(WORDS.action, rng)} ${pick(WORDS.detail, rng)}.`;
}

function initGenerate() {
  const button = document.getElementById("generate");
  if (!button) return;
  const fill = button.querySelector(".gen-fill");
  const parts = {
    label: button.querySelector(".gen-label"),
    state: document.getElementById("genState"),
    card: document.getElementById("genCard"),
    text: document.getElementById("genText"),
    seed: document.getElementById("genSeed"),
  };
  let busy = false;

  const finish = (seed) => {
    setText(parts.text, composeSample(seed));
    setText(parts.seed, `seed ${seed}`);
    setText(parts.label, "Generate another");
    setText(parts.state, "Sample ready, nothing left your browser.");
    if (parts.card) {
      parts.card.hidden = false;
      parts.card.classList.remove("is-in");
      void parts.card.offsetWidth;
      parts.card.classList.add("is-in");
    }
    // .gen-fill carries no CSS transition, so the reset is suppressed here and cleared next frame
    if (fill) fill.style.transition = "none";
    button.classList.remove("is-busy");
    if (fill) requestAnimationFrame(() => { fill.style.transition = ""; fill.style.transform = ""; });
    busy = false;
  };

  button.addEventListener("click", () => {
    if (busy) return;
    busy = true;
    const delay = reducedMotion() ? BUSY_MS_LITE : BUSY_MS;
    const seed = (Date.now() % 90000) + 10000;
    setText(parts.label, "Assembling");
    setText(parts.state, "working");
    if (fill) {
      fill.style.transition = "none";
      fill.style.transform = "scaleX(0)";
    }
    button.classList.add("is-busy");
    if (fill) {
      requestAnimationFrame(() => {
        fill.style.transition = `transform ${delay}ms var(--ease-out)`;
        fill.style.transform = "";
      });
    }
    setTimeout(() => finish(seed), delay);
  });
}

function initPipeline() {
  const steps = [...document.querySelectorAll(".pipe-step")];
  if (!steps.length) return null;
  const fill = document.getElementById("pipeFill");
  const tops = [];
  let last = -2;

  const measure = () => {
    for (let i = 0; i < steps.length; i++) tops[i] = steps[i].getBoundingClientRect().top + window.scrollY;
  };
  const update = () => {
    const line = window.scrollY + window.innerHeight * 0.6;
    let active = -1;
    for (let i = 0; i < tops.length; i++) if (tops[i] < line) active = i;
    if (active === last) return;
    last = active;
    steps.forEach((step, i) => step.classList.toggle("is-on", i === active));
    if (fill) fill.style.transform = `scaleY(${active < 0 ? 0 : (active + 1) / steps.length})`;
  };

  measure();
  return { measure, update };
}

function initYear() {
  setText(document.getElementById("year"), String(new Date().getFullYear()));
}

export function initUi() {
  const head = document.getElementById("head");
  const pipe = initPipeline();
  let frame = 0;

  const run = () => {
    frame = 0;
    if (head) head.classList.toggle("is-stuck", window.scrollY > 24);
    if (pipe) pipe.update();
  };
  const schedule = () => { if (!frame) frame = requestAnimationFrame(run); };
  const remeasure = () => {
    if (pipe) pipe.measure();
    schedule();
  };

  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", remeasure, { passive: true });
  window.addEventListener("load", remeasure, { once: true });
  run();

  initDecode();
  initReveal();
  initMagnetic();
  initOdometer();
  initGenerate();
  initYear();
}
