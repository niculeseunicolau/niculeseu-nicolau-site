from pathlib import Path
import unittest


ROOT = Path(__file__).resolve().parents[1]
WORKER = (ROOT / "worker" / "index.js").read_text(encoding="utf-8")
MEDIA_INSPECT = (ROOT / "worker" / "media-inspect.js").read_text(encoding="utf-8")
ADMIN = (ROOT / "admin.html").read_text(encoding="utf-8")


class ProviderIntegrationChannelTests(unittest.TestCase):
    def test_integration_probe_defaults_openrouter_to_standard_and_other_models_to_advanced(self):
        self.assertIn('body.channel===undefined?(provider==="openrouter"?"standard":"advanced"):normalizeExecutionChannel(body.channel)', WORKER)

    def test_integration_probe_resolves_and_executes_the_selected_channel_model(self):
        self.assertIn('getProviderModel(env,provider,channel==="advanced"?"complex":"fast",channel)', WORKER)
        self.assertIn('{allowFallback:false,channel,dataScope}', WORKER)
        self.assertIn('payload:{provider:result.provider,channel,model:result.model,data_scope:provider==="openrouter"?dataScope:null,usage_telemetry:result.usage_telemetry}', WORKER)

    def test_explicit_model_selection_is_validated_before_the_provider_call(self):
        self.assertIn('const model=body.model===undefined?defaultModel:String(body.model||"").trim()', WORKER)
        self.assertIn('if(!modelAllowedForChannel(channel,provider,model))', WORKER)
        self.assertIn('if(!modelFreeQuotaIsConfirmed(env,provider,channel,model))', WORKER)
        self.assertIn('if(!modelDataPolicyIsAllowed(env,provider,channel,model,dataScope))', WORKER)
        self.assertIn('{allowFallback:false,channel,dataScope}', WORKER)

    def test_gemini_model_selector_and_openrouter_are_exposed_in_admin(self):
        self.assertIn("data-provider-model-select=\"'+x[1]+'", ADMIN)
        self.assertIn("data-provider-model-select=\"'+x[1]+'", ADMIN)
        self.assertIn('["OpenRouter · Free","openrouter",i.openrouter', ADMIN)
        self.assertIn('model_test_options:geminiModelTestOptions', WORKER)
        self.assertIn('free_model_daily_requests:openrouterQuota.status==="available"?', WORKER)
        self.assertIn('model_test_options:[', WORKER)
        self.assertIn('NVIDIA Free: pedidos registados', WORKER)

    def test_free_provider_post_requests_do_not_retry_rate_limits(self):
        # 429 responses on free APIs can consume daily request/credit limits.
        # Let runModel fall back to another eligible provider instead of retrying the same POST.
        for provider_config in (
            '{provider:"Gemini",timeoutMs:90000,maxAttempts:1}',
            '{provider:"Z.AI",timeoutMs:options.timeoutMs||90000,maxAttempts:1}',
            '{provider:"Z.AI Vision",timeoutMs:120000,maxAttempts:1}',
            '{provider:"OpenRouter",timeoutMs:options.timeoutMs||90000,maxAttempts:1}',
        ):
            target = MEDIA_INSPECT if 'Z.AI Vision' in provider_config else WORKER
            self.assertIn(provider_config, target)
        self.assertIn('requestTavily(env,"/search"', WORKER)
        self.assertIn('requestTavily(env,"/extract"', WORKER)
        self.assertNotIn('fetchWithRetry("https://api.tavily.com', WORKER)

    def test_admin_reports_the_channel_that_was_actually_tested(self):
        self.assertIn('d.channel?" / "+d.channel:""', ADMIN)


if __name__ == "__main__":
    unittest.main()
