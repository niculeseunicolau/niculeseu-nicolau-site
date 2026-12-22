from pathlib import Path
import sqlite3
import unittest


ROOT = Path(__file__).resolve().parents[1]
MIGRATION = ROOT / "migrations" / "0045_b2_storage_write_lock.sql"


class B2StorageWriteLockMigrationTests(unittest.TestCase):
    def test_migration_is_additive_and_creates_one_expiring_global_lock(self):
        connection = sqlite3.connect(":memory:")
        try:
            connection.execute(
                "CREATE TABLE d1_migrations (migration_id TEXT PRIMARY KEY, checksum TEXT, description TEXT)"
            )
            connection.executescript(MIGRATION.read_text(encoding="utf-8"))
            tables = {
                row[0]
                for row in connection.execute(
                    "SELECT name FROM sqlite_master WHERE type='table'"
                )
            }
            self.assertIn("b2_storage_write_locks", tables)
            self.assertEqual(
                connection.execute(
                    "SELECT migration_id FROM d1_migrations WHERE migration_id='0045_b2_storage_write_lock'"
                ).fetchone()[0],
                "0045_b2_storage_write_lock",
            )

            first = connection.execute(
                "INSERT OR IGNORE INTO b2_storage_write_locks(lock_key,token,owner_id,expires_at) VALUES('global',?,?,?)",
                ("token-a", "founder-a", "2099-01-01T00:00:00.000Z"),
            )
            self.assertEqual(first.rowcount, 1)
            second = connection.execute(
                "INSERT OR IGNORE INTO b2_storage_write_locks(lock_key,token,owner_id,expires_at) VALUES('global',?,?,?)",
                ("token-b", "founder-b", "2099-01-01T00:00:00.000Z"),
            )
            self.assertEqual(second.rowcount, 0)

            released = connection.execute(
                "DELETE FROM b2_storage_write_locks WHERE lock_key='global' AND token=?",
                ("token-a",),
            )
            self.assertEqual(released.rowcount, 1)
            reacquired = connection.execute(
                "INSERT OR IGNORE INTO b2_storage_write_locks(lock_key,token,owner_id,expires_at) VALUES('global',?,?,?)",
                ("token-b", "founder-b", "2099-01-01T00:00:00.000Z"),
            )
            self.assertEqual(reacquired.rowcount, 1)
        finally:
            connection.close()


if __name__ == "__main__":
    unittest.main()
