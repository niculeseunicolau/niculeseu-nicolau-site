import { mediaStorageConfigured } from "./media-storage.js";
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
      gemini: "gemini-3.8-flash",
      groq: "openai/gpt-oss-20b",
      zai: "glm-4.7-flash",
      workers_ai: "@cf/zai-org/glm-4.7-flash",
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
      gemini: "gemini-4-hydrogen",
      groq: "openai/gpt-oss-120b",
      zai: "glm-4.5-flash",
      workers_ai: "@cf/zai-org/glm-4.7-flash",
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
  "crm.lead.create": ["SALES", "SUPPORT"],
  "crm.lead.read": ["SALES", "ANALYST", "MOTHER"],
  "customer.conversation.read": ["SUPPORT", "MOTHER", "SALES", "COMMUNITY"],
  "document.create": ["MOTHER", "FOUNDER_ADVISOR", "RESEARCH", "ANALYST", "CREATOR", "MARKETING", "SALES", "PRODUCER", "OPERATIONS", "ADMIN", "COMMUNITY", "SUPPORT"],
  "image.generate": ["CREATOR", "MARKETING", "PRODUCER"],
  "audio.transcribe": ["SCOUT", "RESEARCH", "ANALYST", "PRODUCER"],
  "media.prepare_video": ["FOUNDER_ADVISOR", "CREATOR", "PRODUCER"],
  "media.inspect": ["FOUNDER_ADVISOR", "PRODUCER"],
  "repo.read_file": ["MOTHER", "SCOUT", "RESEARCH", "ANALYST", "OPERATIONS", "ADMIN"]
});

const UNIMPLEMENTED_TOOLS = new Set(["image.generate", "audio.transcribe"]);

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
  "crm.lead.create": ["standard", "advanced"],
  "crm.lead.read": ["standard", "advanced"],
  "customer.conversation.read": ["standard", "advanced"],
  "document.create": ["standard", "advanced"],
  "image.generate": ["advanced"],
  "audio.transcribe": ["advanced"],
  "media.prepare_video": ["advanced"],
  "media.inspect": ["standard", "advanced"],
  "repo.read_file": ["standard", "advanced"]
});

const HIGH_COMPLEXITY_PATTERN = /\b(arquitectura|arquitectar|implementar|integra[cç][aã]o|pipeline|sistema|backend|frontend|c[oó]digo|programa[cç][aã]o|depura[cç][aã]o|auditoria t[eé]cnica|an[aá]lise avan[cç]ada|modelo financeiro|produ[cç][aã]o audiovisual|gerar imagem|transcrever [aá]udio|storyboard|v[ií]deo|multi.?etapa|orquestra[cç][aã]o)\b/i;

export function normalizeExecutionChannel(value) {
  const channel = String(value || "").trim().toLowerCase();
  return channel === "standard" || channel === "advanced" ? channel : null;
}

