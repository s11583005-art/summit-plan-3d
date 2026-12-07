import * as THREE from "three";

export const COLORS = [0xe0533f, 0x3f86e0, 0xf2c230, 0x6fcf7a];     // 紅藍黃綠
export const CSS_COLORS = ["#e0533f", "#3f86e0", "#f2c230", "#6fcf7a"];
export const SHAPES = ["●", "■", "▲", "◆"];                         // 色相 + 形狀雙重辨識
const TILE_H = 0.3, SLAB = 1.7, TW = 1.3, R0 = 9.2, R1 = 3.0, CLIMB = 7.2, TRAY_R = 11.6;
// 螺旋角度表：已調整間距，讓藤蔓起訖格（7→32、18→50、47→56、65→88）落在同一方位、相鄰兩圈
const TH = [0.0, 0.2729, 0.5458, 0.8187, 1.0916, 1.3645, 1.6374, 1.9705, 2.3035, 2.6366, 2.9696, 3.3027, 3.6357, 3.9688, 4.3018, 4.6349, 4.9679, 5.301, 5.4877, 5.6744, 5.861, 6.0477, 6.2344, 6.4211, 6.6078, 6.7945, 6.9812, 7.1679, 7.3545, 7.5412, 7.7279, 7.9146, 8.0412, 8.1677, 8.2942, 8.4208, 8.5473, 8.6739, 8.8004, 8.927, 9.0535, 9.18, 9.3066, 9.4331, 9.5597, 9.6862, 9.8128, 10.4081, 11.0035, 11.5988, 12.3405, 13.0822, 13.8239, 14.5656, 15.3074, 16.0491, 16.322, 16.5949, 16.8678, 17.1407, 17.4136, 17.6865, 17.9594, 18.2323, 18.5052, 18.7784, 19.0516, 19.3248, 19.5979, 19.8711, 20.1443, 20.4175, 20.6907, 20.9638, 21.237, 21.5102, 21.7834, 22.0566, 22.3298, 22.6029, 22.8761, 23.1493, 23.4225, 23.6957, 23.9688, 24.242, 24.5152, 24.7884, 25.0613, 25.3342, 25.6071, 25.88, 26.1529, 26.4258, 26.6987, 26.9716, 27.2445, 27.5174, 27.7903, 28.0633];
const TH_END = TH[99], RAD = (i) => R0 - (R0 - R1) * TH[i - 1] / TH_END;
export function tileFrame(i) {                                       // 格號 1..100 -> 位置、切線 t、徑向 r（向外）
  const th = TH[i - 1], R = RAD(i);
  return { th, R, c: new THREE.Vector3(R * Math.sin(th), TILE_H + CLIMB * TH[i - 1] / TH_END, R * Math.cos(th)),
    t: new THREE.Vector3(Math.cos(th), 0, -Math.sin(th)), r: new THREE.Vector3(Math.sin(th), 0, Math.cos(th)) };
}
export const tileCenter = (i) => tileFrame(i).c;
export function at(i, a = 0, b = 0, y = 0) {                          // 以格為座標系：a 沿切線、b 向外、y 向上
  const f = tileFrame(i); return f.c.clone().addScaledVector(f.t, a).addScaledVector(f.r, b).add(new THREE.Vector3(0, y, 0));
}
const bounds = (i) => [i > 1 ? (TH[i - 2] + TH[i - 1]) / 2 : TH[0] - (TH[1] - TH[0]) / 2, i < 100 ? (TH[i - 1] + TH[i]) / 2 : TH[99] + (TH[99] - TH[98]) / 2];
function sector(i, a, b) {                                           // 環形扇面厚板（往下厚 SLAB，疊成梯田）
  const R = RAD(i), g = 0.012, n = Math.max(2, Math.ceil((b - a) / 0.07)), o = [], q = [];
  for (let k = 0; k <= n; k++) {
    const th = a + g + (b - a - 2 * g) * k / n, ro = R + TW / 2, ri = R - TW / 2 + 0.03;
    o.push([ro * Math.sin(th), -ro * Math.cos(th)]); q.push([ri * Math.sin(th), -ri * Math.cos(th)]);
  }
  const sh = new THREE.Shape(); sh.moveTo(...o[0]); o.forEach((v) => sh.lineTo(...v)); q.reverse().forEach((v) => sh.lineTo(...v));
  const geo = new THREE.ExtrudeGeometry(sh, { depth: SLAB, bevelEnabled: false }); geo.rotateX(-Math.PI / 2); return geo;
}

