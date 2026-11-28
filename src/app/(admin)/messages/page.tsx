import { redirect } from "next/navigation";
import { AdminBreadcrumbs } from "@/components/AdminBreadcrumbs";
import { requireStaff } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-server";

interface ContactMessage {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  created_at: string;
}

/** رسائل "اتصل بنا" — قراءة وحذف لصاحب messages.manage. */
export default async function MessagesPage() {
  const staff = await requireStaff();
  if (!staff.permissions["messages.manage"]) redirect("/dashboard");

  const admin = supabaseAdmin();
  const { data, error } = await admin
    .from("contact_messages")
    .select("id, name, email, subject, message, created_at")
    .order("created_at", { ascending: false })
    .limit(200);

  const messages = (data ?? []) as ContactMessage[];

  return (
    <section className="space-y-5">
      <AdminBreadcrumbs />
      <div>
        <h1 className="text-2xl font-bold text-slate-900">رسائل اتصل بنا</h1>
        <p className="mt-1 text-sm text-slate-500">{messages.length} رسالة — أحدث 200 رسالة.</p>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">
          تعذر قراءة جدول contact_messages: {error.message} — شغّل <code>supabase/migrations/_combined.sql</code> في Supabase.
        </div>
      )}

      <div className="space-y-3">
        {messages.map((item) => (
          <article key={item.id} className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-bold text-slate-900">{item.subject}</h2>
                <p className="mt-1 text-xs text-slate-500">
                  {item.name} — <span dir="ltr">{item.email}</span> — {new Date(item.created_at).toLocaleString("ar-EG")}
                </p>
              </div>
              <form action="/api/messages/delete" method="post">
                <input type="hidden" name="id" value={item.id} />
                <button type="submit" className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-50">
                  حذف
                </button>
              </form>
            </div>
            <p className="mt-3 whitespace-pre-line text-sm leading-7 text-slate-700">{item.message}</p>
          </article>
        ))}
        {!error && messages.length === 0 && (
          <p className="rounded-xl border border-slate-200 bg-white p-8 text-center text-slate-500">لا توجد رسائل بعد.</p>
        )}
      </div>
    </section>
  );
}
