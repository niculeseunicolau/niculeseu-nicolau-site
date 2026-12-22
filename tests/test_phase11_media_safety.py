import pathlib
import subprocess
import unittest


ROOT = pathlib.Path(__file__).resolve().parents[1]


class Phase11MediaSafetyTests(unittest.TestCase):
    def test_media_module_runtime_guards_and_asset_validation(self):
        script = r"""
import assert from "node:assert/strict";
import {
  mediaCapabilityStatus, assertMediaCapabilityReady, validateMediaAsset,
  persistMediaAsset, validateImagePrompt
} from "./worker/media.js";
const png = new Uint8Array([137,80,78,71,13,10,26,10,0,0,0,0]);
const wav = new Uint8Array([82,73,70,70,0,0,0,0,87,65,86,69,0,0,0,0]);
for (const kind of ["image", "transcription", "synthesis"]) {
  const blocked = mediaCapabilityStatus({ AI: { run() { throw new Error("provider must not be called"); } } }, kind);
  assert.equal(blocked.enabled, false);
  assert.equal(blocked.provider_calls_enabled, false);
  assert.equal(blocked.tool_exposed, false);
  assert.throws(() => assertMediaCapabilityReady({}, kind), /MEDIA_CAPABILITY_BLOCKED/);
}
const staleLegacyFlags = {
  AI: { run() { throw new Error("retired provider must not be called"); } },
  WORKERS_AI_FREE_QUOTA_CONFIRMED: "true",
  WORKERS_AI_BILLING_MODE: "free",
  WORKERS_AI_PLAN_FREE_CONFIRMED: "true",
  WORKERS_AI_PAID_OVERAGE_DISABLED: "true",
  WORKERS_AI_MEDIA_FREE_QUOTA_CONFIRMED: "true",
  WORKERS_AI_MODEL_FLUX_1_SCHNELL_FREE_CONFIRMED: "true"
};
assert.equal(mediaCapabilityStatus(staleLegacyFlags, "image").enabled, false);
assert.equal(mediaCapabilityStatus(staleLegacyFlags, "image").state, "blocked_no_free_generation_provider");
assert.throws(() => assertMediaCapabilityReady(staleLegacyFlags, "image"), /MEDIA_CAPABILITY_BLOCKED/);
assert.equal(validateImagePrompt("Safe prompt").length, 11);
assert.throws(() => validateImagePrompt("x".repeat(4001)), /MEDIA_IMAGE_PROMPT_INVALID/);
assert.equal(validateMediaAsset({bytes:png,contentType:"image/png",kind:"image"}).size_bytes, png.length);
assert.equal(validateMediaAsset({bytes:wav,contentType:"audio/wav",kind:"audio"}).size_bytes, wav.length);
assert.throws(() => validateMediaAsset({bytes:png,contentType:"image/jpeg",kind:"image"}), /MEDIA_FILE_SIGNATURE_MISMATCH/);
assert.throws(() => validateMediaAsset({bytes:png,contentType:"text/plain",kind:"image"}), /MEDIA_CONTENT_TYPE_NOT_ALLOWED/);
let writes = 0;
const bucket = { async put(key, bytes, options) { writes++; assert.match(key,/^media\/image\//); assert.equal(options.httpMetadata.contentType,"image/png"); } };
await persistMediaAsset({MEDIA_BUCKET:bucket},{bytes:png,contentType:"image/png",kind:"image",id:"test-asset"});
assert.equal(writes,1);
await assert.rejects(() => persistMediaAsset({}, {bytes:png,contentType:"image/png",kind:"image"}), /MEDIA_STORAGE_NOT_CONFIGURED/);
await assert.rejects(() => persistMediaAsset({MEDIA_BUCKET:bucket},{bytes:png,contentType:"image/jpeg",kind:"image"}), /MEDIA_FILE_SIGNATURE_MISMATCH/);
assert.equal(writes,1);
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

    def test_worker_advertises_only_reviewed_media_tools(self):
        mothership = (ROOT / "worker" / "mothership.js").read_text(encoding="utf-8")
        self.assertIn('UNIMPLEMENTED_TOOLS = new Set(["image.generate"])', mothership)
        self.assertIn("media_capabilities", mothership)
        self.assertIn("provider_calls_enabled: false", (ROOT / "worker" / "media.js").read_text(encoding="utf-8"))

    def test_media_quota_and_overage_flags_default_closed_in_both_environments(self):
        wrangler = (ROOT / "wrangler.toml").read_text(encoding="utf-8")
        normal, preview = wrangler.split("[previews.vars]", 1)
        expected = [
            'WORKERS_AI_FREE_QUOTA_CONFIRMED = "false"',
            'WORKERS_AI_BILLING_MODE = "unknown"',
            'WORKERS_AI_PAID_OVERAGE_DISABLED = "false"',
        ]
        for flag in expected:
            self.assertIn(flag, normal)
            self.assertIn(flag, preview)
        self.assertIn('binding = "AI"', wrangler)
        media = (ROOT / "worker" / "media.js").read_text(encoding="utf-8")
        self.assertIn("provider_calls_enabled: false", media)


if __name__ == "__main__":
    unittest.main()


class BackblazeVersionedUsageGuardTests(unittest.TestCase):
    def test_backblaze_writes_require_versioned_bucket_usage_verification(self):
        storage = (ROOT / "worker" / "media-storage.js").read_text(encoding="utf-8")
        media = (ROOT / "worker" / "media.js").read_text(encoding="utf-8")
        worker = (ROOT / "worker" / "index.js").read_text(encoding="utf-8")
        wrangler = (ROOT / "wrangler.toml").read_text(encoding="utf-8")
        self.assertIn("B2_STORAGE_USAGE_VERIFIED", storage)
        self.assertIn("B2_STORAGE_USAGE_NOT_VERIFIED", storage)
        self.assertIn("media_storage_usage_verified", media)
        self.assertIn("b2_versioned_storage_usage_unverified", worker)
        self.assertIn('B2_STORAGE_USAGE_VERIFIED = "false"', wrangler)


class BackblazeReadOnlyAuditTests(unittest.TestCase):
    def test_b2_writes_require_the_expiring_d1_serialization_lease(self):
        migration = (ROOT / "migrations" / "0045_b2_storage_write_lock.sql").read_text(encoding="utf-8")
        storage = (ROOT / "worker" / "media-storage.js").read_text(encoding="utf-8")
        library = (ROOT / "worker" / "media-library.js").read_text(encoding="utf-8")
        assets = (ROOT / "worker" / "media-assets.js").read_text(encoding="utf-8")
        synthesis = (ROOT / "worker" / "media-synthesis.js").read_text(encoding="utf-8")
        self.assertIn("CREATE TABLE IF NOT EXISTS b2_storage_write_locks", migration)
        self.assertIn("acquireB2StorageWriteLock", storage)
        self.assertIn("B2_STORAGE_WRITE_LOCK_UNAVAILABLE_OR_BUSY", library)
        self.assertIn("B2_STORAGE_WRITE_LOCK_UNAVAILABLE_OR_BUSY", assets)
        self.assertIn("B2_STORAGE_WRITE_LOCK_UNAVAILABLE_OR_BUSY", synthesis)

    def test_b2_diagnostic_never_creates_or_deletes_objects(self):
        worker = (ROOT / "worker" / "index.js").read_text(encoding="utf-8")
        start = worker.index('if(provider==="backblaze_b2"){')
        end = worker.index('if(provider==="cloudinary"){', start)
        route = worker[start:end]
        self.assertIn("getB2VersionedStorageUsage(env)", route)
        self.assertIn("bucket.head(", route)
        self.assertIn("bucket.get(", route)
        self.assertIn('write_status:"not_tested"', route)
        self.assertIn('delete_status:"not_tested"', route)
        self.assertNotIn("bucket.put(", route)
        self.assertNotIn("bucket.delete(", route)
        self.assertNotIn("createMultipartUpload", route)

    def test_b2_account_usage_and_other_bucket_attestation_default_closed(self):
        wrangler = (ROOT / "wrangler.toml").read_text(encoding="utf-8")
        self.assertEqual(wrangler.count('B2_STORAGE_USAGE_VERIFIED = "false"'), 2)
        self.assertEqual(wrangler.count('B2_OTHER_BUCKETS_BYTES = "0"'), 2)
