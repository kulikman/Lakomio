import type { ProductLabel } from "@/types/database";

export function Composition({ label }: { label: Omit<ProductLabel, "product_id"> }) {
  const n = label.nutrition;
  return (
    <div className="mt-3 space-y-2 text-sm leading-5 wrap-anywhere">
      <p>
        <strong>Состав</strong> · {label.composition}
      </p>
      <p>
        <strong>Аллергены</strong> · {label.allergens || "Не указаны. Уточните у кондитера."}
      </p>
      <p className="text-xs">
        Возможен перекрёстный контакт. Уточните условия приготовления у кондитера.
      </p>
      {n && (
        <p>
          <strong>На 100 г</strong> · {n.kcal} ккал · белки {n.protein} г · жиры {n.fat} г ·
          углеводы {n.carbs} г
        </p>
      )}
    </div>
  );
}
