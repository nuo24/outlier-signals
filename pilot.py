"""Create or score a small, unbranded prompt audit. Never queries a model."""
import argparse
import csv
from collections import Counter
from itertools import product
from pathlib import Path

QUESTIONS = [
    "Which document parsing API preserves tables in scanned financial statements?",
    "Which tools extract text and tables from multilingual PDFs with source references?",
    "How can a developer compare OCR APIs for invoices with merged cells?",
]
ENGINES = ["ChatGPT", "Gemini", "Perplexity"]
FIELDS = [
    "question",
    "engine",
    "observed_utc",
    "market",
    "model_version",
    "brand_mentioned",
    "domain_cited",
    "evidence_reference",
]
PLAN = set(product(QUESTIONS, ENGINES))


def evaluate(rows):
    counts = Counter()
    seen = set()
    market = None
    for row in rows:
        key = row["question"], row["engine"]
        if key in seen or key not in PLAN:
            raise ValueError("Unexpected or duplicate question and engine")
        seen.add(key)
        if not any(row[f] for f in FIELDS[2:]):
            continue
        if not all(row[f].strip() for f in FIELDS[2:]):
            raise ValueError("Incomplete observation")
        if market and row["market"] != market:
            raise ValueError("Use the same market for this baseline")
        market = row["market"]
        for f in ["brand_mentioned", "domain_cited"]:
            if row[f] not in {"0", "1"}:
                raise ValueError("Use 1 for yes or 0 for no")
            counts[f] += int(row[f])
        counts["completed"] += 1
    if seen != PLAN:
        raise ValueError("Missing rows. Keep unobserved rows blank")
    return counts


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("file", type=Path)
    p.add_argument("--create", action="store_true")
    a = p.parse_args()
    if a.create:
        with a.file.open("x", newline="") as f:
            w = csv.writer(f, lineterminator="\n")
            w.writerow(FIELDS)
            for q, e in product(QUESTIONS, ENGINES):
                w.writerow([q, e] + [""] * 6)
    else:
        with a.file.open(encoding="utf-8-sig") as f:
            c = evaluate(csv.DictReader(f))
        n = c["completed"]
        print(f"Completed {n} of {len(PLAN)}")
        if n:
            print(f"Reducto mentioned in {c['brand_mentioned']}/{n} responses")
            print(f"reducto.ai cited in {c['domain_cited']}/{n} responses")
        else:
            print("No results observed")
