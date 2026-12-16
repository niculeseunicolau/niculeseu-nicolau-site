from pathlib import Path
import unittest


ROOT = Path(__file__).resolve().parents[1]
WORKER = (ROOT / "worker" / "index.js").read_text(encoding="utf-8")
ADMIN = (ROOT / "admin.html").read_text(encoding="utf-8")


class ProviderIntegrationChannelTests(unittest.TestCase):
    def test_integration_probe_defaults_to_advanced_channel(self):
        self.assertIn('body.channel===undefined?"advanced":normalizeExecutionChannel(body.channel)', WORKER)

    def test_integration_probe_resolves_and_executes_the_selected_channel_model(self):
        self.assertIn('getProviderModel(env,provider,channel==="advanced"?"complex":"fast",channel)', WORKER)
        self.assertIn('{allowFallback:false,channel}', WORKER)
        self.assertIn('payload:{provider:result.provider,channel,model:result.model}', WORKER)

    def test_admin_reports_the_channel_that_was_actually_tested(self):
        self.assertIn('d.channel?" / "+d.channel:""', ADMIN)


if __name__ == "__main__":
    unittest.main()
