const SITE_ORIGIN = "https://niculeseu-nicolau-site.pages.dev";

export async function onRequest({ request }) {
  const target = new URL(request.url);
  const origin = request.headers.get("Origin");
  const fetchSite = request.headers.get("Sec-Fetch-Site");
  const isSafeRead = request.method === "GET" || request.method === "HEAD";
  const isWhatsAppWebhook = target.pathname === "/api/webhooks/whatsapp";

  // Browser requests must retain their real origin. The signed WhatsApp webhook
  // is server-to-server and has independent verification-token/HMAC controls.
  if (origin && origin !== SITE_ORIGIN && !isWhatsAppWebhook) {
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
  target.hostname = "niculeseu-company-api.niculeseunicolau.workers.dev";
  target.port = "";
  const headers = new Headers(request.headers);
  return fetch(new Request(target.toString(), {
    method: request.method,
    headers,
    body: ["GET", "HEAD"].includes(request.method) ? undefined : request.body,
    redirect: "manual",
  }));
}
