"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, RotateCcw, Trash2 } from "lucide-react";
import { notifyDataChanged } from "@/components/use-auto-refresh";
import { BulkRowCheckbox } from "@/components/bulk/BulkRowCheckbox";
import { BulkSelectAll } from "@/components/bulk/BulkSelectAll";

export interface TrashedArticle {
  id: string;
  title: string;
  slug: string;
  trashed_at: string | null;
}

export function TrashActions({ articles }: { articles: TrashedArticle[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function restore(id: string, publish: boolean) {
    setBusy(id);
    setError("");
    try {
      const response = await fetch(`/api/trash/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ publish }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "تعذر استرجاع المقال.");
      notifyDataChanged();
      router.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "تعذر استرجاع المقال.");
    } finally {
      setBusy(null);
    }
  }

  async function hardDelete(id: string) {
    if (!window.confirm("هل تريد الحذف النهائي؟ لن يمكن الاسترجاع.")) return;
    setBusy(id);
    setError("");
    try {
      const response = await fetch(`/api/trash/${id}`, { method: "DELETE" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "تعذر الحذف النهائي.");
      notifyDataChanged();
      router.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "تعذر الحذف النهائي.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-3">
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <div className="glass overflow-x-auto">
        <table className="glass-table min-w-[620px]"><thead><tr><th className="w-10"><BulkSelectAll ids={articles.map((article) => article.id)} /></th><th>المقال</th><th>وقت النقل للسلة</th><th>إجراء</th></tr></thead>
          <tbody>{articles.map((article) => <tr key={article.id}>
            <td><BulkRowCheckbox id={article.id} label={article.title} /></td>
            <td className="font-bold">{article.title}</td>
            <td className="text-xs text-slate-500">{article.trashed_at ? new Date(article.trashed_at).toLocaleString("ar-EG") : "—"}</td>
            <td><div className="flex flex-wrap gap-3"><button type="button" onClick={() => void restore(article.id, false)} disabled={busy !== null} className="flex items-center gap-1 text-emerald-700"><RotateCcw size={15} />استرجاع مسودة</button><button type="button" onClick={() => void restore(article.id, true)} disabled={busy !== null} className="flex items-center gap-1 text-sky-700"><RotateCcw size={15} />استرجاع منشور</button><button type="button" onClick={() => void hardDelete(article.id)} disabled={busy !== null} className="flex items-center gap-1 text-red-700"><Trash2 size={15} />حذف نهائي</button>{busy === article.id && <Loader2 className="animate-spin" size={16} />}</div></td>
          </tr>)}
          {articles.length === 0 && <tr><td colSpan={4} className="py-10 text-center text-slate-500">سلة المحذوفات فارغة.</td></tr>}</tbody>
        </table>
      </div>
    </div>
  );
}