"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Loader2, Trash2 } from "lucide-react";

export interface AuditEntry {
  id: number;
  actor_id: string | null;
  action: string;
  target_table: string | null;
  target_id: string | null;
  created_at: string;
}

export function AuditLogTable({ entries, canDelete }: { entries: AuditEntry[]; canDelete: boolean }) {
  const router = useRouter();
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [pending, setPending] = useState<number[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  const allSelected = entries.length > 0 && entries.every((entry) => selected.has(entry.id));

  function toggle(id: number) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    setSelected(allSelected ? new Set() : new Set(entries.map((entry) => entry.id)));
  }

  async function confirmDelete() {
    if (!pending) return;
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch("/api/audit", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: pending }),
      });
      const result = await response.json().catch(() => ({})) as { error?: string; deleted?: number };
      if (!response.ok) throw new Error(result.error ?? "تعذر حذف العمليات.");
      setMessage({ kind: "ok", text: `اتحذفت ${result.deleted ?? pending.length} عملية من السجل.` });
      setSelected(new Set());
      setPending(null);
      router.refresh();
    } catch (reason) {
      setMessage({ kind: "error", text: reason instanceof Error ? reason.message : "تعذر حذف العمليات." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      {message && (
        <p role={message.kind === "error" ? "alert" : "status"} className={`rounded-lg border p-3 text-sm ${message.kind === "error" ? "border-red-200 bg-red-50 text-red-700" : "border-green-200 bg-green-50 text-green-800"}`}>{message.text}</p>
      )}
      {canDelete && selected.size > 0 && !pending && (
        <div className="glass flex flex-wrap items-center justify-between gap-3 p-3 text-sm">
          <span className="font-bold">{selected.size} عملية محددة</span>
          <div className="flex gap-2">
            <button type="button" className="btn btn-glass" onClick={() => setSelected(new Set())}>إلغاء التحديد</button>
            <button type="button" className="btn btn-danger" onClick={() => setPending([...selected])}><Trash2 size={15} />حذف المحدد</button>
          </div>
        </div>
      )}
      {pending && (
        <div role="alertdialog" aria-label="تأكيد الحذف" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
          <span className="flex items-center gap-2"><AlertTriangle size={18} aria-hidden />هتحذف {pending.length} عملية من السجل نهائيًا ومش هينفع ترجعها. متأكد؟</span>
          <div className="flex gap-2">
            <button type="button" className="btn btn-glass" disabled={busy} onClick={() => setPending(null)}>إلغاء</button>
            <button type="button" className="btn btn-danger" disabled={busy} onClick={() => void confirmDelete()}>{busy ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />}تأكيد الحذف</button>
          </div>
        </div>
      )}
      <div className="glass overflow-x-auto">
        <table className="glass-table">
          <thead>
            <tr>
              {canDelete && <th className="w-10"><input type="checkbox" aria-label="تحديد الكل" checked={allSelected} onChange={toggleAll} /></th>}
              <th>العملية</th><th>العنصر</th><th>معرّف الموظف</th><th>التاريخ</th>
              {canDelete && <th><span className="sr-only">إجراء</span></th>}
            </tr>
          </thead>
          <tbody>
            {entries.map((entry) => (
              <tr key={entry.id}>
                {canDelete && <td><input type="checkbox" aria-label="تحديد العملية" checked={selected.has(entry.id)} onChange={() => toggle(entry.id)} /></td>}
                <td className="font-bold">{entry.action}</td>
                <td>{entry.target_table ?? "—"}{entry.target_id ? ` / ${entry.target_id}` : ""}</td>
                <td className="max-w-48 truncate font-mono text-xs" dir="ltr">{entry.actor_id ?? "—"}</td>
                <td>{new Date(entry.created_at).toLocaleString("ar-EG")}</td>
                {canDelete && <td><button type="button" className="btn btn-glass" disabled={busy} onClick={() => setPending([entry.id])}><Trash2 size={15} />حذف</button></td>}
              </tr>
            ))}
            {entries.length === 0 && <tr><td colSpan={canDelete ? 6 : 4} className="py-10 text-center text-slate-500">لا توجد عمليات مسجلة.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
