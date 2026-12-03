import unittest
from inventory.importer import import_adjustments


class ImporterSmokeTest(unittest.TestCase):
    def test_one_known_item_adjustment(self):
        result = import_adjustments('{"id":"event-1","sku":"book","delta":2}', {"book": 5})
        self.assertEqual(result["inventory"], {"book": 7})
