import type { Customer } from "@/types/database";

export function csvCell(value: string | number | null) {
  const raw = String(value ?? "");
  const safe = /^\s*[=+@-]/u.test(raw) ? "'" + raw : raw;
  return '"' + safe.replaceAll('"', '""') + '"';
}
export function customerCsv(row: Customer) {
  return (
    [
      row.name,
      row.phone,
      row.contact,
      row.customer_kind === "external" ? "Внешний" : "Lakomio",
      row.preferences,
      row.requests,
      row.completed,
      row.last_seen,
    ]
      .map(csvCell)
      .join(";") + "\r\n"
  );
}
