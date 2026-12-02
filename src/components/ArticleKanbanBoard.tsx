"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { GripVertical } from "lucide-react";
import type { ArticleRow } from "@/lib/articles";
import { notifyDataChanged } from "@/components/use-auto-refresh";

const columns = [
  { status: "draft", label: "مسودة", tone: "border-slate-300" },
  { status: "review", label: "مراجعة", tone: "border-amber-400" },
  { status: "scheduled", label: "مجدول", tone: "border-sky-400" },
  { status: "published", label: "منشور", tone: "border-emerald-500" },
] as const;

export function ArticleKanbanBoard({ articles, canPublish, canSchedule, canEdit, staffId }: { articles: ArticleRow[]; canPublish: boolean; canSchedule: boolean; canEdit: boolean; staffId: string }) {
  const router = useRouter();
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [pendingStatus, setPendingStatus] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  async function moveArticle(articleId: string, status: string) {
    setPendingStatus(articleId);
    setMessage("");
    try {
      const response = await fetch("/api/articles/status", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ articleId, status }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "تعذر تغيير حالة المقال.");
      notifyDataChanged();
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "تعذر تغيير حالة المقال.");
    } finally {
      setPendingStatus(null);
      setDraggedId(null);
    }
  }

  return (
    <div className="space-y-3">
      <p role="status" aria-live="polite" className="min-h-5 text-sm text-slate-600">{message}</p>
      <div className="grid items-start gap-4 md:grid-cols-2 2xl:grid-cols-4">
        {columns.map((column) => {
          const items = articles.filter((article) => article.status === column.status);
          return <section key={column.status} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); if (draggedId) void moveArticle(draggedId, column.status); }} className={`min-h-72 rounded-xl border-t-4 ${column.tone} bg-slate-100/70 p-3`}>
            <header className="mb-3 flex items-center justify-between"><h2 className="font-bold text-slate-900">{column.label}</h2><span className="rounded-full bg-white px-2 py-0.5 text-xs font-bold text-slate-600">{items.length}</span></header>
            <div className="space-y-2">
              {items.map((article) => {
                const canMove = canEdit || canPublish || canSchedule || article.author_id === staffId;
                return <article key={article.id} draggable={canMove && pendingStatus !== article.id} onDragStart={() => setDraggedId(article.id)} onDragEnd={() => setDraggedId(null)} className={`rounded-lg border border-slate-200 bg-white p-3 shadow-sm ${canMove ? "cursor-grab active:cursor-grabbing" : ""} ${pendingStatus === article.id ? "opacity-50" : ""}`}>
                  <div className="flex items-start gap-2"><GripVertical size={16} className="mt-1 shrink-0 text-slate-400" /><div className="min-w-0 flex-1"><Link href={`/articles/edit/${article.id}`} className="font-bold leading-6 text-slate-900 hover:text-red-700">{article.title}</Link><p className="mt-1 text-xs text-slate-500">{article.categories?.name ?? "بدون قسم"}</p></div></div>
                  {column.status === "scheduled" && article.scheduled_at && <time className="mt-2 block text-xs text-sky-700">{new Date(article.scheduled_at).toLocaleString("ar-EG")}</time>}
                </article>;
              })}
              {items.length === 0 && <p className="rounded-lg border border-dashed border-slate-300 p-5 text-center text-xs text-slate-500">اسحب مقالًا إلى هنا</p>}
            </div>
          </section>;
        })}
      </div>
      {!canPublish && !canSchedule && <p className="text-xs text-slate-500">نقل المقال إلى «مجدول» أو «منشور» يحتاج صلاحية الجدولة أو النشر.</p>}
    </div>
  );
}