import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { Messages } from "./messages";

it("opens the exact seller order and keeps buyer details out of the simulated message", () => {
  const request = {
    order_id: "40000000-0000-4000-8000-000000000001",
    event_date: "2027-01-12",
    phone: "+79991110001",
    address: "Тестовый адрес",
  };
  const html = renderToStaticMarkup(React.createElement(Messages, { messages: [request] }));
  expect(html).toContain("12 января");
  expect(html.replace(/<[^>]+>/g, "")).not.toContain("г..");
  expect(html).toContain("/seller/cabinet?tab=orders&amp;order=" + request.order_id);
  expect(html).toContain("Открыть заказ");
  expect(html).not.toContain(request.phone);
  expect(html).not.toContain(request.address);
});
