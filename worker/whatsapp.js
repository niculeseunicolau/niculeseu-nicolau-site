const encoder = new TextEncoder();

/**
 * Resolve WhatsApp webhook credentials from one JSON secret or legacy
 * individual secrets. Never returns or logs credential material elsewhere.
 */
export function resolveWhatsAppWebhookSecrets(env = {}) {
  let bundled = {};
  const raw = String(env.WHATSAPP_WEBHOOK_SECRETS_JSON || "");
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) bundled = parsed;
    } catch {
      bundled = {};
    }
  }
  const appSecret = String(env.WHATSAPP_APP_SECRET || bundled.app_secret || "");
  const verifyToken = String(env.WHATSAPP_VERIFY_TOKEN || bundled.verify_token || "");
  return { appSecret, verifyToken, configured: Boolean(appSecret && verifyToken) };
}

function constantTimeTextEqual(left, right) {
  const a = String(left || "");
  const b = String(right || "");
  let difference = a.length ^ b.length;
  const length = Math.max(a.length, b.length);
  for (let index = 0; index < length; index += 1) {
    difference |= (a.charCodeAt(index) || 0) ^ (b.charCodeAt(index) || 0);
  }
  return difference === 0;
}

function toHex(bytes) {
  return Array.from(new Uint8Array(bytes), value => value.toString(16).padStart(2, "0")).join("");
}

export async function readWhatsAppRequestBody(request, maxBytes = 1024 * 1024) {
  const limit = Number.isSafeInteger(maxBytes) && maxBytes > 0 ? maxBytes : 1024 * 1024;
  const declared = Number(request?.headers?.get?.("Content-Length") || 0);
  if (Number.isFinite(declared) && declared > limit) return { tooLarge: true, bytes: null };

  const reader = request?.body?.getReader?.();
  if (!reader) {
    const bytes = new Uint8Array(await request.arrayBuffer());
    return bytes.byteLength > limit ? { tooLarge: true, bytes: null } : { tooLarge: false, bytes };
  }

  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      const chunk = value instanceof Uint8Array ? value : new Uint8Array(value);
      total += chunk.byteLength;
      if (total > limit) {
        await reader.cancel("WhatsApp webhook payload exceeds the configured limit").catch(() => {});
        return { tooLarge: true, bytes: null };
      }
      chunks.push(chunk);
    }
  } catch {
    await reader.cancel().catch(() => {});
    throw new Error("WHATSAPP_WEBHOOK_BODY_READ_FAILED");
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { tooLarge: false, bytes };
}

export async function verifyWhatsAppSignature(rawBody, signatureHeader, appSecret) {
  const signature = String(signatureHeader || "").trim();
  const secret = String(appSecret || "");
  if (!secret || !/^sha256=[a-f0-9]{64}$/i.test(signature)) return false;
  try {
    const key = await crypto.subtle.importKey(
      "raw",
      encoder.encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"]
    );
    const bytes = rawBody instanceof Uint8Array ? rawBody : new Uint8Array(rawBody);
    const expected = "sha256=" + toHex(await crypto.subtle.sign("HMAC", key, bytes));
    return constantTimeTextEqual(expected.toLowerCase(), signature.toLowerCase());
  } catch {
    return false;
  }
}

function readInteractiveText(message) {
  const interactive = message?.interactive;
  return String(
    interactive?.button_reply?.title ||
    interactive?.list_reply?.title ||
    message?.button?.text ||
    ""
  ).trim();
}

export function extractWhatsAppInboundMessages(payload) {
  const output = [];
  for (const entry of Array.isArray(payload?.entry) ? payload.entry : []) {
    for (const change of Array.isArray(entry?.changes) ? entry.changes : []) {
      const value = change?.value || {};
      const phoneNumberId = String(value?.metadata?.phone_number_id || "").trim();
      if (!/^\d{5,30}$/.test(phoneNumberId)) continue;
      const contacts = new Map(
        (Array.isArray(value?.contacts) ? value.contacts : []).map(contact => [
          String(contact?.wa_id || ""),
          String(contact?.profile?.name || "").trim().slice(0, 120)
        ])
      );
      for (const message of Array.isArray(value?.messages) ? value.messages : []) {
        const providerMessageId = String(message?.id || "").trim();
        const from = String(message?.from || "").replace(/\D/g, "");
        const type = String(message?.type || "unknown").trim().toLowerCase().slice(0, 32);
        if (!providerMessageId || providerMessageId.length > 256 || !/^\d{6,20}$/.test(from)) continue;
        let content = "";
        if (type === "text") content = String(message?.text?.body || "").trim();
        else if (type === "interactive" || type === "button") content = readInteractiveText(message);
        if (!content) content = "[Mensagem WhatsApp do tipo " + type + " recebida; conteúdo não extraído.]";
        const contentTruncated = content.length > 4000;
        output.push({
          phoneNumberId,
          providerMessageId,
          from,
          customerName: contacts.get(from) || "",
          type,
          content: content.slice(0, 4000),
          contentTruncated
        });
        if (output.length >= 100) return output;
      }
    }
  }
  return output;
}
