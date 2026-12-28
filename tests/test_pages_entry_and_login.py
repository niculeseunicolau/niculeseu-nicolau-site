from pathlib import Path
import re
import unittest

ROOT = Path(__file__).resolve().parents[1]

class PagesEntryAndLoginTests(unittest.TestCase):
    def test_public_root_remains_the_first_entry_page(self):
        index = (ROOT / "index.html").read_text(encoding="utf-8")
        self.assertIn("Cloudflare Pages static entry point", index)
        self.assertIn('href="/login"', index)
        self.assertIn("Entrar no AI Office", index)
        self.assertNotIn('http-equiv="refresh"', index)

    def test_login_alias_routes_to_existing_private_workspace(self):
        redirects = (ROOT / "_redirects").read_text(encoding="utf-8").splitlines()
        self.assertIn("/login /admin 302", redirects)
        self.assertIn("/login/ /admin 302", redirects)
        self.assertTrue((ROOT / "admin.html").exists())

    def test_login_form_requires_email_password_and_mfa_or_recovery_code(self):
        admin = (ROOT / "admin.html").read_text(encoding="utf-8")
        section = admin.split('<section id="loginView"', 1)[1].split('<div id="appView"', 1)[0]
        self.assertIn('id="loginEmail"', section)
        self.assertIn('id="password"', section)
        self.assertIn('id="loginCode"', section)
        self.assertRegex(section, r'id="loginEmail"[^>]*required')
        self.assertRegex(section, r'id="password"[^>]*required')
        self.assertRegex(section, r'id="loginCode"[^>]*required')
        self.assertIn('inputmode="text"', section)
        self.assertIn('autocomplete="one-time-code"', section)
        self.assertIn('id="loginError" class="error" role="alert"', section)

    def test_authenticated_entry_opens_command_center_and_clears_secrets(self):
        admin = (ROOT / "admin.html").read_text(encoding="utf-8")
        login = admin.split("async function login(){", 1)[1].split("async function logout()", 1)[0]
        restore = admin.split("async function restoreSession(){", 1)[1].split("$(\"loginForm\")", 1)[0]
        self.assertIn('showPage("command")', login)
        self.assertIn('showPage("command")', restore)
        self.assertIn('$("password").value=""', login)
        self.assertIn('$("loginCode").value=""', login)
        self.assertIn('button.disabled=true', login)
        self.assertIn('button.disabled=false', login)

    def test_login_screen_has_responsive_and_reduced_motion_rules(self):
        admin = (ROOT / "admin.html").read_text(encoding="utf-8")
        self.assertIn(".login-layout", admin)
        self.assertIn(".login-story", admin)
        self.assertIn("@media(max-width:860px)", admin)
        self.assertIn("@media(max-width:520px)", admin)
        self.assertIn("prefers-reduced-motion:reduce", admin)
        self.assertIn('href="/"', admin)

if __name__ == "__main__":
    unittest.main()
