import pathlib
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]

class Phase4BSessionIntegrationTests(unittest.TestCase):
    def test_worker_uses_mandatory_identity_mfa_and_role_predicate(self):
        source = (ROOT / 'worker/index.js').read_text()
        helper = (ROOT / 'worker/admin-session.js').read_text()
        self.assertIn('hasVerifiedAdminSessionIdentity(row)', source)
        self.assertIn('if(!hasVerifiedAdminSessionIdentity(row))return null;', source)
        self.assertIn('Number(row.user_mfa_enabled) === 1', helper)
        self.assertIn('Number(row.mfa_verified) === 1', helper)
        self.assertIn('row.session_role === row.user_role', helper)

    def test_session_creation_rejects_missing_identity_or_mfa(self):
        source = (ROOT / 'worker/index.js').read_text()
        self.assertIn('ADMIN_SESSION_REQUIRES_ACTIVE_IDENTITY_AND_MFA', source)
        self.assertIn('VALUES(?,?,1)', source)

    def test_workers_ai_stays_gated_and_uses_free_eligible_model(self):
        source = (ROOT / 'worker/index.js').read_text()
        self.assertIn('@cf/zai-org/glm-4.7-flash', source)
        self.assertIn('WORKERS_AI_FREE_QUOTA_CONFIRMED', source)
        self.assertIn('WORKERS_AI_BILLING_MODE', source)
        self.assertIn('WORKERS_AI_PAID_OVERAGE_DISABLED', source)
        self.assertIn('rejectIfBusy:true', source)

    def test_tavily_distinguishes_keyless_from_account_key_and_fails_closed(self):
        source = (ROOT / 'worker/index.js').read_text()
        tavily = (ROOT / 'worker/tavily.js').read_text()
        self.assertIn('keyless_execution_enabled:true', source)
        self.assertIn('account_key_execution_enabled:', source)
        self.assertIn('TAVILY_FREE_QUOTA_CONFIRMED', tavily)
        self.assertIn('TAVILY_PAID_OVERAGE_DISABLED', tavily)

if __name__ == '__main__':
    unittest.main()
