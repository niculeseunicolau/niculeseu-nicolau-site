import pathlib
import re
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
EXPECTED = {
    "overview", "chat", "mothership", "agents", "departments", "knowledge",
    "tasks", "documents", "media", "leads", "editorial", "socialhub",
    "integrations", "training", "customers", "security",
}


class Phase19NavigationTests(unittest.TestCase):
    def test_all_existing_pages_are_kept_once_inside_named_workspaces(self):
        html = (ROOT / "admin.html").read_text(encoding="utf-8")
        sidebar = html.split('<aside id="sidebar"', 1)[1].split('<div class="sidebar-bottom">', 1)[0]
        pages = re.findall(r'data-page="([^"]+)"', sidebar)
        self.assertEqual(set(pages), EXPECTED)
        self.assertEqual(len(pages), len(EXPECTED))
        for group in ("Comando", "Equipa", "Trabalho", "Conhecimento", "Comercial", "Estúdio de conteúdo", "Sistema"):
            self.assertIn(f"<span>{group}</span>", sidebar)

    def test_page_content_and_navigation_handlers_remain_available(self):
        html = (ROOT / "admin.html").read_text(encoding="utf-8")
        for page in EXPECTED:
            self.assertIn(f'id="page-{page}"', html)
        self.assertIn('document.querySelectorAll("[data-page]")', html)
        self.assertIn("function showPage(page)", html)

    def test_media_file_picker_matches_supported_image_mime_types(self):
        html = (ROOT / "admin.html").read_text(encoding="utf-8")
        picker = re.search(r'<input id="mediaFile"[^>]+>', html)
        self.assertIsNotNone(picker)
        for mime in ("image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"):
            self.assertIn(mime, picker.group(0))
        for extension in (".jpg", ".jpeg", ".png", ".webp", ".gif", ".avif"):
            self.assertIn(extension, picker.group(0))
    def test_mobile_navigation_supports_collapsible_workspaces(self):
        html = (ROOT / "admin.html").read_text(encoding="utf-8")
        self.assertIn('class="nav-groups"', html)
        self.assertIn('class="nav-group"', html)
        self.assertIn("@media(max-width:720px)", html)
        self.assertIn(".nav-group>summary:focus-visible", html)
        self.assertIn('class="advanced-work-tools"', html)
        self.assertIn("Criar tarefa manual", html)


if __name__ == "__main__":
    unittest.main()
