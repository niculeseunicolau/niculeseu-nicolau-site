import pathlib
import unittest


ROOT = pathlib.Path(__file__).resolve().parents[1]
APP = ROOT / "app.js"
PAGES_PROXY = ROOT / "functions" / "api" / "[[path]].js"
WORKER = ROOT / "worker" / "index.js"


class OriginRoutingTests(unittest.TestCase):
    def test_public_contact_form_uses_same_origin_pages_proxy(self):
        source = APP.read_text(encoding="utf-8")
        self.assertIn('const API_ENDPOINT = "/api/contact";', source)
        self.assertNotIn("niculeseu-company-api.niculeseunicolau.workers.dev/api/contact", source)

    def test_pages_proxy_always_sends_the_canonical_site_origin(self):
        source = PAGES_PROXY.read_text(encoding="utf-8")
        self.assertIn(
            'headers.set("Origin", "https://niculeseu-nicolau-site.pages.dev");',
            source,
        )
        self.assertNotIn('if (!headers.has("Origin"))', source)

    def test_worker_origin_gate_remains_restricted_to_the_official_site(self):
        source = WORKER.read_text(encoding="utf-8")
        self.assertIn(
            'const SITE_ORIGIN = "https://niculeseu-nicolau-site.pages.dev";',
            source,
        )
        self.assertIn("if(origin!==SITE_ORIGIN)", source)


if __name__ == "__main__":
    unittest.main()
