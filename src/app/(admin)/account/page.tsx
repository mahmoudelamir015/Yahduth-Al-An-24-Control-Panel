import Image from "next/image";
import { AdminBreadcrumbs } from "@/components/AdminBreadcrumbs";
import { requireStaff } from "@/lib/auth";

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  const staff = await requireStaff();
  const { saved } = await searchParams;

  return (
    <section className="max-w-2xl space-y-5">
      <AdminBreadcrumbs />
      <header><h1 className="page-title">حسابي</h1><p className="page-subtitle" dir="ltr">{staff.profile.email}</p></header>
      {saved && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-700">تم حفظ بيانات الحساب.</p>}
      <form action="/api/account/profile" method="post" encType="multipart/form-data" className="space-y-5 rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex items-center gap-4">
          <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-slate-50">
            <Image src={staff.profile.avatar_url || "/logo-new.png"} alt="الصورة الشخصية الحالية" width={80} height={80} unoptimized className="h-full w-full object-cover" />
          </div>
          <div className="min-w-0"><p className="font-bold text-slate-900">الصورة الشخصية</p><p className="text-sm text-slate-500">ارفع صورة أو أدخل رابط صورة HTTPS.</p></div>
        </div>
        <label className="block text-sm font-medium text-slate-700">رفع صورة<input name="avatar" type="file" accept="image/png,image/jpeg,image/webp" className="mt-2 block w-full text-sm" /></label>
        <label className="block text-sm font-medium text-slate-700">أو رابط الصورة<input name="avatarUrl" type="url" dir="ltr" defaultValue={staff.profile.avatar_url ?? ""} placeholder="https://..." className="field mt-1" /></label>
        <label className="block text-sm font-medium text-slate-700">الاسم<input name="fullName" required defaultValue={staff.profile.full_name ?? ""} className="field mt-1" /></label>
        <label className="block text-sm font-medium text-slate-700">كلمة مرور جديدة <span className="font-normal text-slate-500">(اتركها فارغة بدون تغيير)</span><input name="password" type="password" minLength={8} autoComplete="new-password" dir="ltr" className="field mt-1 text-left" /></label>
        <button type="submit" className="btn btn-primary px-5">حفظ بيانات الحساب</button>
      </form>
    </section>
  );
}