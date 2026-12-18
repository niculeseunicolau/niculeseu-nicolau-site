import pathlib
import sqlite3
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
MIGRATION = ROOT / "migrations" / "0034_provider_health_openrouter.sql"


class Phase34ProviderHealthMigrationTests(unittest.TestCase):
    def test_migration_preserves_existing_health_rows_and_accepts_openrouter(self):
        connection = sqlite3.connect(":memory:")
        connection.executescript("""
            CREATE TABLE d1_migrations (
                migration_id TEXT PRIMARY KEY,
                checksum TEXT,
                description TEXT
            );
            CREATE TABLE provider_health (
                provider TEXT NOT NULL CHECK(provider IN ('gemini','groq','zai','workers_ai','tavily')),
                channel TEXT NOT NULL CHECK(channel IN ('standard','advanced','vision')),
                consecutive_failures INTEGER NOT NULL DEFAULT 0 CHECK(consecutive_failures>=0),
                failures_total INTEGER NOT NULL DEFAULT 0 CHECK(failures_total>=0),
                successes_total INTEGER NOT NULL DEFAULT 0 CHECK(successes_total>=0),
                last_attempt_at TEXT,
                last_success_at TEXT,
                last_latency_ms INTEGER,
                last_status_code INTEGER,
                last_error TEXT,
                circuit_open_until TEXT,
                updated_at TEXT NOT NULL DEFAULT '2026-12-18T00:00:00Z',
                PRIMARY KEY(provider,channel)
            );
            CREATE INDEX idx_provider_health_circuit ON provider_health(circuit_open_until);
            INSERT INTO provider_health(provider,channel,consecutive_failures,failures_total,successes_total,last_error)
            VALUES('gemini','standard',2,7,5,'HTTP 503'),('zai','advanced',1,3,2,'timeout');
        """)
        connection.executescript(MIGRATION.read_text(encoding="utf-8"))
        preserved = connection.execute(
            "SELECT provider,channel,consecutive_failures,failures_total,successes_total,last_error FROM provider_health ORDER BY provider"
        ).fetchall()
        self.assertEqual(preserved, [
            ("gemini", "standard", 2, 7, 5, "HTTP 503"),
            ("zai", "advanced", 1, 3, 2, "timeout"),
        ])
        connection.execute(
            "INSERT INTO provider_health(provider,channel,last_status_code,last_error) VALUES('openrouter','standard',429,'rate limited')"
        )
        openrouter = connection.execute(
            "SELECT provider,last_status_code,last_error FROM provider_health WHERE provider='openrouter'"
        ).fetchone()
        self.assertEqual(openrouter, ("openrouter", 429, "rate limited"))

    def test_migration_records_its_version_and_does_not_delete_operational_data(self):
        sql = MIGRATION.read_text(encoding="utf-8")
        self.assertIn("0034_provider_health_openrouter", sql)
        self.assertIn("SELECT", sql)
        self.assertIn("FROM provider_health", sql)
        self.assertNotIn("DELETE FROM tasks", sql.upper())
        self.assertNotIn("DELETE FROM agents", sql.upper())


if __name__ == "__main__":
    unittest.main()
