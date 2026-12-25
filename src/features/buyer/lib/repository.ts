import "server-only";

import { logger } from "@/lib/logger";
import { createClient } from "@/lib/supabase/server";

import { BUYER_PAGE_SIZE, filterStages, type InquiryFilter } from "./presentation";
import type {
  BuyerConsent,
  BuyerInquiry,
  BuyerInquiryEvent,
  BuyerNotification,
  BuyerProfile,
  CityOption,
} from "./types";

export async function listBuyerInquiries(
  filter: InquiryFilter,
  page: number
): Promise<{ rows: BuyerInquiry[]; hasMore: boolean }> {
  const stages = filterStages(filter);
  const supabase = await createClient();
  const from = (page - 1) * BUYER_PAGE_SIZE;
  const to = from + BUYER_PAGE_SIZE;
  let query = supabase.rpc("my_inquiries");
  if (stages) query = query.in("stage", stages);
  const { data, error } = await query
    .order("created_at", { ascending: false })
    .order("id", { ascending: true })
    .range(from, to);
  if (error) {
    logger.error("buyer inquiries query failed", error);
    throw new Error("Не удалось загрузить запросы");
  }
  const all = (data ?? []) as BuyerInquiry[];
  return { rows: all.slice(0, BUYER_PAGE_SIZE), hasMore: all.length > BUYER_PAGE_SIZE };
}

export async function getAllBuyerInquiries(): Promise<BuyerInquiry[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .rpc("my_inquiries")
    .order("created_at", { ascending: false })
    .order("id", { ascending: true });
  if (error) {
    logger.error("buyer overview query failed", error);
    throw new Error("Не удалось загрузить запросы");
  }
  return (data ?? []) as BuyerInquiry[];
}

export async function getBuyerInquiry(id: string): Promise<BuyerInquiry | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_inquiries").eq("id", id).maybeSingle();
  if (error) {
    logger.error("buyer inquiry lookup failed", error);
    throw new Error("Не удалось загрузить запрос");
  }
  return (data as BuyerInquiry | null) ?? null;
}

export async function getBuyerInquiryEvents(id: string): Promise<BuyerInquiryEvent[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_inquiry_events", { p_id: id });
  if (error) {
    logger.error("buyer inquiry events query failed", error);
    throw new Error("Не удалось загрузить историю запроса");
  }
  return (data ?? []) as BuyerInquiryEvent[];
}

export async function listBuyerNotifications(
  userId: string,
  page: number
): Promise<{ rows: BuyerNotification[]; hasMore: boolean }> {
  const supabase = await createClient();
  const from = (page - 1) * BUYER_PAGE_SIZE;
  const to = from + BUYER_PAGE_SIZE;
  const { data, error } = await supabase
    .from("notifications")
    .select("id,title,body,href,read,kind,created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(from, to);
  if (error) {
    logger.error("buyer notifications query failed", error);
    throw new Error("Не удалось загрузить уведомления");
  }
  const all = data ?? [];
  return { rows: all.slice(0, BUYER_PAGE_SIZE), hasMore: all.length > BUYER_PAGE_SIZE };
}

export async function countUnreadNotifications(userId: string): Promise<number> {
  const supabase = await createClient();
  const { count, error } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("read", false);
  if (error) {
    logger.error("buyer unread notifications query failed", error);
    return 0;
  }
  return count ?? 0;
}

export async function getBuyerProfile(userId: string): Promise<BuyerProfile | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("display_name,avatar_url,city_id")
    .eq("id", userId)
    .maybeSingle();
  if (error) {
    logger.error("buyer profile query failed", error);
    throw new Error("Не удалось загрузить профиль");
  }
  return data ?? null;
}

export async function listActiveCities(): Promise<CityOption[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("cities")
    .select("id,name")
    .eq("active", true)
    .order("name");
  if (error) {
    logger.error("buyer cities query failed", error);
    return [];
  }
  return data ?? [];
}

export async function getBuyerConsents(userId: string): Promise<BuyerConsent[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("user_consents")
    .select("consent_type,document_version,accepted_at")
    .eq("user_id", userId)
    .order("accepted_at", { ascending: false });
  if (error) {
    logger.error("buyer consents query failed", error);
    throw new Error("Не удалось загрузить согласия");
  }
  return data ?? [];
}
