"""Writes a demo pack of made-up clutch rounds for the public build.

Nothing here comes from match data: the two maps, the teams, the players and every move are invented
and simulated. The only numbers taken from the real data are the aggregate clutch odds and outcome counts
below, which the data licence allows to publish. The real pack is built locally by build-pack.py.

Usage: python3 -I tools/make-demo-pack.py data/demo-pack.json
"""
import json
import random
import sys
from collections import deque

SEED = 2026
CELL = 100                      # game units per map cell (one metre)
RUN_SPEED = 540                 # units per second, a little under full running speed
SNAP_STEP = 0.25                # seconds between position snapshots
LEAD_IN = 12.0                  # seconds of round shown before the clutch starts
MOMENTS = 24

# Aggregate results over 883 real pro clutches (counts only, no match data).
ODDS = {"4-1": {"wins": 2, "rounds": 159}, "2-1": {"wins": 29, "rounds": 138}, "4-0": {"wins": 2, "rounds": 230},
        "2-0": {"wins": 12, "rounds": 83}, "3-1": {"wins": 10, "rounds": 144}, "3-0": {"wins": 6, "rounds": 129}}
STATS = {"kills": {"4": [223, 121, 35, 10], "2": [137, 52, 32, 0], "3": [156, 75, 28, 14]},
         "nextPro": [471, 841], "survive": [127, 883], "defuse": [178, 580]}

TEAMS = [("NIMBUS", ["KESTREL", "ORLA", "VANTA", "PIP", "HALCYON"]),
         ("ORBIT", ["DUSKWING", "MARLO", "TEMPEST", "BRISK", "SOLACE"]),
         ("HARBOR CITY", ["FJORD", "ANCHOR", "WREN", "TIDE", "SALT"]),
         ("REDLINE", ["SPARX", "GRIT", "NOVA", "KILN", "RUSH"])]
EVENT = "DEMO ROUNDS (MADE UP)"
GUNS = ["vandal", "phantom", "spectre", "operator", "bulldog", "sheriff", "judge"]
ABILITIES = ["smoke", "flash", "recon", "fire", "wall", "move", "heal"]

# Two original layouts as rectangles (x0, y0, x1, y1) in cells, inclusive. Spawns, two sites, mid, lanes.
MAPS = {
    "demo1": {"rects": [(2, 20, 12, 30), (48, 20, 58, 30), (30, 36, 44, 48), (30, 2, 44, 14), (24, 20, 36, 30),
                        (12, 23, 24, 27), (6, 30, 10, 44), (6, 40, 30, 44), (6, 6, 10, 20), (6, 6, 30, 10),
                        (28, 30, 32, 36), (28, 14, 32, 20), (50, 30, 54, 42), (44, 38, 54, 42), (50, 8, 54, 20),
                        (44, 8, 54, 12), (36, 23, 48, 27), (33, 40, 37, 44), (37, 5, 41, 9)],
              "atk": (7, 25), "def": (53, 25), "sites": {"A": (37, 42), "B": (37, 8)}, "mid": (30, 25)},
    "demo2": {"rects": [(2, 2, 12, 12), (46, 38, 58, 50), (40, 4, 56, 16), (4, 36, 18, 50), (22, 20, 38, 32),
                        (12, 5, 40, 9), (6, 12, 10, 36), (12, 24, 22, 28), (38, 24, 50, 28), (46, 16, 50, 38),
                        (18, 42, 46, 46), (28, 32, 32, 42), (28, 9, 32, 20), (50, 10, 56, 14), (8, 40, 12, 44)],
              "atk": (7, 7), "def": (52, 44), "sites": {"A": (48, 10), "B": (11, 43)}, "mid": (30, 26)},
}


def cells_of(rects):
    return {(x, y) for x0, y0, x1, y1 in rects for x in range(x0, x1 + 1) for y in range(y0, y1 + 1)}


def path(cells, start, goal):
    """Shortest 4-way path between two cells (breadth first search)."""
    prev, queue = {start: None}, deque([start])
    while queue:
        c = queue.popleft()
        if c == goal:
            break
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            n = (c[0] + dx, c[1] + dy)
            if n in cells and n not in prev:
                prev[n] = c
                queue.append(n)
    if goal not in prev:
        raise ValueError(f"no path from {start} to {goal}")
    out, c = [], goal
    while c is not None:
        out.append(c)
        c = prev[c]
    return out[::-1]


