import { redirect } from "next/navigation";
import { networkErrorCode } from "./supabase-config";
import { supabaseServer } from "./supabase-server";

/** الصلاحيات التي نتحقق منها لكل دخول (تُقرأ من دالة has_permission). */
const PERMISSION_SLUGS = [
  "articles.create",
  "articles.edit",
  "articles.publish",
  "articles.delete",
  "categories.manage",
  "archive.view",
  "trash.view",
  "pages.manage",
  "messages.manage",
  "media.upload",
  "media.delete",
  "analytics.view",
  "comments.moderate",
  "users.manage",
  "roles.manage",
  "newsletter.view",
  "audit.view",
  "settings.manage",
] as const;

export interface AuthDiagnostics {
  sessionOk: boolean;
  profileStatus: string | null;
  roleLinked: boolean;
  runtimeError: string | null;
}

export async function getCurrentStaff() {
  const supabase = await supabaseServer();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, email, full_name, avatar_url, status, role_id, roles(name, slug)")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || profile.status !== "active" || !profile.role_id) return null;

  const permissions: Record<string, boolean> = {};
  for (const slug of PERMISSION_SLUGS) {
    const { data } = await supabase.rpc("has_permission", { p_user_id: user.id, p_permission_slug: slug });
    permissions[slug] = data === true;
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
}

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