function labelTexture(text, bg, icon) {
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const x = c.getContext("2d");
  x.fillStyle = bg; x.fillRect(0, 0, 128, 128);
  x.strokeStyle = "rgba(0,0,0,.35)"; x.lineWidth = 6; x.strokeRect(3, 3, 122, 122);
  x.fillStyle = "#14201a"; x.font = "bold 46px sans-serif"; x.textAlign = "center"; x.textBaseline = "middle";
  x.fillText(text, 64, icon ? 84 : 66);
  if (icon) { x.font = "34px sans-serif"; x.fillText(icon, 64, 36); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function spriteText(text, color) {
  const c = document.createElement("canvas"); c.width = 256; c.height = 96;
  const x = c.getContext("2d");
  x.fillStyle = "rgba(16,27,22,.85)"; x.roundRect(4, 8, 248, 80, 16); x.fill();
  x.strokeStyle = color; x.lineWidth = 6; x.stroke();
  x.fillStyle = "#fff"; x.font = "bold 44px sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(text, 128, 50);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true }));
  s.scale.set(1.5, 0.56, 1); s.renderOrder = 10; return s;
}
function pipTexture(v) {
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const x = c.getContext("2d");
  x.fillStyle = "#f6f1e3"; x.fillRect(0, 0, 128, 128);
  const P = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
    5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] };
  x.fillStyle = v === 1 ? "#c2402c" : "#1b2a22";
  for (const [a, b] of P[v]) { x.beginPath(); x.arc(64 + a * 31, 64 + b * 31, v === 1 ? 17 : 12, 0, 7); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, ...extra });

