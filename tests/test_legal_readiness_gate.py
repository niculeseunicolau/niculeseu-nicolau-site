from pathlib import Path
import tomllib
import unittest

ROOT = Path(__file__).resolve().parents[1]


class LegalReadinessGateTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.worker = (ROOT / "worker/index.js").read_text(encoding="utf-8")
        cls.app = (ROOT / "app.js").read_text(encoding="utf-8")
        cls.index = (ROOT / "index.html").read_text(encoding="utf-8")
        cls.config = tomllib.loads((ROOT / "wrangler.toml").read_text(encoding="utf-8"))

    def test_public_lead_capture_is_disabled_in_production_and_preview(self):
        self.assertEqual(self.config["vars"]["PUBLIC_LEAD_CAPTURE_ENABLED"], "false")
        self.assertEqual(self.config["previews"]["vars"]["PUBLIC_LEAD_CAPTURE_ENABLED"], "false")

    def test_api_rejects_before_parsing_or_storing_contact_data(self):
        route = self.worker.split('if(url.pathname==="/api/contact"&&request.method==="POST"){', 1)[1]
        guard = 'env.PUBLIC_LEAD_CAPTURE_ENABLED||"false"'
        self.assertIn(guard, route)
        self.assertLess(route.index(guard), route.index("request.json()"))
        self.assertLess(route.index(guard), route.index("createOrReuseLead"))

    def test_browser_form_is_disabled_and_never_posts_when_gate_is_closed(self):
        self.assertIn('const PUBLIC_LEAD_CAPTURE_ENABLED = false;', self.app)
        self.assertIn('if (!PUBLIC_LEAD_CAPTURE_ENABLED) {', self.app)
        self.assertIn('type="submit" disabled', self.index)
        self.assertIn('data-i18n="contactPaused"', self.index)

    def test_contact_route_fails_closed_when_configuration_is_missing(self):
        route = self.worker.split('if(url.pathname==="/api/contact"&&request.method==="POST"){', 1)[1]
        self.assertIn('env.PUBLIC_LEAD_CAPTURE_ENABLED||"false"', route)
        self.assertIn('},503,{"Retry-After":"86400"})', route)

    def test_institutional_email_remains_available_for_direct_enquiries(self):
        self.assertIn('mailto:pechotyentertainment@gmail.com', self.index)


if __name__ == "__main__":
    unittest.main()
