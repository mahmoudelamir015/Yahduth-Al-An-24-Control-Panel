import { redirect } from "next/navigation";
import { AdminBreadcrumbs } from "@/components/AdminBreadcrumbs";
import { CategoriesManager, type CategoryRow } from "@/components/CategoriesManager";
import { BulkActionBar } from "@/components/bulk/BulkActionBar";
import { requireStaff } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-server";

const categoryFields = "id,name,slug,description,sort_order,is_active,deleted_at";

export default async function CategoriesPage() {
  const staff = await requireStaff();
  const canCreate = Boolean(staff.permissions["categories.manage"] || staff.permissions["categories.create"] || staff.isSuperAdmin);
  const canEdit = Boolean(staff.permissions["categories.manage"] || staff.permissions["categories.edit"] || staff.isSuperAdmin);
  const canDelete = Boolean(staff.permissions["categories.manage"] || staff.permissions["categories.delete"] || staff.isSuperAdmin);
  if (!canCreate && !canEdit && !canDelete) redirect("/dashboard");
  const admin = supabaseAdmin();
  const activeQuery = admin.from("categories").select(categoryFields).is("deleted_at", null).order("sort_order", { ascending: true });
  const deletedQuery = canDelete
    ? admin.from("categories").select(categoryFields).not("deleted_at", "is", null).order("deleted_at", { ascending: false })
    : Promise.resolve({ data: [], error: null });
  const [activeResult, deletedResult] = await Promise.all([activeQuery, deletedQuery]);

  return (
    <section className="space-y-5 pb-20">
      <AdminBreadcrumbs />
      <header><h1 className="page-title">الأقسام</h1><p className="page-subtitle">إدارة أقسام الموقع والأرشيف المرتبط بها.</p></header>
      {activeResult.error || deletedResult.error ? (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">تعذر تحميل الأقسام: {activeResult.error?.message ?? deletedResult.error?.message}</p>
      ) : (
        <CategoriesManager
          categories={(activeResult.data ?? []) as CategoryRow[]}
          deletedCategories={(deletedResult.data ?? []) as CategoryRow[]}
          canCreate={canCreate}
          canEdit={canEdit}
          canDelete={canDelete}
        />
      )}
      <BulkActionBar
        entity="categories"
        entityLabel="قسم"
        actions={[
          { id: "activate", label: "تشغيل" },
          { id: "deactivate", label: "إيقاف" },
        ]}
      />
    </section>
  );
}
