-- Phase 46: the personal Founder Advisor is manually triggered by the Founder.
-- This disables the legacy recurring schedule without deleting its audit history.
UPDATE agent_automation_schedules
SET enabled=0
WHERE schedule_key='daily_founder_briefing'
  AND agent_code='FOUNDER_ADVISOR';

INSERT OR IGNORE INTO d1_migrations(migration_id,checksum,description)
VALUES('0046_founder_advisor_manual_only',NULL,
 'Disables the legacy scheduled Founder Advisor briefing; the Founder may still trigger the personal briefing explicitly through the protected manual endpoint.');
