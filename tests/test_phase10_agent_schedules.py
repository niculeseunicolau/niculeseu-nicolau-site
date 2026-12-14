import pathlib
import re
import unittest


ROOT = pathlib.Path(__file__).resolve().parents[1]
SOURCE = (ROOT / "worker" / "index.js").read_text(encoding="utf-8")


class AgentScheduleTests(unittest.TestCase):
    def test_all_registered_agents_have_individual_work_windows(self):
        match = re.search(r"const AGENT_WORK_SCHEDULES = \{(.*?)\n\};", SOURCE, re.S)
        self.assertIsNotNone(match, "Agent work schedule map is missing")
        schedule = match.group(1)
        agents = [
            "SCOUT", "RESEARCH", "ANALYST", "MOTHER", "OPERATIONS", "ADMIN",
            "PRODUCER", "CREATOR", "MARKETING", "SALES", "COMMUNITY", "SUPPORT",
        ]
        for agent in agents:
            self.assertRegex(schedule, rf"\b{agent}:\[\[", f"Missing schedule for {agent}")

    def test_dispatch_has_no_unrequested_midday_blackout(self):
        self.assertNotIn('company_break', SOURCE)
        self.assertIn('if(hour<7||hour>=23)return {skipped:"outside_operating_window"', SOURCE)

    def test_dispatch_only_selects_agents_inside_their_schedule(self):
        self.assertIn(".find(task=>isAgentScheduled(task.code,minute))", SOURCE)
        self.assertIn("function isAgentScheduled(code,minute)", SOURCE)

    def test_dispatch_remains_sequential_and_bounded(self):
        self.assertRegex(SOURCE, r"ORDER BY CASE t\.priority[\s\S]*?LIMIT 50")
        self.assertIn('await executeTask(env,candidate.id,"scheduler")', SOURCE)
        self.assertNotIn("Promise.all((candidates.results", SOURCE)

    def test_unknown_agents_use_company_work_windows(self):
        self.assertIn("||[[420,720],[870,1380]]", SOURCE)


if __name__ == "__main__":
    unittest.main()
