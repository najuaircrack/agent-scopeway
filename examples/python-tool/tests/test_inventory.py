import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from inventory import apply_change


class InventoryTests(unittest.TestCase):
    def test_stock_can_reach_zero(self):
        self.assertEqual(apply_change(3, -3), 0)
        self.assertEqual(apply_change(0, 2), 2)

    def test_insufficient_stock_is_rejected(self):
        with self.assertRaises(ValueError):
            apply_change(2, -3)
        with self.assertRaises(ValueError):
            apply_change(-1, 2)

    def test_noninteger_and_boolean_values_are_rejected(self):
        for quantity in (True, 1.5, "1"):
            with self.assertRaises(TypeError):
                apply_change(quantity, 0)


if __name__ == "__main__":
    unittest.main()
