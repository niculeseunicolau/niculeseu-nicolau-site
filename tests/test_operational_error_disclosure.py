import re
import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]


class OperationalErrorDisclosureTests(unittest.TestCase):
    def test_public_worker_responses_do_not_return_raw_exception_messages(self):
        source = (ROOT / "worker/index.js").read_text()
        self.assertNotRegex(source, r'detail\s*:\s*String\([^)]*\.message')
        self.assertNotIn("modelErrors.push(String(error.message||error))", source)
        self.assertIn("modelErrors.push(summarizeOperationalError(error))", source)

    def test_crm_and_execution_guard_use_allowlisted_error_summaries(self):
        crm = (ROOT / "worker/crm-enterprise.js").read_text()
        guard = (ROOT / "worker/execution-guard.js").read_text()
        self.assertIn('import { summarizeOperationalError } from "./operational-errors.js";', crm)
        self.assertIn("detail: summarizeOperationalError(error)", crm)
        self.assertIn('import { summarizeOperationalError } from "./operational-errors.js";', guard)
        self.assertIn("detail: summarizeOperationalError(error)", guard)

    def test_operational_error_helper_never_echoes_unknown_error_text(self):
        source = (ROOT / "worker/operational-errors.js").read_text()
        self.assertIn('return "OPERATION_FAILED";', source)


if __name__ == "__main__":
    unittest.main()
