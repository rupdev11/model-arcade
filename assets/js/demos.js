const motionQuery = typeof window !== "undefined" && typeof window.matchMedia === "function"
  ? window.matchMedia("(prefers-reduced-motion: reduce)")
  : null;
const calm = () => Boolean(motionQuery && motionQuery.matches);
const rand = (min, max) => min + Math.random() * (max - min);
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
const put = (node, text) => { if (node) node.textContent = text; };
const make = (tag, className, text) => Object.assign(document.createElement(tag), { className, textContent: text || "" });

function makeTimers() {
  const ids = [];
  return {
    after(fn, ms) {
      const id = setTimeout(() => { ids.splice(ids.indexOf(id), 1); fn(); }, ms);
      ids.push(id);
    },
    clear() { while (ids.length) clearTimeout(ids.pop()); },
    count: () => ids.length,
  };
}

function makeRng(seed) {
  let state = seed >>> 0 || 1;
  return () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296; };
}

function fitCanvas(canvas, ctx) {
  const rect = canvas.getBoundingClientRect();
  const w = Math.round(rect.width), h = Math.round(rect.height);
  if (w < 2 || h < 2) return null;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const pw = Math.round(w * ratio), ph = Math.round(h * ratio);
  const changed = canvas.width !== pw || canvas.height !== ph;
  if (changed) { canvas.width = pw; canvas.height = ph; }
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  return { w, h, changed };
}

const WRITE_LINE = "A calm interface is mostly restraint. Fewer parts, more room, and one thing that moves only when it should.";

function createWriteDemo() {
  const stream = $("#stream"), counter = $("#tokCount");
  if (!stream) return null;
  const timers = makeTimers();
  let tokens = [], caret = null, shown = 0, finishedAt = 0;

  function build() {
    stream.textContent = "";
    tokens = WRITE_LINE.split(" ").map((word) => stream.appendChild(make("span", "tok", `${word} `)));
    caret = make("span", "caret");
    stream.insertBefore(caret, tokens[0] || null);
    shown = 0; finishedAt = 0; put(counter, "0");
  }

  function reveal() {
    const token = tokens[shown];
    if (!token) return;
    tokens.forEach((item) => item.classList.remove("fresh"));
    token.classList.add("on", "fresh");
    shown += 1; token.after(caret); put(counter, String(shown));
    timers.after(() => token.classList.remove("fresh"), 650);
    if (shown >= tokens.length) finishedAt = Date.now();
    else timers.after(reveal, rand(60, 150));
  }

  function finishAll() {
    timers.clear();
    while (shown < tokens.length) tokens[shown++].classList.add("on");
    tokens.forEach((item) => item.classList.remove("fresh"));
    stream.appendChild(caret); put(counter, String(shown)); finishedAt = Date.now();
  }

  function activate() {
    if (!tokens.length) build();
    if (calm()) return finishAll();
    if (shown >= tokens.length && Date.now() - finishedAt <= 3000) return;
    if (shown >= tokens.length) build();
    if (timers.count() === 0) reveal();
  }

  const deactivate = () => { timers.clear(); tokens.forEach((item) => item.classList.remove("fresh")); };

  return { activate, deactivate };
}

function createSeeDemo() {
  const panel = $("#p-see");
  const boxes = panel ? $$(".det", panel) : [];
  if (!boxes.length) return null;
  const label = $("#seeState"), timers = makeTimers();

  function activate() {
    timers.clear();
    boxes.forEach((box) => box.classList.remove("in"));
    put(label, "scanning");
    if (calm()) {
      boxes.forEach((box) => box.classList.add("in"));
      return put(label, `${boxes.length} regions`);
    }
    boxes.forEach((box, index) => timers.after(() => {
      box.classList.add("in");
      if (index === boxes.length - 1) put(label, `${boxes.length} regions`);
    }, (index + 1) * 520));
  }

  return { activate, deactivate: () => timers.clear() };
}

const HEAR_LINE = "The early train to Porto leaves from platform four, ten minutes late.";

