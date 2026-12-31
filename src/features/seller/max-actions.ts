"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isMaxSimulationEnabled } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export async function changeMaxConnection(form: FormData) {
  const operation = z.enum(["start", "confirm", "disconnect"]).safeParse(form.get("op"));
  const attempt = z.uuid().safeParse(form.get("attempt"));
  if (
    !isMaxSimulationEnabled() ||
    !operation.success ||
    (operation.data !== "start" && !attempt.success)
  )
    return { ok: false, message: "Подключение недоступно. Обновите настройки." };
  const db = await createClient();
  const { data, error } = await db.rpc("seller_max_simulation", {
    p_action: operation.data,
    p_attempt: attempt.data,
  });
  if (error || !data)
    return { ok: false, message: "Обновите настройки и проверьте состояние подключения." };
  revalidatePath("/seller/cabinet");
  return { ok: true, message: "Настройки обновлены." };
}
