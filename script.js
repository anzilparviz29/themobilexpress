// ===== Shop details (edit here) =====
const CONFIG = {
  phone: "7676561831",
  whatsapp: "7676561831",
  hours: "Mon – Sun · 10:00 AM – 12:00 PM",
};

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

const waLink = (msg = "Hi The Mobile Xpress! I need help with my phone.") =>
  `https://wa.me/91${CONFIG.whatsapp}?text=${encodeURIComponent(msg)}`;

// Contact links
$$("[data-call]").forEach((a) => (a.href = `tel:+91${CONFIG.phone}`));
$$("[data-wa]").forEach((a) => {
  a.href = waLink(a.dataset.msg);
  a.target = "_blank";
  a.rel = "noopener";
});
$$(".phone-text").forEach((el) => (el.textContent = `+91 ${CONFIG.phone.slice(0, 5)} ${CONFIG.phone.slice(5)}`));
$("#hoursText").textContent = CONFIG.hours;
$("#year").textContent = new Date().getFullYear();

// Loader
document.body.classList.add("loading");
window.addEventListener("load", () => {
  setTimeout(() => {
    $("#loader").classList.add("done");
    document.body.classList.remove("loading");
    $$("#xpIntro .count").forEach(countUp);
  }, 1300);
});

// ===== Exploded phone scroll scene =====
const PARTS = [
  { layer: 6, word: "GLASS", name: "Front Glass & Touch", desc: "Cracked glass or ghost touches? We replace the top glass and digitizer so touch works perfectly again.", tag: "Same day", service: "Screen / Display Replacement" },
  { layer: 5, word: "DISPLAY", name: "OLED / LCD Display", desc: "Green lines, black screen, flicker or dead pixels. We fit a high-quality panel with true colours.", tag: "Same day", service: "Screen / Display Replacement" },
  { layer: 4, word: "PORT", name: "Frame · Port · Speakers", desc: "Loose charging, muffled sound, bent frame. We clean or replace ports, swap speakers and straighten frames.", tag: "Quick fix", service: "Charging Port Repair" },
  { layer: 3, word: "BOARD", name: "Logic Board / IC", desc: "No power, no network, water damage. Chip-level micro-soldering by experienced technicians.", tag: "Expert", service: "Motherboard / IC Level Repair" },
  { layer: 2, word: "BATTERY", name: "Battery", desc: "Fast drain, swelling, random shutdowns. A fresh cell brings back all-day power.", tag: "~30 min", service: "Battery Replacement" },
  { layer: 1, word: "CAMERA", name: "Camera Module", desc: "Blurry shots, shaky focus or a black camera. We replace the module precisely, so photos come out sharp again.", tag: "Genuine-grade", service: "Camera / Speaker / Mic Repair" },
  { layer: 0, word: "BACK", name: "Back Glass & Body", desc: "Shattered back? We remove it cleanly and give it a brand-new finish.", tag: "Makeover", service: "Back Glass / Body Replacement" },
];

const scene = $("#home");
const phoneEl = $("#xpPhone");
const stageEl = $("#xpStage");
const scaleEl = $("#xpScale");
const layerEls = [];
$$(".layer", phoneEl).forEach((l) => (layerEls[+l.dataset.layer] = l));
const lift = layerEls.map(() => 0);

// Metal frame thickness: stacked ring slices
const frameFace = $("#frameFace");
frameFace.style.transformStyle = "preserve-3d";
for (let i = 0; i < 8; i++) {
  const s = document.createElement("div");
  s.className = "ring-slice";
  s.style.transform = `translateZ(${i * 1.4 - 5}px)`;
  frameFace.prepend(s);
}
// Board capacitors
const board = $("#board");
for (let i = 0; i < 46; i++) {
  const c = document.createElement("i");
  c.className = "cap";
  const right = Math.random() < 0.55;
  c.style.left = (right ? 180 + Math.random() * 45 : Math.random() * 220) + "px";
  c.style.top = (right ? 140 + Math.random() * 350 : Math.random() * 120) + "px";
  if (Math.random() < 0.5) c.style.transform = "rotate(90deg)";
  board.appendChild(c);
}
const now = new Date();
$("#sbTime").textContent = `${now.getHours() % 12 || 12}:${String(now.getMinutes()).padStart(2, "0")}`;

