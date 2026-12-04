-- Cloudflare D1: draft schema; do not apply to production before approval.
CREATE TABLE IF NOT EXISTS daily (date TEXT PRIMARY KEY, visits INTEGER NOT NULL DEFAULT 0, pageviews INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS pages (page TEXT PRIMARY KEY, views INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS migration_baseline (id INTEGER PRIMARY KEY CHECK(id=1), visits INTEGER NOT NULL DEFAULT 0, pageviews INTEGER NOT NULL DEFAULT 0);
-- Historical daily and page aggregates should be imported into daily/pages instead of baseline when available.
