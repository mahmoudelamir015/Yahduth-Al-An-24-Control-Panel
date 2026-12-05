import { redirect } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { AdminBreadcrumbs } from "@/components/AdminBreadcrumbs";
import { requireStaff } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-server";
import { PanelLogoForm } from "@/components/PanelLogoForm";
import { AdsenseSettingsForm } from "@/components/AdsenseSettingsForm";
import { DEFAULT_PANEL_LOGO, panelLogoUrl } from "@/lib/panel-logo";

export default async function SettingsPage() {
  const staff = await requireStaff();
  const canEditSite = Boolean(staff.permissions["settings.manage"] || staff.permissions["settings.site"] || staff.isSuperAdmin);
  const canEditMaintenance = Boolean(staff.permissions["settings.manage"] || staff.permissions["settings.maintenance"] || staff.isSuperAdmin);
  const canEditAppearance = Boolean(staff.permissions["settings.manage"] || staff.permissions["settings.appearance"] || staff.isSuperAdmin);
  const canEditNabd = Boolean(staff.permissions["settings.manage"] || staff.permissions["settings.nabd"] || staff.isSuperAdmin);
  if (!canEditSite && !canEditMaintenance && !canEditAppearance && !canEditNabd) redirect("/dashboard");

  const admin = supabaseAdmin();
  // أعمدة الصيانة بتيجي من migration 0019. لو لسه متطبقتش على البيئة، الـ select
  // بيفشل بـ 42703 وبيفضي الصفحة كلها — فبنرجع لقراءة الأعمدة الأساسية بس.
  type SettingsRow = {
    logo_url: string | null;
    breaking_enabled: boolean;
    search_enabled: boolean;
    search_placeholder: string;
    maintenance_enabled?: boolean;
    maintenance_reason?: string | null;
    maintenance_expected_at?: string | null;
  };
  let settings: SettingsRow | null = null;
  const withMaintenance = await admin
    .from("site_settings")
    .select("logo_url, breaking_enabled, search_enabled, search_placeholder, maintenance_enabled, maintenance_reason, maintenance_expected_at")
    .eq("id", true)
    .maybeSingle<SettingsRow>();
  if (withMaintenance.error) {
    const basic = await admin
      .from("site_settings")
      .select("logo_url, breaking_enabled, search_enabled, search_placeholder")
      .eq("id", true)
      .maybeSingle<SettingsRow>();
    settings = basic.data;
  } else {
    settings = withMaintenance.data;
  }
  const maintenanceReady = !withMaintenance.error;

  // إعدادات أدسنس (migration 0033) — أعمدة منفصلة عشان لو مش متطبقة ماتكسرش الصفحة.
  const adsenseResult = staff.isSuperAdmin
    ? await admin
        .from("site_settings")
        .select("adsense_publisher_id, adsense_enabled")
        .eq("id", true)
        .maybeSingle<{ adsense_publisher_id: string | null; adsense_enabled: boolean | null }>()
    : { data: null, error: null };
  const adsenseReady = !adsenseResult.error;
  const adsenseRow = adsenseResult.data;

  const panelLogo = staff.isSuperAdmin ? await panelLogoUrl() : DEFAULT_PANEL_LOGO;
  return (
    <section className="max-w-3xl space-y-6">
      <AdminBreadcrumbs />
      <h1 className="text-2xl font-bold text-slate-900">إعدادات الموقع</h1>

      {canEditAppearance && <Link href="/settings/appearance" className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-red-200 hover:bg-red-50">
        <span><span className="block font-bold text-slate-900">المظهر والألوان</span><span className="mt-1 block text-sm text-slate-500">ألوان الهيدر والأزرار وشريط العاجل، وإظهار بطاقات الكتّاب.</span></span>
        <span className="font-bold text-red-700">فتح</span>
      </Link>}

      {canEditNabd && <Link href="/settings/nabd" className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-red-200 hover:bg-red-50">
        <span><span className="block font-bold text-slate-900">إدارة نبض اليوم</span><span className="mt-1 block text-sm text-slate-500">تشغيل وإيقاف شريط نبض اليوم، قسم المواقيت، زر تغيير المدينة، والمدينة الافتراضية.</span></span>
        <span className="font-bold text-red-700">فتح</span>
      </Link>}

      {canEditSite && <form action="/api/settings/logo" method="post" encType="multipart/form-data" className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="mb-4 font-bold text-slate-900">لوجو الموقع</h2>
        {settings?.logo_url && <Image src={settings.logo_url} alt="اللوجو الحالي" width={220} height={100} unoptimized className="mb-4 h-auto w-44 object-contain" />}
        <input name="logo" type="file" accept="image/png,image/jpeg,image/webp" required className="mb-4 block w-full text-sm" />
        <button type="submit" className="h-10 rounded-lg bg-red-700 px-4 font-bold text-white">رفع اللوجو</button>
      </form>}

      {staff.isSuperAdmin && <PanelLogoForm current={panelLogo} isDefault={panelLogo === DEFAULT_PANEL_LOGO} />}

      {staff.isSuperAdmin && (
        <AdsenseSettingsForm
          publisherId={adsenseRow?.adsense_publisher_id ?? ""}
          enabled={adsenseRow?.adsense_enabled === true}
          ready={adsenseReady}
        />
      )}

      {canEditMaintenance && <form action="/api/settings/maintenance" method="post" className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-bold text-slate-900">وضع الصيانة</h2>
            <p className="mt-1 text-sm text-slate-500">
              لما يتفعّل، الموقع العام يعرض صفحة صيانة لكل الزوّار. لوحة التحكم والـ API محتاجة إنك تفعّلها من هنا.
            </p>
          </div>
          <span className={`rounded-full px-3 py-1 text-xs font-bold ${settings?.maintenance_enabled ? "bg-amber-50 text-amber-700" : "bg-emerald-50 text-emerald-700"}`}>
            {settings?.maintenance_enabled ? "الصيانة مفعّلة" : "الموقع يعمل"}
          </span>
        </div>

        {!maintenanceReady && (
          <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-bold text-amber-800">
            أعمدة وضع الصيانة مش موجودة في قاعدة البيانات — طبّق migration <span dir="ltr">0019_maintenance_mode.sql</span> الأول.
          </p>
        )}

        <fieldset disabled={!maintenanceReady} className="disabled:opacity-60">

        <label className="flex items-center justify-between gap-4 rounded-lg border border-slate-200 px-4 py-3">
          <span className="font-medium text-slate-800">تفعيل وضع الصيانة</span>
          <input
            name="enabled"
            type="checkbox"
            defaultChecked={settings?.maintenance_enabled ?? false}
            className="h-5 w-5 accent-red-700"
          />
        </label>

        <div className="mt-4">
          <label htmlFor="maintenanceReason" className="mb-2 block text-sm font-medium text-slate-700">سبب الصيانة (يظهر للزوار)</label>
          <textarea
            id="maintenanceReason"
            name="reason"
            rows={3}
            defaultValue={settings?.maintenance_reason ?? ""}
            placeholder="مثال: تحديث قاعدة البيانات وتطوير الخدمات"
            className="w-full resize-y rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-red-600"
          />
        </div>

        <div className="mt-4">
          <label htmlFor="maintenanceExpectedAt" className="mb-2 block text-sm font-medium text-slate-700">وقت العودة المتوقع</label>
          <input
            id="maintenanceExpectedAt"
            name="expectedAt"
            type="datetime-local"
            defaultValue={settings?.maintenance_expected_at ? new Date(settings.maintenance_expected_at).toISOString().slice(0, 16) : ""}
            className="h-11 w-full rounded-lg border border-slate-300 px-3 outline-none focus:border-red-600"
          />
        </div>

        <button type="submit" className="mt-5 h-10 rounded-lg bg-red-700 px-5 font-bold text-white hover:bg-red-800">
          حفظ إعدادات الصيانة
        </button>
        </fieldset>
      </form>}

      {canEditSite && <form action="/api/settings/update" method="post" className="space-y-5 rounded-xl border border-slate-200 bg-white p-6">
        <label className="flex items-center justify-between gap-4">
          <span className="font-medium text-slate-800">شريط الأخبار العاجلة</span>
          <input name="breakingEnabled" type="checkbox" defaultChecked={settings?.breaking_enabled ?? true} className="h-5 w-5 accent-red-700" />
        </label>
        <label className="flex items-center justify-between gap-4">
          <span className="font-medium text-slate-800">إظهار أيقونة البحث</span>
          <input name="searchEnabled" type="checkbox" defaultChecked={settings?.search_enabled ?? true} className="h-5 w-5 accent-red-700" />
        </label>
        <div>
          <label htmlFor="searchPlaceholder" className="mb-2 block text-sm font-medium text-slate-700">نص خانة البحث</label>
          <input id="searchPlaceholder" name="searchPlaceholder" defaultValue={settings?.search_placeholder ?? "ابحث في الأخبار"} className="h-11 w-full rounded-lg border border-slate-300 px-3 outline-none focus:border-red-600" />
        </div>
        <button type="submit" className="h-10 rounded-lg bg-red-700 px-5 font-bold text-white">حفظ الإعدادات</button>
      </form>}
    </section>
  );
}
