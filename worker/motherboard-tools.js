import { reserveMotherboardRequest, settleMotherboardRequest, getAgentMotherboardChannel } from "./motherboard.js";

const IMAGE_MODEL = "@cf/black-forest-labs/flux-1-schnell";
const AUDIO_MODEL = "@cf/openai/whisper";
const MAX_ARTIFACT_BYTES = 1500000;
const MAX_BINARY_UPLOAD_BYTES = 1000000;

function enabled(value) {
  return String(value || "").trim().toLowerCase() === "true";
}

export function safeArtifactName(value, extension) {
  const base = String(value || "artifact").normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "").slice(0, 90) || "artifact";
  return base.toLowerCase().endsWith("." + extension) ? base : base + "." + extension;
}

export function bytesToBase64(bytes) {
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, Math.min(offset + 0x8000, bytes.length)));
  }
  return btoa(binary);
}

export function base64ToBytes(value) {
  const binary = atob(String(value || ""));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

export async function saveGeneratedArtifact(env, payload) {
  const id = crypto.randomUUID();
  const contentText = payload.contentText == null ? null : String(payload.contentText);
  const contentBase64 = payload.contentBase64 == null ? null : String(payload.contentBase64);
  const byteLength = Number(payload.byteLength ?? new TextEncoder().encode(contentText || "").length);
  if (!Number.isSafeInteger(byteLength) || byteLength < 0 || byteLength > MAX_ARTIFACT_BYTES) {
    throw new Error("ARTIFACT_SIZE_LIMIT_EXCEEDED");
  }
  if ((contentText === null) === (contentBase64 === null)) throw new Error("ARTIFACT_CONTENT_INVALID");
  const digestInput = payload.fileName + "\n" + (contentText === null ? contentBase64 : contentText);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(digestInput));
  const contentHash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
  await env.DB.prepare(
    "INSERT INTO generated_artifacts(id,task_id,task_run_id,agent_id,artifact_type,file_name,mime_type,content_text,content_base64,byte_length,content_hash,metadata_json,expires_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)"
  ).bind(
    id, payload.taskId || null, payload.runId || null, payload.agentId || null,
    payload.type, payload.fileName, payload.mimeType, contentText, contentBase64,
    byteLength, contentHash, JSON.stringify(payload.metadata || {}), payload.expiresAt || null
  ).run();
  return {
    id, file_name: payload.fileName, mime_type: payload.mimeType, byte_length: byteLength,
    content_hash: contentHash, download_url: "/api/admin/artifacts/" + id
  };
}

