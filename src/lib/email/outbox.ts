import "server-only";

import { getEmailEnv } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import type { EmailOutboxRow, EmailSuppressionReason } from "@/types/database";
import { processEmailQueueWith, type EmailQueueRepository, type EmailQueueSummary } from "./queue";
import { createRusenderTransport } from "./rusender";
import type { EmailSendOutcome } from "./types";

type AdminClient = ReturnType<typeof createAdminClient>;

function throwIfError(error: { message: string } | null): void {
  if (error) throw new Error(`Email outbox query failed: ${error.message}`);
}

export function createOutboxRepository(
  client: AdminClient = createAdminClient()
): EmailQueueRepository {
  return {
    async claim(limit) {
      const { data, error } = await client.rpc("claim_email_outbox", { p_limit: limit });
      throwIfError(error);
      return (data ?? []) as EmailOutboxRow[];
    },
    async isSuppressed(email) {
      const { data, error } = await client
        .from("email_suppressions")
        .select("email")
        .eq("email", email.toLowerCase())
        .maybeSingle();
      throwIfError(error);
      return Boolean(data);
    },
    async markAccepted(id, outcome: Extract<EmailSendOutcome, { kind: "accepted" }>) {
      const { error } = await client
        .from("email_outbox")
        .update({
          status: "accepted",
          provider_email_id: outcome.providerEmailId,
          provider_recipient_id: outcome.providerRecipientId,
          quota_remaining: outcome.quotaRemaining,
          sent_at: new Date().toISOString(),
          last_error_code: null,
          last_error_at: null,
        })
        .eq("id", id);
      throwIfError(error);
    },
    async markQueued(id, nextAttemptAt, errorCode) {
      const { error } = await client
        .from("email_outbox")
        .update({
          status: "queued",
          next_attempt_at: nextAttemptAt.toISOString(),
          last_error_code: errorCode,
          last_error_at: new Date().toISOString(),
        })
        .eq("id", id);
      throwIfError(error);
    },
    async markFailed(id, errorCode) {
      const { error } = await client
        .from("email_outbox")
        .update({
          status: "failed",
          last_error_code: errorCode,
          last_error_at: new Date().toISOString(),
        })
        .eq("id", id);
      throwIfError(error);
    },
    async markSuppressed(id, errorCode) {
      const { error } = await client
        .from("email_outbox")
        .update({
          status: "suppressed",
          last_error_code: errorCode,
          last_error_at: new Date().toISOString(),
        })
        .eq("id", id);
      throwIfError(error);
    },
    async suppress(email, reason: EmailSuppressionReason) {
      const { error } = await client
        .from("email_suppressions")
        .upsert(
          { email: email.toLowerCase(), reason },
          { onConflict: "email", ignoreDuplicates: true }
        );
      throwIfError(error);
    },
  };
}

export async function processEmailQueue(
  options: { limit?: number } = {}
): Promise<EmailQueueSummary> {
  const env = getEmailEnv();
  if (!env) {
    return {
      claimed: 0,
      accepted: 0,
      retried: 0,
      failed: 0,
      suppressed: 0,
      halted: false,
      skipped: "disabled",
    };
  }
  return processEmailQueueWith({
    env,
    repository: createOutboxRepository(),
    transport: createRusenderTransport({ env }),
    limit: options.limit,
  });
}
