"""登頂計畫 規則核心：逐行對應 source/第B組-第二週.py 的行為，並改成可測的狀態機。

來源對應：
  roll_dice        -> Game.roll_dice          (程式 roll_dice)
  decide_turn_order-> Game._order_roll        (程式 decide_turn_order，平手只重骰同分者)
  calculate_move   -> bounce_path             (程式 calculate_move，超過 100 反彈)
  check_special_tile-> Game._resolve          (程式 check_special_tile，含補給站每回合最多 2 次)
  main             -> Game._next_player 等    (程式 main，50 回合上限、落石暫停)
"""
import random

VINES = {7: 32, 18: 50, 47: 56, 65: 88}   # 藤蔓：起點 -> 終點
ROCKS = [15, 30, 45, 75, 90]              # 落石：下一回合暫停
ANIMALS = [38, 52, 69, 85]                # 野生動物：退回後方最近補給站（沒有則第 1 格）
STATIONS = [20, 40, 60, 80]               # 補給站：額外擲 1 顆骰
GOAL = 100
START = 1
MAX_ROUNDS = 50
ONE_DIE_RANGE = 6                         # 距終點 ≤ 此格數時只擲 1 顆骰（0 = 關閉，維持原規則）
OVERSHOOT = "bounce"                      # bounce：超出反彈（原規則）／stay：超出原地不動
MAX_BONUS = 2                             # 單回合補給站額外擲骰上限（程式新增，報告未載明）


def bounce_path(frm, steps):
    """回傳 (最終格, 逐格路徑, 超出步數)。超過 100 時多出的步數往回退。"""
    target = frm + steps
    if target > GOAL:
        over = target - GOAL
        final = GOAL - over
        path = list(range(frm + 1, GOAL + 1)) + list(range(GOAL - 1, final - 1, -1))
        return final, path, over
    return target, list(range(frm + 1, target + 1)), 0


class RuleError(Exception):
    def __init__(self, code, msg):
        super().__init__(msg)
        self.code, self.msg = code, msg