// Dots
const dotsEl = $("#xpDots");
const P0 = 0.26, P1 = 0.84, STEP = (P1 - P0) / PARTS.length;
const sceneScrollable = () => scene.offsetHeight - innerHeight;
PARTS.forEach((part, k) => {
  const b = document.createElement("button");
  b.setAttribute("aria-label", part.name);
  b.addEventListener("click", () =>
    scrollTo({ top: scene.offsetTop + (P0 + STEP * (k + 0.5)) * sceneScrollable(), behavior: "smooth" })
  );
  dotsEl.appendChild(b);
});

function bookService(service) {
  $("#issue").value = service;
  $("#book").scrollIntoView({ behavior: "smooth" });
  setTimeout(() => $("#model").focus({ preventScroll: true }), 900);
}
$("#xpBook").addEventListener("click", () => {
  if (activeIdx >= 0) bookService(PARTS[activeIdx].service);
});

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const seg = (p, a, b) => clamp((p - a) / (b - a));
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const lerp = (a, b, t) => a + (b - a) * t;

let target = 0, cur = 0, mx = 0, my = 0, cmx = 0, cmy = 0, activeIdx = -2, lastWord = "", lastT = 0;
const readScroll = () => (target = clamp(-scene.getBoundingClientRect().top / sceneScrollable()));
addEventListener("scroll", readScroll, { passive: true });
addEventListener("resize", readScroll);
addEventListener("mousemove", (e) => {
  mx = e.clientX / innerWidth - 0.5;
  my = e.clientY / innerHeight - 0.5;
});
readScroll();
cur = target;

function setActive(idx) {
  if (idx === activeIdx) return;
  activeIdx = idx;
  const activeLayer = idx >= 0 ? PARTS[idx].layer : -1;
  layerEls.forEach((l, i) => {
    l.classList.toggle("active", i === activeLayer);
    l.classList.toggle("dim", activeLayer >= 0 && i !== activeLayer);
  });
  $$("button", dotsEl).forEach((b, k) => b.classList.toggle("on", k === idx));
  const info = $("#xpInfo");
  info.classList.toggle("show", idx >= 0);
  if (idx >= 0) {
    const part = PARTS[idx];
    $("#xpNum").textContent = `${String(idx + 1).padStart(2, "0")} / ${String(PARTS.length).padStart(2, "0")}`;
    $("#xpTitle").textContent = part.name;
    $("#xpDesc").textContent = part.desc;
    $("#xpTag").textContent = part.tag;
    const inner = $("#xpInfoInner");
    inner.classList.remove("xp-swap");
    void inner.offsetWidth;
    inner.classList.add("xp-swap");
  }
}

function setWord(w) {
  if (w === lastWord) return;
  lastWord = w;
  $("#bigWord").textContent = w;
}

