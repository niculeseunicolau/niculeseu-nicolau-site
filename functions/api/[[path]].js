const CANONICAL_PAGES_ORIGIN = "https://niculeseu-nicolau-site.pages.dev";
const API_WORKER_ORIGIN = "https://niculeseu-company-api.niculeseunicolau.workers.dev";

function getPagesDeploymentEnvironment(env = {}) {
  const branch = String(env.CF_PAGES_BRANCH || "").trim();
  if (branch) return branch === "main" ? "production" : "preview";

  const deploymentUrl = String(env.CF_PAGES_URL || "").trim();
  if (deploymentUrl) {
    try {
      const hostname = new URL(deploymentUrl).hostname;
      return hostname === "niculeseu-nicolau-site.pages.dev" ? "production" : "preview";
    } catch {
      return "unknown";
    }
  }
  return "unknown";
}

function proxyError(status, error, deploymentEnvironment) {
  return new Response(JSON.stringify({ error, deployment_environment: deploymentEnvironment }), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "Retry-After": "300",
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "no-referrer",
      "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
      "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
    },
  });
}

export async function onRequest({ request, env = {} }) {
  const target = new URL(request.url);
  const pageOrigin = target.origin;
  const origin = request.headers.get("Origin");
  const fetchSite = request.headers.get("Sec-Fetch-Site");
  const isSafeRead = request.method === "GET" || request.method === "HEAD";
  const isWhatsAppWebhook = target.pathname === "/api/webhooks/whatsapp";
  const deploymentEnvironment = getPagesDeploymentEnvironment(env);

  if (origin && origin !== pageOrigin && !isWhatsAppWebhook) {
    return proxyError(403, "ORIGIN_NOT_ALLOWED", deploymentEnvironment);
  }
  if (fetchSite && !["same-origin", "none"].includes(fetchSite) && !isWhatsAppWebhook) {
    return proxyError(403, "CROSS_SITE_REQUEST_NOT_ALLOWED", deploymentEnvironment);
  }
  if (!origin && !isSafeRead && !isWhatsAppWebhook) {
    return proxyError(403, "ORIGIN_REQUIRED", deploymentEnvironment);
  }

  const service = env.PECHOTY_COMPANY_API;
  const serviceMode = String(env.PECHOTY_COMPANY_API_ENV || "").trim().toLowerCase();
  if (service && typeof service.fetch === "function" && serviceMode !== deploymentEnvironment) {
    return proxyError(503, "API_SERVICE_BINDING_ENVIRONMENT_MISMATCH", deploymentEnvironment);
  }
  if (deploymentEnvironment === "preview" && !(service && typeof service.fetch === "function" && serviceMode === "preview")) {
    return proxyError(503, "PREVIEW_API_BINDING_REQUIRED", deploymentEnvironment);
  }
  if (deploymentEnvironment !== "production" && deploymentEnvironment !== "preview") {
    return proxyError(503, "PAGES_DEPLOYMENT_ENVIRONMENT_UNKNOWN", deploymentEnvironment);
  }

  target.protocol = "https:";
  target.hostname = new URL(API_WORKER_ORIGIN).hostname;
  target.port = "";
  const headers = new Headers(request.headers);
  if (!isWhatsAppWebhook && origin) headers.set("Origin", CANONICAL_PAGES_ORIGIN);

  const upstreamRequest = new Request(target.toString(), {
    method: request.method,
    headers,
    body: ["GET", "HEAD"].includes(request.method) ? undefined : request.body,
    ...(["GET", "HEAD"].includes(request.method) ? {} : { duplex: "half" }),
    redirect: "manual",
  });

  if (service && typeof service.fetch === "function") return service.fetch(upstreamRequest);
  return fetch(upstreamRequest);
}
