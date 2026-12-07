"""Builds the local booth pack from GRID feeds: walkable maps from every player's path, clutch replays,
and clutch win rates for the betting odds. Local only; the output must never be committed or published.
usage: python3 -I tools/build-pack.py <grid starter dir> <out.json>"""
import csv, json, os, subprocess, sys
from collections import defaultdict
from datetime import datetime

CELL = 100            # game units per map cell (about one metre)
MAX_GAP_S = 2.5       # do not draw a path across a snapshot gap longer than this
MAX_SPEED = 900       # game units per second; faster moves are teleports or dashes, never walked
LEAD_S = 12           # replay starts this long before the clutch
PER_MAP = 8           # clutches kept per map

# Ability ids in the feed are Riot names; only these generic kinds reach the game.
ABILITY_KIND = {
  'smoke': ['dark-cover', 'sky-smoke', 'poison-cloud', 'ruse', 'cloudburst', 'cove', 'nebula', 'cyber-cage', 'nightfall', 'cosmic-divide', 'meddle'],
  'wall': ['toxic-screen', 'fault-line', 'barrier-mesh', 'high-tide', 'barrier-orb', 'fast-lane', 'blaze', 'zero-point'],
  'flash': ['flashpoint', 'paranoia', 'arc-rose', 'guiding-light', 'curveball', 'blindside', 'leer', 'seize', 'flashover', 'dizzy', 'thrash'],
  'recon': ['recon-bolt', 'owl-drone', 'stealth-drone', 'haunt', 'prowler', 'seekers', 'fade', 'trailblazer', 'sonar', 'hunters-fury', 'turret', 'alarmbot', 'sonic-sensor', 'trapwire', 'spycam', 'razorvine', 'gravnet', 'nanoswarm'],
  'fire': ['snake-bite', 'incendiary', 'aftershock', 'paint-shells', 'shock-bolt', 'boom-bot', 'showstopper', 'orbital-strike', 'armageddon', 'hot-hands', 'mosh-pit', 'frag-ment', 'blast-pack', 'guided-salvo', 'special-delivery'],
  'move': ['shrouded-step', 'from-the-shadows', 'updraft', 'tailwind', 'dash', 'gatecrash', 'rendezvous', 'run-it-back'],
  'heal': ['stim-beacon', 'pick-me-up', 'regrowth', 'healing-orb', 'resurrection', 'dismiss', 'devour'],
}
KIND_OF = {a: k for k, ids in ABILITY_KIND.items() for a in ids}

def ts(s): return datetime.fromisoformat(s.replace('Z', '+00:00')).timestamp()
def side_of(s):
    s = (s or '').lower()
    return 'atk' if s.startswith('att') else 'def' if s.startswith('def') else None

def raster(cells, a, b):
    (x0, y0), (x1, y1) = a, b
    n = max(1, int(max(abs(x1 - x0), abs(y1 - y0)) / (CELL / 2)))
    for i in range(n + 1):
        k = i / n
        cells.add((round((x0 + (x1 - x0) * k) / CELL), round((y0 + (y1 - y0) * k) / CELL)))

