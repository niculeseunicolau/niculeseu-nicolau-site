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
