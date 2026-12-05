import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminBreadcrumbs } from "@/components/AdminBreadcrumbs";
import { AuditLogTable, type AuditEntry } from "@/components/AuditLogTable";
import { requireStaff } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-server";

const PAGE_SIZE = 50;

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const staff = await requireStaff();
  if (!staff.permissions["audit.view"]) redirect("/dashboard");
  const page = Math.max(1, Number.parseInt((await searchParams).page ?? "1", 10) || 1);
  const from = (page - 1) * PAGE_SIZE;
  const { data, error, count } = await supabaseAdmin().from("audit_logs")
    .select("id,actor_id,action,target_table,target_id,created_at", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(from, from + PAGE_SIZE - 1);
  const total = count ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <section className="space-y-5">
      <AdminBreadcrumbs />
      <header><h1 className="page-title">سجل العمليات</h1><p className="page-subtitle">{total} عملية مسجلة.{staff.isSuperAdmin ? "" : " العرض للقراءة فقط."}</p></header>
      {error ? <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">تعذر تحميل السجل: {error.message}</p> : (
        // key={page}: بيصفّر التحديد لما الصفحة تتغيّر
        <AuditLogTable key={page} entries={(data ?? []) as AuditEntry[]} canDelete={staff.isSuperAdmin} />
      )}
      {!error && pageCount > 1 && (
        <nav className="flex items-center justify-between gap-3 text-sm" aria-label="ترقيم الصفحات">
          {page > 1 ? <Link href={page - 1 === 1 ? "/audit" : `/audit?page=${page - 1}`} className="btn btn-glass">السابق</Link> : <span />}
          <span className="text-slate-600">صفحة {page} من {pageCount}</span>
          {page < pageCount ? <Link href={`/audit?page=${page + 1}`} className="btn btn-glass">التالي</Link> : <span />}
        </nav>
      )}
    </section>
  );
}
