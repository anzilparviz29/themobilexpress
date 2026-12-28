// Real-time WebGL iPhone-style model with 7 separable parts (Three.js).
// Loaded as a classic script so the site still works when opened via file://.
window.XP3D = { ready: false, render() {} };

(async function initPhone3D() {
  let THREE;
  try {
    THREE = await import("https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js");
  } catch (e) {
    console.warn("3D model unavailable, using CSS fallback", e);
    return;
  }

  const canvas = document.getElementById("xp3d");
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  } catch (e) {
    return;
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 200);
  camera.position.set(0, 0, 48);
  const DIST = 48;
  const worldH = 2 * DIST * Math.tan(THREE.MathUtils.degToRad(15));

  // ---------- Environment (studio reflections) ----------
  (function makeEnv() {
    const s = new THREE.Scene();
    const room = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0x0b0b0b, side: THREE.BackSide }));
    room.scale.setScalar(30);
    s.add(room);
    const panel = (c, i, p, sc) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide }));
      m.position.set(...p);
      m.scale.set(...sc);
      m.lookAt(0, 0, 0);
      s.add(m);
    };
    panel(0xffffff, 7, [0, 10, 6], [14, 3, 1]);
    panel(0xffd27a, 5, [-11, 3, 4], [3, 12, 1]);
    panel(0xff3b3b, 4, [11, -3, -2], [3, 12, 1]);
    panel(0xffffff, 2.5, [0, 0, 13], [8, 8, 1]);
    panel(0xffe2a0, 3, [6, -10, 6], [10, 2, 1]);
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(s, 0.035).texture;
    pm.dispose();
  })();

  scene.add(new THREE.HemisphereLight(0xfff1d6, 0x150a00, 0.6));
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(6, 10, 14);
  scene.add(key);
  const goldL = new THREE.PointLight(0xf5c542, 120, 60);
  goldL.position.set(-12, 6, 10);
  scene.add(goldL);
  const redL = new THREE.PointLight(0xff2a2a, 90, 60);
  redL.position.set(12, -8, 6);
  scene.add(redL);

  // ---------- Helpers ----------
  const W = 7.15, H = 14.7, R = 1.1, D = 0.78;

  function rr(w, h, r, cx = 0, cy = 0) {
    const s = new THREE.Shape();
    const x = cx - w / 2, y = cy - h / 2;
    s.moveTo(x + r, y);
    s.lineTo(x + w - r, y);
    s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
    s.lineTo(x + w, y + h - r);
    s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
    s.lineTo(x + r, y + h);
    s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
    s.lineTo(x, y + r);
    s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
    return s;
  }
  function slab(shape, depth, bevel = 0.02) {
    const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 4, curveSegments: 32 });
    g.translate(0, 0, -depth / 2);
    return g;
  }
  function flatUV(geo, w, h) {
    const pos = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / w + 0.5, pos.getY(i) / h + 0.5);
    uv.needsUpdate = true;
    return geo;
  }
  function canvasTex(w, h, draw) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d");
    draw(ctx, w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    t.userData.redraw = (fn) => {
      fn(ctx, w, h);
      t.needsUpdate = true;
    };
    return t;
  }
  const phys = (o) => new THREE.MeshPhysicalMaterial(o);

  const logoImg = new Image();
  const logoReady = new Promise((res) => {
    logoImg.onload = res;
    logoImg.onerror = res;
  });
  logoImg.src = window.XP_LOGO || "the-mobile-xpress-logo.jpg";
  await logoReady;
  if (document.fonts && document.fonts.ready) await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1500))]);

  // ---------- Model ----------
  const rig = new THREE.Group();
  const phone = new THREE.Group();
  rig.add(phone);
  scene.add(rig);

  const parts = []; // index == layer id (0 back .. 6 front glass)
  function addPart(i, baseZ, labelText) {
    const g = new THREE.Group();
    g.userData = { baseZ, lift: 0, op: 1, glow: 0, mats: [], label: labelText };
    g.position.z = baseZ;
    phone.add(g);
    parts[i] = g;
    return g;
  }
  function add(part, geo, mat, x = 0, y = 0, z = 0) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    part.add(m);
    if (!part.userData.mats.includes(mat)) {
      mat.userData.baseOpacity = mat.opacity;
      mat.userData.baseTransparent = mat.transparent;
      part.userData.mats.push(mat);
    }
    return m;
  }

  // 0 · Back glass
  const back = addPart(0, -0.36, "BACK GLASS");
  const backMat = phys({ color: 0x2a2113, metalness: 0.35, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.05 });
  add(back, slab(rr(W - 0.06, H - 0.06, R - 0.02), 0.05, 0.02), backMat);
  const bumpMat = phys({ color: 0x3a2e18, metalness: 0.5, roughness: 0.45, clearcoat: 0.6 });
  const BX = -W / 2 + 0.3 + 1.55, BY = H / 2 - 0.3 - 1.55;
  add(back, slab(rr(3.1, 3.1, 0.8), 0.1, 0.03), bumpMat, BX, BY, -0.09);
  const logoTex = canvasTex(512, 512, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.save();
    c.beginPath();
    c.arc(w / 2, h / 2, w / 2 - 2, 0, Math.PI * 2);
    c.clip();
    if (logoImg.naturalWidth) c.drawImage(logoImg, 0, 0, w, h);
    c.restore();
  });
  const logoMesh = add(back, new THREE.CircleGeometry(1.35, 64), new THREE.MeshStandardMaterial({ map: logoTex, transparent: true, roughness: 0.3, metalness: 0.2 }), 0, -0.4, -0.06);
  logoMesh.rotation.y = Math.PI;

  // 1 · Camera module
  const cam = addPart(1, -0.26, "CAMERA");
  const bracketMat = phys({ color: 0x1b1b1b, metalness: 0.8, roughness: 0.4 });
  add(cam, slab(rr(2.7, 2.7, 0.55), 0.18, 0.02), bracketMat, BX, BY, 0);
  const ringMat = phys({ color: 0xc9a050, metalness: 1, roughness: 0.25 });
  const lensMat = phys({ color: 0x050510, metalness: 0.2, roughness: 0.02, clearcoat: 1, clearcoatRoughness: 0, iridescence: 0.8, iridescenceIOR: 1.6 });
  const irisMat = new THREE.MeshBasicMaterial({ color: 0x2a3cff });
  const cyl = (r, h) => {
    const g = new THREE.CylinderGeometry(r, r, h, 48);
    g.rotateX(Math.PI / 2);
    return g;
  };
  [[-0.62, 0.62], [-0.62, -0.62], [0.66, 0.0]].forEach(([dx, dy]) => {
    add(cam, cyl(0.6, 0.34), ringMat, BX + dx, BY + dy, -0.16);
    add(cam, cyl(0.46, 0.36), lensMat, BX + dx, BY + dy, -0.17);
    const iris = add(cam, new THREE.CircleGeometry(0.12, 24), irisMat, BX + dx, BY + dy, -0.36);
    iris.rotation.y = Math.PI;
  });
  add(cam, cyl(0.17, 0.2), new THREE.MeshBasicMaterial({ color: 0xffe9b0 }), BX + 0.7, BY + 0.95, -0.12);
  add(cam, cyl(0.15, 0.2), phys({ color: 0x111111, roughness: 0.1 }), BX + 0.7, BY - 0.95, -0.12);

  // 2 · Battery
  const bat = addPart(2, -0.14, "BATTERY");
  const batTex = canvasTex(256, 512, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, "#4a4a4a");
    g.addColorStop(0.5, "#202020");
    g.addColorStop(1, "#383838");
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.strokeStyle = "rgba(245,197,66,.6)";
    c.lineWidth = 4;
    c.strokeRect(18, 18, w - 36, h - 36);
    c.fillStyle = "#bbb";
    c.textAlign = "center";
    c.font = "600 20px Poppins, sans-serif";
    c.fillText("LI-ION CELL", w / 2, h / 2 - 50);
    c.fillStyle = "#fff";
    c.font = "800 34px Orbitron, sans-serif";
    c.fillText("4,000", w / 2, h / 2);
    c.font = "700 22px Orbitron, sans-serif";
    c.fillText("mAh", w / 2, h / 2 + 32);
    c.fillStyle = "#f5c542";
    c.font = "600 14px Poppins, sans-serif";
    c.fillText("THE MOBILE XPRESS", w / 2, h - 50);
  });
  const batGeo = slab(rr(4.3, 8.4, 0.45), 0.32, 0.03);
  add(bat, batGeo, phys({ color: 0x2c2c2c, metalness: 0.6, roughness: 0.35 }), -0.85, -2.35, 0);
  add(bat, flatUV(new THREE.PlaneGeometry(4.1, 8.2), 4.1, 8.2), new THREE.MeshStandardMaterial({ map: batTex, roughness: 0.5 }), -0.85, -2.35, 0.2);
  add(bat, new THREE.BoxGeometry(1.1, 0.35, 0.06), phys({ color: 0xc98a1b, metalness: 0.6, roughness: 0.4 }), 1.75, -1.2, 0.17);

  // 3 · Logic board (L-shaped PCB + chips)
  const board = addPart(3, -0.02, "LOGIC BOARD");
  const pcb = new THREE.Shape();
  const L = -W / 2 + 0.4, Rr = W / 2 - 0.4, T = H / 2 - 0.4, mid = 2.05, sx = 1.55, Bt = -H / 2 + 0.7;
  pcb.moveTo(L, T);
  pcb.lineTo(Rr, T);
  pcb.lineTo(Rr, Bt);
  pcb.lineTo(sx, Bt);
  pcb.lineTo(sx, mid);
  pcb.lineTo(L, mid);
  pcb.lineTo(L, T);
  const boardTex = canvasTex(512, 1024, (c, w, h) => {
    c.fillStyle = "#08301f";
    c.fillRect(0, 0, w, h);
    c.strokeStyle = "rgba(245,197,66,.55)";
    c.lineWidth = 2;
    for (let i = 0; i < 140; i++) {
      let x = Math.random() * w, y = Math.random() * h;
      c.beginPath();
      c.moveTo(x, y);
      for (let k = 0; k < 4; k++) {
        if (k % 2) x += (Math.random() - 0.5) * 160;
        else y += (Math.random() - 0.5) * 160;
        c.lineTo(x, y);
      }
      c.stroke();
      c.fillStyle = "#f5c542";
      c.beginPath();
      c.arc(x, y, 3, 0, 7);
      c.fill();
    }
  });
  boardTex.repeat.set(1 / W, 1 / H);
  boardTex.offset.set(0.5, 0.5);
  add(board, slab(pcb, 0.08, 0.01), phys({ map: boardTex, roughness: 0.5, metalness: 0.2, clearcoat: 0.4 }));
  const chipTex = canvasTex(256, 256, (c, w, h) => {
    c.fillStyle = "#0d0d0d";
    c.fillRect(0, 0, w, h);
    c.strokeStyle = "#f5c542";
    c.lineWidth = 6;
    c.strokeRect(10, 10, w - 20, h - 20);
    c.fillStyle = "#f5c542";
    c.textAlign = "center";
    c.font = "800 44px Orbitron, sans-serif";
    c.fillText("XPRESS", w / 2, h / 2);
    c.font = "600 30px Orbitron, sans-serif";
    c.fillText("X1 PRO", w / 2, h / 2 + 46);
  });
  const chipMat = phys({ color: 0x151515, metalness: 0.5, roughness: 0.3 });
  const chipTop = new THREE.MeshStandardMaterial({ map: chipTex, roughness: 0.35, metalness: 0.3 });
  const chip = (w, h, x, y, top) => {
    add(board, new THREE.BoxGeometry(w, h, 0.18), chipMat, x, y, 0.13);
    if (top) add(board, flatUV(new THREE.PlaneGeometry(w * 0.96, h * 0.96), w, h), top, x, y, 0.225);
  };
  chip(1.7, 1.7, 0.7, 4.6, chipTop);
  chip(1.2, 0.8, -1.9, 5.2);
  chip(1.0, 1.3, -1.9, 3.3);
  chip(0.9, 1.3, 2.55, 0.9);
  chip(0.9, 1.6, 2.55, -1.6);
  chip(0.7, 0.7, 2.55, -4.0);
  add(board, new THREE.BoxGeometry(2.2, 1.0, 0.25), phys({ color: 0xb8b8b8, metalness: 1, roughness: 0.3 }), 2.0, 6.25, 0.16);
  const capGeo = new THREE.BoxGeometry(0.12, 0.22, 0.09);
  const capMat = phys({ color: 0xc98a1b, metalness: 0.7, roughness: 0.35 });
  const caps = new THREE.InstancedMesh(capGeo, capMat, 90);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 90; i++) {
    const onStrip = Math.random() < 0.5;
    dummy.position.set(onStrip ? sx + 0.2 + Math.random() * (Rr - sx - 0.4) : L + 0.2 + Math.random() * (Rr - L - 0.4), onStrip ? Bt + 0.3 + Math.random() * (mid - Bt) : mid + 0.2 + Math.random() * (T - mid - 0.4), 0.09);
    dummy.rotation.z = Math.random() < 0.5 ? 0 : Math.PI / 2;
    dummy.updateMatrix();
    caps.setMatrixAt(i, dummy.matrix);
  }
  board.add(caps);
  capMat.userData.baseOpacity = 1;
  board.userData.mats.push(capMat);

  // 4 · Frame (metal band, buttons, port, speaker grills)
  const frame = addPart(4, 0, "FRAME · PORT");
  const ring = rr(W, H, R);
  ring.holes.push(rr(W - 0.32, H - 0.32, R - 0.16));
  const metal = phys({ color: 0xd9ab4e, metalness: 1, roughness: 0.22, clearcoat: 0.6, clearcoatRoughness: 0.15 });
  add(frame, slab(ring, D - 0.12, 0.06), metal);
  const btn = (h, y, side) => add(frame, new THREE.BoxGeometry(0.14, h, 0.32), metal, side * (W / 2 + 0.06), y, 0);
  btn(2.1, 2.2, 1);
  btn(1.3, 3.4, -1);
  btn(1.3, 1.8, -1);
  btn(0.65, 5.0, -1);
  const dark = new THREE.MeshBasicMaterial({ color: 0x050505 });
  add(frame, new THREE.BoxGeometry(1.05, 0.2, 0.26), dark, 0, -H / 2 + 0.02, 0);
  [-1, 1].forEach((s) => {
    for (let k = 0; k < 6; k++) add(frame, new THREE.BoxGeometry(0.09, 0.2, 0.09), dark, s * (1.0 + k * 0.22), -H / 2 + 0.02, 0);
  });

  // 5 · Display (OLED panel with live wallpaper)
  const disp = addPart(5, 0.29, "DISPLAY");
  add(disp, slab(rr(W - 0.3, H - 0.3, R - 0.15), 0.06, 0.005), phys({ color: 0x0a0a0a, metalness: 0.3, roughness: 0.5 }));
  let screenStatus = "damaged";
  const now = new Date();
  const timeStr = `${now.getHours() % 12 || 12}:${String(now.getMinutes()).padStart(2, "0")}`;
  const drawScreen = (c, w, h) => {
    c.fillStyle = "#030303";
    c.fillRect(0, 0, w, h);
    let g = c.createRadialGradient(w / 2, h * 0.38, 10, w / 2, h * 0.38, w * 0.8);
    g.addColorStop(0, "rgba(245,197,66,.45)");
    g.addColorStop(1, "rgba(245,197,66,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    g = c.createRadialGradient(w * 0.25, h * 0.88, 10, w * 0.25, h * 0.88, w * 0.7);
    g.addColorStop(0, "rgba(255,42,42,.4)");
    g.addColorStop(1, "rgba(255,42,42,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.fillStyle = "#fff";
    c.font = "600 26px Poppins, sans-serif";
    c.textAlign = "left";
    c.fillText(timeStr, 52, 58);
    c.textAlign = "right";
    c.fillText("5G ▮▮▮", w - 48, 58);
    c.fillStyle = "#000";
    c.beginPath();
    c.roundRect(w / 2 - 92, 22, 184, 52, 26);
    c.fill();
    if (logoImg.naturalWidth) {
      c.save();
      c.shadowColor = "rgba(245,197,66,.8)";
      c.shadowBlur = 50;
      c.beginPath();
      c.arc(w / 2, h * 0.36, 150, 0, Math.PI * 2);
      c.clip();
      c.drawImage(logoImg, w / 2 - 150, h * 0.36 - 150, 300, 300);
      c.restore();
    }
    c.textAlign = "center";
    c.fillStyle = "#fff";
    c.shadowColor = "rgba(245,197,66,.8)";
    c.shadowBlur = 24;
    c.font = "900 78px Orbitron, sans-serif";
    c.fillText("XPRESS", w / 2, h * 0.64);
    c.shadowBlur = 0;
    c.fillStyle = "#f5c542";
    c.font = "600 22px Orbitron, sans-serif";
    c.fillText("MOBILE REPAIR EXPERT", w / 2, h * 0.69);
    const st = { damaged: ["⚠ SCREEN DAMAGED", "rgba(255,42,42,.25)", "#ff8a8a"], repair: ["🔧 REPAIRING…", "rgba(245,197,66,.2)", "#ffd978"], fixed: ["✓ FIXED · READY", "rgba(43,255,122,.18)", "#7dffad"] }[screenStatus];
    c.font = "700 24px Orbitron, sans-serif";
    const tw = c.measureText(st[0]).width + 60;
    c.fillStyle = st[1];
    c.strokeStyle = st[2];
    c.lineWidth = 2;
    c.beginPath();
    c.roundRect(w / 2 - tw / 2, h * 0.84, tw, 58, 29);
    c.fill();
    c.stroke();
    c.fillStyle = st[2];
    c.fillText(st[0], w / 2, h * 0.84 + 38);
    c.fillStyle = "rgba(255,255,255,.75)";
    c.beginPath();
    c.roundRect(w / 2 - 110, h - 34, 220, 9, 5);
    c.fill();
  };
  const SW = W - 0.42, SH = H - 0.42;
  const screenTex = canvasTex(640, Math.round((640 * SH) / SW), drawScreen);
  const screenMat = new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false });
  add(disp, flatUV(new THREE.ShapeGeometry(rr(SW, SH, R - 0.2), 32), SW, SH), screenMat, 0, 0, 0.036);

  // 6 · Front glass + crack
  const glass = addPart(6, 0.37, "FRONT GLASS");
  add(glass, slab(rr(W - 0.08, H - 0.08, R - 0.04), 0.04, 0.015), phys({ color: 0xffffff, metalness: 0, roughness: 0.03, transparent: true, opacity: 0.14, clearcoat: 1, clearcoatRoughness: 0, envMapIntensity: 2.2 }));
  const crackTex = canvasTex(640, Math.round((640 * SH) / SW), (c, w, h) => {
    c.clearRect(0, 0, w, h);
    const cx = w * 0.64, cy = h * 0.36;
    c.strokeStyle = "rgba(255,255,255,.85)";
    c.lineCap = "round";
    for (let i = 0; i < 16; i++) {
      let a = (i / 16) * Math.PI * 2 + Math.random() * 0.3, x = cx, y = cy;
      c.lineWidth = 2.2;
      c.beginPath();
      c.moveTo(x, y);
      const len = 120 + Math.random() * 520;
      for (let d = 0; d < len; d += 30) {
        a += (Math.random() - 0.5) * 0.35;
        x += Math.cos(a) * 30;
        y += Math.sin(a) * 30;
        c.lineTo(x, y);
        if (Math.random() < 0.12) {
          c.moveTo(x, y);
          c.lineTo(x + Math.cos(a + 0.9) * 60, y + Math.sin(a + 0.9) * 60);
          c.moveTo(x, y);
        }
      }
      c.stroke();
    }
    [40, 85, 140].forEach((r) => {
      c.lineWidth = 1.4;
      c.beginPath();
      for (let k = 0; k <= 18; k++) {
        const a = (k / 18) * Math.PI * 2, rr2 = r + (Math.random() - 0.5) * 18;
        c[k ? "lineTo" : "moveTo"](cx + Math.cos(a) * rr2, cy + Math.sin(a) * rr2);
      }
      c.stroke();
    });
    const g = c.createRadialGradient(cx, cy, 0, cx, cy, 34);
    g.addColorStop(0, "rgba(255,255,255,.95)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = g;
    c.fillRect(cx - 40, cy - 40, 80, 80);
  });
  const crackMat = new THREE.MeshBasicMaterial({ map: crackTex, transparent: true, depthWrite: false, toneMapped: false });
  add(glass, flatUV(new THREE.ShapeGeometry(rr(SW, SH, R - 0.2), 32), SW, SH), crackMat, 0, 0, 0.04);

  // Soft ground glow
  const glowTex = canvasTex(256, 256, (c, w, h) => {
    const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, "rgba(245,197,66,.35)");
    g.addColorStop(1, "rgba(245,197,66,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  });
  const glowPlane = new THREE.Mesh(new THREE.PlaneGeometry(26, 26), new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false }));
  glowPlane.position.z = -6;
  rig.add(glowPlane);

  // ---------- 3D callout labels ----------
  const sticky = canvas.parentElement;
  const labels = parts.map((p) => {
    const el = document.createElement("div");
    el.className = "p3-lbl";
    el.textContent = p.userData.label;
    sticky.appendChild(el);
    return el;
  });
  const anchor = new THREE.Vector3();

  // ---------- Sizing ----------
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  addEventListener("resize", resize);
  resize();

  const lerp = (a, b, t) => a + (b - a) * t;
  const gold = new THREE.Color(0xf5c542);

  window.XP3D.render = function (s) {
    const vw = canvas.clientWidth, vh = canvas.clientHeight;
    if (!vw || !vh) return;
    if (canvas.width !== Math.round(vw * renderer.getPixelRatio()) || canvas.height !== Math.round(vh * renderer.getPixelRatio())) resize();
    const k = worldH / vh;
    const worldW = worldH * (vw / vh);
    const mobile = vw < 900;

    // Placement
    let sc, xPx, yPx;
    if (mobile) {
      const scFront = Math.min(1, worldW / 10, worldH / 24);
      const scExp = Math.min(1, worldW / 15.5, (worldH * 0.62) / 19);
      sc = lerp(scFront, scExp, s.iso);
      const ref = document.getElementById(s.p > 0.5 ? "xpOutro" : "xpIntro").getBoundingClientRect();
      const halfPx = ((H / 2) * sc) / k;
      const yFront = Math.max(ref.bottom + halfPx + 18, vh * 0.5);
      yPx = lerp(yFront, vh * 0.34, s.iso);
      xPx = vw / 2;
    } else {
      sc = Math.min(1.05, worldH / 19.5) * lerp(1, 0.94, s.exp);
      xPx = vw * 0.68;
      yPx = vh * 0.5;
    }
    rig.position.set((xPx - vw / 2) * k, (vh / 2 - yPx) * k, 0);
    rig.scale.setScalar(sc);

    // Pose: spin to show the back, then lay flat in an isometric view
    const t = s.time;
    phone.rotation.x = -s.iso * 0.98 + (1 - s.iso) * (s.cmy * 0.35);
    phone.rotation.y = (1 - s.iso) * (s.cmx * 0.7 + Math.sin(t * 0.8) * 0.14) + Math.PI * 2 * (s.inA + s.outA);
    phone.rotation.z = -s.iso * 0.62 + s.iso * Math.sin(t * 0.6) * 0.05;
    phone.position.y = Math.sin(t * 1.3) * 0.18;
    glowPlane.material.opacity = lerp(0.6, 1, s.exp);

    // Parts
    parts.forEach((p, i) => {
      const u = p.userData;
      const isActive = i === s.activeLayer;
      u.lift += ((isActive ? 1 : 0) - u.lift) * 0.12;
      u.op += ((s.activeLayer >= 0 && !isActive ? 0.16 : 1) - u.op) * 0.12;
      u.glow += ((isActive ? 1 : 0) - u.glow) * 0.1;
      p.position.z = u.baseZ + (i - 3) * 2.0 * s.exp + u.lift * 1.3 * s.exp;
      u.mats.forEach((m) => {
        const o = m.userData.baseOpacity * u.op;
        const tr = m.userData.baseTransparent || o < 0.995;
        if (m.transparent !== tr) {
          m.transparent = tr;
          m.needsUpdate = true;
        }
        m.opacity = o;
        if (m.emissive) {
          m.emissive.copy(gold);
          m.emissiveIntensity = u.glow * (0.12 + 0.08 * Math.sin(t * 4));
        }
      });
    });
    crackMat.opacity = s.crack * parts[6].userData.op;

    const st = s.fixed ? "fixed" : s.crack > 0.5 ? "damaged" : "repair";
    if (st !== screenStatus) {
      screenStatus = st;
      screenTex.userData.redraw(drawScreen);
    }

    renderer.render(scene, camera);

    // Labels
    const showLbl = !mobile && s.exp > 0.6;
    parts.forEach((p, i) => {
      const el = labels[i];
      if (!showLbl) {
        el.style.opacity = 0;
        return;
      }
      anchor.set(W / 2 + 0.3, i === 1 ? BY : i === 2 ? -2.35 : 0, 0);
      p.localToWorld(anchor);
      anchor.project(camera);
      el.style.transform = `translate(${(anchor.x * 0.5 + 0.5) * vw}px, ${(-anchor.y * 0.5 + 0.5) * vh}px)`;
      el.style.opacity = s.activeLayer < 0 ? 0.6 : i === s.activeLayer ? 1 : 0.12;
      el.classList.toggle("on", i === s.activeLayer);
    });
  };

  window.XP3D.ready = true;
  document.body.classList.add("has3d");
})();
