export async function onRequest({ request }) {
  const target = new URL(request.url);
  target.protocol = "https:";
  target.hostname = "niculeseu-company-api.niculeseunicolau.workers.dev";
  target.port = "";
  const headers = new Headers(request.headers);
  if (!headers.has("Origin")) headers.set("Origin", "https://niculeseu-nicolau-site.pages.dev");
  return fetch(new Request(target.toString(), { method: request.method, headers, body: ["GET", "HEAD"].includes(request.method) ? undefined : request.body, redirect: "manual" }));
}
