"use client";

import { useSyncExternalStore } from "react";
import { bulkSelection } from "@/components/bulk/selection-store";

/** مربع اختيار لصف واحد في جدول قابل للتحديد الجماعي. */
export function BulkRowCheckbox({ id, label }: { id: string; label: string }) {
  const selected = useSyncExternalStore(bulkSelection.subscribe, bulkSelection.getSnapshot, bulkSelection.getSnapshot);
  return (
    <input
      type="checkbox"
      className="h-4 w-4 cursor-pointer accent-red-700"
      checked={selected.has(id)}
      onChange={() => bulkSelection.toggle(id)}
      aria-label={`تحديد ${label}`}
    />
  );
}
