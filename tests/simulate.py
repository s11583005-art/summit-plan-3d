"""整局隨機模擬：驗證每局都會結束、無例外、位置恆在 1..100。"""
import os, sys, random
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
from summit.rules import Game

def run(seed, n):
    g = Game([f"P{i}" for i in range(n)], rng=random.Random(seed))
    k = 0
    while g.phase != "over":
        g.act(g.actor, f"s{k}", g.version, "roll"); k += 1
        assert all(1 <= p["pos"] <= 100 for p in g.players)
        assert k < 20000
    return g.result, g.round, k

stats = {"goal": 0, "round_limit": 0}
for seed in range(600):
    r, rounds, _ = run(seed, 2 + seed % 3)
    stats[r] += 1
print("600 局全數結束：", stats)
