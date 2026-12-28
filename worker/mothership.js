import { isBackblazeB2Active, mediaStorageConfigured } from "./media-storage.js";
import { mediaCapabilityStatus } from "./media.js";
/**
 * Pechoty Mothership Core
 * Central policy plane for the two execution channels.
 * No provider call, external side effect, or quota consumption happens here.
 */
export const CHANNEL_POLICIES = Object.freeze({
  standard: Object.freeze({
    id: "standard",
    label: "STANDARD",
    purpose: "Pesquisa, texto, síntese, classificação, CRM e tarefas correntes.",
    maxInputCharacters: 30000,
    maxOutputTokens: 3072,
    defaultModelClass: "fast",
    models: Object.freeze({
      gemini: "gemini-3.5-flash-lite",
      zai: "glm-4.7-flash",
      openrouter: "z-ai/glm-5.3:free"
    })
  }),
  advanced: Object.freeze({
    id: "advanced",
    label: "ADVANCED",
    purpose: "Raciocínio, planeamento, análise complexa, código e produção multimédia.",
    maxInputCharacters: 80000,
    maxOutputTokens: 6144,
    defaultModelClass: "complex",
    models: Object.freeze({
      gemini: "gemini-3.8-flash",
      zai: "glm-4.5-flash",
      openrouter: "nvidia/nemotron-3-ultra-550b-a55b:free"
    })
  })
});

export const AGENT_CAPABILITY_MATRIX = Object.freeze({
  MOTHER: ["standard", "advanced"],
  FOUNDER_ADVISOR: ["standard", "advanced"],
  SCOUT: ["standard", "advanced"],
  RESEARCH: ["standard", "advanced"],
  ANALYST: ["standard", "advanced"],
  CREATOR: ["standard", "advanced"],
  MARKETING: ["standard", "advanced"],
  SALES: ["standard", "advanced"],
  PRODUCER: ["standard", "advanced"],
  SUPPORT: ["standard", "advanced"],
  COMMUNITY: ["standard", "advanced"],
  OPERATIONS: ["standard", "advanced"],
  ADMIN: ["standard", "advanced"]
});

const TOOL_AGENT_ALLOWLIST = Object.freeze({
  "knowledge.search": ["MOTHER", "FOUNDER_ADVISOR", "SCOUT", "RESEARCH", "ANALYST", "CREATOR", "MARKETING", "SALES", "PRODUCER", "SUPPORT", "COMMUNITY", "OPERATIONS", "ADMIN"],
  "web.search": ["FOUNDER_ADVISOR", "SCOUT", "RESEARCH", "OPERATIONS"],
  "web.extract": ["FOUNDER_ADVISOR", "SCOUT", "RESEARCH", "OPERATIONS"],
  "tavily.docs.search": ["SCOUT", "RESEARCH"],
  "crm.lead.create": ["SALES", "SUPPORT"],
  "crm.lead.read": ["SALES", "ANALYST", "MOTHER"],
  "customer.conversation.read": ["SUPPORT", "MOTHER", "SALES", "COMMUNITY"],
  "document.create": ["MOTHER", "FOUNDER_ADVISOR", "RESEARCH", "ANALYST", "CREATOR", "MARKETING", "SALES", "PRODUCER", "OPERATIONS", "ADMIN", "COMMUNITY", "SUPPORT"],
  "image.generate": ["CREATOR", "MARKETING", "PRODUCER"],
  "audio.transcribe": ["SCOUT", "RESEARCH", "ANALYST", "PRODUCER"],
  "audio.synthesize": ["PRODUCER"],
  "media.prepare_video": ["FOUNDER_ADVISOR", "CREATOR", "PRODUCER"],
  "media.inspect": ["FOUNDER_ADVISOR", "PRODUCER"],
  "repo.read_file": ["MOTHER", "SCOUT", "RESEARCH", "ANALYST", "OPERATIONS", "ADMIN"]
});

const UNIMPLEMENTED_TOOLS = new Set(["image.generate"]);

// Role-level capability map. Runtime configuration, DB grants and provider readiness
// are still enforced separately by filterChannelTools and executeAgentTool.
export const AGENT_TOOL_CAPABILITY_MATRIX = Object.freeze(
  Object.fromEntries(Object.keys(AGENT_CAPABILITY_MATRIX).map(agentCode => [
    agentCode,
    Object.freeze(Object.entries(TOOL_AGENT_ALLOWLIST)
      .filter(([toolKey, allowedAgents]) => allowedAgents.includes(agentCode) && !UNIMPLEMENTED_TOOLS.has(toolKey))
      .map(([toolKey]) => toolKey)
      .sort())
  ]))
);

