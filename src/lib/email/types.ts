export interface EmailMessage {
  to: { email: string; name?: string };
  subject: string;
  html: string;
  idempotencyKey: string;
  headers?: Record<string, string>;
}

export type EmailSendOutcome =
  | {
      kind: "accepted";
      providerEmailId: string;
      providerRecipientId: string | null;
      quotaRemaining: number | null;
      replayed: boolean;
    }
  | { kind: "retry"; code: string; retryAfterSeconds: number; haltBatch: boolean }
  | { kind: "failed"; code: string; haltBatch: boolean }
  | { kind: "suppressed"; code: string };

export interface EmailTransport {
  send(input: { idempotencyKey: string; body: string }): Promise<EmailSendOutcome>;
}
