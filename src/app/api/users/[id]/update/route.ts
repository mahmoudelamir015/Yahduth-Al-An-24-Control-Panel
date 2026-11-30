import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { redirectTo } from "@/lib/redirect";
import { supabaseAdmin } from "@/lib/supabase-server";
import { applyUserPermissions } from "@/lib/staff";
import { logAudit } from "@/lib/audit";

/** تعديل موظف: الاسم + الدور + الصلاحيات المفصلة (overrides في user_permissions). */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const staff = await requireStaff();
  if (!staff.permissions["users.manage"]) {
    return NextResponse.json({ error: "غير مصرح" }, { status: 403 });
  }

  const { id } = await params;
  const form = await request.formData();
  const fullName = String(form.get("fullName") ?? "").trim();
  const roleId = String(form.get("roleId") ?? "");
  const selected = form.getAll("permission").map(String);

  if (!id || !fullName || !roleId) {
    return NextResponse.json({ error: "بيانات الموظف غير مكتملة" }, { status: 400 });
  }

  const admin = supabaseAdmin();
  const { data: previous } = await admin.from("profiles").select("full_name,role_id").eq("id", id).maybeSingle();
  const { data: targetRole } = await admin.from("roles").select("id, slug").eq("id", roleId).maybeSingle();
  if (!targetRole) return NextResponse.json({ error: "الدور المحدد غير صالح" }, { status: 400 });

  if (targetRole.slug === "super_admin" && !staff.isSuperAdmin) {
    return NextResponse.json({ error: "غير مصرح بتعيين دور السوبر أدمن" }, { status: 403 });
  }

  const { error: profileError } = await admin
    .from("profiles")
    .update({ full_name: fullName, role_id: roleId })
    .eq("id", id);
  if (profileError) return NextResponse.json({ error: profileError.message }, { status: 400 });

  try {
    await applyUserPermissions({ userId: id, roleId, selected });
  } catch (permissionsError) {
    const message = permissionsError instanceof Error ? permissionsError.message : "تعذر حفظ الصلاحيات";
    return redirectTo(request, `/users?edit=${id}&error=${encodeURIComponent(message)}`);
  }

  await logAudit({
    actor: { id: staff.user.id },
    action: "user.update",
    targetTable: "profiles",
    targetId: id,
    oldData: previous,
    newData: { full_name: fullName, role_id: roleId, role_slug: targetRole.slug, permissions: selected },
    request,
  });

  return redirectTo(request, "/users?saved=1");
}
