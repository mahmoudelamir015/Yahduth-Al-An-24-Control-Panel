"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, RotateCcw, Trash2 } from "lucide-react";
import { notifyDataChanged } from "@/components/use-auto-refresh";
import { BulkRowCheckbox } from "@/components/bulk/BulkRowCheckbox";
import { BulkSelectAll } from "@/components/bulk/BulkSelectAll";

export interface ArchivedArticle {
  id: string;
  title: string;
  slug: string;
  status: string;
  archive_reason: string | null;
  updated_at: string;
}

export function ArchivedActions({ articles }: { articles: ArchivedArticle[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function act(id: string, method: "restore" | "trash") {
    setBusy(id);
    setError("");
    try {
      const response = method === "restore"
        ? await fetch(`/api/articles/${id}/restore`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ publish: false }) })
        : await fetch(`/api/articles/${id}/archive`, { method: "DELETE" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "تعذر تحديث المقال.");
      notifyDataChanged();
      router.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "تعذر تحديث المقال.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-3">
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <div className="glass overflow-x-auto">
        <table className="glass-table min-w-[620px]"><thead><tr><th className="w-10"><BulkSelectAll ids={articles.map((article) => article.id)} /></th><th>المقال</th><th>السبب</th><th>آخر تعديل</th><th>إجراء</th></tr></thead>
          <tbody>{articles.map((article) => <tr key={article.id}>
            <td><BulkRowCheckbox id={article.id} label={article.title} /></td>
            <td className="font-bold">{article.title}</td>
            <td>{article.archive_reason === "manual" ? "أرشفة يدويّة" : "حذف قسم"}</td>
            <td className="text-xs text-slate-500">{new Date(article.updated_at).toLocaleString("ar-EG")}</td>
            <td><div className="flex gap-3"><button type="button" onClick={() => void act(article.id, "restore")} disabled={busy !== null} className="flex items-center gap-1 text-emerald-700"><RotateCcw size={15} />استرجاع مسودة</button><button type="button" onClick={() => void act(article.id, "trash")} disabled={busy !== null} className="flex items-center gap-1 text-red-700"><Trash2 size={15} />نقل للسلة</button>{busy === article.id && <Loader2 className="animate-spin" size={16} />}</div></td>
          </tr>)}
          {articles.length === 0 && <tr><td colSpan={5} className="py-10 text-center text-slate-500">لا توجد مقالات مؤرشفة.</td></tr>}</tbody>
        </table>
      </div>
    </div>
  );
}