def read_feed(path, game_map, map_cells, names, shots):
    raw = subprocess.run(['zstd', '-dc', path], capture_output=True).stdout.decode()
    rounds, cur, player_team, team_side, last_pos, game_kills, game_weapons = [], None, {}, {}, {}, {}, {}
    for line in raw.splitlines():
        env = json.loads(line); t = ts(env['occurredAt'])
        for ev in env['events']:
            typ = ev['type']
            for who in ('actor', 'target'):
                o = ev.get(who) or {}; st = o.get('state') or {}
                if o.get('type') == 'player' and st.get('teamId'):
                    player_team[str(st['id'])] = str(st['teamId'])
                    if side_of(st.get('side')): team_side[str(st['teamId'])] = side_of(st.get('side'))
            if typ == 'game-started-round':
                cur = {'t0': t, 'snaps': [], 'events': [], 'winner': None}; rounds.append(cur); last_pos = {}; continue
            if cur is None: continue
            games = (ev.get('seriesState') or {}).get('games') or []
            if games:
                g = games[-1]; mp = game_map.get(g.get('id')); cur['map'] = mp; cur['game'] = g.get('id'); snap = {}
                for team in g.get('teams', []):
                    for p in team.get('players', []):
                        pos = p.get('position'); pid = str(p['id']); player_team[pid] = str(team['id'])
                        if p.get('name'): names[pid] = p['name']
                        gear = cur.setdefault('gear', {}).setdefault(pid, {'load': 0})
                        gear['load'] = max(gear['load'], int(float(p.get('loadoutValue') or 0)))
                        if not pos: continue
                        xy = (pos['x'], pos['y']); snap[pid] = [round(xy[0]), round(xy[1])]
                        if mp:
                            prev = last_pos.get(pid)
                            gap = t - prev[1] if prev else 0
                            far = prev and ((xy[0] - prev[0][0]) ** 2 + (xy[1] - prev[0][1]) ** 2) ** 0.5
                            if prev and gap <= MAX_GAP_S and far <= MAX_SPEED * max(gap, 0.2): raster(map_cells[mp], prev[0], xy)
                            else: raster(map_cells[mp], xy, xy)
                        last_pos[pid] = (xy, t)
                if snap: cur['snaps'].append([round(t - cur['t0'], 2), snap])
            a = ev.get('actor') or {}; tg = ev.get('target') or {}; rel = round(t - cur['t0'], 2)
            if typ in ('player-killed-player', 'player-damaged-player') and cur.get('map') and cur['snaps']:
                snap = cur['snaps'][-1][1]; pa, pb = snap.get(str(a.get('id'))), snap.get(str(tg.get('id')))
                if pa and pb and str(a.get('id')) != str(tg.get('id')) and ((pa[0] - pb[0]) ** 2 + (pa[1] - pb[1]) ** 2) ** 0.5 <= MAX_SHOT: shots[cur['map']].append((pa, pb))
            if typ == 'player-killed-player':
                gk = (a.get('state') or {}).get('game') or {}
                game_kills[str(a.get('id'))] = int(float(gk.get('kills') or 0))
                wk = gk.get('weaponKills') or {}
                if isinstance(wk, dict): game_weapons[str(a.get('id'))] = {k: int(float(v)) for k, v in wk.items()}
                w = list(((a.get('stateDelta') or {}).get('round') or {}).get('weaponKills', {}).keys())
                cur['events'].append({'t': rel, 'k': 'kill', 'by': str(a.get('id')), 'on': str(tg.get('id')), 'w': w[0] if w else None})
                last_pos.pop(str(tg.get('id')), None)
            elif typ == 'player-selfkilled-player':
                cur['events'].append({'t': rel, 'k': 'kill', 'by': str(a.get('id')), 'on': str(a.get('id')), 'w': None})
            elif typ == 'player-damaged-player':
                hp = ((tg.get('state') or {}).get('round') or {}).get('currentHealth')
                cur['events'].append({'t': rel, 'k': 'dmg', 'by': str(a.get('id')), 'on': str(tg.get('id')), 'hp': hp})
            elif typ == 'player-used-ability':
                kind = KIND_OF.get(str((tg or {}).get('id')), 'recon')
                cur['events'].append({'t': rel, 'k': 'ab', 'by': str(a.get('id')), 'a': kind})
            elif typ == 'player-completed-plantBomb':
                cur['events'].append({'t': rel, 'k': 'plant', 'by': str(a.get('id'))})
            elif typ == 'player-completed-defuseBomb':
                cur['events'].append({'t': rel, 'k': 'defuse', 'by': str(a.get('id'))})
            elif typ == 'team-won-round':
                cur['winner'] = str(a.get('id')); cur['t1'] = rel
                cur['gameKills'] = dict(game_kills); cur['gameWeapons'] = {k: dict(v) for k, v in game_weapons.items()}
                cur['teams'] = {pid: player_team.get(pid) for pid in (cur['snaps'][0][1] if cur['snaps'] else {})}
                cur['side'] = {tid: team_side.get(tid) for tid in set(cur['teams'].values())}
                cur = None
    return [r for r in rounds if r.get('winner') and r.get('snaps') and r.get('map')]