const TOOL_CHANNEL_ALLOWLIST = Object.freeze({
  "knowledge.search": ["standard", "advanced"],
  "web.search": ["standard", "advanced"],
  "web.extract": ["standard", "advanced"],
  "tavily.docs.search": ["standard", "advanced"],
  "crm.lead.create": ["standard", "advanced"],
  "crm.lead.read": ["standard", "advanced"],
  "customer.conversation.read": ["standard", "advanced"],
  "document.create": ["standard", "advanced"],
  "image.generate": ["advanced"],
  "audio.transcribe": ["advanced"],
  "audio.synthesize": ["advanced"],
  "media.prepare_video": ["advanced"],
  "media.inspect": ["standard", "advanced"],
  "repo.read_file": ["standard", "advanced"]
});

const HIGH_COMPLEXITY_PATTERN = /\b(arquitectura|arquitectar|implementar|integra[cç][aã]o|pipeline|sistema|backend|frontend|c[oó]digo|programa[cç][aã]o|depura[cç][aã]o|auditoria t[eé]cnica|an[aá]lise avan[cç]ada|modelo financeiro|produ[cç][aã]o audiovisual|gerar imagem|transcrever [aá]udio|gerar [aá]udio|sintetizar [aá]udio|locu[cç][aã]o|voz off|storyboard|v[ií]deo|multi.?etapa|orquestra[cç][aã]o)\b/i;

export function normalizeExecutionChannel(value) {
  const channel = String(value || "").trim().toLowerCase();
  return channel === "standard" || channel === "advanced" ? channel : null;
}

export function resolveExecutionChannel({ requestedChannel, agentCode, modelClass, title, description } = {}) {
  const explicit = normalizeExecutionChannel(requestedChannel);
  const code = String(agentCode || "").trim().toUpperCase();
  if (!AGENT_CAPABILITY_MATRIX[code]) {
    throw new Error("AGENT_PROFILE_NOT_REGISTERED: " + (code || "unknown"));
  }
  if (explicit) {
    if (!AGENT_CAPABILITY_MATRIX[code].includes(explicit)) {
      throw new Error("AGENT_CHANNEL_NOT_AUTHORIZED: " + code + ":" + explicit);
    }
    return explicit;
  }
  const profileClass = String(modelClass || "").trim().toLowerCase();
  if (HIGH_COMPLEXITY_PATTERN.test(String(title || "") + " " + String(description || ""))) return "advanced";
  if (profileClass === "complex" && !String(title || "").trim() && !String(description || "").trim()) return "advanced";
  return "standard";
}

export function channelPolicy(channel) {
  const normalized = normalizeExecutionChannel(channel);
  if (!normalized) throw new Error("EXECUTION_CHANNEL_INVALID");
  return CHANNEL_POLICIES[normalized];
}

export function channelModel(channel, provider) {
  const policy = channelPolicy(channel);
  const model = policy.models[String(provider || "").toLowerCase()];
  return model || null;
}

const OPENROUTER_POLICY_FIELD_MAP = Object.freeze({
  OPENROUTER_BILLING_MODE: "billing_mode",
  OPENROUTER_FREE_QUOTA_CONFIRMED: "free_quota_confirmed",
  OPENROUTER_PAID_OVERAGE_DISABLED: "paid_overage_disabled",
  OPENROUTER_MODEL_GLM_53_FREE_CONFIRMED: "standard_model_free_confirmed",
  OPENROUTER_MODEL_NEMOTRON_3_ULTRA_FREE_CONFIRMED: "advanced_model_free_confirmed",
  OPENROUTER_STANDARD_ZDR_CONFIRMED: "standard_zdr_confirmed",
  OPENROUTER_NEMOTRON_DATA_POLICY_ACCEPTED: "nemotron_data_policy_accepted",
  OPENROUTER_DAILY_LIMIT: "daily_limit",
  OPENROUTER_RPM_LIMIT: "rpm_limit"
});

const OPENROUTER_POLICY_DEFAULTS = Object.freeze({
  billing_mode: "unknown",
  free_quota_confirmed: false,
  paid_overage_disabled: false,
  standard_model_free_confirmed: false,
  advanced_model_free_confirmed: false,
  standard_zdr_confirmed: false,
  nemotron_data_policy_accepted: false,
  daily_limit: 40,
  rpm_limit: 15
});

