import os, sys, unittest
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
os.environ["SUMMIT_TEST"] = "1"
from summit.rules import Game, RuleError, bounce_path, MAX_ROUNDS
import app as webapp


def started(dice_after_order=None, n=2):
    """玩家 0 擲最大，順序 = 0,1,...；之後用指定骰序。"""
    order_dice = []
    for i in range(n):
        order_dice += [6 - i, 6 - i]
    g = Game([f"P{i}" for i in range(n)], dice=order_dice + (dice_after_order or []))
    for _ in range(n):
        g.act(g.actor, f"o{_}", g.version, "roll")
    assert g.phase == "turn" and g.order == list(range(n))
    return g


def roll(g, tag="a"):
    return g.act(g.actor, f"{tag}{g.version}", g.version, "roll")


class Rules(unittest.TestCase):
    def test_bounce(self):
        self.assertEqual(bounce_path(97, 8)[0], 95)       # 97+8=105 -> 退 5 -> 95
        self.assertEqual(bounce_path(98, 2)[0], 100)
        f, path, over = bounce_path(99, 3)
        self.assertEqual((f, over, path), (98, 2, [100, 99, 98]))

    def test_tie_reroll_only_tied(self):
        g = Game(["A", "B", "C"], dice=[1, 2, 3, 3, 3, 3, 2, 2, 5, 5])  # A=3 B=6 C=6 -> B,C 重骰
        for i in range(3):
            g.act(g.actor, f"x{i}", g.version, "roll")
        self.assertEqual(g.phase, "order")
        self.assertEqual(g.pending, [1, 2])
        for i in range(2):
            g.act(g.actor, f"y{i}", g.version, "roll")   # B=4, C=10
        self.assertEqual(g.order, [2, 1, 0])

    def test_vine(self):
        g = started([3, 3])   # P0: 1+6=7 -> 藤蔓 -> 32
        roll(g)
        self.assertEqual(g.players[0]["pos"], 32)

    def test_rock_skip_then_resume(self):
        g = started([5, 5, 1, 1, 2, 2, 1, 1])
        g.players[0]["pos"] = 5
        roll(g)                       # 5+10=15 落石
        self.assertTrue(g.players[0]["skip"])
        roll(g)                       # P1 正常；之後 P0 自動被略過
        self.assertFalse(g.players[0]["skip"])
        self.assertEqual(g.actor, 1)
        roll(g)                       # P1 再擲 -> 回到 P0 恢復正常
        self.assertEqual(g.actor, 0)

    def test_animal_back_to_station(self):
        g = started([4, 4])
        g.players[0]["pos"] = 30      # 30+8=38 動物 -> 最近補給站 20
        roll(g)
        self.assertEqual(g.players[0]["pos"], 20)
        self.assertEqual(g.actor, 1)  # 不觸發額外骰

    def test_animal_without_station_goes_start(self):
        g = Game(["A", "B"])
        g.phase = "turn"
        g.players[0]["pos"] = 38
        g.events = []
        # 直接驗證規則：第一個補給站在 20，所以 38 前方一定有；此處測 1 格以前無動物
        from summit.rules import ANIMALS, STATIONS
        self.assertTrue(min(ANIMALS) > min(STATIONS))

    def test_station_bonus_and_cap(self):
        g = started([5, 5, 2, 4])     # 10+? P0 在 10 -> 20 補給站 -> 額外骰 2 -> 22
        g.players[0]["pos"] = 10
        roll(g)
        self.assertEqual((g.phase, g.actor, g.bonus_count), ("bonus", 0, 1))
        roll(g)
        self.assertEqual(g.players[0]["pos"], 22)
        self.assertEqual(g.actor, 1)

    def test_station_cap_two(self):
        g = started([4, 4, 1, 3, 1, 1])   # 72 -> +8=80 補給站1；+? 設計：80 +? 不再回補給站，直接測計數
        g.players[0]["pos"] = 72
        roll(g)
        self.assertEqual(g.bonus_count, 1)
        g.bonus_count = 2             # 模擬已用完
        g.players[0]["pos"] = 80
        g.phase = "turn"
        g._resolve(g.players[0])
        self.assertEqual(g.events[-1]["type"], "station_limit")

    def test_win_exact_and_overshoot(self):
        g = started([4, 4])
        g.players[0]["pos"] = 92
        roll(g)
        self.assertEqual(g.winner, 0)
        self.assertEqual(g.phase, "over")
        g2 = started([6])
        g2.players[0]["pos"] = 95     # 距終點 5 -> 只擲 1 顆；95+6=101 -> 退到 99
        roll(g2)
        self.assertEqual(g2.players[0]["pos"], 99)

    def test_one_die_near_goal(self):
        g = started([3, 4, 2])
        g.players[0]["pos"] = 94      # 距終點 6 -> 1 顆
        self.assertEqual(g.public()["legal_actions"][0]["dice"], 1)
        roll(g)
        self.assertEqual(g.players[0]["pos"], 97)
        self.assertEqual(len(g.last_dice), 1)
        self.assertEqual(g.players[1]["pos"], 1)
        g.players[1]["pos"] = 93      # 距終點 7 -> 仍是 2 顆
        self.assertEqual(g.public()["legal_actions"][0]["dice"], 2)

    def test_round_limit(self):
        g = started([1, 1, 1, 1])
        g.round = MAX_ROUNDS
        g.idx = 1
        g.players[0]["pos"] = 24
        g.players[1]["pos"] = 22
        roll(g)                       # P1 最後一位：22+2=24，與 P0 同格
        self.assertEqual(g.result, "round_limit")
        self.assertEqual(g.winner, 0)  # 同格取登錄順序最前者（原程式 max 行為）

    def test_stale_duplicate_wrong_actor(self):
        g = started([1, 1, 1, 1])
        with self.assertRaises(RuleError) as c:
            g.act(1, "z1", g.version, "roll")
        self.assertEqual(c.exception.code, "not_your_turn")
        with self.assertRaises(RuleError) as c:
            g.act(0, "z2", g.version + 5, "roll")
        self.assertEqual(c.exception.code, "stale")
        v = g.version
        g.act(0, "z3", v, "roll")
        with self.assertRaises(RuleError) as c:
            g.act(1, "z3", g.version, "roll")
        self.assertEqual(c.exception.code, "duplicate")


