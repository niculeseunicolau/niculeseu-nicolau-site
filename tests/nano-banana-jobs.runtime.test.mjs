import test from "node:test";
import assert from "node:assert/strict";
import { validateNanoBananaOutputUrl } from "../worker/nano-banana-jobs.js";

test("Nano Banana output URL requires an explicit HTTPS hostname allowlist", () => {
  const env = { NANOBANANA_OUTPUT_HOSTS: "cdn.example.test, images.example.test" };
  assert.equal(
    validateNanoBananaOutputUrl("https://cdn.example.test/result.png", env).hostname,
    "cdn.example.test"
  );
  assert.throws(
    () => validateNanoBananaOutputUrl("https://unknown.example.test/result.png", env),
    /NANOBANANA_RESULT_HOST_NOT_ALLOWED/
  );
});

test("Nano Banana output URL rejects non-HTTPS, credentials, ports and IP literals", () => {
  const env = { NANOBANANA_OUTPUT_HOSTS: "cdn.example.test,127.0.0.1" };
  for (const url of [
    "http://cdn.example.test/image.png",
    "https://user:pass@cdn.example.test/image.png",
    "https://cdn.example.test:8443/image.png",
    "https://127.0.0.1/image.png",
    "https://localhost/image.png",
    "https://cdn.example.test/image.png#fragment"
  ]) {
    assert.throws(() => validateNanoBananaOutputUrl(url, env));
  }
});

test("Nano Banana output URL fails closed when no host allowlist is configured", () => {
  assert.throws(
    () => validateNanoBananaOutputUrl("https://cdn.example.test/image.png", {}),
    /NANOBANANA_RESULT_HOST_NOT_ALLOWED/
  );
});
