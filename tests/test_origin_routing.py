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

    def test_pages_proxy_validates_live_origin_and_isolates_preview_environment(self):
        source = PAGES_PROXY.read_text(encoding="utf-8")
        self.assertIn('const origin = request.headers.get("Origin");', source)
        self.assertIn('const pageOrigin = target.origin;', source)
        self.assertIn('origin && origin !== pageOrigin && !isWhatsAppWebhook', source)
        self.assertIn('fetchSite && !["same-origin", "none"].includes(fetchSite) && !isWhatsAppWebhook', source)
        self.assertIn('!origin && !isSafeRead && !isWhatsAppWebhook', source)
        self.assertIn('headers.set("Origin", CANONICAL_PAGES_ORIGIN)', source)
        self.assertIn('env.PECHOTY_COMPANY_API', source)
        self.assertIn('env.CF_PAGES_BRANCH', source)
        self.assertIn('PREVIEW_API_BINDING_REQUIRED', source)
        self.assertIn('PECHOTY_COMPANY_API_ENV', source)

    def test_worker_allows_originless_reads_but_requires_origin_for_mutations(self):
        source = WORKER.read_text(encoding="utf-8")
        self.assertIn(
            'request.headers.get("Origin")??(["GET","HEAD"].includes(request.method)?SITE_ORIGIN:null)',
            source,
        )
        self.assertIn('if(origin!==SITE_ORIGIN)return json({error:"Origin not allowed."},403)', source)

    def test_worker_origin_gate_remains_restricted_to_the_official_site(self):
        source = WORKER.read_text(encoding="utf-8")
        self.assertIn(
            'const SITE_ORIGIN = "https://niculeseu-nicolau-site.pages.dev";',
            source,
        )
        self.assertIn("if(origin!==SITE_ORIGIN)", source)


if __name__ == "__main__":
    unittest.main()
