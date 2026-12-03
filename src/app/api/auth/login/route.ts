import { createServerClient } from "@supabase/ssr";
import { NextResponse } from "next/server";
import { requestOrigin } from "@/lib/redirect";
import { networkErrorCode, supabaseEnv } from "@/lib/supabase-config";
import { supabaseAdmin } from "@/lib/supabase-server";

/** تحويل مع الاحتفاظ بالكوكيز اللي بيحطها Supabase على نفس الرد. */
function redirectTo(request: Request, path: string) {
  return NextResponse.redirect(new URL(path, requestOrigin(request)), 303);
}

/**
 * تسجيل الدخول.
 *
 * كل سبب فشل له كود في الـ URL (login?error=...) ورسالة عربية واضحة:
 *   config     → متغيرات بيئة ناقصة/غير صالحة (يظهر تفصيل بدون أي سر)
 *   network    → تعذر الوصول لـ Supabase (DNS/timeout) مع كود الخطأ
 *   invalid    → بيانات دخول غلط
 *   unconfirmed→ الإيميل غير مؤكد
 *   inactive   → الحساب غير مفعّل أو بدون دور
 *   auth       → أي خطأ آخر (الرسالة الأصلية من Supabase)
 */
export async function POST(request: Request) {
  const form = await request.formData();
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");

  if (!supabaseEnv.url || !supabaseEnv.anonKey) {
    return redirectTo(request, "/login?error=config");
  }

  if (supabaseEnv.serviceRoleKey && supabaseEnv.serviceRoleKey === supabaseEnv.anonKey) {
    return redirectTo(request, "/login?error=config&detail=service_role_in_public_key");
  }

  const response = redirectTo(request, "/dashboard");

  const supabase = createServerClient(supabaseEnv.url, supabaseEnv.anonKey, {
    cookies: {
      getAll: () => [],
      setAll(cookiesToSet) {
        for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
      },
    },
  });

  let result: Awaited<ReturnType<typeof supabase.auth.signInWithPassword>>;
  try {
    result = await supabase.auth.signInWithPassword({ email, password });
  } catch (thrown) {
    const code = networkErrorCode(thrown) ?? "UNKNOWN";
    console.error("[login] auth request threw", { identifier: email, code, message: thrown instanceof Error ? thrown.message : String(thrown) });
    return redirectTo(request, `/login?error=network&detail=${encodeURIComponent(code)}`);
  }

  const { data, error } = result;
  if (error || !data.user) {
    const code = error?.code ?? (error?.status === 400 ? "invalid_credentials" : "auth");
    const network = code === "auth_retryable" || networkErrorCode(error) !== null || error?.status === 0 || error?.name === "AuthRetryableFetchError";
    console.error("[login] signIn failed", { identifier: email, code, status: error?.status ?? null, message: error?.message ?? null });

    if (network) {
      return redirectTo(request, `/login?error=network&detail=${encodeURIComponent(networkErrorCode(error) ?? code)}`);
    }
    const reason = code === "email_not_confirmed" ? "unconfirmed" : code === "invalid_credentials" ? "invalid" : "auth";
    const detail = reason === "auth" ? `&detail=${encodeURIComponent(error?.message ?? code)}` : "";
    return redirectTo(request, `/login?error=${reason}${detail}`);
  }

  const admin = supabaseAdmin();
  const { data: profile } = await admin.from("profiles").select("status, role_id").eq("id", data.user.id).maybeSingle();
  if (!profile || profile.status !== "active" || !profile.role_id) {
    await admin.auth.admin.signOut(data.user.id);
    return redirectTo(request, "/login?error=inactive");
  }

  return response;
}
