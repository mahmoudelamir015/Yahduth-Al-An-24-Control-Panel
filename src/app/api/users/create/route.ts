import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { redirectTo } from "@/lib/redirect";
import { supabaseAdmin } from "@/lib/supabase-server";
import { applyDirectUserPermissions } from "@/lib/staff";
import { logAudit } from "@/lib/audit";
import { syncStaffPhone } from "@/lib/staff-phone";

export async function POST(request: Request) {
  const staff = await requireStaff();
  if (!staff.permissions["users.manage"]) {
    return NextResponse.json({ error: "غير مصرح" }, { status: 403 });
  }

  const form = await request.formData();
  const fullName = String(form.get("fullName") ?? "").trim();
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  const phoneInput = String(form.get("phone") ?? "").trim();
  const selected = form.getAll("permission").map(String);

  if (!fullName || !email || password.length < 8) {
    return NextResponse.json({ error: "بيانات الموظف غير مكتملة" }, { status: 400 });
  }

  const admin = supabaseAdmin();
  const { data: targetRole, error: roleError } = await admin.from("roles").select("id").eq("slug", "custom_staff").maybeSingle();
  if (roleError) {
    return NextResponse.json({ error: "تعذر التحقق من الدور المحدد" }, { status: 500 });
  }
  if (!targetRole) {
    return NextResponse.json({ error: "الدور المحدد غير صالح" }, { status: 400 });
  }

  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });

  if (error || !data.user) {
    return NextResponse.json({ error: error?.message || "تعذر إنشاء المستخدم" }, { status: 400 });
  }

  const { error: profileError } = await admin.from("profiles").upsert({
    id: data.user.id,
    email,
    full_name: fullName,
    role_id: targetRole.id,
    status: "active",
  });

  if (profileError) {
    await admin.auth.admin.deleteUser(data.user.id);
    return NextResponse.json({ error: profileError.message }, { status: 400 });
  }

  // الدور المحايد بلا صلاحيات؛ نحفظ الاختيارات الفردية مباشرة.
  try {
    await applyDirectUserPermissions(data.user.id, selected);
  } catch (permissionsError) {
    return redirectTo(
      request,
      `/users?edit=${data.user.id}&error=${encodeURIComponent(permissionsError instanceof Error ? permissionsError.message : "permissions")}`,
    );
  }

  // رقم الموبايل (اختياري عند الإنشاء): يتزامن مع auth.users عشان الموظف يدخل بالرقم.
  let phoneWarning: string | null = null;
  if (phoneInput.length > 0) {
    const phoneResult = await syncStaffPhone(admin, data.user.id, phoneInput);
    if (!phoneResult.ok) phoneWarning = phoneResult.error ?? "تعذر حفظ رقم الموبايل";
  }

  await logAudit({
    actor: { id: staff.user.id },
    action: "user.create",
    targetTable: "profiles",
    targetId: data.user.id,
    newData: { email, full_name: fullName, role_id: targetRole.id, status: "active", permissions: selected },
    request,
  });

  if (phoneWarning) {
    return redirectTo(request, `/users?edit=${data.user.id}&error=${encodeURIComponent(phoneWarning)}`);
  }
  return redirectTo(request, "/users?created=1");
}
