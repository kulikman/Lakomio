import { describe, expect, it } from "vitest";

import type { EmailEnv } from "@/lib/env";
import type { EmailOutboxRow, EmailSuppressionReason } from "@/types/database";
import type { EmailSendOutcome, EmailTransport } from "./types";
import {
  MAX_EMAIL_ATTEMPTS,
  outcomeToDb,
  processEmailQueueWith,
  retryDelaySeconds,
  verifyCronAuthorization,
  type EmailQueueRepository,
} from "./queue";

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

function row(overrides: Partial<EmailOutboxRow> = {}): EmailOutboxRow {
  return {
    id: "outbox-1",
    user_id: null,
    template_id: "B3",
    recipient_email: "client@example.com",
    recipient_name: null,
    subject: "Test",
    idempotency_key: "order:1:quoted",
    provider_body: '{"data":{"subject":"Test"}}',
    status: "sending",
    attempts: 1,
    next_attempt_at: new Date(0).toISOString(),
    provider_email_id: null,
    provider_recipient_id: null,
    quota_remaining: null,
    last_error_code: null,
    last_error_at: null,
    created_at: new Date(0).toISOString(),
    updated_at: new Date(0).toISOString(),
    sent_at: null,
    delivered_at: null,
    ...overrides,
  };
}

function fakeRepository(rows: EmailOutboxRow[], suppressed = false) {
  const state = {
    rows,
    suppressed,
    accepted: [] as { id: string; providerEmailId: string }[],
    queued: [] as { id: string; nextAttemptAt: Date; errorCode: string }[],
    failed: [] as { id: string; errorCode: string }[],
    suppressedIds: [] as string[],
    suppressions: [] as { email: string; reason: EmailSuppressionReason }[],
  };
  const repo: EmailQueueRepository = {
    async claim(limit) {
      return state.rows.splice(0, limit);
    },
    async isSuppressed() {
      return state.suppressed;
    },
    async markAccepted(id, outcome) {
      state.accepted.push({ id, providerEmailId: outcome.providerEmailId });
    },
    async markQueued(id, nextAttemptAt, errorCode) {
      state.queued.push({ id, nextAttemptAt, errorCode });
    },
    async markFailed(id, errorCode) {
      state.failed.push({ id, errorCode });
    },
    async markSuppressed(id) {
      state.suppressedIds.push(id);
    },
    async suppress(email, reason) {
      state.suppressions.push({ email, reason });
    },
  };
  return { repo, state };
}

function transportReturning(outcome: EmailSendOutcome, seen: string[] = []): EmailTransport {
  return {
    async send(input) {
      seen.push(`${input.idempotencyKey}|${input.body}`);
      return outcome;
    },
  };
}

describe("retryDelaySeconds()", () => {
  it("grows exponentially and respects Retry-After", () => {
    expect(retryDelaySeconds(1, null)).toBe(60);
    expect(retryDelaySeconds(2, null)).toBe(120);
    expect(retryDelaySeconds(3, null)).toBe(240);
    expect(retryDelaySeconds(4, null)).toBe(480);
    expect(retryDelaySeconds(5, null)).toBe(960);
    expect(retryDelaySeconds(6, null)).toBe(1920);
    expect(retryDelaySeconds(20, null)).toBe(3600);
    expect(retryDelaySeconds(1, 300)).toBe(300);
    expect(retryDelaySeconds(3, 30)).toBe(240);
    expect(retryDelaySeconds(1, -5)).toBe(60);
  });
});

describe("outcomeToDb()", () => {
  const now = new Date("2026-12-29T10:00:00.000Z");

  it("maps retry to queued before the attempt limit and failed after", () => {
    const queued = outcomeToDb(
      { kind: "retry", code: "RATE_LIMIT_EXCEEDED", retryAfterSeconds: 120, haltBatch: true },
      1,
      now
    );
    expect(queued).toEqual({
      status: "queued",
      nextAttemptAt: new Date("2026-12-29T10:02:00.000Z"),
      errorCode: "RATE_LIMIT_EXCEEDED",
      haltBatch: true,
    });
    const failed = outcomeToDb(
      { kind: "retry", code: "NETWORK", retryAfterSeconds: 60, haltBatch: false },
      MAX_EMAIL_ATTEMPTS,
      now
    );
    expect(failed).toEqual({ status: "failed", errorCode: "NETWORK", haltBatch: false });
  });

  it("maps failed, suppressed and accepted", () => {
    expect(outcomeToDb({ kind: "failed", code: "BAD_REQUEST", haltBatch: true }, 1, now)).toEqual({
      status: "failed",
      errorCode: "BAD_REQUEST",
      haltBatch: true,
    });
    expect(outcomeToDb({ kind: "suppressed", code: "RECIPIENT_SUPPRESSED" }, 1, now)).toEqual({
      status: "suppressed",
      errorCode: "RECIPIENT_SUPPRESSED",
      haltBatch: false,
    });
    expect(
      outcomeToDb(
        {
          kind: "accepted",
          providerEmailId: "email-1",
          providerRecipientId: "recipient-1",
          quotaRemaining: 100,
          replayed: false,
        },
        1,
        now
      )
    ).toMatchObject({ status: "accepted", providerEmailId: "email-1", haltBatch: false });
  });
});

