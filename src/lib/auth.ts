import { cache } from "react";
import { redirect } from "next/navigation";
import { networkErrorCode } from "./supabase-config";
import { supabaseServer } from "./supabase-server";

/** الصلاحيات التي نتحقق منها لكل دخول (تُقرأ من دالة has_permission). */
const PERMISSION_SLUGS = [
  "articles.create",
  "articles.edit",
  "articles.publish",
  "articles.schedule",
  "articles.archive",
  "articles.feature",
  "articles.delete",
  "categories.manage",
  "categories.create",
  "categories.edit",
  "categories.delete",
  "archive.view",
  "trash.view",
  "pages.manage",
  "pages.publish",
  "messages.manage",
  "media.upload",
  "media.manage",
  "media.delete",
  "analytics.view",
  "comments.moderate",
  "users.manage",
  "roles.manage",
  "audit.view",
  "settings.manage",
  "settings.site",
  "settings.appearance",
  "settings.nabd",
  "settings.maintenance",
  "ads.manage",
] as const;

export interface AuthDiagnostics {
  sessionOk: boolean;
  profileStatus: string | null;
  roleLinked: boolean;
  runtimeError: string | null;
}

/**
 * cache() من React: نفس النداء في نفس الطلب بيرجع نفس النتيجة.
 *
 * ليه؟ الـ layout بيستدعي requireStaff، وكل صفحة بتستدعيها تاني — قبل كده كان
 * كل انتقال في اللوحة بيعمل auth.getUser() + قراءة profiles + RPC
 * staff_permissions مرتين (6 رحلات لـ Supabase بدل 3). دلوقتي مرة واحدة
 * للطلب الواحد، وده بيقلل زمن فتح كل صفحة.
 */
export const getCurrentStaff = cache(async () => {
  const supabase = await supabaseServer();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return null;

  // استعلامان متوازيان: البروفايل + الصلاحيات دفعة واحدة.
  // staff_permissions (migration 0020) بترجع كل الصلاحيات في نداء واحد بدل
  // 18 نداء has_permission متتالي — ده كان أكبر سبب لبطء كل صفحة في اللوحة.
  const [profileResult, permissionsResult] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, email, full_name, avatar_url, status, role_id, roles(name, slug)")
      .eq("id", user.id)
      .maybeSingle(),
    supabase.rpc("staff_permissions", { p_user_id: user.id }),
  ]);

  const profile = profileResult.data;
  if (!profile || profile.status !== "active" || !profile.role_id) return null;

  const permissions: Record<string, boolean> = {};
  for (const slug of PERMISSION_SLUGS) permissions[slug] = false;

  const rows = permissionsResult.data as Array<{ slug: string }> | null;
  if (!permissionsResult.error && Array.isArray(rows)) {
    for (const row of rows) {
      if (row?.slug) permissions[row.slug] = true;
    }
  } else {
    // fallback: لو 0020 لسه منتطبقة على البيئة، نرجع للطريقة القديمة
    // (أبطأ بس صحيحة) عشان اللوحة متقعش.
    await Promise.all(
      PERMISSION_SLUGS.map(async (slug) => {
        const { data } = await supabase.rpc("has_permission", { p_user_id: user.id, p_permission_slug: slug });
        permissions[slug] = data === true;
      }),
    );
  }

  const role = profile.roles as unknown as { name: string; slug: string } | null;

  return {
    user,
    profile,
    permissions,
    /** الدور الحالي بصيغة { name, slug }. */
    role,
    isSuperAdmin: role?.slug === "super_admin",
  };
});

export async function requireStaff() {
  const staff = await getCurrentStaff();
  if (!staff) redirect("/login?error=auth&detail=session_or_profile");
  return staff;
}

/**
 * تشخيص لصفحة الدخول: يوضح بالظبط أي خطوة فشلت (جلسة/ملف شخصي/دور/شبكة).
 * لا يعرض أي بيانات حساسة.
 */
export async function diagnoseAuth(): Promise<AuthDiagnostics> {
  try {
    const supabase = await supabaseServer();
    const { data: { user }, error } = await supabase.auth.getUser();
    if (error) return { sessionOk: false, profileStatus: null, roleLinked: false, runtimeError: error.message };
    if (!user) return { sessionOk: false, profileStatus: null, roleLinked: false, runtimeError: null };

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("status, role_id")
      .eq("id", user.id)
      .maybeSingle();

    return {
      sessionOk: true,
      profileStatus: profile ? String(profile.status) : null,
      roleLinked: Boolean(profile?.role_id),
      runtimeError: profileError ? profileError.message : null,
    };
  } catch (thrown) {
    return { sessionOk: false, profileStatus: null, roleLinked: false, runtimeError: networkErrorCode(thrown) ?? "unknown" };
  }
}
