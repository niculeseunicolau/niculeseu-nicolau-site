import pathlib
import re
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]

EXPECTED = (
    "0022_public_repository_read_tool",
    "0023_provider_usage_daily_telemetry",
    "0024_reusable_production_pipelines",
    "0025_owned_media_assets",
    "0026_unified_media_library",
    "0027_provider_resilience",
)


class Phase24MigrationChainTests(unittest.TestCase):
    def test_all_pending_production_migrations_are_present_in_order(self):
        paths = sorted((ROOT / "migrations").glob("002[2-7]_*.sql"))
        names = tuple(re.search(r"(002[2-7]_[a-z0-9_]+)", path.name).group(1) for path in paths)
        self.assertEqual(names, EXPECTED)
        for name, path in zip(names, paths):
            self.assertIn(name, path.read_text(encoding="utf-8"))

    def test_pending_migrations_are_additive_and_preserve_operational_data(self):
        for path in sorted((ROOT / "migrations").glob("002[2-7]_*.sql")):
            sql = path.read_text(encoding="utf-8").upper()
            self.assertNotRegex(sql, r"\bDROP\s+TABLE\b")
            self.assertNotRegex(sql, r"\bDROP\s+COLUMN\b")
            self.assertNotRegex(sql, r"\bDELETE\s+FROM\s+(AGENTS|TASKS|DOCUMENTS)\b")


if __name__ == "__main__":
    unittest.main()
