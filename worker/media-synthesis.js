import { MEDIA_LIMITS, mediaCapabilityStatus, validateMediaAsset } from "./media.js";
import { acquireB2StorageWriteLock, releaseB2StorageWriteLock, checkB2StorageHeadroom, isBackblazeB2Active, resolveMediaBucket } from "./media-storage.js";
import { fetchWithRetry } from "./provider-http.js";
import { providerCircuitIsOpen, recordProviderHealth } from "./provider-health.js";

const TTS_MODEL = "gemini-3.8-flash-lite-tts";
const TTS_VOICES = new Set(["Kore", "Puck", "Charon", "Fenrir", "Aoede"]);

function decodeBase64(value) {
  const raw = String(value || "").replace(/^data:audio\/[^;]+;base64,/i, "").replace(/\s+/g, "");
  if (!raw || !/^[A-Za-z0-9+/]*={0,2}$/.test(raw)) throw new Error("GEMINI_TTS_AUDIO_PAYLOAD_INVALID");
  const binary = atob(raw);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

function hex(bytes) {
  return Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
}

async function digest(value) {
  return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))));
}

function audioDataFromResponse(data) {
  const stepAudio = Array.isArray(data?.steps)
    ? data.steps.flatMap(step => Array.isArray(step?.content) ? step.content : [])
      .find(item => item?.type === "audio")?.data
    : null;
  return data?.output_audio?.data
    || data?.outputAudio?.data
    || data?.output?.find?.(item => item?.type === "audio")?.data
    || stepAudio
    || null;
}

