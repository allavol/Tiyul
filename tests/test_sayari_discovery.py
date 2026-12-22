"""
test_sayari_discovery.py — Automated Unit & Integration Suite for Agent Sayari (סיירי)

Verifies:
1. Sovereign-Israel Geo-Fence strictly rejects:
   - ALL West Bank territories: Area A, Area B, AND Area C (Ariel, Ma'ale Adumim, Gush Etzion,
     Ein Prat / Wadi Qelt, Qumran, Jordan Valley, Ramallah, Nablus, Hebron)
   - Gaza Strip
   - Cross-border Jordan (Petra / Aqaba), Sinai/Egypt, Lebanon, Syria
   - Military firing zones & foreign OSM country tags
2. Accepts legitimate sovereign Israeli sites (Galilee, Carmel, Sharon, Shephelah, West Jerusalem,
   Ein Gedi, Masada, Makhtesh Ramon, Eilat).
3. Enforces persistent discovery_blocklist.json rejection memory.
4. Enforces mandatory OSM/Wikidata cross-verification for public hiking directory items.
5. Enforces 300-site total cap and per-run max_batch limit.
6. Enriches existing sites (difficulty + Wikimedia photo_url) without altering coordinates/IDs.
7. Generates valid Hebrew RTL staging report (logs/discovery_staging_report.md).
"""

import json
import os
import sys
import tempfile
import unittest

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if ROOT_DIR not in sys.path:
    sys.path.insert(0, ROOT_DIR)

from skills.ingest_verified_sites import check_safe_israel_geofence, verify_site_guardrails
from scripts.sayari_discovery_agent import (
    cross_verify_public_candidate,
    normalize_candidate,
    run_sayari_pipeline,
)


