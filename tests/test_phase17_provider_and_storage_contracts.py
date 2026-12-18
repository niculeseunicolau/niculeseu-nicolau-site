import pathlib
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]


class Phase17ProviderAndStorageContracts(unittest.TestCase):
    def test_confirmed_free_models_are_exact_and_paid_paths_remain_blocked(self):
        wrangler = (ROOT / "wrangler.toml").read_text(encoding="utf-8")
        for flag in (
            'ZAI_FREE_QUOTA_CONFIRMED = "true"',
            'ZAI_BILLING_MODE = "free"',
            'ZAI_MODEL_GLM_47_FLASH_FREE_CONFIRMED = "true"',
            'ZAI_MODEL_GLM_45_FLASH_FREE_CONFIRMED = "true"',
            'ZAI_MODEL_GLM_46V_FLASH_FREE_CONFIRMED = "true"',
        ):
            self.assertIn(flag, wrangler)
        self.assertIn('GROQ_FREE_QUOTA_CONFIRMED = "false"', wrangler)
        self.assertIn('GROQ_BILLING_MODE = "unknown"', wrangler)
        self.assertIn('GROQ_PAID_OVERAGE_DISABLED = "false"', wrangler)
        self.assertIn('GROQ_MODEL_GPT_OSS_20B_FREE_CONFIRMED = "false"', wrangler)
        self.assertIn('GROQ_MODEL_GPT_OSS_120B_FREE_CONFIRMED = "false"', wrangler)
        self.assertNotIn('GROQ_API_KEY =', wrangler)
        self.assertIn('TAVILY_FREE_QUOTA_CONFIRMED = "true"', wrangler)
        self.assertIn('TAVILY_PAID_OVERAGE_DISABLED = "true"', wrangler)
        self.assertIn('OPENROUTER_BILLING_MODE = "free"', wrangler)
        self.assertIn('OPENROUTER_PAID_OVERAGE_DISABLED = "true"', wrangler)
        self.assertIn('OPENROUTER_MODEL_GLM_53_FREE_CONFIRMED = "true"', wrangler)
        self.assertIn('OPENROUTER_MODEL_NEMOTRON_3_ULTRA_FREE_CONFIRMED = "true"', wrangler)
        self.assertIn('OPENROUTER_MODEL_FREE_ROUTER_CONFIRMED = "false"', wrangler)
        self.assertIn('OPENROUTER_BILLING_MODE = "free"', wrangler)
        self.assertIn('OPENROUTER_PAID_OVERAGE_DISABLED = "true"', wrangler)

    def test_audio_transcription_is_not_silently_sent_to_paid_provider(self):
        library = (ROOT / "worker/media-library.js").read_text(encoding="utf-8")
        inspector = (ROOT / "worker/media-inspect.js").read_text(encoding="utf-8")
        self.assertIn('asset.kind!=="audio"', library)
        self.assertIn('AUDIO_TRANSCRIPTION_PROVIDER_NOT_ENABLED', library)
        self.assertIn('MEDIA_AUDIO_ANALYSIS_PROVIDER_NOT_ENABLED', inspector)
        self.assertNotIn('whisper-large-v3-turbo', library + inspector)

    def test_media_storage_is_private_and_not_enabled_without_binding(self):
        library = (ROOT / "worker/media-library.js").read_text(encoding="utf-8")
        docs = (ROOT / "docs/operating-model/phase-17-media-production.md").read_text(encoding="utf-8")
        self.assertIn('FOUNDER_SESSION_REQUIRED', library)
        self.assertIn('MEDIA_STORAGE_NOT_CONFIGURED', library)
        self.assertIn('"Cache-Control":"private, no-store"', library)
        self.assertIn('bucket privado `pechoty2`', docs)
        self.assertIn('B2_KEY_ID', docs)

    def test_qwen_is_not_registered_in_worker_runtime(self):
        for path in (ROOT / "worker").glob("*.js"):
            self.assertNotIn("qwen", path.read_text(encoding="utf-8").lower(), str(path))


if __name__ == "__main__":
    unittest.main()
