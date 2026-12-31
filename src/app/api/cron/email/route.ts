import { processEmailQueue } from "@/lib/email/outbox";
import { verifyCronAuthorization } from "@/lib/email/queue";
import { getServerEnv } from "@/lib/env";
import { logger } from "@/lib/logger";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request): Promise<Response> {
  try {
    const auth = verifyCronAuthorization(
      request.headers.get("authorization"),
      getServerEnv().CRON_SECRET
    );
    if (auth === "misconfigured") return Response.json({ ok: false }, { status: 503 });
    if (auth !== "ok") return Response.json({ ok: false }, { status: 401 });

    const summary = await processEmailQueue();
    return Response.json({ ok: true, ...summary });
  } catch (error) {
    logger.error("email queue job failed", error);
    return Response.json({ ok: false }, { status: 500 });
  }
}