class Game:
    def __init__(self, names, rng=None, dice=None, one_die_range=None, overshoot=None):
        self.one_die_range = ONE_DIE_RANGE if one_die_range is None else one_die_range
        self.overshoot = overshoot or OVERSHOOT
        if not 2 <= len(names) <= 4:
            raise RuleError("bad_players", "人數必須在 2 到 4 人之間")
        seen, clean = {}, []
        for i, n in enumerate(names):
            n = (str(n).strip() or f"玩家{i + 1}")[:8]
            if n in seen:                       # 原程式以名稱當 key，重名會壞，故加尾碼
                seen[n] += 1
                n = f"{n}{seen[n]}"
            else:
                seen[n] = 1
            clean.append(n)
        self.rng = rng or random.Random()
        self.dice_queue = list(dice) if dice else []
        self.players = [{"id": i, "name": n, "pos": START, "skip": False} for i, n in enumerate(clean)]
        self.phase = "order"                    # order -> turn <-> bonus -> over
        self.pending = [p["id"] for p in self.players]
        self.scores = {}
        self.order = [p["id"] for p in self.players]
        self.round, self.idx = 1, 0
        self.bonus_count = 0
        self.winner = None
        self.result = None
        self.version = 0
        self.seen_actions = set()
        self.last_dice = None
        self.events = []

    # ---------- 工具 ----------
    def roll_dice(self, n=2):
        out = []
        for _ in range(n):
            out.append(self.dice_queue.pop(0) if self.dice_queue else self.rng.randint(1, 6))
        return out

    def ev(self, type_, **kw):
        self.events.append({"type": type_, **kw})

    @property
    def actor(self):
        if self.phase == "order":
            return self.pending[0]
        if self.phase in ("turn", "bonus"):
            return self.order[self.idx]
        return None

    def name(self, pid):
        return self.players[pid]["name"]

    # ---------- 對外動作 ----------
    def act(self, actor, action_id, expected_version, kind):
        if self.phase == "over":
            raise RuleError("game_over", "遊戲已結束，請重新開局")
        if action_id in self.seen_actions:
            raise RuleError("duplicate", "這個動作已處理過")
        if expected_version != self.version:
            raise RuleError("stale", "畫面狀態已過期，已為你同步最新狀態")
        if kind != "roll":
            raise RuleError("bad_action", "目前只能擲骰")
        if actor != self.actor:
            raise RuleError("not_your_turn", f"現在輪到【{self.name(self.actor)}】")
        self.events = []
        self.seen_actions.add(action_id)
        if self.phase == "order":
            self._order_roll()
        elif self.phase == "turn":
            self._turn_roll()
        else:
            self._bonus_roll()
        self.version += 1
        return self.events

    # ---------- 決定順序 ----------
    def _order_roll(self):
        pid = self.pending.pop(0)
        d = self.roll_dice(2)
        self.scores[pid] = sum(d)
        self.last_dice = d
        self.ev("order_roll", player=pid, dice=d, total=sum(d))
        if self.pending:
            return
        vals = list(self.scores.values())
        tied = [p["id"] for p in self.players if vals.count(self.scores[p["id"]]) > 1]
        if tied:
            self.pending = tied
            self.ev("order_tie", players=tied)
            return
        self.order = sorted(self.scores, key=lambda x: self.scores[x], reverse=True)
        self.ev("order_set", order=self.order)
        self.round, self.idx = 1, 0
        self._begin_turn()

    # ---------- 回合 ----------
    def _begin_turn(self):
        """落石暫停者自動略過（程式中暫停不需玩家輸入）。"""
        while True:
            p = self.players[self.order[self.idx]]
            if p["skip"]:
                p["skip"] = False
                self.ev("skip", player=p["id"], round=self.round)
                if not self._next_index():
                    return
                continue
            self.phase, self.bonus_count = "turn", 0
            return

    def _next_index(self):
        self.idx += 1
        if self.idx >= len(self.order):
            self.idx, self.round = 0, self.round + 1
            if self.round > MAX_ROUNDS:
                self._round_limit()
                return False
        return True

    def _round_limit(self):
        # 原程式 max(positions, key=get)：同格時取登錄順序最前者
        best = max(self.players, key=lambda p: p["pos"])
        self.winner, self.phase, self.result = best["id"], "over", "round_limit"
        self.ev("round_limit", winner=best["id"], pos=best["pos"])

    def _finish_turn(self):
        if self._next_index():
            self._begin_turn()

    def _win(self, pid):
        self.winner, self.phase, self.result = pid, "over", "goal"
        self.ev("win", player=pid)

    def _move(self, p, steps, source):
        frm = p["pos"]
        final, path, over = bounce_path(frm, steps)
        kind = "bounce" if over else "walk"
        if over and self.overshoot == "stay":
            final, path, kind = frm, [], "stay"
        p["pos"] = final
        self.ev("move", player=p["id"], frm=frm, to=final, path=path, over=over, kind=kind, source=source)

    def turn_dice(self, p):
        """本回合擲幾顆：接近終點（距離 ≤ one_die_range）只擲 1 顆，降低來回反彈。"""
        near = self.one_die_range > 0 and GOAL - p["pos"] <= self.one_die_range
        return 1 if near else 2

    def _turn_roll(self):
        p = self.players[self.order[self.idx]]
        d = self.roll_dice(self.turn_dice(p))
        self.last_dice = d
        self.ev("roll", player=p["id"], dice=d, total=sum(d))
        self._move(p, sum(d), "roll")
        if p["pos"] == GOAL:
            return self._win(p["id"])
        self._resolve(p)

    def _bonus_roll(self):
        p = self.players[self.order[self.idx]]
        d = self.roll_dice(1)
        self.last_dice = d
        self.ev("bonus_roll", player=p["id"], dice=d, total=d[0])
        self._move(p, d[0], "bonus")
        if p["pos"] == GOAL:
            return self._win(p["id"])
        self._resolve(p)

    def _resolve(self, p):
        """連鎖處理特殊格；遇補給站暫停等待額外骰。"""
        while True:
            pos = p["pos"]
            if pos in VINES:
                p["pos"] = VINES[pos]
                self.ev("vine", player=p["id"], frm=pos, to=p["pos"])
                continue
            if pos in ROCKS:
                p["skip"] = True
                self.ev("rock", player=p["id"], pos=pos)
                break
            if pos in ANIMALS:
                back = [s for s in STATIONS if s < pos]
                st = max(back) if back else START
                p["pos"] = st
                self.ev("animal", player=p["id"], frm=pos, to=st, path=list(range(pos - 1, st - 1, -1)))
                break                      # 退回補給站視為避難，不觸發額外骰
            if pos in STATIONS:
                if self.bonus_count >= MAX_BONUS:
                    self.ev("station_limit", player=p["id"], pos=pos)
                    break
                self.bonus_count += 1
                self.ev("station", player=p["id"], pos=pos, n=self.bonus_count)
                self.phase = "bonus"
                return
            break
        self.phase = "turn"
        self._finish_turn()

    # ---------- 公開狀態 ----------
    def public(self):
        legal = []
        if self.phase == "order":
            legal = [{"type": "roll", "dice": 2, "label": f"擲 2 顆骰決定順序（{self.name(self.actor)}）"}]
        elif self.phase == "turn":
            n = self.turn_dice(self.players[self.actor])
            tip = "（接近終點，只擲 1 顆）" if n == 1 and self.one_die_range else ""
            legal = [{"type": "roll", "dice": n, "label": f"【{self.name(self.actor)}】擲 {n} 顆骰前進{tip}"}]
        elif self.phase == "bonus":
            legal = [{"type": "roll", "dice": 1,
                      "label": f"補給站！【{self.name(self.actor)}】擲 1 顆獎勵骰（本回合第 {self.bonus_count}/{MAX_BONUS} 次）"}]
        return {
            "version": self.version, "phase": self.phase, "actor": self.actor,
            "round": self.round, "max_rounds": MAX_ROUNDS,
            "players": [dict(p) for p in self.players],
            "order": self.order, "scores": self.scores, "pending": self.pending,
            "winner": self.winner, "result": self.result, "last_dice": self.last_dice,
            "bonus_count": self.bonus_count, "legal_actions": legal,
        }
