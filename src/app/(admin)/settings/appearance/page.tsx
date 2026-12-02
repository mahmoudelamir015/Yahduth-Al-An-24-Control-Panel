import { redirect } from "next/navigation";
import Link from "next/link";
import { AdminBreadcrumbs } from "@/components/AdminBreadcrumbs";
import { requireStaff } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-server";

const defaults = {
  header_bg: "#ffffff",
  primary: "#fb133a",
  breaking_bg: "#fdfbf7",
  show_author_card: true,
};

export default async function AppearanceSettingsPage() {
  const staff = await requireStaff();
  if (!staff.permissions["settings.manage"] && !staff.permissions["settings.appearance"] && !staff.isSuperAdmin) redirect("/dashboard");

  const { data } = await supabaseAdmin()
    .from("site_settings")
    .select("appearance")
    .eq("id", true)
    .maybeSingle();
  const appearance = { ...defaults, ...((data?.appearance as Partial<typeof defaults> | null) ?? {}) };

  return (
    <section className="max-w-3xl space-y-6">
      <AdminBreadcrumbs />
      <div>
        <Link href="/settings" className="text-sm font-medium text-red-700 hover:underline">العودة إلى الإعدادات</Link>
        <h1 className="mt-2 text-2xl font-bold text-slate-900">المظهر والألوان</h1>
        <p className="mt-1 text-sm text-slate-500">عدّل ألوان الموقع وبطاقات الكتّاب. التغييرات تظهر على الموقع العام بعد الحفظ.</p>
      </div>

      <form action="/api/settings/appearance" method="post" className="space-y-5 rounded-xl border border-slate-200 bg-white p-6">
        <ColorField id="headerBg" name="headerBg" label="لون الهيدر" value={appearance.header_bg} />
        <ColorField id="primary" name="primary" label="لون الأزرار الأساسية" value={appearance.primary} />
        <ColorField id="breakingBg" name="breakingBg" label="لون شريط العاجل" value={appearance.breaking_bg} />
        <label className="flex items-center justify-between gap-4 border-t border-slate-100 pt-5">
          <span><span className="block font-medium text-slate-800">إظهار بطاقات الكتّاب</span><span className="mt-1 block text-sm text-slate-500">تظهر في صفحة من نحن وتفتح صفحات الكتّاب العامة.</span></span>
          <input name="showAuthorCard" type="checkbox" defaultChecked={appearance.show_author_card} className="h-5 w-5 accent-red-700" />
        </label>
        <button type="submit" className="h-10 rounded-lg bg-red-700 px-5 font-bold text-white hover:bg-red-800">حفظ المظهر</button>
      </form>
    </section>
  );
}

function ColorField({ id, name, label, value }: { id: string; name: string; label: string; value: string }) {
  return (
    <label htmlFor={id} className="flex items-center justify-between gap-4">
      <span className="font-medium text-slate-800">{label}</span>
      <span className="flex items-center gap-3">
        <input id={id} name={name} type="color" defaultValue={value} className="h-10 w-14 cursor-pointer rounded border border-slate-300 bg-white p-1" />
        <output htmlFor={id} className="w-20 text-left font-mono text-sm text-slate-500" dir="ltr">{value}</output>
      </span>
    </label>
  );
}
