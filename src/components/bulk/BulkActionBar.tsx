"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Loader2, X } from "lucide-react";
import { bulkSelection } from "@/components/bulk/selection-store";

export interface BulkAction {
  /** المعرّف اللي بيتبعت للسيرفر. */
  id: string;
  label: string;
  /** لون الخطر للأفعال غير القابلة للرجوع بسهولة. */
  danger?: boolean;
  /** نص تأكيد مخصص — {count} بيتستبدل بعدد الصفوف المحددة. */
  confirmText?: string;
  /** نص نجاح مخصص — {count} بيتستبدل بعدد الصفوف اللي اتأثرت فعلًا. */
  successText?: string;
}

/** بيستبدل {count} بالعدد في نصوص الإجراءات المخصصة. */
function withCount(template: string, count: number): string {
  return template.replace(/\{count\}/g, String(count));
}

type Status = { kind: "idle" } | { kind: "running" } | { kind: "done"; message: string } | { kind: "error"; message: string };

/**
 * شريط الإجراءات الجماعية + نافذة تأكيد.
 *
 * بيظهر بس لما يكون في صفوف محددة. كل إجراء بيسأل تأكيد قبل التنفيذ،
 * والتنفيذ نفسه في /api/bulk اللي بيتحقق من الصلاحيات على السيرفر.
 */
export function BulkActionBar({
  entity,
  actions,
  entityLabel,
}: {
  entity: "articles" | "categories";
  actions: readonly BulkAction[];
  entityLabel: string;
}) {
  const router = useRouter();
  const selected = useSyncExternalStore(bulkSelection.subscribe, bulkSelection.getSnapshot, bulkSelection.getSnapshot);
  const [pending, setPending] = useState<BulkAction | null>(null);
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  // الخروج من الصفحة بيلغي التحديد — ما ينفعش ننفّذ على صفوف مش موجودة.
  useEffect(() => () => bulkSelection.clear(), []);

  const count = selected.size;
  if (count === 0 && status.kind !== "done") return null;

  async function run(action: BulkAction) {
    setPending(null);
    setStatus({ kind: "running" });
    try {
      const response = await fetch("/api/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entity, action: action.id, ids: Array.from(selected) }),
      });
      const payload = (await response.json().catch(() => null)) as { ok?: boolean; affected?: number; error?: string } | null;
      if (!response.ok || !payload?.ok) {
        setStatus({ kind: "error", message: payload?.error ?? "تعذر تنفيذ الإجراء." });
        return;
      }
      const affected = payload.affected ?? count;
      bulkSelection.clear();
      setStatus({
        kind: "done",
        message: action.successText
          ? withCount(action.successText, affected)
          : `تم تنفيذ «${action.label}» على ${affected} ${entityLabel}.`,
      });
      router.refresh();
      window.setTimeout(() => setStatus({ kind: "idle" }), 4000);
    } catch {
      setStatus({ kind: "error", message: "تعذر الاتصال بالسيرفر." });
    }
  }

  return (
    <>
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 px-4 py-3 shadow-lg backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-3">
          <span className="rounded-full bg-slate-900 px-3 py-1 text-sm font-bold text-white">{count} محدد</span>
          {actions.map((action) => (
            <button
              key={action.id}
              type="button"
              disabled={status.kind === "running"}
              onClick={() => setPending(action)}
              className={`rounded-lg px-3 py-2 text-sm font-bold disabled:opacity-50 ${
                action.danger ? "bg-red-700 text-white hover:bg-red-800" : "border border-slate-300 text-slate-700 hover:bg-slate-50"
              }`}
            >
              {action.label}
            </button>
          ))}
          {status.kind === "running" && <Loader2 size={18} className="animate-spin text-slate-500" aria-hidden />}
          {status.kind === "done" && <span className="text-sm font-bold text-emerald-700">{status.message}</span>}
          {status.kind === "error" && <span className="text-sm font-bold text-red-700">{status.message}</span>}
          <button
            type="button"
            onClick={() => bulkSelection.clear()}
            className="ms-auto inline-flex items-center gap-1 rounded-lg px-2 py-1 text-sm text-slate-500 hover:text-slate-700"
          >
            <X size={16} aria-hidden /> إلغاء التحديد
          </button>
        </div>
      </div>

      {pending && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" role="dialog" aria-modal="true" aria-labelledby="bulk-confirm-title">
          <div className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl">
            <div className="flex items-start gap-3">
              <span className={`rounded-full p-2 ${pending.danger ? "bg-red-50 text-red-600" : "bg-amber-50 text-amber-600"}`}>
                <AlertTriangle size={20} aria-hidden />
              </span>
              <div>
                <h2 id="bulk-confirm-title" className="font-bold text-slate-900">تأكيد «{pending.label}»</h2>
                <p className="mt-1 text-sm leading-6 text-slate-600">
                  {pending.confirmText ? withCount(pending.confirmText, count) : `هيتنفّذ الإجراء على ${count} ${entityLabel}. متأكد؟`}
                </p>
              </div>
            </div>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button type="button" onClick={() => setPending(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50">
                إلغاء
              </button>
              <button
                type="button"
                onClick={() => void run(pending)}
                className={`rounded-lg px-4 py-2 text-sm font-bold text-white ${pending.danger ? "bg-red-700 hover:bg-red-800" : "bg-slate-900 hover:bg-slate-800"}`}
              >
                تنفيذ
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
