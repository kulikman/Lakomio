import { redirect } from "next/navigation";

import { ActionPanel, ActionSubmit } from "@/components/ui/action-panel";
import { listPendingApplications, rejectSeller, verifySeller } from "@/features/admin";
import { requireRole } from "@/lib/auth/roles";

export const metadata = { title: "Заявки кондитеров" };

const OK_TEXT: Record<string, string> = {
  verified: "Заявка подтверждена, роль продавца выдана.",
  rejected: "Заявка отклонена.",
};

interface AdminPageProps {
  searchParams: Promise<{ ok?: string; error?: string }>;
}

export default async function AdminPage({
  searchParams,
}: AdminPageProps): Promise<React.ReactElement> {
  const { roles } = await requireRole(["admin", "moderator", "support", "finance"]);
  if (!roles.includes("admin") && !roles.includes("moderator")) redirect("/admin/inquiries");

  const [applications, params] = await Promise.all([listPendingApplications(), searchParams]);

  return (
    <section>
      <h1 className="text-3xl font-bold tracking-[-0.04em] sm:text-4xl">Заявки кондитеров</h1>
      <p className="text-muted-foreground mt-3 max-w-2xl leading-7">
        Подтверждение открывает витрину в каталоге и выдаёт роль продавца. Для подтверждения и
        отказа нужна причина. Причину отказа кондитер увидит в кабинете.
      </p>
      {applications !== null ? (
        <p className="text-muted-foreground mt-2 text-sm font-bold">
          В очереди: {applications.length}
        </p>
      ) : null}

      {params.ok && OK_TEXT[params.ok] ? (
        <p
          role="status"
          className="bg-success/10 text-success mt-6 rounded-2xl px-4 py-3 text-sm font-bold"
        >
          {OK_TEXT[params.ok]}
        </p>
      ) : null}
      {params.error ? (
        <p
          role="alert"
          className="bg-destructive/10 text-destructive mt-6 rounded-2xl px-4 py-3 text-sm"
        >
          {params.error}
        </p>
      ) : null}

      {applications === null ? (
        <p role="alert" className="border-border bg-card mt-8 rounded-3xl border p-6">
          Не удалось загрузить заявки. Обновите страницу.
        </p>
      ) : applications.length === 0 ? (
        <div className="border-border bg-card mt-8 rounded-3xl border border-dashed px-6 py-14 text-center">
          <h2 className="text-xl font-extrabold">Заявок нет</h2>
          <p className="text-muted-foreground mx-auto mt-2 max-w-lg">
            Как только кондитер отправит заявку из кабинета, она появится здесь.
          </p>
        </div>
      ) : (
        <ul className="mt-8 space-y-4">
          {applications.map((application) => (
            <li key={application.id} className="border-border bg-card rounded-3xl border p-6">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-xl font-extrabold">{application.display_name}</h2>
                <span className="text-muted-foreground text-xs font-bold tracking-wider uppercase">
                  /catalog/{application.slug}
                </span>
              </div>
              <p className="text-muted-foreground mt-1 text-sm font-bold">
                {application.city ?? "Город не указан"} ·{" "}
                <a href={`/admin/sellers/${application.id}`} className="text-primary underline">
                  Открыть карточку
                </a>
              </p>
              {application.about ? (
                <p className="text-muted-foreground mt-2 max-w-2xl leading-7">
                  {application.about}
                </p>
              ) : null}
              <p className="text-muted-foreground mt-2 text-xs font-bold">
                Отправлена{" "}
                {new Date(application.applied_at).toLocaleString("ru-RU", {
                  timeZone: "Europe/Moscow",
                })}
              </p>

              <div className="mt-4 flex flex-wrap gap-3">
                <ActionPanel title="Подтвердить" description={application.display_name}>
                  <form action={verifySeller} className="space-y-2">
                    <input type="hidden" name="seller_id" value={application.id} />
                    {params.error ? (
                      <p role="alert" className="text-destructive">
                        {params.error}
                      </p>
                    ) : null}
                    <input
                      aria-label="Причина подтверждения"
                      name="comment"
                      required
                      maxLength={1000}
                      placeholder="Причина подтверждения"
                      className="border-input bg-background focus:border-primary h-11 w-full rounded-2xl border px-4 text-sm outline-none"
                    />
                    <ActionSubmit>Подтвердить</ActionSubmit>
                  </form>
                </ActionPanel>

                <ActionPanel title="Отклонить" description={application.display_name} danger>
                  <form action={rejectSeller} className="space-y-2">
                    <input type="hidden" name="seller_id" value={application.id} />
                    {params.error ? (
                      <p role="alert" className="text-destructive">
                        {params.error}
                      </p>
                    ) : null}
                    <input
                      aria-label="Причина отказа"
                      name="comment"
                      required
                      maxLength={1000}
                      placeholder="Причина отказа"
                      className="border-input bg-background focus:border-primary h-11 w-full rounded-2xl border px-4 text-sm outline-none"
                    />
                    <ActionSubmit danger>Отклонить</ActionSubmit>
                  </form>
                </ActionPanel>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
