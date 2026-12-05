import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminBreadcrumbs } from "@/components/AdminBreadcrumbs";
import { TrashActions, type TrashedArticle } from "@/components/TrashActions";
import { BulkActionBar } from "@/components/bulk/BulkActionBar";
import { requireStaff } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-server";

const PAGE_SIZE = 20;

export default async function TrashPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const staff = await requireStaff();
  if (!staff.isSuperAdmin) redirect("/dashboard");
  const page = Math.max(1, Number.parseInt((await searchParams).page ?? "1", 10) || 1);
  const from = (page - 1) * PAGE_SIZE;
  const { data, error, count } = await supabaseAdmin()
    .from("articles")
    .select("id,title,slug,trashed_at", { count: "exact" })
    .eq("status", "trash")
    .order("trashed_at", { ascending: false })
    .range(from, from + PAGE_SIZE - 1);
  const pageCount = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));

  return (
    <section className="space-y-5 pb-20">
      <AdminBreadcrumbs />
      <header>
        <h1 className="page-title">سلة المحذوفات</h1>
        <p className="page-subtitle">استرجاع المقالات أو حذفها نهائيًا.</p>
      </header>
      {error ? (
        <p
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          تعذر تحميل السلة: {error.message}
        </p>
      ) : (
        <TrashActions articles={(data ?? []) as TrashedArticle[]} />
      )}
      {!error && pageCount > 1 && (
        <nav className="flex items-center justify-between gap-3 text-sm" aria-label="ترقيم الصفحات">
          {page > 1 ? <Link href={page - 1 === 1 ? "/trash" : `/trash?page=${page - 1}`} className="btn btn-glass">السابق</Link> : <span />}
          <span className="text-slate-600">صفحة {page} من {pageCount}</span>
          {page < pageCount ? <Link href={`/trash?page=${page + 1}`} className="btn btn-glass">التالي</Link> : <span />}
        </nav>
      )}
      {/* key={page}: بيعيد تركيب الشريط عند تغيير الصفحة فيتفضّى التحديد */}
      <BulkActionBar
        key={page}
        entity="articles"
        entityLabel="مقال"
        actions={[
          { id: "restore", label: "استرجاع للأرشيف" },
          {
            id: "hard_delete",
            label: "حذف نهائي",
            danger: true,
            confirmText: "هتحذف {count} مقال نهائيًا ومش هينفع ترجعهم. متأكد؟",
            successText: "اتحذف {count} مقال نهائيًا.",
          },
        ]}
      />
    </section>
  );
}
