import json
from datetime import date
from pathlib import Path
import unittest
from editorial import board

ASOF = date(2026, 12, 31)
PEOPLE = [{"name":"Example", "author":"example"}]

def sample(i, reactions=8, comments=2):
    return dict(url=f"https://www.linkedin.com/posts/example_demo-activity-{i}-ABCD",
                author="example", date="2026-12-01", observed="2026-12-19",
                reactions=reactions, comments=comments, topic="analytics")

class TestEditorial(unittest.TestCase):
    def test_baseline(self):
        rows = [sample(i) for i in range(5)] + [sample(6,18)]
        top = board(PEOPLE,rows,ASOF)[0]
        self.assertEqual((top["status"],top["lift"],top["peers"]), ("review",2,5))
        rows[-1]["topic"]="milestone"
        self.assertEqual(board(PEOPLE,rows,ASOF)[0]["status"],"context")

    def test_counts(self):
        rows=[sample(i) for i in range(4)] + [sample(10,0,0),sample(11,None),sample(12,70)]
        self.assertEqual({p["status"] for p in board(PEOPLE,rows,ASOF)},{"thin","missing"})
        with self.assertRaises(ValueError):
            board(PEOPLE,[sample(1,-1)],ASOF)

    def test_duplicate_and_age(self):
        first=sample(1)
        newer={**first,"url":first["url"]+"?ref=test","observed":"2026-12-20","reactions":12}
        results=board(PEOPLE,[first,newer,{**sample(2),"date":"2026-12-18"}],ASOF)
        self.assertEqual(len(results),2)
        self.assertEqual(results[0]["total"],14)
        self.assertEqual(results[1]["status"],"young")
        with self.assertRaises(ValueError):
            board(PEOPLE,[{**first,"url":first["url"].replace("example","other")}],ASOF)

    def test_case_study(self):
        raw=(Path(__file__).resolve().parents[1]/"docs"/"cutoff-data.js").read_text()
        data=json.loads(raw.split(" = ",1)[1].rstrip(";\n"))
        accounts=[a for a in data["accounts"] if a["roles"] and a["stage"]!="Held"]
        self.assertEqual(len(accounts),17)
        self.assertEqual([sum(a["score"]>=t for a in accounts) for t in (70,75)],[15,8])
        changed=[a for a in accounts if 70<=a["score"]<75]
        self.assertTrue(all(a["flags"]==[True,False,True,True,False] for a in changed))

