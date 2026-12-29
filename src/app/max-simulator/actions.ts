"use server";

import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { redirect, notFound } from "next/navigation";
import { z } from "zod";
import { isMaxSimulationEnabled } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";

export async function claimDialog(form: FormData) {
  if (!isMaxSimulationEnabled()) notFound();
  const attempt = z.uuid().safeParse(form.get("attempt"));
  if (!attempt.success) redirect("/max-simulator?link=expired");
  const jar = await cookies();
  const mailbox = z.uuid().safeParse(jar.get("lakomio-max-dialog")?.value).data ?? randomUUID();
  const { data, error } = await createAdminClient().rpc("claim_max_sim_dialog", {
    p_attempt: attempt.data,
    p_mailbox: mailbox,
  });
  if (error) redirect("/max-simulator?link=error");
  if (!data) redirect("/max-simulator?link=expired");
  jar.set("lakomio-max-dialog", mailbox, {
    httpOnly: true,
    sameSite: "lax",
    path: "/max-simulator",
    maxAge: 60 * 60 * 24 * 30,
  });
  redirect("/max-simulator?link=claimed");
}
