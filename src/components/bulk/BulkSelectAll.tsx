"use client";

import { useSyncExternalStore } from "react";
import { bulkSelection } from "@/components/bulk/selection-store";

/** مربع «تحديد الكل» في رأس الجدول — بيحدد صفوف الصفحة الحالية فقط. */
export function BulkSelectAll({ ids }: { ids: readonly string[] }) {
  const selected = useSyncExternalStore(bulkSelection.subscribe, bulkSelection.getSnapshot, bulkSelection.getSnapshot);
  const allSelected = ids.length > 0 && ids.every((id) => selected.has(id));
  const someSelected = ids.some((id) => selected.has(id));

  return (
    <input
      type="checkbox"
      className="h-4 w-4 cursor-pointer accent-red-700"
      checked={allSelected}
      ref={(element) => {
        if (element) element.indeterminate = !allSelected && someSelected;
      }}
      onChange={() => bulkSelection.setMany(ids, !allSelected)}
      aria-label={allSelected ? "إلغاء تحديد الكل" : "تحديد الكل"}
    />
  );
}
