import { CSS_COLORS, SHAPES } from "./scene.js";
const $ = (s) => document.querySelector(s);

export function createHud() {
  let nameList = [], toastTimer = null;
  const hud = {
    setNames(n) { nameList = n; }, names: () => nameList,
    toast(msg) {
      const t = $("#toast"); t.textContent = msg; t.classList.add("show");
      clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), 1800);
    },
    readout: (s) => ($("#dice-readout").textContent = s),
    result: (html) => ($("#result").innerHTML = html),
    log(ev) {
      const li = document.createElement("li"); li.textContent = JSON.stringify(ev.type) .replace(/"/g, "") + " " + describe(ev, nameList);
      $("#log").prepend(li); while ($("#log").children.length > 80) $("#log").lastChild.remove();
    },
    skipEnabled: (on) => ($("#btn-skip").disabled = !on),
    rollEnabled(on, label) { const b = $("#btn-roll"); b.disabled = !on; if (label) b.textContent = label; },
    render(s) {
      const actor = s.actor;
      let st;
      if (s.phase === "order") st = `決定順序：輪到【${nameList[actor]}】擲 2 顆骰比大小`;
      else if (s.phase === "turn") st = `第 ${s.round}／${s.max_rounds} 回合｜輪到【${nameList[actor]}】${s.legal_actions[0].label.includes("擲 1 顆") ? "擲 1 顆骰（接近終點）" : "擲 2 顆骰"}`;
      else if (s.phase === "bonus") st = `補給站！【${nameList[actor]}】擲 1 顆獎勵骰`;
      else st = s.result === "goal" ? `遊戲結束：【${nameList[s.winner]}】登頂` : `遊戲結束：回合上限，【${nameList[s.winner]}】最高`;
      $("#status").textContent = st;
      const ul = $("#players"); ul.innerHTML = "";
      const orderIdx = (id) => s.order.indexOf(id);
      s.players.forEach((p) => {
        const li = document.createElement("li"); if (p.id === actor) li.classList.add("active");
        li.innerHTML = `<span class="tok" style="background:${CSS_COLORS[p.id]}" aria-hidden="true">${SHAPES[p.id]}</span>
          <span><b></b><br><span class="meta"></span></span><span class="pos">${p.pos}</span>`;
        li.querySelector("b").textContent = p.name;
        const meta = [];
        if (s.phase === "order") meta.push(s.scores[p.id] != null ? `比大小 ${s.scores[p.id]} 點` : "尚未擲骰");
        else meta.push(`第 ${orderIdx(p.id) + 1} 順位`);
        if (p.skip) meta.push("⏸ 下回合暫停");
        li.querySelector(".meta").textContent = meta.join("｜");
        li.setAttribute("aria-label", `${p.name}，第 ${p.pos} 格${p.skip ? "，下回合暫停" : ""}`);
        ul.appendChild(li);
      });
      const la = s.legal_actions[0];
      hud.rollEnabled(!!la, la ? (s.phase === "bonus" ? "擲 1 顆獎勵骰" : `擲 ${la.dice} 顆骰`) : "遊戲結束");
      $("#hint").textContent = la ? la.label : "按「重新開局」再玩一次";
    },
    showEnd(s) {
      const w = s.players[s.winner];
      $("#end-title").textContent = s.result === "goal" ? `🏆 ${w.name} 登頂成功！` : `⏰ 回合上限：${w.name} 獲勝`;
      $("#end-sub").textContent = s.result === "goal" ? "剛好抵達第 100 格。" : "第 50 回合結束，位置最高者獲勝（同格取登錄順序在前者）。";
      const r = $("#rank"); r.innerHTML = "";
      [...s.players].sort((a, b) => b.pos - a.pos || (a.id === s.winner ? -1 : 1)).forEach((p) => {
        const li = document.createElement("li"); li.textContent = `${SHAPES[p.id]} ${p.name}：第 ${p.pos} 格`; r.appendChild(li);
      });
      $("#end").hidden = false; $("#btn-again").focus();
    },
  };
  return hud;
}

function describe(ev, n) {
  const p = (id) => n[id] ?? id;
  switch (ev.type) {
    case "order_roll": return `${p(ev.player)} 比大小 ${ev.total}`;
    case "roll": return `${p(ev.player)} 擲出 ${ev.dice.join("+")}=${ev.total}`;
    case "bonus_roll": return `${p(ev.player)} 獎勵骰 ${ev.total}`;
    case "move": return `${p(ev.player)} ${ev.frm}→${ev.to}${ev.over ? `（超出${ev.over}退回）` : ""}`;
    case "vine": return `${ev.frm}→${ev.to}`; case "rock": return `${p(ev.player)} 落石@${ev.pos}`;
    case "animal": return `${p(ev.player)} ${ev.frm}→補給站${ev.to}`; case "skip": return `${p(ev.player)} 暫停略過`;
    case "station": return `${p(ev.player)} 補給站@${ev.pos}（第${ev.n}次）`;
    case "win": return `${p(ev.player)} 登頂`; default: return "";
  }
}
