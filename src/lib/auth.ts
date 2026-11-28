import { redirect } from "next/navigation";
import { supabaseServer } from "./supabase-server";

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

  const permissionSlugs = [
    "articles.create",
    "articles.edit",
    "articles.publish",
    "articles.delete",
    "categories.manage",
    "comments.moderate",
    "users.manage",
    "roles.manage",
    "newsletter.view",
    "audit.view",
    "media.upload",
    "settings.manage",
    "pages.manage",
    "messages.manage",
    "media.delete",
    "analytics.view",
  ];

  const permissions: Record<string, boolean> = {};
  for (const slug of permissionSlugs) {
    const { data } = await supabase.rpc("has_permission", {
      p_user_id: user.id,
      p_permission_slug: slug,
    });
    permissions[slug] = data === true;
  }

  const role = profile.roles as unknown as { name: string; slug: string } | null;

  return {
    user,
    profile,
    permissions,
    /** الدور الحالي بصيغة { name, slug } (مفيد للتحقق من السوبر أدمن). */
    role,
    isSuperAdmin: role?.slug === "super_admin",
  };
}

export async function requireStaff() {
  const staff = await getCurrentStaff();
  if (!staff) redirect("/login");
  return staff;
}
