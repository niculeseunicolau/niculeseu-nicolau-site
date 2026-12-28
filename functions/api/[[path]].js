const CANONICAL_WORKER_ORIGIN = "https://niculeseu-nicolau-site.pages.dev";
const API_WORKER_ORIGIN = "https://niculeseu-company-api.niculeseunicolau.workers.dev";

export async function onRequest({ request, env = {} }) {
  const target = new URL(request.url);
  const pageOrigin = target.origin;
  const origin = request.headers.get("Origin");
  const fetchSite = request.headers.get("Sec-Fetch-Site");
  const isSafeRead = request.method === "GET" || request.method === "HEAD";
  const isWhatsAppWebhook = target.pathname === "/api/webhooks/whatsapp";

  // Browser requests must retain their real origin. The signed WhatsApp webhook
  // is server-to-server and has independent verification-token/HMAC controls.
  // Validate against the actual Pages deployment origin, not a hard-coded
  // pages.dev hostname. This keeps custom domains and branch previews working
  // without weakening the same-origin requirement.
  if (origin && origin !== pageOrigin && !isWhatsAppWebhook) {
    return new Response(JSON.stringify({ error: "ORIGIN_NOT_ALLOWED" }), {
      status: 403,
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
    });
  }
  if (fetchSite && !["same-origin", "none"].includes(fetchSite) && !isWhatsAppWebhook) {
    return new Response(JSON.stringify({ error: "CROSS_SITE_REQUEST_NOT_ALLOWED" }), {
      status: 403,
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
    });
  }
  if (!origin && !isSafeRead && !isWhatsAppWebhook) {
    return new Response(JSON.stringify({ error: "ORIGIN_REQUIRED" }), {
      status: 403,
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
    });
  }

  target.protocol = "https:";
  target.hostname = new URL(API_WORKER_ORIGIN).hostname;
  target.port = "";
  const headers = new Headers(request.headers);

  // The Pages Function has already verified the browser's real same-origin
  // request. Forward the canonical origin expected by the main Worker so the
  // Worker can keep its independent origin/CSRF gate without rejecting custom
  // Pages domains or preview hostnames.
  if (!isWhatsAppWebhook && origin) headers.set("Origin", CANONICAL_WORKER_ORIGIN);

  const upstreamRequest = new Request(target.toString(), {
    method: request.method,
    headers,
    body: ["GET", "HEAD"].includes(request.method) ? undefined : request.body,
    ...( ["GET", "HEAD"].includes(request.method) ? {} : { duplex: "half" } ),
    redirect: "manual",
  });

  // A Pages service binding can be configured later without changing the
  // public API contract. Until then, use the canonical main Worker hostname.
  const service = env.PECHOTY_COMPANY_API;
  if (service && typeof service.fetch === "function") return service.fetch(upstreamRequest);
  return fetch(upstreamRequest);
}