describe("processEmailQueueWith()", () => {
  it("sends stored key and body, records accepted", async () => {
    const { repo, state } = fakeRepository([row()]);
    const seen: string[] = [];
    const summary = await processEmailQueueWith({
      env: ENV,
      repository: repo,
      transport: transportReturning(
        {
          kind: "accepted",
          providerEmailId: "email-1",
          providerRecipientId: "recipient-1",
          quotaRemaining: 99,
          replayed: false,
        },
        seen
      ),
      now: () => new Date("2026-12-29T10:00:00.000Z"),
    });
    expect(summary).toMatchObject({
      claimed: 1,
      accepted: 1,
      retried: 0,
      failed: 0,
      halted: false,
    });
    expect(seen).toEqual(['order:1:quoted|{"data":{"subject":"Test"}}']);
    expect(state.accepted).toEqual([{ id: "outbox-1", providerEmailId: "email-1" }]);
  });

  it("requeues with the same body and key on retry", async () => {
    const { repo, state } = fakeRepository([row()]);
    const seen: string[] = [];
    const summary = await processEmailQueueWith({
      env: ENV,
      repository: repo,
      transport: transportReturning(
        { kind: "retry", code: "TIMEOUT", retryAfterSeconds: 60, haltBatch: false },
        seen
      ),
      now: () => new Date("2026-12-29T10:00:00.000Z"),
    });
    expect(summary).toMatchObject({ claimed: 1, retried: 1, halted: false });
    expect(state.queued[0]).toEqual({
      id: "outbox-1",
      nextAttemptAt: new Date("2026-12-29T10:01:00.000Z"),
      errorCode: "TIMEOUT",
    });
    expect(seen[0]).toContain("order:1:quoted");
  });

  it("halts the batch after 402/429 and does not claim more rows", async () => {
    const { repo } = fakeRepository([row(), row({ id: "outbox-2", idempotency_key: "order:2" })]);
    let claimed = 0;
    const base = fakeRepository([]);
    const wrapped: EmailQueueRepository = {
      ...base.repo,
      async claim(limit) {
        claimed += 1;
        return repo.claim(limit);
      },
      isSuppressed: repo.isSuppressed,
      markAccepted: repo.markAccepted,
      markQueued: repo.markQueued,
      markFailed: repo.markFailed,
      markSuppressed: repo.markSuppressed,
      suppress: repo.suppress,
    };
    const summary = await processEmailQueueWith({
      env: ENV,
      repository: wrapped,
      transport: transportReturning({
        kind: "retry",
        code: "PAYMENT_REQUIRED",
        retryAfterSeconds: 3600,
        haltBatch: true,
      }),
    });
    expect(summary).toMatchObject({ claimed: 1, retried: 1, halted: true });
    expect(claimed).toBeLessThanOrEqual(2);
  });

  it("marks failed and suppressed outcomes", async () => {
    const failedRun = fakeRepository([row()]);
    const failedSummary = await processEmailQueueWith({
      env: ENV,
      repository: failedRun.repo,
      transport: transportReturning({ kind: "failed", code: "BAD_REQUEST", haltBatch: false }),
    });
    expect(failedSummary).toMatchObject({ claimed: 1, failed: 1, halted: false });
    expect(failedRun.state.failed[0]).toEqual({ id: "outbox-1", errorCode: "BAD_REQUEST" });

    const suppressedRun = fakeRepository([row()]);
    const suppressedSummary = await processEmailQueueWith({
      env: ENV,
      repository: suppressedRun.repo,
      transport: transportReturning({ kind: "suppressed", code: "RECIPIENT_SUPPRESSED" }),
    });
    expect(suppressedSummary).toMatchObject({ claimed: 1, suppressed: 1 });
    expect(suppressedRun.state.suppressions).toEqual([
      { email: "client@example.com", reason: "suppressed" },
    ]);
    expect(suppressedRun.state.suppressedIds).toEqual(["outbox-1"]);
  });

  it("skips locally suppressed addresses without calling transport", async () => {
    const { repo, state } = fakeRepository([row()]);
    state.suppressed = true;
    const seen: string[] = [];
    const summary = await processEmailQueueWith({
      env: ENV,
      repository: repo,
      transport: transportReturning(
        {
          kind: "accepted",
          providerEmailId: "email-1",
          providerRecipientId: null,
          quotaRemaining: null,
          replayed: false,
        },
        seen
      ),
    });
    expect(summary).toMatchObject({ claimed: 1, suppressed: 1 });
    expect(seen).toEqual([]);
    expect(state.suppressedIds).toEqual(["outbox-1"]);
  });

  it("returns disabled summary when env is null", async () => {
    const { repo } = fakeRepository([row()]);
    const summary = await processEmailQueueWith({
      env: null,
      repository: repo,
      transport: transportReturning({ kind: "suppressed", code: "X" }),
    });
    expect(summary).toEqual({
      claimed: 0,
      accepted: 0,
      retried: 0,
      failed: 0,
      suppressed: 0,
      halted: false,
      skipped: "disabled",
    });
  });

  it("claims one row at a time up to the limit", async () => {
    const rows = [
      row({ id: "outbox-1" }),
      row({ id: "outbox-2", idempotency_key: "order:2" }),
      row({ id: "outbox-3", idempotency_key: "order:3" }),
    ];
    const { repo } = fakeRepository(rows);
    const summary = await processEmailQueueWith({
      env: ENV,
      repository: repo,
      transport: transportReturning({
        kind: "accepted",
        providerEmailId: "email-1",
        providerRecipientId: null,
        quotaRemaining: null,
        replayed: false,
      }),
      limit: 2,
    });
    expect(summary.claimed).toBe(2);
  });
});

describe("verifyCronAuthorization()", () => {
  it("accepts only the exact secret", () => {
    expect(verifyCronAuthorization("Bearer correct-secret", "correct-secret")).toBe("ok");
    expect(verifyCronAuthorization("Bearer wrong-secret", "correct-secret")).toBe("unauthorized");
    expect(verifyCronAuthorization(null, "correct-secret")).toBe("unauthorized");
    expect(verifyCronAuthorization("Bearer correct-secret", undefined)).toBe("misconfigured");
  });
});
