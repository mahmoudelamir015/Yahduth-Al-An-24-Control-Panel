"use client";

/**
 * مخزن تحديد بسيط للجداول (bulk selection).
 *
 * ليه مش React context؟ لأن صفوف الجدول بتترسم في Server Component، وكل
 * checkbox/زرار بيتحول لعميل لوحده — فمفيش شجرة context واحدة تجمعهم.
 * مخزن على مستوى الموديول + useSyncExternalStore بيخلّي كل الأجزاء تشوف نفس
 * التحديد من غير ما نلجأ لتحويل الجدول كله لعميل.
 */

type Listener = () => void;

let selected: ReadonlySet<string> = new Set();
const listeners = new Set<Listener>();

function emit(): void {
  for (const listener of listeners) listener();
}

export const bulkSelection = {
  subscribe(listener: Listener): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  getSnapshot(): ReadonlySet<string> {
    return selected;
  },
  toggle(id: string): void {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    selected = next;
    emit();
  },
  setMany(ids: readonly string[], on: boolean): void {
    const next = new Set(selected);
    for (const id of ids) {
      if (on) next.add(id);
      else next.delete(id);
    }
    selected = next;
    emit();
  },
  clear(): void {
    if (selected.size === 0) return;
    selected = new Set();
    emit();
  },
};
