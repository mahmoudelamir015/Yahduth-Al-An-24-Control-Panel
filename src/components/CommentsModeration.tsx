"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Flag, RotateCcw } from "lucide-react";
import { notifyDataChanged } from "@/components/use-auto-refresh";

interface CommentRow {
  id: string;
  article_id: string;
  author_name: string;
  author_email: string;
  content: string;
  status: string;
  created_at: string;
  articles: { title: string; slug: string } | null;
}

const statusNames: Record<string, string> = { pending: "قيد المراجعة", approved: "معتمد", spam: "Spam", rejected: "مرفوض" };

export function CommentsModeration({ comments }: { comments: CommentRow[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function moderate(id: string, status: "pending" | "approved" | "spam") {
    setBusy(id);
    setError("");
    try {
      const response = await fetch(`/api/comments/${id}/moderate`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "تعذر تحديث التعليق.");
      notifyDataChanged();
      router.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "تعذر تحديث التعليق.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-3">
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <div className="overflow-x-auto rounded-xl border border-white/50 bg-white/60 shadow-sm backdrop-blur-md">
        <table className="w-full min-w-[720px] text-right text-sm">
          <thead className="bg-white/60 text-xs text-slate-600"><tr><th className="px-4 py-3">التعليق</th><th className="px-4 py-3">المقال</th><th className="px-4 py-3">الحالة</th><th className="px-4 py-3">الإجراء</th></tr></thead>
          <tbody>{comments.map((comment) => <tr key={comment.id} className="border-t border-slate-200/60 align-top">
            <td className="max-w-md px-4 py-3"><p className="font-bold">{comment.author_name}</p><p className="text-xs text-slate-500" dir="ltr">{comment.author_email}</p><p className="mt-2 whitespace-pre-wrap leading-6">{comment.content}</p><time className="mt-2 block text-xs text-slate-400" dateTime={comment.created_at}>{new Date(comment.created_at).toLocaleString("ar-EG")}</time></td>
            <td className="px-4 py-3">{comment.articles?.title ?? comment.article_id}</td>
            <td className="px-4 py-3"><span className="chip border border-slate-200 bg-white/70">{statusNames[comment.status] ?? comment.status}</span></td>
            <td className="px-4 py-3"><div className="flex flex-wrap gap-2">
              {comment.status !== "approved" && <button type="button" disabled={busy !== null} onClick={() => void moderate(comment.id, "approved")} className="btn btn-glass"><Check size={15} />اعتماد</button>}
              {comment.status !== "spam" && <button type="button" disabled={busy !== null} onClick={() => void moderate(comment.id, "spam")} className="btn btn-danger"><Flag size={15} />Spam</button>}
              {comment.status !== "pending" && <button type="button" disabled={busy !== null} onClick={() => void moderate(comment.id, "pending")} className="btn btn-glass"><RotateCcw size={15} />إعادة للمراجعة</button>}
            </div></td>
          </tr>)}
          {comments.length === 0 && <tr><td colSpan={4} className="px-4 py-12 text-center text-slate-500">لا توجد تعليقات في الحالة دي.</td></tr>}</tbody>
        </table>
      </div>
    </div>
  );
}