export function openRouterPolicyValue(env, setting) {
  const field = OPENROUTER_POLICY_FIELD_MAP[String(setting || "")];
  if (!field) return undefined;
  const raw = env?.OPENROUTER_POLICY_JSON;
  if (raw !== undefined) {
    try {
      const policy = JSON.parse(String(raw));
      if (!policy || typeof policy !== "object" || Array.isArray(policy)) return undefined;
      const value = Object.prototype.hasOwnProperty.call(policy, field)
        ? policy[field]
        : OPENROUTER_POLICY_DEFAULTS[field];
      return typeof value === "boolean" ? String(value) : String(value);
    } catch {
      return undefined;
    }
  }
  // Compatibility for tests and workers that have not yet received the grouped setting.
  if (env && Object.prototype.hasOwnProperty.call(env, setting)) return env[setting];
  const fallback = OPENROUTER_POLICY_DEFAULTS[field];
  return typeof fallback === "boolean" ? String(fallback) : String(fallback);
}

export function providerBillingIsFree(env, provider) {
  const key = String(provider || "").toLowerCase();
  const flagByProvider = {
    gemini: ["GEMINI_FREE_QUOTA_CONFIRMED", "GEMINI_BILLING_MODE"],
    zai: ["ZAI_FREE_QUOTA_CONFIRMED", "ZAI_BILLING_MODE"],
     openrouter: ["OPENROUTER_FREE_QUOTA_CONFIRMED", "OPENROUTER_BILLING_MODE"]
  };
  const flags = flagByProvider[key];
  if (!flags) return false;
  const configuredValue = name => key === "openrouter" ? openRouterPolicyValue(env, name) : env[name];
  if (configuredValue(flags[0]) !== "true" || configuredValue(flags[1]) !== "free") return false;
  // A free model label is not a billing safeguard. Routing remains blocked
  // unless the account's no-paid-overage policy is explicitly confirmed.
  const paidOverageDisabled = {
    gemini: "GEMINI_PAID_OVERAGE_DISABLED",
    zai: "ZAI_PAID_OVERAGE_DISABLED",
    openrouter: "OPENROUTER_PAID_OVERAGE_DISABLED"
  };
  if (configuredValue(paidOverageDisabled[key]) !== "true") return false;
  if (key === "gemini" && env.GEMINI_FREE_TIER_DATA_POLICY_ACCEPTED !== "true") return false;
  return true;
}

export function modelDataPolicyIsAllowed(env, provider, channel, model, dataScope = "private") {
  const key = String(provider || "").toLowerCase();
  const lane = normalizeExecutionChannel(channel);
  const selectedModel = String(model || "").trim();
  if (key === "zai") return env.ZAI_FREE_TIER_DATA_POLICY_ACCEPTED === "true";
  if (key !== "openrouter") return true;
  if (!lane || !modelAllowedForChannel(lane, key, selectedModel)) return false;
  if (lane === "standard" && selectedModel === "z-ai/glm-5.3:free") {
    return openRouterPolicyValue(env, "OPENROUTER_STANDARD_ZDR_CONFIRMED") === "true";
  }
  if (lane === "advanced" && selectedModel === "nvidia/nemotron-3-ultra-550b-a55b:free") {
    return dataScope === "public_only" || openRouterPolicyValue(env, "OPENROUTER_NEMOTRON_DATA_POLICY_ACCEPTED") === "true";
  }
  return false;
}

export function modelFreeQuotaIsConfirmed(env, provider, channel, model) {
  const key = String(provider || "").toLowerCase();
  const lane = normalizeExecutionChannel(channel);
  if (!lane || !modelAllowedForChannel(lane, key, model)) return false;
  const modelFlags = {
    gemini: {
      "gemini-3.5-flash-lite": "GEMINI_MODEL_GEMINI_35_FLASH_LITE_FREE_CONFIRMED",
      "gemini-3.8-flash": "GEMINI_MODEL_GEMINI_38_FLASH_FREE_CONFIRMED",
      "gemini-4-hydrogen": "GEMINI_MODEL_GEMINI_4_HYDROGEN_FREE_CONFIRMED"
    },
    zai: {
      "glm-4.7-flash": "ZAI_MODEL_GLM_47_FLASH_FREE_CONFIRMED",
      "glm-4.5-flash": "ZAI_MODEL_GLM_45_FLASH_FREE_CONFIRMED",
      "glm-4.6v-flash": "ZAI_MODEL_GLM_46V_FLASH_FREE_CONFIRMED"
    },
    openrouter: { "z-ai/glm-5.3:free": "OPENROUTER_MODEL_GLM_53_FREE_CONFIRMED", "nvidia/nemotron-3-ultra-550b-a55b:free": "OPENROUTER_MODEL_NEMOTRON_3_ULTRA_FREE_CONFIRMED" }
  };
  const flag = modelFlags[key]?.[String(model || "")];
  const confirmed = key === "openrouter" ? openRouterPolicyValue(env, flag) : env[flag];
  return Boolean(flag && confirmed === "true");
}

