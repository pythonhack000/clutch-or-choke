#!/usr/bin/env python3
"""Tests for moments extractor using synthetic feed data."""

import json
import os
import shutil
import subprocess
import tempfile
import unittest
from datetime import datetime, timezone
import importlib.util

# Import extract-moments module directly
spec = importlib.util.spec_from_file_location(
    "extract_moments",
    os.path.join(os.path.dirname(__file__), "extract-moments.py"),
)
extract_moments = importlib.util.module_from_spec(spec)
spec.loader.exec_module(extract_moments)

MAP_NAMES = extract_moments.MAP_NAMES


class TestExtractMoments(unittest.TestCase):
    def setUp(self):
        self.test_dir = tempfile.mkdtemp(prefix="clutch_test_")

    def tearDown(self):
        shutil.rmtree(self.test_dir)

    def _create_synthetic_feed(
        self,
        rounds_data,
        game_id="game-1",
        map_name="Ascent",
        use_zstd=False,
    ):
        """Helper to build a synthetic event stream JSON lines file."""
        lines = []

        # Roster: 5 vs 5
        # Team Attack: p1..p5
        # Team Defense: p6..p10
        roster_event = {
            "type": "game-started-game",
            "occurredAt": "2026-05-10T12:00:00.000Z",
            "actor": {
                "type": "game",
                "id": game_id,
                "state": {
                    "game": {"id": game_id, "map": map_name},
                    "teams": [
                        {
                            "id": "team-attack",
                            "side": "attack",
                            "players": [
                                {"id": f"p{i}", "side": "attack"} for i in range(1, 6)
                            ],
                        },
                        {
                            "id": "team-defense",
                            "side": "defense",
                            "players": [
                                {"id": f"p{i}", "side": "defense"} for i in range(6, 11)
                            ],
                        },
                    ],
                },
            },
        }
        lines.append(json.dumps({"gameId": game_id, "events": [roster_event]}))

        for r in rounds_data:
            events = []
            # round start
            events.append({
                "type": "game-started-round",
                "occurredAt": r.get("start_time", "2026-05-10T12:01:00.000Z"),
                "actor": {"id": game_id, "type": "game"},
            })

            if r.get("freezetime_end"):
                events.append({
                    "type": "round-ended-freezetime",
                    "occurredAt": r["freezetime_end"],
                })

            if r.get("plant_time"):
                events.append({
                    "type": "player-completed-plantBomb",
                    "occurredAt": r["plant_time"],
                    "actor": {"id": "p1", "type": "player"},
                })

            for kill in r.get("kills", []):
                events.append({
                    "type": "player-killed-player",
                    "occurredAt": kill["time"],
                    "actor": {"id": kill.get("killer", "p1"), "type": "player"},
                    "target": {"id": kill["victim"], "type": "player"},
                })

            for revive in r.get("revives", []):
                events.append({
                    "type": "player-selfrevived-player",
                    "occurredAt": revive["time"],
                    "actor": {"id": revive["player"], "type": "player"},
                    "target": {"id": revive["player"], "type": "player"},
                })

            # round end
            events.append({
                "type": "team-won-round",
                "occurredAt": r.get("end_time", "2026-05-10T12:02:00.000Z"),
                "actor": {
                    "id": r["winner_team"],
                    "type": "team",
                    "stateDelta": {
                        "round": {"winType": r.get("win_type", "opponentEliminated")}
                    },
                },
            })

            lines.append(json.dumps({"gameId": game_id, "events": events}))

        feed_path = os.path.join(self.test_dir, "val", "events_test-series_grid.jsonl")
        os.makedirs(os.path.dirname(feed_path), exist_ok=True)
        with open(feed_path, "w", encoding="utf-8") as f:
            f.write("\n".join(lines) + "\n")

        if use_zstd:
            zst_path = feed_path + ".zst"
            subprocess.run(["zstd", "-q", "-f", feed_path, "-o", zst_path], check=True)
            os.remove(feed_path)
            return zst_path

        return feed_path

    def test_four_endings(self):
        """Test extraction for fight, spike, choke, save endings."""
        rounds = [
            # 1. FIGHT ending: 1 attacker (p1) vs 3 defenders (p6, p7, p8 alive, p9, p10 dead)
            # p2, p3, p4, p9, p10 die first. Then p6, p7, p8 die. Attacker wins by opponentEliminated.
            {
                "start_time": "2026-05-10T12:01:00.000Z",
                "freezetime_end": "2026-05-10T12:01:10.000Z",
                "kills": [
                    {"time": "2026-05-10T12:01:20.000Z", "killer": "p6", "victim": "p2"},
                    {"time": "2026-05-10T12:01:22.000Z", "killer": "p6", "victim": "p3"},
                    {"time": "2026-05-10T12:01:24.000Z", "killer": "p6", "victim": "p4"},
                    {"time": "2026-05-10T12:01:25.000Z", "killer": "p1", "victim": "p9"},
                    {"time": "2026-05-10T12:01:26.000Z", "killer": "p1", "victim": "p10"},
                    # Moment triggers here when p5 dies (p1 alive vs p6, p7, p8 alive = 1 v 3)
                    {"time": "2026-05-10T12:01:30.000Z", "killer": "p6", "victim": "p5"},
                    # Then p1 kills the rest
                    {"time": "2026-05-10T12:01:35.000Z", "killer": "p1", "victim": "p6"},
                    {"time": "2026-05-10T12:01:40.000Z", "killer": "p1", "victim": "p7"},
                    {"time": "2026-05-10T12:01:45.000Z", "killer": "p1", "victim": "p8"},
                ],
                "winner_team": "team-attack",
                "win_type": "opponentEliminated",
                "end_time": "2026-05-10T12:01:50.000Z",
            },
            # 2. SPIKE ending: 1 defender (p6) vs 2 attackers (p1, p2), spike planted.
            # Defender wins by bombDefused.
            {
                "start_time": "2026-05-10T12:02:00.000Z",
                "freezetime_end": "2026-05-10T12:02:10.000Z",
                "plant_time": "2026-05-10T12:02:25.000Z",
                "kills": [
                    {"time": "2026-05-10T12:02:20.000Z", "killer": "p1", "victim": "p7"},
                    {"time": "2026-05-10T12:02:21.000Z", "killer": "p1", "victim": "p8"},
                    {"time": "2026-05-10T12:02:22.000Z", "killer": "p1", "victim": "p9"},
                    {"time": "2026-05-10T12:02:23.000Z", "killer": "p6", "victim": "p3"},
                    {"time": "2026-05-10T12:02:24.000Z", "killer": "p6", "victim": "p4"},
                    {"time": "2026-05-10T12:02:25.000Z", "killer": "p6", "victim": "p5"},
                    # Moment triggers when p10 dies: p6 (defense) left vs p1, p2 (attack)
                    {"time": "2026-05-10T12:02:30.000Z", "killer": "p1", "victim": "p10"},
                ],
                "winner_team": "team-defense",
                "win_type": "bombDefused",
                "end_time": "2026-05-10T12:02:50.000Z",
            },
            # 3. CHOKE ending: 1 attacker (p1) vs 2 defenders (p6, p7). Attacker dies, defense wins.
            {
                "start_time": "2026-05-10T12:03:00.000Z",
                "freezetime_end": "2026-05-10T12:03:10.000Z",
                "kills": [
                    {"time": "2026-05-10T12:03:15.000Z", "killer": "p6", "victim": "p2"},
                    {"time": "2026-05-10T12:03:16.000Z", "killer": "p6", "victim": "p3"},
                    {"time": "2026-05-10T12:03:17.000Z", "killer": "p6", "victim": "p4"},
                    {"time": "2026-05-10T12:03:18.000Z", "killer": "p1", "victim": "p8"},
                    {"time": "2026-05-10T12:03:19.000Z", "killer": "p1", "victim": "p9"},
                    {"time": "2026-05-10T12:03:20.000Z", "killer": "p1", "victim": "p10"},
                    # Moment triggers: p1 vs p6, p7
                    {"time": "2026-05-10T12:03:25.000Z", "killer": "p6", "victim": "p5"},
                    # Attacker dies
                    {"time": "2026-05-10T12:03:35.000Z", "killer": "p6", "victim": "p1"},
                ],
                "winner_team": "team-defense",
                "win_type": "opponentEliminated",
                "end_time": "2026-05-10T12:03:40.000Z",
            },
            # 4. SAVE ending: 1 attacker (p1) vs 2 defenders (p6, p7). Attacker lives, defense wins on timeExpired.
            {
                "start_time": "2026-05-10T12:04:00.000Z",
                "freezetime_end": "2026-05-10T12:04:10.000Z",
                "kills": [
                    {"time": "2026-05-10T12:04:15.000Z", "killer": "p6", "victim": "p2"},
                    {"time": "2026-05-10T12:04:16.000Z", "killer": "p6", "victim": "p3"},
                    {"time": "2026-05-10T12:04:17.000Z", "killer": "p6", "victim": "p4"},
                    {"time": "2026-05-10T12:04:18.000Z", "killer": "p1", "victim": "p8"},
                    {"time": "2026-05-10T12:04:19.000Z", "killer": "p1", "victim": "p9"},
                    {"time": "2026-05-10T12:04:20.000Z", "killer": "p1", "victim": "p10"},
                    # Moment triggers: p1 vs p6, p7
                    {"time": "2026-05-10T12:04:25.000Z", "killer": "p6", "victim": "p5"},
                ],
                "winner_team": "team-defense",
                "win_type": "timeExpired",
                "end_time": "2026-05-10T12:04:50.000Z",
            },
        ]

        self._create_synthetic_feed(rounds, game_id="game-1", map_name="Bind")
        out_file = os.path.join(self.test_dir, "moments.local.json")

        result = extract_moments.process_feeds(
            data_dir=self.test_dir,
            output_path=out_file,
        )

        moments = result["moments"]
        self.assertEqual(len(moments), 4)

        # 1. Fight ending
        self.assertEqual(moments[0]["ending"], "fight")
        self.assertEqual(moments[0]["clutcherSide"], "attack")
        self.assertEqual(moments[0]["opponents"], 3)
        self.assertFalse(moments[0]["spikePlanted"])
        # Freezetime ended at 12:01:10, death occurred at 12:01:30 -> 100 - 20 = 80s left
        self.assertEqual(moments[0]["timeLeftS"], 80)
        self.assertEqual(moments[0]["map"], "Foundry")  # Bind maps to Foundry

        # 2. Spike ending
        self.assertEqual(moments[1]["ending"], "spike")
        self.assertEqual(moments[1]["clutcherSide"], "defense")
        self.assertEqual(moments[1]["opponents"], 2)
        self.assertTrue(moments[1]["spikePlanted"])
        # Planted at 12:02:25, death occurred at 12:02:30 -> 45 - 5 = 40s left
        self.assertEqual(moments[1]["timeLeftS"], 40)

        # 3. Choke ending
        self.assertEqual(moments[2]["ending"], "choke")
        self.assertEqual(moments[2]["clutcherSide"], "attack")
        self.assertEqual(moments[2]["opponents"], 2)
        self.assertFalse(moments[2]["spikePlanted"])

        # 4. Save ending
        self.assertEqual(moments[3]["ending"], "save")
        self.assertEqual(moments[3]["clutcherSide"], "attack")
        self.assertEqual(moments[3]["opponents"], 2)
        self.assertFalse(moments[3]["spikePlanted"])

        # Reads validation
        reads = result["reads"]
        self.assertTrue(len(reads) > 0)
        # Check (opponents=3, spikePlanted=False, clutcherSide='attack') -> 1 round, 1 win
        r_1v3 = next(
            (r for r in reads if r["opponents"] == 3 and not r["spikePlanted"] and r["clutcherSide"] == "attack"),
            None,
        )
        self.assertIsNotNone(r_1v3)
        self.assertEqual(r_1v3["rounds"], 1)
        self.assertEqual(r_1v3["wins"], 1)

        # Check (opponents=2, spikePlanted=False, clutcherSide='attack') -> 2 rounds, 0 wins (choke + save)
        r_1v2_att = next(
            (r for r in reads if r["opponents"] == 2 and not r["spikePlanted"] and r["clutcherSide"] == "attack"),
            None,
        )
        self.assertIsNotNone(r_1v2_att)
        self.assertEqual(r_1v2_att["rounds"], 2)
        self.assertEqual(r_1v2_att["wins"], 0)

    def test_zstd_compression(self):
        """Test reading compressed .jsonl.zst files with zstd CLI."""
        rounds = [
            {
                "start_time": "2026-05-10T12:01:00.000Z",
                "freezetime_end": "2026-05-10T12:01:10.000Z",
                "kills": [
                    {"time": "2026-05-10T12:01:20.000Z", "killer": "p6", "victim": "p2"},
                    {"time": "2026-05-10T12:01:21.000Z", "killer": "p6", "victim": "p3"},
                    {"time": "2026-05-10T12:01:22.000Z", "killer": "p6", "victim": "p4"},
                    {"time": "2026-05-10T12:01:23.000Z", "killer": "p6", "victim": "p5"},
                ],
                "winner_team": "team-attack",
                "win_type": "opponentEliminated",
                "end_time": "2026-05-10T12:01:50.000Z",
            }
        ]
        self._create_synthetic_feed(rounds, game_id="game-zst", map_name="Haven", use_zstd=True)
        out_file = os.path.join(self.test_dir, "moments.local.json")

        result = extract_moments.process_feeds(
            data_dir=self.test_dir,
            output_path=out_file,
        )

        moments = result["moments"]
        self.assertEqual(len(moments), 1)
        self.assertEqual(moments[0]["map"], "Canal")  # Haven maps to Canal

    def test_invalid_session_skipped(self):
        """Test skipping rounds from invalid sessions in meta/games.csv."""
        # Create meta/games.csv
        meta_dir = os.path.join(self.test_dir, "meta")
        os.makedirs(meta_dir, exist_ok=True)
        with open(os.path.join(meta_dir, "games.csv"), "w", encoding="utf-8") as f:
            f.write("id,session_valid,map\n")
            f.write("invalid-game,False,Ascent\n")
            f.write("valid-game,True,Ascent\n")

        rounds = [
            {
                "start_time": "2026-05-10T12:01:00.000Z",
                "freezetime_end": "2026-05-10T12:01:10.000Z",
                "kills": [
                    {"time": "2026-05-10T12:01:20.000Z", "killer": "p6", "victim": "p2"},
                    {"time": "2026-05-10T12:01:21.000Z", "killer": "p6", "victim": "p3"},
                    {"time": "2026-05-10T12:01:22.000Z", "killer": "p6", "victim": "p4"},
                    {"time": "2026-05-10T12:01:23.000Z", "killer": "p6", "victim": "p5"},
                ],
                "winner_team": "team-attack",
                "win_type": "opponentEliminated",
                "end_time": "2026-05-10T12:01:50.000Z",
            }
        ]

        self._create_synthetic_feed(rounds, game_id="invalid-game")
        out_file = os.path.join(self.test_dir, "moments.local.json")

        result = extract_moments.process_feeds(
            data_dir=self.test_dir,
            output_path=out_file,
        )

        # Should be skipped completely
        self.assertEqual(len(result["moments"]), 0)
        self.assertEqual(len(result["reads"]), 0)

    def test_per_ending_cap(self):
        """Test --per-ending option capping moments per ending."""
        # Create 3 fight moments and 1 choke moment
        rounds = []
        for i in range(3):
            rounds.append({
                "start_time": f"2026-05-10T12:0{i}:00.000Z",
                "freezetime_end": f"2026-05-10T12:0{i}:10.000Z",
                "kills": [
                    {"time": f"2026-05-10T12:0{i}:20.000Z", "killer": "p6", "victim": "p2"},
                    {"time": f"2026-05-10T12:0{i}:21.000Z", "killer": "p6", "victim": "p3"},
                    {"time": f"2026-05-10T12:0{i}:22.000Z", "killer": "p6", "victim": "p4"},
                    {"time": f"2026-05-10T12:0{i}:23.000Z", "killer": "p6", "victim": "p5"},
                ],
                "winner_team": "team-attack",
                "win_type": "opponentEliminated",
                "end_time": f"2026-05-10T12:0{i}:50.000Z",
            })

        self._create_synthetic_feed(rounds, game_id="game-cap")
        out_file = os.path.join(self.test_dir, "moments.local.json")

        result = extract_moments.process_feeds(
            data_dir=self.test_dir,
            output_path=out_file,
            per_ending=2,
        )

        moments = result["moments"]
        self.assertEqual(len(moments), 2)  # Capped at 2 fight moments

    def test_privacy_and_schema_conformance(self):
        """Ensure no sensitive/raw fields exist in the output JSON."""
        rounds = [
            {
                "start_time": "2026-05-10T12:01:00.000Z",
                "freezetime_end": "2026-05-10T12:01:10.000Z",
                "kills": [
                    {"time": "2026-05-10T12:01:20.000Z", "killer": "p6", "victim": "p2"},
                    {"time": "2026-05-10T12:01:21.000Z", "killer": "p6", "victim": "p3"},
                    {"time": "2026-05-10T12:01:22.000Z", "killer": "p6", "victim": "p4"},
                    {"time": "2026-05-10T12:01:23.000Z", "killer": "p6", "victim": "p5"},
                ],
                "winner_team": "team-attack",
                "win_type": "opponentEliminated",
                "end_time": "2026-05-10T12:01:50.000Z",
            }
        ]
        self._create_synthetic_feed(rounds, game_id="game-privacy", map_name="Fracture")
        out_file = os.path.join(self.test_dir, "moments.local.json")

        result = extract_moments.process_feeds(
            data_dir=self.test_dir,
            output_path=out_file,
        )

        with open(out_file, "r", encoding="utf-8") as f:
            raw_text = f.read()

        # Check banned strings
        for forbidden in ["p1", "p2", "p6", "team-attack", "team-defense", "game-privacy", "Fracture", "coordinates", "events"]:
            self.assertNotIn(f'"{forbidden}"', raw_text)

        # Check allowed keys in Moment
        allowed_moment_keys = {"id", "map", "clutcherSide", "opponents", "spikePlanted", "timeLeftS", "ending", "label"}
        for m in result["moments"]:
            self.assertEqual(set(m.keys()), allowed_moment_keys)
            self.assertIn(m["map"], MAP_NAMES)
            self.assertIn(m["clutcherSide"], ["attack", "defense"])
            self.assertIn(m["ending"], ["fight", "spike", "choke", "save"])
            self.assertIsInstance(m["opponents"], int)
            self.assertTrue(2 <= m["opponents"] <= 5)
            self.assertIsInstance(m["spikePlanted"], bool)
            self.assertIsInstance(m["timeLeftS"], (int, float))
            self.assertTrue(m["timeLeftS"] >= 0)

        # Check allowed keys in Read
        allowed_read_keys = {"opponents", "spikePlanted", "clutcherSide", "wins", "rounds"}
        for r in result["reads"]:
            self.assertEqual(set(r.keys()), allowed_read_keys)
            self.assertIn(r["clutcherSide"], ["attack", "defense"])
            self.assertTrue(2 <= r["opponents"] <= 5)
            self.assertIsInstance(r["spikePlanted"], bool)
            self.assertIsInstance(r["wins"], int)
            self.assertIsInstance(r["rounds"], int)
            self.assertTrue(r["wins"] <= r["rounds"])

    def test_series_csv_ordering_and_limit(self):
        """Test series.csv newest-first sorting and limit_series option."""
        val_dir = os.path.join(self.test_dir, "val")
        os.makedirs(val_dir, exist_ok=True)

        with open(os.path.join(val_dir, "series.csv"), "w", encoding="utf-8") as f:
            f.write("id,startTime\n")
            f.write("series-old,2026-05-01T10:00:00.000Z\n")
            f.write("series-new,2026-05-10T10:00:00.000Z\n")

        # Create feed for series-new
        rounds_new = [{
            "start_time": "2026-05-10T12:01:00.000Z",
            "kills": [
                {"time": "2026-05-10T12:01:20.000Z", "killer": "p6", "victim": "p2"},
                {"time": "2026-05-10T12:01:21.000Z", "killer": "p6", "victim": "p3"},
                {"time": "2026-05-10T12:01:22.000Z", "killer": "p6", "victim": "p4"},
                {"time": "2026-05-10T12:01:23.000Z", "killer": "p6", "victim": "p5"},
            ],
            "winner_team": "team-attack",
            "win_type": "opponentEliminated",
        }]
        path_new = os.path.join(val_dir, "events_series-new_grid.jsonl")
        self._write_feed_file(path_new, "game-new", "Ascent", rounds_new)

        # Create feed for series-old
        rounds_old = [{
            "start_time": "2026-05-01T12:01:00.000Z",
            "kills": [
                {"time": "2026-05-01T12:01:20.000Z", "killer": "p6", "victim": "p2"},
                {"time": "2026-05-01T12:01:21.000Z", "killer": "p6", "victim": "p3"},
                {"time": "2026-05-01T12:01:22.000Z", "killer": "p6", "victim": "p4"},
                {"time": "2026-05-01T12:01:23.000Z", "killer": "p6", "victim": "p5"},
            ],
            "winner_team": "team-defense",
            "win_type": "opponentEliminated",
        }]
        path_old = os.path.join(val_dir, "events_series-old_grid.jsonl")
        self._write_feed_file(path_old, "game-old", "Haven", rounds_old)

        out_file = os.path.join(self.test_dir, "moments.local.json")

        # Process with limit_series = 1 (should only process series-new because it is newer)
        result = extract_moments.process_feeds(
            data_dir=self.test_dir,
            output_path=out_file,
            limit_series=1,
        )
        self.assertEqual(len(result["moments"]), 1)
        self.assertEqual(result["moments"][0]["map"], "Harbor")  # Ascent -> Harbor

    def test_revive_and_teamkill_handling(self):
        """Test revives and teamkills correctly update player state."""
        rounds = [{
            "start_time": "2026-05-10T12:01:00.000Z",
            "kills": [
                {"time": "2026-05-10T12:01:10.000Z", "killer": "p1", "victim": "p2"},  # teamkill
                {"time": "2026-05-10T12:01:11.000Z", "killer": "p6", "victim": "p3"},
                {"time": "2026-05-10T12:01:14.000Z", "killer": "p6", "victim": "p4"},
                {"time": "2026-05-10T12:01:16.000Z", "killer": "p6", "victim": "p5"},
                {"time": "2026-05-10T12:01:20.000Z", "killer": "p6", "victim": "p3"},  # p3 dies again -> 1v5 moment
            ],
            "revives": [
                {"time": "2026-05-10T12:01:12.000Z", "player": "p3"},  # p3 revived before 1vN
            ],
            "winner_team": "team-attack",
            "win_type": "opponentEliminated",
        }]
        self._create_synthetic_feed(rounds, game_id="game-revive")
        out_file = os.path.join(self.test_dir, "moments.local.json")

        result = extract_moments.process_feeds(
            data_dir=self.test_dir,
            output_path=out_file,
        )
        # 1 moment recorded at the death of p3 (second time)
        self.assertEqual(len(result["moments"]), 1)
        self.assertEqual(result["moments"][0]["opponents"], 5)

    def _write_feed_file(self, path, game_id, map_name, rounds_data):
        lines = []
        roster_event = {
            "type": "game-started-game",
            "occurredAt": "2026-05-10T12:00:00.000Z",
            "actor": {
                "type": "game",
                "id": game_id,
                "state": {
                    "game": {"id": game_id, "map": map_name},
                    "teams": [
                        {
                            "id": "team-attack",
                            "side": "attack",
                            "players": [{"id": f"p{i}", "side": "attack"} for i in range(1, 6)],
                        },
                        {
                            "id": "team-defense",
                            "side": "defense",
                            "players": [{"id": f"p{i}", "side": "defense"} for i in range(6, 11)],
                        },
                    ],
                },
            },
        }
        lines.append(json.dumps({"gameId": game_id, "events": [roster_event]}))
        for r in rounds_data:
            events = [
                {"type": "game-started-round", "occurredAt": r["start_time"], "actor": {"id": game_id}},
            ]
            for kill in r.get("kills", []):
                events.append({
                    "type": "player-killed-player",
                    "occurredAt": kill["time"],
                    "actor": {"id": kill.get("killer", "p1")},
                    "target": {"id": kill["victim"]},
                })
            events.append({
                "type": "team-won-round",
                "occurredAt": "2026-05-10T12:01:50.000Z",
                "actor": {
                    "id": r["winner_team"],
                    "stateDelta": {"round": {"winType": r.get("win_type", "opponentEliminated")}},
                },
            })
            lines.append(json.dumps({"gameId": game_id, "events": events}))

        with open(path, "w", encoding="utf-8") as f:
            f.write("\n".join(lines) + "\n")



