"""Build a dated, reviewable account snapshot. No contacts or CRM writes."""
import argparse
import json
import os
import re
import sys
from collections import Counter
from urllib.parse import urlsplit
from datetime import datetime, timezone
from pathlib import Path
from sources import collect, NAMES, ENDPOINT

LANE = re.compile(
    r"\b(?:SEO|GEO|AEO|marketing|growth|brand|content|organic|search|discoverability|demand gen\w*|editorial|digital|web|copywriter|communications|writer)\b",
    re.I,
)
DIRECT = re.compile(
    r"\b(?:AEO|answer engines?|generative engine optimi[sz]ation|AI[- ](?:powered |driven )?(?:search|visibility|discovery|overviews)|LLM[s]?[- ](?:visibility|discovery|citations?|search)|GEO(?=.{0,20}\bSEO\b)|SEO(?=.{0,20}\bGEO\b))\b",
    re.I,
)
TITLE = re.compile(
    r"\b(?:AEO|AI (?:visibility|search|discovery)|answer engines?|generative engine optimi[sz]ation|GEO(?=.{0,24}\bSEO\b)|SEO(?=.{0,24}\bGEO\b))\b",
    re.I,
)
MEASURE = re.compile(
    r"\b(?:measur\w*|track(?:ing)?|citations?|share of voice|monitor\w*|report(?:ing)?|attribution|analytics|metrics?|KPIs?|benchmarks?)\b",
    re.I,
)
OWN = re.compile(
    r"\b(?:own(?:s|ing|ership)?|lead(?:s|ing)?|build(?:ing)?|driv(?:e|ing)|establish|spearhead|develop(?:ing)?|execut(?:e|ing)|implement(?:ing)?|launch|run|responsible for)\b",
    re.I,
)
VENDOR = re.compile(
    r"\b(?:tryprofound\.com|Profound(?!\s+(?:impact|influence|difference|understanding|effect|change|shift|knowledge|transformation)))\b"
)
BROAD = re.compile(
    r"\b(?:SEO|GEO|AEO|ChatGPT|AI search|AI visibility|answer engine|generative engine)\b",
    re.I,
)
RULES = [
    ("Direct AI search evidence", 40),
    ("AI search in title", 20),
    ("Ownership language", 15),
    ("Measurement language", 15),
    ("Multiple distinct roles", 10),
]
LIMIT = 70


def hits(job):
    title, body = job["title"], job["body"]
    if not LANE.search(title):
        return None
    explicit = bool(TITLE.search(title))
    spans = list(DIRECT.finditer(body))
    if not explicit and not spans:
        return None
    # A nearby keyword is a checkable clue, not a claim about a purchase.
    contexts = [body[max(0, m.start() - 145) : m.end() + 145] for m in spans]
    if not spans:
        contexts = [body[:290]]
    ownership, measurement = [
        any(reg.search(s) for s in contexts) for reg in (OWN, MEASURE)
    ]
    excerpt = ""
    if spans:
        i = max(
            range(len(spans)),
            key=lambda n: (
                bool(MEASURE.search(contexts[n])),
                bool(OWN.search(contexts[n])),
                "optimization" in contexts[n].lower(),
            ),
        )
        m = spans[i]
        left, right = body[: m.start()].split(), body[m.end() :].split()
        start = max(0, m.start() - len(" ".join(left[-6:])) - 1)
        end = min(len(body), m.end() + len(" ".join(right[:8])) + 1)
        excerpt = body[start:end].strip()
        excerpt = excerpt.strip(" .,:;-•")
        if re.search(r"@|https?://|\d{3}[-.]\d{3}", excerpt):
            excerpt = ""
    return dict(
        title=title,
        url=job["url"],
        excerpt=excerpt,
        flags=[True, explicit, ownership, measurement],
        vendor=bool(VENDOR.search(body)),
    )


def points(flags):
    return sum(v for flag, (_, v) in zip(flags, RULES) if flag)


