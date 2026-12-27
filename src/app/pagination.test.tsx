import { renderToReadableStream } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import Catalog from "./catalog/page";
import Requests from "./account/requests/page";
import Inquiries from "./admin/inquiries/page";
import { Workshop } from "@/features/seller/ui/workshop";

const reads = vi.hoisted(() => ({
  catalog: vi.fn(async () => ({ products: [], hasMore: true })),
  buyer: vi.fn(async () => ({ rows: [], hasMore: true })),
  admin: vi.fn(async () => ({ rows: [], hasMore: true })),
  seller: vi.fn(async () =>
    Array.from({ length: 21 }, (_, id) => ({
      id: String(id),
      stage: "completed",
      event_date: "2026-12-27",
      created_at: "2026-12-26T12:00:00Z",
      portions: 1,
      phone: "test",
    }))
  ),
}));
vi.mock("@/features/catalog", async () => ({
  ...(await import("@/features/catalog/lib/pagination")),
  getCatalogPageWithMore: reads.catalog,
}));
vi.mock("@/features/buyer", async () => ({
  ...(await import("@/features/buyer/lib/presentation")),
  listBuyerInquiries: reads.buyer,
  requireBuyerUser: async () => {},
}));
vi.mock("@/features/admin", async () => ({
  ...(await import("@/features/admin/lib/presentation")),
  listAdminInquiries: reads.admin,
}));
vi.mock("@/lib/auth/roles", () => ({ requireRole: async () => ({ roles: ["admin"] }) }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from: (table: string) => ({
      select: () =>
        table === "order_events"
          ? { in: () => ({ order: async () => ({ data: [], error: null }) }) }
          : { eq: () => ({ eq: async () => ({ count: 0 }) }) },
    }),
  }),
}));
vi.mock("@/features/seller/lib/repository", () => ({ getInbox: reads.seller }));
vi.mock("@/features/seller/ui/customers", () => ({
  Customers: ({ history }: { history: React.ReactNode }) => history,
}));
vi.mock("@/features/seller/ui/recipe", () => ({}));
vi.mock("@/features/seller/ui/inventory", () => ({}));
vi.mock("@/features/seller/ui/work-form", () => ({}));
vi.mock("@/features/seller/ui/settings", () => ({}));

async function links(element: React.ReactElement) {
  const stream = await renderToReadableStream(element);
  const html = await new Response(stream).text();
  return [...html.matchAll(/href="([^"]+)"/g)].map(
    ([, href = ""]) => new URL(href.replaceAll("&amp;", "&"), "https://example.test").searchParams
  );
}

describe("E01.1 — переходы между страницами", () => {
  it("оставляет первый номер и оба тега каталога", async () => {
    const urls = await links(
      await Catalog({
        searchParams: Promise.resolve({ page: ["003", "9"], tag: ["vegan", "nuts"] }),
      })
    );
    expect(reads.catalog).toHaveBeenLastCalledWith(3);
    expect(urls.find((p) => p.get("page") === "4")?.getAll("tag")).toEqual(["vegan", "nuts"]);
  });
  it("сбрасывает дробь, сохраняя статус запросов покупателя", async () => {
    const urls = await links(
      await Requests({ searchParams: Promise.resolve({ page: ["2.5", "9"], status: "completed" }) })
    );
    expect(reads.buyer).toHaveBeenLastCalledWith("completed", 1);
    expect(urls.find((p) => p.get("page") === "2")?.get("status")).toBe("completed");
  });
  it("возвращается в историю выбранного клиента мастера", async () => {
    const urls = await links(
      await Workshop({
        seller: "shop",
        slug: "shop",
        zone: "Europe/Moscow",
        params: { page: ["3", "9"], tab: "clients", client: "test-client" },
      })
    );
    expect(reads.seller).toHaveBeenLastCalledWith("shop", 3, undefined, "test-client");
    const back = urls.find((p) => p.get("page") === "2");
    expect(back?.get("tab")).toBe("clients");
    expect(back?.get("client")).toBe("test-client");
  });
  it("сохраняет стадию и дату в админке при ограничении большого номера", async () => {
    const urls = await links(
      await Inquiries({
        searchParams: Promise.resolve({ page: "999999", stage: "ready", date: "2028-02-29" }),
      })
    );
    expect(reads.admin).toHaveBeenLastCalledWith(expect.objectContaining({ page: 10000 }));
    const back = urls.find((p) => p.get("page") === "9999");
    expect(back?.get("stage")).toBe("ready");
    expect(back?.get("date")).toBe("2028-02-29");
  });
});

const last = Promise.resolve({ page: "10000" });
it.each([
  ["каталог", () => Catalog({ searchParams: last })],
  ["кабинет покупателя", () => Requests({ searchParams: last })],
  [
    "мастерская",
    () =>
      Workshop({ seller: "shop", slug: "shop", zone: "Europe/Moscow", params: { page: "10000" } }),
  ],
  ["админка", () => Inquiries({ searchParams: last })],
] as const)("%s — на предельной странице не предлагает переход на саму себя", async (_, render) => {
  const pages = (await links(await render())).map((p) => p.get("page"));
  expect(pages).toContain("9999");
  expect(pages).not.toContain("10001");
});
