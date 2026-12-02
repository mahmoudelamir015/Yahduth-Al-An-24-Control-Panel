import { redirect } from "next/navigation";
import { AdminBreadcrumbs } from "@/components/AdminBreadcrumbs";
import { MediaLibrary } from "@/components/MediaLibrary";
import { requireStaff } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-server";

export default async function MediaPage() {
  const staff = await requireStaff();
  const canManage = Boolean(staff.permissions["media.manage"] || staff.isSuperAdmin);
  const canDelete = Boolean(staff.permissions["media.delete"] || canManage);
  if (!staff.permissions["media.upload"] && !canDelete) redirect("/dashboard");
  const { data, error } = await supabaseAdmin().from("media")
    .select("id,url,public_id,resource_type,format,width,height,duration,size_bytes,alt_text,created_at")
    .order("created_at", { ascending: false }).limit(300);

  return (
    <section className="space-y-5">
      <AdminBreadcrumbs />
      <header><h1 className="page-title">مكتبة الوسائط</h1><p className="page-subtitle">{data?.length ?? 0} ملف، أحدث 300 ملف.</p></header>
      {error ? <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">تعذر تحميل الوسائط: {error.message}</p> : <MediaLibrary media={data ?? []} canDelete={canDelete} canManage={canManage} />}
    </section>
  );
}