def clean(cells):
    """Keeps the largest connected area and fills pinholes, so the map has no islands or specks."""
    cells = set(cells)
    for _ in range(2):
        add = set()
        for x, y in cells:
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                c = (x + dx, y + dy)
                if c not in cells and sum((c[0] + a, c[1] + b) in cells for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1))) >= 3: add.add(c)
        cells |= add
    best, seen = set(), set()
    for start in cells:
        if start in seen: continue
        comp, stack = set(), [start]
        while stack:
            c = stack.pop()
            if c in seen or c not in cells: continue
            seen.add(c); comp.add(c)
            stack += [(c[0] + 1, c[1]), (c[0] - 1, c[1]), (c[0], c[1] + 1), (c[0], c[1] - 1)]
        if len(comp) > len(best): best = comp
    return best

WIDE_GAP = 3   # a shot across this many unwalked cells crossed open air, not a wall
MAX_SHOT = 5000   # longer 'shots' come from stale positions after a teleport

def open_air(cells, segments):
    """Adds the open space that shots flew through: wide gaps on a shot's line become floor."""
    cells = set(cells); added = set()
    for a, b in segments:
        n = max(1, int(max(abs(b[0] - a[0]), abs(b[1] - a[1])) / (CELL / 2)))
        line = []
        for i in range(n + 1):
            k = i / n; c = (round((a[0] + (b[0] - a[0]) * k) / CELL), round((a[1] + (b[1] - a[1]) * k) / CELL))
            if not line or line[-1] != c: line.append(c)
        run = []
        for c in line + [None]:
            if c is not None and c not in cells: run.append(c); continue
            if len(run) >= WIDE_GAP:
                for x, y in run:
                    for dx in (-1, 0, 1):
                        for dy in (-1, 0, 1): added.add((x + dx, y + dy))
            run = []
    return cells | added

def find_clutch(r):
    teams = r['teams']; alive = set(teams); planted = False
    for e in r['events']:
        if e['k'] == 'plant': planted = True
        if e['k'] != 'kill': continue
        alive.discard(e['on'])
        by_team = defaultdict(list)
        for pid in alive: by_team[teams.get(pid)].append(pid)
        if len(by_team) != 2: continue
        lone = [tid for tid, ps in by_team.items() if len(ps) == 1]
        other = [tid for tid, ps in by_team.items() if len(ps) >= 2]
        if lone and other:
            tid = lone[0]
            return {'start': e['t'], 'clutcher': by_team[tid][0], 'team': tid, 'vs': len(by_team[other[0]]),
                    'won': r['winner'] == tid, 'side': r['side'].get(tid), 'planted': planted}
    return None

def props(r, c):
    """Facts about how the clutch played out, for the different bets."""
    after = [e for e in r['events'] if e['t'] > c['start']]
    kills = sum(1 for e in after if e['k'] == 'kill' and e['by'] == c['clutcher'] and e['on'] != c['clutcher'])
    deaths = [e for e in after if e['k'] == 'kill']
    first = deaths[0] if deaths else None
    next_death = None if not first else ('pro' if first['on'] == c['clutcher'] else 'enemy')
    survived = not any(e['k'] == 'kill' and e['on'] == c['clutcher'] for e in after)
    planted = any(e['k'] == 'plant' for e in r['events'])
    defused = any(e['k'] == 'defuse' for e in r['events'])
    spike = 'none' if not planted else ('defused' if defused else 'standing')
    return {'kills': kills, 'next': next_death, 'survived': survived, 'spike': spike, 'planted': planted}

