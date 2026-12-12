-- Phase 5 + Phase 4B completion foundation. Additive only.
-- No provider secrets, passwords in clear text, or WhatsApp tokens are stored here.
CREATE TABLE IF NOT EXISTS admin_users (
 id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE COLLATE NOCASE, display_name TEXT NOT NULL,
 role TEXT NOT NULL CHECK(role IN ('founder','operator','auditor')),
 password_hash TEXT NOT NULL, password_salt TEXT NOT NULL, password_iterations INTEGER NOT NULL DEFAULT 310000,
 mfa_secret_ciphertext TEXT, mfa_secret_iv TEXT, mfa_enabled INTEGER NOT NULL DEFAULT 0 CHECK(mfa_enabled IN (0,1)),
 status TEXT NOT NULL DEFAULT 'invited' CHECK(status IN ('invited','active','suspended')),
 must_change_password INTEGER NOT NULL DEFAULT 1 CHECK(must_change_password IN (0,1)),
 created_by TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), last_login_at TEXT
);
CREATE TABLE IF NOT EXISTS admin_user_invites (
 id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
 token_hash TEXT NOT NULL UNIQUE, expires_at TEXT NOT NULL, consumed_at TEXT, created_by TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS admin_password_recovery (
 id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
 token_hash TEXT NOT NULL UNIQUE, expires_at TEXT NOT NULL, consumed_at TEXT,
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS admin_mfa_recovery_codes (
 id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
 code_hash TEXT NOT NULL, used_at TEXT, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS admin_session_identities (
 token_hash TEXT PRIMARY KEY REFERENCES admin_sessions(token_hash) ON DELETE CASCADE,
 user_id TEXT NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
 mfa_verified INTEGER NOT NULL DEFAULT 0 CHECK(mfa_verified IN (0,1)),
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS agent_training_modules (
 id TEXT PRIMARY KEY, agent_id TEXT NOT NULL REFERENCES agents(id) ON DELETE RESTRICT,
 module_key TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1, title TEXT NOT NULL, domain TEXT NOT NULL,
 competencies_json TEXT NOT NULL DEFAULT '[]', curriculum_json TEXT NOT NULL DEFAULT '[]',
 practice_cases_json TEXT NOT NULL DEFAULT '[]', evaluation_rubric_json TEXT NOT NULL DEFAULT '[]',
 minimum_score INTEGER NOT NULL DEFAULT 85 CHECK(minimum_score BETWEEN 0 AND 100),
 status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','approved','active','retired')),
 approved_by TEXT, approved_at TEXT, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), UNIQUE(agent_id,module_key,version)
);
CREATE TABLE IF NOT EXISTS agent_training_runs (
 id TEXT PRIMARY KEY, module_id TEXT NOT NULL REFERENCES agent_training_modules(id) ON DELETE RESTRICT,
 agent_id TEXT NOT NULL REFERENCES agents(id) ON DELETE RESTRICT, task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL,
 provider TEXT, model_id TEXT, assessment_json TEXT NOT NULL DEFAULT '{}',
 score INTEGER CHECK(score BETWEEN 0 AND 100), status TEXT NOT NULL CHECK(status IN ('passed','failed','blocked')),
 evaluator TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS agent_tool_catalog (
 tool_key TEXT PRIMARY KEY, category TEXT NOT NULL, description TEXT NOT NULL,
 input_schema_json TEXT NOT NULL DEFAULT '{}', risk_level TEXT NOT NULL CHECK(risk_level IN ('low','medium','high','critical')),
 requires_human_approval INTEGER NOT NULL DEFAULT 1 CHECK(requires_human_approval IN (0,1)),
 enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN (0,1)),
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS client_workspaces (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, slug TEXT NOT NULL UNIQUE, business_type TEXT NOT NULL,
 timezone TEXT NOT NULL DEFAULT 'Africa/Luanda', status TEXT NOT NULL DEFAULT 'setup' CHECK(status IN ('setup','active','paused','closed')),
 service_policy_json TEXT NOT NULL DEFAULT '{}', privacy_policy_json TEXT NOT NULL DEFAULT '{}', created_by TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS workspace_channels (
 id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL REFERENCES client_workspaces(id) ON DELETE CASCADE,
 channel TEXT NOT NULL CHECK(channel IN ('webchat','whatsapp','email','instagram','facebook')), provider TEXT NOT NULL,
 external_account_id TEXT, credential_reference TEXT,
 status TEXT NOT NULL DEFAULT 'disabled' CHECK(status IN ('disabled','pending_setup','testing','active','error')),
 capabilities_json TEXT NOT NULL DEFAULT '[]', last_verified_at TEXT,
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), UNIQUE(workspace_id,channel)
);
CREATE TABLE IF NOT EXISTS workspace_services (
 id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL REFERENCES client_workspaces(id) ON DELETE CASCADE,
 name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', duration_minutes INTEGER NOT NULL CHECK(duration_minutes BETWEEN 5 AND 1440),
 price_minor INTEGER, currency TEXT, active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
 booking_policy_json TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS workspace_business_hours (
 id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL REFERENCES client_workspaces(id) ON DELETE CASCADE,
 weekday INTEGER NOT NULL CHECK(weekday BETWEEN 0 AND 6), opens_at TEXT, closes_at TEXT,
 enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)), UNIQUE(workspace_id,weekday)
);
CREATE TABLE IF NOT EXISTS customer_conversations (
 id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL REFERENCES client_workspaces(id) ON DELETE CASCADE,
 channel TEXT NOT NULL, external_thread_id TEXT, customer_name TEXT, customer_contact TEXT,
 consent_status TEXT NOT NULL DEFAULT 'unknown' CHECK(consent_status IN ('unknown','granted','withdrawn')),
 status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','waiting_customer','waiting_team','closed','escalated')),
 assigned_agent_id TEXT REFERENCES agents(id) ON DELETE SET NULL, last_message_at TEXT, retention_until TEXT,
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS customer_messages (
 id TEXT PRIMARY KEY, conversation_id TEXT NOT NULL REFERENCES customer_conversations(id) ON DELETE CASCADE,
 direction TEXT NOT NULL CHECK(direction IN ('inbound','outbound','internal')), content TEXT NOT NULL,
 provider_message_id TEXT, delivery_status TEXT NOT NULL DEFAULT 'received' CHECK(delivery_status IN ('received','queued','sent','delivered','read','failed')),
 sender_type TEXT NOT NULL DEFAULT 'customer' CHECK(sender_type IN ('customer','agent','human','system')),
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), UNIQUE(provider_message_id)
);
CREATE TABLE IF NOT EXISTS customer_appointments (
 id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL REFERENCES client_workspaces(id) ON DELETE CASCADE,
 conversation_id TEXT REFERENCES customer_conversations(id) ON DELETE SET NULL,
 service_id TEXT REFERENCES workspace_services(id) ON DELETE SET NULL,
 customer_name TEXT NOT NULL, customer_contact TEXT NOT NULL, starts_at TEXT NOT NULL, ends_at TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'requested' CHECK(status IN ('requested','confirmed','cancelled','completed','no_show')),
 confirmation_reference TEXT NOT NULL UNIQUE, notes TEXT NOT NULL DEFAULT '', created_by TEXT NOT NULL DEFAULT 'system',
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_admin_session_identities_user ON admin_session_identities(user_id);
CREATE INDEX IF NOT EXISTS idx_admin_users_role_status ON admin_users(role,status);
CREATE INDEX IF NOT EXISTS idx_admin_invites_user_expiry ON admin_user_invites(user_id,expires_at);
CREATE INDEX IF NOT EXISTS idx_training_agent_status ON agent_training_modules(agent_id,status);
CREATE INDEX IF NOT EXISTS idx_training_runs_agent_date ON agent_training_runs(agent_id,created_at);
CREATE INDEX IF NOT EXISTS idx_customer_conversations_workspace_status ON customer_conversations(workspace_id,status,last_message_at);
CREATE INDEX IF NOT EXISTS idx_customer_messages_conversation_date ON customer_messages(conversation_id,created_at);
CREATE INDEX IF NOT EXISTS idx_customer_appointments_workspace_start ON customer_appointments(workspace_id,starts_at,status);
INSERT OR IGNORE INTO d1_migrations(migration_id,checksum,description)
SELECT '0006_identity_training_customer_operations',NULL,
 'Identity and MFA, agent training/evaluation, tool catalog, client workspaces, channel conversations and appointments'
WHERE EXISTS (SELECT 1 FROM d1_migrations WHERE migration_id='0005_security_access_control');
