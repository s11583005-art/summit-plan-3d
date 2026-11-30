async function call(url, body) {
  const res = await fetch(url, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : undefined);
  let data;
  try { data = await res.json(); } catch { data = { ok: false, code: "network", error: "伺服器回應無法解析" }; }
  data.status = res.status;
  return data;
}
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now() + "-" + Math.random().toString(16).slice(2));
export const api = {
  config: () => call("/api/config"),
  newGame: (names) => call("/api/new", { names }),
  restart: (game_id) => call("/api/restart", { game_id }),
  state: (id) => call("/api/state?game_id=" + id),
  roll: (game_id, version, actor) => call("/api/action", { game_id, version, actor, type: "roll", action_id: uid() }),
};
