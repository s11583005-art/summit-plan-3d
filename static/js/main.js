import { createWorld } from "./scene.js";
import { createAnimator } from "./anim.js";
import { createHud } from "./hud.js";
import { api } from "./api.js";

const $ = (s) => document.querySelector(s);
const hud = createHud();
let world, anim, gameId = null, state = null, busy = false, cfg;

function buildNames() {
  const n = +$("#count").value, box = $("#names");
  const old = [...box.querySelectorAll("input")].map((i) => i.value);
  box.innerHTML = "";
  for (let i = 0; i < n; i++) {
    const inp = document.createElement("input"); inp.maxLength = 8; inp.placeholder = `玩家${i + 1}`; inp.value = old[i] || "";
    inp.setAttribute("aria-label", `玩家 ${i + 1} 名稱`); box.appendChild(inp);
  }
}
$("#count").addEventListener("change", buildNames); buildNames();

async function boot() {
  cfg = await api.config();
  try { world = createWorld($("#canvas-host"), cfg); }
  catch (e) { console.error(e); $("#webgl-fail").hidden = false; return; }
  anim = createAnimator(world, hud);
  world.renderer.setAnimationLoop((t) => { anim.tick(t / 1000); world.renderAll(); });
  window.__summit = { get state() { return state; }, get gameId() { return gameId; }, world, anim };   // 供自動化驗收讀取
}

async function start(res) {
  if (!res.ok) return hud.result(`⚠️ ${res.error}`);
  gameId = res.game_id; state = res.state;
  hud.setNames(state.players.map((p) => p.name));
  world.pawns.forEach((p) => p && world.scene.remove(p)); world.pawns.length = 0;
  state.players.forEach((p) => world.makePawn(p.id, p.name));
  anim.snap(state);
  world.pip.el = $("#pip"); $("#pip").hidden = false; anim.setPip(0);
  $("#setup").hidden = true; $("#end").hidden = true; $("#log").innerHTML = "";
  hud.result("先擲骰決定出發順序。"); hud.readout("");
  hud.render(state); hud.rollEnabled(false);
  busy = true; await anim.intro(); busy = false; hud.render(state);
  $("#btn-roll").focus();
}

$("#setup-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const names = [...$("#names").querySelectorAll("input")].map((i) => i.value);
  await start(await api.newGame(names));
});

async function doRoll() {
  if (busy || !state || state.phase === "over") return;
  busy = true; hud.rollEnabled(false);
  let res;
  try { res = await api.roll(gameId, state.version, state.actor); }
  catch { res = { ok: false, code: "network", error: "連線失敗" }; }
  if (!res.ok) {                                   // 拒絕：只顯示原因，不播成功演出，並以權威狀態恢復
    hud.toast(res.error); hud.result(`⚠️ ${res.error}`);
    const fresh = res.state || (await api.state(gameId)).state;
    if (fresh) { state = fresh; anim.snap(state); hud.render(state); }
    busy = false; return;
  }
  await anim.play(res.events, res.state);
  state = res.state; hud.render(state);
  busy = false;
  if (state.phase === "over") { hud.rollEnabled(false); setTimeout(() => hud.showEnd(state), 1200); }
  else $("#btn-roll").focus();
}
$("#btn-roll").addEventListener("click", doRoll);

document.querySelectorAll("[data-cam]").forEach((b) => b.addEventListener("click", () => {
  document.querySelectorAll("[data-cam]").forEach((x) => x.classList.toggle("on", x === b));
  anim.setView(b.dataset.cam);
}));
$("#btn-auto").addEventListener("click", (e) => {
  const on = e.target.getAttribute("aria-pressed") !== "true";
  e.target.setAttribute("aria-pressed", on); e.target.textContent = `自動運鏡：${on ? "開" : "關"}`; anim.setAuto(on);
});
$("#btn-low").addEventListener("click", (e) => {
  const on = e.target.getAttribute("aria-pressed") !== "true";
  e.target.setAttribute("aria-pressed", on); e.target.textContent = `低效能：${on ? "開" : "關"}`; world.setLow(on);
});
$("#btn-skip").addEventListener("click", () => anim.skip());
document.addEventListener("visibilitychange", () => { if (!document.hidden && anim?.isPlaying()) anim.skip(); });  // 背景分頁恢復立即對齊

async function restart() {
  if (busy && anim.isPlaying()) anim.skip();
  const res = gameId ? await api.restart(gameId) : null;
  if (res) await start(res); else $("#setup").hidden = false;
}
$("#btn-restart").addEventListener("click", restart);
$("#btn-again").addEventListener("click", restart);
$("#btn-view").addEventListener("click", () => ($("#end").hidden = true));

boot();
