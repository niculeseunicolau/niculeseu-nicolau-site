-- Phase 9: event-driven, read-only CRM and customer-conversation tools.
-- These tools expose only internal context. They cannot contact customers or change records.
INSERT OR IGNORE INTO agent_tool_catalog
 (tool_key,category,description,input_schema_json,risk_level,requires_human_approval,enabled)
VALUES
 ('crm.lead.read','crm','Read a CRM lead by ID for internal qualification. Contact email and phone are excluded.', '{"type":"object","properties":{"lead_id":{"type":"string","minLength":36,"maxLength":36}},"required":["lead_id"],"additionalProperties":false}', 'low',0,1),
 ('customer.conversation.read','customer_operations','Read the consented webchat conversation by ID for internal support review. Customer contact details are excluded.', '{"type":"object","properties":{"conversation_id":{"type":"string","minLength":36,"maxLength":36}},"required":["conversation_id"],"additionalProperties":false}', 'moderate',0,1);

INSERT OR IGNORE INTO agent_tool_permissions
 (agent_id,tool_key,permission,enabled,scope_json,granted_by)
SELECT id,'crm.lead.read','allow',1,'{"read_only":true,"contact_fields":false}','migration:0021'
FROM agents WHERE status='active' AND code IN ('SALES','ANALYST','MOTHER');

INSERT OR IGNORE INTO agent_tool_permissions
 (agent_id,tool_key,permission,enabled,scope_json,granted_by)
SELECT id,'customer.conversation.read','allow',1,'{"read_only":true,"contact_fields":false}','migration:0021'
FROM agents WHERE status='active' AND code IN ('SUPPORT','MOTHER');

INSERT OR IGNORE INTO d1_migrations(migration_id,checksum,description)
VALUES('0021_event_driven_read_tools',NULL,
 'Adds scoped read-only CRM and customer-conversation tools with explicit permissions for SALES, ANALYST, SUPPORT and MOTHER.');
