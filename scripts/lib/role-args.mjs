export const ROLES = ["buyer", "support", "moderator", "finance", "admin"];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Parses `grant-role` arguments: either a user UUID or a phone number, plus one
 * of the roles from `public.app_role`.
 *
 * Pure so the CLI stays a thin shell around Supabase.
 */
export function parseRoleArgs(argv) {
  const [rawTarget, role] = argv;

  if (!rawTarget) throw new Error("Укажите телефон (+79990000000) или UUID пользователя");
  if (!role) throw new Error(`Укажите роль: ${ROLES.join(", ")}`);
  if (role === "seller") throw new Error("Роль кондитера выдаётся при подтверждении заявки.");
  if (!ROLES.includes(role)) throw new Error(`Неизвестная роль: ${role}. Допустимые: ${ROLES.join(", ")}`);

  if (UUID.test(rawTarget)) return { userId: rawTarget, role };

  const phone = rawTarget.replace(/[\s()-]/g, "");
  if (!/^\+\d{10,15}$/.test(phone)) {
    throw new Error("Телефон должен быть в международном формате, например +79990000000");
  }

  return { phone, role };
}
