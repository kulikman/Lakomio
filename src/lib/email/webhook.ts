import { createHmac, timingSafeEqual } from "node:crypto";

export interface RusenderWebhookEvent {
  eventId: string;
  trigger: string;
  occurredAt: string;
  payload: {
    emailId: string;
    recipient: { id: string; email: string; type: string };
    reason?: { code?: string; bounceType?: string };
  };
}

const SECRET_BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

export function verifyRusenderSignature(input: {
  rawBody: string;
  webhookId: string | null;
  timestamp: string | null;
  signature: string | null;
  secret: string;
  nowSeconds?: number;
}): boolean {
  const { rawBody, webhookId, timestamp, signature, secret } = input;
  if (!webhookId || !timestamp || !signature || !secret.startsWith("whsec_")) return false;
  if (!/^\d+$/.test(timestamp)) return false;
  const timestampSeconds = Number(timestamp);
  const nowSeconds = input.nowSeconds ?? Math.floor(Date.now() / 1000);
  if (!Number.isFinite(timestampSeconds) || Math.abs(nowSeconds - timestampSeconds) > 300) {
    return false;
  }
  const encodedKey = secret.slice("whsec_".length);
  if (!encodedKey || !SECRET_BASE64.test(encodedKey)) return false;
  const key = Buffer.from(encodedKey, "base64");
  if (key.length === 0) return false;

  const expected = createHmac("sha256", key)
    .update(`${webhookId}.${timestamp}.${rawBody}`)
    .digest("base64");
  const expectedBuffer = Buffer.from(expected);
  for (const token of signature.split(" ")) {
    if (!token.startsWith("v1,")) continue;
    const candidate = Buffer.from(token.slice("v1,".length));
    if (candidate.length !== expectedBuffer.length) continue;
    if (timingSafeEqual(candidate, expectedBuffer)) return true;
  }
  return false;
}

export function parseRusenderWebhook(rawBody: string): RusenderWebhookEvent[] | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object") return null;
  const body = parsed as Record<string, unknown>;
  if (!Array.isArray(body.events) || typeof body.count !== "number") return null;
  if (body.count <= 0 || body.count !== body.events.length) return null;

  const events: RusenderWebhookEvent[] = [];
  for (const item of body.events) {
    if (!item || typeof item !== "object") return null;
    const raw = item as Record<string, unknown>;
    if (
      typeof raw.eventId !== "string" ||
      typeof raw.trigger !== "string" ||
      typeof raw.occurredAt !== "string" ||
      !raw.payload ||
      typeof raw.payload !== "object"
    ) {
      return null;
    }
    const payload = raw.payload as Record<string, unknown>;
    if (
      typeof payload.emailId !== "string" ||
      !payload.recipient ||
      typeof payload.recipient !== "object"
    ) {
      return null;
    }
    const recipient = payload.recipient as Record<string, unknown>;
    if (
      typeof recipient.id !== "string" ||
      typeof recipient.email !== "string" ||
      typeof recipient.type !== "string"
    ) {
      return null;
    }
    const event: RusenderWebhookEvent = {
      eventId: raw.eventId,
      trigger: raw.trigger,
      occurredAt: raw.occurredAt,
      payload: {
        emailId: payload.emailId,
        recipient: { id: recipient.id, email: recipient.email, type: recipient.type },
      },
    };
    if (payload.reason !== undefined) {
      if (!payload.reason || typeof payload.reason !== "object") return null;
      const reason = payload.reason as Record<string, unknown>;
      const cleaned: { code?: string; bounceType?: string } = {};
      if (typeof reason.code === "string") cleaned.code = reason.code;
      if (typeof reason.bounceType === "string") cleaned.bounceType = reason.bounceType;
      event.payload.reason = cleaned;
    }
    events.push(event);
  }
  return events;
}
