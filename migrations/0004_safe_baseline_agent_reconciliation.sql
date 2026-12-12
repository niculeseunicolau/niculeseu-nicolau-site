-- Phase 4A — safe baseline and legacy-agent reconciliation.
-- IMPORTANT:
-- 1. Never execute either historical 0003 migration again.
-- 2. Run only after a D1 backup and the read-only preflight in the accompanying document.
-- 3. This migration does not insert, delete, rename, pause, or update rows in agents.
-- 4. Mapping rows are metadata only; they do not grant tools or execution permissions.

CREATE TABLE IF NOT EXISTS schema_baselines (
  baseline_id TEXT PRIMARY KEY,
  baseline_version TEXT NOT NULL,
  schema_signature TEXT NOT NULL,
  agent_count INTEGER NOT NULL,
  verified_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  notes TEXT NOT NULL
);

-- Establish the baseline only when the complete known schema and exact 12-agent
-- legacy catalogue are present. VALUES avoids SQLite's compound-SELECT term limit.
WITH expected(code) AS (VALUES
  ('MOTHER'),('SCOUT'),('CREATOR'),('SALES'),('SUPPORT'),('ANALYST'),
  ('OPERATIONS'),('MARKETING'),('PRODUCER'),('ADMIN'),('RESEARCH'),('COMMUNITY')
)
INSERT OR IGNORE INTO schema_baselines (
  baseline_id, baseline_version, schema_signature, agent_count, notes
)
SELECT
  'phase4-pre-0004',
  'pre-0004',
  'core-12-tables;agents-14-columns;legacy-12-agent-codes',
  12,
  'Existing D1 schema verified before Phase 4A; historical migration order intentionally not inferred.'
WHERE
  (SELECT COUNT(*) FROM sqlite_master
    WHERE type='table' AND name IN (
      'leads','agents','tasks','ai_conversations','ai_messages',
      'automation_events','admin_sessions','task_runs','operational_events',
      'department_messages','knowledge_items','human_approvals'
    )) = 12
  AND (SELECT COUNT(*) FROM pragma_table_info('agents')
    WHERE name IN (
      'id','code','name','department','purpose','brain','status','created_at',
      'updated_at','model_provider','model_id','skills_json','instructions','updated_by'
    )) = 14
  AND (SELECT COUNT(*) FROM agents) = 12
  AND (SELECT COUNT(*) FROM agents WHERE status='active') = 12
  AND NOT EXISTS (
    SELECT 1
    FROM expected
    LEFT JOIN agents a ON a.code = expected.code
    WHERE a.id IS NULL
  );

CREATE TABLE IF NOT EXISTS agent_role_mappings (
  agent_id TEXT PRIMARY KEY REFERENCES agents(id) ON DELETE RESTRICT,
  agent_code TEXT NOT NULL UNIQUE,
  domain_key TEXT NOT NULL,
  profile_key TEXT NOT NULL,
  mapping_status TEXT NOT NULL DEFAULT 'legacy_mapped'
    CHECK (mapping_status IN ('legacy_mapped','review_required','retired')),
  mapping_note TEXT NOT NULL,
  mapped_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- Map the 12 existing records by their stable code. No agent is created here.
WITH mapping(agent_code,domain_key,profile_key) AS (VALUES
  ('MOTHER','direction_governance','mother_orchestration'),
  ('SCOUT','intelligence_market_strategy','market_research'),
  ('RESEARCH','intelligence_market_strategy','research_validation'),
  ('CREATOR','marketing_growth','content_creation'),
  ('MARKETING','marketing_growth','marketing_strategy_distribution'),
  ('SALES','sales_business_development','sales_qualification'),
  ('PRODUCER','creation_production','audiovisual_production'),
  ('SUPPORT','customer_service_success','customer_support'),
  ('COMMUNITY','customer_service_success','customer_relationships'),
  ('OPERATIONS','operations_administration','operations_coordination'),
  ('ADMIN','operations_administration','administration'),
  ('ANALYST','data_knowledge_performance','data_analysis')
)
INSERT OR IGNORE INTO agent_role_mappings (
  agent_id, agent_code, domain_key, profile_key, mapping_status, mapping_note
)
SELECT
  a.id, a.code, m.domain_key, m.profile_key, 'legacy_mapped',
  'Legacy record retained. Functional scope and permissions still require review; mapping alone does not authorize execution.'
FROM agents a
JOIN mapping m ON m.agent_code = a.code
WHERE EXISTS (
  SELECT 1 FROM schema_baselines WHERE baseline_id='phase4-pre-0004'
);

-- Deliberately no UPDATE/DELETE against agents, tasks, task_runs, approvals,
-- leads, messages, knowledge, or operational history.
