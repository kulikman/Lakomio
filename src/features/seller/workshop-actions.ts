"use server";

import { shoppingAdvance } from "./lib/shopping-list";

import { recipeSchema, summarizeRecipe } from "./lib/recipe";
import { materialQuantity } from "./lib/material-count";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth/roles";
import { requireConsents } from "@/lib/consent-store";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { limit } from "@/lib/rate-limit";
import { getOwnApplication } from "./lib/repository";
import { storefrontSchema } from "./lib/schema";
import { amount, dessert, stages, nextSteps } from "./lib/workshop";
import { normalizePhoto } from "./lib/photo";
import { externalCustomerSchema, manualOrderSchema } from "./lib/manual-order";
import { taskSchema } from "./lib/tasks";
import { bookingMessages, calendarSchema, repeatSchema } from "./lib/calendar";
import { rescheduleMessages, rescheduleSchema } from "./lib/reschedule";
import { calculateOrder, costingFormSchema, costingInputSchema } from "./lib/order-costing";
import { purchaseSchema } from "./lib/purchase";
import { hundredths, rubles } from "./lib/practice-pricing";

const messages: Record<string, string> = {
  missing: "Проверьте доступ и обновите страницу.",
  invalid: "Проверьте данные и текущий статус.",
  busy: "Сначала освободите занятые места.",
  full: "Все места заняты. Проверьте лимит на эту дату.",
  past: "Дата выдачи прошла.",
  stale: "Статус изменился. Обновите страницу.",
  note: "Заполните условия или причину.",
  price: "Укажите цену в рублях.",
  agreement: "Сначала согласуйте заказ с клиентом.",
  photo_required: "Для публикации добавьте фотографию.",
  limit: "В карточке уже десять фотографий.",
  photo: "Выберите статичное фото JPEG, PNG или WebP до 5 МБ и 32 Мп.",
  retry: "Слишком много загрузок. Попробуйте позже.",
  cleanup: "Карточка обновлена. Очистку файла нужно повторить на сервере.",
  slug_taken: "Такая ссылка уже занята, выберите другую.",
  closed: bookingMessages.closed!,
  too_soon: bookingMessages.too_soon!,
  week_full: bookingMessages.week_full!,
  calculation_required: "Цена связана с рецептом. Измените её через расчёт заказа.",
  recipe_stale:
    "Рецепт или закупочные цены изменились. Обновите исходный рецепт и проверьте расчёт.",
};
function result(code: string | null) {
  const ok = code === "ok";
  if (ok || code === "cleanup") {
    revalidatePath("/seller/cabinet");
    revalidatePath("/catalog", "layout");
  }
  return {
    ok,
    message: ok
      ? "Сохранено"
      : (messages[code ?? ""] ?? "Не удалось сохранить. Обновите страницу и повторите."),
  };
}

