import test from "node:test";
import assert from "node:assert/strict";
import {
  createMediaProvenanceManifest,
  canonicalizeMediaProvenance,
  MEDIA_PROVENANCE_MAX_HASH_BYTES
} from "../worker/media-provenance.js";

const file = new TextEncoder().encode("pechoty-media-original\n");

test("creates a deterministic SHA-256 asset and manifest fingerprint", async () => {
  const input = {
    asset: { id: "asset-1", kind: "document", content_type: "text/plain", size_bytes: file.byteLength },
    bytes: file,
    storageProvider: "backblaze_b2",
    verifiedAt: "2026-12-18T12:00:00.000Z"
  };
  const first = await createMediaProvenanceManifest(input);
  const second = await createMediaProvenanceManifest(input);
  assert.equal(first.asset.sha256, second.asset.sha256);
  assert.equal(first.manifest_sha256, second.manifest_sha256);
  assert.match(first.asset.sha256, /^[a-f0-9]{64}$/);
  assert.match(first.manifest_sha256, /^[a-f0-9]{64}$/);
  assert.equal(first.integrity.status, "verified");
  assert.equal(first.storage.provider, "backblaze_b2");
  assert.equal(canonicalizeMediaProvenance(first).includes("manifest_sha256"), true);
});

test("different original bytes produce a different file hash", async () => {
  const base = { id: "asset-2", kind: "image", content_type: "image/png", size_bytes: file.byteLength };
  const first = await createMediaProvenanceManifest({ asset: base, bytes: file, verifiedAt: "2026-12-18T12:00:00Z" });
  const changed = new TextEncoder().encode("pechoty-media-altered\n");
  const second = await createMediaProvenanceManifest({ asset: { ...base, size_bytes: changed.byteLength }, bytes: changed, verifiedAt: "2026-12-18T12:00:00Z" });
  assert.notEqual(first.asset.sha256, second.asset.sha256);
});

test("large assets receive an explicit unverified status without a fabricated hash", async () => {
  const manifest = await createMediaProvenanceManifest({
    asset: { id: "asset-large", kind: "video", content_type: "video/mp4", size_bytes: MEDIA_PROVENANCE_MAX_HASH_BYTES + 1 },
    bytes: null,
    storageProvider: "backblaze_b2",
    verifiedAt: "2026-12-18T12:00:00Z"
  });
  assert.equal(manifest.asset.sha256, null);
  assert.equal(manifest.integrity.status, "not_computed_size_limit");
  assert.equal(manifest.integrity.reason, "FILE_EXCEEDS_IN_MEMORY_HASH_LIMIT");
  assert.match(manifest.manifest_sha256, /^[a-f0-9]{64}$/);
});

test("rejects byte lengths that do not match the registered object size", async () => {
  await assert.rejects(
    () => createMediaProvenanceManifest({
      asset: { id: "asset-bad", kind: "image", content_type: "image/png", size_bytes: 99 },
      bytes: file
    }),
    /MEDIA_PROVENANCE_SIZE_MISMATCH/
  );
});
