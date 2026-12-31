// Real iPhone 12 teardown model (Three.js + glTF), scrubbed by scroll.
// Model: "iPhone 12 Teardown" by Peter_D (Sketchfab), CC BY 4.0.
window.XP3D = { ready: false, render() {} };

// Device tier: "lite" = CSS phone only, "mid" = lighter model + on-demand rendering, "high" = full quality.
// Override with ?quality=lite|mid|high (add &perf=off to disable the auto-downgrade guard).
window.XP_TIER = (function detectTier() {
  const params = new URLSearchParams(location.search);
  const q = params.get("quality");
  if (q === "lite" || q === "mid" || q === "high") return q;
  const n = navigator, conn = n.connection || {};
  const iOS = /iP(hone|ad|od)/.test(n.userAgent) || (n.platform === "MacIntel" && n.maxTouchPoints > 1);
  // Only truly weak devices skip 3D; everything else tries it and the FPS guard downgrades if needed
  if (conn.saveData || /(^|-)2g$/.test(conn.effectiveType || "")) return "lite";
  const mem = n.deviceMemory, cores = n.hardwareConcurrency;
  const touch = matchMedia("(pointer: coarse)").matches;
  if (touch && !iOS && ((mem && mem <= 2) || (cores && cores <= 2))) return "lite";
  try {
    const gl = document.createElement("canvas").getContext("webgl");
    if (!gl) return "lite";
    const dbg = gl.getExtension("WEBGL_debug_renderer_info");
    const gpu = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : "";
    const lose = gl.getExtension("WEBGL_lose_context");
    if (lose) lose.loseContext();
    if (/Mali-(4|T[678])|Adreno \(TM\) ([34]\d\d|50\d)|PowerVR SGX|SwiftShader|llvmpipe/i.test(gpu)) return "lite";
  } catch (e) {
    return "lite";
  }
  if (touch || (mem && mem <= 4) || (cores && cores <= 4)) return "mid";
  return "high";
})();
document.documentElement.classList.add("perf-" + window.XP_TIER);

