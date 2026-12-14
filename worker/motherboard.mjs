export const MOTHERBOARD_VERSION = "1.0.0";
export const MOTHERBOARD_CHANNELS = Object.freeze({
  standard: Object.freeze({
    key: "standard",
    label: "STANDARD",
    purpose: "Pesquisa, texto, classificação, síntese e operações correntes.",
    provider: "workers_ai",
    model: "@cf/zai-org/glm-4.7-flash",
    modelClass: "standard",
    confirmationFlag: "WORKERS_AI_STANDARD_MODEL_FREE_CONFIRMED",
    quotaClass: "standard",
    maxOutputTokens: 4096
  }),
  advanced: Object.freeze({
    key: "advanced",
    label: "ADVANCED",
    purpose: "Raciocínio aprofundado, análise, planeamento e produção complexa.",
    provider: "workers_ai",
    model: "@cf/google/gemma-4-26b-a4b-it",
    modelClass: "complex",
    confirmationFlag: "WORKERS_AI_ADVANCED_MODEL_FREE_CONFIRMED",
    quotaClass: "advanced",
    maxOutputTokens: 8192
  })
});
export const MOTHERBOARD_MEDIA_MODELS = Object.freeze({
  image: Object.freeze({
    key: "image",
    model: "@cf/black-forest-labs/flux-1-schnell",
    confirmationFlag: "WORKERS_AI_FLUX_FREE_CONFIRMED",
    quotaClass: "media"
  }),
  audio: Object.freeze({
    key: "audio",
    model: "@cf/openai/whisper",
    confirmationFlag: "WORKERS_AI_WHISPER_FREE_CONFIRMED",
    quotaClass: "media"
  })
});
export const AGENT_CAPABILITY_MATRIX = Object.freeze({
  MOTHER: Object.freeze({ channel: "advanced", capabilities: ["orchestration", "delegation", "dependency_management", "risk_control"], tools: ["knowledge.search", "document.create"] }),
  SCOUT: Object.freeze({ channel: "standard", capabilities: ["market_research", "competitive_research", "evidence_capture"], tools: ["knowledge.search", "web.search", "document.create"] }),
  RESEARCH: Object.freeze({ channel: "standard", capabilities: ["source_research", "document_analysis", "evidence_synthesis", "transcription"], tools: ["knowledge.search", "web.search", "document.create", "audio.transcribe"] }),
  ANALYST: Object.freeze({ channel: "advanced", capabilities: ["data_quality", "quantitative_analysis", "metrics", "verification", "transcription"], tools: ["knowledge.search", "document.create", "audio.transcribe"] }),
  CREATOR: Object.freeze({ channel: "standard", capabilities: ["copywriting", "creative_concepts", "visual_briefs", "image_generation", "video_preproduction"], tools: ["knowledge.search", "document.create", "image.generate", "media.prepare_video", "website.preview"] }),
  MARKETING: Object.freeze({ channel: "advanced", capabilities: ["positioning", "campaign_design", "funnel_analysis", "creative_preproduction"], tools: ["knowledge.search", "web.search", "document.create", "image.generate", "media.prepare_video", "website.preview"] }),
  SALES: Object.freeze({ channel: "advanced", capabilities: ["lead_qualification", "commercial_analysis", "proposal_drafting", "crm"], tools: ["knowledge.search", "crm.lead.create", "document.create"] }),
  PRODUCER: Object.freeze({ channel: "advanced", capabilities: ["audiovisual_planning", "storyboarding", "image_generation", "transcription", "production_qa"], tools: ["knowledge.search", "document.create", "image.generate", "audio.transcribe", "media.prepare_video", "website.preview"] }),
  SUPPORT: Object.freeze({ channel: "standard", capabilities: ["customer_triage", "approved_answers", "crm"], tools: ["knowledge.search", "crm.lead.create", "document.create"] }),
  COMMUNITY: Object.freeze({ channel: "standard", capabilities: ["community_triage", "moderation_drafts", "community_analysis"], tools: ["knowledge.search", "document.create"] }),
  OPERATIONS: Object.freeze({ channel: "advanced", capabilities: ["process_design", "workflow_control", "operations_qa", "website_preview"], tools: ["knowledge.search", "document.create", "website.preview"] }),
  ADMIN: Object.freeze({ channel: "standard", capabilities: ["document_control", "governance", "access_control"], tools: ["knowledge.search", "document.create", "website.preview"] })
});
const TOOL_REQUIRES_MODEL = Object.freeze({
  "image.generate": MOTHERBOARD_MEDIA_MODELS.image,
  "audio.transcribe": MOTHERBOARD_MEDIA_MODELS.audio
});
export function resolveAgentChannel(agentCode, requestedChannel = "auto") {
  const code = String(agentCode || "").trim().toUpperCase();
  const profile = AGENT_CAPABILITY_MATRIX[code];
  if (!profile) throw new Error("MOTHERBOARD_AGENT_UNKNOWN: " + code);
  const requested = String(requestedChannel || "auto").trim().toLowerCase();
  if (requested === "auto" || requested === "") return profile.channel;
  if (requested !== "standard" && requested !== "advanced") throw new Error("MOTHERBOARD_CHANNEL_INVALID");
  return requested;
}
export function getAgentAllowedTools(agentCode) {
  const profile = AGENT_CAPABILITY_MATRIX[String(agentCode || "").trim().toUpperCase()];
  return profile ? [...profile.tools] : [];
}
export function getModelPolicy(modelId) {
  const id = String(modelId || "");
  for (const policy of Object.values(MOTHERBOARD_CHANNELS)) if (policy.model === id) return policy;
  for (const policy of Object.values(MOTHERBOARD_MEDIA_MODELS)) if (policy.model === id) return policy;
  return null;
}
export function isMotherboardModelEligible(env, modelId) {
  const policy = getModelPolicy(modelId);
  if (!policy) return false;
  return Boolean(env && env.AI) &&
    env.WORKERS_AI_FREE_PLAN_CONFIRMED === "true" &&
    env.WORKERS_AI_FREE_QUOTA_CONFIRMED === "true" &&
    env[policy.confirmationFlag] === "true";
}
export function resolveMotherboardChannel(env, channel) {
  const policy = MOTHERBOARD_CHANNELS[channel];
  if (!policy) throw new Error("MOTHERBOARD_CHANNEL_UNKNOWN");
  const bindingConfigured = Boolean(env && env.AI);
  const freePlanConfirmed = env.WORKERS_AI_FREE_PLAN_CONFIRMED === "true";
  const freeQuotaConfirmed = env.WORKERS_AI_FREE_QUOTA_CONFIRMED === "true";
  const modelConfirmed = env[policy.confirmationFlag] === "true";
  const blockers = [];
  if (!bindingConfigured) blockers.push("AI_BINDING_NOT_CONFIGURED");
  if (!freePlanConfirmed) blockers.push("WORKERS_FREE_PLAN_NOT_CONFIRMED");
  if (!freeQuotaConfirmed) blockers.push("WORKERS_AI_FREE_QUOTA_NOT_CONFIRMED");
  if (!modelConfirmed) blockers.push("MODEL_FREE_QUOTA_NOT_CONFIRMED");
  return {
    ...policy,
    binding_configured: bindingConfigured,
    free_plan_confirmed: freePlanConfirmed,
    free_quota_confirmed: freeQuotaConfirmed,
    model_free_quota_confirmed: modelConfirmed,
    eligible: blockers.length === 0,
    status: blockers.length === 0 ? "eligible" : "blocked",
    blockers
  };
}
export function isMotherboardToolReady(env, toolKey) {
  const policy = TOOL_REQUIRES_MODEL[String(toolKey || "")];
  if (policy) return isMotherboardModelEligible(env, policy.model);
  return ["knowledge.search", "web.search", "crm.lead.create", "document.create", "media.prepare_video", "website.preview"].includes(String(toolKey || ""));
}
export function buildMotherboardSnapshot(env) {
  const channels = Object.keys(MOTHERBOARD_CHANNELS).map(key => {
    const route = resolveMotherboardChannel(env || {}, key);
    return {
      key: route.key,
      label: route.label,
      purpose: route.purpose,
      provider: route.provider,
      model: route.model,
      model_class: route.modelClass,
      max_output_tokens: route.maxOutputTokens,
      status: route.status,
      eligible: route.eligible,
      blockers: route.blockers
    };
  });
  const agents = Object.entries(AGENT_CAPABILITY_MATRIX).map(([code, profile]) => ({
    code,
    default_channel: profile.channel,
    capabilities: [...profile.capabilities],
    tools: [...profile.tools]
  }));
  const tools = [
    "knowledge.search", "web.search", "crm.lead.create", "document.create",
    "image.generate", "audio.transcribe", "media.prepare_video", "website.preview"
  ].map(toolKey => ({
    tool_key: toolKey,
    available: isMotherboardToolReady(env || {}, toolKey),
    mode: TOOL_REQUIRES_MODEL[toolKey] ? "quota_gated" : "native_or_existing"
  }));
  return {
    name: "PECHOTY AI MOTHERBOARD",
    version: MOTHERBOARD_VERSION,
    architecture: "single_control_plane_two_execution_channels",
    storage: "existing_cloudflare_d1",
    runtime: "existing_cloudflare_worker",
    channels,
    agents,
    tools,
    cost_policy: {
      mode: "free_only",
      paid_fallback: false,
      workers_free_plan_required: true,
      provider_quota_required: true,
      model_quota_confirmation_required: true,
      unknown_quota_behavior: "fail_closed"
    }
  };
}
