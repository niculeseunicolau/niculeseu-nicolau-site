import pathlib
import subprocess
import unittest


ROOT = pathlib.Path(__file__).resolve().parents[1]
MODULE = ROOT / "worker" / "motherboard.mjs"


class MotherboardTests(unittest.TestCase):
    def run_node(self, script):
        return subprocess.run(
            ["node", "--input-type=module", "-e", script],
            cwd=ROOT,
            capture_output=True,
            text=True,
            check=False,
        )

    def test_single_board_exposes_two_channels_and_twelve_agents(self):
        script = """
import { MOTHERBOARD_CHANNELS, AGENT_CAPABILITY_MATRIX } from './worker/motherboard.mjs';
if (Object.keys(MOTHERBOARD_CHANNELS).join(',') !== 'standard,advanced') process.exit(1);
if (Object.keys(AGENT_CAPABILITY_MATRIX).length !== 12) process.exit(2);
"""
        result = self.run_node(script)
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_all_twelve_agents_have_one_default_channel_and_tools(self):
        script = """
import { AGENT_CAPABILITY_MATRIX } from './worker/motherboard.mjs';
for (const [code, profile] of Object.entries(AGENT_CAPABILITY_MATRIX)) {
  if (!['standard','advanced'].includes(profile.channel)) process.exit(1);
  if (!Array.isArray(profile.tools) || !profile.tools.includes('knowledge.search')) process.exit(2);
}
"""
        result = self.run_node(script)
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_channel_routing_fails_closed_without_free_plan_and_model_confirmation(self):
        script = """
import { resolveMotherboardChannel } from './worker/motherboard.mjs';
const env = { AI: {}, WORKERS_AI_FREE_PLAN_CONFIRMED: 'false',
  WORKERS_AI_FREE_QUOTA_CONFIRMED: 'false',
  WORKERS_AI_STANDARD_MODEL_FREE_CONFIRMED: 'false' };
const route = resolveMotherboardChannel(env, 'standard');
if (route.eligible || route.status !== 'blocked' || route.blockers.length !== 3) process.exit(1);
"""
        result = self.run_node(script)
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_channel_is_eligible_only_when_all_free_only_guards_are_confirmed(self):
        script = """
import { resolveMotherboardChannel } from './worker/motherboard.mjs';
const env = { AI: {}, WORKERS_AI_FREE_PLAN_CONFIRMED: 'true',
  WORKERS_AI_FREE_QUOTA_CONFIRMED: 'true',
  WORKERS_AI_STANDARD_MODEL_FREE_CONFIRMED: 'true' };
const route = resolveMotherboardChannel(env, 'standard');
if (!route.eligible || route.model !== '@cf/zai-org/glm-4.7-flash') process.exit(1);
"""
        result = self.run_node(script)
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_agent_cannot_be_assigned_unknown_or_invalid_channel(self):
        script = """
import { resolveAgentChannel } from './worker/motherboard.mjs';
let unknown = false, invalid = false;
try { resolveAgentChannel('UNKNOWN'); } catch { unknown = true; }
try { resolveAgentChannel('MOTHER', 'external'); } catch { invalid = true; }
if (!unknown || !invalid) process.exit(1);
if (resolveAgentChannel('SCOUT') !== 'standard') process.exit(2);
if (resolveAgentChannel('MOTHER') !== 'advanced') process.exit(3);
"""
        result = self.run_node(script)
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_media_tools_remain_blocked_until_model_quota_is_confirmed(self):
        script = """
import { isMotherboardToolReady } from './worker/motherboard.mjs';
const env = { AI: {}, WORKERS_AI_FREE_PLAN_CONFIRMED: 'false',
  WORKERS_AI_FREE_QUOTA_CONFIRMED: 'false',
  WORKERS_AI_FLUX_FREE_CONFIRMED: 'false',
  WORKERS_AI_WHISPER_FREE_CONFIRMED: 'false' };
if (isMotherboardToolReady(env, 'image.generate')) process.exit(1);
if (isMotherboardToolReady(env, 'audio.transcribe')) process.exit(2);
if (!isMotherboardToolReady(env, 'document.create')) process.exit(3);
if (!isMotherboardToolReady(env, 'media.prepare_video')) process.exit(4);
"""
        result = self.run_node(script)
        self.assertEqual(result.returncode, 0, result.stderr)


if __name__ == "__main__":
    unittest.main()
