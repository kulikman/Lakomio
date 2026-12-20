import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const absent = () =>
    new Response(null, { status: 404, headers: { "Cache-Control": "private, no-store" } });
  if (!z.uuid().safeParse(id).success) return absent();
  const db = await createClient();
  const { data: visible } = await db
    .from("product_photos")
    .select("storage_path,managed,product_id")
    .eq("id", id)
    .maybeSingle();
  let row = visible;
  if (!row && (await db.auth.getUser()).data.user) {
    row = (await db.rpc("my_photos", {}).eq("id", id).maybeSingle()).data;
  }
  if (!row?.managed || row.storage_path !== "products/" + row.product_id + "/" + id + ".webp")
    return absent();
  const { data } = await createAdminClient()
    .storage.from("product-drafts")
    .download(row.storage_path);
  if (!data) return absent();
  return new Response(data, {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
