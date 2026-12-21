import pathlib
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]


class Phase17ProviderAndStorageContracts(unittest.TestCase):
    def test_only_documented_free_models_are_enabled_and_paid_paths_fail_closed(self):
        wrangler = (ROOT / "wrangler.toml").read_text(encoding="utf-8")
        for flag in (
            'ZAI_FREE_QUOTA_CONFIRMED = "true"',
            'ZAI_BILLING_MODE = "free"',
            'ZAI_PAID_OVERAGE_DISABLED = "true"',
            'ZAI_MODEL_GLM_47_FLASH_FREE_CONFIRMED = "true"',
            'ZAI_MODEL_GLM_45_FLASH_FREE_CONFIRMED = "true"',
            'ZAI_MODEL_GLM_46V_FLASH_FREE_CONFIRMED = "true"',
            'GEMINI_FREE_QUOTA_CONFIRMED = "true"',
            'GEMINI_BILLING_MODE = "free"',
            'GEMINI_PAID_OVERAGE_DISABLED = "true"',
            'GEMINI_MODEL_GEMINI_35_FLASH_LITE_FREE_CONFIRMED = "true"',
            'GEMINI_MODEL_GEMINI_38_FLASH_FREE_CONFIRMED = "true"',
            'GEMINI_TRANSCRIPTION_FREE_QUOTA_CONFIRMED = "true"',
            'GEMINI_TTS_FREE_QUOTA_CONFIRMED = "true"',
            'GEMINI_TTS_BILLING_MODE = "free"',
            'GEMINI_TTS_PAID_OVERAGE_DISABLED = "true"',
            'GEMINI_MODEL_GEMINI_38_FLASH_LITE_TTS_FREE_CONFIRMED = "true"',
            'OPENROUTER_FREE_QUOTA_CONFIRMED = "true"',
            'OPENROUTER_BILLING_MODE = "free"',
            'OPENROUTER_PAID_OVERAGE_DISABLED = "true"',
            'OPENROUTER_MODEL_GLM_53_FREE_CONFIRMED = "true"',
            'OPENROUTER_MODEL_NEMOTRON_3_ULTRA_FREE_CONFIRMED = "true"',
            'OPENROUTER_STANDARD_ZDR_CONFIRMED = "true"',
            'OPENROUTER_NEMOTRON_DATA_POLICY_ACCEPTED = "false"',
            'OPENROUTER_DAILY_LIMIT = "40"',
            'OPENROUTER_RPM_LIMIT = "15"',
            'TAVILY_FREE_QUOTA_CONFIRMED = "false"',
            'TAVILY_PAID_OVERAGE_DISABLED = "false"',
            'NANOBANANA_IMAGE_ENABLED = "false"',
            'NANOBANANA_FREE_CREDITS_CONFIRMED = "false"',
        ):
            self.assertIn(flag, wrangler)
        self.assertNotIn("GROQ_", wrangler)
        for flag in (
            'WORKERS_AI_FREE_QUOTA_CONFIRMED = "false"',
            'WORKERS_AI_BILLING_MODE = "unknown"',
            'WORKERS_AI_PAID_OVERAGE_DISABLED = "false"',
        ):
            self.assertIn(flag, wrangler)
        self.assertNotIn("WORKERS_AI_", (ROOT / "worker" / "mothership.js").read_text(encoding="utf-8"))
        production, preview = wrangler.split("[previews.vars]", 1)
        self.assertIn('GEMINI_FREE_QUOTA_CONFIRMED = "true"', production)
        self.assertIn('GEMINI_FREE_QUOTA_CONFIRMED = "false"', preview)
        self.assertIn('GEMINI_TTS_FREE_QUOTA_CONFIRMED = "false"', preview)
        self.assertIn('GEMINI_TTS_PAID_OVERAGE_DISABLED = "false"', preview)
        self.assertIn('ZAI_FREE_QUOTA_CONFIRMED = "true"', production)
        self.assertIn('ZAI_FREE_QUOTA_CONFIRMED = "false"', preview)
        self.assertIn('OPENROUTER_FREE_QUOTA_CONFIRMED = "false"', preview)
        self.assertIn('OPENROUTER_NEMOTRON_DATA_POLICY_ACCEPTED = "false"', preview)
        self.assertIn('OPENROUTER_STANDARD_ZDR_CONFIRMED = "false"', preview)

    def test_audio_transcription_is_not_silently_sent_to_paid_provider(self):
        library = (ROOT / "worker/media-library.js").read_text(encoding="utf-8")
        inspector = (ROOT / "worker/media-inspect.js").read_text(encoding="utf-8")
        self.assertIn('asset.kind==="audio"', library)
        self.assertIn('mediaCapabilityStatus(env,"transcription")', library)
        self.assertIn('MEDIA_AUDIO_TRANSCRIPTION_PROVIDER_NOT_ENABLED', inspector)
        self.assertIn('gemini-3.5-flash-lite:generateContent', inspector)
        self.assertNotIn('whisper-large-v3-turbo', library + inspector)

    def test_media_storage_is_private_and_not_enabled_without_binding(self):
        library = (ROOT / "worker/media-library.js").read_text(encoding="utf-8")
        docs = (ROOT / "docs/operating-model/phase-17-media-production.md").read_text(encoding="utf-8")
        self.assertIn('FOUNDER_SESSION_REQUIRED', library)
        self.assertIn('MEDIA_STORAGE_NOT_CONFIGURED', library)
        self.assertIn('"Cache-Control":"private, no-store"', library)
        self.assertIn('bucket privado `pechoty2`', docs)
        self.assertIn('B2_KEY_ID', docs)

    def test_backblaze_diagnostic_can_run_without_switching_primary_r2_storage(self):
        worker = (ROOT / "worker" / "index.js").read_text(encoding="utf-8")
        self.assertIn("createBackblazeB2Adapter, hasBackblazeB2Config", worker)
        diagnostic = worker.split('if(provider==="backblaze_b2"){', 1)[1].split('if(provider==="tavily"){', 1)[0]
        self.assertIn("if(!hasBackblazeB2Config(env))", diagnostic)
        self.assertIn("const bucket=createBackblazeB2Adapter(env)", diagnostic)
        self.assertIn("await bucket.put(putKey", diagnostic)
        self.assertIn("await bucket.createMultipartUpload(multipartKey", diagnostic)
        self.assertIn("await bucket.delete(putKey)", diagnostic)
        self.assertIn("await bucket.delete(multipartKey)", diagnostic)
        self.assertNotIn("env.MEDIA_BUCKET||", diagnostic)
        self.assertIn("temporary_objects_removed", diagnostic)

    def test_qwen_is_not_registered_in_worker_runtime(self):
        for path in (ROOT / "worker").glob("*.js"):
            self.assertNotIn("qwen", path.read_text(encoding="utf-8").lower(), str(path))


if __name__ == "__main__":
    unittest.main()
