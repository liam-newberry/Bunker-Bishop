#!/usr/bin/env python3
"""Builds src/timing/table.json from Lichess games (database.lichess.org, CC0).

curl -s https://database.lichess.org/standard/lichess_db_standard_rated_2025-01.pgn.zst \
  | zstd -dc | python3 scripts/build-timing.py
It stops by itself, so only a small part of the month is downloaded.
"""
import json
import pathlib
import re
import sys
from collections import defaultdict

GAMES = 200_000
TIME_CONTROLS = {"60+0", "180+2", "300+0", "600+0", "900+10"}  # the app's choices
MIN_SAMPLES = 100
CLOCK = re.compile(r"\[%clk (\d+):(\d\d):(\d\d)\]")
NOT_A_MOVE = re.compile(r"\{[^}]*\}|\d+\.+|1-0|0-1|1/2-1/2|\*")


def move_band(number):  # keep in step with src/timing/timing.ts
    return next((i for i, top in enumerate((5, 10, 20, 30, 45)) if number <= top), 5)


def clock_band(fraction):
    return 0 if fraction > 0.5 else 1 if fraction > 0.2 else 2


def keys(elo, control, number, fraction):
    rating = min(2600, max(600, elo // 200 * 200))
    move, clock = move_band(number), clock_band(fraction)
    return (f"{control}|{rating}|{move}|{clock}", f"{control}|{move}|{clock}",
            f"{control}|{move}", control)


def main():
    samples = defaultdict(list)
    headers, games = {}, 0
    for line in sys.stdin:
        if line.startswith("["):
            name, _, value = line[1:].partition(' "')
            headers[name] = value.rstrip().removesuffix('"]')
            continue
        if not line.startswith("1."):
            continue
        control = headers.get("TimeControl")
        clocks = [int(h) * 3600 + int(m) * 60 + int(s) for h, m, s in CLOCK.findall(line)]
        ratings = [headers.get("WhiteElo", ""), headers.get("BlackElo", "")]
        headers = {}
        if control not in TIME_CONTROLS or not clocks or not all(r.isdigit() for r in ratings):
            continue
        if len(NOT_A_MOVE.sub(" ", line).split()) != len(clocks):
            continue  # a move without a clock would shift every later one
        base, increment = map(int, control.split("+"))
        for ply in range(2, len(clocks)):  # each side's first move is not timed
            before = clocks[ply - 2]
            spent = max(0, before - clocks[ply] + increment)
            for key in keys(int(ratings[ply % 2]), control, ply // 2 + 1, before / base):
                samples[key].append(spent)
        games += 1
        if games % 20_000 == 0:
            print(games, "games", file=sys.stderr)
        if games == GAMES:
            break

    if games < GAMES:
        sys.exit(f"only {games} games read; table.json left unchanged")
    table = {}
    for key, values in sorted(samples.items()):
        if len(values) >= MIN_SAMPLES:
            values.sort()
            # Ten quantiles: the 5th, 15th ... 95th percentile, in seconds.
            table[key] = [values[len(values) * (10 * i + 5) // 100] for i in range(10)]
    out = pathlib.Path(__file__).resolve().parent.parent / "src/timing/table.json"
    out.write_text(json.dumps(table, separators=(",", ":")) + "\n")
    print(f"{games} games, {len(table)} groups, {out.stat().st_size} bytes", file=sys.stderr)


if __name__ == "__main__":
    main()
