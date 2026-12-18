import pathlib
import re
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
EXPECTED = {
    "command", "overview", "chat", "mothership", "agents", "departments", "knowledge",
    "tasks", "documents", "media", "leads", "editorial", "socialhub",
    "integrations", "training", "customers", "security", "traffic",
}
ROOTS = {"command", "team", "work", "knowledge", "commercial", "studio", "system"}


class Phase20WorkspaceNavigationTests(unittest.TestCase):
    def test_sidebar_has_seven_workspaces_not_sixteen_separate_pages(self):
        html = (ROOT / "admin.html").read_text(encoding="utf-8")
        sidebar = html.split('<aside id="sidebar"', 1)[1].split('<div class="sidebar-bottom">', 1)[0]
        roots = re.findall(r'data-workspace-root="([^"]+)"', sidebar)
        self.assertEqual(set(roots), ROOTS)
        self.assertEqual(len(roots), len(ROOTS))
        self.assertNotIn('data-page="', sidebar)
        self.assertIn('aria-label="Navegação principal"', sidebar)
        self.assertIn('aria-label="Operações e gestão"', sidebar)

    def test_all_existing_pages_are_preserved_once_in_workspace_map(self):
        html = (ROOT / "admin.html").read_text(encoding="utf-8")
        config = html.split("const WORKSPACE_NAV = {", 1)[1].split("};", 1)[0]
        pages = re.findall(r'\["([a-z]+)","[^"]+"\]', config)
        self.assertEqual(set(pages), EXPECTED)
        self.assertEqual(len(pages), len(EXPECTED))
        for page in EXPECTED:
            self.assertEqual(html.count(f'id="page-{page}"'), 1)

    def test_contextual_tabs_switch_existing_sections_without_duplicate_panels(self):
        html = (ROOT / "admin.html").read_text(encoding="utf-8")
        self.assertIn('id="workspaceSubnav"', html)
        self.assertIn("function workspaceForPage(page)", html)
        self.assertIn("function renderWorkspaceSubnav(page)", html)
        self.assertIn("data-workspace-page", html)
        self.assertIn("function showPage(page)", html)
        self.assertIn('$("workspaceSubnav").addEventListener("click"', html)

    def test_founder_only_media_tab_is_not_exposed_to_other_roles(self):
        html = (ROOT / "admin.html").read_text(encoding="utf-8")
        self.assertIn('id!=="media"||currentSessionRole==="founder"', html)
        self.assertIn('page==="media"&&currentSessionRole!=="founder"', html)

    def test_media_file_picker_matches_supported_image_mime_types(self):
        html = (ROOT / "admin.html").read_text(encoding="utf-8")
        picker = re.search(r'<input id="mediaFile"[^>]+>', html)
        self.assertIsNotNone(picker)
        for mime in ("image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"):
            self.assertIn(mime, picker.group(0))
        for extension in (".jpg", ".jpeg", ".png", ".webp", ".gif", ".avif"):
            self.assertIn(extension, picker.group(0))

    def test_mobile_and_keyboard_navigation_are_styled(self):
        html = (ROOT / "admin.html").read_text(encoding="utf-8")
        self.assertIn(".workspace-tab:focus-visible", html)
        self.assertIn(".workspace-subnav", html)
        self.assertIn("@media(max-width:720px)", html)

    def test_manual_task_creation_remains_available_as_advanced_tool(self):
        html = (ROOT / "admin.html").read_text(encoding="utf-8")
        self.assertIn('class="advanced-work-tools"', html)
        self.assertIn("Criar tarefa manual", html)
        self.assertIn("IA Mãe — distribuir objectivo", html)


if __name__ == "__main__":
    unittest.main()
