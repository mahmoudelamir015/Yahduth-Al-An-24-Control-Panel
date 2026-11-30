import { redirect } from "next/navigation";
import { Download } from "lucide-react";
import { AdminBreadcrumbs } from "@/components/AdminBreadcrumbs";
import { requireStaff } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-server";

export default async function NewsletterPage() {
  const staff = await requireStaff();
  if (!staff.permissions["newsletter.view"]) redirect("/dashboard");
  const admin = supabaseAdmin();
  const [{ data, error }, { count }] = await Promise.all([
    admin.from("newsletter_subscribers").select("id,email,status,subscribed_at").order("subscribed_at", { ascending: false }).limit(200),
    admin.from("newsletter_subscribers").select("id", { count: "exact", head: true }),
  ]);
  const subscribers = data ?? [];

  return (
    <section className="space-y-5">
      <AdminBreadcrumbs />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="page-title">مشتركو النشرة</h1><p className="page-subtitle">{count ?? subscribers.length} اشتراك، أحدث 200 في العرض.</p></div>
        <a href="/api/newsletter/export" className="btn btn-primary"><Download size={17} />تصدير CSV</a>
      </div>
      {error ? <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">تعذر تحميل المشتركين: {error.message}</p> : (
        <div className="glass overflow-x-auto">
          <table className="glass-table"><thead><tr><th>البريد الإلكتروني</th><th>الحالة</th><th>تاريخ الاشتراك</th></tr></thead>
            <tbody>{subscribers.map((subscriber) => <tr key={subscriber.id}><td dir="ltr" className="text-right">{subscriber.email}</td><td>{subscriber.status === "subscribed" ? "مشترك" : "ألغى الاشتراك"}</td><td>{new Date(subscriber.subscribed_at).toLocaleString("ar-EG")}</td></tr>)}
              {subscribers.length === 0 && <tr><td colSpan={3} className="py-10 text-center text-slate-500">لا يوجد مشتركون حتى الآن.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}