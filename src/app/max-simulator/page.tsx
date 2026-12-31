import Link from "next/link";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { z } from "zod";

import { isMaxSimulationEnabled } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { buttonVariants } from "@/components/ui/button";
import { claimDialog } from "./actions";
import { RefreshDialog } from "./refresh-dialog";
import { Messages } from "./messages";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Имитация MAX",
  referrer: "no-referrer" as const,
  robots: { index: false, follow: false },
};

export default async function MaxSimulatorPage({
  searchParams,
}: {
  searchParams: Promise<{ start?: string; link?: string }>;
}) {
  if (!isMaxSimulationEnabled()) notFound();
  const { start, link } = await searchParams;
  const attempt = z.uuid().safeParse(start);
  const mailbox = z.uuid().safeParse((await cookies()).get("lakomio-max-dialog")?.value).data;
  const { data, error } = mailbox
    ? await createAdminClient().rpc("max_sim_messages", { p_mailbox: mailbox })
    : { data: [], error: null };
  return (
    <section className="mx-auto w-full max-w-lg space-y-4 px-4 py-8">
      <h1 className="text-foreground text-2xl font-extrabold">Имитация MAX</h1>
      {mailbox && !start && <RefreshDialog />}
      {mailbox && (
        <p className="text-muted-foreground text-sm">Тестовый диалог {mailbox.slice(-8)}</p>
      )}
      {start && attempt.success && (
        <form action={claimDialog} className="space-y-3">
          <p>Свяжите этот диалог с мастерской, чтобы получать сообщения о новых заказах.</p>
          <input type="hidden" name="attempt" value={attempt.data} />
          <button className={buttonVariants()}>Связать диалог</button>
        </form>
      )}
      {((start && !attempt.success) || link === "expired") && (
        <p role="alert">
          Ссылка истекла или уже использована. Начните подключение заново из настроек.
        </p>
      )}
      {link === "error" && (
        <p role="alert">Не удалось связать диалог. Повторите попытку из настроек.</p>
      )}
      {link === "claimed" && mailbox && (
        <p>Вернитесь в настройки, сверьте номер диалога и подтвердите подключение.</p>
      )}
      {error ? (
        <p role="alert">Не удалось загрузить сообщения. Обновите страницу.</p>
      ) : (
        <Messages messages={data ?? []} />
      )}
      <Link
        prefetch={false}
        className={buttonVariants({ variant: "outline" })}
        href="/seller/cabinet?tab=settings#max"
      >
        В настройки кондитера
      </Link>
    </section>
  );
}
