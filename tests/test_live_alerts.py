import unittest
from pathlib import Path
import json
import sys

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import fetch_live_alerts as fla


class TestLiveAlerts(unittest.TestCase):
    def test_build_alerts_payload_schema(self):
        sources = [
            {"id": "open_meteo", "name_he": "Open-Meteo", "name_en": "Open-Meteo", "url": "https://open-meteo.com/", "status": "ok", "http_status": 200},
            {"id": "inpa", "name_he": "רט״ג", "name_en": "INPA", "url": "https://www.parks.org.il/", "status": "fallback_manual", "http_status": None},
        ]
        payload = fla.build_alerts_payload(sources, now_iso="2026-12-23T10:00:00Z")
        self.assertEqual(payload["schema_version"], 1)
        self.assertEqual(payload["last_verified_at"], "2026-12-23T10:00:00Z")
        self.assertEqual(len(payload["sources"]), 2)
        self.assertIsInstance(payload["alerts"], list)
        for alert in payload["alerts"]:
            self.assertIn("site_id", alert)
            self.assertIn("severity", alert)
            self.assertIn("source_url", alert)
            self.assertTrue(alert["source_url"].startswith("https://"))

    def test_public_live_alerts_json_exists_and_valid(self):
        path = ROOT / "public" / "live_alerts.json"
        self.assertTrue(path.exists(), "public/live_alerts.json must exist for CORS-free client checks")
        data = json.loads(path.read_text(encoding="utf-8"))
        self.assertEqual(data.get("schema_version"), 1)
        self.assertIn("last_verified_at", data)
        self.assertIn("sources", data)
        self.assertIn("alerts", data)


if __name__ == "__main__":
    unittest.main()
