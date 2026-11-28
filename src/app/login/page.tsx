import Image from "next/image";
import { redirect } from "next/navigation";
import { diagnoseAuth, getCurrentStaff } from "@/lib/auth";
import { PasswordField } from "@/components/PasswordField";
import { configHint, supabaseEnv } from "@/lib/supabase-config";

const MESSAGES: Record<string, string> = {
  invalid: "البريد الإلكتروني أو كلمة المرور غير صحيحين. تأكد من كتابتهما، أو أعد تعيين كلمة المرور من Supabase Auth.",
  unconfirmed: "البريد الإلكتروني غير مؤكّد في Supabase Auth. أكّد الحساب أو اجعله confirmed من لوحة Supabase.",
  inactive: "الحساب غير مفعّل في لوحة التحكم أو لم يتم ربطه بدور.",
  config: "إعدادات الاتصال بمشروع Supabase غير مكتملة على السيرفر.",
  network: "تعذر الوصول لخدمة تسجيل الدخول من السيرفر (DNS أو مهلة اتصال).",
  auth: "رفضت خدمة الدخول العملية أو فشلت خطوة بعد الدخول.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string; detail?: string }> }) {
  const { error, detail } = await searchParams;
  const staff = await getCurrentStaff();
  if (staff) redirect("/dashboard");

  // لو المستخدم عنده جلسة لكن الملف الشخصي/الدور ناقص — نوضّح الخطوة الفاشلة بالظبط.
  const diagnostics = error === "auth" || error === "inactive" ? await diagnoseAuth() : null;
  const hint = configHint();
  const showConfigDetails = error === "config" || (!error && hint !== null);
  const message = error ? MESSAGES[error] ?? MESSAGES.auth : null;

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <form action="/api/auth/login" method="post" className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="mb-6 flex justify-center">
          <Image src="/logo-new.png" alt="لوجو يحدث الآن 24" width={1360} height={768} className="h-auto w-52 mix-blend-multiply" priority />
        </div>
        <h1 className="mb-6 text-center text-2xl font-bold text-slate-900">تسجيل الدخول</h1>

        {message && (
          <div role="alert" className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            <p>{message}</p>
            {detail && <p className="mt-1 text-xs" dir="ltr">{detail}</p>}
          </div>
        )}

        {diagnostics && (
          <div className="mb-4 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs leading-6 text-slate-600" dir="ltr">
            <p>session: {String(diagnostics.sessionOk)}</p>
            <p>profile status: {diagnostics.profileStatus ?? "—"} | role linked: {String(diagnostics.roleLinked)}</p>
            {diagnostics.runtimeError && <p className="font-bold text-red-700">error: {diagnostics.runtimeError}</p>}
            <p className="mt-1 text-[11px] text-slate-500">
              الحل: Supabase → Table editor → profiles → صف بريدك: status = active و role_id = super_admin. أو افتح /api/auth/diagnose
            </p>
          </div>
        )}

        {showConfigDetails && (
          <div className="mb-4 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs leading-6 text-slate-600" dir="ltr">
            <p>host: {supabaseEnv.url ? new URL(supabaseEnv.url).host : "—"}</p>
            <p>url set: {String(supabaseEnv.rawUrlPresent)} | anon key set: {String(supabaseEnv.anonKeyPresent)}</p>
            <p>service role set: {String(Boolean(supabaseEnv.serviceRoleKey))}</p>
            {hint && <p className="font-bold text-red-700">{hint}</p>}
          </div>
        )}

        <label className="mb-2 block text-sm font-medium text-slate-700" htmlFor="email">البريد الإلكتروني</label>
        <input id="email" name="email" type="email" required dir="ltr" className="mb-4 h-11 w-full rounded-lg border border-slate-300 px-3 text-left outline-none focus:border-red-600" />
        <label className="mb-2 block text-sm font-medium text-slate-700" htmlFor="password">كلمة المرور</label>
        <PasswordField />
        <button type="submit" className="h-11 w-full rounded-lg bg-red-700 font-bold text-white transition hover:bg-red-800">دخول</button>
      </form>
    </main>
  );
}
