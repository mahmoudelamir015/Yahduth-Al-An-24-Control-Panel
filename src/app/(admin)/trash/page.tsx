import { redirect } from "next/navigation";
import { AdminBreadcrumbs } from "@/components/AdminBreadcrumbs";
import { TrashActions, type TrashedArticle } from "@/components/TrashActions";
import { BulkActionBar } from "@/components/bulk/BulkActionBar";
import { requireStaff } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-server";

export default async function TrashPage() {
  const staff = await requireStaff();
  if (!staff.isSuperAdmin) redirect("/dashboard");
  const { data, error } = await supabaseAdmin()
    .from("articles")
    .select("id,title,slug,trashed_at")
    .eq("status", "trash")
    .order("trashed_at", { ascending: false })
    .range(0, 19);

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
      <BulkActionBar entity="articles" entityLabel="مقال" actions={[{ id: "restore", label: "استرجاع للأرشيف" }]} />
    </section>
  );
}
