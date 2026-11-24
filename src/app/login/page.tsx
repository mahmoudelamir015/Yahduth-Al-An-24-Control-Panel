import Image from "next/image";
import { redirect } from "next/navigation";
import { getCurrentStaff } from "@/lib/auth";
import { PasswordField } from "@/components/PasswordField";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const staff = await getCurrentStaff();
  if (staff) redirect("/dashboard");

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <form action="/api/auth/login" method="post" className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="mb-6 flex justify-center">
          <Image src="/logo-new.png" alt="لوجو يحدث الآن 24" width={1360} height={768} className="h-auto w-52 mix-blend-multiply" priority />
        </div>
        <h1 className="mb-6 text-center text-2xl font-bold text-slate-900">تسجيل الدخول</h1>
        {error === "invalid" && <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">البريد الإلكتروني أو كلمة المرور غير صحيحين. تأكد من كتابتهما، أو أعد تعيين كلمة المرور من Supabase Auth.</p>}
        {error === "unconfirmed" && <p role="alert" className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">البريد الإلكتروني غير مؤكّد في Supabase Auth. أكّد الحساب أو اجعله confirmed من لوحة Supabase.</p>}
        {error === "inactive" && <p role="alert" className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">الحساب غير مفعّل في لوحة التحكم أو لم يتم ربطه بدور.</p>}
        {error === "auth" && <p role="alert" className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">تعذر الاتصال بخدمة تسجيل الدخول. راجع إعدادات مشروع Supabase وحاول مرة أخرى.</p>}
        <label className="mb-2 block text-sm font-medium text-slate-700" htmlFor="email">البريد الإلكتروني</label>
        <input id="email" name="email" type="email" required dir="ltr" className="mb-4 h-11 w-full rounded-lg border border-slate-300 px-3 text-left outline-none focus:border-red-600" />
        <label className="mb-2 block text-sm font-medium text-slate-700" htmlFor="password">كلمة المرور</label>
        <PasswordField />
        <button type="submit" className="h-11 w-full rounded-lg bg-red-700 font-bold text-white transition hover:bg-red-800">دخول</button>
      </form>
    </main>
  );
}
