import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { AppRole, ProductStatus, SellerStatus, Tables, WorkStatus } from "@/types/database";

import {
  ADMIN_PAGE_SIZE,
  AUDIT_PAGE_SIZE,
  calendarDateSchema,
  cleanSearch,
  moscowDayRange,
} from "./presentation";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface ApplicationSummary {
  id: string;
  profile_id: string;
  display_name: string;
  slug: string;
  about: string | null;
  applied_at: string;
  city: string | null;
}

/**
 * Applications waiting for a decision.
 *
 * Read with the service role on purpose: the moderator needs rows that RLS
 * would hide, and the caller is already checked by `requireRole`.
 */
export async function listPendingApplications(): Promise<ApplicationSummary[] | null> {
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("sellers")
    .select("id, profile_id, display_name, slug, about, applied_at, city_id")
    .eq("status", "pending")
    .order("applied_at", { ascending: true });
  if (error) return null;
  const cityIds = [...new Set(data.map((row) => row.city_id))];
  const cityMap = new Map<string, string>();
  if (cityIds.length > 0) {
    const { data: cities } = await supabase.from("cities").select("id, name").in("id", cityIds);
    for (const city of cities ?? []) cityMap.set(city.id, city.name);
  }
  return data.map((row) => ({
    id: row.id,
    profile_id: row.profile_id,
    display_name: row.display_name,
    slug: row.slug,
    about: row.about,
    applied_at: row.applied_at,
    city: cityMap.get(row.city_id) ?? null,
  }));
}

export interface AdminSellerRow {
  id: string;
  profile_id: string;
  city_id: string;
  city: string | null;
  slug: string;
  display_name: string;
  status: SellerStatus;
  applied_at: string;
  verified_at: string | null;
}

export interface AdminSellerFilters {
  status?: string;
  q?: string;
  city?: string;
  page?: number;
}

async function citiesMap(ids: string[]): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  const unique = [...new Set(ids)];
  if (unique.length === 0) return map;
  const supabase = createAdminClient();
  const { data } = await supabase.from("cities").select("id, name").in("id", unique);
  for (const city of data ?? []) map.set(city.id, city.name);
  return map;
}

export async function listAdminSellers(
  filters: AdminSellerFilters
): Promise<{ rows: AdminSellerRow[]; hasMore: boolean } | null> {
  const supabase = createAdminClient();
  const page = filters.page ?? 1;
  let query = supabase
    .from("sellers")
    .select("id, profile_id, city_id, slug, display_name, status, applied_at, verified_at")
    .order("applied_at", { ascending: false })
    .order("id", { ascending: true });
  if (filters.status && ["pending", "verified", "rejected", "suspended"].includes(filters.status)) {
    query = query.eq("status", filters.status as SellerStatus);
  }
  if (filters.city && UUID_RE.test(filters.city)) query = query.eq("city_id", filters.city);
  const term = cleanSearch(filters.q);
  if (term) {
    query = query.or(`display_name.ilike.%${term}%,slug.ilike.%${term}%`);
  }
  const from = (page - 1) * ADMIN_PAGE_SIZE;
  const { data, error } = await query.range(from, from + ADMIN_PAGE_SIZE);
  if (error) return null;
  const slice = data.slice(0, ADMIN_PAGE_SIZE);
  const cities = await citiesMap(slice.map((row) => row.city_id));
  return {
    rows: slice.map((row) => ({ ...row, city: cities.get(row.city_id) ?? null })),
    hasMore: data.length > ADMIN_PAGE_SIZE,
  };
}

export interface AdminSellerDetail extends AdminSellerRow {
  about: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  moderator_comment: string | null;
  created_at: string;
  reviewer_name: string | null;
  product_counts: { draft: number; published: number; archived: number };
  recent_inquiries: {
    id: string;
    event_date: string;
    stage: WorkStatus;
    price_kopecks: number | null;
    created_at: string;
  }[];
}

