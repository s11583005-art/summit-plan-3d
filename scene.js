import * as THREE from "three";

export const COLORS = [0xe0533f, 0x3f86e0, 0xf2c230, 0x6fcf7a];     // 紅藍黃綠
export const CSS_COLORS = ["#e0533f", "#3f86e0", "#f2c230", "#6fcf7a"];
export const SHAPES = ["●", "■", "▲", "◆"];                         // 色相 + 形狀雙重辨識
const PITCH_X = 1.2, PITCH_Z = 1.3, RISE = 0.6, TILE_H = 0.3;

export function tileCenter(i) {                                       // 格號 1..100 -> 3D 座標（格頂）
  const r = Math.floor((i - 1) / 10);
  let c = (i - 1) % 10;
  if (r % 2) c = 9 - c;
  return new THREE.Vector3((c - 4.5) * PITCH_X, r * RISE + TILE_H, -r * PITCH_Z);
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
  scene.background = new THREE.Color(0x27402f);
  scene.fog = new THREE.Fog(0x27402f, 38, 80);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200);

  // 光：左前上主光 + 偏冷環境光 + 對側柔和輪廓光
  scene.add(new THREE.HemisphereLight(0xbcd4ff, 0x3b4a2e, 0.75));
  const sun = new THREE.DirectionalLight(0xfff0d6, 2.2);
  sun.position.set(-10, 16, 10); sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 13, bottom: -16, near: 1, far: 50 });
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004;
  scene.add(sun, sun.target);
  const rim = new THREE.DirectionalLight(0x9bc4ff, 0.6); rim.position.set(10, 8, -12); scene.add(rim);

  // 地形：後景山體 + 前景溪流（皆在中央步道之外）
  const bg = new THREE.Group(); scene.add(bg);
  const mountain = new THREE.Mesh(new THREE.ConeGeometry(16, 16, 7), std(0x56704a, { flatShading: true }));
  mountain.position.set(0, 5.5, -33); mountain.castShadow = false; bg.add(mountain);
  const snow = new THREE.Mesh(new THREE.ConeGeometry(4.2, 4.4, 7), std(0xe9eef0, { flatShading: true }));
  snow.position.set(0, 11.4, -33); bg.add(snow);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(90, 70), std(0x3f5a3a));
  ground.rotation.x = -Math.PI / 2; ground.position.set(0, -0.02, -10); ground.receiveShadow = true; scene.add(ground);
  const stream = new THREE.Mesh(new THREE.PlaneGeometry(40, 1.6), std(0x4a8fbf, { roughness: 0.25, metalness: 0.1 }));
  stream.rotation.x = -Math.PI / 2; stream.position.set(0, 0.01, 4.6); scene.add(stream);
  const trees = [];
  for (let k = 0; k < 26; k++) {                                       // 松樹裝飾（低效能時隱藏）
    const t = new THREE.Group();
    const h = 1.6 + (k % 5) * 0.35;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.6, 6), std(0x5a3d28)); trunk.position.y = 0.3;
    const top = new THREE.Mesh(new THREE.ConeGeometry(0.6, h, 7), std(0x2c5a3a, { flatShading: true })); top.position.y = 0.6 + h / 2;
    top.castShadow = trunk.castShadow = true; t.add(trunk, top);
    const side = k % 2 ? 1 : -1;
    t.position.set(side * (8 + (k * 7 % 9) * 0.7), 0, 3 - (k * 5 % 20) * 1.2); trees.push(t); bg.add(t);
  }

  // 棋盤
  const board = new THREE.Group(); scene.add(board);
  const kinds = {};
  cfg.stations.forEach((n) => (kinds[n] = "station")); cfg.rocks.forEach((n) => (kinds[n] = "rock"));
  cfg.animals.forEach((n) => (kinds[n] = "animal")); Object.keys(cfg.vines).forEach((n) => (kinds[n] = "vine"));
  Object.values(cfg.vines).forEach((n) => (kinds[n] = kinds[n] || "vineEnd"));
  const baseCol = { station: "#f0a35c", rock: "#b5b7b0", animal: "#c79a6a", vine: "#7fd08a", vineEnd: "#a6dca0", none: null };
  const icon = { station: "⛺", rock: "🪨", animal: "🐻", vine: "🌿", vineEnd: "🌿" };
  const goalFlag = new THREE.Group();
  for (let i = 1; i <= 100; i++) {
    const k = kinds[i] || "none";
    const bg2 = i === 100 ? "#ffd27a" : i === 1 ? "#d8e8c8" : baseCol[k] || (i % 2 ? "#cfdcae" : "#bccf94");
    const top = new THREE.MeshStandardMaterial({ map: labelTexture(String(i), bg2, i === 100 ? "🚩" : icon[k]), roughness: 0.9 });
    const side = std(0x7b5d3e);
    const tile = new THREE.Mesh(new THREE.BoxGeometry(1, TILE_H, 1), [side, side, top, side, side, side]);
    const c = tileCenter(i); tile.position.set(c.x, c.y - TILE_H / 2, c.z); tile.receiveShadow = tile.castShadow = true;
    board.add(tile);
  }
  for (let r = 0; r < 10; r++) {                                       // 每列下方擋土牆，形成梯田山坡
    const col = new THREE.Color(0x5f7a4a).lerp(new THREE.Color(0x8a8d86), r / 9);
    const wall = new THREE.Mesh(new THREE.BoxGeometry(12.6, r * RISE + 0.02, 1.15), std(col, { flatShading: true }));
    wall.position.set(0, (r * RISE) / 2, -r * PITCH_Z); wall.receiveShadow = true; wall.castShadow = true; board.add(wall);
    for (const sx of [-1, 1]) {                                        // 兩側山坡斜面，讓梯田連成山體
      const slope = new THREE.Mesh(new THREE.BoxGeometry(1.6, r * RISE + 0.5, 1.3), std(0x4f6b45, { flatShading: true }));
      slope.position.set(sx * 7.1, (r * RISE + 0.5) / 2 - 0.25, -r * PITCH_Z); slope.rotation.z = sx * -0.12; slope.receiveShadow = true; board.add(slope);
      const pine = new THREE.Group(), ph = 1.2 + ((r * 3 + (sx > 0 ? 1 : 0)) % 3) * 0.35;
      const tk = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.5, 6), std(0x5a3d28)); tk.position.y = 0.25;
      const tp = new THREE.Mesh(new THREE.ConeGeometry(0.5, ph, 7), std(0x2c5a3a, { flatShading: true })); tp.position.y = 0.5 + ph / 2;
      tk.castShadow = tp.castShadow = true; pine.add(tk, tp);
      pine.position.set(sx * (7.3 + (r % 2) * 0.45), r * RISE + 0.15, -r * PITCH_Z); board.add(pine); trees.push(pine);
    }
  }
  // 終點旗
  const g100 = tileCenter(100);
  goalFlag.position.set(g100.x, g100.y, g100.z - 0.3);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.6, 8), std(0xd9d2c0)); pole.position.set(0, 0.8, 0);
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.42), std(0xe7792b, { side: THREE.DoubleSide, emissive: 0x000000 }));
  cloth.position.set(0.35, 1.3, 0); goalFlag.add(pole, cloth); goalFlag.userData.cloth = cloth; board.add(goalFlag);
  goalFlag.userData.pole = pole;

  // 藤蔓：弧形管線 + 葉
  const vineCurves = {};
  for (const [a, b] of Object.entries(cfg.vines)) {
    const A = tileCenter(+a).add(new THREE.Vector3(0, 0.15, 0.45)), B = tileCenter(b).add(new THREE.Vector3(0, 0.15, 0.45));
    const mid = A.clone().lerp(B, 0.5); mid.y += 1.6; mid.z += 1.2;
    const curve = new THREE.CatmullRomCurve3([A, mid, B]); vineCurves[a] = curve;
    board.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 28, 0.07, 6), std(0x3f9b4a)));
    for (let k = 1; k < 8; k++) {
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 4), std(0x63c06a)); leaf.scale.set(1.6, 0.4, 1);
      leaf.position.copy(curve.getPoint(k / 8)); leaf.rotation.z = k; board.add(leaf);
    }
  }
  // 補給帳篷、落石、野生動物（放在格的後側縫隙，不壓在格面）
  const animals = [];
  for (const n of cfg.stations) {
    const c = tileCenter(n), tent = new THREE.Group();
    const body = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.5, 4), std(0xe7792b)); body.rotation.y = Math.PI / 4; body.position.y = 0.25;
    const pl = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.55, 6), std(0xd9d2c0)); pl.position.set(0, 0.55, 0);
    tent.add(body, pl); tent.position.set(c.x + 0.28, c.y, c.z - 0.3); tent.scale.setScalar(0.8); body.castShadow = true; board.add(tent);
  }
  for (const n of cfg.rocks) {
    const c = tileCenter(n);
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.13), std(0x80827d, { flatShading: true }));
    rock.position.set(c.x - 0.3, c.y - 0.02, c.z - 0.66); rock.castShadow = true; board.add(rock);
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
    bear.position.set(c.x, c.y, c.z - 0.32); bear.scale.setScalar(0.85); bear.traverse((o) => (o.castShadow = true));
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

  // 棋偶（顏色 + 頭部形狀 + 名稱標籤）
  const OFF = [[-0.22, -0.2], [0.22, -0.2], [-0.22, 0.2], [0.22, 0.2]];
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
  const pawnPos = (i, cell) => tileCenter(cell).add(new THREE.Vector3(OFF[i][0], 0.04, OFF[i][1]));

  // 飄浮微塵
  const dust = new THREE.Points(new THREE.BufferGeometry().setAttribute("position",
    new THREE.Float32BufferAttribute(Array.from({ length: 150 }, (_, k) => [(Math.random() - .5) * 16, Math.random() * 5, 3 - Math.random() * 14]).flat(), 3)),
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
  const center = new THREE.Vector3(0, 2.4, -4.6);
  const cam = { target: center.clone(), dist: 20, elev: 45 * Math.PI / 180, mode: "overview", fitDist: 20, az: 0.2 };
  function fit() {
    const r = 10.2, v = camera.fov * Math.PI / 360, h = Math.atan(Math.tan(v) * camera.aspect);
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

  return { THREE, renderer, scene, camera, cam, applyCam, fit, center, tileCenter, pawns, makePawn, pawnPos, dice, diceUpQuat,
    goalFlag, animals, vineCurves, dust, setLow, board, std };
}
