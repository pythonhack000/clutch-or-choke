#!/usr/bin/env python3
"""Extract pro clutch moments from GRID data feeds into game moments format.

Reads GRID event feeds and outputs public/moments.local.json.
Never outputs player names, team names, tournament names, IDs, or coordinates.
"""

import argparse
import csv
import json
import os
import re
import subprocess
import sys
from collections import defaultdict
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Set, Tuple

# Supported map names from src/game/maps.ts
MAP_NAMES = [
    'Harbor',
    'Foundry',
    'Canal',
    'Silo',
    'Terminal',
    'Refinery',
]

# Fixed lookup mapping real/internal map names to our fictitious map names
REAL_MAP_LOOKUP = {
    'ascent': 'Harbor',
    'bind': 'Foundry',
    'duality': 'Foundry',
    'bonsai': 'Foundry',
    'haven': 'Canal',
    'triad': 'Canal',
    'split': 'Silo',
    'icebox': 'Terminal',
    'port': 'Terminal',
    'breeze': 'Refinery',
    'foxtrot': 'Refinery',
    'fracture': 'Harbor',
    'canyon': 'Harbor',
    'lotus': 'Foundry',
    'jam': 'Foundry',
    'pearl': 'Canal',
    'pitt': 'Canal',
    'sunset': 'Silo',
    'jubilee': 'Silo',
    'abyss': 'Terminal',
    'base': 'Terminal',
}


def sanitize_map_name(raw_name: Optional[str]) -> str:
    """Map any real or code map name to one of the 6 game map names."""
    if not raw_name or not isinstance(raw_name, str):
        return MAP_NAMES[0]
    
    clean = raw_name.strip().lower()
    clean = re.sub(r'[^a-z0-9]', '', clean)
    
    if clean in REAL_MAP_LOOKUP:
        return REAL_MAP_LOOKUP[clean]
    
    # Deterministic fallback based on hash
    h = sum(ord(c) for c in clean)
    return MAP_NAMES[h % len(MAP_NAMES)]


def normalize_side(side_str: Optional[str]) -> Optional[str]:
    """Normalize team or player side to 'attack' or 'defense', or None when unknown."""
    if not side_str or not isinstance(side_str, str):
        return None
    s = side_str.strip().lower()
    if any(k in s for k in ['def', 'ct', 'blue', 'guard']):
        return 'defense'
    return 'attack'


def parse_timestamp(val: Any) -> Optional[datetime]:
    """Parse timestamp from ISO string, milliseconds or seconds."""
    if val is None:
        return None
    if isinstance(val, (int, float)):
        # If milliseconds timestamp
        if val > 1e11:
            val = val / 1000.0
        return datetime.fromtimestamp(val, tz=timezone.utc)
    if isinstance(val, str):
        s = val.strip()
        if not s:
            return None
        # Handle numeric string
        try:
            num = float(s)
            if num > 1e11:
                num = num / 1000.0
            return datetime.fromtimestamp(num, tz=timezone.utc)
        except ValueError:
            pass
        # Handle ISO format
        s = s.replace('Z', '+00:00')
        try:
            return datetime.fromisoformat(s)
        except ValueError:
            pass
    return None


def read_feed_lines(feed_path: str):
    """Yield lines from .jsonl or .jsonl.zst file using zstd command line tool if compressed."""
    if feed_path.endswith('.zst'):
        proc = subprocess.Popen(
            ['zstd', '-dc', feed_path],
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            text=True,
            encoding='utf-8',
        )
        try:
            for line in proc.stdout:
                yield line
        finally:
            if proc.stdout:
                proc.stdout.close()
            proc.wait()
    else:
        with open(feed_path, 'r', encoding='utf-8') as f:
            for line in f:
                yield line


