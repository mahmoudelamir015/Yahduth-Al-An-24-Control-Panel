import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminBreadcrumbs } from "@/components/AdminBreadcrumbs";
import { ArchivedActions, type ArchivedArticle } from "@/components/ArchivedActions";
import { BulkActionBar } from "@/components/bulk/BulkActionBar";
import { requireStaff } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-server";

const PAGE_SIZE = 20;

export default async function ArchivedPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const staff = await requireStaff();
  const canSeeAll = staff.permissions["articles.edit"] || staff.permissions["articles.publish"] || staff.permissions["articles.delete"] || staff.isSuperAdmin;
  if (!canSeeAll && !staff.permissions["articles.create"]) redirect("/dashboard");

  const page = Math.max(1, Number.parseInt((await searchParams).page ?? "1", 10) || 1);
  const from = (page - 1) * PAGE_SIZE;
  let query = supabaseAdmin().from("articles")
    .select("id,title,slug,status,archive_reason,updated_at,author_id", { count: "exact" })
    .eq("status", "archived")
    .order("updated_at", { ascending: false })
    .range(from, from + PAGE_SIZE - 1);
  if (!canSeeAll) query = query.eq("author_id", staff.user.id);
  const { data, error, count } = await query;
  const pageCount = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));

  return (
    <section className="space-y-5 pb-20">
      <AdminBreadcrumbs />
      <header><h1 className="page-title">الأرشيف</h1><p className="page-subtitle">المقالات المؤرشفة يدويًا أو بسبب حذف قسم.</p></header>
      {error ? <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">تعذر تحميل الأرشيف: {error.message}</p> : <ArchivedActions articles={(data ?? []) as ArchivedArticle[]} />}
      {!error && pageCount > 1 && (
        <nav className="flex items-center justify-between gap-3 text-sm" aria-label="ترقيم الصفحات">
          {page > 1 ? <Link href={page - 1 === 1 ? "/articles/archived" : `/articles/archived?page=${page - 1}`} className="btn btn-glass">السابق</Link> : <span />}
          <span className="text-slate-600">صفحة {page} من {pageCount}</span>
          {page < pageCount ? <Link href={`/articles/archived?page=${page + 1}`} className="btn btn-glass">التالي</Link> : <span />}
        </nav>
      )}
      <BulkActionBar
        key={page}
        entity="articles"
        entityLabel="مقال"
        actions={[
          { id: "restore", label: "استرجاع كمسودة" },
          ...(staff.permissions["articles.delete"] || staff.isSuperAdmin ? [{ id: "trash", label: "نقل للسلة", danger: true }] : []),
        ]}
      />
    </section>
  );
}