class Api(unittest.TestCase):
    def test_flow(self):
        c = webapp.app.test_client()
        r = c.post("/api/new", json={"names": ["甲", "乙"], "dice": [6, 6, 1, 1, 3, 4]}).get_json()
        gid = r["game_id"]
        for i in range(2):
            s = c.get(f"/api/state?game_id={gid}").get_json()["state"]
            c.post("/api/action", json={"game_id": gid, "action_id": f"a{i}", "version": s["version"],
                                        "actor": s["actor"], "type": "roll"})
        s = c.get(f"/api/state?game_id={gid}").get_json()["state"]
        self.assertEqual((s["phase"], s["actor"]), ("turn", 0))
        res = c.post("/api/action", json={"game_id": gid, "action_id": "m", "version": s["version"],
                                          "actor": 0, "type": "roll"}).get_json()
        self.assertEqual(res["state"]["players"][0]["pos"], 8)
        dup = c.post("/api/action", json={"game_id": gid, "action_id": "m", "version": s["version"], "actor": 0, "type": "roll"})
        self.assertEqual(dup.status_code, 409)
        self.assertIn("state", dup.get_json())
        rs = c.post("/api/restart", json={"game_id": gid}).get_json()
        self.assertEqual(rs["state"]["players"][0]["pos"], 1)
        self.assertEqual(rs["state"]["phase"], "order")


if __name__ == "__main__":
    unittest.main()