export function validateWebsitePreview(input) {
  const html = String(input || "");
  if (html.length < 50 || html.length > 900000) throw new Error("WEBSITE_PREVIEW_SIZE_INVALID");
  const blocked = [
    /<\s*(script|iframe|object|embed|form|input|button|textarea|select|base|frame|frameset|portal)\b/i,
    /\bon[a-z]{2,}\s*=/i,
    /javascript\s*:/i,
    /\bsrcdoc\s*=/i,
    /<\s*meta\b[^>]*http-equiv\s*=\s*["']?refresh/i,
    /@import\s+/i,
    /url\s*\(\s*["']?\s*javascript:/i
  ];
  if (blocked.some(pattern => pattern.test(html))) throw new Error("WEBSITE_PREVIEW_UNSAFE_MARKUP");
  if (!/<\s*html[\s>]/i.test(html) || !/<\s*body[\s>]/i.test(html)) {
    throw new Error("WEBSITE_PREVIEW_HTML_DOCUMENT_REQUIRED");
  }
  return html;
}

function artifactMime(format) {
  return ({
    markdown: "text/markdown; charset=utf-8",
    html: "text/html; charset=utf-8",
    txt: "text/plain; charset=utf-8",
    json: "application/json; charset=utf-8",
    csv: "text/csv; charset=utf-8"
  })[format] || null;
}

export async function executeMotherboardTool(env, agent, task, runId, toolKey, args = {}) {
  if (toolKey === "document.create") {
    const title = String(args.title || "").trim().slice(0, 140);
    const format = String(args.format || "").toLowerCase();
    const content = String(args.content || "");
    const mimeType = artifactMime(format);
    if (title.length < 2 || !mimeType || !content.length || content.length > 900000) {
      throw new Error("DOCUMENT_ARGUMENTS_INVALID");
    }
    if (format === "json") {
      try { JSON.parse(content); } catch { throw new Error("DOCUMENT_JSON_INVALID"); }
    }
    const artifact = await saveGeneratedArtifact(env, {
      taskId: task.id, runId, agentId: agent.agent_id, type: "document",
      fileName: safeArtifactName(title, format === "markdown" ? "md" : format),
      mimeType, contentText: content, metadata: { format, created_by_agent: agent.code }
    });
    return { artifact_type: "document", ...artifact };
  }

  if (toolKey === "website.preview") {
    const title = String(args.title || "").trim().slice(0, 140);
    if (title.length < 2) throw new Error("WEBSITE_PREVIEW_TITLE_INVALID");
    const html = validateWebsitePreview(args.html);
    const artifact = await saveGeneratedArtifact(env, {
      taskId: task.id, runId, agentId: agent.agent_id, type: "website_preview",
      fileName: safeArtifactName(title, "html"), mimeType: "text/html; charset=utf-8",
      contentText: html, metadata: { isolated_preview: true, scripts_allowed: false }
    });
    return { artifact_type: "website_preview", ...artifact, preview_url: artifact.download_url + "/preview" };
  }

  if (toolKey === "media.prepare_video") {
    const title = String(args.title || "").trim();
    const objective = String(args.objective || "");
    const audience = String(args.audience || "");
    const script = String(args.script || "");
    const scenes = Array.isArray(args.scenes) ? args.scenes : [];
    const duration = Number(args.duration_seconds);
    if (title.length < 2 || objective.length < 5 || audience.length < 2 || script.length < 20 ||
        !Number.isInteger(duration) || duration < 5 || duration > 3600 || scenes.length < 1 || scenes.length > 80) {
      throw new Error("VIDEO_PACKAGE_ARGUMENTS_INVALID");
    }
    const sceneRows = scenes.map((scene, index) => {
      if (!scene || Number(scene.number) !== index + 1 || !String(scene.visual || "").trim()) {
        throw new Error("VIDEO_SCENE_SEQUENCE_INVALID");
      }
      return [
        "### Cena " + scene.number,
        "Duração: " + String(scene.duration_seconds || "não definida") + " s",
        "Visual: " + String(scene.visual || ""),
        "Locução: " + String(scene.voiceover || "—"),
        "Texto no ecrã: " + String(scene.on_screen_text || "—"),
        "Som: " + String(scene.sound || "—")
      ].join("\n");
    });
    const markdown = [
      "# " + title, "", "## Brief", "Objectivo: " + objective, "Público: " + audience,
      "Duração total prevista: " + duration + " s", "Formato: " + String(args.format || "não especificado"),
      "", "## Guião", script, "", "## Storyboard e plano de cenas", ...sceneRows,
      "", "## Controlo de produção",
      "- Confirmar direitos de imagem, música, fontes e locução.",
      "- Validar continuidade, duração, legibilidade e proporções do canal.",
      "- Rever alegações factuais e autorização de publicação.",
      "", "Estado: pacote de pré-produção. Não foi gerado ficheiro de vídeo."
    ].join("\n");
    const artifact = await saveGeneratedArtifact(env, {
      taskId: task.id, runId, agentId: agent.agent_id, type: "video_package",
      fileName: safeArtifactName(title, "md"), mimeType: "text/markdown; charset=utf-8",
      contentText: markdown, metadata: { duration_seconds: duration, scene_count: scenes.length, video_generated: false }
    });
    return { artifact_type: "video_package", ...artifact, video_generated: false };
  }

  if (toolKey === "image.generate") {
    if (!env.AI || !enabled(env.WORKERS_FREE_PLAN_CONFIRMED) ||
        !enabled(env.WORKERS_AI_FREE_QUOTA_CONFIRMED) || !enabled(env.WORKERS_AI_IMAGE_FREE_QUOTA_CONFIRMED)) {
      throw new Error("IMAGE_GENERATION_BLOCKED_FREE_QUOTA_NOT_VERIFIED");
    }
    const prompt = String(args.prompt || "").trim();
    const steps = Math.min(4, Math.max(1, Number(args.steps || 4)));
    if (prompt.length < 5 || prompt.length > 1800) throw new Error("IMAGE_PROMPT_INVALID");
    const channel = agent.motherboard_lane || getAgentMotherboardChannel(agent.code);
    const usageRoute = { channel_key: channel, provider: "workers_ai", model_id: IMAGE_MODEL, route_key: "workers-ai-flux-schnell" };
    const reservation = await reserveMotherboardRequest(env, usageRoute, prompt.length);
    try {
      const generated = await env.AI.run(IMAGE_MODEL, { prompt, steps });
      const raw = generated?.image ?? generated;
      const bytes = raw instanceof Uint8Array ? raw :
        raw instanceof ArrayBuffer ? new Uint8Array(raw) :
        Array.isArray(raw) ? new Uint8Array(raw) :
        typeof raw === "string" ? base64ToBytes(raw) : null;
      if (!bytes || bytes.length < 100 || bytes.length > MAX_BINARY_UPLOAD_BYTES) {
        throw new Error("IMAGE_OUTPUT_INVALID_OR_TOO_LARGE");
      }
      const artifact = await saveGeneratedArtifact(env, {
        taskId: task.id, runId, agentId: agent.agent_id, type: "image",
        fileName: safeArtifactName("pechoty-" + String(task.id).slice(0, 8), "png"),
        mimeType: "image/png", contentBase64: bytesToBase64(bytes), byteLength: bytes.length,
        metadata: { model: IMAGE_MODEL, steps, provider: "workers_ai" }
      });
      await settleMotherboardRequest(env, usageRoute, reservation, 0, true);
      return { artifact_type: "image", ...artifact, model: IMAGE_MODEL };
    } catch (error) {
      await settleMotherboardRequest(env, usageRoute, reservation, 0, false).catch(() => {});
      throw error;
    }
  }

  if (toolKey === "audio.transcribe") {
    if (!env.AI || !enabled(env.WORKERS_FREE_PLAN_CONFIRMED) ||
        !enabled(env.WORKERS_AI_FREE_QUOTA_CONFIRMED) || !enabled(env.WORKERS_AI_AUDIO_FREE_QUOTA_CONFIRMED)) {
      throw new Error("AUDIO_TRANSCRIPTION_BLOCKED_FREE_QUOTA_NOT_VERIFIED");
    }
    const artifactId = String(args.audio_artifact_id || "");
    if (!/^[0-9a-f-]{36}$/i.test(artifactId)) throw new Error("AUDIO_ARTIFACT_ID_INVALID");
    const input = await env.DB.prepare(
      "SELECT id,file_name,content_base64,byte_length FROM generated_artifacts WHERE id=? AND artifact_type='audio'"
    ).bind(artifactId).first();
    if (!input || !input.content_base64 || Number(input.byte_length) > MAX_BINARY_UPLOAD_BYTES) {
      throw new Error("AUDIO_ARTIFACT_NOT_FOUND_OR_TOO_LARGE");
    }
    const bytes = base64ToBytes(input.content_base64);
    const channel = agent.motherboard_lane || getAgentMotherboardChannel(agent.code);
    const usageRoute = { channel_key: channel, provider: "workers_ai", model_id: AUDIO_MODEL, route_key: "workers-ai-whisper" };
    const reservation = await reserveMotherboardRequest(env, usageRoute, bytes.length);
    try {
      const transcribed = await env.AI.run(AUDIO_MODEL, { audio: [...bytes] });
      const transcript = String(transcribed?.text || "").trim();
      if (!transcript || transcript.length > 900000) throw new Error("AUDIO_TRANSCRIPTION_EMPTY_OR_TOO_LARGE");
      const artifact = await saveGeneratedArtifact(env, {
        taskId: task.id, runId, agentId: agent.agent_id, type: "transcript",
        fileName: safeArtifactName(input.file_name.replace(/\.[^.]+$/, "") || "transcricao", "txt"),
        mimeType: "text/plain; charset=utf-8", contentText: transcript,
        metadata: { source_artifact_id: artifactId, provider: "workers_ai", model: AUDIO_MODEL, word_count: Number(transcribed?.word_count || 0) }
      });
      await settleMotherboardRequest(env, usageRoute, reservation, transcript.length, true);
      return { artifact_type: "transcript", ...artifact, text: transcript };
    } catch (error) {
      await settleMotherboardRequest(env, usageRoute, reservation, 0, false).catch(() => {});
      throw error;
    }
  }

  if (toolKey === "repository.create_pr") {
    const title = String(args.title || "").trim().slice(0, 180);
    const body = String(args.body || "").trim().slice(0, 8000);
    const files = Array.isArray(args.files) ? args.files : [];
    if (title.length < 5 || body.length < 20 || files.length < 1 || files.length > 12) {
      throw new Error("REPOSITORY_PR_REQUEST_INVALID");
    }
    const seen = new Set();
    let totalChars = 0;
    for (const file of files) {
      const path = String(file?.path || "").trim();
      const content = String(file?.content || "");
      if (!path || path.startsWith("/") || path.split("/").some(part => part === ".." || part === "") ||
          /^(\.env|wrangler\.toml|\.github\/workflows\/)/i.test(path) || seen.has(path)) {
        throw new Error("REPOSITORY_PR_PATH_REJECTED");
      }
      if (!content.length || content.length > 300000) throw new Error("REPOSITORY_PR_FILE_SIZE_INVALID");
      totalChars += content.length;
      seen.add(path);
    }
    if (totalChars > 600000 || new TextEncoder().encode(JSON.stringify(files)).byteLength > 900000) {
      throw new Error("REPOSITORY_PR_TOTAL_SIZE_LIMIT");
    }
    const id = crypto.randomUUID();
    await env.DB.prepare(
      "INSERT INTO repository_pr_requests(id,task_id,agent_id,title,body,files_json,status) VALUES(?,?,?,?,?,?,'awaiting_founder_review')"
    ).bind(id, task.id, agent.agent_id, title, body, JSON.stringify(files)).run();
    return { request_id: id, status: "awaiting_founder_review", external_pull_request_created: false, approval_required: true };
  }

  return null;
}
