from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]


class NotionReadOnlyPhase47Tests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.worker = (ROOT / "worker/index.js").read_text(encoding="utf-8")
        cls.adapter = (ROOT / "worker/notion.js").read_text(encoding="utf-8")
        cls.admin = (ROOT / "admin.html").read_text(encoding="utf-8")

    def test_page_content_route_is_authenticated_read_permission(self):
        self.assertIn('readNotionPage(env,notionPageMatch[1])', self.worker)
        self.assertIn('if(session.role!=="founder")return json({error:"NOTION_ACCESS_FOUNDER_ONLY"},403);', self.worker)
        self.assertIn('id="notionWorkspace" data-founder-only', self.admin)
        self.assertIn('return "integrations.read";', self.worker)
        self.assertIn('notionPageMatch=url.pathname.match', self.worker)
        self.assertIn('url.protocol === "https:"', self.adapter)
        self.assertIn('notion\\/pages\\/', self.worker)

    def test_notion_adapter_has_bounded_read_only_contract(self):
        self.assertIn('maxBlocks = Math.min(200', self.adapter)
        self.assertIn('maxDepth = Math.min(2', self.adapter)
        self.assertIn('maxRequests = Math.min(12', self.adapter)
        self.assertIn('maxCharacters = Math.min(100000', self.adapter)
        self.assertIn('writes_enabled: false', self.adapter)
        self.assertIn('identity_authentication_only', self.adapter)
        self.assertIn('page_read_tested:false', self.worker)
        self.assertIn('method: body === undefined ? "GET" : "POST"', self.adapter)
        self.assertNotIn('method: "PATCH"', self.adapter)
        self.assertNotIn('method: "DELETE"', self.adapter)

    def test_notion_preview_escapes_remote_content_and_keeps_original_link(self):
        self.assertIn('data-notion-page=', self.admin)
        self.assertIn('esc(block.text', self.admin)
        self.assertIn('Abrir no Notion', self.admin)
        self.assertIn('/api/admin/integrations/notion/pages/', self.admin)


if __name__ == "__main__":
    unittest.main()
