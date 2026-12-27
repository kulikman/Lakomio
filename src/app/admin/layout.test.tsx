import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

import AdminLayout from "./layout";

vi.mock("@/lib/auth/roles", () => ({
  getCurrentRoles: async () => ({ id: "fixture", roles: ["admin"] }),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => {
    throw new Error("No profile in fixture");
  },
}));
vi.mock("@/features/admin", () => ({
  AdminNav: () => null,
  ROLE_LABELS: { admin: "Администратор" },
}));

it("оставляет основную область страницы корневому layout", async () => {
  const panel = await AdminLayout({ children: "Материалы раздела" });
  const html = renderToStaticMarkup(panel);
  expect(html).toContain("Материалы раздела");
  expect(html).not.toMatch(/<main\b|role="main"/);
});