export async function workshopAction(form: FormData) {
  const actor = await requireRole(["seller"]);
  await requireConsents(actor.id, "/seller/cabinet");
  const shop = await getOwnApplication();
  if (shop?.status !== "verified") return result("missing");
  const db = await createClient();
  const action = form.get("op");
  if (action === "stocktake" || action === "material_use") {
    const token = z.uuid().safeParse(form.get("submission"));
    if (!token.success) return result("invalid");
    let saved;
    if (action === "stocktake") {
      const input = z
        .object({
          kind: z.enum(["ingredient", "packaging"]),
          unit: z.enum(["g", "ml", "pc"]),
          name: z.string().trim().min(1).max(100),
          counted: z.string(),
          reason: z.string().trim().min(1).max(300),
          before: z
            .string()
            .regex(/^(0|[1-9]\d{0,39})$/)
            .optional(),
        })
        .safeParse(Object.fromEntries(form));
      if (!input.success)
        return { ok: false, message: "Проверьте позицию, количество и причину пересчёта." };
      const p = input.data;
      const counted = materialQuantity(p.counted, p.unit);
      if (counted === null)
        return {
          ok: false,
          message: "Введите количество в выбранных единицах. Штуки указываются целыми.",
        };
      saved = await db.rpc("count_material", {
        p_token: token.data,
        p_kind: p.kind,
        p_name: p.name,
        p_unit: p.unit,
        p_before: p.before ?? null,
        p_actual: counted,
        p_reason: p.reason,
      });
    } else {
      const id = z.uuid().safeParse(form.get("id"));
      const names = form.getAll("materialName"),
        kinds = form.getAll("materialKind"),
        used = form.getAll("used"),
        loss = form.getAll("loss");
      if (
        !id.success ||
        !names.length ||
        names.length > 60 ||
        [kinds, used, loss].some((values) => values.length !== names.length)
      )
        return result("invalid");
      const lines = [];
      for (const [i, name] of names.entries()) {
        const kind = kinds[i];
        if (typeof name !== "string" || (kind !== "ingredient" && kind !== "packaging"))
          return result("invalid");
        const unit = kind === "ingredient" ? "g" : "pc";
        const used100 = materialQuantity(String(used[i]), unit),
          loss100 = materialQuantity(String(loss[i]), unit);
        if (used100 === null || loss100 === null)
          return { ok: false, message: `Проверьте расход и потери для позиции «${name}».` };
        lines.push({ name, kind, used100, loss100 });
      }
      saved = await db.rpc("use_order_materials", {
        p_token: token.data,
        p_order: id.data,
        p_lines: lines,
      });
    }
    if (saved.error)
      return { ok: false, message: "Ответ не получен. Повторите сохранение с теми же данными." };
    if (saved.data === "stale")
      return {
        ok: false,
        message: form.has("before")
          ? "Остаток уже изменился. Обновите страницу и сверьте новое количество."
          : "Позиция уже есть на складе. Вернитесь к остаткам и выберите «Инвентаризация» в её карточке.",
      };
    if (saved.data === "shortage")
      return {
        ok: false,
        message:
          "Запаса не хватает с учётом других заказов. Проверьте расход, поступления и фактический остаток.",
      };
    if (saved.data === "posted") {
      revalidatePath("/seller/cabinet");
      return { ok: false, message: "Расход по заказу уже записан. Откройте историю списания." };
    }
    if (saved.data !== "ok") return result(saved.data);
    revalidatePath("/seller/cabinet");
    return action === "stocktake"
      ? {
          ok: true,
          message: "Пересчёт сохранён",
          href: "/seller/cabinet?tab=materials&purchases=movements" as const,
        }
      : { ok: true, message: "Расход записан" };
  }
  if (action === "purchase") {
    const input = purchaseSchema.safeParse(Object.fromEntries(form));
    if (!input.success)
      return { ok: false, message: "Проверьте название, фасовку, сумму и причину исправления." };
    const p = input.data;
    const { data, error } = await db.rpc("record_purchase", {
      p_token: p.submission,
      p_receipt: p.receipt ?? null,
      p_version: p.version,
      p_day: p.date,
      p_kind: p.kind,
      p_name: p.name,
      p_supplier: p.supplier,
      p_packs: Number(p.packs),
      p_unit: p.unit,
      p_size: hundredths(p.size),
      p_amount: hundredths(p.total),
      p_free: p.free === "on",
      p_reason: p.reason,
    });
    if (error)
      return { ok: false, message: "Ответ не получен. Повторите сохранение с теми же данными." };
    if (data === "stale")
      return {
        ok: false,
        message: "Покупка уже исправлена. Откройте её заново и проверьте последнюю версию.",
      };
    if (data !== "ok") return result(data);
    revalidatePath("/seller/cabinet");
    const from = z.iso.date().safeParse(form.get("planFrom"));
    const to = z.iso.date().safeParse(form.get("planTo"));
    if (!p.receipt && from.success && to.success && from.data <= to.data) {
      const advance = shoppingAdvance(form.get("advance"));
      return {
        ok: true,
        message: "Приёмка записана",
        href: `/seller/cabinet?tab=materials&purchases=plan&from=${from.data}&to=${to.data}${advance ? `&advance=${advance}` : ""}&received=${p.submission}` as const,
      };
    }
    return {
      ok: true,
      message: "Покупка записана",
      href: `/seller/cabinet?tab=materials&receipt=${p.receipt ?? p.submission}` as const,
    };
  }
  if (action === "order_calculation") {
    const names = form.getAll("packagingName");
    const quantities = form.getAll("packagingPieces");
    if (names.length !== quantities.length)
      return { ok: false, message: "Проверьте название и количество каждой упаковки." };
    const parsed = costingFormSchema.safeParse({
      ...Object.fromEntries(form),
      ...(names.length && {
        packagingLines: names.map((name, i) => ({ name, pieces: quantities[i] })),
      }),
    });
    const expected = String(form.get("recipe") ?? "");
    if (!parsed.success || form.get("reviewed") !== "on" || expected.length > 200000)
      return { ok: false, message: "Проверьте вес, расходы, труд, скидку и условия предложения." };
    const p = parsed.data;
    const finish = () => {
      result("ok");
      return {
        ok: true,
        message: "Расчёт и предложение сохранены. Передайте условия клиенту.",
        href: `/seller/cabinet?tab=orders&order=${p.id}`,
      } as const;
    };
    let previous;
    try {
      previous = recipeSchema.safeParse(JSON.parse(expected));
    } catch {
      return result("invalid");
    }
    if (!previous.success) return result("invalid");
    const input = costingInputSchema.parse(p);
    const prior = await db
      .from("order_calculations")
      .select("inquiry_id,product_id,work_version,input,recipe,note")
      .eq("seller_id", shop.id)
      .eq("submission_id", p.submission)
      .maybeSingle();
    if (prior.error) return result(null);
    if (prior.data) {
      const old = prior.data;
      const oldRecipe = recipeSchema.safeParse(old.recipe);
      const oldInput = costingInputSchema.safeParse(old.input);
      if (
        old.inquiry_id !== p.id ||
        old.product_id !== p.item ||
        old.work_version !== p.version ||
        old.note !== p.note ||
        !oldRecipe.success ||
        !oldInput.success ||
        JSON.stringify(oldInput.data) !== JSON.stringify(input) ||
        JSON.stringify(oldRecipe.data) !== JSON.stringify(previous.data)
      )
        return result("invalid");
      return finish();
    }
    const [item, saved] = await Promise.all([
      db.rpc("my_items", {}).eq("id", p.item).maybeSingle(),
      db.rpc("my_recipe", { p_item: p.item }),
    ]);
    if (item.error || saved.error) return result(null);
    if (!item.data || item.data.status === "archived") return result("missing");
    const recipe = recipeSchema.safeParse(saved.data);
    if (
      !recipe.success ||
      !previous.success ||
      JSON.stringify(previous.data) !== JSON.stringify(recipe.data)
    )
      return result("recipe_stale");
    const calculation = calculateOrder(recipe.data, input);
    if (!calculation)
      return {
        ok: false,
        message:
          "Проверьте рецепт, выход партии и закупочные цены. Расчёт выходит за допустимые пределы или неполон.",
      };
    if (calculation.price === null)
      return {
        ok: false,
        message: `Цена после скидки не может быть ниже ${rubles(calculation.minimum)} — расходов и труда.`,
      };
    // The browser supplies inputs only. Costs and the private recipe come from owner-scoped reads.
    const source = { ...(saved.data as Record<string, import("@/types/database").Json>) };
    delete source.confirmed;
    const { data, error } = await createAdminClient().rpc("save_order_calculation", {
      p_actor: actor.id,
      p_id: p.id,
      p_item: p.item,
      p_version: p.version,
      p_token: p.submission,
      p_recipe: source,
      p_input: input,
      p_snapshot: { title: item.data.title, recipe: recipe.data, input, result: calculation },
      p_note: p.note,
      p_minimum: calculation.minimum,
      p_price: calculation.price,
    });
    if (error)
      return {
        ok: false,
        message: "Ответ не получен. Проверьте заказ или повторите сохранение с теми же данными.",
      };
    if (data !== "ok") return result(data);
    return finish();
  }
  if (action === "reschedule") {
    const token = z.uuid().safeParse(form.get("submission"));
    const { data: city } = await db
      .from("cities")
      .select("timezone")
      .eq("id", shop.city_id)
      .eq("active", true)
      .maybeSingle();
    if (!city) return result("missing");
    const today = new Intl.DateTimeFormat("sv-SE", { timeZone: city.timezone }).format(new Date());
    const input = rescheduleSchema(today).safeParse(Object.fromEntries(form));
    if (!input.success || !token.success)
      return { ok: false, message: "Проверьте новую дату, причину и согласование переноса." };
    const p = input.data;
    const { data, error } = await db.rpc("reschedule_order", {
      p_id: p.id,
      p_token: token.data,
      p_version: p.version,
      p_day: p.eventDate,
      p_note: p.note,
      p_agreed: true,
    });
    if (error)
      return {
        ok: false,
        message: "Ответ не получен. Проверьте заказ или повторите сохранение с теми же данными.",
      };
    if (data !== "ok")
      return {
        ok: false,
        message:
          rescheduleMessages[data ?? "missing"] ?? "Не удалось перенести заказ. Обновите страницу.",
      };
    result("ok");
    return {
      ok: true,
      message: "Дата перенесена. Проверьте сроки связанных дел.",
      href: `/seller/cabinet?tab=orders&order=${p.id}` as const,
    };
  }
  if (
    ["calendar_rules", "vacation_create", "vacation_cancel", "repeat_order"].includes(
      String(action)
    )
  ) {
    const lost = {
      ok: false,
      message: "Ответ не получен. Обновите список или повторите сохранение с теми же данными.",
    };
    const finish = (code: string | null) => {
      if (code === "busy")
        return {
          ok: false,
          message:
            "Есть уже принятые заказы. Нельзя закрыть их даты или поставить лимит ниже занятого. Проверьте календарь.",
        };
      if (code === "stale")
        return {
          ok: false,
          message: "Настройки изменились на другом устройстве. Обновите страницу.",
        };
      if (code && code !== "open" && bookingMessages[code])
        return { ok: false, message: bookingMessages[code] };
      return result(code);
    };
    if (action === "calendar_rules") {
      const input = calendarSchema.safeParse({
        ...Object.fromEntries(form),
        days: form.getAll("days"),
      });
      if (!input.success) return result("invalid");
      const p = input.data;
      const { data, error } = await db.rpc("save_workshop_calendar", {
        p_days: p.days,
        p_daily: p.daily,
        p_weekly: p.weekly,
        p_notice: p.notice,
        p_version: p.version,
      });
      return error ? lost : finish(data);
    }
    if (action === "vacation_cancel") {
      const id = z.uuid().safeParse(form.get("id"));
      if (!id.success) return result("invalid");
      const { data, error } = await db.rpc("cancel_workshop_vacation", { p_id: id.data });
      return error ? lost : finish(data);
    }
    const token = z.uuid().safeParse(form.get("submission"));
    if (!token.success) return result("invalid");
    if (action === "vacation_create") {
      const from = z.iso.date().safeParse(form.get("from"));
      const to = z.iso.date().safeParse(form.get("to"));
      if (!from.success || !to.success || to.data < from.data) return result("invalid");
      const { data, error } = await db.rpc("add_workshop_vacation", {
        p_token: token.data,
        p_from: from.data,
        p_to: to.data,
      });
      return error ? lost : finish(data);
    }
    const { data: city } = await db
      .from("cities")
      .select("timezone")
      .eq("id", shop.city_id)
      .eq("active", true)
      .maybeSingle();
    if (!city) return result("missing");
    const today = new Intl.DateTimeFormat("sv-SE", { timeZone: city.timezone }).format(new Date());
    const input = repeatSchema(today).safeParse(Object.fromEntries(form));
    if (!input.success)
      return {
        ok: false,
        message: "Проверьте новую дату, цену, условия и отметку о проверке деталей.",
      };
    const p = input.data;
    const { data, error } = await db.rpc("repeat_order", {
      p_source: p.source,
      p_token: token.data,
      p_date: p.eventDate,
      p_time: p.eventTime,
      p_portions: p.portions,
      p_brief: p.brief,
      p_price: p.price,
      p_terms: p.terms,
    });
    if (error) return lost;
    if (data?.code === "ok" && z.uuid().safeParse(data.id).success) {
      result("ok");
      return {
        ok: true,
        message: "Повтор записан. Подтвердите его после согласования.",
        href: `/seller/cabinet?tab=orders&order=${data.id}` as const,
      };
    }
    return finish(data?.code ?? "invalid");
  }
  if (action === "task_create" || action === "task_change") {
    const retry = {
      ok: false,
      message: "Ответ не получен. Обновите список или повторите сохранение с теми же данными.",
    };
    if (action === "task_create") {
      const input = taskSchema.safeParse(Object.fromEntries(form));
      const token = z.uuid().safeParse(form.get("submission"));
      if (!input.success || !token.success)
        return { ok: false, message: "Укажите название и корректную дату и время дела." };
      const [kind = "", link] = input.data.link.split(":");
      const { data, error } = await db.rpc("create_workshop_task", {
        p_token: token.data,
        p_title: input.data.title,
        p_due: input.data.due,
        p_kind: kind,
        p_link: link ?? null,
      });
      return error
        ? retry
        : data
          ? result("ok")
          : { ok: false, message: "Проверьте срок и доступ к связанному заказу или клиенту." };
    }
    const id = z.uuid().safeParse(form.get("id"));
    const version = z.coerce.number().int().min(1).max(2147483646).safeParse(form.get("version"));
    const complete = form.get("complete") === "yes";
    const due = taskSchema.shape.due.safeParse(form.get("due"));
    if (!id.success || !version.success || (!complete && !due.success)) return result("invalid");
    const { data, error } = await db.rpc("change_workshop_task", {
      p_id: id.data,
      p_version: version.data,
      p_complete: complete,
      p_due: complete ? null : due.data!,
    });
    if (error) return retry;
    if (data === "stale" || data === "completed")
      return {
        ok: false,
        message: "Дело уже изменено или выполнено на другом устройстве. Обновите страницу.",
      };
    return result(data);
  }
  if (action === "external_customer" || action === "manual_order") {
    const token = z.uuid().safeParse(form.get("submission"));
    const editing = action === "external_customer" && form.has("id");
    const id = z.uuid().safeParse(form.get("id"));
    if ((!editing && !token.success) || (editing && !id.success)) return result("invalid");
    if (action === "external_customer") {
      const version = z.coerce.number().int().min(1).max(2147483647).safeParse(form.get("version"));
      if (editing && !version.success) return result("invalid");
      const input = externalCustomerSchema.safeParse(Object.fromEntries(form));
      if (!input.success)
        return { ok: false, message: "Проверьте имя, телефон и длину контактов." };
      const { name, phone, contact, preferences } = input.data;
      const { data, error } = await db.rpc("save_external_customer", {
        p_id: editing ? id.data! : null,
        p_token: token.data ?? null,
        p_name: name,
        p_phone: phone,
        p_contact: contact,
        p_preferences: preferences,
        p_version: editing ? version.data! : null,
      });
      if (!error && editing && !data)
        return {
          ok: false,
          message: "Карточка изменилась или недоступна. Обновите страницу перед повтором.",
        };
      return error
        ? { ok: false, message: "Ответ не получен. Повторите сохранение с теми же данными." }
        : result(data ? "ok" : "invalid");
    }
    const { data: city } = await db
      .from("cities")
      .select("timezone")
      .eq("id", shop.city_id)
      .eq("active", true)
      .maybeSingle();
    if (!city) return result("missing");
    const today = new Intl.DateTimeFormat("sv-SE", { timeZone: city.timezone }).format(new Date());
    const input = manualOrderSchema(today).safeParse(Object.fromEntries(form));
    if (!input.success)
      return { ok: false, message: "Проверьте клиента, источник, дату, время, описание и цену." };
    const p = input.data;
    const { data, error } = await db.rpc("create_manual_order", {
      p_token: token.data!,
      p_customer: p.customer,
      p_name: p.name,
      p_phone: p.phone,
      p_contact: p.contact,
      p_preferences: p.preferences,
      p_source: p.source,
      p_date: p.eventDate,
      p_time: p.eventTime,
      p_portions: p.portions,
      p_brief: p.brief,
      p_price: p.price,
    });
    return error
      ? {
          ok: false,
          message: "Ответ не получен. Проверьте очередь и повторите сохранение с теми же данными.",
        }
      : result(data ? "ok" : "invalid");
  }
  if (action === "capacity") {
    const day = z.iso.date().safeParse(form.get("day"));
    const slots = z
      .union([
        z.literal("").transform(() => null),
        z
          .string()
          .regex(/^\d{1,3}$/)
          .transform(Number),
      ])
      .safeParse(form.get("slots"));
    if (!day.success || !slots.success) return result("invalid");
    const version = z.coerce.number().int().min(0).max(2147483646).safeParse(form.get("version"));
    if (form.has("version") && !version.success) return result("invalid");
    const { data } =
      form.has("version") && version.success
        ? await db.rpc("set_day_override", {
            p_day: day.data,
            p_slots: slots.data,
            p_version: version.data,
          })
        : await db.rpc("set_day_limit", { p_day: day.data, p_slots: slots.data });
    if (data === "stale")
      return {
        ok: false,
        message: "Лимит этой даты изменился на другом устройстве. Обновите страницу.",
      };
    return result(data);
  }
  if (action === "settings") {
    const input = storefrontSchema.safeParse({
      display_name: form.get("display_name") ?? "",
      slug: form.get("slug") ?? "",
      about: form.get("about") ?? undefined,
      city_id: form.get("city_id") ?? "",
    });
    if (!input.success) {
      return {
        ok: false,
        message: input.error.issues[0]?.message ?? "Проверьте поля настроек витрины.",
      };
    }
    const { data } = await db.rpc("update_seller_profile", {
      p_city: input.data.city_id,
      p_slug: input.data.slug,
      p_name: input.data.display_name,
      p_about: input.data.about ?? null,
    });
    return result(data);
  }
  const id = z.uuid().safeParse(form.get("id"));
  if (action === "save") {
    const input = dessert.safeParse(Object.fromEntries(form));
    if (!input.success || (!id.success && form.has("id"))) return result("invalid");
    const token = z.uuid().safeParse(form.get("submission"));
    if (!id.success && !token.success) return result("invalid");
    const p = input.data;
    const { data } = await db.rpc("save_item", {
      p_id: id.data ?? null,
      p_token: id.success ? null : (token.data ?? null),
      p_title: p.title,
      p_description: p.description,
      p_price: p.price,
      p_hours: p.hours,
      p_weight: p.weight,
      p_portions: p.portions,
    });
    return result(data ? "ok" : "missing");
  }
  if (!id.success) return result("invalid");
  if (action === "recipe") {
    const raw = form.get("payload");
    if (typeof raw !== "string" || raw.length > 100000) return result("invalid");
    let payload: unknown;
    try {
      payload = JSON.parse(raw);
    } catch {
      return result("invalid");
    }
    const parsed = recipeSchema.safeParse(payload);
    if (!parsed.success) return result("invalid");
    const { label } = summarizeRecipe(parsed.data);
    if (label.composition.length > 5000 || label.allergens.length > 2000)
      return {
        ok: false,
        message: "Сократите состав до 5000 знаков, а список аллергенов до 2000.",
      };
    const { data } = await createAdminClient().rpc("save_recipe", {
      p_actor: actor.id,
      p_item: id.data,
      p_data: parsed.data,
      p_composition: label.composition,
      p_allergens: label.allergens,
      p_nutrition: label.nutrition,
      p_confirm: form.get("confirmed") === "on",
    });
    return result(data ? "ok" : "missing");
  }
  if (action === "customer") {
    const input = z
      .object({ name: z.string().trim().max(100), preferences: z.string().trim().max(1000) })
      .safeParse(Object.fromEntries(form));
    if (!input.success) return result("invalid");
    const { data } = await db.rpc("save_customer", {
      p_customer: id.data,
      p_name: input.data.name,
      p_preferences: input.data.preferences,
    });
    return result(data ? "ok" : "missing");
  }
  if (action === "transition") {
    const from = stages.safeParse(form.get("from"));
    const to = stages.safeParse(form.get("to"));
    if (!from.success || !to.success || !nextSteps[from.data].includes(to.data))
      return result("invalid");
    const price = amount.safeParse(form.get("price"));
    if (to.data === "quoted" && !price.success) return result("price");
    const note =
      to.data === "confirmed"
        ? form.get("agreed") === "on"
          ? "Согласовано с клиентом вне платформы"
          : null
        : String(form.get("note") ?? "").trim() || null;
    if (note && note.length > 500) return result("invalid");
    const { data } = await db.rpc("move_order", {
      p_id: id.data,
      p_from: from.data,
      p_to: to.data,
      p_note: note,
      p_price: to.data === "quoted" ? (price.data ?? null) : null,
      p_version: z.coerce.number().int().positive().safeParse(form.get("version")).data ?? null,
    });
    return result(data);
  }
  if (action === "upload") {
    const file = form.get("photo");
    if (!(file instanceof File)) return result("photo");
    if (!(await limit("upload:" + actor.id, { limit: 30, windowMs: 600000 })).success)
      return result("retry");
    const { data: owned } = await db
      .rpc("my_items", {})
      .eq("id", id.data)
      .eq("status", "draft")
      .maybeSingle();
    if (!owned) return result("missing");
    const image = await normalizePhoto(file).catch(() => null);
    if (!image) return result("photo");
    const admin = createAdminClient();
    const bucket = admin.storage.from("product-drafts");
    const photo = randomUUID();
    const path = "products/" + owned.id + "/" + photo + ".webp";
    const { error } = await bucket.upload(path, image, {
      contentType: "image/webp",
      upsert: false,
    });
    if (error) return result(null);
    const { data, error: attachError } = await admin.rpc("attach_photo", {
      p_actor: actor.id,
      p_item: owned.id,
      p_photo: photo,
    });
    // A transport error can hide a committed row. Never remove its object blindly.
    if (!attachError && data !== "ok") await bucket.remove([path]);
    return result(data);
  }
  const op = z.enum(["cover", "remove", "publish", "restore", "archive"]).safeParse(action);
  if (!op.success) return result("invalid");
  const photo = z.uuid().safeParse(form.get("photo"));
  if ((op.data === "cover" || op.data === "remove") && !photo.success) return result("missing");
  const target =
    op.data === "remove" && photo.success
      ? (await db.rpc("my_photos", {}).eq("id", photo.data).eq("product_id", id.data).maybeSingle())
          .data
      : null;
  if (op.data === "remove" && !target) return result("missing");
  const { data } = await db.rpc("change_item", {
    p_item: id.data,
    p_action: op.data,
    p_photo: photo.data ?? null,
  });
  if (data === "ok" && target?.managed) {
    const { error } = await createAdminClient()
      .storage.from("product-drafts")
      .remove([target.storage_path]);
    if (error) return result("cleanup");
  }
  return result(data);
}
