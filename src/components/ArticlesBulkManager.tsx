"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckSquare, Square } from "lucide-react";
import { ArticleRowActions } from "@/components/ArticleRowActions";
import type { ArticleRow, CategoryRow } from "@/lib/articles";
import { notifyDataChanged } from "@/components/use-auto-refresh";

type BulkAction = "publish" | "archive" | "trash" | "change_category";
const articleStatuses = [
  { value: "draft", label: "مسودة" },
  { value: "review", label: "مراجعة" },
  { value: "scheduled", label: "مجدول" },
  { value: "published", label: "منشور" },
  { value: "archived", label: "مؤرشف" },
  { value: "trash", label: "محذوف" },
];

const statusStyles: Record<string, string> = {
  draft: "bg-slate-100 text-slate-600",
  review: "bg-amber-50 text-amber-700",
  scheduled: "bg-sky-50 text-sky-700",
  published: "bg-emerald-50 text-emerald-700",
  archived: "bg-slate-100 text-slate-400",
};

interface Props {
  articles: ArticleRow[];
  categories: CategoryRow[];
  siteUrl: string;
  staffId: string;
  canSelect: boolean;
  canPublish: boolean;
  canArchive: boolean;
  canTrash: boolean;
  canChangeCategory: boolean;
}

export function ArticlesBulkManager({ articles, categories, siteUrl, staffId, canSelect, canPublish, canArchive, canTrash, canChangeCategory }: Props) {
  const router = useRouter();
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [action, setAction] = useState<BulkAction>("publish");
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const availableActions: { value: BulkAction; label: string }[] = [
    ...(canPublish ? [{ value: "publish" as const, label: "نشر" }] : []),
    ...(canArchive ? [{ value: "archive" as const, label: "أرشفة" }] : []),
    ...(canTrash ? [{ value: "trash" as const, label: "نقل لسلة المحذوفات" }] : []),
    ...(canChangeCategory ? [{ value: "change_category" as const, label: "تغيير القسم" }] : []),
  ];

  function toggleAll() {
    setSelected((current) => current.size === articles.length ? new Set() : new Set(articles.map((article) => article.id)));
  }

  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function runBulkAction() {
    if (action === "change_category" && !categoryId) return;
    if (action === "trash" && !window.confirm(`نقل ${selected.size} مقال إلى سلة المحذوفات؟`)) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/articles/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: [...selected], action, categoryId: action === "change_category" ? categoryId : undefined }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "تعذر تنفيذ الإجراء الجماعي.");
      setSelected(new Set());
      setMessage(`تم تنفيذ الإجراء على ${result.updated} مقال.`);
      notifyDataChanged();
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "تعذر تنفيذ الإجراء الجماعي.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      {canSelect && <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3">
        <button type="button" onClick={toggleAll} disabled={!articles.length || busy} className="btn btn-glass h-9 min-h-9 px-3">
          {selected.size === articles.length && articles.length > 0 ? <CheckSquare size={16} /> : <Square size={16} />}
          {selected.size === articles.length && articles.length > 0 ? "إلغاء تحديد الكل" : "تحديد الكل"}
        </button>
        <span className="text-sm text-slate-600">{selected.size} محدد</span>
        {selected.size > 0 && availableActions.length > 0 && <>
          <select value={action} onChange={(event) => setAction(event.target.value as BulkAction)} aria-label="الإجراء الجماعي" className="field min-w-48">
            {availableActions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
          {action === "change_category" && <select value={categoryId} onChange={(event) => setCategoryId(event.target.value)} aria-label="القسم الجديد" className="field min-w-48">
            {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
          </select>}
          <button type="button" onClick={() => void runBulkAction()} disabled={busy || (action === "change_category" && !categories.length)} className="btn btn-primary h-9 min-h-9 px-4">
            {busy ? "جارٍ التنفيذ…" : "تنفيذ"}
          </button>
        </>}
      </div>}
      <p role="status" aria-live="polite" className="min-h-5 text-sm text-slate-600">{message}</p>
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-right text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500"><tr>
            {canSelect && <th className="w-10 px-3 py-3"><span className="sr-only">تحديد</span></th>}
            <th className="px-4 py-3 font-bold">العنوان</th><th className="px-4 py-3 font-bold">القسم</th><th className="px-4 py-3 font-bold">الحالة</th><th className="px-4 py-3 font-bold">عاجل</th><th className="px-4 py-3 font-bold">آخر تعديل</th><th className="px-4 py-3 font-bold">إجراء</th>
          </tr></thead>
          <tbody>
            {articles.map((article) => <tr key={article.id} className="border-t border-slate-100 align-top">
              {canSelect && <td className="px-3 py-3"><input type="checkbox" checked={selected.has(article.id)} onChange={() => toggle(article.id)} aria-label={`تحديد ${article.title}`} className="h-4 w-4 accent-red-700" /></td>}
              <td className="max-w-md px-4 py-3"><p className="font-medium leading-6 text-slate-900">{article.title}</p><p className="mt-0.5 truncate text-xs text-slate-400" dir="ltr">/article/{article.slug}</p></td>
              <td className="px-4 py-3 text-slate-600">{article.categories?.name ?? "—"}</td>
              <td className="px-4 py-3"><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${statusStyles[article.status] ?? "bg-slate-100 text-slate-600"}`}>{articleStatuses.find((item) => item.value === article.status)?.label ?? article.status}</span></td>
              <td className="px-4 py-3">{article.is_breaking ? <span className="rounded-full bg-red-50 px-2 py-0.5 text-xs font-bold text-red-700">عاجل</span> : <span className="text-slate-300">—</span>}</td>
              <td className="px-4 py-3 text-xs text-slate-500">{new Date(article.updated_at).toLocaleString("ar-EG")}</td>
              <td className="px-4 py-3"><ArticleRowActions articleId={article.id} slug={article.slug} status={article.status} siteUrl={siteUrl} canArchive={canArchive || article.author_id === staffId} canTrash={canTrash} /></td>
            </tr>)}
            {articles.length === 0 && <tr><td colSpan={canSelect ? 7 : 6} className="px-4 py-10 text-center text-slate-500">لا توجد مقالات بعد.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}