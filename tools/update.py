#!/usr/bin/env python3
"""Check data/*.csv and write widget.json from them.

Usage: python3 tools/update.py [--from FOLDER] [--hide "NAME=REPLACEMENT"]...
  --from   copy any <dataset>.csv found in FOLDER over data/ first
  --hide   replace a name in every CSV before it is saved
Nothing is written if a file is broken.
"""
import argparse, csv, datetime, io, json, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / "data"

def parse(text, name):
    rows = list(csv.reader(io.StringIO(text)))
    if not rows or any(len(r) != len(rows[0]) for r in rows if r):
        sys.exit(f"{name}: rows of unlike length, nothing written")
    return rows[0], [dict(zip(rows[0], r)) for r in rows[1:] if r]

def num(v):
    return None if v in ("", None) else float(v) if "." in v else int(v)

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--from", dest="src")
    ap.add_argument("--hide", action="append", default=[])
    a = ap.parse_args()
    files = {}
    for p in sorted(DATA.glob("*.csv")):
        new = pathlib.Path(a.src) / p.name if a.src else p
        text = (new if new.exists() else p).read_bytes().decode("utf-8")
        for pair in a.hide:
            old, sub = pair.split("=", 1)
            text = text.replace(old, sub)
        head, rows = parse(text, p.name)
        if head != parse(p.read_bytes().decode("utf-8"), p.name)[0]:
            sys.exit(f"{p.name}: the columns changed, nothing written")
        files[p.stem] = (text, rows)
    t = {k: v[1] for k, v in files.items()}

    now = max(t["league_seasons"], key=lambda r: r["season"])
    season = now["season"]
    log = sorted((r for r in t["match_log"] if r["date"]), key=lambda r: r["date"])
    game = lambda r: {"date": r["date"], "competition": r["competition"], "opponent": r["opponent"], "venue": r["venue"],
                      "goals_for": num(r["goals_for"]), "goals_against": num(r["goals_against"]), "result": r["result"],
                      "link": f"#match-{r['date']}"}
    last = log[-1]["date"] if log else ""
    ahead = sorted((r for r in t["fixtures"] if r["competition_type"] != "friendly" and r["goals_for"] == "" and r["date"] > last), key=lambda r: r["date"])
    stats = [r for r in t["player_season_stats"] if r["season"] == season]
    newest = max((r["snapshot_date"] for r in stats), default="")
    stats = sorted((r for r in stats if r["snapshot_date"] == newest and num(r["goals"])), key=lambda r: (-num(r["goals"]), num(r["starts"]) + num(r["sub_apps"])))
    out = {
        "schema": 1,
        "updated_at": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "club": "Novara", "season": season, "division": now["division"], "status": now["status"], "table_as_of": now["as_of"],
        "position": num(now["position"]), "points": num(now["points"]), "played": num(now["played"]),
        "won": num(now["won"]), "drawn": num(now["drawn"]), "lost": num(now["lost"]),
        "goals_for": num(now["goals_for"]), "goals_against": num(now["goals_against"]),
        "last_match": game(log[-1]) if log else None,
        "recent": [game(r) for r in log[-5:][::-1]],
        "next": [{"date": r["date"], "competition": r["competition"], "opponent": r["opponent"], "venue": r["venue"]} for r in ahead[:3]],
        "top_scorers": [{"player": r["player"], "goals": num(r["goals"]), "assists": num(r["assists"])} for r in stats[:3]],
    }
    for k, (text, _) in files.items():
        (DATA / f"{k}.csv").write_bytes(text.encode("utf-8"))
    old = ROOT / "widget.json"
    if old.exists():
        prev = json.loads(old.read_text("utf-8"))
        if {**prev, "updated_at": ""} == {**out, "updated_at": ""}:
            out = prev
    old.write_text(json.dumps(out, ensure_ascii=False, indent=2) + "\n", "utf-8")
    print(json.dumps(out, ensure_ascii=False))

main()
