import { timingSafeEqual } from "node:crypto";

import type { EmailEnv } from "@/lib/env";
import type { EmailOutboxRow, EmailSuppressionReason } from "@/types/database";
import type { EmailSendOutcome, EmailTransport } from "./types";

export const MAX_EMAIL_ATTEMPTS = 6;

export interface EmailQueueRepository {
  claim(limit: number): Promise<EmailOutboxRow[]>;
  isSuppressed(email: string): Promise<boolean>;
  markAccepted(id: string, outcome: Extract<EmailSendOutcome, { kind: "accepted" }>): Promise<void>;
  markQueued(id: string, nextAttemptAt: Date, errorCode: string): Promise<void>;
  markFailed(id: string, errorCode: string): Promise<void>;
  markSuppressed(id: string, errorCode: string): Promise<void>;
  suppress(email: string, reason: EmailSuppressionReason): Promise<void>;
}

export type OutcomeDbDecision =
  | {
      status: "accepted";
      providerEmailId: string;
      providerRecipientId: string | null;
      quotaRemaining: number | null;
      replayed: boolean;
      haltBatch: false;
    }
  | { status: "queued"; nextAttemptAt: Date; errorCode: string; haltBatch: boolean }
  | { status: "failed"; errorCode: string; haltBatch: boolean }
  | { status: "suppressed"; errorCode: string; haltBatch: false };

export interface EmailQueueSummary {
  claimed: number;
  accepted: number;
  retried: number;
  failed: number;
  suppressed: number;
  halted: boolean;
  skipped?: "disabled";
}

export interface ProcessEmailQueueDeps {
  env: EmailEnv | null;
  repository: EmailQueueRepository;
  transport: EmailTransport;
  limit?: number;
  now?: () => Date;
}

export function retryDelaySeconds(attempts: number, retryAfterSeconds: number | null): number {
  const base = 60 * 2 ** Math.max(0, attempts - 1);
  const retryAfter = retryAfterSeconds !== null && retryAfterSeconds > 0 ? retryAfterSeconds : 0;
  return Math.min(3600, Math.max(base, retryAfter));
}

export function outcomeToDb(
  outcome: EmailSendOutcome,
  attempts: number,
  now: Date
): OutcomeDbDecision {
  if (outcome.kind === "accepted") {
    return {
      status: "accepted",
      providerEmailId: outcome.providerEmailId,
      providerRecipientId: outcome.providerRecipientId,
      quotaRemaining: outcome.quotaRemaining,
      replayed: outcome.replayed,
      haltBatch: false,
    };
  }
  if (outcome.kind === "suppressed") {
    return { status: "suppressed", errorCode: outcome.code, haltBatch: false };
  }
  if (outcome.kind === "failed") {
    return { status: "failed", errorCode: outcome.code, haltBatch: outcome.haltBatch };
  }
  if (attempts >= MAX_EMAIL_ATTEMPTS) {
    return { status: "failed", errorCode: outcome.code, haltBatch: outcome.haltBatch };
  }
  const delaySeconds = retryDelaySeconds(attempts, outcome.retryAfterSeconds);
  return {
    status: "queued",
    nextAttemptAt: new Date(now.getTime() + delaySeconds * 1000),
    errorCode: outcome.code,
    haltBatch: outcome.haltBatch,
  };
}

export async function processEmailQueueWith(
  deps: ProcessEmailQueueDeps
): Promise<EmailQueueSummary> {
  const summary: EmailQueueSummary = {
    claimed: 0,
    accepted: 0,
    retried: 0,
    failed: 0,
    suppressed: 0,
    halted: false,
  };
  if (!deps.env) return { ...summary, skipped: "disabled" };

  const limit = Math.min(Math.max(deps.limit ?? 20, 0), 50);
  const now = deps.now ?? (() => new Date());
  for (let index = 0; index < limit; index += 1) {
    const rows = await deps.repository.claim(1);
    const row = rows[0];
    if (!row) break;
    summary.claimed += 1;

    if (await deps.repository.isSuppressed(row.recipient_email)) {
      await deps.repository.markSuppressed(row.id, "SUPPRESSED");
      summary.suppressed += 1;
      continue;
    }

    const outcome = await deps.transport.send({
      idempotencyKey: row.idempotency_key,
      body: row.provider_body,
    });
    const decision = outcomeToDb(outcome, row.attempts, now());

    if (decision.status === "accepted") {
      await deps.repository.markAccepted(
        row.id,
        outcome as Extract<EmailSendOutcome, { kind: "accepted" }>
      );
      summary.accepted += 1;
      continue;
    }
    if (decision.status === "queued") {
      await deps.repository.markQueued(row.id, decision.nextAttemptAt, decision.errorCode);
      summary.retried += 1;
      if (decision.haltBatch) {
        summary.halted = true;
        break;
      }
      continue;
    }
    if (decision.status === "failed") {
      await deps.repository.markFailed(row.id, decision.errorCode);
      summary.failed += 1;
      if (decision.haltBatch) {
        summary.halted = true;
        break;
      }
      continue;
    }
    await deps.repository.suppress(row.recipient_email, "suppressed");
    await deps.repository.markSuppressed(row.id, decision.errorCode);
    summary.suppressed += 1;
  }
  return summary;
}

export function verifyCronAuthorization(
  authorization: string | null,
  secret: string | undefined
): "ok" | "unauthorized" | "misconfigured" {
  if (!secret) return "misconfigured";
  if (!authorization) return "unauthorized";
  const expected = Buffer.from(`Bearer ${secret}`);
  const actual = Buffer.from(authorization);
  if (expected.length !== actual.length) return "unauthorized";
  return timingSafeEqual(expected, actual) ? "ok" : "unauthorized";
}