def account(row, jobs, error=None):
    ats = row["ats"]
    if not re.fullmatch(r"[a-z0-9.-]+\.[a-z]{2,}", row["domain"]):
        raise ValueError("Invalid domain")
    if row["exclude"] and urlsplit(row["exclude"]).scheme != "https":
        raise ValueError("Customer reference must be https")
    rec = {k: row[k] for k in ("company", "domain", "segment", "topic", "exclude")}
    rec.update(
        collapsed=0,
        source=NAMES[ats],
        feed=ENDPOINT[ats].format(row["board"]),
        count=len(jobs),
        roles=[],
        flags=[False] * 5,
        score=0,
        broad=False,
    )
    if error:
        return dict(
            rec, stage="Unavailable", reason="Board request failed. Recheck coverage."
        )
    best = {}
    signatures = []
    duplicates = 0
    vendor = False
    for j in sorted(jobs, key=lambda x: x["url"]):
        if not LANE.search(j["title"]):
            continue
        broad = BROAD.search(j["title"] + " " + j["body"])
        role = hits(j)
        if not (broad or role):
            continue
        host = urlsplit(j["url"]).hostname or ""
        ats_hosts = {
            "jobs.ashbyhq.com",
            "job-boards.greenhouse.io",
            "boards.greenhouse.io",
            "jobs.lever.co",
        }
        if (
            host not in ats_hosts
            and host != row["domain"]
            and not host.endswith("." + row["domain"])
        ):
            raise ValueError(
                "Review external posting host for " + row["company"] + " " + host
            )
        if broad:
            rec["broad"] = True
            rec.setdefault(
                "baseline",
                {"title": j["title"], "url": j["url"], "term": broad.group()},
            )
        if role is None:
            continue
        key = " ".join(role["title"].lower().split())
        # Resist title variants on nearly identical descriptions.
        tokens = j["body"].lower().split()
        shingles = set(zip(tokens, tokens[1:], tokens[2:], tokens[3:]))
        if len(shingles) > 30:
            for other, prior in signatures:
                if len(prior & shingles) / len(prior | shingles) >= 0.85:
                    key = other
                    break
            signatures.append((key, shingles))
        if key in best:
            duplicates += 1
        vendor |= role["vendor"]
        if key not in best or points(role["flags"]) > points(best[key]["flags"]):
            best[key] = role
    roles = sorted(best.values(), key=lambda r: (-points(r["flags"]), r["title"]))
    if roles:
        rec.pop("baseline", None)
    rec["roles"] = roles
    rec["collapsed"] = duplicates
    for i, r in enumerate(roles):
        if i:
            # Keep one short public extract per employer. Additional roles link to source.
            r["excerpt"] = ""
    if roles:
        rec["flags"] = [any(x["flags"][i] for x in roles) for i in range(4)] + [
            len(roles) > 1
        ]
        rec["score"] = points(rec["flags"])
    if row["exclude"]:
        stage, reason = (
            "Held",
            "Public Profound customer story. Verify account ownership.",
        )
    elif row["segment"] == "Agency":
        stage, reason = "Held", "Agency. Route to partner review."
    elif vendor:
        stage, reason = (
            "Held",
            "Profound appears in a posting. Check the relationship first.",
        )
    elif rec["score"] >= LIMIT:
        stage, reason = (
            "Priority",
            "Review the source and confirm the current tool stack.",
        )
    elif roles:
        stage, reason = "Watch", "Confirm who owns AI search and how it is measured."
    else:
        stage, reason = "No signal", "No qualifying language in the tracked roles."
    return dict(rec, stage=stage, reason=reason)


def snapshot(rows, observed):
    rows = list(rows)
    accounts = [account(*r) for r in rows]
    counts = Counter(a["stage"] for a in accounts)
    return dict(
        version="1.0",
        observed=observed,
        threshold=LIMIT,
        rules=RULES,
        counts=counts,
        postings=sum(a["count"] for a in accounts),
        accounts=sorted(accounts, key=lambda a: (-a["score"], a["company"])),
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--watchlist", default="accounts.csv")
    parser.add_argument("--cache", type=Path, help="Local scan for repeatable analysis")
    parser.add_argument("--out", type=Path, default=Path("private/data.js"))
    parser.add_argument("--allow-partial", action="store_true")
    args = parser.parse_args()
    if args.cache:
        rows = json.loads(args.cache.read_text())
        observed = datetime.fromtimestamp(args.cache.stat().st_mtime, timezone.utc)
    else:
        rows = collect(args.watchlist)
        observed = datetime.now(timezone.utc)
    data = snapshot(rows, observed.isoformat(timespec="seconds"))
    print(data["observed"], data["postings"], data["counts"])
    failed = [r["company"] for r, _, error in rows if error]
    if failed:
        print("Incomplete coverage", failed, file=sys.stderr)
        if not args.allow_partial or len(failed) == len(rows):
            return 1
    args.out.parent.mkdir(exist_ok=True, parents=True)
    temp = args.out.with_suffix(".tmp")
    temp.write_text(
        "window.SIGNALS = " + json.dumps(data, indent=2).replace("<", r"\u003c") + ";\n"
    )
    os.replace(temp, args.out)
    return 0


if __name__ == "__main__":
    sys.exit(main())