export function resolveExecutionChannel({ requestedChannel, agentCode, modelClass, title, description } = {}) {
  const explicit = normalizeExecutionChannel(requestedChannel);
  const code = String(agentCode || "").trim().toUpperCase();
  if (explicit) {
    if (!AGENT_CAPABILITY_MATRIX[code]?.includes(explicit)) {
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

export function providerBillingIsFree(env, provider) {
  const key = String(provider || "").toLowerCase();
  const flagByProvider = {
    gemini: ["GEMINI_FREE_QUOTA_CONFIRMED", "GEMINI_BILLING_MODE"],
    workers_ai: ["WORKERS_AI_FREE_QUOTA_CONFIRMED", "WORKERS_AI_BILLING_MODE"],
    groq: ["GROQ_FREE_QUOTA_CONFIRMED", "GROQ_BILLING_MODE"],
    zai: ["ZAI_FREE_QUOTA_CONFIRMED", "ZAI_BILLING_MODE"],
     openrouter: ["OPENROUTER_FREE_QUOTA_CONFIRMED", "OPENROUTER_BILLING_MODE"]
  };
  const flags = flagByProvider[key];
  if (!flags || env[flags[0]] !== "true" || env[flags[1]] !== "free") return false;
  if (key === "gemini" && env.GEMINI_FREE_TIER_DATA_POLICY_ACCEPTED !== "true") return false;
  if (key === "workers_ai" && (env.WORKERS_AI_PLAN_FREE_CONFIRMED !== "true" || env.WORKERS_AI_PAID_OVERAGE_DISABLED !== "true")) return false;
  if (key === "groq" && env.GROQ_PAID_OVERAGE_DISABLED !== "true") return false;
   if (key === "openrouter" && env.OPENROUTER_PAID_OVERAGE_DISABLED !== "true") return false;
  return true;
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
    groq: {
      "openai/gpt-oss-20b": "GROQ_MODEL_GPT_OSS_20B_FREE_CONFIRMED",
      "openai/gpt-oss-120b": "GROQ_MODEL_GPT_OSS_120B_FREE_CONFIRMED"
    },
    workers_ai: {
      "@cf/zai-org/glm-4.7-flash": "WORKERS_AI_MODEL_GLM_47_FLASH_FREE_CONFIRMED",
      "@cf/meta/llama-3.3-70b-instruct-fp8-fast": "WORKERS_AI_MODEL_LLAMA_33_70B_FREE_CONFIRMED"
    },
    zai: {
      "glm-4.7-flash": "ZAI_MODEL_GLM_47_FLASH_FREE_CONFIRMED",
      "glm-4.5-flash": "ZAI_MODEL_GLM_45_FLASH_FREE_CONFIRMED",
      "glm-4.6v-flash": "ZAI_MODEL_GLM_46V_FLASH_FREE_CONFIRMED"
    },
    openrouter: { "z-ai/glm-5.3:free": "OPENROUTER_MODEL_GLM_53_FREE_CONFIRMED", "nvidia/nemotron-3-ultra-550b-a55b:free": "OPENROUTER_MODEL_NEMOTRON_3_ULTRA_FREE_CONFIRMED" }
  };
  const flag = modelFlags[key]?.[String(model || "")];
  return Boolean(flag && env[flag] === "true");
}

export function modelAllowedForChannel(channel, provider, model) {
  const lane = normalizeExecutionChannel(channel);
  const expected = channelModel(channel, provider);
  const value = String(model || "").trim();
  if (!expected || !value) return false;
  if (provider === "gemini") {
    return value === expected;
  }
  if (provider === "groq") return value === expected;
  if (provider === "workers_ai") {
    return value === expected || value === "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
  }
  if (provider === "zai") {
    return ["glm-4.7-flash", "glm-4.5-flash"].includes(value);
  }
  if (provider === "openrouter") return lane === "standard" ? value === "z-ai/glm-5.3:free" : value === "nvidia/nemotron-3-ultra-550b-a55b:free";
  return false;
}

export function providerCredentialIsPresent(env, provider) {
  if (provider === "workers_ai") return Boolean(env.AI);
  if (provider === "gemini") return Boolean(env.GEMINI_API_KEY);
  if (provider === "zai") return Boolean(env.ZAI_API_KEY);
  if (provider === "groq") return Boolean(env.GROQ_API_KEY);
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
      && Boolean(config);
  });
}

export function providerFallbackOrder(requested) {
  const provider = String(requested || "").trim().toLowerCase();
  if (provider === "gemini") return ["groq", "zai", "workers_ai", "openrouter"];
  if (provider === "groq") return ["gemini", "zai", "workers_ai", "openrouter"];
  if (provider === "zai") return ["groq", "gemini", "workers_ai", "openrouter"];
  if (provider === "openrouter") return ["groq", "gemini", "zai", "workers_ai"];
  return ["groq", "zai", "gemini", "openrouter"];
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
    if (key === "web.search" && (!env.TAVILY_API_KEY || !tavilyFreeOnlyAllowed(env))) return false;
    if (["image.generate", "audio.transcribe"].includes(key) && !env.MEDIA_BUCKET) return false;
    if (["image.generate", "audio.transcribe"].includes(key)
      && (!env.AI || !providerBillingIsFree(env, "workers_ai")
        || !modelFreeQuotaIsConfirmed(env, "workers_ai", "advanced", channelModel("advanced", "workers_ai")))) return false;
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

export function describeMothershipStatus(env, registry, modelResolver) {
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
      models: Object.keys(registry).map(provider => ({
        provider,
        model: channelModel(policy.id, provider),
        credential_configured: providerCredentialIsPresent(env, provider),
        free_only_confirmed: providerBillingIsFree(env, provider),
        eligible: eligibleProviders(env, policy.id, registry, modelResolver).includes(provider)
      }))
    })),
    media_storage: mediaStorageConfigured(env) ? "configured" : "not_configured",
    media_capabilities: {
      image_generation: mediaCapabilityStatus(env, "image"),
      audio_transcription: mediaCapabilityStatus(env, "transcription")
    },
    paid_fallback: false
  };
}

export function tavilyFreeOnlyAllowed(env = {}) {
  return String(env.TAVILY_FREE_QUOTA_CONFIRMED || "").toLowerCase() === "true"
    && String(env.TAVILY_PAID_OVERAGE_DISABLED || "").toLowerCase() === "true";
}