def near(rng, cells, centre, spread=3):
    options = [c for c in cells if abs(c[0] - centre[0]) <= spread and abs(c[1] - centre[1]) <= spread]
    return rng.choice(options)


class Mover:
    """A player walking a list of cells at running speed, starting at a given time."""

    def __init__(self, route, start_t):
        self.route, self.start_t = route, start_t

    def at(self, t):
        steps = max(0.0, (t - self.start_t) * RUN_SPEED / CELL)
        i = min(int(steps), len(self.route) - 1)
        j = min(i + 1, len(self.route) - 1)
        k = min(1.0, steps - int(steps)) if i < len(self.route) - 1 else 0.0
        (x0, y0), (x1, y1) = self.route[i], self.route[j]
        return [round((x0 + (x1 - x0) * k) * CELL), round((y0 + (y1 - y0) * k) * CELL)]

    def goto(self, cells, t, goal):
        here = tuple(round(v / CELL) for v in self.at(t))
        if here not in cells:
            here = min(cells, key=lambda c: abs(c[0] - here[0]) + abs(c[1] - here[1]))
        self.route, self.start_t = path(cells, here, goal), t


def make_moment(rng, index):
    map_key = "demo1" if index % 2 == 0 else "demo2"
    m = MAPS[map_key]
    cells = cells_of(m["rects"])
    home, away = rng.sample(range(len(TEAMS)), 2)
    pro_side = rng.choice(["atk", "def"])
    pro_ids = [str(1000 + home * 10 + i) for i in range(5)]
    enemy_ids = [str(1000 + away * 10 + i) for i in range(5)]
    atk_ids, def_ids = (pro_ids, enemy_ids) if pro_side == "atk" else (enemy_ids, pro_ids)
    site = rng.choice(["A", "B"])
    vs = rng.choice([2, 2, 3, 3, 4, 5])
    start = round(rng.uniform(40, 70), 2)
    from_t = round(start - LEAD_IN, 2)

    movers = {}
    for pid in atk_ids:
        route = path(cells, near(rng, cells, m["atk"]), near(rng, cells, m["sites"][site], 4))
        movers[pid] = Mover(route, from_t - len(route) * CELL / RUN_SPEED + rng.uniform(1, 6))
    for n, pid in enumerate(def_ids):
        post = m["sites"][site] if n < 3 else m["mid"] if n == 3 else m["sites"]["B" if site == "A" else "A"]
        route = path(cells, near(rng, cells, m["def"]), near(rng, cells, post, 4))
        movers[pid] = Mover(route, from_t - len(route) * CELL / RUN_SPEED - rng.uniform(0, 4))

    alive = set(pro_ids + enemy_ids)
    events, dead_at = [], {}
    gear = {pid: {"load": rng.choice([3900, 4300, 4700, 5100]), "k": rng.randint(4, 18),
                  "wk": {rng.choice(GUNS): rng.randint(2, 9)}} for pid in pro_ids + enemy_ids}
    gun = lambda pid: next(iter(gear[pid]["wk"]))

    def kill(t, by, on):
        events.append({"t": round(t - 0.35, 2), "k": "dmg", "by": by, "on": on, "hp": rng.choice([27, 39, 54, 61])})
        events.append({"t": round(t, 2), "k": "kill", "by": by, "on": on, "w": gun(by)})
        alive.discard(on)
        dead_at[on] = t

    def nearest(pid, pool, t):
        here = movers[pid].at(t)
        return min(pool, key=lambda o: (movers[o].at(t)[0] - here[0]) ** 2 + (movers[o].at(t)[1] - here[1]) ** 2)

    clutcher = rng.choice(pro_ids)
    victims = [p for p in pro_ids if p != clutcher] + rng.sample(enemy_ids, 5 - vs)
    rng.shuffle(victims)
    times = sorted(rng.uniform(from_t + 1.5, start - 0.6) for _ in victims)
    planted_at = round(rng.uniform(from_t + 3, start - 1), 2) if pro_side == "atk" or rng.random() < 0.6 else None
    for t, victim in zip(times, victims):
        foes = [p for p in (enemy_ids if victim in pro_ids else pro_ids) if p in alive]
        kill(t, nearest(victim, foes, t), victim)
        # the rest of the fight closes in on the spot where the last kill happened
        for pid in list(alive):
            if rng.random() < 0.4:
                movers[pid].goto(cells, t, near(rng, cells, m["sites"][site], 3))
    if planted_at is not None:
        events.append({"t": planted_at, "k": "plant", "by": rng.choice([p for p in atk_ids if p in alive or dead_at.get(p, 1e9) > planted_at])})
    for _ in range(rng.randint(5, 9)):
        t = round(rng.uniform(from_t, start + 6), 2)
        by = rng.choice([p for p in pro_ids + enemy_ids if dead_at.get(p, 1e9) > t])
        events.append({"t": t, "k": "ab", "by": by, "a": rng.choice(ABILITIES)})

    # the clutch itself: the odds decide how often the pro pulls it off
    planted = planted_at is not None
    odds = ODDS[f"{min(vs, 4)}-{int(planted)}"]
    won = rng.random() < max(0.35, odds["wins"] / odds["rounds"] * 3)   # demo rounds lean a little toward clutches
    enemies_left = [p for p in enemy_ids if p in alive]
    for pid in [clutcher] + enemies_left:
        movers[pid].goto(cells, start, near(rng, cells, m["sites"][site], 2))
    t = start + 1.2
    kills = vs if won else rng.randint(0, vs - 1)
    for victim in enemies_left[:kills]:
        t += rng.uniform(0.8, 2.2)
        kill(t, clutcher, victim)
    spike = "none"
    if not won:
        t += rng.uniform(0.6, 1.8)
        kill(t, rng.choice([p for p in enemy_ids if p in alive]), clutcher)
        if planted and pro_side == "atk" and rng.random() < 0.7:
            t += 3.5
            events.append({"t": round(t, 2), "k": "defuse", "by": rng.choice([p for p in enemy_ids if p in alive])})
            spike = "defused"
        elif planted:
            spike = "standing"
    elif planted and pro_side == "def":
        t += 3.5
        events.append({"t": round(t, 2), "k": "defuse", "by": clutcher})
        spike = "defused"
    elif planted:
        spike = "standing"
    end = round(t + 1.5, 2)
    first_after = next((e for e in sorted(events, key=lambda e: e["t"]) if e["k"] == "kill" and e["t"] > start + 0.3), None)
    nxt = None if not first_after else "pro" if first_after["on"] == clutcher else "enemy"

    snaps, step = [], from_t - 0.5
    while step <= end:
        snaps.append([round(step, 2), {pid: movers[pid].at(min(step, dead_at.get(pid, 1e9))) for pid in pro_ids + enemy_ids}])
        step += SNAP_STEP
    names = {pid: TEAMS[home][1][i] for i, pid in enumerate(pro_ids)} | {pid: TEAMS[away][1][i] for i, pid in enumerate(enemy_ids)}
    return {
        "map": map_key,
        "clutch": {"start": round(start, 2), "clutcher": clutcher, "team": str(home), "vs": vs, "won": won, "side": pro_side, "planted": planted},
        "props": {"kills": kills, "next": nxt, "survived": won, "spike": spike, "planted": planted},
        "from": from_t, "end": end,
        "teams": {pid: str(home) for pid in pro_ids} | {pid: str(away) for pid in enemy_ids},
        "names": names, "event": EVENT, "gear": gear,
        "teamName": TEAMS[home][0], "enemyName": TEAMS[away][0],
        "snaps": snaps, "events": sorted(events, key=lambda e: e["t"]),
    }


def main(out_path):
    rng = random.Random(SEED)
    pack = {"demo": True, "cell": CELL,
            "maps": {k: sorted([list(c) for c in cells_of(v["rects"])]) for k, v in MAPS.items()},
            "moments": [make_moment(rng, i) for i in range(MOMENTS)], "odds": ODDS, "stats": STATS}
    with open(out_path, "w") as f:
        json.dump(pack, f, separators=(",", ":"))
    won = sum(m["clutch"]["won"] for m in pack["moments"])
    print(f"{out_path}: {len(pack['moments'])} demo moments, {won} won, {len(pack['maps'])} maps")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("usage: make-demo-pack.py OUT.json")
    main(sys.argv[1])
