import { redirect } from "next/navigation";
import { AdminBreadcrumbs } from "@/components/AdminBreadcrumbs";
import { ArchivedActions, type ArchivedArticle } from "@/components/ArchivedActions";
import { BulkActionBar } from "@/components/bulk/BulkActionBar";
import { requireStaff } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-server";

export default async function ArchivedPage() {
  const staff = await requireStaff();
  const canSeeAll = staff.permissions["articles.edit"] || staff.permissions["articles.publish"] || staff.permissions["articles.delete"] || staff.isSuperAdmin;
  if (!canSeeAll && !staff.permissions["articles.create"]) redirect("/dashboard");

  let query = supabaseAdmin().from("articles")
    .select("id,title,slug,status,archive_reason,updated_at,author_id")
    .eq("status", "archived")
    .order("updated_at", { ascending: false })
    .range(0, 19);
  if (!canSeeAll) query = query.eq("author_id", staff.user.id);
  const { data, error } = await query;

  return (
    <section className="space-y-5 pb-20">
      <AdminBreadcrumbs />
      <header><h1 className="page-title">الأرشيف</h1><p className="page-subtitle">المقالات المؤرشفة يدويًا أو بسبب حذف قسم.</p></header>
      {error ? <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">تعذر تحميل الأرشيف: {error.message}</p> : <ArchivedActions articles={(data ?? []) as ArchivedArticle[]} />}
      <BulkActionBar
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
