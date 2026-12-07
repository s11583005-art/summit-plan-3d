"""比較終點規則變體：平均回合、超長局比例、反彈次數。"""
import os, sys, random, statistics as st
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
from summit.rules import Game
VARIANTS = [("原規則（2 顆骰、超出反彈）", dict(one_die_range=0)),
            ("距終點≤12 只擲 1 顆", dict(one_die_range=12)),
            ("距終點≤6 只擲 1 顆", dict(one_die_range=6)),
            ("2 顆骰、超出原地不動", dict(one_die_range=0, overshoot="stay"))]
N = 3000
for n in (2, 4):
    print(f"--- {n} 人，每種 {N} 局 ---")
    for name, kw in VARIANTS:
        rounds, bounce, lim = [], 0, 0
        for s in range(N):
            g = Game([f"P{i}" for i in range(n)], rng=random.Random(s), **kw); k = 0
            while g.phase != "over":
                for e in g.act(g.actor, f"s{k}", g.version, "roll"):
                    if e["type"] == "move" and e["over"]: bounce += 1
                k += 1
            rounds.append(g.round); lim += g.result == "round_limit"
        r = sorted(rounds)
        print(f"{name}：平均 {st.mean(rounds):.1f} 回合｜95% 局在 {r[int(N*.95)]} 回合內｜最長 {max(rounds)}｜撞上限 {lim/N*100:.2f}%｜每局反彈/原地 {bounce/N:.2f} 次")