export function modelAllowedForChannel(channel, provider, model) {
  const lane = normalizeExecutionChannel(channel);
  const expected = channelModel(channel, provider);
  const value = String(model || "").trim();
  if (!expected || !value) return false;
  if (provider === "gemini") {
    return value === expected;
  }
  if (provider === "zai") {
    return value === expected;
  }
  if (provider === "openrouter") return lane === "standard" ? value === "z-ai/glm-5.3:free" : value === "nvidia/nemotron-3-ultra-550b-a55b:free";
  return false;
}

export function buildGeminiModelTestOptions(env) {
  return [
    { model: "gemini-3.5-flash-lite", channel: "standard" },
    { model: "gemini-3.8-flash", channel: "advanced" }
  ].map(option => {
    const configured = providerCredentialIsPresent(env, "gemini");
    const freeOnly = providerBillingIsFree(env, "gemini");
    const allowed = modelAllowedForChannel(option.channel, "gemini", option.model);
    const freeQuotaConfirmed = modelFreeQuotaIsConfirmed(env, "gemini", option.channel, option.model);
    const eligible = configured && freeOnly && allowed && freeQuotaConfirmed;
    const blockedReason = !configured ? "GEMINI_API_KEY_MISSING"
      : !freeOnly ? "GEMINI_FREE_ONLY_POLICY_NOT_CONFIRMED"
      : !allowed ? "MODEL_NOT_ALLOWED_FOR_CHANNEL"
      : !freeQuotaConfirmed ? "MODEL_FREE_QUOTA_NOT_CONFIRMED"
      : null;
    return { ...option, free_quota_confirmed: freeQuotaConfirmed, eligible, blocked_reason: blockedReason };
  });
}

export function providerCredentialIsPresent(env, provider) {
  if (provider === "gemini") return Boolean(env.GEMINI_API_KEY);
  if (provider === "zai") return Boolean(env.ZAI_API_KEY);
  if (provider === "openrouter") return Boolean(env.OPENROUTER_API_KEY);
  return false;
}

export function eligibleProviders(env, channel, registry, modelResolver) {
  return Object.keys(registry).filter(provider => {
    const config = registry[provider];
    const model = typeof modelResolver === "function" ? modelResolver(provider, channel) : channelModel(channel, provider);
    return providerCredentialIsPresent(env, provider)
      && providerBillingIsFree(env, provider)
      && modelAllowedForChannel(channel, provider, model)
      && modelFreeQuotaIsConfirmed(env, provider, channel, model)
      && modelDataPolicyIsAllowed(env, provider, channel, model)
      && Boolean(config);
  });
}

export function providerFallbackOrder(requested) {
  const provider = String(requested || "").trim().toLowerCase();
  if (provider === "gemini") return ["zai", "openrouter"];
  if (provider === "zai") return ["gemini", "openrouter"];
  if (provider === "openrouter") return ["gemini", "zai"];
  return ["zai", "openrouter", "gemini"];
}

export function filterChannelTools(tools, agentCode, channel, env) {
  const code = String(agentCode || "").trim().toUpperCase();
  const normalized = normalizeExecutionChannel(channel);
  if (!normalized || !AGENT_CAPABILITY_MATRIX[code]?.includes(normalized)) return [];
  return (tools || []).filter(tool => {
    const key = String(tool.tool_key || "");
    if (UNIMPLEMENTED_TOOLS.has(key)) return false; // Not exposed until a real handler and storage path exist.
    if (!TOOL_AGENT_ALLOWLIST[key]?.includes(code)) return false;
    if (!TOOL_CHANNEL_ALLOWLIST[key]?.includes(normalized)) return false;
    if (["image.generate", "audio.transcribe", "audio.synthesize", "media.inspect"].includes(key) && !isBackblazeB2Active(env)) return false;
    if (key === "media.inspect" && !mediaCapabilityStatus(env, "vision").enabled) return false;
    if (key === "audio.transcribe" && !mediaCapabilityStatus(env, "transcription").enabled) return false;
    if (key === "audio.synthesize" && !mediaCapabilityStatus(env, "synthesis").enabled) return false;
    return true;
  });
}

