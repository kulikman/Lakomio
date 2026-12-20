import { z } from "zod";

/**
 * What a confectioner types when applying.
 *
 * Deliberately small: no INN, no documents. The platform stores only the
 * decision, its author and a comment (see the Phase 1 closure design, §6).
 */
export const sellerApplicationSchema = z.object({
  display_name: z
    .string()
    .trim()
    .min(2, "Название от 2 символов")
    .max(80, "Название не длиннее 80 символов"),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, "Ссылка от 3 символов")
    .max(60, "Ссылка не длиннее 60 символов")
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Только латиница, цифры и дефис"),
  about: z
    .string()
    .trim()
    .max(2000, "Описание не длиннее 2000 символов")
    .optional()
    .transform((value) => (value ? value : undefined)),
  city_id: z.string().uuid("Выберите город"),
});

export type SellerApplicationInput = z.infer<typeof sellerApplicationSchema>;

export function requestSchema(today: string) {
  return z.object({
    brief: z.string().trim().min(3).max(1000),
    eventDate: z.iso.date().refine((date) => date >= today),
    portions: z.coerce.number().int().min(1).max(1000),
    budget: z.union([
      z.literal("").transform(() => null),
      z.coerce.number().int().min(1).max(10000000),
    ]),
  });
}
