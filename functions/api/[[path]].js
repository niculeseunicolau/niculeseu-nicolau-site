export async function onRequest({ request }) {
  const target = new URL(request.url);
  target.protocol = "https:";
  target.hostname = "niculeseu-company-api.niculeseunicolau.workers.dev";
  target.port = "";
  return fetch(new Request(target.toString(), request));
}