function createHearDemo() {
  const canvas = $("#wave");
  const ctx = canvas && canvas.getContext ? canvas.getContext("2d") : null;
  if (!canvas || !ctx) return null;
  const line = $("#transcript"), label = $("#hearState"), timers = makeTimers();
  let words = [], spoken = 0, rafId = 0, live = false, box = { w: 0, h: 0 };

  function sizeCanvas() {
    const fitted = fitCanvas(canvas, ctx);
    box = fitted || { w: 0, h: 0 };
    return Boolean(fitted);
  }

  function paint(time) {
    const { w, h } = box;
    if (w < 2 || h < 2) return;
    ctx.clearRect(0, 0, w, h);
    const bars = Math.max(10, Math.floor(w / 6)), gap = w / bars, mid = h / 2;
    const span = Math.min(h * 0.34, 60), t = time / 1000;
    ctx.lineWidth = 1.5;
    ctx.lineCap = "round";
    for (let i = 0; i < bars; i += 1) {
      const u = (i + 0.5) / bars;
      const swing = Math.sin(u * 11 - t * 0.9) * 0.5
        + Math.sin(u * 24 + t * 0.55) * 0.26 + Math.sin(u * 4.4 + t * 0.3) * 0.34;
      const level = Math.min(1, Math.abs(swing) * (0.3 + 0.7 * Math.exp(-u * 2.1)));
      const x = (i + 0.5) * gap, half = 1.5 + level * span;
      ctx.strokeStyle = level > 0.5 ? "rgba(232, 163, 78, 0.86)" : "rgba(216, 224, 214, 0.34)";
      ctx.beginPath();
      ctx.moveTo(x, mid - half);
      ctx.lineTo(x, mid + half);
      ctx.stroke();
    }
  }

  const frame = (now) => { paint(now); rafId = live ? requestAnimationFrame(frame) : 0; };

  function fillTranscript() {
    if (!line) return;
    line.textContent = "";
    words = HEAR_LINE.split(/\s+/).filter(Boolean).map((word) => {
      const node = make("w", "", word);
      line.append(node, " ");
      return node;
    });
  }

  function sayWord() {
    const node = words[spoken];
    if (node) { node.classList.add("on"); spoken += 1; }
    if (!node || spoken >= words.length) return put(label, "transcribed");
    timers.after(sayWord, 220);
  }

  function activate() {
    live = true;
    if (!words.length) fillTranscript();
    if (calm()) {
      timers.clear();
      while (spoken < words.length) words[spoken++].classList.add("on");
      put(label, "transcribed");
    } else {
      if (spoken >= words.length) {
        timers.clear();
        words.forEach((node) => node.classList.remove("on"));
        spoken = 0;
      }
      put(label, "listening");
      if (timers.count() === 0) sayWord();
    }
    if (sizeCanvas() && calm()) paint(0);
    if (!calm() && !rafId) rafId = requestAnimationFrame(frame);
  }

  const deactivate = () => { live = false; timers.clear(); cancelAnimationFrame(rafId); rafId = 0; };
  const handleResize = () => { if (sizeCanvas() && live && calm()) paint(0); };
  window.addEventListener("resize", handleResize);
  if (typeof ResizeObserver === "function") new ResizeObserver(handleResize).observe(canvas);

  return { activate, deactivate };
}

const DRAW_STROKES = 9000, DRAW_BATCH = 220, DRAW_AWAY = 8000;
const DRAW_INK = [["78, 97, 86", 0.16, 0.42], ["216, 224, 214", 0.12, 0.28], ["232, 163, 78", 0.3, 0.62]];

