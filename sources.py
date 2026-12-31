"""Read-only public careers feeds. Adapted from OUTLIER's feeds.py."""
import csv
import html
import json
import re
import subprocess
import time
from urllib.parse import quote, urlsplit
from concurrent.futures import ThreadPoolExecutor

ENDPOINT = {
    "a": "https://api.ashbyhq.com/posting-api/job-board/{}",
    "g": "https://boards-api.greenhouse.io/v1/boards/{}/jobs?content=true",
    "l": "https://api.lever.co/v0/postings/{}?mode=json",
}
NAMES = {"a": "Ashby", "g": "Greenhouse", "l": "Lever"}


def clean(s):
    return " ".join(
        html.unescape(re.sub("<[^>]*>", " ", html.unescape(s or ""))).split()
    )


def parse(ats, data):
    jobs = data if ats == "l" else data["jobs"]
    if not isinstance(jobs, list):
        raise ValueError("Invalid feed")
    for row in jobs:
        if row.get("isListed") is False:
            continue
        if ats == "a":
            url, title = row["jobUrl"], row["title"]
            body = row.get("descriptionPlain") or row.get("descriptionHtml")
        elif ats == "g":
            url, title = row["absolute_url"], row["title"]
            body = row.get("content")
        else:
            url, title = row["hostedUrl"], row["text"]
            body = " ".join(
                [
                    row.get("descriptionPlain") or "",
                    *(x["content"] for x in row.get("lists", [])),
                    row.get("additionalPlain") or "",
                ]
            )
        parsed = urlsplit(url)
        if parsed.scheme != "https" or not parsed.hostname or parsed.username:
            raise ValueError("Invalid posting link")
        yield {"url": url.split("#")[0], "title": clean(title), "body": clean(body)}


def fetch(row):
    url = ENDPOINT[row["ats"]].format(quote(row["board"], safe=""))
    try:
        raw = subprocess.run(
            [
                "curl",
                "-q",
                "-fsS",
                "--compressed",
                "--max-time",
                "25",
                "--max-filesize",
                "30000000",
                url,
            ],
            capture_output=True,
            check=True,
        ).stdout
        return row, list(parse(row["ats"], json.loads(raw))), None
    except (KeyError, ValueError, TypeError, subprocess.CalledProcessError) as exc:
        return row, [], str(exc)[:160]


def collect(path):
    with open(path, encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
    if not rows or len({r["domain"].lower() for r in rows}) != len(rows):
        raise ValueError("Each company domain must occur once")

    def channel(ats):
        out = []
        for row in rows:
            if row["ats"] == ats:
                out.append(fetch(row))
                time.sleep(0.35)
        return out

    if any(row["ats"] not in NAMES for row in rows):
        raise ValueError("Use a, g or l for supported feeds")
    with ThreadPoolExecutor(3) as pool:
        return [item for group in pool.map(channel, NAMES) for item in group]
