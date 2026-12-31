import { useId, type ReactNode } from "react";
import { maxPackagingLines, type PackagingLine } from "../lib/recipe";
import { field, panel, quiet } from "./work-styles";

export function PackagingFields({
  title,
  rows,
  names,
  onChange,
  children,
}: {
  title: string;
  rows: PackagingLine[];
  names?: string[];
  onChange: (rows: PackagingLine[]) => void;
  children: ReactNode;
}) {
  const list = useId();
  function update(i: number, patch: Partial<PackagingLine>) {
    onChange(rows.map((row, n) => (n === i ? { ...row, ...patch } : row)));
  }
  return (
    <fieldset className={panel + " space-y-3"}>
      <legend className="font-bold">{title}</legend>
      <div className="space-y-2 text-sm">{children}</div>
      {names && (
        <datalist id={list}>
          {names.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
      )}
      {rows.map((row, i) => (
        <div key={i} className="grid gap-2 sm:grid-cols-2">
          <label>
            Название упаковки {i + 1}
            <input
              className={field}
              name="packagingName"
              list={names ? list : undefined}
              required
              maxLength={100}
              value={row.name}
              onChange={(e) => update(i, { name: e.target.value })}
              placeholder="Например, коробка 20 × 20"
            />
          </label>
          <label>
            Количество упаковки {i + 1}, шт.
            <input
              className={field}
              name="packagingPieces"
              required
              inputMode="numeric"
              pattern="[1-9][0-9]{0,4}"
              value={row.pieces}
              onChange={(e) => update(i, { pieces: e.target.value })}
            />
          </label>
          <button
            type="button"
            className={quiet}
            aria-label={`Убрать упаковку ${i + 1}`}
            onClick={() => onChange(rows.filter((_, n) => n !== i))}
          >
            Убрать
          </button>
        </div>
      ))}
      {rows.length < maxPackagingLines && (
        <button
          type="button"
          className={quiet}
          onClick={() => onChange([...rows, { name: "", pieces: "1" }])}
        >
          Добавить вид упаковки
        </button>
      )}
    </fieldset>
  );
}
