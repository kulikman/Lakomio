import { z } from "zod";

import { getCurrentRoles } from "@/lib/auth/roles";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
): Promise<Response> {
  const absent = () =>
    new Response(null, { status: 404, headers: { "Cache-Control": "private, no-store" } });
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return absent();
  const user = await getCurrentRoles();
  if (!user.id || !user.roles.some((role) => role === "moderator" || role === "admin")) {
    return absent();
  }
  const admin = createAdminClient();
  const { data: photo } = await admin
    .from("product_photos")
    .select("storage_path, managed, product_id")
    .eq("id", id)
    .maybeSingle();
  if (!photo) return absent();
  const { data: product } = await admin
    .from("products")
    .select("status")
    .eq("id", photo.product_id)
    .maybeSingle();
  if (!product || (product.status !== "published" && product.status !== "archived")) {
    return absent();
  }
  const bucket = photo.managed ? "product-drafts" : "product-photos";
  const { data: file } = await admin.storage.from(bucket).download(photo.storage_path);
  if (!file) return absent();
  const ext = photo.storage_path.split(".").pop()?.toLowerCase();
  const contentType =
    ext === "png" ? "image/png" : ext === "jpg" || ext === "jpeg" ? "image/jpeg" : "image/webp";
  return new Response(file, {
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
