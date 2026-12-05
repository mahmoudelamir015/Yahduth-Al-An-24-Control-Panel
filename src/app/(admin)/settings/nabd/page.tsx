import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminBreadcrumbs } from "@/components/AdminBreadcrumbs";
import { NabdSettingsForm } from "@/components/NabdSettingsForm";
import { requireStaff } from "@/lib/auth";
import { canManageNabd, NABD_TIMEZONE, nabdGovernorates } from "@/lib/nabd";
import { readLastNabdChange, readNabdSettings } from "@/lib/nabd-settings";

export default async function NabdSettingsPage({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  const staff = await requireStaff();
  if (!canManageNabd(staff.permissions, staff.isSuperAdmin)) redirect("/dashboard");

  const { saved } = await searchParams;
  const [{ settings, ready }, lastChange] = await Promise.all([readNabdSettings(), readLastNabdChange()]);

  const lastChangeText = lastChange
    ? `${new Intl.DateTimeFormat("ar-EG", { dateStyle: "long", timeStyle: "short", timeZone: NABD_TIMEZONE }).format(new Date(lastChange.at))} — ${lastChange.actorName ?? "موظف مش موجود في اللوحة"}`
    : null;

  return (
    <section className="max-w-4xl space-y-6">
      <AdminBreadcrumbs />

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/settings" className="text-sm font-medium text-red-700 hover:underline">
            العودة إلى الإعدادات
          </Link>
          <h1 className="mt-2 text-2xl font-bold text-slate-900">إدارة نبض اليوم</h1>
          <p className="mt-1 text-sm text-slate-500">
            تشغيل وإيقاف شريط «نبض اليوم» اللي بيظهر أعلى الموقع العام تحت شريط العاجل. التغيير يظهر على الموقع بعد
            الحفظ، من غير أي نشر جديد.
          </p>
        </div>
        <span
          className={`rounded-full px-3 py-1 text-xs font-bold ${settings.enabled ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}
        >
          {settings.enabled ? "الشريط ظاهر على الموقع" : "الشريط متوقف"}
        </span>
      </div>

      {saved === "1" && (
        <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-800">
          تم حفظ إعدادات نبض اليوم، والتغيير وصل للموقع.
        </p>
      )}

      {!ready && (
        <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-bold text-amber-800">
          عمود <span dir="ltr">site_settings.nabd</span> مش موجود في قاعدة البيانات، فاللوحة بتعرض الإعدادات الافتراضية
          والحفظ متوقف. طبّق migration <span dir="ltr">0035_nabd_admin.sql</span> من Supabase SQL Editor الأول.
        </p>
      )}

      <NabdSettingsForm initial={settings} governorates={nabdGovernorates} ready={ready} />

      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="font-bold text-slate-900">آخر تعديل</h2>
        {lastChangeText ? (
          <p className="mt-2 text-sm text-slate-600">{lastChangeText}</p>
        ) : (
          <p className="mt-2 text-sm text-slate-500">
            مفيش تعديلات محفوظة من اللوحة لحد الآن — الشريط شغّال على الإعدادات الافتراضية.
          </p>
        )}
        <p className="mt-3 text-xs text-slate-400">كل حفظ بيتسجل في «سجل العمليات» باسم الموظف اللي حفظ.</p>
      </div>
    </section>
  );
}
