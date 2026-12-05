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

const PAGE_SIZE = 50;

export default async function CommentsPage({ searchParams }: { searchParams: Promise<{ status?: string; page?: string }> }) {
  const staff = await requireStaff();
  if (!staff.permissions["comments.moderate"]) redirect("/dashboard");
  const params = await searchParams;
  const selected = params.status ?? "pending";
  const status = filters.some((filter) => filter.value === selected) ? selected : "pending";
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
  const from = (page - 1) * PAGE_SIZE;
  let query = supabaseAdmin()
    .from("comments")
    .select("id,article_id,author_name,author_email,content,status,created_at,articles(title,slug)", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(from, from + PAGE_SIZE - 1);
  if (status !== "all") query = query.eq("status", status);
  const { data, error, count } = await query;
  const comments = (data ?? []) as unknown as CommentRow[];
  const total = count ?? comments.length;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const hrefFor = (targetPage: number) => {
    const search = new URLSearchParams();
    if (status !== "pending") search.set("status", status);
    if (targetPage > 1) search.set("page", String(targetPage));
    const text = search.toString();
    return text ? `/comments?${text}` : "/comments";
  };

  return (
    <section className="space-y-5">
      <AdminBreadcrumbs />
      <header><h1 className="page-title">إدارة التعليقات</h1><p className="page-subtitle">{total} تعليق في العرض الحالي</p></header>
      <nav className="flex flex-wrap gap-2" aria-label="تصفية التعليقات">
        {filters.map((filter) => <Link key={filter.value} href={filter.value === "pending" ? "/comments" : `/comments?status=${filter.value}`} aria-current={status === filter.value ? "page" : undefined} className={`rounded-full border px-3 py-1.5 text-sm ${status === filter.value ? "border-red-300 bg-red-50 font-bold text-red-800" : "border-slate-200 bg-white/70 text-slate-600"}`}>{filter.label}</Link>)}
      </nav>
      {error ? <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">تعذر تحميل التعليقات: {error.message}</p> : <CommentsModeration comments={comments} />}
      {!error && pageCount > 1 && (
        <nav className="flex items-center justify-between gap-3 text-sm" aria-label="ترقيم الصفحات">
          {page > 1 ? <Link href={hrefFor(page - 1)} className="btn btn-glass">السابق</Link> : <span />}
          <span className="text-slate-600">صفحة {page} من {pageCount}</span>
          {page < pageCount ? <Link href={hrefFor(page + 1)} className="btn btn-glass">التالي</Link> : <span />}
        </nav>
      )}
    </section>
  );
}