"""平衡性模擬：統計先後手勝率、回合數、事件頻率。用法：python tests/balance.py"""
import os, sys, random, statistics as st
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
from summit.rules import Game

def play(seed, n):
    g = Game([f"P{i}" for i in range(n)], rng=random.Random(seed))
    ev = {"vine": 0, "rock": 0, "animal": 0, "station": 0, "bounce": 0, "skip": 0}
    k = 0
    while g.phase != "over":
        for e in g.act(g.actor, f"s{k}", g.version, "roll"):
            if e["type"] in ev: ev[e["type"]] += 1
            if e["type"] == "move" and e["over"]: ev["bounce"] += 1
        k += 1
    return g, ev

N = 4000
for n in (2, 3, 4):
    seat = [0] * n; rounds = []; tot = {}
    lim = 0
    for s in range(N):
        g, ev = play(s, n)
        seat[g.order.index(g.winner)] += 1
        rounds.append(g.round)
        lim += g.result == "round_limit"
        for a, b in ev.items(): tot[a] = tot.get(a, 0) + b
    print(f"{n} 人：各順位勝率 {[round(x / N * 100, 1) for x in seat]}%｜平均回合 {st.mean(rounds):.1f}（中位 {st.median(rounds)}、最長 {max(rounds)}）｜回合上限 {lim} 局")
    print("   每局平均事件：", {a: round(b / N, 2) for a, b in tot.items()})