function renderScene(t) {
  // Frame-rate independent smoothing
  const dt = Math.min(0.1, (t - lastT) / 1000 || 0.016);
  lastT = t;
  const a = 1 - Math.pow(1 - 0.085, dt * 60);
  cur += (target - cur) * a;
  if (Math.abs(target - cur) < 0.00005) cur = target;
  cmx += (mx - cmx) * a * 0.7;
  cmy += (my - cmy) * a * 0.7;
  const p = cur;
  const time = t / 1000;
  const mobile = innerWidth < 900;

  const inA = ease(seg(p, 0.03, 0.16));
  const outA = ease(seg(p, 0.86, 0.95));
  const iso = inA * (1 - outA);
  const exp = ease(seg(p, 0.1, 0.25)) * (1 - ease(seg(p, 0.84, 0.93)));
  const idx = p >= P0 && p < P1 ? Math.floor((p - P0) / STEP) : -1;

  // Stage placement
  let sc, x, y;
  if (mobile) {
    sc = Math.min(innerWidth / 520, innerHeight / 1300) * lerp(1, 0.95, exp);
    x = 50;
    y = lerp(70, 41, iso);
  } else {
    sc = Math.min(1, innerHeight / 900) * lerp(1, 0.85, exp);
    x = 68;
    y = lerp(52, 50, iso);
  }
  stageEl.style.left = x + "%";
  stageEl.style.top = y + "%";
  scaleEl.style.transform = `scale(${sc})`;

  // Phone pose
  const spin = 360 * inA + 360 * outA;
  const rx = iso * 56 + (1 - iso) * (-cmy * 14);
  const ry = (1 - iso) * (cmx * 26 + Math.sin(time * 0.8) * 7);
  const rz = -iso * 34 + spin + iso * Math.sin(time * 0.6) * 3;
  const floatY = Math.sin(time * 1.3) * 8;
  phoneEl.style.transform = `translateY(${floatY}px) rotateX(${rx}deg) rotateY(${ry}deg) rotateZ(${rz}deg)`;
  phoneEl.classList.toggle("exploded", exp > 0.6);

  // Layers
  const activeLayer = idx >= 0 ? PARTS[idx].layer : -1;
  layerEls.forEach((l, i) => {
    lift[i] += ((i === activeLayer ? 1 : 0) - lift[i]) * 0.12;
    const z = (i - 3) * 64 * exp + i * 1.6 + lift[i] * 50 * exp;
    l.style.transform = `translateZ(${z}px)`;
  });

  $("#xpShadow").style.transform = `translateY(${lerp(70, 10, iso)}px) scale(${lerp(0.85, 1.6, iso)}, ${lerp(0.7, 2.2, iso)})`;
  $("#xpShadow").style.opacity = lerp(0.8, 0.5, exp);

  // Story: glass fixed during its step, phone fixed at the end
  const crack = 1 - seg(p, P0 + STEP * 0.3, P0 + STEP * 0.9);
  $("#crack").style.opacity = crack;
  const fixed = p > 0.9;
  phoneEl.classList.toggle("is-fixed", fixed);
  $("#wallStatus").textContent = crack > 0.5 ? "⚠ SCREEN DAMAGED" : fixed ? "✓ FIXED · READY" : "🔧 REPAIRING…";

  // Overlays
  const intro = 1 - seg(p, 0, 0.06);
  const introEl = $("#xpIntro");
  introEl.style.opacity = intro;
  introEl.style.translate = `0 ${(1 - intro) * -40}px`;
  introEl.style.pointerEvents = intro < 0.2 ? "none" : "";
  $("#xpHint").style.opacity = 1 - seg(p, 0, 0.03);
  $("#xpOutro").classList.toggle("show", p > 0.93);
  dotsEl.classList.toggle("show", exp > 0.5);
  $("#xpBar").style.width = p * 100 + "%";
  setActive(idx);
  setWord(idx >= 0 ? PARTS[idx].word : p > 0.9 ? "FIXED" : "XPRESS");
  document.body.classList.toggle("in-scene", target < 0.995);

  if (window.XP3D.ready && scene.getBoundingClientRect().bottom > 0) {
    window.XP3D.render({ p, iso, exp, inA, outA, activeLayer, crack, fixed, time, cmx, cmy });
  }

  requestAnimationFrame(renderScene);
}
requestAnimationFrame(renderScene);

// Nav
const nav = $("#nav");
window.addEventListener("scroll", () => nav.classList.toggle("scrolled", scrollY > 40), { passive: true });
const burger = $("#burger");
const links = $("#navLinks");
burger.addEventListener("click", () => {
  burger.classList.toggle("open");
  links.classList.toggle("open");
});
$$("a", links).forEach((a) => a.addEventListener("click", () => {
  burger.classList.remove("open");
  links.classList.remove("open");
}));

// Cursor glow
const glow = $(".cursor-glow");
window.addEventListener("mousemove", (e) => {
  glow.style.left = e.clientX + "px";
  glow.style.top = e.clientY + "px";
});

// Card tilt + spotlight
$$(".tilt").forEach((card) => {
  card.addEventListener("mousemove", (e) => {
    const r = card.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    card.style.setProperty("--mx", x + "px");
    card.style.setProperty("--my", y + "px");
    card.style.transform = `perspective(800px) rotateY(${(x / r.width - 0.5) * 14}deg) rotateX(${-(y / r.height - 0.5) * 14}deg) translateY(-6px)`;
  });
  card.addEventListener("mouseleave", () => (card.style.transform = ""));
  card.addEventListener("click", () => {
    $("#issue").value = card.dataset.service;
    $("#book").scrollIntoView({ behavior: "smooth" });
    setTimeout(() => $("#model").focus({ preventScroll: true }), 700);
    updateSteps();
  });
});