export function createWorld(host, cfg) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  host.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xdce8d0);
  scene.fog = new THREE.FogExp2(0xdce8d0, 0.016);           // 遠景霧氣降低對比，突出前景步道
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200);

  // 光：左前上主光 + 偏冷環境光 + 對側柔和輪廓光
  scene.add(new THREE.HemisphereLight(0xbcd4ff, 0x3b4a2e, 0.75));
  const sun = new THREE.DirectionalLight(0xfff0d6, 2.2);
  sun.position.set(-12, 22, 12); sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 70 });
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004;
  scene.add(sun, sun.target);
  const rim = new THREE.DirectionalLight(0x9bc4ff, 0.6); rim.position.set(10, 8, -12); scene.add(rim);

  // 地形：苔綠地台 + 四周松林
  const bg = new THREE.Group(); scene.add(bg);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(140, 140), std(0x6e8b5e));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.02; ground.receiveShadow = true; scene.add(ground);
  const trees = [];
  for (let k = 0; k < 70; k++) {                                       // 松樹裝飾（低效能時隱藏）
    const t = new THREE.Group(), h = 1.6 + (k % 5) * 0.35, ang = k * 2.399, rad = 12.5 + (k * 7 % 13) * 1.1;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.6, 6), std(0x5a3d28)); trunk.position.y = 0.3;
    const top = new THREE.Mesh(new THREE.ConeGeometry(0.6, h, 7), std(k % 3 ? 0x4d7a52 : 0x5f8a58, { flatShading: true })); top.position.y = 0.6 + h / 2;
    top.castShadow = trunk.castShadow = true; t.add(trunk, top);
    t.position.set(Math.sin(ang) * rad, 0, Math.cos(ang) * rad); trees.push(t); bg.add(t);
  }

  // 棋盤：螺旋山。每格是環形扇面厚板，一圈疊在下一圈上（梯田步道）
  const board = new THREE.Group(); scene.add(board);
  const kinds = {};
  cfg.stations.forEach((n) => (kinds[n] = "station")); cfg.rocks.forEach((n) => (kinds[n] = "rock"));
  cfg.animals.forEach((n) => (kinds[n] = "animal")); Object.keys(cfg.vines).forEach((n) => (kinds[n] = "vine"));
  Object.values(cfg.vines).forEach((n) => (kinds[n] = kinds[n] || "vineEnd"));
  const baseCol = { station: "#f0a35c", rock: "#b5b7b0", animal: "#c79a6a", vine: "#7fd08a", vineEnd: "#a6dca0", none: null };
  const icon = { station: "⛺", rock: "🪨", animal: "🐻", vine: "🌿", vineEnd: "🌿" };
  const slabSide = std(0x8a6a48), lane = [0xefe6cf, 0xe4d8b8];
  const goalFlag = new THREE.Group();
  for (let i = 1; i <= 100; i++) {
    const k = kinds[i] || "none", f = tileFrame(i), [a, b] = bounds(i), snowy = i >= 91;
    const bgc = i === 100 ? "#ffd27a" : i === 1 ? "#d8e8c8" : baseCol[k] || (snowy ? "#f4f8fa" : i % 2 ? "#efe6cf" : "#e4d8b8");
    const slab = new THREE.Mesh(sector(i, a, b), [std(snowy ? 0xf4f8fa : lane[Math.floor(TH[i - 1] / (2 * Math.PI)) % 2]), slabSide]);
    slab.position.y = f.c.y - SLAB; slab.receiveShadow = slab.castShadow = true; board.add(slab);
    const s = Math.min(0.95, (b - a) * f.R * 0.9);
    const lab = new THREE.Mesh(new THREE.PlaneGeometry(s, s), new THREE.MeshStandardMaterial({ map: labelTexture(String(i), bgc, i === 100 ? "🚩" : icon[k]), roughness: 0.9 }));
    lab.rotation.order = "YXZ"; lab.rotation.set(-Math.PI / 2, f.th, 0); lab.position.copy(f.c); lab.position.y += 0.006; board.add(lab);
  }
  const topY = tileFrame(100).c.y;                                     // 山頂岩峰 + 雪帽
  const peak = new THREE.Mesh(new THREE.ConeGeometry(2.5, 2.8, 7), std(0x9a9d94, { flatShading: true })); peak.position.set(0, topY + 1.2, 0); peak.castShadow = true;
  const snowCap = new THREE.Mesh(new THREE.ConeGeometry(0.95, 1.05, 7), std(0xf4f8fa, { flatShading: true })); snowCap.position.set(0, topY + 3.1, 0);
  board.add(peak, snowCap);
  goalFlag.position.copy(at(100, 0, 0)); goalFlag.position.y += 0.02;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.6, 8), std(0xd9d2c0)); pole.position.set(0, 0.8, 0);
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.42), std(0xe06d2b, { side: THREE.DoubleSide, emissive: 0x000000 }));
  cloth.position.set(0.35, 1.3, 0); goalFlag.add(pole, cloth); goalFlag.userData.cloth = cloth; board.add(goalFlag);
  goalFlag.userData.pole = pole;

  // 藤蔓：起訖格在同一方位的相鄰兩圈，短短一段直達（只微微向外弓起）
  const vineCurves = {};
  for (const [a, b] of Object.entries(cfg.vines)) {
    const A = at(+a, 0, 0.35, 0.15), B = at(+b, 0, 0.35, 0.15), mid = A.clone().lerp(B, 0.5).addScaledVector(tileFrame(+a).r, 0.5); mid.y += 0.3;
    const curve = new THREE.CatmullRomCurve3([A, mid, B]); vineCurves[a] = curve;
    board.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 20, 0.07, 6), std(0x3f9b4a)));
    for (let k = 1; k < 6; k++) {
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 4), std(0x63c06a)); leaf.scale.set(1.6, 0.4, 1);
      leaf.position.copy(curve.getPoint(k / 6)); leaf.rotation.z = k; board.add(leaf);
    }
  }
  // 補給帳篷、落石、野生動物（放在格的後側縫隙，不壓在格面）
  const animals = [];
  for (const n of cfg.stations) {
    const c = tileCenter(n), tent = new THREE.Group();
    const body = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.5, 4), std(0xe7792b)); body.rotation.y = Math.PI / 4; body.position.y = 0.25;
    const pl = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.55, 6), std(0xd9d2c0)); pl.position.set(0, 0.55, 0);
    tent.add(body, pl); tent.position.copy(at(n, 0.25, 0.42)); tent.scale.setScalar(0.8); body.castShadow = true; board.add(tent);
  }
  for (const n of cfg.rocks) {
    const c = tileCenter(n);
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.13), std(0x80827d, { flatShading: true }));
    rock.position.copy(at(n, -0.3, 0.45, -0.02)); rock.castShadow = true; board.add(rock);
  }
  for (const n of cfg.animals) {
    const c = tileCenter(n), bear = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.28, 0.3), std(0x7a4f30)); body.position.y = 0.3;
    const head = new THREE.Group(); head.position.set(0.3, 0.42, 0);
    head.add(new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), std(0x8a5b38)));
    for (const s of [-1, 1]) { const ear = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 6), std(0x5d3a22)); ear.position.set(-0.05, 0.14, s * 0.1); head.add(ear); }
    bear.add(body, head); bear.userData.head = head; bear.userData.legs = [];
    for (const [lx, lz] of [[-0.18, -0.1], [-0.18, 0.1], [0.16, -0.1], [0.16, 0.1]]) {
      const leg = new THREE.Group(); leg.position.set(lx, 0.2, lz);      // 腿的關節樞軸
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.2, 6), std(0x5d3a22)); m.position.y = -0.1; leg.add(m);
      bear.add(leg); bear.userData.legs.push(leg);
    }
    bear.position.copy(at(n, 0, 0.42)); bear.rotation.y = tileFrame(n).th; bear.scale.setScalar(0.85); bear.traverse((o) => (o.castShadow = true));
    bear.userData.cell = n; board.add(bear); animals.push(bear);
  }

  // 骰盤（盤面前方）與兩顆骰
  const tray = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.6, 0.14, 24), std(0x6a4a30)); tray.position.set(0, 0.07, 2.6); tray.receiveShadow = true; scene.add(tray);
  const faceVals = [2, 5, 1, 6, 3, 4]; // +x -x +y -y +z -z
  const diceMats = faceVals.map((v) => new THREE.MeshStandardMaterial({ map: pipTexture(v), roughness: 0.5 }));
  const dice = [0, 1].map((k) => {
    const d = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.6), diceMats); d.castShadow = true;
    d.position.set(k ? 0.5 : -0.5, 0.45, 2.6); scene.add(d); return d;
  });
  const UP = { 1: [0, 0, 0], 6: [Math.PI, 0, 0], 2: [0, 0, Math.PI / 2], 5: [0, 0, -Math.PI / 2], 3: [-Math.PI / 2, 0, 0], 4: [Math.PI / 2, 0, 0] };
  const diceUpQuat = (v, yaw) => new THREE.Quaternion().setFromEuler(new THREE.Euler(...UP[v])).premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw));
  dice[1].visible = true;
  function trayAt(az) {                                                // 骰盤跟著鏡頭方位，永遠在畫面前方
    const p = new THREE.Vector3(Math.sin(az) * TRAY_R, 0, Math.cos(az) * TRAY_R); tray.position.set(p.x, 0.07, p.z);
    return { p, t: new THREE.Vector3(Math.cos(az), 0, -Math.sin(az)) };
  }
  { const T = trayAt(0.2); dice.forEach((d, k) => d.position.copy(T.p).addScaledVector(T.t, k ? 0.5 : -0.5).setY(0.45)); }

  // 棋偶（顏色 + 頭部形狀 + 名稱標籤）
  const OFF = [[-0.22, -0.15], [0.22, -0.15], [-0.22, 0.15], [0.22, 0.15]]   // 同格四象限微偏移，不穿模;
  const pawns = [];
  function makePawn(i, name) {
    const g = new THREE.Group(), col = COLORS[i];
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.08, 14), std(0x6a4a30));
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 0.36, 12), std(col)); body.position.y = 0.26;
    const headGeo = [new THREE.SphereGeometry(0.13, 14, 10), new THREE.BoxGeometry(0.24, 0.24, 0.24), new THREE.ConeGeometry(0.15, 0.28, 3), new THREE.OctahedronGeometry(0.16)][i];
    const head = new THREE.Mesh(headGeo, std(col, { roughness: 0.5 })); head.position.y = 0.58;
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.5, 6), std(0xd9d2c0)); stick.position.set(0.15, 0.55, 0);
    const flag = new THREE.Group(); flag.position.set(0.15, 0.72, 0);
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.17), std(col, { side: THREE.DoubleSide })); cloth.position.x = 0.14; flag.add(cloth);
    const label = spriteText(`${SHAPES[i]} ${name}`, CSS_COLORS[i]); label.position.y = 1.0 + i * 0.45;
    const stop = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.035, 6, 20), std(0xe0624a, { emissive: 0x802010 })); stop.rotation.x = Math.PI / 2; stop.position.y = 0.12; stop.visible = false;
    g.add(base, body, head, stick, flag, label, stop);
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    g.userData = { idx: i, head, flag, stop, label, cell: 1 };
    scene.add(g); pawns[i] = g; return g;
  }
  const pawnPos = (i, cell) => at(cell, OFF[i][0], OFF[i][1], 0.04);

  // 飄浮微塵
  const dust = new THREE.Points(new THREE.BufferGeometry().setAttribute("position",
    new THREE.Float32BufferAttribute(Array.from({ length: 150 }, (_, k) => [(Math.random() - .5) * 26, Math.random() * 10, (Math.random() - .5) * 26]).flat(), 3)),
    new THREE.PointsMaterial({ color: 0xfff1c0, size: 0.05, transparent: true, opacity: 0.55 }));
  scene.add(dust);

  // 低效能模式
  function setLow(on) {
    renderer.shadowMap.enabled = !on; sun.shadow.mapSize.set(on ? 512 : 2048, on ? 512 : 2048);
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    dust.visible = !on; trees.forEach((t, k) => (t.visible = !on || k < 6));
    renderer.setPixelRatio(on ? 1 : Math.min(devicePixelRatio, 2));
    scene.traverse((o) => { if (o.material) { const m = Array.isArray(o.material) ? o.material : [o.material]; m.forEach((x) => (x.needsUpdate = true)); } });
  }
  setLow(false);

  // ---- 鏡頭 ----
  const center = new THREE.Vector3(0, 3.6, 0);
  const cam = { target: center.clone(), dist: 20, elev: 45 * Math.PI / 180, mode: "overview", fitDist: 20, az: 0.2 };
  function fit() {
    const r = 11.6, v = camera.fov * Math.PI / 360, h = Math.atan(Math.tan(v) * camera.aspect);
    cam.fitDist = r / Math.sin(Math.min(v, h)) * 0.92;
    if (cam.mode !== "focus" && !cam.moving) { cam.dist = cam.fitDist; applyCam(); }
  }
  function applyCam() {
    const h = Math.cos(cam.elev) * cam.dist;
    camera.position.set(cam.target.x + Math.sin(cam.az) * h, cam.target.y + Math.sin(cam.elev) * cam.dist, cam.target.z + Math.cos(cam.az) * h);
    camera.lookAt(cam.target);
  }
  function resize() {
    const w = host.clientWidth || 1, h = host.clientHeight || 1;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); fit();
  }
  new ResizeObserver(resize).observe(host); resize();

  // ---- 右下角第一視角（同一個 renderer 的裁切視埠）----
  const pip = { cam: new THREE.PerspectiveCamera(62, 1.6, 0.05, 150), pid: 0, el: null, pos: new THREE.Vector3(), look: new THREE.Vector3(), init: false };
  function setPip(pid) { if (pip.pid !== pid) { pip.pid = pid; pip.init = false; } }
  function updatePip() {                                               // 跟在棋偶後方偏上，棋偶始終在畫面中
    const p = pawns[pip.pid]; if (!p) return;
    const q = p.position, R = Math.hypot(q.x, q.z), tp = Math.atan2(q.x, q.z), tan = new THREE.Vector3(Math.cos(tp), 0, -Math.sin(tp));
    const sg = p.userData.dir && p.userData.dir.dot(tan) < 0 ? -1 : 1, K = CLIMB / TH_END;      // 沿螺旋弧線取前後，視線不會撞進內側牆
    const on = (dth, rr, h) => new THREE.Vector3(rr * Math.sin(tp + sg * dth), q.y + h + K * sg * dth, rr * Math.cos(tp + sg * dth));
    const want = on(-1.8 / R, R + 0.3, 1.2), lk = on(1.4 / R, R, 0.15);
    if (!pip.init) { pip.pos.copy(want); pip.look.copy(lk); pip.init = true; }
    pip.pos.lerp(want, 0.15); pip.look.lerp(lk, 0.15); pip.cam.position.copy(pip.pos); pip.cam.lookAt(pip.look);
  }
  function renderAll() {
    const w = host.clientWidth, h = host.clientHeight;
    renderer.setScissorTest(false); renderer.setViewport(0, 0, w, h); renderer.render(scene, camera);
    const el = pip.el; if (!el || el.hidden) return;
    const b = el.getBoundingClientRect(), hb = host.getBoundingClientRect();
    const x = b.left - hb.left, y = hb.bottom - b.bottom; if (b.width < 8 || b.height < 8) return;
    updatePip(); pip.cam.aspect = b.width / b.height; pip.cam.updateProjectionMatrix();
    renderer.setScissorTest(true); renderer.setViewport(x, y, b.width, b.height); renderer.setScissor(x, y, b.width, b.height);
    renderer.render(scene, pip.cam); renderer.setScissorTest(false);
  }

  return { THREE, renderer, scene, camera, cam, applyCam, fit, center, tileCenter, pawns, makePawn, pawnPos, dice, diceUpQuat,
    goalFlag, animals, vineCurves, tileFrame, at, trayAt, pip, setPip, renderAll, dust, setLow, board, std };
}
