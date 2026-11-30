import { redirect } from "next/navigation";
import { AdminBreadcrumbs } from "@/components/AdminBreadcrumbs";
import { requireStaff } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-server";

export default async function AuditPage() {
  const staff = await requireStaff();
  if (!staff.permissions["audit.view"]) redirect("/dashboard");
  const { data, error } = await supabaseAdmin().from("audit_logs")
    .select("id,actor_id,action,target_table,target_id,created_at")
    .order("created_at", { ascending: false }).limit(250);

  return (
    <section className="space-y-5">
      <AdminBreadcrumbs />
      <header><h1 className="page-title">سجل العمليات</h1><p className="page-subtitle">أحدث 250 عملية مسجلة.</p></header>
      {error ? <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">تعذر تحميل السجل: {error.message}</p> : (
        <div className="glass overflow-x-auto">
          <table className="glass-table"><thead><tr><th>العملية</th><th>العنصر</th><th>معرّف الموظف</th><th>التاريخ</th></tr></thead>
            <tbody>{(data ?? []).map((entry) => <tr key={entry.id}><td className="font-bold">{entry.action}</td><td>{entry.target_table ?? "—"}{entry.target_id ? ` / ${entry.target_id}` : ""}</td><td className="max-w-48 truncate font-mono text-xs" dir="ltr">{entry.actor_id ?? "—"}</td><td>{new Date(entry.created_at).toLocaleString("ar-EG")}</td></tr>)}
              {(!data || data.length === 0) && <tr><td colSpan={4} className="py-10 text-center text-slate-500">لا توجد عمليات مسجلة.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}