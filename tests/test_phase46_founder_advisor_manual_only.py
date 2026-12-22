from pathlib import Path
import sqlite3
import unittest


ROOT = Path(__file__).resolve().parents[1]
MIGRATION = ROOT / "migrations" / "0046_founder_advisor_manual_only.sql"


class FounderAdvisorManualOnlyMigrationTests(unittest.TestCase):
    def test_migration_disables_only_the_legacy_personal_schedule(self):
        db = sqlite3.connect(":memory:")
        try:
            db.execute("CREATE TABLE agent_automation_schedules(schedule_key TEXT PRIMARY KEY,agent_code TEXT,enabled INTEGER)")
            db.execute("CREATE TABLE d1_migrations(migration_id TEXT PRIMARY KEY,checksum TEXT,description TEXT)")
            db.execute("INSERT INTO agent_automation_schedules VALUES('daily_founder_briefing','FOUNDER_ADVISOR',1)")
            db.execute("INSERT INTO agent_automation_schedules VALUES('daily_idea_to_copy','RESEARCH',1)")
            db.executescript(MIGRATION.read_text(encoding="utf-8"))
            rows = dict(db.execute("SELECT schedule_key,enabled FROM agent_automation_schedules"))
            self.assertEqual(rows["daily_founder_briefing"], 0)
            self.assertEqual(rows["daily_idea_to_copy"], 1)
            self.assertEqual(
                db.execute("SELECT migration_id FROM d1_migrations WHERE migration_id='0046_founder_advisor_manual_only'").fetchone()[0],
                "0046_founder_advisor_manual_only",
            )
        finally:
            db.close()


if __name__ == "__main__":
    unittest.main()
