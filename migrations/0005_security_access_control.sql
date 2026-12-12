-- Phase 4B — security, access control and operational governance.
-- Additive only: preserves existing sessions, approvals, agents and operational history.
-- Requires the verified Phase 4A baseline and 12 legacy agent mappings.
-- No agent receives a tool grant by this migration.

CREATE TABLE IF NOT EXISTS role_permissions (
  role TEXT NOT NULL CHECK (role IN ('founder','operator','auditor')),
  permission_key TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0,1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (role, permission_key)
);

WITH permissions(permission_key) AS (VALUES
  ('overview.read'),('agents.read'),('agents.manage'),
  ('tasks.read'),('tasks.create'),('tasks.update'),('tasks.execute'),('tasks.orchestrate'),
  ('ai.use'),('approvals.read'),('approvals.request'),('approvals.decide'),
  ('messages.read'),('messages.write'),('knowledge.read'),('knowledge.write'),
  ('events.read'),('integrations.read'),('integrations.test'),
  ('leads.read'),('leads.update'),('security.read'),('security.manage')
)
INSERT OR IGNORE INTO role_permissions(role,permission_key,enabled)
SELECT 'founder', permission_key, 1 FROM permissions;

WITH permissions(permission_key) AS (VALUES
  ('overview.read'),('agents.read'),('tasks.read'),('tasks.create'),
  ('tasks.update'),('tasks.execute'),('tasks.orchestrate'),('ai.use'),
  ('approvals.read'),('messages.read'),('messages.write'),
  ('knowledge.read'),('knowledge.write'),('events.read'),
  ('integrations.read'),('leads.read')
)
INSERT OR IGNORE INTO role_permissions(role,permission_key,enabled)
SELECT 'operator', permission_key, 1 FROM permissions;

WITH permissions(permission_key) AS (VALUES
  ('overview.read'),('agents.read'),('tasks.read'),('approvals.read'),
  ('knowledge.read'),('events.read'),('integrations.read'),('leads.read'),
  ('security.read')
)
INSERT OR IGNORE INTO role_permissions(role,permission_key,enabled)
SELECT 'auditor', permission_key, 1 FROM permissions;

-- Session role and revocation metadata live beside the legacy session table,
-- avoiding a destructive or incompatible ALTER of existing session records.
CREATE TABLE IF NOT EXISTS admin_session_controls (
  token_hash TEXT PRIMARY KEY REFERENCES admin_sessions(token_hash) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'founder' CHECK (role IN ('founder','operator','auditor')),
  revoked_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
INSERT OR IGNORE INTO admin_session_controls(token_hash,role)
SELECT token_hash,'founder' FROM admin_sessions;

CREATE INDEX IF NOT EXISTS idx_session_controls_role ON admin_session_controls(role,revoked_at);
CREATE INDEX IF NOT EXISTS idx_admin_sessions_last_seen ON admin_sessions(last_seen_at);

-- Failed login attempts store only a one-way hash of the Cloudflare client IP.
CREATE TABLE IF NOT EXISTS login_attempts (
  id TEXT PRIMARY KEY,
  ip_hash TEXT NOT NULL,
  succeeded INTEGER NOT NULL DEFAULT 0 CHECK (succeeded IN (0,1)),
  request_id TEXT,
  attempted_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_login_attempts_ip_time ON login_attempts(ip_hash,attempted_at);
CREATE INDEX IF NOT EXISTS idx_login_attempts_time ON login_attempts(attempted_at);

-- Public contact form throttling stores hashes only, not raw IP addresses or emails.
CREATE TABLE IF NOT EXISTS contact_rate_limits (
  id TEXT PRIMARY KEY,
  ip_hash TEXT NOT NULL,
  email_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_contact_rate_ip_time ON contact_rate_limits(ip_hash,created_at);
CREATE INDEX IF NOT EXISTS idx_contact_rate_email_time ON contact_rate_limits(email_hash,created_at);

-- Approval integrity binds a decision to the exact stored payload and an expiry.
-- Legacy approvals without an integrity row remain visible but cannot be approved.
CREATE TABLE IF NOT EXISTS approval_integrity (
  approval_id TEXT PRIMARY KEY REFERENCES human_approvals(id) ON DELETE RESTRICT,
  payload_hash TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  consumed_at TEXT,
  decision_session_hash TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_approval_integrity_expiry ON approval_integrity(expires_at,consumed_at);

-- Explicit agent tool permissions. Empty by default: no tool execution is granted.
CREATE TABLE IF NOT EXISTS agent_tool_permissions (
  agent_id TEXT NOT NULL REFERENCES agents(id) ON DELETE RESTRICT,
  tool_key TEXT NOT NULL,
  permission TEXT NOT NULL DEFAULT 'deny' CHECK (permission IN ('allow','deny')),
  enabled INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0,1)),
  scope_json TEXT NOT NULL DEFAULT '{}',
  granted_by TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (agent_id,tool_key)
);
CREATE INDEX IF NOT EXISTS idx_agent_tool_permissions_enabled ON agent_tool_permissions(enabled,permission);

CREATE TABLE IF NOT EXISTS security_audit_log (
  id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  actor_type TEXT NOT NULL,
  actor_id TEXT,
  role TEXT,
  resource_type TEXT,
  resource_id TEXT,
  outcome TEXT NOT NULL CHECK (outcome IN ('success','denied','failure','info')),
  reason TEXT,
  request_id TEXT,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_security_audit_created ON security_audit_log(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_security_audit_actor ON security_audit_log(actor_type,actor_id,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_security_audit_resource ON security_audit_log(resource_type,resource_id,created_at DESC);

-- Record this migration only when the approved Phase 4A baseline is present.
INSERT OR IGNORE INTO d1_migrations(migration_id,checksum,description)
SELECT
  '0005_security_access_control',
  NULL,
  'Adds role permissions, revocable session controls, login throttling, approval integrity, deny-by-default agent tool permissions and security audit history.'
WHERE EXISTS (
  SELECT 1 FROM d1_migrations
  WHERE migration_id='0004_safe_baseline_agent_reconciliation'
)
AND (SELECT COUNT(*) FROM agent_role_mappings)=12;

-- This migration deliberately does not update/delete legacy agents, tasks,
-- task_runs, approvals, leads, messages, knowledge or operational events.
