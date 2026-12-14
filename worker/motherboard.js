const MODEL_CATALOG = Object.freeze({
  gemini: Object.freeze({
    credential: "GEMINI_API_KEY",
    freeQuotaFlag: "GEMINI_FREE_QUOTA_CONFIRMED",
    allowedModels: Object.freeze(["gemini-3.5-flash-lite", "gemini-3.8-flash"]),
    publicDataOnly: true
  }),
  groq: Object.freeze({
    credential: "GROQ_API_KEY",
    freeQuotaFlag: "GROQ_FREE_QUOTA_CONFIRMED",
    allowedModels: Object.freeze(["openai/gpt-oss-20b"]),
    publicDataOnly: true
  }),
  workers_ai: Object.freeze({
    binding: "AI",
    freeQuotaFlag: "WORKERS_AI_FREE_QUOTA_CONFIRMED",
    accountPlanFlag: "WORKERS_FREE_PLAN_CONFIRMED",
    allowedModels: Object.freeze([
      "@cf/zai-org/glm-4.7-flash",
      "@cf/black-forest-labs/flux-1-schnell",
      "@cf/openai/whisper"
    ]),
    textModels: Object.freeze(["@cf/zai-org/glm-4.7-flash"]),
    zeroRetentionModels: Object.freeze([
      "@cf/zai-org/glm-4.7-flash",
      "@cf/black-forest-labs/flux-1-schnell",
      "@cf/openai/whisper"
    ])
  })
});

const CHANNEL_DEFAULTS = Object.freeze({
  standard: Object.freeze({ label: "Standard", maxPromptChars: 24000, maxOutputTokens: 2400, dailyRequests: 40 }),
  advanced: Object.freeze({ label: "Advanced", maxPromptChars: 48000, maxOutputTokens: 4800, dailyRequests: 16 })
});

const AGENT_CHANNELS = Object.freeze({
  MOTHER: "advanced",
  ANALYST: "advanced",
  MARKETING: "advanced",
  PRODUCER: "advanced",
  SALES: "advanced",
  OPERATIONS: "advanced",
  ADMIN: "standard",
  COMMUNITY: "standard",
  CREATOR: "standard",
  RESEARCH: "standard",
  SCOUT: "standard",
  SUPPORT: "standard"
});

function isEnabled(value) {
  return String(value || "").trim().toLowerCase() === "true";
}

export function getAgentMotherboardChannel(code) {
  return AGENT_CHANNELS[String(code || "").toUpperCase()] || "standard";
}

export function getMotherboardModelCatalog() {
  return Object.entries(MODEL_CATALOG).flatMap(([provider, config]) =>
    config.allowedModels.map(modelId => ({
      provider,
      model_id: modelId,
      zero_data_retention: Boolean(config.zeroRetentionModels?.includes(modelId)),
      free_quota_flag: config.freeQuotaFlag,
      account_plan_flag: config.accountPlanFlag || null
    }))
  );
}

export function isMotherboardProviderReady(env, provider, modelId, dataClass = "internal") {
  const config = MODEL_CATALOG[provider];
  if (!config || !config.allowedModels.includes(modelId)) return false;
  if (provider === "workers_ai") {
    if (!config.textModels?.includes(modelId)) return false;
    if (!env[config.binding] || !isEnabled(env[config.freeQuotaFlag]) || !isEnabled(env[config.accountPlanFlag])) return false;
    if (dataClass !== "public" && !config.zeroRetentionModels?.includes(modelId)) return false;
    return true;
  }
  if (!env[config.credential] || !isEnabled(env[config.freeQuotaFlag])) return false;
  return config.publicDataOnly ? dataClass === "public" : true;
}

export async function resolveMotherboardRoute(env, options = {}) {
  const channel = options.channel || "standard";
  const dataClass = options.dataClass || "internal";
  const defaults = CHANNEL_DEFAULTS[channel];
  if (!defaults) return { status: "blocked", reason: "MOTHERBOARD_CHANNEL_UNKNOWN", channel };
  if (!["public", "internal", "confidential"].includes(dataClass)) {
    return { status: "blocked", reason: "MOTHERBOARD_DATA_CLASSIFICATION_INVALID", channel, data_classification: dataClass };
  }

  const result = await env.DB.prepare(
    "SELECT route_key,channel_key,provider,model_id,priority,enabled " +
    "FROM motherboard_model_routes WHERE channel_key=? AND enabled=1 ORDER BY priority ASC,route_key ASC"
  ).bind(channel).all();

  const eligible = (result.results || []).filter(route =>
    Number(route.enabled) === 1 &&
    isMotherboardProviderReady(env, route.provider, route.model_id, dataClass)
  );

  if (options.preferredProvider) {
    const preferredIndex = eligible.findIndex(route => route.provider === options.preferredProvider);
    if (preferredIndex < 0) {
      return {
        status: "blocked",
        channel,
        data_classification: dataClass,
        reason: "MOTHERBOARD_PREFERRED_PROVIDER_NOT_ELIGIBLE",
        preferred_provider: options.preferredProvider,
        candidates_checked: (result.results || []).length
      };
    }
    const [preferred] = eligible.splice(preferredIndex, 1);
    eligible.unshift(preferred);
  }

  if (!eligible.length) {
    return {
      status: "blocked",
      channel,
      data_classification: dataClass,
      reason: "MOTHERBOARD_NO_VERIFIED_FREE_MODEL",
      candidates_checked: (result.results || []).length
    };
  }

  return {
    status: "ready",
    channel,
    data_classification: dataClass,
    primary: eligible[0],
    fallbacks: eligible.slice(1),
    max_prompt_chars: defaults.maxPromptChars,
    max_output_tokens: defaults.maxOutputTokens
  };
}

