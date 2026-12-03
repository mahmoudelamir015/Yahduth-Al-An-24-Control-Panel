import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminBreadcrumbs } from "@/components/AdminBreadcrumbs";
import { AdsManager } from "@/components/AdsManager";
import { requireStaff } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-server";
import { AD_FIELDS, canManageAds, type AdRow } from "@/lib/ads-admin";

/** صفحة إدارة الإعلانات — بتظهر للموظف اللي عنده ads.manage وللمدير العام. */
export default async function AdsPage() {
  const staff = await requireStaff();
  if (!canManageAds(staff)) redirect("/dashboard");

  const admin = supabaseAdmin();
  const [adsResult, adsenseResult] = await Promise.all([
    admin.from("ads").select(AD_FIELDS).order("created_at", { ascending: false }),
    admin
      .from("site_settings")
      .select("adsense_publisher_id, adsense_enabled")
      .eq("id", true)
      .maybeSingle<{ adsense_publisher_id: string | null; adsense_enabled: boolean | null }>(),
  ]);

  // الجدول مش موجود قبل migration 0033 — بنقولها صريحة بدل شاشة فاضية.
  const missingTable = Boolean(
    adsResult.error && (adsResult.error.code === "42P01" || adsResult.error.code === "PGRST205"),
  );
  const adsenseReady = !adsenseResult.error;
  const adsense = adsenseResult.data;
  const adsenseOn = Boolean(adsense?.adsense_enabled && adsense.adsense_publisher_id);

  return (
    <section className="space-y-5 pb-20">
      <AdminBreadcrumbs />
      <header>
        <h1 className="page-title">الإعلانات</h1>
        <p className="page-subtitle">
          إعلانات الموقع العام: صورة أو فيديو أو جوجل أدسنس، بمكان وجدولة وحالة تشغيل مع إحصائيات المشاهدة والنقر.
        </p>
      </header>

      <div className="rounded-2xl border border-slate-200/80 bg-white/70 p-4 shadow-sm backdrop-blur-xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-bold text-slate-900">جوجل أدسنس</h2>
            <p className="mt-1 text-sm text-slate-500">
              {adsenseReady
                ? adsenseOn
                  ? `مفعّل — ${adsense?.adsense_publisher_id}`
                  : "مقفول. التفعيل ومعرّف الناشر من إعدادات الموقع (المدير العام فقط)."
                : "أعمدة أدسنس مش موجودة — طبّق migration 0033_ads.sql."}
            </p>
          </div>
          {staff.isSuperAdmin && (
            <Link href="/settings" className="h-10 rounded-lg border border-slate-300 px-4 text-sm font-bold leading-10 text-slate-700 hover:bg-slate-50">
              إعدادات أدسنس
            </Link>
          )}
        </div>
      </div>

      {missingTable ? (
        <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-bold text-amber-800">
          جدول الإعلانات مش موجود في قاعدة البيانات — طبّق migration <span dir="ltr">0033_ads.sql</span> من مجلد
          <span dir="ltr"> supabase/migrations </span> في مشروع الموقع، وبعدها اعمل تحديث للصفحة.
        </p>
      ) : adsResult.error ? (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          تعذر تحميل الإعلانات: {adsResult.error.message}
        </p>
      ) : (
        <AdsManager ads={(adsResult.data ?? []) as AdRow[]} canManage />
      )}
    </section>
  );
}
