import pathlib
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
ADMIN = ROOT / "admin.html"


class Phase11MothershipInterfaceTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.html = ADMIN.read_text(encoding="utf-8")
        cls.script = cls.html.split("<script>", 1)[1].split("</script>", 1)[0]

    def test_founder_office_exposes_shared_mothership_page(self):
        self.assertIn('["mothership","Nave-Mãe · Canais IA"]', self.html)
        self.assertIn('data-workspace-page', self.html)
        self.assertIn('id="page-mothership"', self.html)
        self.assertIn('req("/api/admin/mothership")', self.script)
        self.assertIn("uma base D1", self.html)
        self.assertIn("Uma IA Mãe · uma base D1", self.html)

    def test_chat_and_manual_tasks_can_select_execution_channel(self):
        self.assertIn('id="chatExecutionChannel"', self.html)
        self.assertIn('id="taskExecutionChannel"', self.html)
        self.assertIn('execution_channel:$("chatExecutionChannel").value', self.script)
        self.assertIn('execution_channel:$("taskExecutionChannel").value', self.script)
        for channel in ("standard", "advanced", "auto"):
            self.assertIn('value="'+channel+'"', self.html)

    def test_task_queue_displays_persisted_execution_channel(self):
        self.assertIn("<th>Canal</th>", self.html)
        self.assertIn("t.execution_channel", self.script)
        self.assertIn("ADVANCED", self.script)
        self.assertIn("STANDARD", self.script)

    def test_status_view_does_not_claim_execution_or_enable_paid_fallback(self):
        self.assertIn("Elegibilidade confirmada pela política", self.script)
        self.assertIn("m.paid_fallback!==false", self.script)
        self.assertIn('id="mothershipPaidFallback"', self.html)
        self.assertIn('id="mothershipAgentMatrix"', self.html)
        self.assertIn("Object.entries(d.agent_capabilities||{})", self.script)
        self.assertIn("Nenhum fornecedor foi testado ou activado", self.script)


if __name__ == "__main__":
    unittest.main()