def load_invalid_games(data_dir: str) -> Tuple[Set[str], Dict[str, str]]:
    """Read meta/games.csv to find invalid session games and map names."""
    invalid_games = set()
    game_maps = {}
    
    possible_paths = [
        os.path.join(data_dir, 'meta', 'games.csv'),
        os.path.join(data_dir, 'games.csv'),
    ]
    
    for path in possible_paths:
        if os.path.isfile(path):
            try:
                with open(path, 'r', encoding='utf-8') as f:
                    reader = csv.DictReader(f)
                    for row in reader:
                        gid = row.get('id') or row.get('game_id') or row.get('gameId')
                        if not gid:
                            continue
                        
                        valid_val = row.get('session_valid') or row.get('sessionValid') or row.get('valid')
                        if valid_val is not None:
                            val_str = str(valid_val).strip().lower()
                            if val_str in ('false', '0', 'f', 'no', 'invalid'):
                                invalid_games.add(gid)
                        
                        map_val = row.get('map') or row.get('map_name') or row.get('mapName')
                        if map_val:
                            game_maps[gid] = map_val
            except Exception as e:
                print(f"Warning: could not read {path}: {e}", file=sys.stderr)
            break
            
    return invalid_games, game_maps


def list_series_feeds(data_dir: str, limit_series: Optional[int] = None) -> List[str]:
    """Find feed file paths in val/, ordered newest first if series.csv is present."""
    val_dir = os.path.join(data_dir, 'val')
    if not os.path.isdir(val_dir):
        val_dir = data_dir
        
    series_csv = os.path.join(val_dir, 'series.csv')
    if not os.path.isfile(series_csv):
        series_csv = os.path.join(data_dir, 'series.csv')
        
    feed_files = []
    
    if os.path.isfile(series_csv):
        try:
            with open(series_csv, 'r', encoding='utf-8') as f:
                reader = csv.DictReader(f)
                rows = list(reader)
                
                # Check for timestamp/date column to sort newest first
                date_col = None
                for col in ('startTime', 'started_at', 'start_time', 'date', 'created_at', 'timestamp'):
                    if col in reader.fieldnames:
                        date_col = col
                        break
                        
                if date_col:
                    rows.sort(key=lambda r: r.get(date_col, ''), reverse=True)
                else:
                    rows.reverse()
                    
                series_ids = []
                for r in rows:
                    sid = r.get('id') or r.get('series_id') or r.get('seriesId')
                    if sid and sid not in series_ids:
                        series_ids.append(sid)
                        
                for sid in series_ids:
                    # Check possible feed filename patterns
                    for pattern in [
                        os.path.join(val_dir, f'events_{sid}_grid.jsonl.zst'),
                        os.path.join(val_dir, f'events_{sid}_grid.jsonl'),
                        os.path.join(val_dir, f'{sid}.jsonl.zst'),
                        os.path.join(val_dir, f'{sid}.jsonl'),
                    ]:
                        if os.path.isfile(pattern):
                            feed_files.append(pattern)
                            break
        except Exception as e:
            print(f"Warning: could not process {series_csv}: {e}", file=sys.stderr)
            
    if not feed_files and os.path.isdir(val_dir):
        # Scan files in val_dir
        entries = []
        for fname in os.listdir(val_dir):
            if fname.endswith(('.jsonl.zst', '.jsonl')):
                fpath = os.path.join(val_dir, fname)
                entries.append((os.path.getmtime(fpath), fpath))
        entries.sort(reverse=True)
        feed_files = [fpath for _, fpath in entries]
        
    if limit_series is not None and limit_series > 0:
        feed_files = feed_files[:limit_series]
        
    return feed_files