class TestGridShapedFeed(unittest.TestCase):
    """A synthetic feed in the real envelope shape: one event per envelope, the timestamp on the
    envelope, sides named attacker/defender on teams only, and the player's own side on its state."""

    def setUp(self):
        self.test_dir = tempfile.mkdtemp(prefix="clutch_grid_shape_")

    def tearDown(self):
        shutil.rmtree(self.test_dir)

    def _envelope(self, second, event):
        return json.dumps({
            "id": f"env-{second}",
            "occurredAt": f"2026-05-10T12:01:{second:02d}.000Z",
            "seriesId": "test-series",
            "events": [event],
        })

    def _player(self, pid, side):
        return {"type": "player", "id": pid, "state": {"id": pid, "teamId": f"team-{side}", "side": side}}

    def _write_feed(self):
        teams = [
            {"id": "team-attacker", "side": "attacker", "players": [{"id": f"a{i}"} for i in range(1, 6)]},
            {"id": "team-defender", "side": "defender", "players": [{"id": f"d{i}"} for i in range(1, 6)]},
        ]
        lines = [
            self._envelope(0, {"type": "game-started-round", "actor": {"type": "game", "id": "g", "state": {"teams": teams}}}),
            self._envelope(10, {"type": "round-ended-freezetime", "actor": {"type": "round", "id": "r1"}}),
        ]
        for second, victim in zip([11, 12, 13], ["d2", "d3", "d4"]):
            lines.append(self._envelope(second, {"type": "player-killed-player", "actor": self._player("a1", "attacker"), "target": self._player(victim, "defender")}))
        lines.append(self._envelope(20, {"type": "player-completed-plantBomb", "actor": self._player("a1", "attacker")}))
        for second, victim in zip([21, 22, 23], ["a5", "a4", "a3"]):
            lines.append(self._envelope(second, {"type": "player-killed-player", "actor": self._player("d1", "defender"), "target": self._player(victim, "attacker")}))
        # d5 dies at 30 s: d1 is the last defender against a1 and a2, 10 s after the plant.
        lines.append(self._envelope(30, {"type": "player-killed-player", "actor": self._player("a2", "attacker"), "target": self._player("d5", "defender")}))
        lines.append(self._envelope(40, {"type": "team-won-round", "actor": {"type": "team", "id": "team-defender", "stateDelta": {"round": {"winType": "bombDefused"}}}}))
        path = os.path.join(self.test_dir, "events_test-series_grid.jsonl")
        with open(path, "w", encoding="utf-8") as f:
            f.write("\n".join(lines) + "\n")
        return path

    def test_reads_time_from_the_envelope_and_side_from_the_player_state(self):
        moments, _ = extract_moments.extract_moments_from_feed(self._write_feed(), set(), {})
        self.assertEqual(len(moments), 1)
        moment = moments[0]
        self.assertEqual(moment["clutcherSide"], "defense")
        self.assertEqual(moment["opponents"], 2)
        self.assertTrue(moment["spikePlanted"])
        self.assertEqual(moment["timeLeftS"], 35)
        self.assertEqual(moment["ending"], "spike")

    def test_unknown_side_is_not_guessed_as_attack(self):
        self.assertIsNone(extract_moments.normalize_side(None))
        self.assertEqual(extract_moments.normalize_side("defender"), "defense")
        self.assertEqual(extract_moments.normalize_side("attacker"), "attack")


if __name__ == "__main__":
    unittest.main()
