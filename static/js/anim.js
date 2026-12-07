import { tileCenter, at } from "./scene.js";

const ease = (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);   // 緩入緩出
const lin = (k) => k;

export function createAnimator(world, hud) {
  const { THREE, cam, pawns, dice } = world;
  let skipping = false, speed = 1, follow = null, auto = true, view = "overview", playing = false;
  const names = () => hud.names();

  function tween(ms, fn, e = ease) {
    return new Promise((res) => {
      if (skipping) { fn(1); return res(); }
      const t0 = performance.now();
      (function f(now) {
        if (skipping) { fn(1); return res(); }
        const k = Math.min(1, (now - t0) * speed / ms);
        fn(e(k)); k < 1 ? requestAnimationFrame(f) : res();
      })(t0);
    });
  }
  const wait = (ms) => tween(ms, () => {}, lin);

  // ---- 鏡頭 ----
  function viewParams(v) {
    return v === "top" ? { target: world.center.clone(), dist: cam.fitDist * 1.02, elev: 86 * Math.PI / 180 }
                       : { target: world.center.clone(), dist: cam.fitDist, elev: 45 * Math.PI / 180 };
  }
  async function moveCam(p, ms = 400) {
    const a = { t: cam.target.clone(), d: cam.dist, e: cam.elev };
    cam.moving = true;
    await tween(ms, (k) => { cam.target.lerpVectors(a.t, p.target, k); cam.dist = a.d + (p.dist - a.d) * k; cam.elev = a.e + (p.elev - a.e) * k; world.applyCam(); });
    cam.moving = false;
  }
  async function setView(v) { view = v; cam.mode = v; follow = null; await moveCam(viewParams(v)); }
  async function focus(pid) {
    if (!auto || view === "top") return;
    cam.mode = "focus";
    await moveCam({ target: pawns[pid].position.clone().add(new THREE.Vector3(0, 0.4, 0)), dist: cam.fitDist * 0.5, elev: 48 * Math.PI / 180 });
    follow = pid;
  }
  async function unfocus() { follow = null; if (cam.mode === "focus") { cam.mode = view; await moveCam(viewParams(view)); } }

  async function intro() {                       // 開場 ≤ 3 秒，可跳過
    cam.dist = cam.fitDist * 1.6; cam.elev = 28 * Math.PI / 180; world.applyCam();
    hud.skipEnabled(true); playing = true; skipping = false;
    await moveCam(viewParams("overview"), 2600);
    playing = false; skipping = false; hud.skipEnabled(false);
  }

  // ---- 骰子 ----
  async function rollDice(vals) {
    dice[1].visible = vals.length > 1;
    const T = world.trayAt(cam.az);
    const pos = [vals.length > 1 ? -0.5 : 0, 0.5].map((o) => T.p.clone().addScaledVector(T.t, o).setY(0.45));
    const ends = vals.map((v) => world.diceUpQuat(v, Math.random() * Math.PI * 2));
    const starts = vals.map(() => new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6)));
    const axis = new THREE.Vector3(1, 0.6, 0.3).normalize();
    await tween(950, (k) => {
      vals.forEach((_, i) => {
        const d = dice[i];
        d.position.set(pos[i].x, 0.45 + Math.abs(Math.cos(k * Math.PI * 2.5)) * (1 - k) * 2.2, pos[i].z);
        d.quaternion.slerpQuaternions(starts[i], ends[i], k)
          .premultiply(new THREE.Quaternion().setFromAxisAngle(axis, (1 - k) * Math.PI * 5));
      });
    }, lin);
    vals.forEach((_, i) => { dice[i].position.set(pos[i].x, 0.45, pos[i].z); dice[i].quaternion.copy(ends[i]); });
  }

  // ---- 棋偶移動 ----
  const cellPos = (pid, c) => world.pawnPos(pid, c);
  async function hop(pid, to, ms) {
    const p = pawns[pid], a = p.position.clone(), b = cellPos(pid, to);
    const dv = b.clone().sub(a).setY(0); if (dv.lengthSq() > 1e-6) p.userData.dir = dv.normalize();   // 第一視角的朝向
    await tween(ms, (k) => { p.position.lerpVectors(a, b, k); p.position.y += Math.sin(k * Math.PI) * 0.42; }, lin);
    p.position.copy(b); p.userData.cell = to;
  }
  async function walk(pid, path, fast = false) {
    const ms = (path.length > 8 || fast) ? 110 : 230;
    for (const c of path) { await hop(pid, c, ms); }
  }
  async function flagGlow() {
    const m = world.goalFlag.userData.cloth.material;
    await tween(450, (k) => { m.emissive.setRGB(0.9 * Math.sin(k * Math.PI), 0.45 * Math.sin(k * Math.PI), 0); }, lin);
  }

  function setPip(pid) {
    world.setPip(pid); const l = document.getElementById("pip-label"); if (l) l.textContent = `🎥 第一視角 First-person｜${names()[pid] ?? ""}`;
  }
  async function handle(ev) {
    const nm = (id) => names()[id];
    if (ev.player !== undefined && ev.type !== "order_roll") setPip(ev.player);
    switch (ev.type) {
      case "order_roll":
        hud.readout(`🎲 ${ev.dice[0]} + ${ev.dice[1]} = ${ev.total}`);
        await rollDice(ev.dice);
        hud.result(`【${nm(ev.player)}】比大小擲出 ${ev.dice[0]}+${ev.dice[1]} = <b>${ev.total}</b> 點`); break;
      case "order_tie":
        hud.toast(`平手！${ev.players.map(nm).join("、")} 加賽重骰`); hud.result(`平手：${ev.players.map(nm).join("、")} 重骰`); await wait(700); break;
      case "order_set":
        hud.toast(`順序：${ev.order.map(nm).join(" → ")}`); hud.result(`行動順序：${ev.order.map(nm).join(" → ")}`); await wait(900); break;
      case "skip":
        hud.toast(`${nm(ev.player)} 因落石休息一回合`); hud.result(`⏸️【${nm(ev.player)}】休息一回合，已略過`);
        pawns[ev.player].userData.stop.visible = false; await wait(800); break;
      case "roll":
        await unfocus(); hud.readout(ev.dice.length > 1 ? `🎲 ${ev.dice.join(" + ")} = ${ev.total} 步` : `🎲 單顆骰 = ${ev.total} 步`);
        await rollDice(ev.dice); hud.result(`【${nm(ev.player)}】擲出 ${ev.dice.join("+")}${ev.dice.length > 1 ? ` = <b>${ev.total}</b>` : ""} 步${ev.dice.length === 1 ? "（接近終點，只擲 1 顆）" : ""}`); break;
      case "bonus_roll":
        await unfocus(); hud.readout(`🎲 獎勵骰 = ${ev.total} 步`);
        await rollDice(ev.dice); hud.result(`【${nm(ev.player)}】獎勵骰 <b>${ev.total}</b> 步`); break;
      case "move": {
        await focus(ev.player);
        const i100 = ev.path.indexOf(100);
        if (ev.kind === "bounce") {
          await walk(ev.player, ev.path.slice(0, i100 + 1)); await flagGlow();
          hud.toast(`超過終點 ${ev.over} 步，退回第 ${ev.to} 格`);
          await walk(ev.player, ev.path.slice(i100 + 1));
        } else await walk(ev.player, ev.path);
        hud.result(`【${nm(ev.player)}】第 ${ev.frm} 格 → 第 ${ev.to} 格` + (ev.kind === "bounce" ? `（超出 ${ev.over} 步折返）` : "")); break;
      }
      case "vine": {
        hud.toast(`🌿 林間藤蔓 Vine！第 ${ev.frm} → ${ev.to} 格`);
        const p = pawns[ev.player], curve = world.vineCurves[ev.frm], o = cellPos(ev.player, ev.frm).sub(tileCenter(ev.frm));
        await tween(1100, (k) => { p.position.copy(curve.getPoint(k)).add(new THREE.Vector3(o.x * 0.3, 0.05, 0)); });
        p.position.copy(cellPos(ev.player, ev.to)); p.userData.cell = ev.to;
        hud.result(`🌿【${nm(ev.player)}】攀藤蔓：第 ${ev.frm} 格 → 第 ${ev.to} 格（+${ev.to - ev.frm}）`); await wait(300); break;
      }
      case "rock": {
        hud.toast(`🪨 落石坡 Rockfall！第 ${ev.pos} 格 下回合暫停`);
        const c = tileCenter(ev.pos), r = new THREE.Mesh(new THREE.DodecahedronGeometry(0.2), world.std(0x80827d, { flatShading: true }));
        const from = at(ev.pos, -0.3, 0.45, 2.6), to = at(ev.pos, -0.3, 0.45, 0.1);  // 只在路外（格後縫隙）滾落
        world.scene.add(r); r.castShadow = true;
        await tween(800, (k) => { r.position.lerpVectors(from, to, k * k); r.rotation.x = k * 9; r.rotation.z = k * 4; });
        world.scene.remove(r);
        pawns[ev.player].userData.stop.visible = true;
        hud.result(`🪨【${nm(ev.player)}】在第 ${ev.pos} 格遇落石，下一回合暫停`); await wait(300); break;
      }
      case "animal": {
        hud.toast(`🐻 野生動物 Wildlife！退回第 ${ev.to} 格`);
        const bear = world.animals.find((b) => b.userData.cell === ev.frm);
        if (bear) await tween(500, (k) => { bear.userData.head.rotation.z = Math.sin(k * Math.PI * 4) * 0.4; bear.position.y += 0; });
        await walk(ev.player, ev.path, true);                          // 沿已走路線倒回
        hud.result(`🐻【${nm(ev.player)}】第 ${ev.frm} 格遇動物，退回補給站第 ${ev.to} 格（-${ev.frm - ev.to}）`); break;
      }
      case "station":
        hud.toast(`⛺ 補給帳篷 Supply Camp！多擲 1 顆骰（本回合第 ${ev.n} 次）`); hud.result(`⛺【${nm(ev.player)}】抵達第 ${ev.pos} 格補給站，獲得額外骰`); await wait(600); break;
      case "station_limit":
        hud.toast("補給站額外骰已達本回合上限 2 次"); hud.result(`⛺ 第 ${ev.pos} 格補給站：本回合額外擲骰已達上限`); await wait(600); break;
      case "win":
        await flagGlow(); hud.toast(`🏆 ${nm(ev.player)} 登頂！`); hud.result(`🏆【${nm(ev.player)}】剛好抵達第 100 格，登頂獲勝！`); await wait(800); break;
      case "round_limit":
        hud.toast(`已達 ${50} 回合上限`); hud.result(`⏰ 回合上限：位置最高的【${nm(ev.winner)}】（第 ${ev.pos} 格）獲勝`); await wait(800); break;
    }
  }

  function snap(state) {                          // 以伺服器狀態為準，直接對齊
    state.players.forEach((pl) => {
      const p = pawns[pl.id]; p.position.copy(cellPos(pl.id, pl.pos)); p.userData.cell = pl.pos; p.userData.stop.visible = pl.skip;
    });
  }

  async function play(events, state) {
    playing = true; skipping = false; hud.skipEnabled(true);
    try { for (const ev of events) { hud.log(ev); await handle(ev); } }
    finally {
      snap(state);                                // 無論完整播放或跳過，最後都對齊權威狀態
      if (events.length) await unfocus();
      skipping = false; playing = false; hud.skipEnabled(false);
    }
  }

  function tick(t) {
    pawns.forEach((p, i) => {
      if (!p) return;
      p.userData.head.position.y = 0.58 + Math.sin(t * 2 + i) * 0.012;
      p.userData.flag.rotation.y = Math.sin(t * 5 + i) * 0.35;
      if (p.userData.stop.visible) p.userData.stop.rotation.z = t * 2;
    });
    world.goalFlag.userData.cloth.rotation.y = Math.sin(t * 4) * 0.3;
    world.animals.forEach((b, i) => { b.userData.head.rotation.z = Math.sin(t * 1.5 + i) * 0.08; b.userData.legs.forEach((l, k) => (l.rotation.z = Math.sin(t * 1.5 + i + k) * 0.05)); });
    world.dust.rotation.y = t * 0.01;
    if (follow !== null && cam.mode === "focus" && !cam.moving) {
      const pp = pawns[follow].position; cam.target.lerp(pp, 0.08);
      const th = Math.atan2(pp.x, pp.z); cam.az += Math.atan2(Math.sin(th - cam.az), Math.cos(th - cam.az)) * 0.05;   // 走到山背面，地圖跟著轉
      world.applyCam();
    }
  }

  return {
    play, snap, tick, setPip, intro, setView, skip: () => { if (playing) skipping = true; },
    setAuto: (v) => { auto = v; if (!v) unfocus(); }, isPlaying: () => playing, getView: () => view,
  };
}
