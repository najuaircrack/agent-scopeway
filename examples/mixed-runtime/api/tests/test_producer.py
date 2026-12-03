import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from producer import make_reading


class ProducerTests(unittest.TestCase):
    def test_shared_fixture_matches_producer(self):
        fixture = Path(__file__).resolve().parents[2] / "fixtures" / "readings.json"
        readings = json.loads(fixture.read_text(encoding="utf-8"))
        self.assertEqual(
            [make_reading(value["id"], value["valueMs"]) for value in readings], readings
        )

    def test_invalid_values_are_rejected(self):
        for value in (-1, True, "2", float("nan"), float("inf")):
            with self.assertRaises(ValueError):
                make_reading("a", value)


if __name__ == "__main__":
    unittest.main()
