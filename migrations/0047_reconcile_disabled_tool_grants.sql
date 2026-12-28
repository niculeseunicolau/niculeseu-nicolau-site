-- Phase 47 (reconciliation): align D1 tool permissions with disabled catalog entries.
-- Specifically disables stale enabled=1 grants for image.generate and ensures
-- unimplemented or approval-gated external tools remain disabled in agent_tool_catalog.
-- Additive/idempotent: preserves all rows and audit history; does not delete permissions.

UPDATE agent_tool_catalog
SET enabled=0,
    updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE tool_key IN ('image.generate','booking.confirm','booking.request.create','payment.execute','messaging.send')
  AND enabled<>0;

UPDATE agent_tool_permissions
SET enabled=0,
    permission='deny',
    updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE tool_key IN ('image.generate','booking.confirm','booking.request.create','payment.execute','messaging.send')
  AND (enabled<>0 OR permission<>'deny');

INSERT OR IGNORE INTO d1_migrations(migration_id,checksum,description)
VALUES(
  '0047_reconcile_disabled_tool_grants',
  NULL,
  'Reconciles agent_tool_permissions with disabled catalog entries for image.generate and externally gated tools without deleting history.'
);
