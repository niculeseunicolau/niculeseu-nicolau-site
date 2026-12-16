from pathlib import Path
import unittest


ROOT = Path(__file__).resolve().parents[1]
WORKER = (ROOT / "worker" / "index.js").read_text(encoding="utf-8")
MEDIA_INSPECT = (ROOT / "worker" / "media-inspect.js").read_text(encoding="utf-8")
ADMIN = (ROOT / "admin.html").read_text(encoding="utf-8")


class ProviderIntegrationChannelTests(unittest.TestCase):
    def test_integration_probe_defaults_to_advanced_channel(self):
        self.assertIn('body.channel===undefined?"advanced":normalizeExecutionChannel(body.channel)', WORKER)

    def test_integration_probe_resolves_and_executes_the_selected_channel_model(self):
        self.assertIn('getProviderModel(env,provider,channel==="advanced"?"complex":"fast",channel)', WORKER)
        self.assertIn('{allowFallback:false,channel}', WORKER)
        self.assertIn('payload:{provider:result.provider,channel,model:result.model}', WORKER)

    def test_free_provider_post_requests_do_not_retry_rate_limits(self):
        # 429 responses on free APIs can consume daily request/credit limits.
        # Let runModel fall back to another eligible provider instead of retrying the same POST.
        for provider_config in (
            '{provider:"Gemini",timeoutMs:90000,maxAttempts:1}',
            '{provider:"Groq",timeoutMs:options.timeoutMs||60000,maxAttempts:1}',
            '{provider:"Z.AI",timeoutMs:options.timeoutMs||90000,maxAttempts:1}',
            '{provider:"Z.AI Vision",timeoutMs:120000,maxAttempts:1}',
            '{provider:"OpenRouter",timeoutMs:options.timeoutMs||90000,maxAttempts:1}',
            '{provider:"Tavily",timeoutMs:30000,maxAttempts:1}',
        ):
            target = MEDIA_INSPECT if 'Z.AI Vision' in provider_config else WORKER
            self.assertIn(provider_config, target)

    def test_admin_reports_the_channel_that_was_actually_tested(self):
        self.assertIn('d.channel?" / "+d.channel:""', ADMIN)


if __name__ == "__main__":
    unittest.main()
