"""Flask 權威伺服器：狀態、隨機、回合、勝負全在這裡。"""
import os, random, uuid
from flask import Flask, jsonify, request, send_from_directory
from summit.rules import Game, RuleError, VINES, ROCKS, ANIMALS, STATIONS, GOAL, MAX_ROUNDS, MAX_BONUS

app = Flask(__name__, static_folder="static", static_url_path="/static")
GAMES = {}
TEST_MODE = os.environ.get("SUMMIT_TEST") == "1"   # 只有測試模式才接受固定骰序／種子


def err(code, msg, status=400, game=None):
    body = {"ok": False, "code": code, "error": msg}
    if game:
        body["state"] = game.public()
    return jsonify(body), status


def make_game(data):
    names = data.get("names") or []
    if not isinstance(names, list):
        raise RuleError("bad_players", "names 必須是陣列")
    dice = data.get("dice") if TEST_MODE else None
    seed = data.get("seed") if TEST_MODE else None
    if dice is not None and not (isinstance(dice, list) and all(isinstance(x, int) and 1 <= x <= 6 for x in dice)):
        raise RuleError("bad_dice", "dice 必須是 1~6 的整數陣列")
    g = Game(names, rng=random.Random(seed) if seed is not None else None, dice=dice)
    gid = uuid.uuid4().hex[:12]
    if len(GAMES) > 200:                      # 簡易上限，避免記憶體無限增長
        GAMES.pop(next(iter(GAMES)))
    GAMES[gid] = g
    return gid, g


@app.get("/")
def index():
    return send_from_directory("static", "index.html")


@app.get("/api/config")
def config():
    return jsonify({"vines": VINES, "rocks": ROCKS, "animals": ANIMALS, "stations": STATIONS,
                    "goal": GOAL, "max_rounds": MAX_ROUNDS, "max_bonus": MAX_BONUS, "test_mode": TEST_MODE})


@app.post("/api/new")
def new_game():
    try:
        gid, g = make_game(request.get_json(silent=True) or {})
    except RuleError as e:
        return err(e.code, e.msg)
    return jsonify({"ok": True, "game_id": gid, "state": g.public()})


@app.post("/api/restart")
def restart():
    data = request.get_json(silent=True) or {}
    old = GAMES.get(data.get("game_id"))
    if not old:
        return err("no_game", "找不到遊戲", 404)
    data["names"] = [p["name"] for p in old.players]
    GAMES.pop(data["game_id"], None)
    try:
        gid, g = make_game(data)
    except RuleError as e:
        return err(e.code, e.msg)
    return jsonify({"ok": True, "game_id": gid, "state": g.public()})


@app.get("/api/state")
def state():
    g = GAMES.get(request.args.get("game_id"))
    if not g:
        return err("no_game", "找不到遊戲", 404)
    return jsonify({"ok": True, "state": g.public()})


@app.post("/api/action")
def action():
    data = request.get_json(silent=True) or {}
    g = GAMES.get(data.get("game_id"))
    if not g:
        return err("no_game", "找不到遊戲", 404)
    try:
        aid, ver, actor = data.get("action_id"), data.get("version"), data.get("actor")
        if not isinstance(aid, str) or not aid or not isinstance(ver, int) or not isinstance(actor, int):
            raise RuleError("bad_params", "缺少 action_id / version / actor")
        events = g.act(actor, aid, ver, data.get("type"))
    except RuleError as e:
        return err(e.code, e.msg, 409 if e.code in ("stale", "duplicate") else 400, g)
    return jsonify({"ok": True, "events": events, "state": g.public()})


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=int(os.environ.get("PORT", 5000)), debug=False)
