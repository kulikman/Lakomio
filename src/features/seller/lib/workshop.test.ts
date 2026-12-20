import { it, expect } from "vitest";
import sharp from "sharp";
import { amount, monthGrid, nextSteps } from "./workshop";
import { normalizePhoto } from "./photo";

it("делит рубли на целые копейки без округления", () => {
  expect(amount.parse("2100,09")).toBe(210009);
  expect(amount.parse("12.3")).toBe(1230);
  for (const bad of ["0", "-1", "1.111", "Infinity", "1e3", ""])
    expect(amount.safeParse(bad).success).toBe(false);
});
it("строит календарь с понедельника, включая високосный февраль и границы года", () => {
  const feb = monthGrid("2028-02", "2028-01-30");
  expect(feb.offset).toBe(1);
  expect(feb.days.at(-1)).toBe("2028-02-29");
  expect(monthGrid("2026-12", "2026-12-20").next).toBe("2027-01");
  expect(monthGrid("2027-01", "2026-12-20").prev).toBe("2026-12");
  expect(monthGrid("2026-13", "2026-12-20").month).toBe("2026-12");
});
it("не позволяет пропускать этапы или продолжать завершённые заказы", () => {
  expect(nextSteps.request_submitted).not.toContain("confirmed");
  expect(nextSteps.quoted).toContain("confirmed");
  expect(nextSteps.completed).toEqual([]);
  expect(nextSteps.cancelled).toEqual([]);
});
it("перекодирует снимок в WebP, удаляет EXIF и отклоняет подмену содержимого", async () => {
  const source = await sharp({ create: { width: 50, height: 40, channels: 3, background: "red" } })
    .withMetadata()
    .jpeg()
    .toBuffer();
  const data = await normalizePhoto(
    new File([new Uint8Array(source)], "item.jpg", { type: "image/jpeg" })
  );
  const meta = await sharp(data).metadata();
  expect(meta.format).toBe("webp");
  expect(meta.exif).toBeUndefined();
  await expect(
    normalizePhoto(new File(["<svg/>"], "x.jpg", { type: "image/jpeg" }))
  ).rejects.toThrow();
  await expect(
    normalizePhoto(new File([new Uint8Array(5242881)], "x.png", { type: "image/png" }))
  ).rejects.toThrow();
});