def extract_moments_from_feed(
    feed_path: str,
    invalid_games: Set[str],
    game_maps: Dict[str, str],
) -> Tuple[List[Dict[str, Any]], Dict[Tuple[int, bool, str], Dict[str, int]]]:
    """Parse one feed file, returning extracted moments and reads statistics."""
    moments: List[Dict[str, Any]] = []
    reads_stats: Dict[Tuple[int, bool, str], Dict[str, int]] = defaultdict(lambda: {'wins': 0, 'rounds': 0})
    
    current_game_id: Optional[str] = None
    current_map_name: str = MAP_NAMES[0]
    roster: Dict[str, Dict[str, Any]] = {}  # pid -> {'teamId': str, 'side': str}
    
    in_round = False
    round_valid = True
    round_start_time: Optional[datetime] = None
    freezetime_end_time: Optional[datetime] = None
    spike_planted = False
    plant_time: Optional[datetime] = None
    alive_players: Set[str] = set()
    moment_recorded_for_round = False
    candidate_moment: Optional[Dict[str, Any]] = None
    
    def update_roster_from_state(state: Dict[str, Any]):
        nonlocal current_map_name
        if not isinstance(state, dict):
            return
            
        own_id = state.get('id')
        own_side = normalize_side(state.get('side'))
        if own_id and own_side and state.get('teamId') and 'teams' not in state:
            roster[str(own_id)] = {'teamId': str(state['teamId']), 'side': own_side}

        teams = state.get('teams')
        if isinstance(teams, list):
            for team in teams:
                if not isinstance(team, dict):
                    continue
                team_id = str(team.get('id') or team.get('teamId') or '')
                team_side = normalize_side(team.get('side'))
                players = team.get('players', [])
                if isinstance(players, list):
                    for p in players:
                        if isinstance(p, dict):
                            pid = str(p.get('id') or '')
                            pside = normalize_side(p.get('side')) or team_side
                            if pid:
                                roster[pid] = {'teamId': team_id, 'side': pside or roster.get(pid, {}).get('side')}
                        elif isinstance(p, (str, int)):
                            pid = str(p)
                            if pid:
                                roster[pid] = {'teamId': team_id, 'side': team_side or roster.get(pid, {}).get('side')}
                                
        # Check map in state
        game_state = state.get('game')
        if isinstance(game_state, dict):
            raw_map = game_state.get('map') or game_state.get('mapName')
            if raw_map:
                current_map_name = sanitize_map_name(raw_map)
        raw_map = state.get('map') or state.get('mapName')
        if raw_map:
            current_map_name = sanitize_map_name(raw_map)

    def check_for_moment(event: Dict[str, Any]):
        nonlocal moment_recorded_for_round, candidate_moment
        if not in_round or moment_recorded_for_round or not round_valid:
            return
            
        team_alive: Dict[str, Set[str]] = defaultdict(set)
        for pid in alive_players:
            pinfo = roster.get(pid)
            if pinfo and pinfo.get('teamId'):
                team_alive[pinfo['teamId']].add(pid)
                
        # Must have exactly 2 teams tracked with living players
        if len(team_alive) != 2:
            return
            
        teams = list(team_alive.keys())
        t1, t2 = teams[0], teams[1]
        c1, c2 = len(team_alive[t1]), len(team_alive[t2])
        
        clutcher_team = None
        opponents_count = 0
        clutcher_id = None
        
        if c1 == 1 and 2 <= c2 <= 5:
            clutcher_team = t1
            clutcher_id = next(iter(team_alive[t1]))
            opponents_count = c2
        elif c2 == 1 and 2 <= c1 <= 5:
            clutcher_team = t2
            clutcher_id = next(iter(team_alive[t2]))
            opponents_count = c1
            
        if clutcher_id is None:
            return
            
        moment_recorded_for_round = True
        clutcher_side = roster.get(clutcher_id, {}).get('side') or 'attack'
        
        # Calculate time left
        occurred_at = parse_timestamp(event.get('occurredAt'))
        if spike_planted and plant_time is not None and occurred_at is not None:
            elapsed = (occurred_at - plant_time).total_seconds()
            time_left = max(0.0, 45.0 - elapsed)
        elif freezetime_end_time is not None and occurred_at is not None:
            elapsed = (occurred_at - freezetime_end_time).total_seconds()
            time_left = max(0.0, 100.0 - elapsed)
        elif round_start_time is not None and occurred_at is not None:
            elapsed = (occurred_at - round_start_time).total_seconds()
            time_left = max(0.0, 100.0 - elapsed)
        else:
            time_left = 100.0
            
        time_left_s = max(0, int(round(time_left)))
        
        candidate_moment = {
            'clutcher_id': clutcher_id,
            'clutcher_team_id': clutcher_team,
            'clutcher_side': clutcher_side,
            'opponents': opponents_count,
            'spikePlanted': spike_planted,
            'timeLeftS': time_left_s,
            'map': current_map_name,
        }

    for line in read_feed_lines(feed_path):
        line = line.strip()
        if not line:
            continue
        try:
            envelope = json.loads(line)
        except Exception:
            continue
            
        if not isinstance(envelope, dict):
            continue
            
        # Update game id if envelope specifies it
        env_game_id = envelope.get('gameId') or envelope.get('game_id')
        if env_game_id:
            current_game_id = str(env_game_id)
            if current_game_id in game_maps:
                current_map_name = sanitize_map_name(game_maps[current_game_id])
                
        events = envelope.get('events', [])
        if not isinstance(events, list):
            continue
            
        for event in events:
            if not isinstance(event, dict):
                continue
            if 'occurredAt' not in event and envelope.get('occurredAt'):
                event = {**event, 'occurredAt': envelope['occurredAt']}
                
            event_type = event.get('type', '')
            actor = event.get('actor') or {}
            target = event.get('target') or {}
            
            # Check player states & rosters
            if isinstance(actor, dict) and isinstance(actor.get('state'), dict):
                update_roster_from_state(actor['state'])
            if isinstance(target, dict) and isinstance(target.get('state'), dict):
                update_roster_from_state(target['state'])
                
            # Game round lifecycle
            if event_type == 'game-started-round':
                in_round = True
                moment_recorded_for_round = False
                candidate_moment = None
                spike_planted = False
                plant_time = None
                freezetime_end_time = None
                round_start_time = parse_timestamp(event.get('occurredAt'))
                
                # Check game id
                actor_game_id = actor.get('id') or (actor.get('state', {}).get('game', {}).get('id'))
                if actor_game_id:
                    current_game_id = str(actor_game_id)
                    if current_game_id in game_maps:
                        current_map_name = sanitize_map_name(game_maps[current_game_id])
                        
                round_valid = current_game_id not in invalid_games if current_game_id else True
                
                # All known roster players are alive at round start
                alive_players = set(roster.keys())
                
            elif event_type == 'round-ended-freezetime':
                freezetime_end_time = parse_timestamp(event.get('occurredAt'))
                
            elif event_type == 'player-completed-plantBomb':
                spike_planted = True
                plant_time = parse_timestamp(event.get('occurredAt'))
                
            elif event_type in ('player-killed-player', 'player-teamkilled-player'):
                victim_id = str(target.get('id') or '')
                if victim_id in alive_players:
                    alive_players.remove(victim_id)
                check_for_moment(event)
                
            elif event_type == 'player-selfkilled-player':
                victim_id = str(actor.get('id') or '')
                if victim_id in alive_players:
                    alive_players.remove(victim_id)
                check_for_moment(event)
                
            elif event_type in ('player-selfrevived-player', 'player-revived-player'):
                revived_id = str(target.get('id') or actor.get('id') or '')
                if revived_id and revived_id in roster:
                    alive_players.add(revived_id)
                    
            elif event_type == 'team-won-round':
                in_round = False
                if candidate_moment is not None and round_valid:
                    winning_team_id = str(actor.get('id') or actor.get('state', {}).get('team', {}).get('id') or '')
                    state_delta = actor.get('stateDelta', {})
                    win_type = ''
                    if isinstance(state_delta, dict):
                        round_delta = state_delta.get('round', {})
                        if isinstance(round_delta, dict):
                            win_type = round_delta.get('winType', '')
                            
                    clutcher_team_id = candidate_moment['clutcher_team_id']
                    clutcher_id = candidate_moment['clutcher_id']
                    clutcher_won = (winning_team_id == clutcher_team_id)
                    clutcher_alive_at_end = (clutcher_id in alive_players)
                    
                    if clutcher_won:
                        if win_type == 'opponentEliminated':
                            ending = 'fight'
                        else:
                            ending = 'spike'
                    else:
                        if not clutcher_alive_at_end:
                            ending = 'choke'
                        else:
                            ending = 'save'
                            
                    sit_key = (
                        candidate_moment['opponents'],
                        candidate_moment['spikePlanted'],
                        candidate_moment['clutcher_side'],
                    )
                    reads_stats[sit_key]['rounds'] += 1
                    if ending in ('fight', 'spike'):
                        reads_stats[sit_key]['wins'] += 1
                        
                    moments.append({
                        'map': candidate_moment['map'],
                        'clutcherSide': candidate_moment['clutcher_side'],
                        'opponents': candidate_moment['opponents'],
                        'spikePlanted': candidate_moment['spikePlanted'],
                        'timeLeftS': candidate_moment['timeLeftS'],
                        'ending': ending,
                    })
                    candidate_moment = None

    return moments, reads_stats


