-- Phase 33: owned traffic campaign registry and consent-based UTM attribution.
-- Additive only: no lead, task, agent, or historical record is deleted or rewritten.
ALTER TABLE leads ADD COLUMN utm_source TEXT;
ALTER TABLE leads ADD COLUMN utm_medium TEXT;
ALTER TABLE leads ADD COLUMN utm_campaign TEXT;
ALTER TABLE leads ADD COLUMN utm_content TEXT;
ALTER TABLE leads ADD COLUMN utm_term TEXT;
ALTER TABLE leads ADD COLUMN landing_path TEXT;

CREATE INDEX IF NOT EXISTS idx_leads_utm_campaign
  ON leads(utm_campaign);

CREATE TABLE IF NOT EXISTS marketing_campaigns (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL CHECK(length(name) BETWEEN 3 AND 160),
  channel TEXT NOT NULL CHECK(channel IN ('organic','meta_ads','google_ads','tiktok_ads','other')),
  objective TEXT NOT NULL CHECK(length(objective) BETWEEN 3 AND 180),
  landing_url TEXT NOT NULL,
  utm_source TEXT NOT NULL,
  utm_medium TEXT NOT NULL,
  utm_campaign TEXT NOT NULL UNIQUE,
  utm_content TEXT,
  utm_term TEXT,
  budget_planned_aoa INTEGER NOT NULL DEFAULT 0 CHECK(budget_planned_aoa >= 0),
  spend_actual_aoa INTEGER CHECK(spend_actual_aoa IS NULL OR spend_actual_aoa >= 0),
  impressions INTEGER CHECK(impressions IS NULL OR impressions >= 0),
  clicks INTEGER CHECK(clicks IS NULL OR clicks >= 0),
  conversions INTEGER CHECK(conversions IS NULL OR conversions >= 0),
  revenue_aoa INTEGER CHECK(revenue_aoa IS NULL OR revenue_aoa >= 0),
  status TEXT NOT NULL DEFAULT 'planned' CHECK(status IN ('planned','running','paused','completed')),
  notes TEXT,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE INDEX IF NOT EXISTS idx_marketing_campaigns_created_at
  ON marketing_campaigns(created_at DESC);

INSERT INTO d1_migrations(migration_id, checksum, description)
VALUES(
  '0033_traffic_attribution_and_campaigns',
  '0033:traffic-attribution-and-campaigns:v1',
  'Owned campaign registry and consent-based UTM lead attribution'
);