(async function initPhone3D() {
  const TIER = window.XP_TIER;
  if (TIER === "lite" || location.protocol === "file:") return;
  const HIGH = TIER === "high";
  const GUARD = new URLSearchParams(location.search).get("perf") !== "off";

  // Let the page paint first, then pull in the 3D engine + model.
  if (document.readyState !== "complete") await new Promise((r) => addEventListener("load", r, { once: true }));

  let THREE, GLTFLoader, MeshoptDecoder, mergeGeometries;
  try {
    [THREE, { GLTFLoader }, { MeshoptDecoder }, { mergeGeometries }] = await Promise.all([
      import("three"),
      import("three/addons/loaders/GLTFLoader.js"),
      import("three/addons/libs/meshopt_decoder.module.js"),
      import("three/addons/utils/BufferGeometryUtils.js"),
    ]);
  } catch (e) {
    console.warn("3D engine unavailable, using CSS phone", e);
    return;
  }

  const canvas = document.getElementById("xp3d");
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  } catch (e) {
    return;
  }
  // Sharp rendering: full retina on capable devices, the FPS guard drops it if a device struggles
  let pixelRatio = Math.min(devicePixelRatio, HIGH ? 2 : 1.75);
  // Theme follows <html class="light|dark">; XP3D.setTheme() re-lights the scene when toggled
  let LIGHT = document.documentElement.classList.contains("light");
  renderer.setPixelRatio(pixelRatio);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;

  const scene = new THREE.Scene();
  const DIST = 70;
  const camera = new THREE.PerspectiveCamera(21, 1, 35, 120);
  camera.position.set(0, 0, DIST);
  const worldH = 2 * DIST * Math.tan(THREE.MathUtils.degToRad(10.5));

  // Studio environment for realistic metal/glass reflections
  const envTex = {};
  function makeEnv(light) {
    if (envTex[light]) return envTex[light];
    const s = new THREE.Scene();
    const room = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: light ? 0x9a9aa0 : 0x2c2a26, side: THREE.BackSide }));
    room.scale.setScalar(30);
    s.add(room);
    const panel = (c, i, p, sc) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide }));
      m.position.set(...p);
      m.scale.set(...sc);
      m.lookAt(0, 0, 0);
      s.add(m);
    };
    // Light = neutral white studio softboxes; dark = gold/red brand rim lights
    panel(0xffffff, 6, [0, 10, 6], [14, 3, 1]);
    panel(light ? 0xffffff : 0xffd27a, 4, [-11, 3, 4], [3, 12, 1]);
    panel(light ? 0xf2f2f2 : 0xff3b3b, 3, [11, -3, -2], [3, 12, 1]);
    panel(0xffffff, 2.2, [0, 0, 13], [8, 8, 1]);
    panel(light ? 0xffffff : 0xffe2a0, 2.5, [6, -10, 6], [10, 2, 1]);
    const pm = new THREE.PMREMGenerator(renderer);
    envTex[light] = pm.fromScene(s, 0.035).texture;
    pm.dispose();
    return envTex[light];
  }
  const hemi = new THREE.HemisphereLight(0xfff1d6, 0x150a00, 0.7);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xffffff, 2.0);
  key.position.set(6, 10, 14);
  scene.add(key);
  // Soft fill from the viewer's side so faces pointing at the camera never go black
  const fill = new THREE.DirectionalLight(0xffffff, 1.4);
  fill.position.set(0, -2, 20);
  scene.add(fill);
  const goldL = new THREE.PointLight(0xf5c542, 140, 80);
  goldL.position.set(-14, 8, 12);
  scene.add(goldL);
  const redL = new THREE.PointLight(0xff2a2a, 100, 80);
  redL.position.set(14, -10, 8);
  scene.add(redL);
  let glowPlane = null;
  function applyTheme() {
    scene.environment = makeEnv(LIGHT);
    goldL.color.set(LIGHT ? 0xffffff : 0xf5c542);
    goldL.intensity = LIGHT ? 90 : 140;
    redL.color.set(LIGHT ? 0xfff4e6 : 0xff2a2a);
    redL.intensity = LIGHT ? 60 : 100;
    if (glowPlane) glowPlane.visible = !LIGHT;
    // Bright, soft product-photo light so dark parts (PCB, battery) show their detail
    renderer.toneMappingExposure = LIGHT ? 1.3 : 1.2;
    hemi.color.set(LIGHT ? 0xffffff : 0xfff1d6);
    hemi.groundColor.set(LIGHT ? 0xb0b0b8 : 0x3a3020);
    hemi.intensity = LIGHT ? 1.8 : 1.2;
    key.intensity = LIGHT ? 2.8 : 2.4;
    fill.intensity = LIGHT ? 1.6 : 1.3;
  }
  applyTheme();

  // ---------- Load model ----------
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  let gltf;
  try {
    gltf = await loader.loadAsync(HIGH ? "models/iphone12.glb" : "models/iphone12-mobile.glb");
  } catch (e) {
    console.warn("Model failed to load, using CSS phone", e);
    renderer.dispose();
    return;
  }

  const model = gltf.scene;
  const mixer = new THREE.AnimationMixer(model);
  const clip = gltf.animations[0];
  const action = mixer.clipAction(clip);
  action.play();
  const DUR = clip.duration;
  const setAnim = (t) => {
    action.time = Math.max(0, Math.min(t, DUR - 0.001));
    mixer.update(0);
  };

  // Materials: drop the costly transmission pass everywhere, clearcoat only on high tier
  model.traverse((o) => {
    if (!o.isMesh) return;
    o.frustumCulled = false;
    const m = o.material;
    if (m.transmission) {
      m.transmission = 0;
      m.transparent = m.opacity < 1;
    }
    if (!HIGH && "clearcoat" in m) m.clearcoat = 0;
  });

  // Branded lock screen on the real display mesh
  const logoImg = new Image();
  await new Promise((res) => {
    logoImg.onload = logoImg.onerror = res;
    logoImg.src = window.XP_LOGO || "the-mobile-xpress-logo.jpg";
  });
  let screenMat = null;
  model.traverse((o) => {
    if (o.isMesh && o.material.name === "mat_screen") screenMat = o.material;
  });
  let screenTex = null, screenStatus = "damaged";
  const crackSeed = Array.from({ length: 400 }, Math.random);
  function drawScreen(c, w, h) {
    let r = 0;
    const rnd = () => crackSeed[r++ % crackSeed.length];
    c.fillStyle = "#030303";
    c.fillRect(0, 0, w, h);
    let g = c.createRadialGradient(w / 2, h * 0.38, 10, w / 2, h * 0.38, w * 0.85);
    g.addColorStop(0, "rgba(245,197,66,.5)");
    g.addColorStop(1, "rgba(245,197,66,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    g = c.createRadialGradient(w * 0.25, h * 0.9, 10, w * 0.25, h * 0.9, w * 0.75);
    g.addColorStop(0, "rgba(255,42,42,.45)");
    g.addColorStop(1, "rgba(255,42,42,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    const u = w / 640;
    if (logoImg.naturalWidth) {
      c.save();
      c.beginPath();
      c.arc(w / 2, h * 0.36, 150 * u, 0, Math.PI * 2);
      c.clip();
      c.drawImage(logoImg, w / 2 - 150 * u, h * 0.36 - 150 * u, 300 * u, 300 * u);
      c.restore();
    }
    c.textAlign = "center";
    c.fillStyle = "#fff";
    c.shadowColor = "rgba(245,197,66,.8)";
    c.shadowBlur = 24 * u;
    c.font = `900 ${78 * u}px Orbitron, sans-serif`;
    c.fillText("XPRESS", w / 2, h * 0.64);
    c.shadowBlur = 0;
    c.fillStyle = "#f5c542";
    c.font = `600 ${22 * u}px Orbitron, sans-serif`;
    c.fillText("MOBILE REPAIR EXPERT", w / 2, h * 0.69);
    const st = { damaged: ["⚠ SCREEN DAMAGED", "rgba(255,42,42,.25)", "#ff8a8a"], repair: ["🔧 REPAIRING…", "rgba(245,197,66,.2)", "#ffd978"], fixed: ["✓ FIXED · READY", "rgba(43,255,122,.18)", "#7dffad"] }[screenStatus];
    c.font = `700 ${24 * u}px Orbitron, sans-serif`;
    const tw = c.measureText(st[0]).width + 60 * u;
    c.fillStyle = st[1];
    c.strokeStyle = st[2];
    c.lineWidth = 2 * u;
    c.beginPath();
    c.roundRect(w / 2 - tw / 2, h * 0.84, tw, 58 * u, 29 * u);
    c.fill();
    c.stroke();
    c.fillStyle = st[2];
    c.fillText(st[0], w / 2, h * 0.84 + 38 * u);
    if (screenStatus === "damaged") {
      const cx = w * 0.64, cy = h * 0.36;
      c.strokeStyle = "rgba(255,255,255,.8)";
      c.lineCap = "round";
      for (let i = 0; i < 16; i++) {
        let a = (i / 16) * Math.PI * 2 + rnd() * 0.3, x = cx, y = cy;
        c.lineWidth = 2.2 * u;
        c.beginPath();
        c.moveTo(x, y);
        const len = (120 + rnd() * 520) * u;
        for (let d = 0; d < len; d += 30 * u) {
          a += (rnd() - 0.5) * 0.35;
          x += Math.cos(a) * 30 * u;
          y += Math.sin(a) * 30 * u;
          c.lineTo(x, y);
        }
        c.stroke();
      }
      const ig = c.createRadialGradient(cx, cy, 0, cx, cy, 34 * u);
      ig.addColorStop(0, "rgba(255,255,255,.95)");
      ig.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = ig;
      c.fillRect(cx - 40 * u, cy - 40 * u, 80 * u, 80 * u);
    }
  }
  if (screenMat && screenMat.map) {
    // The display mesh samples the left half of a square texture, top-to-bottom flipped:
    // draw a portrait canvas and map it with uv' = (2u, 1 - v).
    const cw = HIGH ? 1024 : 720;
    const cv = document.createElement("canvas");
    cv.width = cw;
    cv.height = Math.round(cw / 0.46);
    const ctx = cv.getContext("2d");
    if (document.fonts && document.fonts.ready) await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1500))]);
    drawScreen(ctx, cv.width, cv.height);
    screenTex = new THREE.CanvasTexture(cv);
    screenTex.colorSpace = THREE.SRGBColorSpace;
    screenTex.flipY = false;
    screenTex.repeat.set(2, -1);
    screenTex.offset.set(0, 1);
    screenTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    screenTex.userData.redraw = () => {
      drawScreen(ctx, cv.width, cv.height);
      screenTex.needsUpdate = true;
    };
    screenMat.map = null;
    screenMat.dispose();
    const litScreen = new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 });
    litScreen.name = "mat_screen";
    model.traverse((o) => {
      if (o.isMesh && o.material === screenMat) o.material = litScreen;
    });
    screenMat = litScreen;
  }

  // Brand colours: gold stainless frame + glossy black back glass
  model.traverse((o) => {
    if (!o.isMesh) return;
    const m = o.material;
    if (m.name === "mat_color_housing") {
      m.color.set(0xd9ae5a);
      m.metalness = 1;
      m.roughness = 0.22;
    } else if (m.name === "mat_glass") {
      // Cover glass is coplanar with the display: keep it a faint clear reflection only
      m.map = null;
      m.color.set(0xffffff);
      m.transparent = true;
      m.opacity = 0.035;
      m.depthWrite = false;
      m.metalness = 0;
      m.roughness = 0.05;
      m.needsUpdate = true;
      o.renderOrder = 2;
    } else if (m.name === "mat_color_plastic") {
      m.color.set(0x1c1a17);
    } else if (m.name === "mat_color_body") {
      // Solid glossy back glass (the original relied on transmission, which we disable for speed)
      m.color.set(0x15130f);
      m.map = null;
      m.transparent = false;
      m.opacity = 1;
      m.depthWrite = true;
      m.metalness = 0.35;
      m.roughness = 0.08;
      m.envMapIntensity = 1.6;
      if ("clearcoat" in m) {
        m.clearcoat = 1;
        m.clearcoatRoughness = 0.03;
      }
      m.needsUpdate = true;
    }
  });

  // ---------- Orientation: long axis → Y, screen faces camera (+Z), cameras at top ----------
  setAnim(0);
  model.updateMatrixWorld(true);
  const box0 = new THREE.Box3().setFromObject(model);
  const size0 = box0.getSize(new THREE.Vector3()), c0 = box0.getCenter(new THREE.Vector3());
  const dims = [size0.x, size0.y, size0.z];
  const longA = dims.indexOf(Math.max(...dims)), thinA = dims.indexOf(Math.min(...dims));
  const axisVec = (i) => new THREE.Vector3(i === 0 ? 1 : 0, i === 1 ? 1 : 0, i === 2 ? 1 : 0);
  const centerOf = (name) => {
    const n = model.getObjectByName(name);
    return n ? new THREE.Box3().setFromObject(n).getCenter(new THREE.Vector3()) : c0.clone();
  };
  const fpC = centerOf("front_panel"), camC = centerOf("back_cam");
  const Y = axisVec(longA).multiplyScalar(Math.sign(camC.getComponent(longA) - c0.getComponent(longA)) || 1);
  const backSide = Math.sign(camC.getComponent(thinA) - c0.getComponent(thinA)) || 1;
  const Z = axisVec(thinA).multiplyScalar(-backSide);
  void fpC;
  const X = new THREE.Vector3().crossVectors(Y, Z);
  const orient = new THREE.Group();
  orient.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z).transpose());
  orient.add(model);
  const H = 14.7;
  const fit = new THREE.Group();
  fit.add(orient);
  const s0 = H / size0.getComponent(longA);
  fit.scale.setScalar(s0);
  orient.position.copy(c0).applyQuaternion(orient.quaternion).multiplyScalar(-1);

  const rig = new THREE.Group();
  const phone = new THREE.Group();
  phone.add(fit);
  rig.add(phone);
  scene.add(rig);

  // ---------- Clean layered explode (instead of the clip's sideways teardown) ----------
  // Layers from back (0) to front (6); every real part is lifted straight along the phone's thickness.
  const LAYER_OF = {
    back_cover: 0,
    wireless_charge: 1, magnets: 1, backplate: 1,
    battery: 3, taptick: 3, speaker: 3, speaker_cover: 3, charging_cable: 3, charging_port: 3, mic: 3, simholder: 3, simholder_box: 3,
    motherboard: 4, wifi_antenn: 4, antenn: 4, back_cam: 4, flashlight: 4, flashlight_dummy: 4, front_cam: 4, front_sensor: 4, front_cam_bracket: 4, inside_cam_holder: 4,
    motherboard_cover: 5, back_cam_cover: 5, cover: 5, cover_flex_cables: 5, motherboard_cables_cover: 5, simholder_cable_cover: 5,
    front_panel: 6,
  };
  // Repair-card membership: which card (if any) each named part belongs to
  const cardOf = {};
  (window.XP3D.parts || []).forEach((p, i) => p.nodes.forEach((n) => (cardOf[n] = i)));
  const rawUnits = [];
  (function collect(o) {
    for (const c of o.children) {
      if (c.name in LAYER_OF || c.name in cardOf) rawUnits.push({ o: c, layer: LAYER_OF[c.name] ?? 2, card: cardOf[c.name] ?? -1 });
      else if (c.isMesh) rawUnits.push({ o: c, layer: /screw/i.test(c.name + (c.parent ? c.parent.name : "")) ? 5 : 2, card: -1 });
      else collect(c);
    }
  })(model);

  // ---------- Performance: merge ~160 meshes into a few per (layer, card) bucket, grouped by material ----------
  phone.updateMatrixWorld(true);
  const invPhone0 = new THREE.Matrix4().copy(phone.matrixWorld).invert();
  const KEEP = ["position", "normal", "uv", "uv1"];
  function prepGeo(mesh) {
    const src = mesh.geometry, g = new THREE.BufferGeometry();
    for (const name of KEEP) {
      const a = src.attributes[name];
      if (!a) continue;
      const n = a.itemSize, arr = new Float32Array(a.count * n);
      const get = [a.getX, a.getY, a.getZ, a.getW];
      for (let i = 0; i < a.count; i++) for (let j = 0; j < n; j++) arr[i * n + j] = get[j].call(a, i);
      g.setAttribute(name, new THREE.BufferAttribute(arr, n));
    }
    const count = g.attributes.position.count;
    let idx = src.index ? Array.from(src.index.array) : Array.from({ length: count }, (_, i) => i);
    const mtx = new THREE.Matrix4().multiplyMatrices(invPhone0, mesh.matrixWorld);
    if (mtx.determinant() < 0) for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
    g.setIndex(idx);
    g.applyMatrix4(mtx);
    return g;
  }
  const buckets = new Map();
  rawUnits.forEach((u) => {
    const key = u.layer + "|" + u.card;
    if (!buckets.has(key)) buckets.set(key, { layer: u.layer, card: u.card, names: new Set(), groups: new Map() });
    const b = buckets.get(key);
    b.names.add(u.o.name);
    u.o.traverse((m) => {
      if (!m.isMesh) return;
      const g = prepGeo(m);
      const sig = m.material.uuid + "|" + Object.keys(g.attributes).sort().join();
      if (!b.groups.has(sig)) b.groups.set(sig, { mat: m.material, geos: [], ro: 0 });
      const grp = b.groups.get(sig);
      grp.geos.push(g);
      grp.ro = Math.max(grp.ro, m.renderOrder);
    });
  });
  phone.remove(fit);
  model.traverse((o) => o.isMesh && o.geometry.dispose());

  const units = [];
  buckets.forEach((b) => {
    const grp = new THREE.Group();
    const mats = [];
    b.groups.forEach(({ mat, geos, ro }) => {
      const merged = geos.length > 1 ? mergeGeometries(geos, false) : geos[0];
      const list = merged ? [merged] : geos;
      const m = mat.name === "mat_screen" ? mat : mat.clone();
      m.userData.base = { col: m.color.clone(), env: m.envMapIntensity ?? 1 };
      mats.push(m);
      list.forEach((geo) => {
        const mesh = new THREE.Mesh(geo, m);
        mesh.renderOrder = ro;
        mesh.frustumCulled = false;
        grp.add(mesh);
      });
      if (merged && geos.length > 1) geos.forEach((g) => g.dispose());
    });
    phone.add(grp);
    units.push({ o: grp, layer: b.layer, card: b.card, names: b.names, mats, lift: 0, op: 1, dir: new THREE.Vector3(0, 0, 1), side: new THREE.Vector3(1, 0, 0), base: new THREE.Vector3() });
  });

  // Active part lifts a little and slides out sideways so nothing in the stack covers it
  const GAP = 2.3, LIFT = 1.2, SLIDE = 5.5;
  function applyExplode(exp) {
    units.forEach((u) => {
      const off = ((u.layer - 3) * GAP + u.lift * LIFT) * exp;
      u.o.position.copy(u.base).addScaledVector(u.dir, off).addScaledVector(u.side, u.lift * SLIDE * exp);
    });
  }

  const tmpBox = new THREE.Box3(), tmpS = new THREE.Sphere();
  const measure = (exp) => {
    applyExplode(exp);
    phone.updateMatrixWorld(true);
    tmpBox.setFromObject(phone).getBoundingSphere(tmpS);
    return { r: tmpS.radius, c: tmpS.center.clone() };
  };
  const S1 = measure(1), S0 = measure(0);
  const sphereAt = (exp, outC) => {
    outC.lerpVectors(S0.c, S1.c, exp);
    return lerp0(S0.r, S1.r, exp);
  };
  const lerp0 = (a, b, t) => a + (b - a) * t;

  // Per-card highlight info: the merged buckets belonging to that card (main part's bucket first)
  const partInfo = new Map();
  function getPart(idx) {
    if (partInfo.has(idx)) return partInfo.get(idx);
    const def = (window.XP3D.parts || [])[idx];
    const own = units.filter((u) => u.card === idx);
    if (def) own.sort((a, b) => (b.names.has(def.nodes[0]) ? 1 : 0) - (a.names.has(def.nodes[0]) ? 1 : 0));
    const nodes = own.map((u) => u.o);
    const mats = own.flatMap((u) => u.mats).filter((m) => m.name !== "mat_screen");
    const info = { nodes, mats, set: new Set(nodes), glow: 0 };
    partInfo.set(idx, info);
    return info;
  }

  // Ground glow
  const gc = document.createElement("canvas");
  gc.width = gc.height = 256;
  const gx = gc.getContext("2d");
  const gg = gx.createRadialGradient(128, 128, 0, 128, 128, 128);
  gg.addColorStop(0, "rgba(245,197,66,.35)");
  gg.addColorStop(1, "rgba(245,197,66,0)");
  gx.fillStyle = gg;
  gx.fillRect(0, 0, 256, 256);
  const glowTex = new THREE.CanvasTexture(gc);
  glowPlane = new THREE.Mesh(new THREE.PlaneGeometry(34, 34), new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false }));
  glowPlane.position.z = -12;
  glowPlane.renderOrder = -1;
  scene.add(glowPlane);
  applyTheme();

  // Callout label for the active part
  const label = document.createElement("div");
  label.className = "p3-lbl on";
  canvas.parentElement.appendChild(label);
  const anchor = new THREE.Vector3(), aBox = new THREE.Box3();

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  addEventListener("resize", resize);
  resize();

  function disable3D() {
    window.XP3D.ready = false;
    window.XP3D.render = () => {};
    document.body.classList.remove("has3d");
    canvas.style.display = "none";
    label.remove();
    renderer.dispose();
    renderer.forceContextLoss();
  }

  // ---------- Per-frame ----------
  const lerp = (a, b, t) => a + (b - a) * t;
  const gold = new THREE.Color(0xf5c542);
  const WHITE = new THREE.Color(0xffffff), GHOST = new THREE.Color(0xeeeef2);
  const sC = new THREE.Vector3(), q = new THREE.Vector3();
  const pBox = new THREE.Box3(), pSphere = new THREE.Sphere(), invPhone = new THREE.Matrix4();
  const focusC = new THREE.Vector3(), lastPartC = new THREE.Vector3();
  let smoothR = null, focusR = null, lastPartR = 3, lastKey = "", lastFrameAt = 0, renderedLast = false, warm = 0;
  const frameTimes = [];

  // Bounding sphere of a part in phone-local space (same space as the pre-sampled spheres)
  const mBox = new THREE.Box3(), rel = new THREE.Matrix4();
  function partSphere(info, outC) {
    phone.updateMatrixWorld(true);
    invPhone.copy(phone.matrixWorld).invert();
    pBox.makeEmpty();
    info.nodes.slice(0, 1).forEach((n) =>
      n.traverse((o) => {
        if (!o.isMesh) return;
        if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
        rel.multiplyMatrices(invPhone, o.matrixWorld);
        pBox.union(mBox.copy(o.geometry.boundingBox).applyMatrix4(rel));
      })
    );
    if (pBox.isEmpty()) return 0;
    pBox.getBoundingSphere(pSphere);
    outC.copy(pSphere.center);
    return pSphere.radius;
  }

  window.XP3D.render = function (s) {
    const vw = canvas.clientWidth, vh = canvas.clientHeight;
    if (!vw || !vh) return;
    if (canvas.width !== Math.round(vw * renderer.getPixelRatio())) resize();

    // Auto-downgrade guard: lower resolution, then fall back to CSS phone
    const now = performance.now();
    const dtF = lastFrameAt ? Math.min(0.25, (now - lastFrameAt) / 1000) : 0.016;
    if (GUARD && renderedLast && lastFrameAt) {
      const dt = now - lastFrameAt;
      if (dt < 250 && ++warm > 40) frameTimes.push(dt);
      if (frameTimes.length >= 60) {
        const fps = 1000 / (frameTimes.reduce((a, b) => a + b, 0) / frameTimes.length);
        frameTimes.length = 0;
        if (fps < 40 && pixelRatio > 1) {
          pixelRatio = 1;
          renderer.setPixelRatio(1);
          resize();
          warm = 0;
        } else if (fps < 14 && pixelRatio <= 1) {
          disable3D();
          return;
        }
      }
    }
    lastFrameAt = now;

    const k = worldH / vh;
    const mobile = vw < 900;
    // No idle float/pulse: the scene only redraws when scroll, mouse or a transition changes it
    const t = 0;

    // Clean layered explode driven by scroll; active card's parts lift out, others fade
    const active = s.activeIdx >= 0 ? getPart(s.activeIdx) : null;
    const fa0 = 1 - Math.pow(1 - 0.14, dtF * 60);
    let layerMoving = false;
    units.forEach((u) => {
      const on = !!active && active.set.has(u.o);
      const tl = on ? 1 : 0;
      const to = 1;
      u.lift += (tl - u.lift) * fa0;
      u.op += (to - u.op) * fa0;
      if (Math.abs(tl - u.lift) > 0.002 || Math.abs(to - u.op) > 0.002) layerMoving = true;
      else {
        u.lift = tl;
        u.op = to;
      }
      // Apple-style focus: active part keeps its true colours; others are "ghosted" (opaque, no overdraw).
      // Light theme washes them toward the white backdrop, dark theme dims them into the shadows.
      const key = u.op.toFixed(3) + "|" + u.lift.toFixed(3);
      if (u.lastOp !== key) {
        u.lastOp = key;
        const g = 1 - u.op;
        u.mats.forEach((m) => {
          const b = m.userData.base;
          if (LIGHT) {
            m.color.copy(b.col).lerp(WHITE, g * 0.55);
            if (m.emissive) m.emissive.copy(GHOST), (m.emissiveIntensity = g * 0.72);
          } else {
            m.color.copy(b.col).multiplyScalar(1 - g * 0.72);
            if (m.emissive) m.emissive.setRGB(0, 0, 0), (m.emissiveIntensity = 0);
          }
          if ("envMapIntensity" in m) m.envMapIntensity = b.env * (1 - g * 0.6);
          // Hint of warmth on the focused part only — never paint over the real texture
          if (m.emissive && u.lift > 0.01 && g < 0.01) m.emissive.copy(gold), (m.emissiveIntensity = u.lift * 0.05);
        });
      }
    });
    applyExplode(s.exp);
    const rT = sphereAt(s.exp, sC);
    smoothR = smoothR == null ? rT : smoothR + (rT - smoothR) * (1 - Math.pow(0.85, dtF * 60));

    // Pose: front → spin to show back → lie back into a clean isometric stack
    phone.rotation.x = -s.iso * 0.98 + (1 - s.iso) * (s.cmy * 0.35);
    phone.rotation.y = (1 - s.iso) * (s.cmx * 0.7 + Math.sin(t * 0.8) * 0.14) + Math.PI * 2 * (s.inA + s.outA);
    phone.rotation.z = -s.iso * 0.62 + s.iso * Math.sin(t * 0.6) * 0.03;
    phone.updateMatrix();

    // Zoom: gently blend framing from the whole stack towards the active part
    const zoom = s.activeIdx >= 0 ? s.zoom || 0 : 0;
    if (zoom > 0.001) {
      const r = partSphere(active, lastPartC);
      if (r > 0) lastPartR = Math.max(r * 1.7, 5.5);
    }
    const tgtR = lerp(smoothR, lastPartR, zoom);
    q.lerpVectors(sC, lastPartC, zoom);
    if (focusR == null) {
      focusR = tgtR;
      focusC.copy(q);
    }
    const fa = 1 - Math.pow(1 - 0.12, dtF * 60);
    focusR += (tgtR - focusR) * fa;
    focusC.lerp(q, fa);
    const framing = Math.abs(tgtR - focusR) > 0.002 || focusC.distanceToSquared(q) > 1e-5;

    // Framing: fit the (exploded or zoomed) bounding sphere into the free area
    let availPx, cx, cy;
    if (mobile) {
      const intro = document.getElementById(s.p > 0.5 ? "xpOutro" : "xpIntro").getBoundingClientRect();
      const frontPx = Math.min(vw * 0.95, vh * 0.62);
      const top = 70, bottom = vh - 250;
      const expPx = Math.min(vw * 1.05, bottom - top);
      availPx = lerp(frontPx, expPx, s.iso);
      const scF = (availPx * k) / (2 * smoothR);
      const yFront = Math.max(intro.bottom + ((H / 2) * scF) / k + 10, vh * 0.5);
      cx = vw / 2;
      cy = lerp(yFront, (top + bottom) / 2, s.iso);
    } else {
      // Fit below the fixed nav bar (~90px) with a small bottom margin
      const top = 96, bottom = vh - 24, usable = bottom - top;
      availPx = lerp(Math.min(vw * 0.42, usable * 0.86), Math.min(vw * 0.42, usable * 0.84), s.iso);
      cx = vw * lerp(0.68, 0.66, s.iso);
      cy = (top + bottom) / 2;
    }
    const sc = (availPx * k) / (2 * focusR);
    rig.scale.setScalar(sc);
    q.copy(focusC).applyEuler(phone.rotation).multiplyScalar(sc);
    rig.position.set((cx - vw / 2) * k - q.x, (vh / 2 - cy) * k - q.y + (HIGH ? Math.sin(t * 1.3) * 0.15 : 0), -q.z);
    glowPlane.position.set((cx - vw / 2) * k, (vh / 2 - cy) * k, -12);

    // Highlight active part
    let moving = false;
    partInfo.forEach((info, idx) => {
      const target = idx === s.activeIdx ? 1 : 0;
      info.glow += (target - info.glow) * fa0;
      if (Math.abs(target - info.glow) > 0.003) moving = true;
      else info.glow = target;
    });
    if (s.activeIdx >= 0) getPart(s.activeIdx);

    // Screen state
    const st = s.fixed ? "fixed" : s.crack > 0.5 ? "damaged" : "repair";
    let changed = false;
    if (st !== screenStatus && screenTex) {
      screenStatus = st;
      screenTex.userData.redraw();
      changed = true;
    }

    // On-demand rendering on mid tier: skip GPU work when nothing changed
    const keyStr = [s.exp.toFixed(4), phone.rotation.x.toFixed(4), phone.rotation.y.toFixed(4), phone.rotation.z.toFixed(4), cx | 0, cy | 0, sc.toFixed(4), vw, vh, s.activeIdx].join();
    if (!moving && !layerMoving && !changed && !framing && keyStr === lastKey) {
      renderedLast = false;
      return;
    }
    lastKey = keyStr;
    renderer.render(scene, camera);
    renderedLast = true;

    // Label next to the active part
    const info = s.activeIdx >= 0 ? partInfo.get(s.activeIdx) : null;
    if (info && info.nodes.length && s.iso > 0.9) {
      aBox.makeEmpty();
      info.nodes.forEach((n) => aBox.expandByObject(n));
      aBox.getCenter(anchor);
      label.textContent = (window.XP3D.parts[s.activeIdx] || {}).word || "";
      if (mobile) {
        // Phones: no room at the side, so pin the label above the part (clamped on-screen)
        anchor.project(camera);
        const lx = Math.min(vw - 70, Math.max(70, (anchor.x * 0.5 + 0.5) * vw));
        const ly = Math.max(84, (-anchor.y * 0.5 + 0.5) * vh - 70);
        label.classList.add("p3-lbl--top");
        label.style.transform = `translate(${lx}px, ${ly}px) translateX(-50%)`;
      } else {
        anchor.x = aBox.max.x;
        anchor.project(camera);
        label.classList.remove("p3-lbl--top");
        label.style.transform = `translate(${(anchor.x * 0.5 + 0.5) * vw + 8}px, ${(-anchor.y * 0.5 + 0.5) * vh}px)`;
      }
      label.style.opacity = 1;
    } else {
      label.style.opacity = 0;
    }
  };

  window.XP3D.setTheme = (light) => {
    LIGHT = light;
    applyTheme();
    units.forEach((u) => (u.lastOp = -1));
    lastKey = "";
  };
  window.XP3D.ready = true;
  window.XP3D.model = model;
  document.body.classList.add("has3d");
})();