def process_feeds(
    data_dir: str,
    output_path: str,
    limit_series: Optional[int] = None,
    per_ending: Optional[int] = None,
) -> Dict[str, Any]:
    """Process all target feeds and write output JSON."""
    invalid_games, game_maps = load_invalid_games(data_dir)
    feed_files = list_series_feeds(data_dir, limit_series=limit_series)
    
    all_raw_moments: List[Dict[str, Any]] = []
    combined_reads_stats: Dict[Tuple[int, bool, str], Dict[str, int]] = defaultdict(lambda: {'wins': 0, 'rounds': 0})
    
    for feed_path in feed_files:
        feed_moments, feed_reads = extract_moments_from_feed(feed_path, invalid_games, game_maps)
        all_raw_moments.extend(feed_moments)
        for sit_key, counts in feed_reads.items():
            combined_reads_stats[sit_key]['rounds'] += counts['rounds']
            combined_reads_stats[sit_key]['wins'] += counts['wins']
            
    # Apply per-ending cap if requested
    if per_ending is not None and per_ending > 0:
        by_ending = defaultdict(list)
        for m in all_raw_moments:
            by_ending[m['ending']].append(m)
        capped_moments = []
        for ending in ('fight', 'spike', 'choke', 'save'):
            capped_moments.extend(by_ending[ending][:per_ending])
        all_raw_moments = capped_moments

    # Build final Moment objects (only standard fields, synthetic IDs and labels)
    moments_output = []
    for i, m in enumerate(all_raw_moments, start=1):
        moments_output.append({
            'id': f'moment-{i:03d}',
            'map': m['map'],
            'clutcherSide': m['clutcherSide'],
            'opponents': m['opponents'],
            'spikePlanted': m['spikePlanted'],
            'timeLeftS': m['timeLeftS'],
            'ending': m['ending'],
            'label': 'Pro moment',
        })
        
    # Build reads output
    reads_output = []
    for (opponents, spike_planted, clutcher_side), counts in sorted(combined_reads_stats.items()):
        reads_output.append({
            'opponents': opponents,
            'spikePlanted': spike_planted,
            'clutcherSide': clutcher_side,
            'wins': counts['wins'],
            'rounds': counts['rounds'],
        })
        
    result = {
        'moments': moments_output,
        'reads': reads_output,
    }
    
    os.makedirs(os.path.dirname(os.path.abspath(output_path)), exist_ok=True)
    with open(output_path, 'w', encoding='utf-8') as f:
        json.dump(result, f, indent=2)
        f.write('\n')
        
    return result


def main():
    parser = argparse.ArgumentParser(description="Extract pro clutch moments from GRID feeds.")
    parser.add_argument(
        '--data-dir',
        default=os.environ.get('STL_DATA_DIR', '../stl-hackathon-2026-grid-starter'),
        help="Path to GRID starter directory (default: $STL_DATA_DIR or ../stl-hackathon-2026-grid-starter)",
    )
    parser.add_argument(
        '--output',
        default='public/moments.local.json',
        help="Path to output json file (default: public/moments.local.json)",
    )
    parser.add_argument(
        '--series',
        type=int,
        default=None,
        help="Number of series feeds to scan (newest first from val/series.csv)",
    )
    parser.add_argument(
        '--per-ending',
        type=int,
        default=None,
        help="Cap per ending to keep the pack balanced",
    )
    
    args = parser.parse_args()
    
    result = process_feeds(
        data_dir=args.data_dir,
        output_path=args.output,
        limit_series=args.series,
        per_ending=args.per_ending,
    )
    print(f"Extracted {len(result['moments'])} moments and {len(result['reads'])} situation reads to {args.output}")


if __name__ == '__main__':
    main()
