import "server-only";

import { createClient } from "@/lib/supabase/server";
import { guideSchema } from "./tax-guide";
import { z } from "zod";
import type { Tables } from "@/types/database";

/** The current user's own application; RLS guarantees nobody else's row is visible. */
export async function getOwnApplication() {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_application", {}).maybeSingle();
  if (error) throw new Error("Не удалось получить заявку.");
  return data;
}

export async function getTaxGuide(ownerId: string) {
  const db = await createClient();
  const { data, error } = await db
    .from("seller_tax_guides")
    .select("tax_status,step")
    .eq("owner_id", ownerId)
    .maybeSingle();
  if (error) throw new Error("Не удалось загрузить шаги оформления.");
  return data ? guideSchema.parse(data) : null;
}

/** Active cities a confectioner can pick from. */
export async function listActiveCities(): Promise<
  Pick<Tables<"cities">, "id" | "name" | "timezone">[]
> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("cities")
    .select("id, name, timezone")
    .eq("active", true)
    .order("name");

  if (error) return [];
  return data;
}

export async function getStorefront(slug: string) {
  const db = await createClient();
  const { data: shop, error } = await db
    .from("sellers")
    .select("id,slug,city_id,display_name,about")
    .eq("slug", slug)
    .eq("status", "verified")
    .maybeSingle();
  if (error) throw new Error("Витрина временно недоступна");
  if (!shop) return null;
  const { data: city, error: cityError } = await db
    .from("cities")
    .select("name,timezone")
    .eq("id", shop.city_id)
    .eq("active", true)
    .maybeSingle();
  if (cityError) throw new Error("Не удалось загрузить город");
  if (!city) return null;
  return {
    ...shop,
    city: city.name,
    today: new Intl.DateTimeFormat("sv-SE", { timeZone: city.timezone }).format(new Date()),
  };
}
export async function getInbox(
  sellerId: string,
  page: number,
  day?: string,
  customer?: string,
  kind: "account" | "external" = "account",
  order?: string
) {
  const db = await createClient();
  const query = db
    .from("inquiries")
    .select(
      "id,work_version,calculation_id,customer_id,repeat_customer_id,repeat_of,external_customer_id,source,event_time,brief,portions,budget_rub,phone,event_date,created_at,stage,price_kopecks,terms,external_customers(id,name,phone,contact)"
    )
    .eq("seller_id", sellerId)
    .order("created_at", { ascending: false })
    .order("id")
    .range((page - 1) * 20, page * 20);
  if (customer) {
    if (!z.uuid().safeParse(customer).success) throw new Error("Некорректная ссылка клиента.");
    if (kind === "external") query.eq("external_customer_id", customer);
    else query.or(`customer_id.eq.${customer},repeat_customer_id.eq.${customer}`);
  }
  if (order) query.eq("id", order);
  const { data, error } = await (day ? query.eq("event_date", day) : query);
  if (error) throw new Error("Не удалось загрузить входящие запросы");
  return data;
}
