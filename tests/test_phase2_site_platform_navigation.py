import pathlib
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]


class Phase2SitePlatformNavigationTests(unittest.TestCase):
    def test_public_site_exposes_private_area_on_same_origin_path(self):
        html = (ROOT / "index.html").read_text(encoding="utf-8")
        self.assertIn('href="/login"', html)
        self.assertIn('aria-label="Entrar no espaço privado da Pechoty"', html)
        redirects = (ROOT / "_redirects").read_text(encoding="utf-8")
        self.assertIn('/login /admin 302', redirects)

    def test_private_office_returns_to_public_site_without_losing_logout(self):
        html = (ROOT / "admin.html").read_text(encoding="utf-8")
        self.assertIn('href="/"', html)
        self.assertIn('aria-label="Voltar ao site público da Pechoty"', html)
        self.assertIn('id="logout"', html)

    def test_pages_api_proxy_remains_same_origin_and_worker_backed(self):
        proxy = (ROOT / "functions" / "api" / "[[path]].js").read_text(encoding="utf-8")
        self.assertIn('niculeseu-company-api.niculeseunicolau.workers.dev', proxy)
        self.assertIn('target.hostname', proxy)
        self.assertIn('redirect: "manual"', proxy)

    def test_admin_session_cookie_remains_site_wide_and_secure(self):
        worker = (ROOT / "worker" / "index.js").read_text(encoding="utf-8")
        self.assertIn('Path=/; HttpOnly; Secure; SameSite=Lax', worker)


if __name__ == "__main__":
    unittest.main()
