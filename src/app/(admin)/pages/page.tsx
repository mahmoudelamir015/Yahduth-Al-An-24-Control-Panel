import { readFileSync } from "node:fs";
import { join } from "node:path";
import { AdminBreadcrumbs } from "@/components/AdminBreadcrumbs";
import { requireStaff } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-server";

/** مسار محرر الصفحات (API) — يُستخدم في روابط لوحة التحكم. */
const PAGES_EDITOR_ROUTE = "/api/pages/update";

/** قائمة كل الصفحات (المخفية والظاهرة) لصاحب pages.manage. */
async function listPages() {
  const admin = supabaseAdmin();
  return admin
    .from("pages")
    .select("id, slug, title, is_published, updated_at")
    .order("slug", { ascending: true });
}

export default async function PagesPage() {
  const staff = await requireStaff();

  // المدير العام دايماً يقدر يدير الصفحات، حتى لو الصلاحية مش مربوطة بدوره.
  if (!staff.permissions["pages.manage"] && !staff.isSuperAdmin) {
    return (
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <h1 className="text-2xl font-bold text-slate-900">إدارة الصفحات</h1>
        <p className="mt-2 text-slate-500">ليس لديك صلاحية pages.manage المطلوبة لإدارة الصفحات.</p>
      </section>
    );
  }

  const { data, error } = await listPages();

  if (error) {
    const migrationPath = join(process.cwd(), "..", "supabase", "migrations", "0008_pages.sql");
    let migrationText = "";
    try {
      migrationText = readFileSync(migrationPath, "utf8");
    } catch {
      migrationText = "";
    }
    return (
      <section className="space-y-4">
        <h1 className="text-2xl font-bold text-slate-900">إدارة الصفحات</h1>
        <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-red-800">
          <p className="font-bold">جدول pages غير جاهز في Supabase بعد.</p>
          <p className="mt-2 text-sm">
            شغّل ملف الهجرة <code>supabase/migrations/0008_pages.sql</code> من SQL Editor في Supabase، ثم أعد تحميل الصفحة.
          </p>
          <p className="mt-2 text-xs text-red-700">تفاصيل الخطأ: {error.message}</p>
        </div>
        {migrationText && (
          <details className="rounded-xl border border-slate-200 bg-white p-4">
            <summary className="cursor-pointer font-bold text-slate-800">عرض أمر الهجرة للنسخ</summary>
            <pre className="mt-3 max-h-[60vh] overflow-auto rounded-lg bg-slate-900 p-4 text-xs leading-6 text-slate-100" dir="ltr">{migrationText}</pre>
          </details>
        )}
      </section>
    );
  }

  return (
    <section className="space-y-5">
      <AdminBreadcrumbs />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">إدارة الصفحات</h1>
          <p className="mt-1 text-sm text-slate-500">{data?.length ?? 0} صفحة — يمكنك تعديل المحتوى وإظهار/إخفاء أي صفحة.</p>
        </div>
        <a href={PAGES_EDITOR_ROUTE} className="rounded-lg bg-red-700 px-4 py-2 text-sm font-bold text-white hover:bg-red-800">
          فتح المحرر
        </a>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-right text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500">
            <tr>
              <th className="px-4 py-3 font-bold">العنوان</th>
              <th className="px-4 py-3 font-bold">اسم الصفحة</th>
              <th className="px-4 py-3 font-bold">الحالة</th>
              <th className="px-4 py-3 font-bold">آخر تعديل</th>
              <th className="px-4 py-3 font-bold">إجراء</th>
            </tr>
          </thead>
          <tbody>
            {(data ?? []).map((page) => (
              <tr key={page.id} className="border-t border-slate-100">
                <td className="px-4 py-3 font-medium text-slate-900">{page.title}</td>
                <td className="px-4 py-3 text-slate-500" dir="ltr">/{page.slug}</td>
                <td className="px-4 py-3">
                  <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${page.is_published ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>
                    {page.is_published ? "ظاهرة" : "مخفية"}
                  </span>
                </td>
                <td className="px-4 py-3 text-slate-500">
                  {new Date(page.updated_at).toLocaleString("ar-EG")}
                </td>
                <td className="px-4 py-3">
                  <a href={`${PAGES_EDITOR_ROUTE}?slug=${encodeURIComponent(page.slug)}`} className="font-bold text-red-700 hover:underline">
                    تعديل
                  </a>
                </td>
              </tr>
            ))}
            {(!data || data.length === 0) && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-500">لا توجد صفحات.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <p className="text-sm text-slate-500">الصفحات المخفية تظهر 404 للزوار على الموقع.</p>
    </section>
  );
}
