import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminBreadcrumbs } from "@/components/AdminBreadcrumbs";
import { CommentsModeration } from "@/components/CommentsModeration";
import { requireStaff } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-server";

type CommentRow = {
  id: string;
  article_id: string;
  author_name: string;
  author_email: string;
  content: string;
  status: string;
  created_at: string;
  articles: { title: string; slug: string } | null;
};

const filters = [
  { value: "all", label: "الكل" },
  { value: "pending", label: "قيد المراجعة" },
  { value: "approved", label: "معتمدة" },
  { value: "spam", label: "Spam" },
];

export default async function CommentsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const staff = await requireStaff();
  if (!staff.permissions["comments.moderate"]) redirect("/dashboard");
  const selected = (await searchParams).status ?? "pending";
  const status = filters.some((filter) => filter.value === selected) ? selected : "pending";
  const { data, error } = await supabaseAdmin()
    .from("comments")
    .select("id,article_id,author_name,author_email,content,status,created_at,articles(title,slug)")
    .order("created_at", { ascending: false })
    .limit(250);
  const allComments = (data ?? []) as unknown as CommentRow[];
  const comments = status === "all" ? allComments : allComments.filter((comment) => comment.status === status);

  return (
    <section className="space-y-5">
      <AdminBreadcrumbs />
      <header><h1 className="page-title">إدارة التعليقات</h1><p className="page-subtitle">{comments.length} تعليق في العرض الحالي</p></header>
      <nav className="flex flex-wrap gap-2" aria-label="تصفية التعليقات">
        {filters.map((filter) => <Link key={filter.value} href={filter.value === "all" ? "/comments" : `/comments?status=${filter.value}`} aria-current={status === filter.value ? "page" : undefined} className={`rounded-full border px-3 py-1.5 text-sm ${status === filter.value ? "border-red-300 bg-red-50 font-bold text-red-800" : "border-slate-200 bg-white/70 text-slate-600"}`}>{filter.label}</Link>)}
      </nav>
      {error ? <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">تعذر تحميل التعليقات: {error.message}</p> : <CommentsModeration comments={comments} />}
    </section>
  );
}