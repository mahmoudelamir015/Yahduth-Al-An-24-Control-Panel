import Image from "next/image";

/**
 * لوجو لوحة التحكم: رفع (signed upload من السيرفر) + استعادة الافتراضي.
 *
 * الفورمين بيتابعوا POST لنفس المسار، والمسار بيتحقق من صلاحية المدير العام
 * على السيرفر — إخفاء القسم هنا راحة عرض بس، مش حماية.
 */
export function PanelLogoForm({ current, isDefault }: { current: string; isDefault: boolean }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <h2 className="font-bold text-slate-900">لوجو لوحة التحكم</h2>
      <p className="mt-1 text-sm text-slate-500">
        بيظهر في شاشة تسجيل الدخول وفي الشريط الجانبي. المدير العام فقط يقدر يغيّره.
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-4">
        <span className="flex h-20 w-40 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 p-2">
          <Image src={current} alt="لوجو اللوحة الحالي" width={320} height={160} unoptimized className="h-full w-full object-contain" />
        </span>
        <span className={`rounded-full px-3 py-1 text-xs font-bold ${isDefault ? "bg-slate-100 text-slate-600" : "bg-emerald-50 text-emerald-700"}`}>
          {isDefault ? "اللوجو الافتراضي" : "لوجو مخصص"}
        </span>
      </div>

      <form action="/api/settings/panel-logo" method="post" encType="multipart/form-data" className="mt-4 flex flex-wrap items-end gap-3">
        <label className="block text-sm font-bold text-slate-700">
          صورة جديدة (PNG أو JPG أو WebP أو SVG — حتى 2 ميجابايت)
          <input name="logo" type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" required className="mt-1 block w-full text-sm" />
        </label>
        <button type="submit" className="h-10 rounded-lg bg-red-700 px-4 font-bold text-white">رفع اللوجو</button>
      </form>

      {!isDefault && (
        <form action="/api/settings/panel-logo" method="post" className="mt-3">
          <input type="hidden" name="reset" value="1" />
          <button type="submit" className="h-10 rounded-lg border border-slate-300 px-4 font-bold text-slate-700 hover:bg-slate-50">
            استعادة اللوجو الافتراضي
          </button>
        </form>
      )}
    </div>
  );
}