export async function getAdminSeller(id: string): Promise<AdminSellerDetail | null> {
  if (!UUID_RE.test(id)) return null;
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("sellers")
    .select(
      "id, profile_id, city_id, slug, display_name, about, status, applied_at, verified_at, reviewed_by, reviewed_at, moderator_comment, created_at"
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error("Не удалось загрузить кондитера.");
  if (!data) return null;
  const cities = await citiesMap([data.city_id]);
  let reviewerName: string | null = null;
  if (data.reviewed_by) {
    const { data: reviewer } = await supabase
      .from("profiles")
      .select("display_name")
      .eq("id", data.reviewed_by)
      .maybeSingle();
    reviewerName = reviewer?.display_name ?? null;
  }
  const [productsRes, inquiriesRes] = await Promise.all([
    supabase.from("products").select("status").eq("seller_id", id),
    supabase
      .from("inquiries")
      .select("id, event_date, stage, price_kopecks, created_at")
      .not("customer_id", "is", null)
      .eq("seller_id", id)
      .order("created_at", { ascending: false })
      .order("id", { ascending: true })
      .limit(5),
  ]);
  const productCounts = { draft: 0, published: 0, archived: 0 };
  for (const product of productsRes.data ?? []) productCounts[product.status] += 1;
  return {
    id: data.id,
    profile_id: data.profile_id,
    city_id: data.city_id,
    city: cities.get(data.city_id) ?? null,
    slug: data.slug,
    display_name: data.display_name,
    status: data.status,
    applied_at: data.applied_at,
    verified_at: data.verified_at,
    about: data.about,
    reviewed_by: data.reviewed_by,
    reviewed_at: data.reviewed_at,
    moderator_comment: data.moderator_comment,
    created_at: data.created_at,
    reviewer_name: reviewerName,
    product_counts: productCounts,
    recent_inquiries: inquiriesRes.data ?? [],
  };
}

export async function listAdminCities(): Promise<{ id: string; name: string }[]> {
  const supabase = createAdminClient();
  const { data } = await supabase
    .from("cities")
    .select("id, name")
    .eq("active", true)
    .order("name");
  return data ?? [];
}

export interface AdminUserSearchRow {
  id: string;
  display_name: string | null;
  masked_phone: string | null;
  created_at: string;
}

export async function findAdminUsers(query: string): Promise<AdminUserSearchRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_find_users", { p_query: query });
  if (error) throw new Error("Не удалось выполнить поиск пользователей.");
  return data ?? [];
}

export interface AdminUserCard {
  id: string;
  display_name: string | null;
  masked_phone: string | null;
  avatar_url: string | null;
  city_name: string | null;
  created_at: string;
  seller_id: string | null;
  seller_status: SellerStatus | null;
  seller_slug: string | null;
  roles: { role: AppRole; granted_at: string }[];
  consents: { consent_type: string; document_version: string; accepted_at: string }[];
  recent_audit: { id: number; action: string; resource: string | null; created_at: string }[];
}