function createDrawDemo() {
  const canvas = $("#flow");
  const ctx = canvas && canvas.getContext ? canvas.getContext("2d") : null;
  if (!canvas || !ctx) return null;
  const label = $("#drawState");
  let width = 0, height = 0, rng = null, limit = 0, drawn = 0, rafId = 0, live = false, leftAt = 0;

  function angleAt(x, y) {
    const nx = x / width, ny = y / height;
    return Math.sin(nx * 3.4 + ny * 2.1) * 1.8 + Math.cos(ny * 4.6 - nx * 1.7) * 1.2 + Math.sin((nx + ny) * 5.5 + 1.2) * 0.6;
  }

  function pickInk() {
    const roll = rng();
    const [rgb, low, high] = roll < 0.62 ? DRAW_INK[0] : roll < 0.88 ? DRAW_INK[1] : DRAW_INK[2];
    return `rgba(${rgb},${(low + rng() * (high - low)).toFixed(2)})`;
  }

  function strokeOne() {
    const spin = rng() * Math.PI * 2, spread = Math.pow(rng(), 0.6), step = 1.8 + rng() * 2.2;
    let x = width * 0.5 + Math.cos(spin) * spread * width * 0.5;
    let y = height * 0.52 + Math.sin(spin) * spread * height * 0.56;
    ctx.strokeStyle = pickInk();
    ctx.beginPath(); ctx.moveTo(x, y);
    for (let i = 0; i < 4; i += 1) {
      const angle = angleAt(x, y);
      x += Math.cos(angle) * step; y += Math.sin(angle) * step;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  function reset() {
    rng = makeRng(20260214);
    limit = calm() ? Math.round(DRAW_STROKES * 0.35) : DRAW_STROKES;
    drawn = 0;
    Object.assign(ctx, { fillStyle: "#0a0f0c", lineWidth: 1, lineCap: "round" });
    ctx.fillRect(0, 0, width, height);
    put(label, "0 strokes");
  }

  function batch() {
    const end = Math.min(limit, drawn + DRAW_BATCH);
    for (; drawn < end; drawn += 1) strokeOne();
    put(label, `${drawn.toLocaleString()} strokes`);
  }

  function finish() {
    const cx = width / 2, cy = height / 2;
    const grad = ctx.createRadialGradient(cx, cy, Math.min(width, height) * 0.16, cx, cy, Math.max(width, height) * 0.74);
    grad.addColorStop(0, "rgba(9, 12, 10, 0)");
    grad.addColorStop(1, "rgba(9, 12, 10, 0.9)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    put(label, "field complete");
  }

  const frame = () => {
    batch();
    if (drawn >= limit) { rafId = 0; return finish(); }
    rafId = live ? requestAnimationFrame(frame) : 0;
  };
  const run = () => {
    if (calm()) { while (drawn < limit) batch(); return finish(); }
    if (!rafId) rafId = requestAnimationFrame(frame);
  };

  function measure() {
    const fitted = fitCanvas(canvas, ctx);
    if (!fitted) return false;
    if (!fitted.changed && fitted.w === width && fitted.h === height) return true;
    width = fitted.w; height = fitted.h; reset();
    return true;
  }

  function activate() {
    live = true;
    if (!measure()) return;
    if (drawn < limit) return run();
    if (leftAt && Date.now() - leftAt <= DRAW_AWAY) return;
    reset();
    run();
  }

  const deactivate = () => { live = false; leftAt = Date.now(); cancelAnimationFrame(rafId); rafId = 0; };
  const handleResize = () => { if (measure() && live) run(); };
  window.addEventListener("resize", handleResize);
  if (typeof ResizeObserver === "function") new ResizeObserver(handleResize).observe(canvas);

  return { activate, deactivate };
}

function createThinkDemo() {
  const steps = $$("#chain .chain-step");
  if (!steps.length) return null;
  const label = $("#thinkState"), timers = makeTimers();

  function play(index) {
    steps.forEach((step, at) => step.classList.toggle("is-on", at === index));
    if (index > 0) steps[index - 1].classList.add("is-done");
    put(label, `step ${index + 1} of ${steps.length}`);
    if (index < steps.length - 1) return timers.after(() => play(index + 1), 900);
    timers.after(() => { steps[index].classList.add("is-done"); timers.after(start, 1500); }, 900);
  }

  const start = () => { timers.clear(); steps.forEach((step) => step.classList.remove("is-on", "is-done")); play(0); };

  return { activate: start, deactivate: () => timers.clear() };
}

function createActDemo() {
  const items = $$("#calls li");
  if (!items.length) return null;
  const label = $("#actState"), timers = makeTimers();
  const read = (item, selector) => (item.querySelector(selector)?.textContent || "").trim();
  const names = items.map((item) => read(item, ".call-name"));
  const finals = items.map((item) => read(item, ".call-status"));
  const setStatus = (index, text) => put(items[index].querySelector(".call-status"), text);

  const settle = () => {
    items.forEach((item, index) => { item.classList.remove("is-on"); setStatus(index, finals[index]); });
    put(label, "idle");
  };

  function play(index) {
    items.forEach((item, at) => item.classList.toggle("is-on", at === index));
    setStatus(index, "running");
    put(label, names[index] || "idle");
    timers.after(() => {
      setStatus(index, finals[index]);
      if (index < items.length - 1) return play(index + 1);
      timers.after(start, 2400);
    }, 800);
  }

  const start = () => { timers.clear(); settle(); play(0); };

  return { activate: start, deactivate: () => { timers.clear(); settle(); } };
}

function setupTabs(demos) {
  const nav = $(".cap-nav");
  if (!nav) return;
  const pill = $(".cap-pill", nav), tabs = $$(".cap-tab", nav);
  const panels = new Map();
  $$(".cap-panel").forEach((panel) => { if (panel.dataset.key) panels.set(panel.dataset.key, panel); });
  if (!tabs.length || !panels.size) return;

  const entering = new Map();
  let current = "";

  function run(key, action) {
    const demo = demos[key];
    if (demo && typeof demo[action] === "function") demo[action]();
  }

  function movePill() {
    if (!pill) return;
    const tab = tabs.find((item) => item.dataset.key === current) || tabs[0];
    if (!tab) return;
    const navBox = nav.getBoundingClientRect(), box = tab.getBoundingClientRect();
    pill.style.height = `${box.height}px`;
    pill.style.transform = `translateY(${box.top - navBox.top}px)`;
  }

  function dropEntering(panel) {
    const onEnd = entering.get(panel);
    if (!onEnd) return;
    panel.removeEventListener("animationend", onEnd);
    panel.classList.remove("is-entering");
    entering.delete(panel);
  }

  function markEntering(panel) {
    dropEntering(panel);
    panel.classList.add("is-entering");
    const targets = $$(".panel-copy > *, .panel-stage", panel).length;
    const seen = new Set();
    // panelIn runs on every staged child, so the class stays until the last one lands
    function onEnd(event) {
      if (event.animationName !== "panelIn") return;
      seen.add(event.target);
      if (seen.size >= targets) dropEntering(panel);
    }
    panel.addEventListener("animationend", onEnd);
    entering.set(panel, onEnd);
  }

  function select(key, focus) {
    if (!panels.has(key) || key === current) return;
    if (current) run(current, "deactivate");
    current = key;
    tabs.forEach((tab) => {
      const on = tab.dataset.key === key;
      tab.setAttribute("aria-selected", on ? "true" : "false");
      tab.tabIndex = on ? 0 : -1;
      if (on && focus) tab.focus();
    });
    panels.forEach((panel, panelKey) => {
      if (panelKey !== key) { dropEntering(panel); panel.hidden = true; return; }
      panel.hidden = false;
      markEntering(panel);
    });
    movePill();
    run(key, "activate");
  }

  nav.addEventListener("click", (event) => {
    const tab = event.target instanceof Element ? event.target.closest(".cap-tab") : null;
    if (tab && nav.contains(tab)) select(tab.dataset.key, false);
  });

  nav.addEventListener("keydown", (event) => {
    const tab = event.target instanceof Element ? event.target.closest(".cap-tab") : null;
    if (!tab || !nav.contains(tab)) return;
    const at = tabs.indexOf(tab), last = tabs.length - 1;
    const dir = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1
      : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
    let next = at;
    if (event.key === "Home") next = 0;
    else if (event.key === "End") next = last;
    else if (dir) next = (at + dir + tabs.length) % tabs.length;
    if (next === at) return;
    event.preventDefault();
    select(tabs[next].dataset.key, true);
  });

  window.addEventListener("resize", movePill);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(movePill, () => {});

  document.addEventListener("visibilitychange", () => {
    if (!current) return;
    if (document.hidden) run(current, "deactivate");
    else run(current, "activate");
  });

  const initial = tabs.find((tab) => tab.getAttribute("aria-selected") === "true") || tabs[0];
  select(initial.dataset.key, false);
  movePill();
}

export function initDemos() {
  setupTabs({
    write: createWriteDemo(),
    see: createSeeDemo(),
    hear: createHearDemo(),
    draw: createDrawDemo(),
    think: createThinkDemo(),
    act: createActDemo(),
  });
}
