-- Rollback script for 0048_enterprise_crm.
-- Drops only the new additive enterprise CRM tables; preserves leads, client_workspaces,
-- workspace_services, workspace_channels, customer_conversations, customer_messages,
-- customer_appointments, marketing_campaigns and all existing history.
-- WARNING: back up CRM data before executing in any environment containing real records.

DROP TABLE IF EXISTS crm_post_sale_records;
DROP TABLE IF EXISTS crm_proposals;
DROP TABLE IF EXISTS crm_activities;
DROP TABLE IF EXISTS crm_opportunities;
DROP TABLE IF EXISTS crm_contacts;
DROP TABLE IF EXISTS crm_accounts;
DROP TABLE IF EXISTS crm_services;
DELETE FROM d1_migrations WHERE migration_id='0048_enterprise_crm';
