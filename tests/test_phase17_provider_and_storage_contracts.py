import json
import pathlib
import tomllib
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]


class Phase17ProviderAndStorageContracts(unittest.TestCase):
    def test_only_attested_free_models_are_enabled_and_paid_paths_fail_closed(self):
        wrangler = (ROOT / "wrangler.toml").read_text(encoding="utf-8")
        parsed = tomllib.loads(wrangler)
        production = parsed["vars"]
        preview = parsed["previews"]["vars"]
        provider_flags = ("ZAI_FREE_QUOTA_CONFIRMED", "ZAI_PAID_OVERAGE_DISABLED", "ZAI_MODEL_GLM_47_FLASH_FREE_CONFIRMED", "ZAI_MODEL_GLM_45_FLASH_FREE_CONFIRMED", "ZAI_MODEL_GLM_46V_FLASH_FREE_CONFIRMED", "GEMINI_FREE_QUOTA_CONFIRMED", "GEMINI_PAID_OVERAGE_DISABLED", "GEMINI_MODEL_GEMINI_35_FLASH_LITE_FREE_CONFIRMED", "GEMINI_MODEL_GEMINI_38_FLASH_FREE_CONFIRMED", "GEMINI_TRANSCRIPTION_FREE_QUOTA_CONFIRMED", "GEMINI_TTS_FREE_QUOTA_CONFIRMED", "GEMINI_TTS_PAID_OVERAGE_DISABLED")
        for key in provider_flags:
            self.assertEqual(production.get(key), "true", key)
            self.assertEqual(preview.get(key), "false", key)
        self.assertEqual(production.get("GEMINI_MODEL_GEMINI_4_HYDROGEN_FREE_CONFIRMED"), "false")
        self.assertEqual(preview.get("GEMINI_MODEL_GEMINI_4_HYDROGEN_FREE_CONFIRMED"), "false")
        for key in ("ZAI_BILLING_MODE", "GEMINI_BILLING_MODE", "GEMINI_TTS_BILLING_MODE"):
            self.assertEqual(production.get(key), "free", key)
            self.assertEqual(preview.get(key), "unknown", key)
        self.assertEqual(production.get("WORKERS_AI_FREE_QUOTA_CONFIRMED"), "false")
        self.assertEqual(production.get("WORKERS_AI_PAID_OVERAGE_DISABLED"), "false")
        self.assertEqual(production.get("WORKERS_AI_BILLING_MODE"), "unknown")
        for key in ("WORKERS_AI_FREE_QUOTA_CONFIRMED", "WORKERS_AI_PAID_OVERAGE_DISABLED"):
            self.assertEqual(preview.get(key), "false", key)
        self.assertEqual(preview.get("WORKERS_AI_BILLING_MODE"), "unknown")
        self.assertNotIn("GROQ_", wrangler)
        for key in ("OPENROUTER_POLICY_JSON",):
            prod_policy=json.loads(production[key]); preview_policy=json.loads(preview[key])
            for policy in (prod_policy,preview_policy):
                self.assertEqual(policy["billing_mode"], "unknown")
                self.assertFalse(policy["free_quota_confirmed"])
                self.assertFalse(policy["paid_overage_disabled"])
                self.assertFalse(policy["standard_model_free_confirmed"])
                self.assertFalse(policy["advanced_model_free_confirmed"])
                self.assertFalse(policy["standard_zdr_confirmed"])
        self.assertNotIn("WORKERS_AI_", (ROOT / "worker" / "mothership.js").read_text(encoding="utf-8"))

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

    def test_backblaze_diagnostic_is_read_only_and_does_not_mutate_bucket_objects(self):
        worker = (ROOT / "worker" / "index.js").read_text(encoding="utf-8")
        self.assertIn("createBackblazeB2Adapter, hasBackblazeB2Config", worker)
        diagnostic = worker.split('if(provider==="backblaze_b2"){', 1)[1].split('if(provider==="cloudinary"){', 1)[0]
        self.assertIn("if(!hasBackblazeB2Config(env))", diagnostic)
        self.assertIn("getB2VersionedStorageUsage(env)", diagnostic)
        self.assertIn("const bucket=createBackblazeB2Adapter(env)", diagnostic)
        self.assertIn("await bucket.head(String(asset.object_key||\"\"))", diagnostic)
        self.assertIn("await bucket.get(String(asset.object_key||\"\"),{range:{offset:0,length:1}})", diagnostic)
        self.assertIn('write_status:"not_tested"', diagnostic)
        self.assertIn('delete_status:"not_tested"', diagnostic)
        self.assertIn("Nenhum objecto foi criado, alterado ou eliminado.", diagnostic)
        self.assertNotIn("bucket.put(", diagnostic)
        self.assertNotIn("bucket.delete(", diagnostic)
        self.assertNotIn("env.MEDIA_BUCKET||", diagnostic)

    def test_qwen_is_not_registered_in_worker_runtime(self):
        for path in (ROOT / "worker").glob("*.js"):
            self.assertNotIn("qwen", path.read_text(encoding="utf-8").lower(), str(path))


if __name__ == "__main__":
    unittest.main()
