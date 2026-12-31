import json
import unittest
from pathlib import Path
from signals import hits, account, points, snapshot, RULES
from sources import parse

ORG = dict(
    company="Sample",
    domain="sample.com",
    segment="Software",
    topic="billing",
    exclude="",
    ats="a",
    board="sample",
)


def job(body="Own and measure AI search visibility.", title="Marketing Lead", i=1):
    return dict(title=title, body=body, url=f"https://jobs.ashbyhq.com/sample/{i}")


class Decisions(unittest.TestCase):
    def test_geography_and_generic_ai(self):
        for s in [
            "Run geo holdout tests",
            "Use ChatGPT to draft an email",
            "Own SEO",
            "Geospatial data",
        ]:
            self.assertIsNone(hits(job(s)))

    def test_positive(self):
        for s in [
            "Improve AEO",
            "Improve SEO/GEO",
            "AI-powered search",
            "LLM citations",
            "Answer engine optimization",
        ]:
            self.assertTrue(hits(job(s)), s)

    def test_role_scope(self):
        self.assertIsNone(hits(job("Lead AI search", "Backend Engineer")))

    def test_far_terms_do_not_add_points(self):
        a = account(
            ORG, [job("AEO " + "unrelated " * 35 + "track performance and own pricing")]
        )
        self.assertEqual((a["score"], a["stage"]), (40, "Watch"))

    def test_at_threshold(self):
        a = account(ORG, [job()])
        self.assertEqual((a["score"], a["stage"]), (70, "Priority"))

    def test_repeats_dont_add_volume(self):
        a = account(ORG, [job(), job(i=2)])
        self.assertEqual((a["collapsed"], a["score"]), (1, 70))

    def test_reposted_title_variant(self):
        s = "Launch AEO and measure citations. " + " ".join(map(str, range(85)))
        a = account(ORG, [job(s), job(s + " today", "Content Lead", 2)])
        self.assertEqual(len(a["roles"]), 1)

    def test_distinct_roles(self):
        a = account(ORG, [job(), job("Own AI visibility", "AEO Manager", 2)])
        self.assertEqual(a["score"], 100)

    def test_hold_overrides_score(self):
        for org in [
            dict(ORG, segment="Agency"),
            dict(ORG, exclude="https://example.org"),
        ]:
            self.assertEqual(account(org, [job()])["stage"], "Held")

    def test_name_drop(self):
        self.assertEqual(
            account(ORG, [job("Track AI search and own Profound reporting")])["stage"],
            "Held",
        )
        self.assertEqual(
            account(ORG, [job("Profound impact. Own and measure AEO.")])["stage"],
            "Priority",
        )

    def test_no_false_zero(self):
        self.assertEqual(account(ORG, [], "timeout")["stage"], "Unavailable")
        self.assertEqual(account(ORG, [])["stage"], "No signal")

    def test_unexpected_link(self):
        with self.assertRaises(ValueError):
            account(ORG, [dict(job(), url="https://jobs.ashbyhq.com.example.com/1")])

    def test_stability(self):
        jobs = [job(), job(i=2)]
        self.assertEqual(account(ORG, jobs), account(ORG, jobs[::-1]))

    def test_public_summary(self):
        data = snapshot(
            [(ORG, [job("Own AEO, track it. " + "text " * 100)], None)], "2026-12-31"
        )
        self.assertNotIn('"body"', json.dumps(data))
        self.assertLess(len(data["accounts"][0]["roles"][0]["excerpt"].split()), 23)

    def test_published_snapshot(self):
        raw = Path("docs/data.js").read_text().strip()
        data = json.loads(raw.removeprefix("window.SIGNALS = ").removesuffix(";"))
        accounts = data["accounts"]
        self.assertEqual(sum(a["count"] for a in accounts), data["postings"])
        self.assertEqual(len(set(a["domain"] for a in accounts)), len(accounts))
        self.assertEqual(sum(v for _, v in RULES), 100)
        for a in accounts:
            self.assertEqual(points(a["flags"]), a["score"])
            if a["stage"] == "Priority":
                self.assertTrue(a["roles"])
                self.assertFalse(a["exclude"])
                self.assertFalse(any(r["vendor"] for r in a["roles"]))
                self.assertGreaterEqual(a["score"], data["threshold"])


class Feeds(unittest.TestCase):
    def test_ashby(self):
        self.assertEqual(list(parse("a", {"jobs": [{"isListed": False}]})), [])

    def test_greenhouse(self):
        row = dict(
            title="SEO",
            absolute_url="https://example.org",
            content="&lt;p&gt;AEO&lt;/p&gt;",
        )
        self.assertEqual(next(parse("g", {"jobs": [row]}))["body"], "AEO")

    def test_lever(self):
        row = dict(
            text="SEO",
            hostedUrl="https://jobs.lever.co/example",
            lists=[{"content": "<li>AEO</li>"}],
        )
        self.assertEqual(next(parse("l", [row]))["body"], "AEO")

    def test_unsafe(self):
        with self.assertRaises(ValueError):
            list(parse("a", {"jobs": [dict(title="x", jobUrl="javascript:void(0)")]}))
