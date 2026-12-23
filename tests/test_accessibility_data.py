import json
from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import fetch_accessibility_data as fad


class TestAccessibilityData(unittest.TestCase):
    def test_zero_inference_from_stroller_accessible(self):
        # Even when stroller_accessible is True, missing OSM tags MUST remain 'unverified'
        site = {"id": 999, "lat": 32.0, "lng": 35.0, "stroller_accessible": True}
        entry = fad.evaluate_site_from_elements(site, [])
        self.assertEqual(entry["wheelchair"], "unverified")
        self.assertEqual(entry["source"], "none")
        self.assertIsNone(entry["wheelchair_evidence"])

    def test_toilet_and_parking_wheelchair_do_not_promote_trail_status(self):
        site = {"id": 100, "lat": 32.0, "lng": 35.0, "stroller_accessible": True}
        elements = [
            {
                "type": "node",
                "lat": 32.0005,
                "lon": 35.0005,
                "tags": {"amenity": "toilets", "wheelchair": "yes", "toilets:wheelchair": "yes"},
            },
            {
                "type": "node",
                "lat": 32.0008,
                "lon": 35.0002,
                "tags": {"amenity": "parking", "wheelchair": "yes", "capacity:disabled": "2"},
            },
            {
                "type": "node",
                "lat": 32.0003,
                "lon": 35.0003,
                "tags": {"amenity": "cafe", "wheelchair": "yes"},
            },
        ]
        entry = fad.evaluate_site_from_elements(site, elements)
        self.assertEqual(entry["wheelchair"], "unverified")
        self.assertTrue(entry["accessible_toilets"])
        self.assertTrue(entry["disabled_parking"])
        self.assertEqual(entry["source"], "osm")

    def test_explicit_site_wheelchair_tags_and_conflict_handling(self):
        site = {"id": 101, "lat": 32.0, "lng": 35.0, "stroller_accessible": False}
        # Explicit yes on nature reserve
        yes_entry = fad.evaluate_site_from_elements(
            site,
            [
                {
                    "type": "way",
                    "center": {"lat": 32.0002, "lon": 35.0001},
                    "tags": {"leisure": "nature_reserve", "wheelchair": "yes", "name:he": "שמורת הדגמה"},
                }
            ],
        )
        self.assertEqual(yes_entry["wheelchair"], "yes")
        self.assertIn("OSM leisure=nature_reserve", yes_entry["wheelchair_evidence"])

        # Conflict yes + no at same priority -> conservative 'limited'
        conflict_entry = fad.evaluate_site_from_elements(
            site,
            [
                {
                    "type": "way",
                    "center": {"lat": 32.0002, "lon": 35.0001},
                    "tags": {"highway": "footway", "wheelchair": "yes"},
                },
                {
                    "type": "way",
                    "center": {"lat": 32.0003, "lon": 35.0002},
                    "tags": {"highway": "path", "wheelchair": "no"},
                },
            ],
        )
        self.assertEqual(conflict_entry["wheelchair"], "limited")

    def test_out_of_radius_elements_ignored(self):
        site = {"id": 102, "lat": 32.0, "lng": 35.0}
        far_elem = {
            "type": "node",
            "lat": 32.02,  # >2 km away
            "lon": 35.0,
            "tags": {"tourism": "attraction", "wheelchair": "yes"},
        }
        entry = fad.evaluate_site_from_elements(site, [far_elem], radius_m=600.0)
        self.assertEqual(entry["wheelchair"], "unverified")
        self.assertEqual(entry["source"], "none")

    def test_surface_and_dog_hazards_extraction(self):
        site = {"id": 103, "lat": 32.0, "lng": 35.0}
        elements = [
            {
                "type": "way",
                "center": {"lat": 32.001, "lon": 35.0},
                "tags": {"highway": "footway", "surface": "boardwalk;paved"},
            },
            {
                "type": "way",
                "center": {"lat": 32.0012, "lon": 35.0},
                "tags": {"highway": "steps", "surface": "rock"},
            },
            {
                "type": "node",
                "lat": 32.0015,
                "lon": 35.0,
                "tags": {"ladder": "yes"},
            },
            {
                "type": "way",
                "center": {"lat": 32.0018, "lon": 35.0},
                "tags": {"natural": "cliff"},
            },
            {
                "type": "node",
                "lat": 32.002,
                "lon": 35.0,
                "tags": {"ford": "yes"},
            },
        ]
        entry = fad.evaluate_site_from_elements(site, elements)
        self.assertEqual(entry["surface"], ["boardwalk", "paved", "rock"])
        self.assertEqual(
            entry["physical_hazards_for_dogs"],
            ["cliff", "ford", "ladder", "steps"],
        )
        # Hazards alone must NOT fabricate a wheelchair value
        self.assertEqual(entry["wheelchair"], "unverified")

    def test_build_payload_schema_and_existing_json_if_present(self):
        assets = [
            {"id": 1, "lat": 32.0, "lng": 35.0, "stroller_accessible": True},
            {"id": 2, "lat": 31.5, "lng": 35.3, "stroller_accessible": False},
        ]
        payload = fad.build_accessibility_payload(
            assets,
            {
                "1": [
                    {
                        "type": "node",
                        "lat": 32.0001,
                        "lon": 35.0001,
                        "tags": {"tourism": "viewpoint", "wheelchair": "no"},
                    }
                ],
                "2": [],
            },
            now_iso="2026-12-23T12:00:00Z",
            batches_succeeded=1,
            batches_failed=0,
        )
        self.assertEqual(payload["schema_version"], 1)
        self.assertEqual(payload["stats"]["wheelchair_no"], 1)
        self.assertEqual(payload["stats"]["wheelchair_unverified"], 1)
        self.assertEqual(payload["stats"]["wheelchair_yes"], 0)
        self.assertFalse(payload["sources"]["data_gov_il"]["nature_accessibility_layer_found"])

        json_path = ROOT / "src" / "data" / "accessibility_data.json"
        if json_path.exists():
            real_data = json.loads(json_path.read_text(encoding="utf-8"))
            self.assertEqual(real_data.get("schema_version"), 1)
            self.assertGreaterEqual(len(real_data.get("sites", {})), 120)
            for sid, info in real_data["sites"].items():
                self.assertIn(info["wheelchair"], fad.VALID_WHEELCHAIR_VALUES)
                self.assertIn(info["source"], ("osm", "gov+osm", "none"))
                self.assertIsInstance(info["surface"], list)
                self.assertIsInstance(info["physical_hazards_for_dogs"], list)


if __name__ == "__main__":
    unittest.main()
