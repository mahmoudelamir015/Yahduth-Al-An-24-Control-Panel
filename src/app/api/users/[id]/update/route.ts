import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { redirectTo } from "@/lib/redirect";
import { supabaseAdmin } from "@/lib/supabase-server";
import { applyDirectUserPermissions } from "@/lib/staff";
import { logAudit } from "@/lib/audit";
import { syncStaffPhone } from "@/lib/staff-phone";

/** تعديل موظف: الاسم والصلاحيات الفردية؛ دور Super Admin المحمي لا يتغير. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const staff = await requireStaff();
  if (!staff.permissions["users.manage"]) {
    return NextResponse.json({ error: "غير مصرح" }, { status: 403 });
  }

  const { id } = await params;
  const form = await request.formData();
  const fullName = String(form.get("fullName") ?? "").trim();
  const selected = form.getAll("permission").map(String);
  const phoneInput = String(form.get("phone") ?? "").trim();

  if (!id || !fullName) {
    return NextResponse.json({ error: "بيانات الموظف غير مكتملة" }, { status: 400 });
  }

  const admin = supabaseAdmin();
  const { data: previous } = await admin.from("profiles").select("full_name,role_id,roles(slug)").eq("id", id).maybeSingle();
  if (!previous) return NextResponse.json({ error: "الموظف غير موجود" }, { status: 404 });
  const previousRole = previous.roles as unknown as { slug: string } | null;
  if (previousRole?.slug === "super_admin" && !staff.isSuperAdmin) {
    return NextResponse.json({ error: "غير مصرح بتعديل حساب المدير العام" }, { status: 403 });
  }

  let roleId = previous.role_id;
  if (previousRole?.slug !== "super_admin") {
    const { data: customRole, error: roleError } = await admin.from("roles").select("id").eq("slug", "custom_staff").maybeSingle();
    if (roleError || !customRole) return NextResponse.json({ error: "دور الموظفين المخصص غير جاهز" }, { status: 500 });
    roleId = customRole.id;
  }

  const { error: profileError } = await admin
    .from("profiles")
    .update({ full_name: fullName, role_id: roleId })
    .eq("id", id);
  if (profileError) return NextResponse.json({ error: profileError.message }, { status: 400 });

  // رقم الموبايل: يتزامن مع auth.users (الدخول بالرقم) ومع profiles (العرض).
  if (phoneInput.length > 0) {
    const phoneResult = await syncStaffPhone(admin, id, phoneInput);
    if (!phoneResult.ok) {
      return redirectTo(request, `/users?edit=${id}&error=${encodeURIComponent(phoneResult.error ?? "تعذر حفظ رقم الموبايل")}`);
    }
  }

  try {
    await applyDirectUserPermissions(id, selected);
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
    newData: { full_name: fullName, role_id: roleId, permissions: selected },
    request,
  });

  return redirectTo(request, "/users?saved=1");
}
