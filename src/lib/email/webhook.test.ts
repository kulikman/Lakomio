import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";

import { parseRusenderWebhook, verifyRusenderSignature } from "./webhook";

const SIGNING_SECRET = `whsec_${Buffer.from("test-webhook-secret").toString("base64")}`;
const NOW = 1_769_000_000;
const TIME = "1769000000";
const ID = "msg_1";

function sign(rawBody: string, id = ID, timestamp = TIME, secret = SIGNING_SECRET): string {
  const key = Buffer.from(secret.slice("whsec_".length), "base64");
  return createHmac("sha256", key).update(`${id}.${timestamp}.${rawBody}`).digest("base64");
}

function verify(overrides: Partial<Parameters<typeof verifyRusenderSignature>[0]> = {}) {
  const rawBody = overrides.rawBody ?? '{"events":[]}';
  return verifyRusenderSignature({
    rawBody,
    webhookId: ID,
    timestamp: TIME,
    signature: `v1,${sign(rawBody)}`,
    secret: SIGNING_SECRET,
    nowSeconds: NOW,
    ...overrides,
  });
}

describe("verifyRusenderSignature()", () => {
  it("accepts a valid signature and rejects changed bytes", () => {
    const original = '{"events":[]}';
    expect(verify()).toBe(true);
    expect(verify({ rawBody: '{"events": []}', signature: `v1,${sign(original)}` })).toBe(false);
    expect(verify({ secret: `whsec_${Buffer.from("other").toString("base64")}` })).toBe(false);
  });

  it("accepts any matching signature in a space-separated header", () => {
    const rawBody = '{"events":[]}';
    const valid = sign(rawBody);
    expect(verify({ rawBody, signature: `v1,invalid v1,${valid}` })).toBe(true);
    expect(verify({ rawBody, signature: "v1,invalid v1,also-invalid" })).toBe(false);
  });

  it("enforces the five minute timestamp window", () => {
    const rawBody = '{"events":[]}';
    const atBoundary = String(NOW - 300);
    const expired = String(NOW - 301);
    expect(
      verify({ rawBody, timestamp: atBoundary, signature: `v1,${sign(rawBody, ID, atBoundary)}` })
    ).toBe(true);
    expect(
      verify({ rawBody, timestamp: expired, signature: `v1,${sign(rawBody, ID, expired)}` })
    ).toBe(false);
    const future = String(NOW + 301);
    expect(
      verify({ rawBody, timestamp: future, signature: `v1,${sign(rawBody, ID, future)}` })
    ).toBe(false);
  });

  it("rejects missing headers and malformed secrets", () => {
    expect(verify({ webhookId: null })).toBe(false);
    expect(verify({ timestamp: null })).toBe(false);
    expect(verify({ signature: null })).toBe(false);
    expect(verify({ timestamp: "not-a-number" })).toBe(false);
    expect(verify({ secret: "plain-secret" })).toBe(false);
    expect(verify({ secret: "whsec_%%%" })).toBe(false);
    expect(verify({ signature: "invalid" })).toBe(false);
  });
});

describe("parseRusenderWebhook()", () => {
  const event = {
    eventId: "evt-1",
    trigger: "email.bounced",
    occurredAt: "2026-12-29T10:15:05.020Z",
    payload: {
      emailId: "email-1",
      recipient: { id: "recipient-1", email: "client@example.com", type: "to" },
      reason: { code: "DELIVERY_MAILBOX_NOT_FOUND", bounceType: "permanent" },
    },
  };

  it("parses valid batched events", () => {
    expect(parseRusenderWebhook(JSON.stringify({ count: 1, events: [event] }))).toEqual([event]);
    expect(
      parseRusenderWebhook(
        JSON.stringify({
          count: 2,
          events: [event, { ...event, eventId: "evt-2", trigger: "email.delivered" }],
        })
      )
    ).toHaveLength(2);
  });

  it("rejects invalid payloads", () => {
    expect(parseRusenderWebhook("not json")).toBeNull();
    expect(parseRusenderWebhook("{}")).toBeNull();
    expect(parseRusenderWebhook(JSON.stringify({ count: 0, events: [] }))).toBeNull();
    expect(parseRusenderWebhook(JSON.stringify({ count: 2, events: [event] }))).toBeNull();
    expect(
      parseRusenderWebhook(JSON.stringify({ count: 1, events: [{ ...event, payload: {} }] }))
    ).toBeNull();
    expect(
      parseRusenderWebhook(JSON.stringify({ count: 1, events: [event] }))?.[0]?.payload.reason
        ?.bounceType
    ).toBe("permanent");
  });

  it("accepts surrounded events without reason", () => {
    const suppressed = {
      eventId: "evt-3",
      trigger: "email.suppressed",
      occurredAt: "2026-12-29T10:15:00.000Z",
      payload: {
        emailId: "email-3",
        recipient: { id: "recipient-3", email: "client@example.com", type: "to" },
        reason: { code: "RECIPIENT_UNSUBSCRIBED" },
      },
    };
    const parsed = parseRusenderWebhook(JSON.stringify({ count: 1, events: [suppressed] }));
    expect(parsed?.[0]?.trigger).toBe("email.suppressed");
  });
});
