import pathlib
import subprocess
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
MOTHERSHIP = ROOT / "worker" / "mothership.js"
WORKER = ROOT / "worker" / "index.js"


class Phase11DAgentToolMatrixTests(unittest.TestCase):
    def test_matrix_covers_twelve_company_agents_plus_the_personal_advisor(self):
        script = r"""
import { AGENT_CAPABILITY_MATRIX, AGENT_TOOL_CAPABILITY_MATRIX } from "./worker/mothership.js";
const assert = (condition, message) => { if (!condition) throw new Error(message); };
const agents = Object.keys(AGENT_CAPABILITY_MATRIX).sort();
assert(agents.length === 13, "must preserve twelve company agents plus one personal advisor");
assert(JSON.stringify(agents) === JSON.stringify(Object.keys(AGENT_TOOL_CAPABILITY_MATRIX).sort()), "tool matrix must match the existing roster");
for (const code of agents) assert(AGENT_TOOL_CAPABILITY_MATRIX[code].includes("knowledge.search"), code + " must retain knowledge search eligibility");
assert(AGENT_TOOL_CAPABILITY_MATRIX.SCOUT.includes("web.search"), "SCOUT must retain web research eligibility");
assert(AGENT_TOOL_CAPABILITY_MATRIX.RESEARCH.includes("web.search"), "RESEARCH must retain web research eligibility");
assert(AGENT_TOOL_CAPABILITY_MATRIX.SALES.includes("crm.lead.create"), "SALES must retain lead creation eligibility");
assert(AGENT_TOOL_CAPABILITY_MATRIX.SUPPORT.includes("customer.conversation.read"), "SUPPORT must retain consented conversation read eligibility");
assert(AGENT_TOOL_CAPABILITY_MATRIX.CREATOR.includes("document.create"), "CREATOR must retain document creation eligibility");
assert(AGENT_TOOL_CAPABILITY_MATRIX.PRODUCER.includes("media.prepare_video"), "PRODUCER must retain video preparation eligibility");
assert(AGENT_TOOL_CAPABILITY_MATRIX.FOUNDER_ADVISOR.includes("web.search"), "Founder Advisor must research current opportunities");
assert(AGENT_TOOL_CAPABILITY_MATRIX.FOUNDER_ADVISOR.includes("document.create"), "Founder Advisor must prepare internal opportunity dossiers");
assert(AGENT_TOOL_CAPABILITY_MATRIX.FOUNDER_ADVISOR.includes("media.prepare_video"), "Founder Advisor must prepare production handoff briefs");
assert(!AGENT_TOOL_CAPABILITY_MATRIX.FOUNDER_ADVISOR.includes("crm.lead.read"), "Founder Advisor must not read customer contact records");
for (const code of agents) {
  assert(!AGENT_TOOL_CAPABILITY_MATRIX[code].includes("image.generate"), "unimplemented image generation must not be advertised");
  assert(["SCOUT", "RESEARCH", "ANALYST", "PRODUCER"].includes(code) === AGENT_TOOL_CAPABILITY_MATRIX[code].includes("audio.transcribe"), "only the approved research and production agents may transcribe audio");
  assert((code == "PRODUCER") === AGENT_TOOL_CAPABILITY_MATRIX[code].includes("audio.synthesize"), "only PRODUCER may synthesize audio");
}
"""
        result = subprocess.run(
            ["node", "--input-type=module", "-"],
            input=script,
            cwd=ROOT,
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_admin_mothership_endpoint_exposes_the_role_level_matrix(self):
        source = WORKER.read_text(encoding="utf-8")
        self.assertIn("AGENT_TOOL_CAPABILITY_MATRIX", source)
        self.assertIn("agent_tool_capabilities:AGENT_TOOL_CAPABILITY_MATRIX", source)

    def test_matrix_is_explicitly_not_a_runtime_grant_or_provider_readiness_claim(self):
        source = MOTHERSHIP.read_text(encoding="utf-8")
        self.assertIn("Runtime configuration, DB grants and provider readiness", source)
        self.assertIn("filterChannelTools", source)
        self.assertIn("executeAgentTool", source)


    def test_mothership_screen_displays_role_level_tool_eligibility_with_clear_limits(self):
        admin = (ROOT / "admin.html").read_text(encoding="utf-8")
        self.assertIn('id="mothershipToolMatrix"', admin)
        self.assertIn("d.agent_tool_capabilities", admin)
        self.assertIn("Não representa concessão D1, fornecedor ligado ou execução bem-sucedida.", admin)


if __name__ == "__main__":
    unittest.main()
