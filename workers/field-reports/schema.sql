-- Tiyuli (F19 #34): Community Field Reports — Cloudflare D1 Schema ($0 Free Tier)
--
-- Privacy & Anti-Spam Guarantees:
-- - ZERO GPS columns (no lat, lng, coords, or location history)
-- - ZERO free-text columns (no notes, comments, or user names)
-- - Strict CHECK constraints for category/status enums
-- - rate_limits stores SHA-256 daily salted IP hash ONLY (never raw IP addresses)

CREATE TABLE IF NOT EXISTS field_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  site_id TEXT NOT NULL CHECK (length(site_id) > 0 AND length(site_id) <= 64),
  category TEXT NOT NULL CHECK (category IN ('parking', 'water', 'trail', 'crowd')),
  status TEXT NOT NULL,
  geo_verified INTEGER NOT NULL DEFAULT 0 CHECK (geo_verified IN (0, 1)),
  created_at INTEGER NOT NULL,
  CHECK (
    (category = 'parking' AND status IN ('open', 'limited', 'full')) OR
    (category = 'water'   AND status IN ('clear', 'muddy', 'dry')) OR
    (category = 'trail'   AND status IN ('open', 'muddy', 'closed')) OR
    (category = 'crowd'   AND status IN ('calm', 'busy'))
  )
);

CREATE INDEX IF NOT EXISTS idx_field_reports_site_created
  ON field_reports (site_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_field_reports_created_at
  ON field_reports (created_at);

CREATE TABLE IF NOT EXISTS rate_limits (
  ip_day_hash TEXT NOT NULL,
  site_id TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('parking', 'water', 'trail', 'crowd')),
  last_reported_at INTEGER NOT NULL,
  PRIMARY KEY (ip_day_hash, site_id, category)
);

CREATE INDEX IF NOT EXISTS idx_rate_limits_last_reported
  ON rate_limits (last_reported_at);
