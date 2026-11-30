"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Archive, Eye, Pencil, Trash2, Loader2 } from "lucide-react";
import { notifyDataChanged } from "@/components/use-auto-refresh";

interface Props {
  articleId: string;
  slug: string;
  status: string;
  siteUrl: string;
  canArchive: boolean;
  /** ينقل المؤرشف إلى سلة المحذوفات — ويحتاج articles.delete. */
  canTrash: boolean;
}

/**
 * أزرار إجراءات الصف في قائمة المقالات.
 * مكوّن عميل صغير ومستقل (بيكبّر الـ JS بحاجة صغيرة جداً) وباقي الصفحة Server Component.
 *
 * المصطلحات مقصودة بدقة:
 *   أرشفة          → status = archived  (لسه في النظام، بيظهر في /articles/archived)
 *   نقل للسلة      → status = trash     (بيختفي من الأرشيف، يظهر في /trash)
 *   حذف نهائي      → DELETE من الداتابيز (Super Admin فقط، من /trash)
 */
export function ArticleRowActions({ articleId, slug, status, siteUrl, canArchive, canTrash }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState<"archive" | "trash" | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  /**
   * «نقل للسلة» ممنوع على مقال مش مؤرشف (الـ API بيفشل بـ 400)،
   * فبنؤرشفه الأول ثم ننقله — خطوتين متتاليتين بنفس الزر.
   */
  async function run(action: "archive" | "trash") {
    setBusy(action);
    setError(null);
    try {
      if (action === "trash") {
        if (status !== "archived") {
          const archive = await fetch(`/api/articles/${articleId}/archive`, { method: "POST", headers: { Accept: "application/json" } });
          if (!archive.ok) {
            const payload = await archive.json().catch(() => null);
            setError(payload?.error ?? "تعذر أرشفة المقال قبل نقله للسلة");
            return;
          }
        }
      }
      const response = await fetch(`/api/articles/${articleId}/${action}`, {
        method: "POST",
        headers: { Accept: "application/json" },
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        setError(payload?.error ?? "تعذر تنفيذ العملية");
        return;
      }
      setConfirming(false);
      startTransition(() => router.refresh());
      notifyDataChanged();
    } catch {
      setError("تعذر الاتصال بالسيرفر");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Link
        href={`/articles/edit/${articleId}`}
        className="flex items-center gap-1 font-bold text-red-700 hover:underline"
        title="تعديل"
      >
        <Pencil size={14} /> تعديل
      </Link>

      <a
        href={`${siteUrl}/article/${slug}`}
        target="_blank"
        rel="noreferrer"
        className="flex items-center gap-1 text-slate-600 hover:text-red-700 hover:underline"
        title="معاينة على الموقع"
      >
        <Eye size={14} /> معاينة
      </a>

      {canArchive && status !== "archived" && (
        <button
          type="button"
          onClick={() => void run("archive")}
          disabled={busy !== null}
          className="flex items-center gap-1 text-slate-600 hover:text-amber-700 hover:underline disabled:opacity-50"
          title="أرشفة المقال"
        >
          {busy === "archive" ? <Loader2 size={14} className="animate-spin" /> : <Archive size={14} />} أرشفة
        </button>
      )}

      {canTrash && status !== "trash" && (
        <button
          type="button"
          onClick={() => setConfirming(true)}
          disabled={busy !== null}
          className="flex items-center gap-1 text-slate-600 hover:text-amber-700 hover:underline disabled:opacity-50"
          title={status === "archived" ? "نقل المؤرشف إلى سلة المحذوفات" : "أرشفة ثم النقل لسلة المحذوفات"}
        >
          <Trash2 size={14} /> {status === "archived" ? "نقل للسلة" : "نقل لسلة المحذوفات"}
        </button>
      )}

      {error && <span className="text-xs font-bold text-red-700">{error}</span>}

      {confirming && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby={`confirm-title-${articleId}`}
          onClick={() => busy === null && setConfirming(false)}
        >
          <div className="w-full max-w-sm rounded-xl bg-white p-5 shadow-xl" onClick={(event) => event.stopPropagation()}>
            <h3 id={`confirm-title-${articleId}`} className="text-base font-bold text-slate-900">نقل المقال لسلة المحذوفات؟</h3>
            <p className="mt-2 text-sm text-slate-600">
              هيتم نقل المقال لسلة المحذوفات ومش بيظهر في الموقع. تقدر ترجعه من صفحة «سلة المحذوفات».
              {status !== "archived" && " وهنؤرشفه الأول تلقائياً."}
            </p>
            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => void run(status === "archived" ? "trash" : "archive")}
                disabled={busy !== null}
                className="flex h-10 flex-1 items-center justify-center gap-2 rounded-lg bg-red-700 font-bold text-white hover:bg-red-800 disabled:opacity-60"
              >
                {busy ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />} نعم، انقل للسلة
              </button>
              <button
                type="button"
                onClick={() => setConfirming(false)}
                disabled={busy !== null}
                className="h-10 flex-1 rounded-lg border border-slate-300 font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-60"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
