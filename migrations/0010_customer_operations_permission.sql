-- Phase 5 security follow-up: explicitly gate customer workspace operations.
-- Founder-only by default; Operator/Auditor access remains denied until separately authorized.
INSERT OR IGNORE INTO role_permissions(role,permission_key,enabled) VALUES
 ('founder','customer_operations.manage',1),
 ('operator','customer_operations.manage',0),
 ('auditor','customer_operations.manage',0);

INSERT OR IGNORE INTO d1_migrations(migration_id,checksum,description)
VALUES('0010_customer_operations_permission',NULL,'Add explicit role permission for customer workspace operations');
