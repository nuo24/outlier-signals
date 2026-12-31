import csv
import unittest
from pilot import evaluate


class Pilot(unittest.TestCase):
    def setUp(self):
        with open("docs/pilot.csv") as f:
            self.rows = list(csv.DictReader(f))

    def test_empty(self):
        self.assertEqual(evaluate(self.rows)["completed"], 0)

    def test_denominator(self):
        self.rows[0].update(
            observed_utc="2026-12-31",
            market="US",
            model_version="fixture",
            brand_mentioned="1",
            domain_cited="0",
            evidence_reference="fixture",
        )
        self.assertEqual(
            evaluate(self.rows),
            {"completed": 1, "brand_mentioned": 1, "domain_cited": 0},
        )

    def test_missing(self):
        with self.assertRaises(ValueError):
            evaluate(self.rows[1:])

    def test_duplicate(self):
        with self.assertRaises(ValueError):
            evaluate(self.rows + self.rows[:1])
