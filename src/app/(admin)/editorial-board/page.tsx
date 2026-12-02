import { redirect } from "next/navigation";
import { AdminBreadcrumbs } from "@/components/AdminBreadcrumbs";
import { EditorialBoardManager, type EditorialMember } from "@/components/EditorialBoardManager";
import { requireStaff } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-server";

export default async function EditorialBoardPage() {
  const staff = await requireStaff();
  const canManage = Boolean(staff.isSuperAdmin || staff.permissions["settings.manage"] || staff.permissions["manage_editorial_board"]);
  if (!canManage) redirect("/dashboard");

  const { data, error } = await supabaseAdmin().from("editorial_board")
    .select("id,name,position,bio,avatar_url,display_order,is_active")
    .order("display_order", { ascending: true });

  return (
    <section className="space-y-5">
      <AdminBreadcrumbs />
      <header><h1 className="page-title">هيئة التحرير</h1><p className="page-subtitle">إدارة رئيس مجلس الإدارة ورئيس التحرير ومدير مكتب المحافظات.</p></header>
      {error ? <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">تعذر تحميل هيئة التحرير: {error.message}</p> : <EditorialBoardManager members={(data ?? []) as EditorialMember[]} />}
    </section>
  );
}