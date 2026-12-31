import { z } from "zod";

export function customerFilters(input: unknown) {
  const parsed = z
    .object({
      q: z
        .string()
        .trim()
        .max(100)
        .regex(/^[^\u0000-\u001f\u007f]*$/)
        .default(""),
      segment: z.enum(["all", "new", "repeat", "inactive"]).default("all"),
      days: z
        .string()
        .regex(/^\d{1,3}$/)
        .transform(Number)
        .pipe(z.number().int().min(1).max(365))
        .default(90),
    })
    .safeParse(input);
  return parsed.success ? parsed.data : null;
}

// Explicit case variants also work when the database uses the C locale.
function literalPattern(value: string) {
  return Array.from(value, (char) => {
    const variants = [...new Set([char.toLowerCase(), char.toUpperCase()])];
    const escaped = variants.map((text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    return escaped.length === 1 ? escaped[0] : "(?:" + escaped.join("|") + ")";
  }).join("");
}

// Quoted values preserve punctuation in the PostgREST filter grammar.
export function customerSearch(query: string) {
  if (!query) return "";
  const literal = literalPattern(query);
  const filters = ["name", "contact"].map(
    (column) => column + ".imatch." + JSON.stringify(literal)
  );
  if (/^[+\d\s().-]+$/.test(query)) {
    let digits = query.replace(/\D/g, "");
    if (!query.trim().startsWith("+") && digits.length === 11 && digits.startsWith("8"))
      digits = "7" + digits.slice(1);
    if (digits) filters.push("phone.imatch." + JSON.stringify(digits));
  }
  return filters.join(",");
}
