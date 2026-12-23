import json
from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import fetch_cellular_coverage as fcc


class TestCellularCoverage(unittest.TestCase):
    def test_itm_to_wgs84_jerusalem_accuracy(self):
        # Sample antenna #1 from data.gov.il: Jerusalem, "דרך שלווה 2" (X_ITM=217831, Y_ITM=630534)
        lat, lng = fcc.itm_to_wgs84(217831, 630534)
        self.assertTrue(31.70 <= lat <= 31.85, f"Unexpected Jerusalem lat: {lat}")
        self.assertTrue(35.15 <= lng <= 35.30, f"Unexpected Jerusalem lng: {lng}")

    def test_indoor_micro_cells_excluded(self):
        records = [
            {"סוג אתר": "אתר זעיר פנימי", "X_ITM": 217831, "Y_ITM": 630534, "חברה": "פלאפון", "טכנולוגיית שידור": "דור 4"},
            {"סוג אתר": "תרן חיצוני", "X_ITM": 217831, "Y_ITM": 630534, "חברה": "סלקום", "טכנולוגיית שידור": "דור 4 5"},
        ]
        outdoor = fcc.parse_outdoor_antennas(records)
        self.assertEqual(len(outdoor), 1)
        self.assertEqual(outdoor[0]["carrier"], "סלקום")
        self.assertEqual(outdoor[0]["techs"], ["5G", "4G"])

    def test_classify_tier_thresholds(self):
        self.assertEqual(fcc.classify_tier(0.8), "good")
        self.assertEqual(fcc.classify_tier(2.5), "good")
        self.assertEqual(fcc.classify_tier(3.4), "partial")
        self.assertEqual(fcc.classify_tier(5.5), "partial")
        self.assertEqual(fcc.classify_tier(8.1), "weak")
        self.assertEqual(fcc.classify_tier(None), "unknown")

    def test_build_coverage_payload_schema(self):
        assets = [
            {"id": 102, "lat": 31.3156, "lng": 35.3537},
            {"id": 103, "lat": 31.4655, "lng": 35.3884},
        ]
        records = [
            {"סוג אתר": "תורן קרקעי", "X_ITM": 217831, "Y_ITM": 630534, "חברה": "פלאפון", "טכנולוגיית שידור": "דור 3 4"},
        ]
        payload = fcc.build_coverage_payload(assets, records, now_iso="2026-12-23T12:00:00Z")
        self.assertEqual(payload["schema_version"], 1)
        self.assertEqual(payload["stats"]["total_records_scanned"], 1)
        self.assertEqual(payload["stats"]["outdoor_antennas_used"], 1)
        self.assertIn("102", payload["sites"])
        self.assertIn("103", payload["sites"])
        self.assertTrue(payload["source"]["official_map_url"].startswith("https://"))

    def test_public_cellular_coverage_json_valid_if_present(self):
        path = ROOT / "src" / "data" / "cellular_coverage.json"
        self.assertTrue(path.exists(), "src/data/cellular_coverage.json must exist")
        data = json.loads(path.read_text(encoding="utf-8"))
        self.assertEqual(data.get("schema_version"), 1)
        self.assertGreater(data["stats"]["outdoor_antennas_used"], 1000)
        self.assertGreaterEqual(len(data["sites"]), 120)
        for site_id, info in data["sites"].items():
            self.assertIn(info["level"], ("good", "partial", "weak", "unknown"))


if __name__ == "__main__":
    unittest.main()