export async function synthesizeAudioForTask(env, { taskId, text, voice = "Kore", style = "", language = "Português de Angola" } = {}) {
  const capability = mediaCapabilityStatus(env, "synthesis");
  if (!capability.enabled) throw new Error("MEDIA_AUDIO_SYNTHESIS_PROVIDER_NOT_ENABLED");
  const script = String(text || "").trim();
  if (script.length < 5 || script.length > MEDIA_LIMITS.synthesisTextCharacters) throw new Error("MEDIA_AUDIO_SYNTHESIS_TEXT_INVALID");
  const selectedVoice = String(voice || "Kore").trim();
  if (!TTS_VOICES.has(selectedVoice)) throw new Error("MEDIA_AUDIO_SYNTHESIS_VOICE_NOT_ALLOWED");
  const selectedLanguage = String(language || "Português de Angola").trim().slice(0, 60);
  const selectedStyle = String(style || "Narração natural, clara e expressiva.").trim().slice(0, 240);
  const id = String(taskId || "").trim();
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error("MEDIA_AUDIO_SYNTHESIS_TASK_ID_INVALID");

  const source = await env.DB.prepare(
    "SELECT a.id,a.owner_id,a.original_filename FROM media_task_links l JOIN media_library_assets a ON a.id=l.asset_id WHERE l.task_id=? AND a.status='stored' AND a.is_derived=0"
  ).bind(id).first();
  if (!source?.owner_id) throw new Error("MEDIA_AUDIO_SYNTHESIS_SOURCE_ASSET_REQUIRED");

  const requestHash = await digest([source.id, script, selectedVoice, selectedStyle, selectedLanguage].join("\n"));
  const idempotencyKey = "tts:" + id + ":" + requestHash;
  const existing = await env.DB.prepare(
    "SELECT id,object_key,content_type,original_filename,size_bytes,status,metadata_json FROM media_library_assets WHERE owner_id=? AND idempotency_key=?"
  ).bind(source.owner_id, idempotencyKey).first();
  if (existing) {
    if (existing.status !== "stored") throw new Error("MEDIA_AUDIO_SYNTHESIS_IDEMPOTENCY_CONFLICT");
    return {
      asset_id: existing.id, kind: "audio", content_type: existing.content_type,
      filename: existing.original_filename, size_bytes: Number(existing.size_bytes),
      provider: "gemini", model: TTS_MODEL, voice: selectedVoice,
      language: selectedLanguage, storage: "private_media_library", reused: true
    };
  }

  const lockRequired = isBackblazeB2Active(env);
  const b2Lock = lockRequired ? await acquireB2StorageWriteLock(env.DB, source.owner_id) : null;
  if (lockRequired && !b2Lock) throw new Error("B2_STORAGE_WRITE_LOCK_UNAVAILABLE_OR_BUSY");
  try {
    const preflightHeadroom = await checkB2StorageHeadroom(env, env.DB, MEDIA_LIMITS.audioOutputBytes);
    if (!preflightHeadroom.allowed) throw new Error("B2_FREE_STORAGE_QUOTA_GUARD_BLOCKED:" + String(preflightHeadroom.reason || "LIMIT_REACHED"));
    const mediaBucket = resolveMediaBucket(env);
    if (!mediaBucket || typeof mediaBucket.put !== "function") throw new Error("MEDIA_STORAGE_NOT_CONFIGURED");
    if (await providerCircuitIsOpen(env, "gemini", "tts")) throw new Error("AI_PROVIDER_CIRCUIT_OPEN: gemini:tts");

    const startedAt = Date.now();
    let audioBytes;
    try {
      const response = await fetchWithRetry("https://generativelanguage.googleapis.com/v1beta/interactions", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
        body: JSON.stringify({
          model: TTS_MODEL,
          input: [{
            type: "user_input",
            content: [{
              type: "text",
              text: script,
              annotations: [{
                type: "speech_metadata",
                style: [selectedLanguage, selectedStyle].filter(Boolean).join(". ")
              }]
            }]
          }],
          response_format: { type: "audio", mime_type: "audio/wav", sample_rate: 24000 },
          generation_config: { speech_config: [{ voice: selectedVoice }] }
        })
      }, { provider: "Gemini TTS", timeoutMs: 120000, maxAttempts: 1 });
      const data = await response.json().catch(() => ({}));
      const encodedAudio = audioDataFromResponse(data);
      if (!encodedAudio) throw new Error("GEMINI_TTS_AUDIO_MISSING");
      audioBytes = decodeBase64(encodedAudio);
      if (audioBytes.byteLength > MEDIA_LIMITS.audioOutputBytes) throw new Error("MEDIA_AUDIO_SYNTHESIS_OUTPUT_TOO_LARGE");
      validateMediaAsset({ bytes: audioBytes, contentType: "audio/wav", kind: "audio" });
      await recordProviderHealth(env, "gemini", "tts", true, Date.now() - startedAt);
    } catch (error) {
      await recordProviderHealth(env, "gemini", "tts", false, Date.now() - startedAt, error);
      throw error;
    }

    const assetId = crypto.randomUUID();
    const filename = "voiceover-" + assetId + ".wav";
    const objectKey = "library/audio/" + assetId + "/" + filename;
    const sha256 = hex(new Uint8Array(await crypto.subtle.digest("SHA-256", audioBytes)));
    const headroom = await checkB2StorageHeadroom(env, env.DB, audioBytes.byteLength);
    if (!headroom.allowed) throw new Error("B2_FREE_STORAGE_QUOTA_GUARD_BLOCKED:" + String(headroom.reason || "LIMIT_REACHED"));
    const metadata = {
      generation: {
        provider: "gemini", model: TTS_MODEL, voice: selectedVoice,
        language: selectedLanguage, style: selectedStyle,
        source_task_id: id, source_asset_id: source.id,
        source_text_sha256: requestHash, generated_at: new Date().toISOString()
      },
      storage: { provider: isBackblazeB2Active(env) ? "backblaze_b2" : "cloudflare_r2", visibility: "private" }
    };

    await mediaBucket.put(objectKey, audioBytes, {
      httpMetadata: { contentType: "audio/wav", cacheControl: "private, no-store" },
      customMetadata: { owner_id: source.owner_id, asset_id: assetId, kind: "audio", source_asset_id: source.id }
    });
    try {
      await env.DB.prepare(
        "INSERT INTO media_library_assets(id,owner_id,kind,object_key,content_type,original_filename,size_bytes,sha256,idempotency_key,upload_id,status,upload_expires_at,metadata_json,parent_asset_id,is_derived) VALUES(?,?,'audio',?,'audio/wav',?,?,?, ?,NULL,'stored',NULL,?,?,1)"
      ).bind(assetId, source.owner_id, objectKey, filename, audioBytes.byteLength, sha256, idempotencyKey, JSON.stringify(metadata), source.id).run();
    } catch (error) {
      await mediaBucket.delete(objectKey).catch(() => {});
      throw error;
    }

    return {
      asset_id: assetId, kind: "audio", content_type: "audio/wav",
      filename, size_bytes: audioBytes.byteLength, sha256,
      provider: "gemini", model: TTS_MODEL, voice: selectedVoice,
      language: selectedLanguage, storage: "private_media_library",
      source_asset_id: source.id, reused: false
    };
  } finally {
    if (b2Lock) await releaseB2StorageWriteLock(env.DB, b2Lock);
  }
}
