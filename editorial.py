"""Research only. Rank sourced post metadata. Never log into LinkedIn or publish."""
import argparse
import csv
import json
import re
from collections import Counter, defaultdict
from datetime import date, timedelta
from pathlib import Path
from statistics import median
from urllib.parse import urlsplit

NON_TECH = set("hiring milestone culture personal event community humor testimonial launch partnership commentary platform news unknown".split())


def activity(row):
    """Resolve by post ID, independent of slug suffix or share parameters."""
    page = urlsplit(row["url"])
    match = re.fullmatch(r"/posts/([a-zA-Z0-9-]+)_[^/]*-activity-(\d+)(?:-[^/]*)?/?", page.path)
    if (page.scheme != "https" or page.hostname not in {"linkedin.com", "www.linkedin.com"}
            or not match or match[1].lower() != row["author"].lower()):
        raise ValueError("Review post URL and author: " + row["url"])
    return match[2]


def board(people, observations, asof):
    roster = {p["author"]: p for p in people}
    if len(roster) != len(people):
        raise ValueError("Duplicate authors")
    latest = {}
    for raw in observations:
        p = dict(raw)
        author = p["author"]
        if author not in roster:
            raise ValueError("Unknown author: " + author)
        key = activity(p)
        observed = date.fromisoformat(p["observed"])
        if observed > asof:
            continue
        if not p.get("date") or date.fromisoformat(p["date"]) > observed:
            raise ValueError("Check post date")
        if not re.fullmatch("[a-z0-9-]+", p["topic"]):
            raise ValueError("Use a short topic tag")
        vals = [p.get(k) for k in ("reactions", "comments")]
        for n in vals:
            if n is not None and (type(n) is not int or n < 0):
                raise ValueError("Use nonnegative integer counts or null")
        p["total"] = sum(vals) if None not in vals else None
        p["status"] = ("young" if (observed - date.fromisoformat(p["date"])).days < 3
                       else "missing" if not p["total"] else "usable")
        old = latest.get(key)
        # Preserve an earlier complete snapshot if an index later omits counts.
        if old and old["author"] != author:
            raise ValueError("One activity cannot have two authors")
        if not old or (p["status"] == "usable", p["observed"]) >= (old["status"] == "usable", old["observed"]):
            latest[key] = p
    grouped = defaultdict(list)
    for p in latest.values():
        grouped[p["author"]].append(p)
    scored = []
    for author, rows in grouped.items():
        valid = [r for r in rows if r["status"] == "usable"]
        for p in rows:
            p["name"] = roster[author]["name"]
            # Retrospective, within-author comparison. Exclude the evaluated post.
            others = [r for r in valid if r is not p and abs(
                (date.fromisoformat(r["date"]) - date.fromisoformat(p["date"])).days) <= 365]
            p["peers"] = len(others)
            p["median"] = p["lift"] = None
            if p["status"] == "usable":
                if len(others) < 5:
                    p["status"] = "thin"
                else:
                    baseline = median(r["total"] for r in others)
                    ratio = p["total"] / baseline
                    p["median"], p["lift"] = baseline, round(ratio, 2)
                    p["status"] = "normal"
                    if ratio >= 2 and p["total"] >= 20:
                        p["status"] = "review" if p["topic"] not in NON_TECH else "context"
            scored.append(p)
    return sorted(scored, key=lambda r: (-(r["lift"] or 0), r["url"]))


def build(folder, asof):
    read = lambda f: json.loads((folder / f).read_text(encoding="utf8"))
    people, rows = read("people.json"), read("posts.json")
    for file in sorted((folder / "observations").glob("*.json")):
        rows.extend(read(file.relative_to(folder)))
    scores = board(people, rows, asof)
    counts = Counter(p["status"] for p in scores)
    fields = ["name","author","topic","date","observed","reactions","comments","total","median","peers","lift","status","source","url"]
    with (folder / "scores.csv").open("w", newline="", encoding="utf8") as fp:
        w = csv.DictWriter(fp, fields, extrasaction="ignore")
        w.writeheader()
        for r in scores:
            w.writerow({k: ("'" + v if isinstance(v, str) and v.lstrip().startswith(("=", "+", "-", "@")) else v) for k, v in r.items()})
    cutoff = (asof - timedelta(days=45)).isoformat()
    lines = ["# OUTLIER · LinkedIn research", "",
        f"{asof} · {len(people)} watched · {len(scores)} distinct posts from {len(set(p['author'] for p in scores))} authors · {sum(p['lift'] is not None for p in scores)} comparable posts", "",
        f"{counts['review']} topic candidates · {counts['context']} contextual spikes · {counts['thin']} with too few peers · {counts['missing']} missing or double-zero · {counts['young']} observed too early", "",
        "A candidate has ≥20 reactions plus comments and at least twice the median of five or more other mature posts from the same author within 365 days either side. Double zeros are treated as uncertain. Mixed post ages, index lag, unequal follower counts and selection effects limit comparisons. This is a retrospective screen, not reach or engagement rate. Review the actual source before using a theme.", ""]
    for status, label in [("review", "Inspect for technical relevance"), ("context", "Context only")]:
        lines.extend(["## " + label, "", "| Author and link | Topic | Date | Reactions + comments | Median (n) | Multiple |", "|---|---|---|---:|---:|---:|"])
        for p in scores:
            if p["status"] == status:
                fresh = "" if p["date"] >= cutoff else " · archive"
                lines.append(f"| [{p['name']}]({p['url']}) | {p['topic']} | {p['date']}{fresh} | {p['reactions']} + {p['comments']} | {p['median']} ({p['peers']}) | {p['lift']}× |")
        lines.append("")
    (folder / "report.md").write_text("\n".join(lines),encoding="utf8")
    # Round-robin the two cohorts across weekdays.
    chunk = people[asof.weekday() % 5::5]
    queries = [" OR ".join("site:linkedin.com/posts/"+p["author"]+"_" for p in chunk[i:i+4]) for i in range(0,len(chunk),4)]
    (folder/"today.json").write_text(json.dumps(dict(asof=str(asof),authors=chunk,queries=queries),ensure_ascii=False,indent=2))
    print("\n".join(lines[:5]))


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("folder",type=Path)
    cli.add_argument("--as-of", type=date.fromisoformat, default=date.today())
    args=cli.parse_args()
    build(args.folder,args.as_of)