export function buildChannelContract(channel, agentCode) {
  const policy = channelPolicy(channel);
  const code = String(agentCode || "").trim().toUpperCase();
  if (!AGENT_CAPABILITY_MATRIX[code]?.includes(policy.id)) {
    throw new Error("AGENT_CHANNEL_NOT_AUTHORIZED: " + code + ":" + policy.id);
  }
  return [
    "NAVE-MÃE PECHOTY — CANAL " + policy.label,
    "FINALIDADE: " + policy.purpose,
    "AGENTE: " + code,
    "LIMITE DE ENTRADA: " + policy.maxInputCharacters + " caracteres.",
    "LIMITE DE SAÍDA: " + policy.maxOutputTokens + " tokens.",
    "ISOLAMENTO: utiliza apenas modelos e ferramentas permitidos neste canal.",
    "SAÍDA: entrega concreta, ferramentas executadas com evidência, estado real e limitações.",
    "PROIBIÇÃO: não declarar execução, ficheiros, pesquisas, imagens, áudio ou publicação que não tenham sido efectivamente produzidos."
  ].join("\n");
}

export function validateChannelInput(channel, prompt) {
  const policy = channelPolicy(channel);
  const size = Array.from(String(prompt || "")).length;
  if (size > policy.maxInputCharacters) {
    throw new Error("CHANNEL_INPUT_LIMIT_EXCEEDED:" + policy.id + ":" + size + ":" + policy.maxInputCharacters);
  }
  return { channel: policy.id, input_characters: size, max_input_characters: policy.maxInputCharacters };
}

export function describeMothershipStatus(env, registry, modelResolver, openrouterQuota = null) {
  return {
    name: "PECHOTY MOTHERSHIP CORE",
    mode: "serverless_control_plane",
    storage: "shared_d1",
    channels: Object.values(CHANNEL_POLICIES).map(policy => ({
      id: policy.id,
      label: policy.label,
      purpose: policy.purpose,
      max_input_characters: policy.maxInputCharacters,
      max_output_tokens: policy.maxOutputTokens,
      models: Object.keys(registry).map(provider => {
        const model = typeof modelResolver === "function" ? modelResolver(provider, policy.id) : channelModel(policy.id, provider);
        const credentialConfigured = providerCredentialIsPresent(env, provider);
        const freeOnlyConfirmed = providerBillingIsFree(env, provider);
        const freePriceConfirmed = modelFreeQuotaIsConfirmed(env, provider, policy.id, model);
        const dataPolicyAllowed = modelDataPolicyIsAllowed(env, provider, policy.id, model);
        const accountQuotaStatus = provider === "openrouter"
          ? String(openrouterQuota?.status || "not_checked")
          : "not_applicable";
        const accountQuotaReady = provider !== "openrouter"
          || (accountQuotaStatus === "available" && Number(openrouterQuota?.remaining || 0) > 0);
        const eligible = credentialConfigured && freeOnlyConfirmed && freePriceConfirmed && dataPolicyAllowed && accountQuotaReady;
        const blockedReason = !credentialConfigured ? "CREDENTIAL_MISSING"
          : !freeOnlyConfirmed ? "PROVIDER_FREE_ONLY_POLICY_NOT_CONFIRMED"
          : !freePriceConfirmed ? "MODEL_FREE_PRICE_NOT_CONFIRMED"
          : !dataPolicyAllowed ? "MODEL_DATA_POLICY_NOT_ACCEPTED"
          : !accountQuotaReady ? (accountQuotaStatus === "available" ? "OPENROUTER_FREE_DAILY_QUOTA_EXHAUSTED" : "OPENROUTER_ACCOUNT_QUOTA_NOT_CONFIRMED")
          : null;
        return {
          provider,
          model,
          credential_configured: credentialConfigured,
          free_only_confirmed: freeOnlyConfirmed,
          free_price_confirmed: freePriceConfirmed,
          data_policy_allowed: dataPolicyAllowed,
          account_quota_status: accountQuotaStatus,
          account_requests_used: provider === "openrouter" && accountQuotaStatus === "available" ? Number(openrouterQuota.used) : null,
          account_requests_limit: provider === "openrouter" && accountQuotaStatus === "available" ? Number(openrouterQuota.limit) : null,
          account_requests_remaining: provider === "openrouter" && accountQuotaStatus === "available" ? Number(openrouterQuota.remaining) : null,
          eligible,
          blocked_reason: blockedReason
        };
      })
    })),
    media_storage: mediaStorageConfigured(env) ? "configured" : "not_configured",
    media_capabilities: {
      image_generation: mediaCapabilityStatus(env, "image"),
      vision_analysis: mediaCapabilityStatus(env, "vision"),
      audio_transcription: mediaCapabilityStatus(env, "transcription"),
      audio_synthesis: mediaCapabilityStatus(env, "synthesis")
    },
    media_storage_free_tier: isBackblazeB2Active(env),
    paid_fallback: false
  };
}