export async function getAdminUserCard(id: string): Promise<AdminUserCard | null> {
  if (!UUID_RE.test(id)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_user_card", { p_user: id });
  if (error) throw new Error("Не удалось загрузить пользователя.");
  const card = data?.[0];
  if (!card) return null;
  const admin = createAdminClient();
  const [rolesRes, consentsRes, auditRes] = await Promise.all([
    admin.from("user_roles").select("role, granted_at").eq("user_id", id).order("granted_at"),
    admin
      .from("user_consents")
      .select("consent_type, document_version, accepted_at")
      .eq("user_id", id)
      .order("accepted_at", { ascending: false }),
    admin
      .from("audit_logs")
      .select("id, action, resource, created_at")
      .eq("user_id", id)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(5),
  ]);
  return {
    ...card,
    roles: rolesRes.data ?? [],
    consents: consentsRes.data ?? [],
    recent_audit: auditRes.data ?? [],
  };
}

export interface AdminInquiryFilters {
  id?: string;
  seller?: string;
  stage?: string;
  date?: string;
  created?: string;
  page?: number;
}

export interface AdminInquiryRow {
  id: string;
  seller_id: string;
  seller_display_name: string;
  seller_slug: string;
  event_date: string;
  portions: number | null;
  budget_rub: number | null;
  stage: WorkStatus;
  price_kopecks: number | null;
  created_at: string;
}

export async function listAdminInquiries(
  filters: AdminInquiryFilters
): Promise<{ rows: AdminInquiryRow[]; hasMore: boolean } | null> {
  const supabase = createAdminClient();
  const page = filters.page ?? 1;
  let query = supabase
    .from("inquiries")
    .select("id, seller_id, event_date, portions, budget_rub, stage, price_kopecks, created_at")
    .not("customer_id", "is", null)
    .order("created_at", { ascending: false })
    .order("id", { ascending: true });
  if (filters.id && UUID_RE.test(filters.id)) query = query.eq("id", filters.id);
  if (filters.stage && filters.stage in STAGE_SET) {
    query = query.eq("stage", filters.stage as WorkStatus);
  }
  if (filters.date && calendarDateSchema.safeParse(filters.date).success) {
    query = query.eq("event_date", filters.date);
  }
  if (filters.created) {
    const range = moscowDayRange(filters.created);
    if (range) query = query.gte("created_at", range.start).lt("created_at", range.end);
  }
  const term = cleanSearch(filters.seller);
  if (term) {
    const conditions = [`display_name.ilike.%${term}%`, `slug.ilike.%${term}%`];
    if (UUID_RE.test(term)) conditions.push(`id.eq.${term}`);
    const { data: sellers } = await supabase.from("sellers").select("id").or(conditions.join(","));
    const ids = (sellers ?? []).map((seller) => seller.id);
    if (ids.length === 0) return { rows: [], hasMore: false };
    query = query.in("seller_id", ids);
  }
  const from = (page - 1) * ADMIN_PAGE_SIZE;
  const { data, error } = await query.range(from, from + ADMIN_PAGE_SIZE);
  if (error) return null;
  const slice = data.slice(0, ADMIN_PAGE_SIZE);
  const sellerIds = [...new Set(slice.map((row) => row.seller_id))];
  const sellerMap = new Map<string, { display_name: string; slug: string }>();
  if (sellerIds.length > 0) {
    const { data: sellers } = await supabase
      .from("sellers")
      .select("id, display_name, slug")
      .in("id", sellerIds);
    for (const seller of sellers ?? []) sellerMap.set(seller.id, seller);
  }
  return {
    rows: slice.map((row) => ({
      ...row,
      seller_display_name: sellerMap.get(row.seller_id)?.display_name ?? "—",
      seller_slug: sellerMap.get(row.seller_id)?.slug ?? "",
    })),
    hasMore: data.length > ADMIN_PAGE_SIZE,
  };
}

const STAGE_SET = new Set([
  "request_submitted",
  "clarification",
  "quoted",
  "confirmed",
  "in_production",
  "ready",
  "completed",
  "declined",
  "cancelled",
]);

export interface AdminInquiryDetail {
  id: string;
  customer_id: string;
  seller_id: string;
  seller_profile_id: string;
  seller_display_name: string;
  seller_slug: string;
  brief: string;
  event_date: string;
  portions: number;
  budget_rub: number | null;
  stage: WorkStatus;
  price_kopecks: number | null;
  terms: string | null;
  masked_phone: string | null;
  created_at: string;
  events: {
    id: number;
    stage: WorkStatus;
    price_kopecks: number | null;
    note: string | null;
    created_at: string;
    actor: string | null;
  }[];
}

export async function getAdminInquiry(id: string): Promise<AdminInquiryDetail | null> {
  if (!UUID_RE.test(id)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_inquiry", { p_id: id });
  if (error) throw new Error("Не удалось загрузить запрос.");
  const inquiry = data?.[0];
  if (!inquiry) return null;
  const admin = createAdminClient();
  const { data: events } = await admin
    .from("order_events")
    .select("id, stage, price_kopecks, note, created_at, actor")
    .eq("inquiry_id", id)
    .order("id", { ascending: true });
  return { ...inquiry, events: events ?? [] };
}

export interface AdminAuditFilters {
  action?: string;
  actor?: string;
  resource?: string;
  from?: string;
  to?: string;
  page?: number;
}

export interface AdminAuditRow {
  id: number;
  user_id: string | null;
  action: string;
  resource: string | null;
  metadata: unknown;
  created_at: string;
  actor_name: string | null;
  actor_roles: AppRole[];
}

export async function listAdminAudit(
  filters: AdminAuditFilters
): Promise<{ rows: AdminAuditRow[]; hasMore: boolean } | null> {
  const supabase = createAdminClient();
  const page = filters.page ?? 1;
  let query = supabase
    .from("audit_logs")
    .select("id, user_id, action, resource, metadata, created_at")
    .order("created_at", { ascending: false })
    .order("id", { ascending: false });
  if (filters.action) {
    const pattern = filters.action.endsWith(".*")
      ? `${filters.action.slice(0, -1)}%`
      : filters.action;
    query = query.like("action", pattern);
  }
  if (filters.actor && UUID_RE.test(filters.actor)) query = query.eq("user_id", filters.actor);
  if (filters.resource) query = query.eq("resource", filters.resource.trim());
  if (filters.from) {
    const range = moscowDayRange(filters.from);
    if (range) query = query.gte("created_at", range.start);
  }
  if (filters.to) {
    const range = moscowDayRange(filters.to);
    if (range) query = query.lt("created_at", range.end);
  }
  const from = (page - 1) * AUDIT_PAGE_SIZE;
  const { data, error } = await query.range(from, from + AUDIT_PAGE_SIZE);
  if (error) return null;
  const slice = data.slice(0, AUDIT_PAGE_SIZE);
  const userIds = [
    ...new Set(slice.map((row) => row.user_id).filter((id): id is string => Boolean(id))),
  ];
  const names = new Map<string, string | null>();
  const roles = new Map<string, AppRole[]>();
  if (userIds.length > 0) {
    const [profilesRes, rolesRes] = await Promise.all([
      supabase.from("profiles").select("id, display_name").in("id", userIds),
      supabase.from("user_roles").select("user_id, role").in("user_id", userIds),
    ]);
    for (const profile of profilesRes.data ?? []) names.set(profile.id, profile.display_name);
    for (const role of rolesRes.data ?? []) {
      const list = roles.get(role.user_id) ?? [];
      list.push(role.role);
      roles.set(role.user_id, list);
    }
  }
  return {
    rows: slice.map((row) => ({
      ...row,
      actor_name: row.user_id ? (names.get(row.user_id) ?? null) : null,
      actor_roles: row.user_id ? (roles.get(row.user_id) ?? []) : [],
    })),
    hasMore: data.length > AUDIT_PAGE_SIZE,
  };
}

export interface AdminContentFilters {
  status?: string;
  q?: string;
  seller?: string;
  label?: string;
  published?: string;
  page?: number;
}

export interface AdminProductRow {
  id: string;
  seller_id: string;
  seller_display_name: string;
  seller_slug: string;
  title: string;
  status: "published" | "archived";
  price_kopecks: number;
  published_at: string | null;
  created_at: string;
  has_label: boolean;
  cover_id: string | null;
}

export async function listAdminContent(
  filters: AdminContentFilters
): Promise<{ rows: AdminProductRow[]; hasMore: boolean } | null> {
  const supabase = createAdminClient();
  const page = filters.page ?? 1;
  const statuses: ProductStatus[] =
    filters.status === "published"
      ? ["published"]
      : filters.status === "archived"
        ? ["archived"]
        : ["published", "archived"];
  let query = supabase
    .from("products")
    .select("id, seller_id, title, status, price_kopecks, published_at, created_at")
    .in("status", statuses)
    .order("published_at", { ascending: false, nullsFirst: false })
    .order("id", { ascending: true });
  const term = cleanSearch(filters.q);
  if (term) query = query.ilike("title", `%${term}%`);
  if (filters.published) {
    const range = moscowDayRange(filters.published);
    if (range) query = query.gte("published_at", range.start).lt("published_at", range.end);
  }
  const sellerTerm = cleanSearch(filters.seller);
  if (sellerTerm) {
    const conditions = [`display_name.ilike.%${sellerTerm}%`, `slug.ilike.%${sellerTerm}%`];
    if (UUID_RE.test(sellerTerm)) conditions.push(`id.eq.${sellerTerm}`);
    const { data: sellers } = await supabase.from("sellers").select("id").or(conditions.join(","));
    const ids = (sellers ?? []).map((seller) => seller.id);
    if (ids.length === 0) return { rows: [], hasMore: false };
    query = query.in("seller_id", ids);
  }
  const labelIds = new Set<string>();
  if (filters.label === "yes" || filters.label === "no") {
    const { data: labels } = await supabase.from("product_labels").select("product_id");
    for (const label of labels ?? []) labelIds.add(label.product_id);
    if (filters.label === "yes") {
      if (labelIds.size === 0) return { rows: [], hasMore: false };
      query = query.in("id", [...labelIds]);
    } else if (labelIds.size > 0) {
      query = query.not("id", "in", `(${[...labelIds].join(",")})`);
    }
  }
  const from = (page - 1) * ADMIN_PAGE_SIZE;
  const { data, error } = await query.range(from, from + ADMIN_PAGE_SIZE);
  if (error) return null;
  const slice = data.slice(0, ADMIN_PAGE_SIZE);
  const sellerIds = [...new Set(slice.map((row) => row.seller_id))];
  const productIds = slice.map((row) => row.id);
  const sellerMap = new Map<string, { display_name: string; slug: string }>();
  if (sellerIds.length > 0) {
    const { data: sellers } = await supabase
      .from("sellers")
      .select("id, display_name, slug")
      .in("id", sellerIds);
    for (const seller of sellers ?? []) sellerMap.set(seller.id, seller);
  }
  const coverMap = new Map<string, string>();
  const labeled = new Set(labelIds);
  if (productIds.length > 0) {
    const [photosRes, labelsRes] = await Promise.all([
      supabase
        .from("product_photos")
        .select("id, product_id, position")
        .in("product_id", productIds)
        .order("position", { ascending: true }),
      supabase.from("product_labels").select("product_id").in("product_id", productIds),
    ]);
    for (const photo of photosRes.data ?? []) {
      if (!coverMap.has(photo.product_id)) coverMap.set(photo.product_id, photo.id);
    }
    for (const label of labelsRes.data ?? []) labeled.add(label.product_id);
  }
  return {
    rows: slice.map((row) => ({
      id: row.id,
      seller_id: row.seller_id,
      seller_display_name: sellerMap.get(row.seller_id)?.display_name ?? "—",
      seller_slug: sellerMap.get(row.seller_id)?.slug ?? "",
      title: row.title,
      status: row.status as "published" | "archived",
      price_kopecks: row.price_kopecks,
      published_at: row.published_at,
      created_at: row.created_at,
      has_label: labeled.has(row.id),
      cover_id: coverMap.get(row.id) ?? null,
    })),
    hasMore: data.length > ADMIN_PAGE_SIZE,
  };
}

export interface AdminProductDetail {
  id: string;
  seller_id: string;
  seller_display_name: string;
  seller_slug: string;
  slug: string;
  title: string;
  description: string;
  price_kopecks: number;
  weight_grams: number | null;
  portions: number | null;
  lead_time_hours: number;
  status: "published" | "archived" | "draft";
  published_at: string | null;
  created_at: string;
  photos: { id: string; alt: string; position: number; managed: boolean }[];
  label: Tables<"product_labels"> | null;
}

export async function getAdminProduct(id: string): Promise<AdminProductDetail | null> {
  if (!UUID_RE.test(id)) return null;
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("products")
    .select(
      "id, seller_id, slug, title, description, price_kopecks, weight_grams, portions, lead_time_hours, status, published_at, created_at"
    )
    .eq("id", id)
    .in("status", ["published", "archived"])
    .maybeSingle();
  if (error) throw new Error("Не удалось загрузить изделие.");
  if (!data) return null;
  const [sellerRes, photosRes, labelRes] = await Promise.all([
    supabase.from("sellers").select("display_name, slug").eq("id", data.seller_id).maybeSingle(),
    supabase
      .from("product_photos")
      .select("id, alt, position, managed")
      .eq("product_id", id)
      .order("position", { ascending: true }),
    supabase.from("product_labels").select("*").eq("product_id", id).maybeSingle(),
  ]);
  return {
    id: data.id,
    seller_id: data.seller_id,
    seller_display_name: sellerRes.data?.display_name ?? "—",
    seller_slug: sellerRes.data?.slug ?? "",
    slug: data.slug,
    title: data.title,
    description: data.description,
    price_kopecks: data.price_kopecks,
    weight_grams: data.weight_grams,
    portions: data.portions,
    lead_time_hours: data.lead_time_hours,
    status: data.status,
    published_at: data.published_at,
    created_at: data.created_at,
    photos: photosRes.data ?? [],
    label: labelRes.data ?? null,
  };
}
