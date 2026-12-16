import pathlib
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]


class Phase21CommandIntelligenceTests(unittest.TestCase):
    def test_overview_exposes_live_operational_state_and_next_actions(self):
        html = (ROOT / "admin.html").read_text(encoding="utf-8")
        for marker in ("commandReality", "commandRecommendations", "Estado operacional actual", "Próximas acções"):
            self.assertIn(marker, html)
        self.assertIn("function renderCommandGuidance(data)", html)
        self.assertIn("data.active_agents", html)
        self.assertIn("data.open_conversations", html)
        self.assertIn("tasks.blocked", html)
        self.assertIn("tasks.waiting", html)

    def test_recommendations_are_based_on_live_counts_and_open_existing_workspaces(self):
        html = (ROOT / "admin.html").read_text(encoding="utf-8")
        for page in ("tasks", "customers", "leads", "agents"):
            self.assertIn('add("' + page + '"', html)
        self.assertIn('data-command-page="'+esc(item.page)+'"', html)
        self.assertIn('showPage(button.dataset.commandPage)', html)

    def test_ai_plan_is_on_demand_and_uses_the_standard_free_only_route(self):
        html = (ROOT / "admin.html").read_text(encoding="utf-8")
        self.assertIn('id="commandAiPlan"', html)
        self.assertIn('$("commandAiPlan").addEventListener("click",requestCommandAiPlan)', html)
        self.assertIn('req("/api/admin/ai/chat"', html)
        self.assertIn('execution_channel:"standard"', html)
        self.assertIn('String(result.provider||"").toLowerCase()!=="zai"', html)

    def test_ai_plan_uses_text_output_and_never_triggers_external_publication(self):
        html = (ROOT / "admin.html").read_text(encoding="utf-8")
        self.assertIn("output.textContent=String(result.answer||", html)
        self.assertIn("Não publiques, não envies mensagens", html)
        handler = html.split("async function requestCommandAiPlan()", 1)[1].split("async function loadOverview()", 1)[0]
        self.assertNotIn("messaging.send", handler)
        self.assertNotIn("socialhub", handler)


if __name__ == "__main__":
    unittest.main()