// Magnetic buttons
$$(".magnetic").forEach((b) => {
  b.addEventListener("mousemove", (e) => {
    const r = b.getBoundingClientRect();
    b.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * 0.2}px, ${(e.clientY - r.top - r.height / 2) * 0.3}px)`;
  });
  b.addEventListener("mouseleave", () => (b.style.transform = ""));
});

// Tabs
const glider = $(".tab-glider");
function moveGlider(tab) {
  glider.style.width = tab.offsetWidth + "px";
  glider.style.left = tab.offsetLeft + "px";
}
function activateTab(id) {
  $$(".tab").forEach((t) => t.classList.toggle("active", t.dataset.tab === id));
  $$(".tab-panel").forEach((p) => p.classList.toggle("active", p.id === id));
  moveGlider($(`.tab[data-tab="${id}"]`));
}
$$(".tab").forEach((t) => t.addEventListener("click", () => activateTab(t.dataset.tab)));
window.addEventListener("load", () => moveGlider($(".tab.active")));
window.addEventListener("resize", () => moveGlider($(".tab.active")));
$$('a[href="#accessories"]').forEach((a) =>
  a.addEventListener("click", (e) => {
    e.preventDefault();
    activateTab("tab-acc");
    $("#services").scrollIntoView({ behavior: "smooth" });
  })
);

// Booking form
let brand = "";
$$("#brandChips button").forEach((b) =>
  b.addEventListener("click", () => {
    $$("#brandChips button").forEach((x) => x.classList.remove("on"));
    b.classList.add("on");
    brand = b.textContent;
    updateSteps();
  })
);
function updateSteps() {
  const filled = [brand, $("#model").value.trim(), $("#name").value.trim()].filter(Boolean).length;
  $$(".step").forEach((s, i) => s.classList.toggle("active", i <= filled - 1 || i === 0));
}
["#model", "#name"].forEach((s) => $(s).addEventListener("input", updateSteps));

$("#bookForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const model = $("#model").value.trim();
  if (!brand || !model) {
    const f = $("#bookForm");
    f.classList.remove("shake");
    void f.offsetWidth;
    f.classList.add("shake");
    (!brand ? $("#brandChips") : $("#model")).scrollIntoView({ behavior: "smooth", block: "center" });
    if (brand) $("#model").focus();
    return;
  }
  const name = $("#name").value.trim();
  const msg =
    `Hi The Mobile Xpress! 👋\n` +
    (name ? `Name: ${name}\n` : "") +
    `Phone: ${brand} ${model}\n` +
    `Problem: ${$("#issue").value}\n` +
    `Please share the price and how long it will take.`;
  window.open(waLink(msg), "_blank", "noopener");
});

// Reveal on scroll + counters
const io = new IntersectionObserver(
  (entries) =>
    entries.forEach((en) => {
      if (!en.isIntersecting) return;
      en.target.classList.add("in");
      $$(".count", en.target).forEach(countUp);
      if (en.target.classList.contains("count")) countUp(en.target);
      io.unobserve(en.target);
    }),
  { threshold: 0.15 }
);
$$(".reveal").forEach((el, i) => {
  el.style.transitionDelay = (i % 4) * 0.08 + "s";
  io.observe(el);
});
function countUp(el) {
  if (el.dataset.done) return;
  el.dataset.done = 1;
  const to = parseFloat(el.dataset.to);
  const dec = +el.dataset.dec || 0;
  const start = performance.now();
  const step = (now) => {
    const t = Math.min(1, (now - start) / 1600);
    el.textContent = (to * (1 - Math.pow(1 - t, 3))).toFixed(dec);
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// Gold/red spark particles
const cv = $("#sparks");
const ctx = cv.getContext("2d");
let W, H, parts = [];
function resize() {
  W = cv.width = innerWidth;
  H = cv.height = innerHeight;
  parts = Array.from({ length: Math.min(90, Math.floor(W / 14)) }, () => ({
    x: Math.random() * W,
    y: Math.random() * H,
    r: Math.random() * 1.8 + 0.3,
    vy: -(Math.random() * 0.5 + 0.15),
    vx: (Math.random() - 0.5) * 0.3,
    c: Math.random() < 0.8 ? "245,197,66" : "255,42,42",
    a: Math.random() * 0.6 + 0.2,
  }));
}
resize();
addEventListener("resize", resize);
if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
  (function draw() {
    ctx.clearRect(0, 0, W, H);
    for (const p of parts) {
      p.x += p.vx;
      p.y += p.vy;
      if (p.y < -5) { p.y = H + 5; p.x = Math.random() * W; }
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${p.c},${p.a})`;
      ctx.shadowBlur = 8;
      ctx.shadowColor = `rgba(${p.c},1)`;
      ctx.fill();
    }
    requestAnimationFrame(draw);
  })();
}
