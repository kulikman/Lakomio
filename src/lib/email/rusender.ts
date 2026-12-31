import type { EmailEnv } from "@/lib/env";
import type { EmailMessage, EmailSendOutcome, EmailTransport } from "./types";

export function buildRusenderBody(
  message: EmailMessage,
  env: Pick<EmailEnv, "fromEmail" | "fromName" | "replyToEmail" | "replyToName" | "sendingKeyId">
): string {
  const data: Record<string, unknown> = {
    from: { email: env.fromEmail, name: env.fromName },
    to: message.to.name
      ? { email: message.to.email, name: message.to.name }
      : { email: message.to.email },
    subject: message.subject,
    html: message.html,
    replyTo: env.replyToName
      ? { email: env.replyToEmail, name: env.replyToName }
      : { email: env.replyToEmail },
  };
  if (message.headers && Object.keys(message.headers).length > 0) data.headers = message.headers;
  if (env.sendingKeyId !== null) data.keyId = env.sendingKeyId;
  return JSON.stringify({ data });
}

function parseRetryAfter(headers: Headers, fallback: number): number {
  const raw = headers.get("Retry-After");
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

function parseQuota(headers: Headers): number | null {
  const raw = headers.get("X-Quota-Remaining");
  if (!raw) return null;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) ? parsed : null;
}

function errorCode(body: unknown, status: number): string {
  if (
    body &&
    typeof body === "object" &&
    "error" in body &&
    body.error &&
    typeof body.error === "object" &&
    "code" in body.error &&
    typeof body.error.code === "string"
  ) {
    return body.error.code;
  }
  return `HTTP_${status}`;
}

function classifyHttpError(status: number, code: string, headers: Headers): EmailSendOutcome {
  if (status === 402) {
    return { kind: "retry", code, retryAfterSeconds: 3600, haltBatch: true };
  }
  if (status === 429) {
    return {
      kind: "retry",
      code,
      retryAfterSeconds: parseRetryAfter(headers, 60),
      haltBatch: true,
    };
  }
  if (status >= 500) {
    return { kind: "retry", code, retryAfterSeconds: 60, haltBatch: false };
  }
  if (status === 409) {
    if (code === "REQUEST_ALREADY_IN_PROGRESS") {
      return {
        kind: "retry",
        code,
        retryAfterSeconds: parseRetryAfter(headers, 30),
        haltBatch: false,
      };
    }
    return { kind: "failed", code, haltBatch: true };
  }
  if (status === 401 || status === 403 || status === 404) {
    return { kind: "failed", code, haltBatch: true };
  }
  if (status === 422) {
    if (code === "RECIPIENT_SUPPRESSED" || code === "RECIPIENT_BOUNCED") {
      return { kind: "suppressed", code };
    }
    if (
      code === "SENDING_KEY_NOT_ACTIVE" ||
      code === "SENDING_KEY_DEFAULT_NOT_CONFIGURED" ||
      code === "SENDING_KEY_DOMAIN_NOT_VERIFIED" ||
      code === "SENDER_DOMAIN_MISMATCH" ||
      code === "SENDER_DOMAIN_BLOCKED"
    ) {
      return { kind: "failed", code, haltBatch: true };
    }
    return { kind: "failed", code, haltBatch: false };
  }
  if (status === 400) {
    return { kind: "failed", code, haltBatch: true };
  }
  if (status === 413) {
    return { kind: "failed", code, haltBatch: false };
  }
  return { kind: "failed", code, haltBatch: false };
}

export function createRusenderTransport(options: {
  env: EmailEnv;
  fetchImpl?: typeof fetch;
}): EmailTransport {
  const fetchImpl = options.fetchImpl ?? fetch;
  const { env } = options;
  return {
    async send({ idempotencyKey, body }): Promise<EmailSendOutcome> {
      let response: Response;
      try {
        response = await fetchImpl(`${env.apiUrl}/emails`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${env.apiToken}`,
            "Content-Type": "application/json",
            "Idempotency-Key": idempotencyKey,
          },
          body,
          signal: AbortSignal.timeout(env.timeoutMs),
        });
      } catch (error) {
        const name = error instanceof Error ? error.name : "";
        if (name === "TimeoutError" || name === "AbortError") {
          return { kind: "retry", code: "TIMEOUT", retryAfterSeconds: 60, haltBatch: false };
        }
        return { kind: "retry", code: "NETWORK", retryAfterSeconds: 60, haltBatch: false };
      }

      const payload: unknown = await response.json().catch(() => null);
      if (response.status === 202) {
        if (
          payload &&
          typeof payload === "object" &&
          "data" in payload &&
          payload.data &&
          typeof payload.data === "object" &&
          "id" in payload.data &&
          typeof payload.data.id === "string" &&
          payload.data.id.length > 0
        ) {
          const data = payload.data as { id: string; recipients?: Array<{ id?: string }> };
          const recipientId =
            Array.isArray(data.recipients) && typeof data.recipients[0]?.id === "string"
              ? data.recipients[0].id
              : null;
          return {
            kind: "accepted",
            providerEmailId: data.id,
            providerRecipientId: recipientId,
            quotaRemaining: parseQuota(response.headers),
            replayed: response.headers.get("Idempotency-Replayed") === "true",
          };
        }
        return { kind: "failed", code: "UNEXPECTED_RESPONSE", haltBatch: true };
      }
      return classifyHttpError(
        response.status,
        errorCode(payload, response.status),
        response.headers
      );
    },
  };
}
