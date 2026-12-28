-- Rollback reference for 0047_reconcile_disabled_tool_grants.
-- Safety: does NOT automatically re-enable image.generate or external-effect tools,
-- because they remain unimplemented or blocked by the 0 USD / Founder approval policy.
-- Removes only the migration ledger marker if an operator explicitly rolls back.
DELETE FROM d1_migrations WHERE migration_id='0047_reconcile_disabled_tool_grants';
