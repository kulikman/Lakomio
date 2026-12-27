import { customerCsv } from "@/features/seller";
import { getCurrentRoles } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { missingConsents } from "@/lib/consent";
import { getAcceptedConsents } from "@/lib/consent-store";

export async function GET(request: Request) {
  const actor = await getCurrentRoles();
  if (
    request.headers.get("sec-fetch-site") === "cross-site" ||
    !actor.id ||
    !actor.roles.includes("seller") ||
    missingConsents(await getAcceptedConsents(actor.id)).length
  )
    return new Response(null, { status: 403 });
  const db = await createClient();
  const { data: shop } = await db.rpc("my_application", {}).maybeSingle();
  if (shop?.status !== "verified") return new Response(null, { status: 403 });
  const rows = [
    "\uFEFFИмя;Телефон;Контакт;Тип;Предпочтения;Запросов;Выдано;Последний запрос (UTC)\r\n",
  ];
  let cursor = "";
  let cursorKind = "";
  while (true) {
    const query = db.rpc("my_customers", {}).order("customer_id").order("customer_kind").limit(500);
    if (cursor)
      query.or(
        `customer_id.gt.${cursor},and(customer_id.eq.${cursor},customer_kind.gt.${cursorKind})`
      );
    const { data, error } = await query;
    if (error) return new Response(null, { status: 503 });
    if (!data.length) break;
    rows.push(...data.map(customerCsv));
    const next = data.at(-1)?.customer_id;
    const kind = data.at(-1)?.customer_kind ?? "account";
    if (!next || next < cursor || (next === cursor && kind <= cursorKind))
      return new Response(null, { status: 503 });
    cursor = next;
    cursorKind = kind;
  }
  const { error } = await createAdminClient()
    .from("audit_logs")
    .insert({
      user_id: actor.id,
      action: "customers.exported",
      resource: "seller:" + shop.id,
      metadata: { count: rows.length - 1 },
    });
  if (error) return new Response(null, { status: 503 });
  return new Response(rows.join(""), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Cache-Control": "private, no-store",
      "Content-Disposition": 'attachment; filename="lakomio-customers.csv"',
    },
  });
}
