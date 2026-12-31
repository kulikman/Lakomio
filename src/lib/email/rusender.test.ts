import { afterEach, describe, expect, it, vi } from "vitest";

import type { EmailEnv } from "@/lib/env";
import { buildRusenderBody, createRusenderTransport } from "./rusender";
import type { EmailMessage } from "./types";

const ENV: EmailEnv = {
  apiUrl: "https://api.rusender.ru/api/v1/public",
  apiToken: "test-token",
  sendingKeyId: null,
  fromEmail: "no-reply@lakomio.ru",
  fromName: "Lakomio",
  replyToEmail: "support@lakomio.ru",
  replyToName: "Поддержка Lakomio",
  webhookSecret: "whsec_dGVzdC1zZWNyZXQ=",
  timeoutMs: 10000,
};

const MESSAGE: EmailMessage = {
  to: { email: "client@example.com", name: "Анна" },
  subject: "Ваш заказ подтверждён",
  html: "<p>Привет</p>",
  idempotencyKey: "order:1:confirmed",
  headers: { "X-Lakomio-Template": "B3" },
};

function jsonResponse(status: number, body: unknown, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

const ACCEPTED_BODY = {
  ok: true,
  data: {
    id: "email-1",
    status: "queued",
    recipients: [{ id: "recipient-1", email: "client@example.com", type: "to" }],
  },
};

afterEach(() => vi.restoreAllMocks());

describe("buildRusenderBody()", () => {
  it("builds a deterministic single-recipient html payload", () => {
    const body = buildRusenderBody(MESSAGE, ENV);
    const parsed = JSON.parse(body) as { data: Record<string, unknown> };
    expect(parsed.data).toMatchObject({
      from: { email: "no-reply@lakomio.ru", name: "Lakomio" },
      to: { email: "client@example.com", name: "Анна" },
      subject: "Ваш заказ подтверждён",
      html: "<p>Привет</p>",
      replyTo: { email: "support@lakomio.ru", name: "Поддержка Lakomio" },
      headers: { "X-Lakomio-Template": "B3" },
    });
    expect(parsed.data).not.toHaveProperty("text");
    expect(parsed.data).not.toHaveProperty("keyId");
    expect(buildRusenderBody(MESSAGE, ENV)).toBe(body);
  });

  it("adds keyId when configured and omits optional names", () => {
    const body = buildRusenderBody(
      { ...MESSAGE, to: { email: "client@example.com" } },
      { ...ENV, sendingKeyId: 42, replyToName: null }
    );
    const parsed = JSON.parse(body) as { data: Record<string, unknown> };
    expect(parsed.data.keyId).toBe(42);
    expect(parsed.data.to).toEqual({ email: "client@example.com" });
    expect(parsed.data.replyTo).toEqual({ email: "support@lakomio.ru" });
  });
});

describe("createRusenderTransport()", () => {
  it("sends with exact headers and parses 202", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      jsonResponse(202, ACCEPTED_BODY, {
        "X-Quota-Remaining": "9874",
        "Idempotency-Replayed": "true",
      })
    );
    const transport = createRusenderTransport({ env: ENV, fetchImpl: fetchMock });
    const outcome = await transport.send({
      idempotencyKey: MESSAGE.idempotencyKey,
      body: buildRusenderBody(MESSAGE, ENV),
    });
    expect(outcome).toEqual({
      kind: "accepted",
      providerEmailId: "email-1",
      providerRecipientId: "recipient-1",
      quotaRemaining: 9874,
      replayed: true,
    });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.rusender.ru/api/v1/public/emails");
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({
      Authorization: "Bearer test-token",
      "Content-Type": "application/json",
      "Idempotency-Key": "order:1:confirmed",
    });
    const body = JSON.parse(String(init.body)) as { data: { to: unknown; html: string } };
    expect(Array.isArray(body.data.to)).toBe(false);
    expect(body.data).not.toHaveProperty("text");
    expect(body.data.html).toBe("<p>Привет</p>");
  });

  it("does not log tokens or email bodies", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const fetchMock = vi.fn<typeof fetch>(async () => jsonResponse(202, ACCEPTED_BODY));
    await createRusenderTransport({ env: ENV, fetchImpl: fetchMock }).send({
      idempotencyKey: MESSAGE.idempotencyKey,
      body: buildRusenderBody(MESSAGE, ENV),
    });
    expect([log, warn, error].every((spy) => spy.mock.calls.length === 0)).toBe(true);
  });

  it.each([
    [400, { ok: false, error: { code: "BAD_REQUEST" } }, "failed", true, false],
    [413, { ok: false, error: { code: "PAYLOAD_TOO_LARGE" } }, "failed", false, false],
    [401, { ok: false, error: { code: "INVALID_API_TOKEN" } }, "failed", true, false],
    [403, { ok: false, error: { code: "SCOPE_REQUIRED" } }, "failed", true, false],
    [404, { ok: false, error: { code: "SENDING_KEY_NOT_FOUND" } }, "failed", true, false],
    [
      409,
      { ok: false, error: { code: "IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD" } },
      "failed",
      true,
      false,
    ],
    [422, { ok: false, error: { code: "SENDING_KEY_NOT_ACTIVE" } }, "failed", true, false],
    [422, { ok: false, error: { code: "CONTENT_SYNTAX_ERROR" } }, "failed", false, false],
  ] as const)("classifies permanent error %s %s", async (status, body, kind, haltBatch, _retry) => {
    const transport = createRusenderTransport({
      env: ENV,
      fetchImpl: async () => jsonResponse(status, body),
    });
    const outcome = await transport.send({
      idempotencyKey: MESSAGE.idempotencyKey,
      body: buildRusenderBody(MESSAGE, ENV),
    });
    expect(outcome.kind).toBe(kind);
    if (outcome.kind === "failed") expect(outcome.haltBatch).toBe(haltBatch);
  });

  it.each([
    [422, { ok: false, error: { code: "RECIPIENT_SUPPRESSED" } }],
    [422, { ok: false, error: { code: "RECIPIENT_BOUNCED" } }],
  ])("marks %s %s as suppressed", async (status, body) => {
    const transport = createRusenderTransport({
      env: ENV,
      fetchImpl: async () => jsonResponse(status, body),
    });
    const outcome = await transport.send({
      idempotencyKey: MESSAGE.idempotencyKey,
      body: buildRusenderBody(MESSAGE, ENV),
    });
    expect(outcome).toEqual({ kind: "suppressed", code: expect.any(String) });
  });

  it("retries 402 with a long pause and halts the batch", async () => {
    const outcome = await createRusenderTransport({
      env: ENV,
      fetchImpl: async () => jsonResponse(402, { ok: false, error: { code: "PAYMENT_REQUIRED" } }),
    }).send({ idempotencyKey: MESSAGE.idempotencyKey, body: buildRusenderBody(MESSAGE, ENV) });
    expect(outcome).toEqual({
      kind: "retry",
      code: "PAYMENT_REQUIRED",
      retryAfterSeconds: 3600,
      haltBatch: true,
    });
  });

  it("retries 409 in-progress using Retry-After", async () => {
    const outcome = await createRusenderTransport({
      env: ENV,
      fetchImpl: async () =>
        jsonResponse(
          409,
          { ok: false, error: { code: "REQUEST_ALREADY_IN_PROGRESS" } },
          { "Retry-After": "45" }
        ),
    }).send({ idempotencyKey: MESSAGE.idempotencyKey, body: buildRusenderBody(MESSAGE, ENV) });
    expect(outcome).toEqual({
      kind: "retry",
      code: "REQUEST_ALREADY_IN_PROGRESS",
      retryAfterSeconds: 45,
      haltBatch: false,
    });
  });

  it("retries 429 with Retry-After and halts the batch", async () => {
    const outcome = await createRusenderTransport({
      env: ENV,
      fetchImpl: async () =>
        jsonResponse(
          429,
          { ok: false, error: { code: "RATE_LIMIT_EXCEEDED" } },
          { "Retry-After": "30" }
        ),
    }).send({ idempotencyKey: MESSAGE.idempotencyKey, body: buildRusenderBody(MESSAGE, ENV) });
    expect(outcome).toEqual({
      kind: "retry",
      code: "RATE_LIMIT_EXCEEDED",
      retryAfterSeconds: 30,
      haltBatch: true,
    });
  });

  it.each([500, 503])("retries server error %s without halting", async (status) => {
    const outcome = await createRusenderTransport({
      env: ENV,
      fetchImpl: async () => jsonResponse(status, { ok: false, error: { code: "X" } }),
    }).send({ idempotencyKey: MESSAGE.idempotencyKey, body: buildRusenderBody(MESSAGE, ENV) });
    expect(outcome).toMatchObject({ kind: "retry", haltBatch: false });
  });

  it("retries network and timeout errors", async () => {
    const network = await createRusenderTransport({
      env: ENV,
      fetchImpl: async () => {
        throw new Error("socket closed");
      },
    }).send({ idempotencyKey: MESSAGE.idempotencyKey, body: buildRusenderBody(MESSAGE, ENV) });
    expect(network).toMatchObject({ kind: "retry", code: "NETWORK", haltBatch: false });

    const timeout = await createRusenderTransport({
      env: ENV,
      fetchImpl: async () => {
        throw new DOMException("timeout", "TimeoutError");
      },
    }).send({ idempotencyKey: MESSAGE.idempotencyKey, body: buildRusenderBody(MESSAGE, ENV) });
    expect(timeout).toMatchObject({ kind: "retry", code: "TIMEOUT", haltBatch: false });
  });

  it("treats malformed 202 as failed", async () => {
    const outcome = await createRusenderTransport({
      env: ENV,
      fetchImpl: async () => jsonResponse(202, { ok: true, data: { status: "queued" } }),
    }).send({ idempotencyKey: MESSAGE.idempotencyKey, body: buildRusenderBody(MESSAGE, ENV) });
    expect(outcome).toEqual({
      kind: "failed",
      code: "UNEXPECTED_RESPONSE",
      haltBatch: true,
    });
  });
});