def main(root, out):
    game_map, game_teams, names = {}, {}, {}
    with open(os.path.join(root, 'meta', 'games.csv')) as f:
        for row in csv.DictReader(f):
            if row['title'] == 'val':
                game_map[row['game_id']] = row['map']
                game_teams[row['game_id']] = {row['team1_id']: row['team1_name'], row['team2_id']: row['team2_name']}
    events = {}
    with open(os.path.join(root, 'val', 'series.csv')) as f:
        for row in csv.DictReader(f): events[row['series_id']] = row['event']
    map_cells = defaultdict(set); shots = defaultdict(list); found = []
    feeds = sorted(os.path.join(root, 'val', f) for f in os.listdir(os.path.join(root, 'val')) if f.endswith('.zst'))
    for f in feeds:
        sid = os.path.basename(f).split('_')[1]
        for r in read_feed(f, game_map, map_cells, names, shots):
            c = find_clutch(r)
            if not c: continue
            r['event'] = events.get(sid, ''); r['team_names'] = game_teams.get(r.get('game'), {})
            secs = r['t1'] - c['start']
            dense = len([s for s in r['snaps'] if s[0] >= c['start']]) / max(1, secs)
            found.append((r, c, secs, dense))
    # betting odds: how often pros win 1 v N, by spike state, across every clutch found
    tally = defaultdict(lambda: [0, 0])
    for r, c, _, _ in found:
        k = f"{min(c['vs'], 4)}-{int(c['planted'])}"; tally[k][1] += 1; tally[k][0] += int(c['won'])
    odds = {k: {'wins': w, 'rounds': n} for k, (w, n) in tally.items()}
    # how real clutches play out, for the odds of every kind of bet
    kills = defaultdict(lambda: [0, 0, 0, 0]); nxt = [0, 0]; surv = [0, 0]; dfz = [0, 0]
    for r, c, _, _ in found:
        p = props(r, c); kills[str(min(c['vs'], 4))][min(p['kills'], 3)] += 1
        if p['next']: nxt[0] += p['next'] == 'pro'; nxt[1] += 1
        surv[0] += p['survived']; surv[1] += 1
        if p['spike'] != 'none': dfz[0] += p['spike'] == 'defused'; dfz[1] += 1
    stats = {'kills': dict(kills), 'nextPro': nxt, 'survive': surv, 'defuse': dfz}
    # keep the most watchable clutches per map: dense data, 6..30 s long, both outcomes
    by_map = defaultdict(list)
    for r, c, secs, dense in found:
        if 5 <= secs <= 30 and dense >= 0.8: by_map[r['map']].append((r, c, secs, dense))
    keys = {m: f'map{i + 1}' for i, m in enumerate(sorted(by_map))}
    moments = []
    for m, lst in by_map.items():
        c9 = lambda x: 'cloud9' in x[0]['team_names'].get(x[1]['team'], '').lower()
        lst.sort(key=lambda x: (c9(x), x[1]['vs'], x[3]), reverse=True)
        won = [x for x in lst if x[1]['won']][:PER_MAP // 2]; lost = [x for x in lst if not x[1]['won']][:PER_MAP - len(won)]
        for r, c, secs, dense in won + lost:
            a = c['start'] - LEAD_S
            tn = r['team_names']; other = next((t for t in set(r['teams'].values()) if t != c['team']), None)
            moments.append({'map': keys[m], 'clutch': c, 'props': props(r, c), 'from': a, 'end': r['t1'], 'teams': r['teams'],
                            'names': {pid: names.get(pid, '?') for pid in r['teams']}, 'event': r['event'],
                            'gear': {pid: {'load': r.get('gear', {}).get(pid, {}).get('load', 0), 'k': r.get('gameKills', {}).get(pid, 0), 'wk': r.get('gameWeapons', {}).get(pid, {})} for pid in r['teams']},
                            'teamName': tn.get(c['team'], ''), 'enemyName': tn.get(other, ''),
                            'snaps': [s for s in r['snaps'] if a <= s[0] <= r['t1'] + 0.5],
                            'events': [e for e in r['events'] if (e['k'] != 'dmg' or a <= e['t']) and e['t'] <= r['t1'] + 0.5]})
    maps = {keys[m]: sorted(clean(open_air(clean(map_cells[m]), shots[m]))) for m in keys}
    json.dump({'cell': CELL, 'maps': maps, 'moments': moments, 'odds': odds, 'stats': stats}, open(out, 'w'))
    print('stats', stats)
    print('clutches', len(found), 'kept', len(moments), 'maps', {keys[m]: len(maps[keys[m]]) for m in keys})
    print('won', sum(x['clutch']['won'] for x in moments), 'odds', odds)

main(sys.argv[1], sys.argv[2])
