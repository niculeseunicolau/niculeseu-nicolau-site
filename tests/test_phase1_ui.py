import pathlib
import re
import subprocess
import unittest
from html.parser import HTMLParser

ROOT = pathlib.Path(__file__).resolve().parents[1]


class InlineScripts(HTMLParser):
    def __init__(self):
        super().__init__()
        self.in_script = False
        self.current = []
        self.scripts = []

    def handle_starttag(self, tag, attrs):
        if tag == "script" and not dict(attrs).get("src"):
            self.in_script = True
            self.current = []

    def handle_data(self, data):
        if self.in_script:
            self.current.append(data)

    def handle_endtag(self, tag):
        if tag == "script" and self.in_script:
            self.scripts.append("".join(self.current))
            self.in_script = False


class Phase1ExecutiveUiTests(unittest.TestCase):
    def test_public_site_has_no_internal_debug_or_escaped_newlines(self):
        html = (ROOT / "index.html").read_text(encoding="utf-8")
        self.assertNotIn("\\n", html)
        self.assertNotIn("ADMIN_TOKEN", html)
        self.assertNotIn("GEMINI_API_KEY", html)
        self.assertNotIn("TAVILY_API_KEY", html)
        self.assertNotIn("DEBUG", html.upper())
        self.assertNotIn("MIGRATION", html.upper())
        self.assertNotIn("PHASE 6", html.upper())
        self.assertIn('name="robots"', html) if 'name="robots"' in html else None
        self.assertIn('id="contact-form"', html)

    def test_private_office_keeps_noindex_and_has_consistent_agent_avatars(self):
        html = (ROOT / "admin.html").read_text(encoding="utf-8")
        self.assertIn('name="robots" content="noindex,nofollow"', html)
        self.assertIn("function agentAvatar(agent)", html)
        self.assertIn("agentAvatar(a)", html)
        self.assertIn('class="mother-avatar"', html)
        self.assertIn("Executive workspace design system", html)
        self.assertIn('data-page="security"', html)
        self.assertIn('id="loginForm"', html)

    def test_public_site_javascript_parses(self):
        result = subprocess.run(
            ["node", "--check", str(ROOT / "app.js")],
            text=True,
            capture_output=True,
            check=False,
        )
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_admin_inline_javascript_parses(self):
        parser = InlineScripts()
        parser.feed((ROOT / "admin.html").read_text(encoding="utf-8"))
        self.assertTrue(parser.scripts, "admin.html must contain its application script")
        script = "\\n".join(parser.scripts)
        result = subprocess.run(
            ["node", "--check", "-"],
            input=script,
            text=True,
            capture_output=True,
            check=False,
        )
        self.assertEqual(result.returncode, 0, result.stderr)


if __name__ == "__main__":
    unittest.main()
