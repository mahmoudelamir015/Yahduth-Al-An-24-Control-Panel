import { redirect } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { AdminBreadcrumbs } from "@/components/AdminBreadcrumbs";
import { requireStaff } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-server";

export default async function SettingsPage() {
  const staff = await requireStaff();
  if (!staff.permissions["settings.manage"]) redirect("/dashboard");

  const admin = supabaseAdmin();
  const { data: settings } = await admin
    .from("site_settings")
    .select("logo_url, breaking_enabled, search_enabled, search_placeholder")
    .eq("id", true)
    .maybeSingle();

  return (
    <section className="max-w-3xl space-y-6">
      <AdminBreadcrumbs />
      <h1 className="text-2xl font-bold text-slate-900">إعدادات الموقع</h1>

      <Link href="/settings/appearance" className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-red-200 hover:bg-red-50">
        <span><span className="block font-bold text-slate-900">المظهر والألوان</span><span className="mt-1 block text-sm text-slate-500">ألوان الهيدر والأزرار وشريط العاجل، وإظهار بطاقات الكتّاب.</span></span>
        <span className="font-bold text-red-700">فتح</span>
      </Link>

      <form action="/api/settings/logo" method="post" encType="multipart/form-data" className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="mb-4 font-bold text-slate-900">لوجو الموقع</h2>
        {settings?.logo_url && <Image src={settings.logo_url} alt="اللوجو الحالي" width={220} height={100} unoptimized className="mb-4 h-auto w-44 object-contain" />}
        <input name="logo" type="file" accept="image/png,image/jpeg,image/webp" required className="mb-4 block w-full text-sm" />
        <button type="submit" className="h-10 rounded-lg bg-red-700 px-4 font-bold text-white">رفع اللوجو</button>
      </form>

      <form action="/api/settings/update" method="post" className="space-y-5 rounded-xl border border-slate-200 bg-white p-6">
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
      </form>
    </section>
  );
}
