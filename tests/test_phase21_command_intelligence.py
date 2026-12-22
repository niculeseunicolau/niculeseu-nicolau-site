import pathlib
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]


class Phase21CommandIntelligenceTests(unittest.TestCase):
    def test_overview_exposes_live_operational_state_and_next_actions(self):
        html = (ROOT / "admin.html").read_text(encoding="utf-8")
        for marker in ("commandReality", "commandCenterActions", "O que precisa de atenção", "commandAiPlan"):
            self.assertIn(marker, html)
        self.assertIn("async function loadCommandCenter()", html)
        self.assertIn("data.agents?.business_active", html)
        self.assertIn("data.agents?.personal_active", html)
        self.assertIn("overview.open_conversations", html)
        self.assertIn("data.tasks?.blocked", html)
        self.assertIn("data.tasks?.waiting", html)

    def test_recommendations_are_based_on_live_counts_and_open_existing_workspaces(self):
        html = (ROOT / "admin.html").read_text(encoding="utf-8")
        for page in ("overview", "tasks", "integrations", "media", "training", "agents"):
            self.assertIn('"' + page + '"', html)
        self.assertIn("data-command-page=", html)
        self.assertIn('showPage(button.dataset.commandPage)', html)

    def test_ai_plan_is_on_demand_and_uses_the_standard_free_only_route(self):
        html = (ROOT / "admin.html").read_text(encoding="utf-8")
        self.assertIn('id="commandAiPlan" data-founder-only', html)
        self.assertIn('currentSessionRole!=="founder"', html)
        self.assertIn('$("commandAiPlan").addEventListener("click",requestCommandAiPlan)', html)
        self.assertIn('req("/api/admin/ai/chat"', html)
        self.assertIn('execution_channel:"standard"', html)
        self.assertIn('provider:"zai",allow_fallback:false', html)
        self.assertIn('String(result.provider||"").toLowerCase()!=="zai"', html)
        worker = (ROOT / "worker/index.js").read_text(encoding="utf-8")
        self.assertIn('requestedProvider!=="gemini"&&session.role!=="founder"', worker)
        self.assertIn('allowFallback:requestedProvider==="gemini"', worker)

    def test_ai_plan_uses_text_output_and_never_triggers_external_publication(self):
        html = (ROOT / "admin.html").read_text(encoding="utf-8")
        self.assertIn("output.textContent=String(result.answer||", html)
        handler = html.split("async function requestCommandAiPlan()", 1)[1].split("async function loadOverview()", 1)[0]
        self.assertIn("não publiques, não envies mensagens", handler)
        self.assertNotIn("messaging.send", handler)
        self.assertNotIn("socialhub", handler)

    def test_founder_chat_exposes_grillme_and_plan_modes(self):
        html = (ROOT / "admin.html").read_text(encoding="utf-8")
        self.assertIn('data-chat-command="/grillme"', html)
        self.assertIn('data-chat-command="/plan"', html)
        self.assertIn("Questionar premissas", html)
        self.assertIn("Construir plano", html)

        worker = (ROOT / "worker/index.js").read_text(encoding="utf-8")
        self.assertIn('parseFounderPlanningCommand(message)', worker)
        self.assertIn('buildFounderPlanningInstruction(planningCommand.mode)', worker)
        self.assertIn('planning_mode:planningCommand.mode', worker)
        self.assertIn('MODO DE TRABALHO SOLICITADO:', worker)

    def test_governance_defines_clarify_plan_approve_execute_sequence(self):
        governance = (ROOT / "docs/AGENT_GOVERNANCE.md").read_text(encoding="utf-8")
        for marker in ("Protocolo de planeamento crítico", "/grillme", "/plan", "aprovação explícita do Fundador", "Um plano nunca é prova de execução"):
            self.assertIn(marker, governance)

if __name__ == "__main__":
    unittest.main()