export async function reserveMotherboardRequest(env, route, promptChars) {
  const channel = CHANNEL_DEFAULTS[route.channel_key];
  if (!channel) throw new Error("MOTHERBOARD_CHANNEL_UNKNOWN");
  const configured = Number(env["MOTHERBOARD_" + route.channel_key.toUpperCase() + "_DAILY_LIMIT"]);
  const dailyLimit = Number.isSafeInteger(configured) && configured > 0
    ? Math.min(configured, 500)
    : channel.dailyRequests;
  const usageDate = new Date().toISOString().slice(0, 10);

  const result = await env.DB.prepare(
    "INSERT INTO motherboard_daily_usage(usage_date,provider,model_id,channel_key,requests_reserved,input_characters) " +
    "VALUES(?,?,?,?,1,?) ON CONFLICT(usage_date,provider,model_id,channel_key) DO UPDATE SET " +
    "requests_reserved=requests_reserved+1,input_characters=input_characters+excluded.input_characters," +
    "updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE requests_reserved < ?"
  ).bind(
    usageDate,
    route.provider,
    route.model_id || "unspecified",
    route.channel_key,
    Math.max(0, Number(promptChars) || 0),
    dailyLimit
  ).run();

  if (Number(result.meta?.changes || 0) !== 1) {
    throw new Error("MOTHERBOARD_DAILY_PROVIDER_LIMIT_REACHED");
  }
  return { usage_date: usageDate, daily_limit: dailyLimit };
}

export async function settleMotherboardRequest(env, route, reservation, outputChars, success) {
  if (!reservation) return;
  await env.DB.prepare(
    "UPDATE motherboard_daily_usage SET requests_completed=requests_completed+?," +
    "output_characters=output_characters+?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') " +
    "WHERE usage_date=? AND provider=? AND model_id=? AND channel_key=?"
  ).bind(
    success ? 1 : 0,
    Math.max(0, Number(outputChars) || 0),
    reservation.usage_date,
    route.provider,
    route.model_id || "unspecified",
    route.channel_key
  ).run();
}

export async function getMotherboardSnapshot(env) {
  const [channels, routes, agents, tools, usage] = await Promise.all([
    env.DB.prepare("SELECT channel_key,label,description,max_prompt_chars,max_output_tokens,status FROM motherboard_channels ORDER BY channel_key").all(),
    env.DB.prepare("SELECT route_key,channel_key,provider,model_id,priority,enabled FROM motherboard_model_routes ORDER BY channel_key,priority").all(),
    env.DB.prepare("SELECT code,name,motherboard_lane,status FROM agents ORDER BY code").all(),
    env.DB.prepare("SELECT c.tool_key,c.category,c.description,c.risk_level,c.requires_human_approval,c.enabled,COALESCE(GROUP_CONCAT(CASE WHEN p.permission='allow' AND p.enabled=1 AND a.status='active' THEN a.code END), '') AS granted_agents FROM agent_tool_catalog c LEFT JOIN agent_tool_permissions p ON p.tool_key=c.tool_key LEFT JOIN agents a ON a.id=p.agent_id GROUP BY c.tool_key ORDER BY c.category,c.tool_key").all(),
    env.DB.prepare("SELECT provider,model_id,channel_key,requests_reserved,requests_completed,input_characters,output_characters FROM motherboard_daily_usage WHERE usage_date=date('now') ORDER BY provider,channel_key,model_id").all()
  ]);

  const routeStatus = (routes.results || []).map(route => ({
    ...route,
    configured: Boolean(route.provider === "workers_ai" ? env.AI : env[MODEL_CATALOG[route.provider]?.credential]),
    free_quota_confirmed: isMotherboardProviderReady(env, route.provider, route.model_id, "public") ||
      isMotherboardProviderReady(env, route.provider, route.model_id, "internal"),
    eligible_for_public: isMotherboardProviderReady(env, route.provider, route.model_id, "public"),
    eligible_for_internal: isMotherboardProviderReady(env, route.provider, route.model_id, "internal")
  }));

  return {
    architecture: "single-control-plane-two-isolated-channels",
    channels: channels.results || [],
    routes: routeStatus,
    agents: agents.results || [],
    tools: tools.results || [],
    usage_today: usage.results || [],
    controls: {
      paid_fallback: false,
      credentials_exposed: false,
      workers_free_plan_confirmed: isEnabled(env.WORKERS_FREE_PLAN_CONFIRMED),
      workers_ai_free_quota_confirmed: isEnabled(env.WORKERS_AI_FREE_QUOTA_CONFIRMED),
      image_generation_enabled: isEnabled(env.WORKERS_AI_IMAGE_FREE_QUOTA_CONFIRMED),
      audio_transcription_enabled: isEnabled(env.WORKERS_AI_AUDIO_FREE_QUOTA_CONFIRMED),
      github_pr_execution_enabled: false
    }
  };
}
