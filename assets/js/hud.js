const SECTIONS = [
  ["top", "intro"],
  ["capabilities", "demos"],
  ["numbers", "tokens"],
  ["pipeline", "pipeline"],
  ["openai", "openai"],
  ["play", "play"],
  ["note", "notes"],
];

export function initHud() {
  const fill = document.getElementById("progressFill");
  const pct = document.getElementById("readoutPct");
  const points = [document.getElementById("hudPoints"), document.getElementById("hudHeroPoints")].filter(Boolean);
  const fps = [document.getElementById("hudFps"), document.getElementById("readoutFps")].filter(Boolean);
  const morph = document.getElementById("hudMorph");
  const canvas = document.getElementById("field");
  const spot = document.querySelector(".hero-spot");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");

  const readSections = () =>
    SECTIONS.map(([id, label]) => {
      const el = id === "top" ? document.body : document.getElementById(id);
      return { label, el };
    }).filter((s) => s.el);

  const sections = readSections();
  const links = [...document.querySelectorAll(".head-nav a")];
  let queued = false;

  const draw = () => {
    queued = false;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const y = window.scrollY;
    const progress = max > 0 ? Math.min(1, Math.max(0, y / max)) : 0;
    if (fill) fill.style.transform = `scaleX(${progress})`;
    if (pct) pct.textContent = `${Math.round(progress * 100)}%`;

    let label = sections[0] ? sections[0].label : "intro";
    const line = window.innerHeight * 0.42;
    for (const s of sections) {
      if (s.el.getBoundingClientRect().top <= line) label = s.label;
    }
    links.forEach((a) => a.classList.toggle("is-current", a.getAttribute("href") === `#${label}`));

    if (morph) {
      const t = y / Math.max(1, window.innerHeight);
      const next = t > 1.15 ? "disc" : t > 0.45 ? "strand" : "sphere";
      if (morph.textContent !== next) morph.textContent = next;
    }
  };

  const onScroll = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(draw);
  };

  const boot = document.getElementById("boot");
  if (boot) {
    const skip = reduce.matches || sessionStorage.getItem("arcade:boot") === "1";
    if (skip) boot.remove();
    else {
      sessionStorage.setItem("arcade:boot", "1");
      const bar = document.getElementById("bootFill");
      const start = performance.now();
      const step = (now) => {
        const t = Math.min(1, (now - start) / 900);
        if (bar) bar.style.transform = `scaleX(${t.toFixed(3)})`;
        if (t < 1) requestAnimationFrame(step);
        else {
          boot.classList.add("is-gone");
          setTimeout(() => boot.remove(), 760);
        }
      };
      requestAnimationFrame(step);
      const bail = () => {
        boot.classList.add("is-gone");
        setTimeout(() => boot.remove(), 760);
      };
      addEventListener("pointerdown", bail, { once: true });
      addEventListener("keydown", bail, { once: true });
    }
  }

  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll, { passive: true });
  draw();

  if (canvas) {
    canvas.addEventListener("fieldstats", (event) => {
      const { fps: rate, points: count } = event.detail || {};
      if (count) points.forEach((el) => (el.textContent = count.toLocaleString("en-GB")));
      if (rate) fps.forEach((el) => (el.textContent = `${rate}`));
    });
  }

  if (spot && matchMedia("(pointer: fine)").matches && !reduce.matches) {
    let mx = 0.5;
    let my = 0.35;
    let tx = mx;
    let ty = my;
    let raf = 0;

    const tick = () => {
      mx += (tx - mx) * 0.08;
      my += (ty - my) * 0.08;
      spot.style.setProperty("--mx", `${(mx * 100).toFixed(2)}%`);
      spot.style.setProperty("--my", `${(my * 100).toFixed(2)}%`);
      raf = Math.abs(tx - mx) > 0.001 || Math.abs(ty - my) > 0.001 ? requestAnimationFrame(tick) : 0;
    };

    const hero = document.querySelector(".hero");
    hero?.addEventListener(
      "pointermove",
      (e) => {
        const r = hero.getBoundingClientRect();
        tx = (e.clientX - r.left) / r.width;
        ty = (e.clientY - r.top) / r.height;
        spot.classList.add("is-on");
        if (!raf) raf = requestAnimationFrame(tick);
      },
      { passive: true },
    );
    hero?.addEventListener("pointerleave", () => spot.classList.remove("is-on"));
  }
}