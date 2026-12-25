import type { Metadata } from "next";

import { requireRole } from "@/lib/auth/roles";

export const metadata: Metadata = { title: "Финансы" };

export default async function AdminFinancePage(): Promise<React.ReactElement> {
  await requireRole(["finance", "admin"]);
  return (
    <section>
      <h1 className="text-3xl font-extrabold tracking-tight">Финансы</h1>
      <div className="border-border bg-card mt-6 rounded-3xl border border-dashed p-10 text-center">
        <p className="text-xl font-extrabold">Раздел появится после подключения платежей</p>
        <p className="text-muted-foreground mx-auto mt-2 max-w-xl">
          Депозиты, возвраты, споры и финансовая история не входят в пилот. После подключения
          платежей здесь появятся операции с причинами, аудитом и сверкой с провайдером.
        </p>
      </div>
    </section>
  );
}
