import { parseRusenderWebhook, verifyRusenderSignature } from "@/lib/email/webhook";
import { getEmailEnv } from "@/lib/env";
import { logger } from "@/lib/logger";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request): Promise<Response> {
  try {
    const env = getEmailEnv();
    if (!env) return Response.json({ ok: false }, { status: 503 });

    const rawBody = await request.text();
    const verified = verifyRusenderSignature({
      rawBody,
      webhookId: request.headers.get("webhook-id"),
      timestamp: request.headers.get("webhook-timestamp"),
      signature: request.headers.get("webhook-signature"),
      secret: env.webhookSecret,
    });
    if (!verified) return Response.json({ ok: false }, { status: 401 });

    const events = parseRusenderWebhook(rawBody);
    if (!events) return Response.json({ ok: false }, { status: 400 });

    const admin = createAdminClient();
    for (const event of events) {
      const { error } = await admin.rpc("apply_email_webhook_event", {
        p_event_id: event.eventId,
        p_trigger: event.trigger,
        p_provider_email_id: event.payload.emailId,
        p_provider_recipient_id: event.payload.recipient.id,
        p_recipient_email: event.payload.recipient.email,
        p_occurred_at: event.occurredAt,
        p_bounce_type: event.payload.reason?.bounceType ?? null,
        p_reason_code: event.payload.reason?.code ?? null,
      });
      if (error) {
        logger.error("email webhook apply failed", error, {
          eventId: event.eventId,
          trigger: event.trigger,
        });
        return Response.json({ ok: false }, { status: 500 });
      }
    }
    return Response.json({ ok: true });
  } catch (error) {
    logger.error("email webhook failed", error);
    return Response.json({ ok: false }, { status: 500 });
  }
}