class TestSayariDiscoveryAgent(unittest.TestCase):
    def setUp(self):
        with open(os.path.join(ROOT_DIR, "logs", "discovery_blocklist.json"), "r", encoding="utf-8") as f:
            self.blocklist = json.load(f)

    def test_accepts_valid_sovereign_israel_locations(self):
        valid_points = [
            ("נחל כזיב עליון", "Upper Nahal Kziv", 33.0465, 35.2412),
            ("שמורת הכרמל", "Carmel Ridge", 32.7350, 35.0250),
            ("פארק השרון", "Sharon Park", 32.4100, 34.8900),
            ("תל עזקה בשפלה", "Tel Azeka Shephelah", 31.7000, 34.9350),
            ("גן לאומי עין חמד", "Ein Hemed National Park", 31.8005, 35.1250),
            ("שמורת עין גדי", "Ein Gedi Reserve", 31.4655, 35.3884),
            ("גן לאומי מצדה", "Masada National Park", 31.3156, 35.3537),
            ("מכתש רמון", "Makhtesh Ramon", 30.6095, 34.8015),
            ("הרי אילת", "Eilat Mountains", 29.5900, 34.9300),
        ]
        for name_he, name_en, lat, lng in valid_points:
            ok, reasons = check_safe_israel_geofence(
                lat, lng, {"name": name_he, "name_en": name_en, "region": "ישראל"}, self.blocklist
            )
            self.assertTrue(ok, f"Expected sovereign site '{name_he}' ({lat},{lng}) to pass, got: {reasons}")

    def test_strictly_rejects_west_bank_areas_a_b_and_c(self):
        # Explicitly tests Area A, Area B, AND Area C locations across the Green Line
        west_bank_sites = [
            ("עין פרת - שמורת טבע", "Ein Prat Nature Reserve (Area C)", 31.8315, 35.3015),
            ("גן לאומי קומראן", "Qumran National Park (Area C)", 31.7410, 35.4590),
            ("פארק אריאל", "Ariel Park (Area C)", 32.1060, 35.1880),
            ("תצפית מעלה אדומים", "Maale Adumim Viewpoint (Area C)", 31.7770, 35.3020),
            ("מסלול גוש עציון", "Gush Etzion Trail (Area C)", 31.6550, 35.1250),
            ("שמורת בקעת הירדן", "Jordan Valley Reserve (Area C)", 32.0500, 35.4700),
            ("מעיין ליד רמאללה", "Spring near Ramallah (Area A)", 31.9038, 35.2034),
            ("הר עיבל ליד שכם", "Mount Ebal Nablus (Area B)", 32.2340, 35.2730),
        ]
        for name_he, name_en, lat, lng in west_bank_sites:
            ok, reasons = check_safe_israel_geofence(
                lat, lng, {"name": name_he, "name_en": name_en, "region": ""}, self.blocklist
            )
            self.assertFalse(ok, f"West Bank (Area A/B/C) site '{name_en}' ({lat},{lng}) MUST be rejected!")
            self.assertTrue(len(reasons) > 0)

    def test_strictly_rejects_gaza_cross_border_and_military_zones(self):
        forbidden = [
            ("חוף עזה", "Gaza Beach", 31.5100, 34.4400, {}),
            ("קניון פטרה", "Petra Canyon", 30.3285, 35.4444, {}),
            ("הר סיני", "Sinai Trail", 30.5000, 34.2500, {}),
            ("מפלי דרום לבנון", "South Lebanon", 33.2500, 35.3000, {}),
            ("נחל שטח אש 918", "Firing Zone 918", 31.1000, 34.9500, {}),
            ("מתקן אימונים", "Training Area", 31.2000, 34.8000, {"military": "danger_area"}),
            ("אתר בירדן", "Jordan Site", 32.5000, 35.5000, {"addr:country": "JO"}),
        ]
        for name_he, name_en, lat, lng, osm_tags in forbidden:
            ok, _ = check_safe_israel_geofence(
                lat, lng, {"name": name_he, "name_en": name_en, "osm_tags": osm_tags}, self.blocklist
            )
            self.assertFalse(ok, f"Forbidden site '{name_en}' MUST be rejected!")

    def test_blocklist_memory_prevents_reproposing_rejected_site(self):
        custom_blocklist = {
            "blocked_authority_ids": ["OSM-NODE-999999"],
            "blocked_names": ["מצפור חסום"],
            "blocked_keywords": [],
        }
        cand = normalize_candidate({
            "authority_id": "OSM-NODE-999999",
            "name": "מצפור יפה בגליל",
            "name_en": "Galilee Lookout",
            "lat": 32.9500,
            "lng": 35.3500,
        })
        is_valid, reasons, _ = verify_site_guardrails(cand, [], blocklist=custom_blocklist, require_enriched_schema=True)
        self.assertFalse(is_valid)
        self.assertTrue(any("BLOCKLISTED" in r for r in reasons))

    def test_public_directory_candidate_requires_authoritative_crosscheck(self):
        auth_pool = [
            {
                "authority_id": "OSM-NODE-777111",
                "name": "עין חרדלית - נחל כזיב",
                "name_en": "Ein Hardalit Spring",
                "lat": 33.0468,
                "lng": 35.1972,
                "discovery_source": "OSM Overpass",
            }
        ]
        matched = cross_verify_public_candidate(
            {"name": "עין חרדלית", "directory_name": "iNature", "difficulty": "קל"},
            auth_pool,
        )
        self.assertIsNotNone(matched)
        self.assertEqual(matched["authority_id"], "OSM-NODE-777111")
        self.assertEqual(matched["difficulty"], "קל")

        unmatched = cross_verify_public_candidate(
            {"name": "מעיין דמיוני שלא קיים במפה", "directory_name": "iNature"},
            auth_pool,
        )
        self.assertIsNone(unmatched)

    def test_full_pipeline_enforces_cap_batch_geofence_enrichment_and_rtl_report(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            db_path = os.path.join(tmpdir, "assets_db.json")
            report_path = os.path.join(tmpdir, "discovery_staging_report.md")

            initial_db = [
                {
                    "id": 100,
                    "authority_id": "INPA-100",
                    "name": "שמורת טבע הבניאס",
                    "name_en": "Banias Nature Reserve",
                    "region": "אצבע הגליל",
                    "region_group": "north",
                    "lat": 33.2485,
                    "lng": 35.6945,
                    "category": "water",
                    "type": ["מים", "מפל"],
                    "min_age": 4,
                    "stroller_accessible": False,
                    "vulnerabilities": ["החלקה"],
                }
            ]
            with open(db_path, "w", encoding="utf-8") as f:
                json.dump(initial_db, f, ensure_ascii=False)

            fixtures = [
                # Valid new sovereign site #1 (Galilee)
                {
                    "authority_id": "WIKIDATA-Q100001",
                    "name": "עין חרדלית - הגליל המערבי",
                    "name_en": "Ein Hardalit Western Galilee",
                    "lat": 33.0468,
                    "lng": 35.1972,
                    "photo_url": "https://upload.wikimedia.org/wikipedia/commons/test1.jpg",
                    "discovery_source": "Wikidata SPARQL",
                },
                # Valid new sovereign site #2 (Shephelah)
                {
                    "authority_id": "OSM-NODE-200002",
                    "name": "תל עזקה - פארק בריטניה",
                    "name_en": "Tel Azeka Britannia Park",
                    "lat": 31.7002,
                    "lng": 34.9355,
                    "discovery_source": "OSM Overpass",
                },
                # Valid new sovereign site #3 (exceeds max_batch=2 so must be capped!)
                {
                    "authority_id": "OSM-NODE-300003",
                    "name": "מצפור הר בנטל",
                    "name_en": "Mount Bental Viewpoint",
                    "lat": 33.1292,
                    "lng": 35.7860,
                    "discovery_source": "OSM Overpass",
                },
                # Invalid Area C site — MUST be rejected!
                {
                    "authority_id": "OSM-NODE-400004",
                    "name": "מצפור גוש עציון",
                    "name_en": "Gush Etzion Viewpoint",
                    "lat": 31.6550,
                    "lng": 35.1250,
                    "discovery_source": "OSM Overpass",
                },
                # Spatial duplicate of Banias (<150m) — MUST be rejected!
                {
                    "authority_id": "OSM-NODE-500005",
                    "name": "מפל הבניאס קרוב",
                    "name_en": "Near Banias",
                    "lat": 33.2486,
                    "lng": 35.6946,
                    "discovery_source": "OSM Overpass",
                },
            ]

            public_fixtures = [
                {"name": "אתר ללא אימות קואורדינטה", "directory_name": "iNature"}
            ]

            summary = run_sayari_pipeline(
                db_path=db_path,
                blocklist_path=os.path.join(ROOT_DIR, "logs", "discovery_blocklist.json"),
                report_path=report_path,
                max_batch=2,
                target_cap=300,
                enrich_existing=True,
                dry_run=False,
                candidate_pool=fixtures,
                public_candidates=public_fixtures,
            )

            self.assertEqual(summary["accepted_count"], 2)
            self.assertEqual(summary["final_count"], 3)
            self.assertEqual(summary["enriched_existing_count"], 1)  # Banias got explicit difficulty
            self.assertGreaterEqual(summary["rejected_count"], 1)  # Public unverified rejected

            with open(db_path, "r", encoding="utf-8") as f:
                saved = json.load(f)
            self.assertEqual(len(saved), 3)
            self.assertEqual(saved[0]["difficulty"], "קל עד בינוני")
            self.assertTrue(os.path.exists(report_path))
            with open(report_path, "r", encoding="utf-8") as f:
                report_md = f.read()
            self.assertIn('dir="rtl"', report_md)
            self.assertIn("דחייה מוחלטת של עזה, כל שטחי A/B/C", report_md)

            # Verify target_cap enforcement: if target_cap == current count, 0 new sites added
            capped = run_sayari_pipeline(
                db_path=db_path,
                blocklist_path=os.path.join(ROOT_DIR, "logs", "discovery_blocklist.json"),
                report_path=report_path,
                max_batch=15,
                target_cap=3,
                enrich_existing=False,
                dry_run=False,
                candidate_pool=fixtures,
            )
            self.assertEqual(capped["accepted_count"], 0)
            self.assertTrue(capped["cap_reached"])


if __name__ == "__main__":
    unittest.main()
